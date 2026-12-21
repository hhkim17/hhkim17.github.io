// 공고 수집 · 상세 보강 — 로컬 서버(server.mjs)와 정적 빌드(build.mjs)가 함께 쓴다.

import { api } from './api.mjs';
import * as LH from './lh.mjs';
import { myhome } from './myhome.mjs';
import { isTransient, fetchRetry } from './net.mjs';
import { xlsxRows, rentFromRows } from './xlsx.mjs';
import { extractCriteria, extractRent, extractRentRows, extractSalePrice } from './criteria.mjs';
import { pdfToText, pickNoticePdf } from './pdftext.mjs';
import { extractUnitsW, isWaitlist } from './units.mjs';
import { scrapeSh, scrapeHug, scrapeYouthSafe, scrapeIncomeStandard, scrapeMedianIncome } from './scrape.mjs';
import * as N from './normalize.mjs';
import { cacheGet, cacheSet } from './store.mjs';

export const LIST_TTL = 10 * 60 * 1000;
export const DETAIL_TTL = 6 * 60 * 60 * 1000;
export const LOOKBACK_DAYS = Number(process.env.LOOKBACK_DAYS || 540);
// shortcut: 경기는 공고가 서울의 두 배라 상세 API 호출 한도가 걱정된다. 오래된 당첨 커트라인 비교를 포기한다. 한도에 여유가 있으면 늘린다
const GYEONGGI_LOOKBACK_DAYS = 120;

export const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

export function daysAgoISO(d) {
  return new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);
}

// 공급지역명이 있으면 그것만 믿는다. 공급위치 주소에는 지구 경계 설명으로
// 타 시·도 공고에도 '서울특별시 OO구'가 섞여 들어오기 때문.
const inArea = (row) => {
  const area = String(row.SUBSCRPT_AREA_CODE_NM || '').trim();
  if (area) return /서울|경기/.test(area);
  return /^(서울|경기)/.test(String(row.HSSPLY_ADRES || '').trim());
};

async function section(label, fn, normalize, retry) {
  try {
    const rows = await fn();
    const out = rows.filter(inArea).map(normalize);
    log(`  ${label}: 전국 ${rows.length}건 → 서울·경기 ${out.length}건`);
    return { rows: out, error: null };
  } catch (e) {
    if (retry) {
      log(`  ${label}: 날짜 필터 실패, 전체 조회로 재시도 — ${e.message}`);
      try {
        const rows = await retry();
        const out = rows.filter(inArea).map(normalize);
        log(`  ${label}: 전국 ${rows.length}건 → 서울·경기 ${out.length}건 (재시도)`);
        return { rows: out, error: null };
      } catch (e2) { e = e2; }
    }
    log(`  ${label}: 실패 — ${e.message}`);
    return { rows: [], error: `${label} 조회 실패: ${e.message}` };
  }
}

/** LH는 청약홈과 응답 구조가 완전히 달라 따로 다룬다 */
async function lhSection(key) {
  try {
    const area = (cnpCd, name) => LH.lhNotices(key, { months: 14, cnpCd })
      .then((rows) => rows.map((r) => ({ ...r, CNP_CD_NM: r.CNP_CD_NM || name })));
    const rows = [...await area('11', '서울특별시'), ...await area('41', '경기도')];
    const out = rows.map(N.normalizeLh);
    log(`  LH: ${out.length}건`);
    return { rows: out, error: null, blocked: false };
  } catch (e) {
    const blocked = e.code === 'NOT_REGISTERED';
    log(`  LH: ${blocked ? '활용신청 필요' : `실패 — ${e.message}`}`);
    return {
      rows: [],
      blocked,
      error: blocked
        ? 'LH 임대·분양(행복주택·국민임대 등)은 아직 안 나옵니다 — 공공데이터포털에서 “한국토지주택공사_분양임대공고문 조회 서비스” 활용신청이 필요합니다.'
        : isTransient(e)
          ? 'LH 공고를 이번에는 못 가져왔습니다 (공공데이터포털 접속 불안정). 다음 갱신 때 자동으로 다시 시도합니다.'
          : `LH 조회 실패: ${e.message}`,
    };
  }
}

/** 마이홈포털 통합 공고 — SH·지방공사 물량이 여기로 들어온다 */
async function myhomeSection(key) {
  const grab = async (label, fn, kindHint) => {
    const rows = (await fn()).filter(N.myhomeInArea).map((r) => N.normalizeMyhome(r, kindHint));
    log(`  마이홈 ${label}: 서울·경기 ${rows.length}건`);
    return rows;
  };
  try {
    const [rent, sale] = await Promise.all([
      grab('공공임대', () => myhome.rentNotices(key), 'MYHOME_RENT'),
      grab('공공분양', () => myhome.saleNotices(key), 'MYHOME_SALE'),
    ]);
    return { rows: [...rent, ...sale], error: null, blocked: false };
  } catch (e) {
    const blocked = e.code === 'NOT_REGISTERED';
    log(`  마이홈: ${blocked ? '활용신청 필요' : `실패 — ${e.message}`}`);
    return {
      rows: [],
      blocked,
      error: blocked
        ? 'SH·지방공사 공고(공공임대·공공분양)는 아직 안 나옵니다 — 공공데이터포털에서 “국토교통부_마이홈포털 공공주택 모집공고 조회 서비스” 활용신청이 필요합니다.'
        : isTransient(e)
          ? '마이홈포털 공고를 이번에는 못 가져왔습니다 (공공데이터포털 접속 불안정). 다음 갱신 때 자동으로 다시 시도합니다.'
          : `마이홈포털 조회 실패: ${e.message}`,
    };
  }
}

/** SH·HUG는 Open API가 없어 공개 게시판을 읽는다. 실패해도 나머지는 그대로 돈다. */
async function scrapeSection() {
  const run = async (label, fn, norm) => {
    try {
      const rows = (await fn()).map(norm);
      log(`  ${label}: ${rows.length}건`);
      return { rows, error: null };
    } catch (e) {
      log(`  ${label}: 실패 — ${e.message}`);
      return { rows: [], error: `${label} 수집 실패(게시판 구조가 바뀌었을 수 있습니다): ${e.message}` };
    }
  };
  const [sh, soco, hug] = await Promise.all([
    // 6페이지는 3주치밖에 안 돼서, 오래전 올라왔지만 접수는 아직인 공고를 놓쳤다
    // (예: 8/28 공고한 장기미임대의 접수가 9/28). 두 달치로 늘린다.
    run('SH 공고게시판', () => scrapeSh({ pages: 20, periodLimit: 60 }), N.normalizeSh),
    run('청년안심주택', () => scrapeYouthSafe({ pages: 3 }), N.normalizeYouthSafe),
    run('HUG 든든전세', () => scrapeHug(), N.normalizeHug),
  ]);
  return {
    rows: [...sh.rows, ...soco.rows, ...hug.rows],
    error: [sh.error, soco.error, hug.error].filter(Boolean).join(' | ') || null,
    ok: { sh: !sh.error, soco: !soco.error, hug: !hug.error },
  };
}

export async function collectListings(key) {
  const since = daysAgoISO(LOOKBACK_DAYS);
  const sinceCompact = since.replace(/-/g, '');
  log(`공고 수집 시작 (모집공고일 ${since} 이후)`);

  const [apt, remndr, urbty, rent, lh, mh, scraped] = await Promise.all([
    section('아파트', () => api.aptList(key, since), N.normalizeApt, () => api.aptList(key, sinceCompact)),
    section('무순위/잔여세대', () => api.remndrList(key, since), N.normalizeRemndr, () => api.remndrList(key, sinceCompact)),
    section('오피스텔·도시형·생숙', () => api.urbtyList(key, since), N.normalizeUrbty, () => api.urbtyList(key, sinceCompact)),
    section('공공지원 민간임대', () => api.pblPvtRentList(key, sinceCompact), N.normalizeRent, () => api.pblPvtRentList(key, since)),
    lhSection(key),
    myhomeSection(key),
    scrapeSection(),
  ]);

  // 소득 기준표는 매년 바뀐다 — 코드에 박지 않고 공표 페이지에서 읽어 스냅샷에 싣는다
  const standards = {};
  for (const [key, label, fn] of [['urban', '도시근로자', scrapeIncomeStandard], ['median', '기준 중위소득', scrapeMedianIncome]]) {
    try {
      standards[key] = await fn();
      log(`  ${label} 기준표: ${standards[key].year}년 (${Object.keys(standards[key].base).length}개 가구원수)`);
    } catch (e) {
      log(`  ${label} 기준표: 실패 — ${e.message}`);
    }
  }

  const parts = [apt, remndr, urbty, rent, lh, mh, scraped];
  const all = parts.flatMap((r) => r.rows);
  const errors = parts.map((r) => r.error).filter(Boolean);

  const seen = new Map();
  for (const l of all) if (!seen.has(l.id)) seen.set(l.id, l);

  // 정정공고가 원공고와 함께 내려오는 경우가 있다 — 같은 공고면 최신 것만 남긴다
  const titleKey = (l) =>
    `${l.kind}|${String(l.name).replace(/\[?\s*정정\s*공고\s*\]?/g, '').replace(/\s+/g, '')}`;
  const byTitle = new Map();
  for (const l of seen.values()) {
    const k = titleKey(l);
    const prev = byTitle.get(k);
    if (!prev || (l.noticeDate || '') > (prev.noticeDate || '')) byTitle.set(k, l);
  }

  // 마이홈포털은 LH 공고를 다시 싣는다 — LH 에서 직접 받은 것이 있으면 그쪽만 남긴다
  const plain = (l) => String(l.name).replace(/\[?\s*정정\s*공고\s*\]?/g, '').replace(/\s+/g, '');
  const lhRows = [...byTitle.values()].filter((l) => isLh(l.kind));
  // 「시흥 거모 아테라(시흥거모 A-6BL)」 → 시흥거모|A6 — 같은 지구·블록이면 같은 단지다
  const blockKey = (name) => {
    const s = String(name).replace(/\[[^\]]*\]/g, '').replace(/\s+/g, '');
    const m = s.match(/([A-Z]{1,2})-?(\d+)(?:블록|BL)/i);
    return m ? `${s.slice(0, m.index).replace(/[^가-힣0-9]/g, '').slice(0, 4)}|${m[1].toUpperCase()}${m[2]}` : null;
  };
  const lhOf = (l) => lhRows.find((x) => plain(x) === plain(l) || (x.panId && String(l.noticeUrl).includes(`panId=${x.panId}`)));

  const listings = [...byTitle.values()]
    .filter((l) => {
      const lh = isMyhome(l.kind) && lhOf(l);
      if (lh) (lh.mergedIds ||= []).push(l.id);   // 상태 점검이 '사라진 공고'로 세지 않게
      // 마이홈은 단지마다 한 줄이다 — 단지가 하나뿐일 때만 그 세대수가 공고 전체 세대수다
      if (lh && [...seen.values()].filter((x) => isMyhome(x.kind) && plain(x) === plain(l)).length === 1) lh.totalUnits ??= l.totalUnits;
      return !lh;
    })
    // 청약홈에도 올라온 LH 분양 공고(같은 블록·같은 마감일)는 분양가·경쟁률이 있는 청약홈 쪽만 남긴다
    .filter((l, _, rows) => {
      if (l.kind !== 'LH_SALE' && l.kind !== 'MYHOME_SALE') return true;
      const twin = rows.find((x) => (x.kind === 'APT' || x.kind === 'REMNDR') && x.receiptEnd === l.receiptEnd && blockKey(x.name) && blockKey(x.name) === blockKey(l.name));
      if (twin) (twin.mergedIds ||= []).push(l.id, ...(l.mergedIds || []));
      return !twin;
    })
    .map((l) => {
      const region = N.regionOf(l);
      // 공고명에서 짐작한 구·시가 지역과 어긋나면 비워 둔다 (필터에서 엉뚱한 곳에 잡히지 않게)
      const gu = (region === '경기' ? N.GYEONGGI_SI : N.SEOUL_GU).includes(l.gu) ? l.gu : null;
      return { ...l, region, gu, corner: N.cornerOf(l), agency: N.agencyOf(l) };
    })
    .filter((l) => l.region !== '경기' || !l.noticeDate || l.noticeDate >= daysAgoISO(GYEONGGI_LOOKBACK_DAYS) || (l.receiptEnd && l.receiptEnd >= daysAgoISO(0)))
    .sort((a, b) => (b.noticeDate || '').localeCompare(a.noticeDate || ''));

  log(`수집 완료: 서울·경기 ${listings.length}건`);
  return { listings, errors, lhBlocked: lh.blocked, myhomeBlocked: mh.blocked, scrapeOk: scraped.ok, standards, fetchedAt: Date.now() };
}

// ── 단지별 상세 보강 ────────────────────────────────────────────────
const MODEL_FETCHERS = {
  APT: { models: api.aptModels, norm: N.normalizeAptModel },
  REMNDR: { models: api.remndrModels, norm: N.normalizeSimpleModel },
  URBTY: { models: api.urbtyModels, norm: N.normalizeUrbtyModel },
  RENT: { models: api.pblPvtRentModels, norm: N.normalizeSimpleModel },
};

const CMPET_FETCHERS = {
  APT: api.aptCmpet,
  REMNDR: api.remndrCmpet,
  URBTY: api.urbtyCmpet,
  RENT: api.pblPvtRentCmpet,
};

const isLh = (kind) => kind.startsWith('LH_');
const isMyhome = (kind) => kind.startsWith('MYHOME_');

export const state = { cmpetBlocked: false };

/** 이 앱이 쓰는 공공데이터포털 API 목록 — 화면의 “데이터 연결 상태”에 그대로 쓰인다 */
export const DATA_SOURCES = [
  { id: 'applyhome-detail', org: '한국부동산원', name: '청약홈 분양정보 조회 서비스',
    use: '아파트·무순위·오피스텔·공공지원임대 공고와 주택형·분양가',
    url: 'https://www.data.go.kr/data/15098547/openapi.do', required: true },
  { id: 'applyhome-cmpet', role: 'support', org: '한국부동산원', name: '청약홈 청약접수 경쟁률 및 특별공급 신청현황 조회 서비스',
    use: '경쟁률·당첨가점·특별공급 신청현황',
    url: 'https://www.data.go.kr/data/15098905/openapi.do', required: true },
  { id: 'lh-notice', org: '한국토지주택공사', name: 'LH 분양임대공고문 조회 서비스',
    use: '행복주택·국민임대·영구임대·매입/전세임대 등 LH 공고 목록',
    url: 'https://www.data.go.kr/data/15058530/openapi.do' },
  { id: 'lh-supply', role: 'support', org: '한국토지주택공사', name: 'LH 분양임대공고별 공급정보 조회 서비스',
    use: 'LH 공고의 주택형·세대수·임대조건',
    url: 'https://www.data.go.kr/data/15056765/openapi.do' },
  { id: 'lh-detail', role: 'support', org: '한국토지주택공사', name: 'LH 분양임대공고별 상세정보 조회 서비스',
    use: 'LH 공고문 첨부파일(PDF/HWP)',
    url: 'https://www.data.go.kr/data/15057999/openapi.do' },
  { id: 'myhome', org: '국토교통부', name: '마이홈포털 공공주택 모집공고 조회 서비스',
    use: 'SH·지방공사를 포함한 공공임대·공공분양 통합 공고',
    url: 'https://www.data.go.kr/data/15108420/openapi.do' },
  { id: 'sh-board', org: 'SH 서울주택도시공사', name: 'SH 공고 게시판 (직접 수집)', scraped: true,
    use: '장기전세·청년안심주택·매입임대·미리내집 등 SH 공고. Open API가 없어 공개 게시판을 읽습니다.',
    url: 'https://www.i-sh.co.kr/main/lay2/program/S1T1637C1639/www/brd/m_247/list.do' },
  { id: 'soco', org: '서울특별시', name: '청년안심주택 모집공고 (직접 수집)', scraped: true,
    use: '민간임대 청년안심주택. SH 게시판에는 공공임대분만 올라와 포털을 따로 읽습니다.',
    url: 'https://soco.seoul.go.kr/youth/bbs/BMSR00015/list.do?menuNo=400008' },
  { id: 'hug-board', org: 'HUG 주택도시보증공사', name: 'HUG 든든전세 모집공고 (직접 수집)', scraped: true,
    use: '든든전세주택 모집 물량. Open API가 없어 공개 페이지를 읽습니다.',
    url: 'https://www.khug.or.kr/jeonse/web/s07/s070102.jsp' },
];

/** 수집 결과로부터 각 API가 지금 붙어 있는지 판정한다 */
export function sourceStatus({ lhBlocked, myhomeBlocked, scrapeOk = {} }) {
  return DATA_SOURCES.map((s) => {
    let ok = true;
    if (s.id === 'sh-board') ok = scrapeOk.sh !== false;
    if (s.id === 'hug-board') ok = scrapeOk.hug !== false;
    if (s.id === 'soco') ok = scrapeOk.soco !== false;
    if (s.id === 'applyhome-cmpet') ok = !state.cmpetBlocked;
    if (s.id.startsWith('lh-')) ok = !lhBlocked;
    if (s.id === 'myhome') ok = !myhomeBlocked;
    return { ...s, ok };
  });
}

export async function enrich(key, listing, { withCmpet }) {
  const { houseManageNo: h, pblancNo: p, kind } = listing;
  const cacheKey = `enrich_${listing.id}`;
  const hit = cacheGet(cacheKey, DETAIL_TTL);
  if (hit) return hit.value;

  const out = { models: [], cmpet: null, score: null, spsply: null, attachments: [] };

  // 마이홈 통합 공고는 목록 자체가 전부다. 상세는 공고 원문 링크로 넘긴다.
  // 마이홈·SH·HUG는 목록이 곧 전부다. 상세는 공고 원문 링크로 넘긴다.
  // 마이홈·SH·HUG는 목록 수집 단계에서 채운 것이 전부다.
  // 여기서 빈 값으로 덮어쓰지 않도록 그대로 물려준다.
  if (isMyhome(kind) || kind === 'SH' || kind === 'HUG') {
    if (listing.models?.length) out.models = listing.models;
    if (listing.attachments?.length) out.attachments = listing.attachments;
    if (listing.criteria) out.criteria = listing.criteria;
    cacheSet(cacheKey, out); return out;
  }

  if (isLh(kind)) {
    const args = {
      panId: listing.panId, uppCd: listing.uppCd, aisTpCd: listing.aisTpCd,
      splInfTpCd: listing.splInfTpCd, ccrCd: listing.ccrCd,
    };
    // 공급정보: 주택형·전용면적·세대수·임대조건
    try {
      const json = await LH.lhSupplyRaw(key, args);
      out.models = LH.pickArray(json, LH.isSupplyRow).map(N.normalizeLhModel);
    } catch (e) { out.modelError = e.message; }

    // 상세: 청약 일정과 첨부 공고문. 목록에는 일정이 없어 여기서 채운다.
    try {
      const json = await LH.lhDetailRaw(key, args);
      const sched = LH.pickArray(json, LH.isScheduleRow);
      if (sched.length) {
        const s = N.lhScheduleOf(sched);
        Object.assign(out, {
          receiptStart: s.receiptStart, receiptEnd: s.receiptEnd,
          rank1Start: s.receiptStart, rank1End: s.receiptEnd,
          resultDate: s.resultDate,
          contractStart: s.contractStart, contractEnd: s.contractEnd,
          docStart: s.docStart, docEnd: s.docEnd,
          acceptNote: s.acceptNote,
          scheduleUnknown: !s.receiptStart,
        });
      }
      out.attachments = N.lhFilesOf(LH.pickArray(json, LH.isFileRow));
      // 상세 응답의 안내문에 소득·자산 기준이 적혀 있는 경우가 있다
      const c = extractCriteria(JSON.stringify(json));
      if (c) out.criteria = { ...c, from: 'LH 공고 상세' };
      const complex = LH.pickArray(json, LH.isComplexRow)[0];
      if (complex) {
        out.address = [complex.LGDN_ADR, complex.LGDN_DTL_ADR].filter(Boolean).join(' ').trim();
        out.gu = N.guFromAddress(out.address) || listing.gu;
        out.moveIn = String(complex.MVIN_XPC_YM ?? '');
      }
    } catch { /* 상세가 없는 공고도 있다 */ }

    cacheSet(cacheKey, out);
    return out;
  }

  const mf = MODEL_FETCHERS[kind];
  if (mf) {
    try { out.models = (await mf.models(key, h, p)).map(mf.norm); }
    catch (e) { out.modelError = e.message; }
  }

  if (withCmpet) {
    const cf = CMPET_FETCHERS[kind];
    if (cf) {
      try { out.cmpet = await cf(key, h, p); }
      catch (e) { out.cmpetError = e.message; if (e.status === 401) state.cmpetBlocked = true; }
    }
    if (kind === 'APT') {
      try { out.score = await api.aptScore(key, h, p); } catch { /* 가점 미공개 */ }
      try { out.spsply = await api.aptSpsply(key, h, p); } catch { /* 특공 현황 미공개 */ }
    }
  }

  cacheSet(cacheKey, out);
  return out;
}

/**
 * 본문에서 기준을 못 읽었으면 첨부 모집공고문(PDF)을 열어 읽는다.
 * 공고문이 최종 근거이므로, 유형별 일반 기준보다 이쪽이 정확하다.
 */
// 임대인데 주택형별 월임대료가 없는 공고 — LH 는 API 가 금액 대신 '공고문 참조'를 준다
const RENT_KINDS = new Set(['LH_RENT', 'LH_WELFARE', 'MYHOME_RENT', 'SH', 'YOUTHSAFE', 'RENT']);   // LH_WELFARE: 매입임대
const needsRent = (l) => RENT_KINDS.has(l.kind) && !l.rent && !(l.models || []).some((m) => m.monthlyManwon != null);
// LH 공공분양 잔여세대·공가 매각은 공급정보에 분양가가 없다 — 공고문 가격표에서 읽는다
// 주택형마다 보증금이 비어 있으면 공고문 임대조건 표에서 주택형별로 채운다
const needsTypeRent = (l) => RENT_KINDS.has(l.kind) && (l.models || []).length > 0 && !(l.models || []).some((m) => m.depositManwon != null);
/** 임대조건 줄을 주택형에 붙인다 — 형 이름(없으면 면적)이 같고, 형 이름 괄호 속 대상(청년·고령자…)이 줄의 대상과 맞는 것을 고른다 */
export function applyTypeRent(models, rows) {
  const norm = (x) => String(x || '').toUpperCase().replace(/형|\s|-/g, '');
  let n = 0;
  for (const m of models) {
    const name = String(m.houseType).split(' · ').pop();
    const base = norm(name.replace(/\(.*$/, ''));
    // «36A,B»·«26B/26C» 처럼 형을 묶어 쓴 이름은 각각으로 본다
    const parts = base.split(/[,/]/);
    const codes = parts.map((x) => (/^[A-Z]+$/.test(x) ? parts[0].replace(/[A-Z]+$/, '') + x : x));
    const near = (r) => r.area != null && m.exclusiveArea != null && Math.abs(r.area - m.exclusiveArea) < 0.015;
    let byCode = rows.filter((r) => r.code && codes.includes(norm(r.code)));
    // 여러 단지 공고는 같은 형 이름(36B)이 단지마다 있다 — 면적이 적힌 줄이면 면적으로 단지를 가른다
    if (byCode.some(near)) byCode = byCode.filter(near);
    const cand = byCode.length ? byCode : rows.filter(near);
    const words = (name.match(/\(([^)]*)\)/)?.[1] || '').split(/[,·/-]/).map((w) => w.replace(/\s/g, '').slice(0, 3)).filter(Boolean);
    const fit = cand.filter((r) => words.some((w) => r.label.includes(w)));
    const use = fit.length ? fit : cand;
    if (!use.length) continue;
    const d = use.map((r) => r.deposit), mo = use.map((r) => r.monthly);
    Object.assign(m, { depositManwon: Math.min(...d), depositMaxManwon: Math.max(...d), monthlyManwon: Math.min(...mo), monthlyMaxManwon: Math.max(...mo) });
    n++;
  }
  return n;
}
const needsPrice = (l) => (l.kind === 'LH_SALE' || l.kind === 'MYHOME_SALE') && !l.price && !(l.models || []).some((m) => m.priceManwon);

/** 공고문 PDF 를 한 번 읽어 소득·자산 기준과 임대조건(보증금·월임대료)을 함께 뽑는다 */
// 읽을 수 있는 첨부 — 문서뷰어 주소는 PDF 가 아니라서 빼고, 원본 주소(file)가 있으면 그것을 쓴다 (SH)
// 공고명에 구·시가 없는 공공 공고(«2026년 서울특별시 영구임대주택…»)는 여러 단지를 한꺼번에 모집한다
const WIDE_KINDS = new Set(['LH_RENT', 'LH_SALE', 'MYHOME_RENT', 'MYHOME_SALE', 'SH']);
// 이름으로 구·시를 못 정하거나, «서울삼전,강동천호,LH수서1»처럼 단지를 나열한 공고는 공고문 주소로 구·시를 모두 단다
const isWide = (l) => WIDE_KINDS.has(l.kind) && (!N.guFromAddress(l.name) || /[,·]/.test(l.name.replace(/\[[^\]]*\]/g, '')));
const readableFiles = (l) => (l.attachments || []).map((f) => (f.file ? { name: f.name, url: f.file } : f)).filter((f) => !f.viewer);

// LH 매입임대는 주택별 보증금·월임대료를 공고문이 아니라 첨부 엑셀(«공급대상주택목록»)에 싣는다
async function rentFromXlsx(listing) {
  const x = readableFiles(listing).find((f) => /\.xlsx$/i.test(f.name || '') && /주택\s*(목록|내역)|공급\s*대상/.test(f.name));
  if (!x) return null;
  try {
    const res = await fetchRetry(x.url, { timeoutMs: 30000, retries: 2 });
    return rentFromRows(xlsxRows(Buffer.from(await res.arrayBuffer())));
  } catch (e) {
    log(`  주택목록 엑셀 읽기 실패(${listing.name.slice(0, 20)}): ${e.message}`);
    return null;
  }
}

const UNIT_KINDS = new Set(['SH', 'YOUTHSAFE', 'LH_WELFARE', 'MYHOME_RENT', 'LH_RENT', 'LH_SALE']);

// 청약홈으로 접수하는 공고 — 마감 시각은 청약홈 운영시간(17:30)이다
export const APPLYHOME_TIME = new Set(['APT', 'REMNDR', 'URBTY']);

export async function readNoticeFromPdf(listing) {
  const pdf = pickNoticePdf(readableFiles(listing))
    ?? (listing.noticePdfUrl ? { url: listing.noticePdfUrl, name: '공고문' } : null);
  if (!pdf) return null;
  const cacheKey = `notice15_${listing.id}`;   // 15: 세대 수 단위(세대·호), LH «공급대상 주택 : 총 N호», SH 호실 표
  const hit = cacheGet(cacheKey, 30 * 24 * 60 * 60 * 1000);   // 공고문은 바뀌지 않는다 — 오래 둔다
  if (hit) return hit.value;
  try {
    const text = await pdfToText(pdf.url, { maxPages: 12 });
    const c = extractCriteria(text);
    const value = {
      criteria: c ? { ...c, from: `공고문 ${pdf.name}` } : null,
      rent: extractRent(text) ?? await rentFromXlsx(listing),
      address: N.addressFrom(text),
      gus: N.gusFrom(text),
      places: N.placesFrom(text),
      closeTime: N.closeTimeFrom(text, listing.receiptEnd || listing.rank1End),
      price: extractSalePrice(text),
      rentRows: extractRentRows(text),
      units: extractUnitsW(text),
      waitlist: isWaitlist(text),
    };
    cacheSet(cacheKey, value);
    return value;
  } catch (e) {
    log(`  공고문 읽기 실패(${listing.name.slice(0, 20)}): ${e.message}`);
    cacheSet(cacheKey, null);
    return null;
  }
}

/** 동시 요청 수를 제한하며 순회 */
export async function pool(items, limit, worker) {
  const queue = [...items];
  const runners = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length) {
      const item = queue.shift();
      try { await worker(item); } catch { /* 개별 실패는 무시 */ }
    }
  });
  await Promise.all(runners);
}

/** 접수가 끝난 공고만 경쟁률이 존재한다 */
export function isClosed(l, today = new Date().toISOString().slice(0, 10)) {
  return !!(l.receiptEnd && l.receiptEnd < today) || !!(l.rank1End && l.rank1End < today);
}

export async function enrichMany(key, targets, onProgress) {
  let done = 0;
  await pool(targets, 4, async (l) => {
    const e = await enrich(key, l, { withCmpet: isClosed(l) });
    Object.assign(l, e);
    onProgress?.(++done, targets.length);
  });
}

/** 모집공고 중 기준을 아직 모르는 것만 골라 공고문을 읽는다 */
export async function readCriteriaMany(listings, onProgress) {
  // 마감 시각: 청약홈(운영시간)·LH(목록에 시각)를 뺀, 아직 마감 전인 모집공고는 공고문에서 읽는다
  const needsTime = (l) => !l.closeTime && l.noticeKind === '모집' && (l.receiptEnd || '') >= new Date().toISOString().slice(0, 10) && !APPLYHOME_TIME.has(l.kind) && !/~\s*\S+\s+\d{1,2}:\d{2}/.test(l.acceptNote || '');
  // 세대 수: 공고 자료에 세대 수가 없는 임대 공고(SH·청년안심주택 등)는 공고문에서 이번 모집 세대 수를 읽는다
  const needsUnits = (l) => !l.units && UNIT_KINDS.has(l.kind) && l.noticeKind === '모집' && (l.receiptEnd || '9') >= new Date().toISOString().slice(0, 10);
  const targets = listings.filter((l) => (!l.criteria || needsUnits(l) || needsRent(l) || needsTypeRent(l) || needsPrice(l) || !l.gu || isWide(l) || needsTime(l)) && l.noticeKind !== '발표' && l.noticeKind !== '안내'
    && (pickNoticePdf(readableFiles(l)) || l.noticePdfUrl));
  if (!targets.length) return 0;
  log(`공고문에서 기준·임대조건 읽기 (${targets.length}건)`);
  let found = 0, rents = 0, typeRents = 0, prices = 0, places = 0, units = 0, done = 0;
  await pool(targets, 3, async (l) => {
    const r = await readNoticeFromPdf(l);
    if (r?.criteria && !l.criteria) { l.criteria = r.criteria; found++; }
    if (r?.rent && needsRent(l)) { l.rent = r.rent; rents++; }
    if (r?.price && needsPrice(l)) { l.price = r.price; prices++; }
    if (r?.closeTime && !l.closeTime) l.closeTime = r.closeTime;
    // 공고문에 적힌 이번 모집 수가 있으면 그것을 쓴다 (마이홈 목록의 세대 수는 일부만 세는 경우가 있다 — 12/21 LH 31 vs 공고문 77호)
    const u = typeof r?.units === 'number' ? { n: r.units, w: '세대' } : r?.units;
    if (u?.n) { l.units = u.n; l.unitWord = u.w; units++; }
    if (r?.waitlist && !l.units) l.waitlist = true;
    if (r?.rentRows?.length && needsTypeRent(l) && applyTypeRent(l.models, r.rentRows)) typeRents++;
    // «평택시.안성시 지역»처럼 공고명에 시·구가 둘 이상이면 공고문 첫 주소 하나로 단정하지 않는다
    const inName = [...N.SEOUL_GU, ...N.GYEONGGI_SI].filter((x) => l.name.includes(x));
    const multi = inName.length >= 2;
    const own = l.region === '경기' ? N.GYEONGGI_SI : N.SEOUL_GU;   // 공고문 위치가 공고의 지역(서울·경기)과 맞을 때만 쓴다
    const g = !l.gu && !multi && N.guFromAddress(r?.address);
    if (g && own.includes(g)) { l.gu = g; l.address ||= r.address; places++; }
    // 여러 단지 공고는 단지가 있는 구·시를 모두 단다 (지도·구 필터·알림이 이것을 본다)
    const gus = (multi ? inName : isWide(l) ? r?.gus || [] : []).filter((x) => own.includes(x));
    if (gus.length >= 2) { l.gus = gus; l.gu ||= gus[0]; places++; }
    // 단지별 주소 — 상세 지도에서 구·시 버튼을 누르면 그 단지를 띄운다
    const pl = (r?.places || []).filter((x) => (l.gus || []).includes(x.gu));
    if ((l.gus || []).length >= 2 && pl.length) l.places = pl;
    onProgress?.(++done, targets.length);
  });
  log(`  ${found}건에서 기준, ${rents}건에서 임대료, ${typeRents}건에서 주택형별 임대료, ${prices}건에서 분양가, ${units}건에서 세대 수, ${places}건에서 구·시를 읽었습니다`);
  return found;
}
