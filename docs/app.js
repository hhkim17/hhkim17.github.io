// 서울·경기 청약 대시보드 — 프론트엔드
import * as Sync from './sync.js?v=38d9af29';
import * as Std from './standards.js?v=38d9af29';
import * as Rank from './rank.js?v=38d9af29';
import * as Watch from './watch.js?v=38d9af29';
import { mapQuery } from './mapq.js?v=38d9af29';

const $ = (s) => document.querySelector(s);
// 화면 조각이 하나라도 빠져 있으면(브라우저에 남은 옛 HTML 등) 예외가 나서
// 그 뒤 코드가 통째로 멈춘다. 그래서 값 읽고 쓰는 건 전부 널 안전하게 둔다.
const setVal = (s, v) => { const e = $(s); if (e) e.value = v; };
const setChk = (s, v) => { const e = $(s); if (e) e.checked = !!v; };
const valOf = (s) => $(s)?.value ?? '';
const chkOf = (s) => !!$(s)?.checked;
const on = (s, ev, fn) => { const e = $(s); if (e) e.addEventListener(ev, fn); };
const el = (t, cls, html) => { const e = document.createElement(t); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** toISOString()은 UTC로 바꿔 날짜가 하루 밀린다 — 화면에는 로컬 날짜를 쓴다 */
const localISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const TODAY = localISO(new Date());
const dayDiff = (iso) => iso ? Math.round((new Date(iso + 'T00:00:00') - new Date(TODAY + 'T00:00:00')) / 86400000) : null;
const svgIc = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  star: svgIc('<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>'),
  link: svgIc('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  check: svgIc('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  alert: svgIc('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>'),
  close: svgIc('<path d="M6 6l12 12M18 6L6 18"/>'),
  file: svgIc('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>'),
  download: svgIc('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  ext: svgIc('<path d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5"/>'),
};
const fmtDate = (iso) => iso ? iso.replace(/-/g, '.').slice(2) : '—';
const num = (v) => (v == null || Number.isNaN(v)) ? '—' : v.toLocaleString('ko-KR');

/** 만원 → "8.4억" */
function eok(manwon) {
  if (manwon == null) return '—';
  const v = manwon / 10000;
  return v >= 10 ? `${v.toFixed(1)}억` : `${v.toFixed(2)}억`;
}
/** 평단가(만원/평) */
function pyeongPrice(m) {
  const area = m.supplyArea || m.exclusiveArea;
  if (!m.priceManwon || !area) return null;
  return Math.round(m.priceManwon / (area / 3.305785));
}

const SEOUL_GU = ['강남구','강동구','강북구','강서구','관악구','광진구','구로구','금천구','노원구','도봉구','동대문구','동작구','마포구','서대문구','서초구','성동구','성북구','송파구','양천구','영등포구','용산구','은평구','종로구','중구','중랑구'];
const GYEONGGI_SI = ['가평군','고양시','과천시','광명시','광주시','구리시','군포시','김포시','남양주시','동두천시','부천시','성남시','수원시','시흥시','안산시','안성시','안양시','양주시','양평군','여주시','연천군','오산시','용인시','의왕시','의정부시','이천시','파주시','평택시','포천시','하남시','화성시'];
const REGIONS = [{ key: '서울', label: '서울' }, { key: '경기', label: '경기' }];

const SPECIAL_TYPES = [
  { key: 'newlywed',   label: '신혼부부',   field: 'newlywed' },
  // 제도상 '혼인을 계획 중이며 입주 전까지 혼인사실을 증명할 수 있는 자'.
  // 날짜가 아니라 의사를 묻는 요건이라 날짜를 받지 않는다.
  { key: 'preNewlywed', label: '예비신혼부부', field: 'newlywed' },
  { key: 'firstLife',  label: '생애최초',   field: 'firstLife' },
  { key: 'multichild', label: '다자녀',     field: 'multichild' },
  { key: 'oldParents', label: '노부모부양', field: 'oldParents' },
  { key: 'youth',      label: '청년',       field: 'youth' },
  { key: 'newborn',    label: '신생아',     field: 'newborn' },
  { key: 'institution',label: '기관추천',   field: 'institution' },
];

// GitHub Pages 등 정적 호스팅에서는 서버 API가 없으므로 빌드된 스냅샷을 읽는다.
// 개발 서버 없이 정적 파일만 띄운 경우에도 배포본처럼 돌게, 부팅 때 실제로 확인해 고친다
let STATIC = !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

// 코너 = 제도별 묶음. 빌드 스냅샷이 주면 그걸 쓰고, 없으면 이 기본값을 쓴다.
const DEFAULT_CORNERS = [
  { key: 'apt', label: '아파트 분양', icon: '🏢', kinds: ['APT'], desc: '민영·국민주택 일반분양. 청약통장과 가점이 필요합니다.' },
  { key: 'remnant', label: '무순위·잔여세대', icon: '🎯', kinds: ['REMNDR'], desc: '미계약·부적격 물량 재공급. 가점 없이 추첨이라 통장이 약해도 노려볼 수 있습니다.' },
  { key: 'officetel', label: '오피스텔·도시형', icon: '🏬', kinds: ['URBTY'], desc: '오피스텔·도시형생활주택·생활형숙박시설. 청약통장 없이 추첨으로 뽑습니다.' },
  { key: 'lhsale', label: '공공분양·신혼희망타운', icon: '🌱', kinds: ['LH_SALE', 'MYHOME_SALE'], desc: 'LH·SH·지방공사가 공급하는 공공분양과 신혼희망타운. 소득·자산 요건이 붙습니다.' },
  { key: 'happy', label: '행복주택', icon: '🌤️', kinds: [], desc: '청년·신혼부부·대학생 대상 임대주택. 시세보다 싸고 최장 6~10년 살 수 있습니다.' },
  { key: 'longterm', label: '장기전세', icon: '🏘️', kinds: [], desc: '보증금만 내고 최장 20년까지 사는 SH 장기전세주택(시프트).' },
  { key: 'youth', label: '청년안심주택', icon: '🧑‍🎓', kinds: [], desc: '역세권 청년주택. 청년·신혼부부가 시세보다 싸게 삽니다.' },
  { key: 'purchase', label: '매입임대', icon: '🏡', kinds: [], desc: '기존 주택을 공사가 사들여 다시 빌려주는 방식. 미리내집·도전숙도 여기 들어갑니다.' },
  { key: 'jeonsae', label: '전세임대', icon: '🔑', kinds: [], desc: '내가 살 집을 고르면 공사가 집주인과 전세계약을 맺고 다시 빌려줍니다.' },
  { key: 'social', label: '사회주택', icon: '🏚️', kinds: [], desc: '사회적경제 주체가 운영하는 임대주택. 두레주택·희망하우징 포함.' },
  { key: 'publichome', label: '공공임대', icon: '🏠', kinds: ['LH_RENT', 'MYHOME_RENT'], desc: '국민임대·영구임대·통합공공임대·재개발임대. 소득·자산 기준으로 뽑습니다.' },
  { key: 'publicrent', label: '공공지원 민간임대', icon: '🤝', kinds: ['RENT'], desc: '시세보다 낮은 임대료로 8~10년 거주. 청년·신혼부부 우선공급이 있습니다.' },
  { key: 'hug', label: 'HUG 든든전세', icon: '🛡️', kinds: ['HUG'], desc: 'HUG가 전세보증금을 대신 갚고 매입한 주택. 소득·자산 기준이 없습니다.' },
  { key: 'welfare', label: '주거복지', icon: '💚', kinds: ['LH_WELFARE'], desc: '주거취약계층·고령자 등 대상 주거지원 공고.' },
  { key: 'etc', label: '기타', icon: '🗂️', kinds: [], desc: '위 유형으로 나누기 어려운 공고입니다.' },
];
let CORNERS = DEFAULT_CORNERS;
let STD = null;   // { urban: {year, base}, median: {year, base} }

/** 가구원수 = 부양가족 + 본인 */
/**
 * 소득 기준에 쓰는 가구원수는 등본상 세대원 수다.
 * 청약 가점의 '부양가족 수'와 다르다 — 부모님과 사는 미혼 청년은
 * 부양가족 0명이지만 세대원은 3명이다. 따로 받되, 없으면 갈음한다.
 */

const householdSize = () => Math.max(1, Number(profile.householdCount) || (Number(profile.family) || 0) + 1);
const myAgeYears = () => (profile.birthYm ? Math.floor(yearsBetween(`${profile.birthYm}-01`) ?? 0) : null);

// 임대 공고는 분양가가 아니라 보증금·월세로 읽어야 한다
// 여러 단지를 한 번에 모집하는 공고는 단지가 있는 구·시를 모두 가진다
const gusOf = (l) => (l.gus?.length ? l.gus : l.gu ? [l.gu] : []);
// 세부 유형 — 유형과 같은 말이거나 SH 담당 부서명(«매입주택공급부»)·LH 공고 구분이면 보여 줄 게 없다
const subOf = (l) => {
  const s = l.subType || '';
  return !s || s.replace(/\s/g, '') === String(l.kindLabel || '').replace(/\s/g, '') || /(부|센터)$|^LH ·/.test(s) ? '' : s;
};
// 구·시가 안 적힌 공고는 대개 여러 곳을 한꺼번에 모집하는 공고다 (전세임대·매입임대·보증금지원형 등)
const noPlace = (l) => !l.gu && !l.gus?.length;
const guLabel = (l) => (l.gus?.length > 1 ? l.gus.join('·') : l.gu || `${l.region || '서울'} 여러 곳`);
// 월세가 원래 없는 임대 — «공고문 참조»라고 하면 찾아봐도 없다
// 전세임대: 집은 내가 구하고 LH·SH가 전세금을 대신 내 준다 (나는 그 돈의 이자만 낸다)
// 보증금지원형 장기안심: 내가 구한 집의 보증금 일부를 서울시가 무이자로 지원한다
const noRentLabel = (l) => (/전세\s*임대/.test(l.name) || l.corner === 'jeonsae') && !/매입/.test(l.name)
  ? { deposit: '집 직접 구함 · 전세금 지원', monthly: '없음 (지원금 이자만)' }
  : /보증금\s*지원형/.test(l.name) ? { deposit: '보증금 일부 무이자 지원', monthly: '구한 집 조건대로' } : null;
const RENTAL_KINDS = ['RENT', 'LH_RENT', 'LH_WELFARE', 'MYHOME_RENT', 'SH', 'HUG', 'YOUTHSAFE'];   // 청년안심주택(민간임대)도 임대다
const isRental = (l) => RENTAL_KINDS.includes(l.kind);

// 코너 판정은 서버가 붙여 주는 corner를 그대로 쓰고, 없을 때만 kind로 되짚는다
const cornerOf = (l) => l.corner || CORNERS.find((c) => c.kinds.includes(l.kind))?.key || 'etc';
const agencyOf = (l) => l.agency || '민간·기타';

/** 이 공고에 대해 내 소득·자산이 어디쯤인지 — 유형별 규칙은 standards.js가 가진다 */
function incomeCheck(l) {
  if (!STD || !meReady()) return { verdict: 'unknown' };
  const has = profile.incomeManwon != null || profile.soloIncomeManwon != null;
  if (!has) return { verdict: 'unknown' };
  const p = {
    // 우리 집 전체에는 나도 들어 있다 — 전체를 0으로 두고 나 혼자만 넣어도 세대 소득이 0%가 되지 않게
    householdIncome: profile.incomeManwon != null ? Math.max(profile.incomeManwon, profile.soloIncomeManwon ?? 0) * 10000 : null,
    soloIncome: profile.soloIncomeManwon != null ? profile.soloIncomeManwon * 10000 : null,
    householdAsset: profile.assetManwon,
    soloAsset: profile.soloAssetManwon,
    realEstate: profile.realEstateManwon,
    car: profile.carManwon,
    soloCar: profile.soloCarManwon,
    householdHead: profile.householdHead,
    dualIncome: profile.dualIncome,
    household: householdSize(),
    newbornCount: Number(profile.newbornCount) || 0,
  };
  // 예비신혼부부인 청년처럼 계층을 둘 이상 고를 수 있으면 각각 보고 가장 나은 쪽을 낸다
  const order = { ok: 0, tight: 1, unknown: 2, over: 3 };
  return myTiers().map((tier) => Std.evaluate(l, { ...p, tier }, STD))
    .sort((x, y) => (order[x.verdict] ?? 2) - (order[y.verdict] ?? 2))[0];
}
/** 내가 신청할 수 있는 계층들 — 미혼 19~39세는 다른 계층(예비신혼부부 등)에 더해 청년으로도 낼 수 있다 */
function myTiers() {
  const age = myAgeYears();
  const tiers = [Std.guessTier({ ageYears: age, special: profile.special })];
  if (age != null && age >= 19 && age <= 39 && !profile.marriageDate && !tiers.includes('청년')) tiers.push('청년');
  return tiers;
}

const STATUSES = [
  { key: 'live', label: '접수중' },
  { key: 'soon', label: '접수예정' },
  { key: 'result', label: '발표대기' },
  { key: 'notice', label: '일정 미상' },
  { key: 'docs', label: '서류심사 대상자 발표' },
  // 종료는 고르는 항목이 아니다 — 마감 후 일주일 동안만 목록 끝에 남았다가 사라진다
];

/** SH 등이 따로 올리는 «서류심사대상자 발표 및 서류제출 안내» 글 */
const isDocsNotice = (l) => l.noticeKind === '발표' && /서류\s*(심사|제출)\s*대상/.test(l.name || '');

// 왼쪽 «대상» 필터. 분양은 주택형별 특별공급 물량으로, 임대는 공고명으로 가린다
// (청년안심주택·신혼신생아 매입임대처럼 대상이 이름에 들어 있고, 물량 표는 없다).
const TARGETS = [
  { key: 'newlywed',   label: '신혼부부',   field: 'newlywed',   re: /신혼|신생아/ },
  { key: 'youth',      label: '청년',       field: 'youth',      re: /청년|대학생|기숙사/ },
  { key: 'firstLife',  label: '생애최초',   field: 'firstLife',  re: /생애\s*최초/ },
  { key: 'newborn',    label: '신생아',     field: 'newborn',    re: /신생아/ },
  { key: 'multichild', label: '다자녀',     field: 'multichild', re: /다자녀/ },
  { key: 'oldParents', label: '노부모부양', field: 'oldParents', re: /노부모/ },
];
const offersTarget = (l, t) =>
  (l.models || []).some((m) => (m.special?.[t.field] || 0) > 0)
  || t.re.test(`${l.name ?? ''} ${l.kindLabel ?? ''} ${l.subType ?? ''}`);

// ── 날짜에서 기간 뽑기 ───────────────────────────────────────────────
const yearsBetween = (from, to = new Date()) => {
  if (!from) return null;
  const a = new Date(from);
  if (Number.isNaN(+a)) return null;
  const months = (to.getFullYear() - a.getFullYear()) * 12 + (to.getMonth() - a.getMonth()) - (to.getDate() < a.getDate() ? 1 : 0);
  return Math.max(0, months / 12);
};

/**
 * 무주택 기간 기산일 — 주택공급규칙 기준.
 *  · 기본은 신청자가 만 30세가 되는 날
 *  · 30세 전에 혼인했다면 혼인신고일
 *  · 본인·배우자가 집을 소유한 적이 있으면 무주택이 된 날부터 다시
 * 만 60세 이상 직계존속의 주택은 없는 것으로 보므로 여기에 영향을 주지 않는다
 * (단 노부모부양 특별공급과 공공임대는 예외 — 화면 도움말에 적어 뒀다).
 */
export function noHouseStart(p) {
  if (!p.birthYm) return null;
  const b = new Date(`${p.birthYm}-01`);
  if (Number.isNaN(+b)) return null;
  let start = new Date(b.getFullYear() + 30, b.getMonth(), 1);
  if (p.marriageDate) {
    const m = new Date(p.marriageDate);
    if (!Number.isNaN(+m) && m < start) start = m;
  }
  if (p.noHouseSince) {
    const h = new Date(p.noHouseSince);
    if (!Number.isNaN(+h) && h > start) start = h;
  }
  return start;
}

/**
 * 무주택 기간을 세기 시작했는지. 만 30세 미만 미혼이면 아직 시작되지 않았고,
 * 이때 가점은 '1년 미만 2점'이 아니라 0점이다 (주택공급규칙 별표1).
 */
export function noHouseStarted(p, addYears = 0) {
  const start = noHouseStart(p);
  if (!start) return false;
  const at = new Date();
  at.setFullYear(at.getFullYear() + addYears);
  return start <= at;
}

/** 아직 만 30세가 안 됐으면 무주택 기간은 0 */
export function noHouseYearsOf(p) {
  const start = noHouseStart(p);
  if (!start) return p.noHouseYears ?? 0;          // 예전 형식(년수 직접 입력) 호환
  if (start > new Date()) return 0;
  return yearsBetween(start) ?? 0;
}

export function accountYearsOf(p) {
  if (!p.accountYm) return p.accountYears ?? 0;    // 예전 형식 호환
  return yearsBetween(`${p.accountYm}-01`) ?? 0;
}

// ── 청약 가점 계산 (주택공급규칙 별표1) ───────────────────────────────
function noHouseScore(y, started = true) {
  if (!started) return 0;            // 만 30세 미만 미혼 — 기간이 아직 시작되지 않았다
  if (!y || y < 1) return 2;
  return Math.min(32, 2 + Math.floor(y) * 2);
}
function accountScore(y) {
  if (!y || y < 0.5) return 1;
  if (y < 1) return 2;
  return Math.min(17, 3 + (Math.floor(y) - 1));
}
function familyScore(n) { return Math.min(35, 5 + (Number(n) || 0) * 5); }
function totalScore(p) {
  return noHouseScore(noHouseYearsOf(p), noHouseStarted(p)) + accountScore(accountYearsOf(p)) + familyScore(p.family);
}

// ── 상태 판정 ────────────────────────────────────────────────────────
function windows(l) {
  const w = [];
  if (l.specialStart) w.push({ label: '특별공급 접수', from: l.specialStart, to: l.specialEnd || l.specialStart });
  if (l.rank1Start) w.push({ label: l.kind === 'APT' ? '1순위 (해당지역)' : '접수', from: l.rank1Start, to: l.rank1End || l.rank1Start });
  if (l.kind === 'APT' && l.rank1EtcStart) w.push({ label: '1순위 (기타지역)', from: l.rank1EtcStart, to: l.rank1EtcEnd || l.rank1EtcStart });
  if (l.kind === 'APT' && l.rank2Start) w.push({ label: '2순위', from: l.rank2Start, to: l.rank2End || l.rank2Start });
  if (!w.length && l.receiptStart) w.push({ label: '청약 접수', from: l.receiptStart, to: l.receiptEnd || l.receiptStart });
  return w.filter((x) => x.from).sort((a, b) => a.from.localeCompare(b.from));
}

/** 공고 하나의 일정 — 상세 패널의 타임라인과 내 달력이 같이 쓴다 */
function scheduleOf(l) {
  return [
    ...(l.noticeDate ? [{ lbl: '모집공고', from: l.noticeDate, to: l.noticeDate }] : []),
    ...windows(l).map((x) => ({ lbl: x.label, from: x.from, to: x.to, win: true })),
    ...(l.docsResultDate ? [{ lbl: '서류심사 대상자 발표', from: l.docsResultDate, to: l.docsResultDate }] : []),
    ...(l.docStart ? [{ lbl: '서류 제출', from: l.docStart, to: l.docEnd || l.docStart }] : []),
    ...(l.resultDate ? [{ lbl: '당첨자 발표', from: l.resultDate, to: l.resultDate }] : []),
    ...(l.contractStart ? [{ lbl: '계약', from: l.contractStart, to: l.contractEnd || l.contractStart }] : []),
  ].sort((a, b) => a.from.localeCompare(b.from));
}

function statusOf(l) {
  if (isDocsNotice(l)) return { key: 'docs', label: '서류심사 대상자 발표', until: l.noticeDate, d: null };
  const w = windows(l);
  const open = w.find((x) => x.from <= TODAY && TODAY <= x.to);
  if (open) return { key: 'live', label: /접수$/.test(open.label) ? `${open.label} 중` : `${open.label} 접수 중`, until: open.to, d: dayDiff(open.to) };
  const next = w.find((x) => x.from > TODAY);
  if (next) return { key: 'soon', label: `${next.label} 예정`, until: next.from, d: dayDiff(next.from) };
  if (l.docsResultDate && l.docsResultDate >= TODAY) return { key: 'result', label: '서류심사 대상자 발표 대기', until: l.docsResultDate, d: dayDiff(l.docsResultDate) };
  if (l.resultDate && l.resultDate >= TODAY) return { key: 'result', label: '당첨자 발표 대기', until: l.resultDate, d: dayDiff(l.resultDate) };
  // 기간이 아예 없는 상시·수시 모집만 여기 온다. 회차 일정이 있으면 위에서 갈린다.
  if (!w.length && l.alwaysOpen) return { key: 'live', label: '상시 모집 · 선착순 마감', until: null, d: null };
  // 게시판에서 긁어온 공고는 접수 일정이 목록에 없다. 마감으로 단정하지 않는다.
  if (!w.length && l.scheduleUnknown) return { key: 'notice', label: '접수 일정은 공고문 확인', until: l.noticeDate, d: null };
  // 마감일만 아는 공고 — 청년안심주택 포털은 목록에 시작일을 싣지 않는다.
  // windows()는 시작일이 있어야 구간을 만들기 때문에, 이 경우 아직 마감 전인데도
  // 곧장 '접수 마감'으로 떨어지고 있었다.
  if (!w.length && !l.receiptStart && l.receiptEnd && l.receiptEnd >= TODAY) {
    return { key: 'live', label: '접수중 · 시작일은 공고문 확인', until: l.receiptEnd, d: dayDiff(l.receiptEnd) };
  }
  return { key: 'done', label: '접수 마감', until: w.at(-1)?.to || l.receiptEnd, d: null };
}

// ── 프로필 ───────────────────────────────────────────────────────────
const DEFAULT_PROFILE = {
  birthYm: '', marriageDate: '', noHouseSince: '', accountYm: '', family: 0, householdCount: null, newbornCount: 0, children: null,
  householdHead: null, homeInHousehold: null, wonRecently: null,   // 'yes' | 'no' | null(모름)
  residenceCity: '', movedInYm: '',   // 경기는 같은 시·군이어야 해당지역, 투기과열지구는 2년 이상 거주
  payments: null, depositManwon: null,
  incomeManwon: null, soloIncomeManwon: null, assetManwon: null, soloAssetManwon: null,
  realEstateManwon: null, carManwon: null, soloCarManwon: null, dualIncome: false,
  budgetEok: 9, areaMin: 49, areaMax: 99,
  special: [], gu: [], residence: '서울',
  incomeKind: 'work',   // work=근로 · biz=사업(프리랜서) · both
  ownedBefore: false,   // 집을 소유한 적이 있는지 — 무주택 기산일이 달라진다
};
const BLANK_PROFILE = structuredClone(DEFAULT_PROFILE);   // 배열 칸은 화면에서 직접 바뀌므로 비교용 원본을 따로 둔다
let profile = { ...DEFAULT_PROFILE, ...JSON.parse(localStorage.getItem('cheongyak.profile') || '{}') };
// 예전에는 '서울 거주' 체크만 있었다
const migrateProfile = (p) => { if (p.seoulResident === false) p.residence = 'other'; delete p.seoulResident; return p; };
migrateProfile(profile);
// 예전에 '무주택이 된 날'만 넣어 둔 사람은 집을 소유했던 것으로 본다
if (profile.ownedBefore === undefined) profile.ownedBefore = !!profile.noHouseSince;
const saveProfile = () => localStorage.setItem('cheongyak.profile', JSON.stringify(profile));

// 스크랩(관심 공고) — 브라우저에 저장한다
let scraps = new Set(JSON.parse(localStorage.getItem('cheongyak.scraps') || '[]'));
const saveScraps = () => localStorage.setItem('cheongyak.scraps', JSON.stringify([...scraps]));
/** 별 하나를 현재 상태대로 칠한다. 빈 별과 찬 별은 글자부터 다르게 둔다. */
function paintStar(btn, on) {
  btn.innerHTML = ICON.star;
  btn.classList.toggle('on', on);
  btn.title = on ? '스크랩 해제' : '스크랩';
  btn.setAttribute('aria-label', btn.title);
  btn.setAttribute('aria-pressed', String(on));
  if (on) { btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop'); }
}

function toggleScrap(id) {
  const on = !scraps.has(id);
  on ? scraps.add(id) : scraps.delete(id);
  saveScraps(); schedulePush();
  if (view === 'calendar') renderCalendar();

  // 스크랩 탭에서는 목록 자체가 달라져야 하니 다시 그린다
  if (filters.corner === 'scrap') { renderAll(); return; }

  // 그 밖에는 누른 별만 바꾼다 — 목록을 통째로 다시 그리면 눌린 티가 안 난다
  for (const b of document.querySelectorAll('[data-scrap]')) {
    if (b.dataset.scrap === id) paintStar(b, on);
  }
  const tab = [...document.querySelectorAll('#corners .corner-tab')]
    .find((b) => b.textContent.includes('스크랩'));
  if (tab) {
    const n = tab.querySelector('.n');
    if (n) n.textContent = String(scraps.size);
    tab.classList.toggle('empty', scraps.size === 0);
  }
}

// 메일 알림 조건 — 로컬 서버가 watch.json에 써 주고, 없으면 화면에서 복사
const DEFAULT_WATCH = {
  '코너': ['apt', 'remnant', 'lhsale', 'happy', 'longterm', 'youth', 'purchase', 'publichome', 'publicrent', 'hug'],
  '관심지역': ['서울'], '관심자치구': [], '최대분양가_억': 12, '최대보증금_억': 5,
  '전용면적_최소': 0, '전용면적_최대': 200,
  '해당특별공급': [], '가격정보없어도_알림': true, '모집공고만': true,
};
let watchCfg = { ...DEFAULT_WATCH, ...JSON.parse(localStorage.getItem('cheongyak.watch') || '{}') };
watchCfg['코너'] = Watch.normalizeCorners(watchCfg['코너'] || []);

// 메일 알림 「어떤 공고를」 묶음
const MAIL_PRESETS = {
  buy: ['apt', 'remnant', 'officetel', 'lhsale'],
  rent: ['happy', 'longterm', 'youth', 'purchase', 'jeonsae', 'social', 'publichome', 'publicrent', 'hug', 'welfare'],
};
MAIL_PRESETS.all = [...MAIL_PRESETS.buy, ...MAIL_PRESETS.rent, 'etc'];
// 내 조건의 특별공급 키 → 공고 주택형의 특별공급 칸
const specialFields = () => [...new Set(SPECIAL_TYPES.filter((t) => profile.special.includes(t.key)).map((t) => t.field))];

// 처음엔 지금 넣을 수 있는 공고만 — 접수 중·접수 예정 (일정 미상 공고도 함께 보인다, passesStatus). 발표대기·서류심사는 칩으로 켠다
const defaultFilters = () => ({ status: ['live', 'soon'], target: [], corner: 'all', region: REGIONS.map((r) => r.key), gu: [], agency: [], q: '', sort: 'deadline', budgetOnly: false, eligibleOnly: false, showAnnouncements: false, incomeFitOnly: false, eligibleOnly2: false });
let filters = defaultFilters();
let listings = [];
let meta = {};

// ── 내 조건이 있는가 ──────────────────────────────────────────────────
// 빈 조건의 기본값(예산 9억·49~99㎡·부양가족 0명)으로 판정하면 로그인 전에도 «선호 면적대 없음»·«가점 6점»이 나온다.
// 로그인해서 조건을 넣은 사람에게만 맞춤 판정을 보인다. 로그인 확인이 끝나기 전에는 저장된 세션이 있는지로 본다.
let authKnown = false;
const hasSession = () => { try { return Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k)); } catch { return false; } };
const signedIn = () => !Sync.enabled() || !!Sync.user() || (!authKnown && hasSession());
const meReady = () => {
  const norm = (v) => JSON.stringify(v || null);
  return signedIn() && Object.keys(BLANK_PROFILE).some((k) => norm(profile[k]) !== norm(BLANK_PROFILE[k]));
};
const scoreReady = () => meReady() && !!profile.birthYm;   // 가점은 생년월이 있어야 뜻이 있다

// ── 맞춤 점수 ────────────────────────────────────────────────────────
function analyze(l) {
  const budgetManwon = profile.budgetEok * 10000;
  const me = meReady();
  const myScore = scoreReady() ? totalScore(profile) : null;
  const models = l.models || [];
  const rental = isRental(l);
  // 임대는 분양가가 없다 — 보증금을 예산과 견준다
  const priceOf = (m) => (rental ? (m.depositManwon ?? m.priceManwon) : m.priceManwon);
  const priced = models.filter((m) => priceOf(m));
  const affordable = priced.filter((m) => priceOf(m) <= budgetManwon);
  // 주택형별 분양가가 없으면 공고문 가격표에서 읽은 범위(l.price)로 본다 — LH 잔여세대·공가 매각
  const sheet = !rental && !priced.length && l.price;
  const inArea = models.filter((m) => m.exclusiveArea != null && m.exclusiveArea >= profile.areaMin && m.exclusiveArea <= profile.areaMax);

  const eligibleSpecial = !me || profile.homeInHousehold === 'yes' ? [] : SPECIAL_TYPES.filter((t) =>
    profile.special.includes(t.key) && models.some((m) => (m.special?.[t.field] || 0) > 0));

  const st = statusOf(l);
  const income = incomeCheck(l);

  // 순위는 신청 면적에 따라 갈린다 — 선호 범위 안의 주택형, 없으면 가장 작은 것으로 본다
  const allAreas = (l.models || []).map((m) => m.exclusiveArea).filter((a) => a != null);
  const prefAreas = allAreas.filter((a) => a >= profile.areaMin && a <= profile.areaMax);
  const rankArea = prefAreas.length ? Math.min(...prefAreas) : (allAreas.length ? Math.min(...allAreas) : null);
  const rank = !me ? null : Rank.judgeRank(l, {
    accountYears: accountYearsOf(profile),
    payments: profile.payments,
    depositManwon: profile.depositManwon,
    residence: profile.residence,
    householdHead: profile.householdHead,
    wonRecently: profile.wonRecently,
  }, rankArea);
  let reasons = [];   // mine: 내 조건과 견준 이유 — 조건이 없으면 뺀다
  let score = 0;
  if (needsHomelessHousehold(l) && profile.homeInHousehold === 'yes') {
    reasons.push({ t: '등본에 집 가진 사람이 있어 신청 불가', neg: true, mine: true });
  } else if (youthPath(l) && profile.homeInHousehold === 'yes') {
    reasons.push({ t: '청년형은 본인만 무주택이면 신청 가능 (신혼부부형은 세대 전원 무주택)', mine: true });
  }

  // 예산 (20) — 자격이 1차 관문이므로 비중을 낮춘다
  if (sheet) {
    if (l.price.min > budgetManwon) reasons.push({ t: `예산 초과 (최저 ${eok(l.price.min)})`, neg: true, mine: true });
    else { score += 15; reasons.push({ t: `예산 내 (최저 ${eok(l.price.min)})`, mine: true }); }
  }
  else if (!priced.length) { score += 7; reasons.push({ t: rental ? '임대조건 공고문 확인' : '분양가 미공개' }); }
  else if (!affordable.length) { reasons.push({ t: `예산 초과 (최저 ${eok(Math.min(...priced.map(priceOf)))})`, neg: true, mine: true }); }
  else {
    const ratio = affordable.length / priced.length;
    score += 10 + Math.round(10 * ratio);
    reasons.push({ t: `${rental ? '보증금' : '예산'} 내 ${affordable.length}/${priced.length}개 타입`, mine: true });
  }

  // 면적 (15)
  if (inArea.length) { score += 10 + Math.round(5 * (inArea.length / Math.max(models.length, 1))); reasons.push({ t: `선호 면적 ${inArea.length}개 타입`, mine: true }); }
  else if (models.length) reasons.push({ t: '선호 면적대 없음', neg: true, mine: true });

  // 지역 (15)
  if (!profile.gu.length) score += 9;
  else if (gusOf(l).some((g) => profile.gu.includes(g))) { score += 15; reasons.push({ t: `관심 자치구 · ${gusOf(l).filter((g) => profile.gu.includes(g)).join('·')}`, mine: true }); }

  // 자격 / 당첨 가능성 (40) — 신청할 수 있는지가 가장 중요하다
  if (eligibleSpecial.length) {
    score += 40;
    reasons.push({ t: `특별공급 해당 · ${eligibleSpecial.map((t) => t.label).join('·')}` });
  } else if (rental) {
    // 임대는 가점이 아니라 소득·자산 기준으로 뽑는다
    if (income.verdict === 'ok') { score += 40; reasons.push({ t: `소득 ${income.myPercent}% — ${income.rule} 기준 ${income.thresholdPercent}% 이내` }); }
    else if (income.verdict === 'tight') { score += 24; reasons.push({ t: `소득 ${income.myPercent}% — 기준 ${income.thresholdPercent}%에 근접` }); }
    else if (income.verdict === 'over') { reasons.push({ t: income.assetOver ? `${income.assetOver} 한도 초과` : `소득 ${income.myPercent}% — 기준 ${income.thresholdPercent}% 초과`, neg: true }); }
    else { score += 28; reasons.push({ t: '소득·자산 요건 — 공고문 확인 필요' }); }
  } else if (l.kind === 'LH_SALE') {
    score += 26;
    reasons.push({ t: 'LH 공공분양 — 소득·자산 요건 있음' });
  } else if (l.kind === 'REMNDR') {
    score += 32;
    reasons.push({ t: '무순위 — 가점 무관 추첨' });
  } else if (l.kind === 'URBTY') {
    score += 29;
    reasons.push({ t: '청약통장 가점 무관 (추첨)' });
  } else {
    const cut = cutlineFor(l);
    if (myScore == null) score += 16;
    else if (cut != null) {
      const margin = myScore - cut;
      score += Math.max(0, Math.min(40, 19 + margin * 2.4));
      reasons.push({ t: `내 가점 ${myScore} vs ${isResident(l) ? '해당지역' : '기타지역'} 커트라인 ${cut}`, neg: margin < 0 });
    } else {
      score += 16;
      reasons.push({ t: `내 가점 ${myScore}점` });
    }
    const res = residencyOf(l);
    if (res.short) reasons.unshift({ t: res.why, neg: true, mine: true });   // 카드에는 이유 셋만 보여서 앞에 둔다
  }

  if (!me) reasons = reasons.filter((r) => !r.mine);

  // 타이밍 (10)
  if (st.key === 'live') { score += 10; }
  else if (st.key === 'soon') { score += st.d <= 7 ? 9 : st.d <= 30 ? 7 : 4; }
  else if (st.key === 'result') { score += 2; }
  else if (st.key === 'notice') { score += 6; }

  const prices = priced.map(priceOf);
  // 주택형 하나에 대상별 금액이 여럿이면(청년 소득 유무·가/나군) 큰 값도 범위에 넣는다
  if (rental) prices.push(...priced.map((m) => m.depositMaxManwon).filter((v) => v != null));
  const areas = models.map((m) => m.exclusiveArea).filter((a) => a != null);
  const pp = rental ? [] : priced.map(pyeongPrice).filter(Boolean);
  // 주택형별 금액이 없으면 공고문 임대조건 표에서 읽은 값(l.rent)을 쓴다
  const monthlies = models.flatMap((m) => [m.monthlyManwon, m.monthlyMaxManwon]).filter((v) => v != null);
  if (rental && !monthlies.length && l.rent) monthlies.push(l.rent.monthlyMin, l.rent.monthlyMax);
  if (rental && !prices.length && l.rent) prices.push(l.rent.depositMin, l.rent.depositMax);
  if (sheet) prices.push(l.price.min, l.price.max);

  // 자격이 분명히 안 되면 아무리 조건이 좋아도 위로 올리지 않는다
  const capped = (income.verdict === 'over' || rank?.rank === 3) ? Math.min(score, 35) : score;

  return {
    status: st,
    score: Math.max(0, Math.min(100, Math.round(capped))),
    reasons,
    me,
    affordable: affordable.length || (sheet && l.price.min <= budgetManwon ? 1 : 0),
    pricedCount: priced.length || (sheet ? 1 : 0),
    minPrice: prices.length ? Math.min(...prices) : null,
    maxPrice: prices.length ? Math.max(...prices) : null,
    minArea: areas.length ? Math.min(...areas) : null,
    maxArea: areas.length ? Math.max(...areas) : null,
    pyeong: pp.length ? Math.round(pp.reduce((a, b) => a + b, 0) / pp.length) : null,
    rental,
    income,
    rank,
    minMonthly: monthlies.length ? Math.min(...monthlies) : null,
    maxMonthly: monthlies.length ? Math.max(...monthlies) : null,
    eligibleSpecial,
    myScore,
    cmpetAvg: cmpetAverage(l),
  };
}

/** 해당지역 1순위 평균 경쟁률 */
function cmpetAverage(l) {
  const rows = (l.cmpet || []).filter((r) => {
    const rate = parseFloat(String(r.CMPET_RATE || '').replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(rate)) return false;
    if (l.kind === 'APT') return r.RESIDE_SECD === '01' && String(r.SUBSCRPT_RANK_CODE ?? '1') === '1';
    return true;
  }).map((r) => parseFloat(String(r.CMPET_RATE).replace(/[^0-9.]/g, '')));
  if (!rows.length) return null;
  return Math.round((rows.reduce((a, b) => a + b, 0) / rows.length) * 10) / 10;
}

// shortcut: 경기는 같은 시·군이어야 해당지역인데 '경기 거주'만 묻는다. 시·군까지 판정하려면 거주 시·군을 받아야 한다
/**
 * 해당지역(우선공급) 거주자인가.
 *  · 사는 시·도가 공고 지역과 같아야 하고, 경기는 같은 시·군이어야 한다.
 *  · 투기과열지구 공고는 그 지역에 2년 이상 주소를 둬야 한다(주택공급규칙 제4조). 그 밖의 공고는 공고마다 달라 따지지 않는다.
 * 사는 시·군이나 전입 시점을 모르면 지역만 보고 해당지역으로 둔다.
 */
const RESIDENCY_YEARS_SPECULATIVE = 2;
function residencyOf(l) {
  const region = l.region || '서울';
  if (profile.residence !== region) return { ok: false, why: '다른 지역 공고' };
  if (region === '경기' && profile.residenceCity && l.gu && !gusOf(l).includes(profile.residenceCity)) return { ok: false, why: `${profile.residenceCity} 거주 · 다른 시·군 공고` };
  if (l.flags?.speculative && profile.movedInYm) {
    const yrs = yearsBetween(`${profile.movedInYm}-01`) ?? 0;
    if (yrs < RESIDENCY_YEARS_SPECULATIVE) return { ok: false, short: true, why: `투기과열지구는 거주 ${RESIDENCY_YEARS_SPECULATIVE}년 이상만 해당지역 · 지금 ${Math.floor(yrs)}년 ${Math.floor((yrs % 1) * 12)}개월` };
  }
  return { ok: true };
}
const isResident = (l) => residencyOf(l).ok;
/** 같은 구·시의 최근 당첨 커트라인(최저가점) 중앙값 — 없으면 그 지역 전체 */
let cutlineCache = null;
function buildCutlines() {
  const byGu = {}; const all = { 서울: [], 경기: [] };
  for (const l of listings) {
    for (const r of l.score || []) {
      const v = parseFloat(r.LWET_SCORE);
      if (!Number.isFinite(v) || v <= 0) continue;
      // 그 지역 거주자는 해당지역(01), 그 외는 기타지역(02·03) 커트라인과 견준다
      const want = isResident(l) ? '01' : '02';
      if (r.RESIDE_SECD && r.RESIDE_SECD !== want) continue;
      all[l.region || '서울'].push(v);
      if (l.gu) (byGu[l.gu] ||= []).push(v);
    }
  }
  const med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.floor(s.length / 2)]); };
  cutlineCache = { byGu: Object.fromEntries(Object.entries(byGu).map(([k, v]) => [k, med(v)])), all: { 서울: med(all.서울), 경기: med(all.경기) } };
}
function cutlineFor(l) {
  if (!cutlineCache) buildCutlines();
  if (l.gu && cutlineCache.byGu[l.gu] != null) return cutlineCache.byGu[l.gu];
  return cutlineCache.all[l.region || '서울'];
}

// ── 렌더링 ───────────────────────────────────────────────────────────
/** 내 조건이 있어야 뜻이 있는 «더 좁히기» 칸과 맞춤순은 조건이 없으면 막아 둔다 (켜 둔 게 있으면 끈다) */
function lockNeedsMe() {
  const locked = !meReady();
  $('#needMeHint').hidden = !locked;
  for (const lab of document.querySelectorAll('.toggle.needs-me')) {
    const box = lab.querySelector('input');
    lab.classList.toggle('locked', locked);
    box.disabled = locked;
    if (locked && box.checked) { box.checked = false; box.dispatchEvent(new Event('change')); }
  }
  $('#fSort option[value="match"]').disabled = locked;
  if (locked && filters.sort === 'match') filters.sort = 'deadline';
}

function renderMeCard() {
  lockNeedsMe();
  const box = $('#meCard');
  if (!scoreReady()) {
    const guest = !signedIn();
    box.innerHTML = `<p class="me-empty">${guest ? '로그인하고 ' : ''}아래 <b>내 조건</b>을 넣으면 공고마다 맞춤도와 자격을 계산합니다.</p>`;
    return;
  }
  const s = totalScore(profile);
  const nh = noHouseYearsOf(profile), ac = accountYearsOf(profile);
  box.innerHTML = `
    <div class="me-line"><span>내 청약 가점</span><b>${s}</b><span>/ 84점</span></div>
    <div class="me-sub">무주택 ${noHouseScore(nh, noHouseStarted(profile))}점 · 통장 ${accountScore(ac)}점 · 부양가족 ${familyScore(profile.family)}점</div>
    <div class="me-sub">예산 ${profile.budgetEok}억 · 전용 ${profile.areaMin}~${profile.areaMax}㎡</div>`;
}

// 소득을 어디서 떼어 오는지가 근로소득과 사업소득이 서로 다르다.
// 공고문 [별표3]이 근거이고, 화면에도 그 근거를 같이 적어 둔다.
// 종합소득세는 매년 5월에 확정신고한다. 그래서 지금 홈택스에서 뗄 수 있는
// 가장 최근 과세기간은 5월이 지났으면 작년, 아직이면 재작년이다.
const bizTaxYear = (() => {
  const now = new Date();
  return now.getMonth() + 1 >= 6 ? now.getFullYear() - 1 : now.getFullYear() - 2;
})();

const INCOME_SRC = {
  work: {
    where: '<a href="https://www.nhis.or.kr" target="_blank" rel="noopener">국민건강보험</a> 「보험료 조회 › <b>직장보험료 조회</b>」',
    what: '<b>보수월액</b> — 세전 월급',
    when: '<b>공고일 시점</b> · 지금 받는 월급 기준',
    why: '공고문 [별표3] — 상시근로자 소득은 여러 기관 자료 중 <b>①국민건강보험공단</b> 자료를 1순위로 반영합니다.',
  },
  biz: {
    where: '<a href="https://www.hometax.go.kr" target="_blank" rel="noopener">홈택스</a> 로그인 → 「My홈택스 › 민원증명 › <b>소득금액증명</b>」'
      + '<span class="hint"> (검색창에 “소득금액증명”을 쳐도 바로 갑니다)</span>',
    what: '<b>사업소득금액 ÷ 12</b> — 통장에 들어온 돈이 아니라 <b>필요경비를 뺀 뒤</b>의 금액',
    when: `발급 화면의 <b>과세기간</b>에 <b>${bizTaxYear}년</b>(${bizTaxYear}.1.1~${bizTaxYear}.12.31)을 고르세요.`
      + ' 종합소득세는 5월에 연 1회만 신고해서, 이게 지금 뗄 수 있는 가장 최근 자료입니다.',
    why: '공고문 [별표3] — 프리랜서는 <b>기타사업소득</b>이고, 공적자료는 <b>국세청 종합소득(사업소득)</b>입니다. 건강보험 보수월액은 쓰이지 않습니다.',
  },
  both: {
    where: '건강보험 <b>보수월액</b> + 홈택스 <b>소득금액증명</b>',
    what: '보수월액 <b>＋</b> 사업소득금액 ÷ 12 — 두 값을 <b>더해서</b> 넣습니다',
    when: `근로분은 <b>현재 월급</b>, 사업분은 과세기간 <b>${bizTaxYear}년</b> 신고분`,
    why: '공고문 [별표3]은 근로소득·사업소득·재산소득·기타소득 <b>12가지를 합산</b>해 월평균소득을 산정합니다.',
  },
};

function renderIncomeSrc() {
  const box = $('#incomeSrc');
  const row = $('#pIncomeKind');
  if (!box || !row) return;
  const kind = INCOME_SRC[profile.incomeKind] ? profile.incomeKind : 'work';
  for (const b of row.querySelectorAll('.chip')) b.classList.toggle('on', b.dataset.kind === kind);
  const g = INCOME_SRC[kind];
  box.innerHTML = `<dl>
    <dt>어디서</dt><dd>${g.where}</dd>
    <dt>넣을 값</dt><dd>${g.what}</dd>
    <dt>기간</dt><dd>${g.when}</dd>
  </dl><p class="why">${g.why}</p>`;
}

function chipRow(container, options, selected, onToggle) {
  container.innerHTML = '';
  for (const o of options) {
    const c = el('button', 'chip' + (selected.includes(o.key) ? ' on' : ''), esc(o.label));
    c.onclick = () => onToggle(o.key);
    container.appendChild(c);
  }
}

function renderFilters() {
  chipRow($('#fStatus'), STATUSES, filters.status, (k) => { toggle(filters.status, k); renderAll(); });
  // «전체»가 켜진 상태가 기본(아무 계층도 안 고름). 계층을 고르면 전체가 꺼지고, 전체를 누르면 고른 것을 다 푼다
  chipRow($('#fTarget'), [{ key: '__all', label: '전체' }, ...TARGETS], filters.target.length ? filters.target : ['__all'], (k) => {
    if (k === '__all') filters.target = []; else toggle(filters.target, k);
    renderAll();
  });
  const agencies = [...new Set(listings.map(agencyOf))].sort().map((a) => ({ key: a, label: a }));
  chipRow($('#fAgency'), agencies, filters.agency, (k) => { toggle(filters.agency, k); renderAll(); });
  chipRow($('#fRegion'), REGIONS, filters.region, (k) => {
    if (filters.region.length === 1 && filters.region[0] === k) return;   // 둘 다 끄면 빈 목록이라 마지막 하나는 남긴다
    toggle(filters.region, k);
    filters.gu = filters.gu.filter((g) => filters.region.includes(GYEONGGI_SI.includes(g) ? '경기' : '서울'));
    renderAll();
  });
  const shown = (filters.region.length === 1 ? (filters.region[0] === '경기' ? GYEONGGI_SI : SEOUL_GU) : [...SEOUL_GU, ...GYEONGGI_SI]);
  const gus = shown.filter((g) => listings.some((l) => gusOf(l).includes(g))).map((g) => ({ key: g, label: g }));
  chipRow($('#fGu'), gus, filters.gu, (k) => { toggle(filters.gu, k); renderAll(); });
  // 자치구가 안 적힌 공고(대부분 SH 게시판 글)는 자치구를 골라도 함께 보인다.
  // 다른 구 공고처럼 보이지 않게 몇 건이 왜 섞였는지 알려 준다.
  const note = $('#guNote');
  if (note) {
    const noGu = listings.filter((l) => visibleKind(l) && noPlace(l)).length;
    note.hidden = !(filters.gu.length && noGu);
    note.textContent = `여러 곳을 한꺼번에 모집하는 공고 ${noGu}건은 어느 구를 골라도 함께 보여요.`;
  }
  $('#fSort').value = filters.sort;
  $('#fBudget').checked = filters.budgetOnly;
  $('#fEligible').checked = filters.eligibleOnly;
  $('#fAnnounce').checked = filters.showAnnouncements;
  $('#fIncomeFit').checked = filters.incomeFitOnly;
  $('#fEligibleOnly').checked = filters.eligibleOnly2;
}
const toggle = (arr, k) => { const i = arr.indexOf(k); i < 0 ? arr.push(k) : arr.splice(i, 1); };

/**
 * 접수기간을 알 수 없는 공고(SH 게시판 등, 일정이 첨부 공고문 안에만 있는 경우)는
 * 접수중·접수예정을 볼 때 함께 보여준다. 빼 버리면 진행 중인 공고를 통째로 놓친다.
 */
const passesAgency = (l) => !filters.agency.length || filters.agency.includes(agencyOf(l));

// 마감된 공고는 일주일 뒤 목록에서 사라진다.
// 데이터 자체는 지우지 않는다 — 지난 공고의 당첨 커트라인이 맞춤 점수 계산에 쓰인다.
const CLOSED_VISIBLE_DAYS = 7;

// 서류심사 대상자 발표도 같은 기간만 둔다 — 서류 제출은 발표 뒤 일주일 안팎이다
function withinClosedWindow(a) {
  if (a.status.key !== 'done' && a.status.key !== 'docs') return true;
  if (!a.status.until) return false;                    // 마감일을 모르면 오래된 것으로 본다
  return -(dayDiff(a.status.until) ?? 0) <= CLOSED_VISIBLE_DAYS;
}

/** 지역·구 필터. 구·시는 자기 지역 안에서만 좁힌다 — 수원시를 고른 채 서울을 켜도 서울 공고가 나와야 한다 */
function passesArea(l) {
  const region = l.region || '서울';
  if (!filters.region.includes(region)) return false;
  const gus = filters.gu.filter((g) => (GYEONGGI_SI.includes(g) ? '경기' : '서울') === region);
  // 구·시가 없는 공고는 어느 구를 골라도 함께 보인다 — 내 구 집이 들어 있을 수 있다 (메일 알림도 같은 규칙)
  return !gus.length || noPlace(l) || gusOf(l).some((g) => gus.includes(g));
}

function passesStatus(a) {
  if (!withinClosedWindow(a)) return false;
  // 종료는 칩이 없다. 상태를 좁히지 않았을 때만 목록 끝에 함께 보인다
  if (a.status.key === 'done') return STATUSES.every((s) => filters.status.includes(s.key)) || !filters.status.length;
  if (!filters.status.length) return true;
  if (filters.status.includes(a.status.key)) return true;
  const wantsOpen = filters.status.includes('live') || filters.status.includes('soon');
  return a.status.key === 'notice' && wantsOpen;
}

/**
 * 자격이 분명히 안 되는 공고인가.
 * 소득·자산 초과, 순위 3순위, 청년 유형인데 나이가 넘은 경우를 본다.
 * 판정할 수 없는 것은 '가능'으로 남겨 둔다 — 놓치는 편이 더 나쁘다.
 */
/** 청년 대상 공고 — 청년안심주택·청년 매입임대·행복주택 청년형 등 */
const isYouthOnly = (l) => /청년|대학생/.test(`${l.kindLabel ?? ''} ${l.name ?? ''}`);
// 행복주택은 청년 계층을 함께 뽑는다 — 내가 청년 나이면 본인만 무주택이면 된다
const youthPath = (l) => isYouthOnly(l) || (l.corner === 'happy' && myTiers().includes('청년'));
/** 등본의 모든 사람이 무주택이어야 하는 공고 — 국민주택·공공분양·공공임대 (민영 일반공급과 HUG 든든전세는 아니다).
 *  청년형은 신청자 본인만 무주택이면 된다(신혼부부형은 세대 전원) — 그래서 청년 공고는 막지 않고 사유만 단다 */
const needsHomelessHousehold = (l) => !youthPath(l) &&
  ((isRental(l) && l.kind !== 'HUG') || Rank.rankKindOf(l) === 'public' || l.kind === 'LH_SALE' || l.kind === 'MYHOME_SALE');

function clearlyIneligible(l, a) {
  if (a.income?.verdict === 'over') return true;
  if (profile.homeInHousehold === 'yes' && needsHomelessHousehold(l)) return true;
  const age = myAgeYears();
  if (isYouthOnly(l) && age != null && age > 39) return true;
  return false;
}

/** 당첨자 발표·서류심사 안내 같은 후속 공지는 기본으로 감춘다 */
const isRecruit = (l) => !l.noticeKind || l.noticeKind === '모집';
// 서류심사 대상자 발표는 진행 상태 칩으로 따로 고르므로 이 토글과 무관하게 통과시킨다
const visibleKind = (l) => filters.showAnnouncements || isRecruit(l) || isDocsNotice(l);
// «대상»은 «나는 청년이다»처럼 고른다. 그 계층 전용·우대 공고와 누구나 넣는 공고는 남기고,
// 다른 계층만 받는 공고(청년이면 «신혼·신생아 매입임대», «다자녀 전세임대», «신혼희망타운» 등)만 뺀다.
const OTHER_ONLY = [...TARGETS.map((t) => t.re), /고령자|어르신/];
const passesTarget = (l) => {
  if (!filters.target.length) return true;
  if (TARGETS.some((t) => filters.target.includes(t.key) && offersTarget(l, t))) return true;
  const text = `${l.name ?? ''} ${l.kindLabel ?? ''} ${l.subType ?? ''}`;
  return !OTHER_ONLY.some((re) => re.test(text));
};

/** 검색은 공고명·자치구·유형·주소·시행사를 한꺼번에 본다 */
const haystack = (l) =>
  `${l.name} ${gusOf(l).join(' ')} ${l.kindLabel ?? ''} ${l.subType ?? ''} ${l.address ?? ''} ${l.developer ?? ''} ${l.builder ?? ''}`.toLowerCase();
const matchesQuery = (l) => {
  const q = filters.q.trim().toLowerCase();
  if (!q) return true;
  return q.split(/\s+/).every((w) => haystack(l).includes(w));   // 여러 낱말은 모두 포함
};

function renderCorners() {
  const nav = $('#corners'); nav.innerHTML = '';
  // 왼쪽 필터를 적용한 모수로 코너별 건수를 센다 (탭을 눌러도 숫자가 흔들리지 않게)
  const pool = listings.filter((l) =>
    visibleKind(l) && matchesQuery(l) && passesAgency(l) && passesTarget(l) && passesArea(l) && passesStatus({ status: statusOf(l) }));
  const count = (key) => key === 'all' ? pool.length
    : key === 'scrap' ? listings.filter((l) => scraps.has(l.id)).length
    : pool.filter((l) => cornerOf(l) === key).length;

  const tabs = [
    { key: 'all', label: '전체', icon: '📋', desc: `${filters.region.join('·')}에서 지금 열려 있는 모든 공고입니다.` },
    { key: 'scrap', label: '스크랩', icon: '⭐', desc: '별표를 눌러 담아 둔 공고입니다. 이 브라우저에 저장됩니다.' },
    ...CORNERS,
  ];
  for (const c of tabs) {
    const n = count(c.key);
    const b = el('button', `corner-tab${filters.corner === c.key ? ' on' : ''}${n === 0 ? ' empty' : ''}`,
      `<span>${esc(c.label)}</span><span class="n">${n}</span>`);
    b.onclick = () => { filters.corner = c.key; renderAll(); };
    nav.appendChild(b);
  }
  $('#cornerDesc').textContent = tabs.find((c) => c.key === filters.corner)?.desc || '';
}

// 공고 한 건이 이상해서 analyze 가 터지면 목록 계산이 통째로 죽는다.
// 실제로 그렇게 화면이 빈 적이 있어, 터진 건만 따로 표시하고 나머지는 살린다.
let analyzeFailures = [];

/** 판정에 실패했을 때 쓰는 최소 형태 — 화면 코드가 그대로 받아 쓸 수 있어야 한다 */
const fallbackAnalysis = (l) => ({
  status: { key: 'notice', label: '표시 오류 — 원문을 확인하세요', until: l?.noticeDate ?? null, d: null },
  score: 0,
  reasons: [{ t: '이 공고를 판정하지 못했습니다', neg: true }],
  affordable: 0, pricedCount: 0,
  minPrice: null, maxPrice: null, minArea: null, maxArea: null, pyeong: null,
  rental: false, income: null, rank: null,
  minMonthly: null, maxMonthly: null,
  eligibleSpecial: [], me: false, myScore: null, cmpetAvg: null,
  failed: true,
});

function safeAnalyze(l) {
  try { return analyze(l); } catch (e) {
    analyzeFailures.push({ id: l?.id, msg: e.message });
    console.error('공고를 판정하지 못했습니다', l?.id, e);
    return fallbackAnalysis(l);
  }
}

function visible() {
  analyzeFailures = [];
  return listings
    .map((l) => ({ l, a: safeAnalyze(l) }))
    .filter(({ l, a }) => {
      // 스크랩 탭에서는 담아 둔 것을 상태와 무관하게 전부 보여준다
      if (filters.corner === 'scrap') return scraps.has(l.id);
      if (!visibleKind(l)) return false;
      if (!matchesQuery(l)) return false;
      if (!passesAgency(l)) return false;
      if (!passesTarget(l)) return false;
      if (!passesStatus(a)) return false;
      if (filters.corner !== 'all' && cornerOf(l) !== filters.corner) return false;
      if (!passesArea(l)) return false;
      if (filters.budgetOnly && a.pricedCount > 0 && a.affordable === 0) return false;
      if (filters.eligibleOnly && !a.eligibleSpecial.length) return false;
      if (filters.incomeFitOnly && a.income?.verdict === 'over') return false;
      if (filters.eligibleOnly2 && clearlyIneligible(l, a)) return false;
      return true;
    })
    .sort((x, y) => {
      // 소득·자산 초과로 흐리게 그리는 카드는 어떤 정렬이든 맨 아래로
      const dim = (x.a.income?.verdict === 'over') - (y.a.income?.verdict === 'over');
      if (dim) return dim;
      switch (filters.sort) {
        case 'deadline': {
          const rank = (a) => a.status.key === 'live' ? 0 : a.status.key === 'soon' ? 1 : a.status.key === 'result' || a.status.key === 'docs' ? 2 : 3;
          return (rank(x.a) - rank(y.a)) || ((x.a.status.d ?? 9e9) - (y.a.status.d ?? 9e9));
        }
        case 'recent': return (y.l.noticeDate || '').localeCompare(x.l.noticeDate || '');
        case 'priceAsc': return (x.a.minPrice ?? 9e9) - (y.a.minPrice ?? 9e9);
        case 'cmpetAsc': return (x.a.cmpetAvg ?? 9e9) - (y.a.cmpetAvg ?? 9e9);
        default: return y.a.score - x.a.score;
      }
    });
}

// 시작 화면의 지역 버튼(?r=)으로 들어오면 필터만 한 페이지로 보이고, 「N건 보기」(?go=1)를 눌러야 왼쪽 바 + 목록이 된다
const isStaged = () => { const q = new URLSearchParams(location.search); return view === 'list' && q.has('r') && !q.has('go'); };

let paintedMe = null;   // 목록을 그릴 때 맞춤 판정을 켰는지
function renderCards() {
  paintedMe = meReady();
  const rows = visible();
  const staged = isStaged();
  $('.layout').dataset.stage = staged ? 'setup' : 'results';
  $('#stageN').textContent = rows.length;
  if (staged) return;
  const cards = $('#cards'); cards.innerHTML = '';
  $('#empty').hidden = rows.length > 0;
  if (!rows.length) {
    // 지역·구를 좁혀서 0건이면, 다른 지역에는 있는지 알려 주고 바로 넓힐 수 있게 한다 (서울을 고른 채 «과천» 검색)
    const saved = [filters.gu, filters.region];
    filters.gu = []; filters.region = REGIONS.map((r) => r.key);
    const elsewhere = listings.length ? visible().length : 0;
    [filters.gu, filters.region] = saved;
    $('#empty').innerHTML = !listings.length ? '공고를 불러오는 중입니다…'
      : elsewhere ? `이 지역에는 맞는 공고가 없습니다. 다른 지역에 <b>${elsewhere}건</b> 있습니다. <button type="button" class="ghost small" id="widenArea">모든 지역 보기</button>`
      : '조건에 맞는 공고가 없습니다. 필터를 넓혀 보세요.';
    $('#widenArea')?.addEventListener('click', () => { filters.gu = []; filters.region = REGIONS.map((r) => r.key); renderAll(); });
  }

  const live = rows.filter((r) => r.a.status.key === 'live').length;
  const closing = (days) => rows.filter((r) => r.a.status.key === 'live' && r.a.status.d != null && r.a.status.d <= days).length;
  const soon = rows.filter((r) => r.a.status.key === 'soon').length;
  const fit = rows.filter((r) => r.a.affordable > 0).length;
  $('#summary').innerHTML = `
    <div class="stat"><b>${rows.length}</b><span>건 표시 중</span></div>
    <div class="stat urgent"><b>${closing(0)}</b><span>오늘 마감</span></div>
    <div class="stat urgent"><b>${closing(7)}</b><span>7일 안에 마감</span></div>
    <div class="stat"><b style="color:var(--accent)">${live}</b><span>지금 접수 중</span></div>
    <div class="stat"><b>${soon}</b><span>접수 예정</span></div>
    ${meReady() ? `<div class="stat"><b>${fit}</b><span>예산 안에 드는 타입 있음</span></div>` : ''}`;

  // 공고 하나가 이상해도 목록 전체가 사라지면 안 된다. 터진 것만 자리를 남긴다.
  let broke = 0;
  for (const { l, a } of rows) {
    try {
      cards.appendChild(cardOf(l, a));
    } catch (e) {
      broke++;
      console.error('카드를 그리지 못했습니다', l?.id, e);
      const c = el('div', 'card dim');
      c.innerHTML = `<div class="card-head"><div><h3>${esc(l?.name || '제목 없음')}</h3>
        <p class="sub">이 공고를 표시하는 중 문제가 생겼습니다 — 원문에서 확인해 주세요.</p></div></div>`;
      if (l?.noticeUrl) c.onclick = () => window.open(l.noticeUrl, '_blank', 'noopener');
      cards.appendChild(c);
    }
  }
  if (broke) console.warn(`${broke}건을 정상적으로 그리지 못했습니다.`);
}

/** 공고 행 왼쪽 칸 — 남은 날짜를 외벽 동 번호처럼 크게 쓴다 */
function slabOf(st, l) {
  const md = (iso) => iso ? `${Number(iso.slice(5, 7))}.${iso.slice(8, 10)}` : '';
  if (st.key === 'live') {
    if (st.d == null) return { cls: 's-live', big: '상시', kr: true, sub: st.until ? '접수 중' : '선착순 마감' };
    if (st.d === 0) return { cls: 's-today', big: 'D-0', sub: l?.closeTime ? `오늘 ${l.closeTime} 마감` : '오늘 마감' };
    return { cls: st.d <= 3 ? 's-near' : 's-live', big: `D-${st.d}`, sub: '마감까지' };
  }
  if (st.key === 'soon') return { cls: 's-soon', big: md(st.until), sub: st.d === 0 ? '오늘 시작' : '접수 시작' };
  if (st.key === 'result') return { cls: 's-wait', big: md(st.until), sub: '당첨 발표' };
  if (st.key === 'notice' || st.key === 'docs') return { cls: 's-notice', big: md(st.until) || '공고', kr: !st.until, sub: st.key === 'docs' ? '서류 대상 발표' : '공고일' };
  return { cls: 's-done', big: '마감', kr: true, sub: md(st.until) ? `${md(st.until)} 종료` : '접수 끝' };
}

function cardOf(l, a) {
  const c = el('div', 'card');
  const tier = a.score >= 70 ? 'hi' : a.score >= 45 ? 'mid' : 'lo';
  const st = a.status;
  const slab = slabOf(st, l);
  const mark = slab.cls === 's-today' ? 'today' : st.key === 'live' ? 'live' : st.key === 'done' ? 'done' : 'wait';
  // 외벽 숫자 칸이 상태를 말하므로, 어느 회차인지(특별공급·1순위 등)가 있을 때만 따로 적는다
  const phase = (st.key === 'live' || st.key === 'soon') && !/^(청약 )?접수/.test(st.label) ? st.label : '';
  c.classList.add(slab.cls);

  c.innerHTML = `
    <div class="dday"><b${slab.kr ? ' class="kr"' : ''}>${esc(slab.big)}</b><span>${esc(slab.sub)}</span></div>
    <div class="body">
    <div class="card-head">
      <div class="ttl">
        <h3><i class="mark ${mark}" aria-hidden="true"></i><button type="button" class="card-open">${esc(l.name)}</button></h3>
        <div class="where">${esc(guLabel(l) || l.areaName || '서울')} · ${esc(subOf(l) || l.kindLabel)}${l.units ? ` · 총 ${num(l.units)}${l.unitWord || '세대'}` : l.totalUnits ? ` · 총 ${num(l.totalUnits)}세대` : ''}</div>
        <div class="badges">
      ${phase ? `<span class="badge ${st.key === 'live' ? 'live' : 'soon'}">${esc(phase)}</span>` : ''}
      <span class="badge tag">${esc(l.kindLabel)}</span>
      ${l.noticeKind && l.noticeKind !== '모집' ? `<span class="badge">${esc(l.noticeKind)}</span>` : ''}
      ${l.staleFrom ? `<span class="badge stale" title="상류 API 장애로 새로 못 받아, ${new Date(l.staleFrom).toLocaleString('ko-KR')} 자료를 그대로 보여 주는 중입니다">옛 자료</span>` : ''}
      ${l.flags?.priceCap ? '<span class="badge">분양가상한제</span>' : ''}
      ${l.flags?.speculative ? '<span class="badge hot">투기과열</span>' : ''}
      ${a.cmpetAvg != null ? `<span class="badge ${a.cmpetAvg >= 20 ? 'hot' : ''}">경쟁률 ${a.cmpetAvg}:1</span>` : ''}
      ${a.rank?.rank === 1 ? '<span class="verdict ok">1순위</span>'
        : a.rank?.rank === 2 ? '<span class="verdict tight">2순위</span>'
        : a.rank?.rank === 3 ? '<span class="verdict over">3순위</span>' : ''}
      ${a.income?.verdict === 'nolimit' ? '<span class="verdict ok">소득·자산 기준 없음</span>'
        : a.income?.verdict === 'ok' ? `<span class="verdict ok">${a.income.bySolo ? '청년 기준 이내' : '소득 기준 이내'}</span>`
        : a.income?.verdict === 'tight' ? `<span class="verdict tight">${a.income.bySolo ? '청년 기준 아슬아슬' : '소득 기준 아슬아슬'}</span>`
        : a.income?.verdict === 'over' ? `<span class="verdict over">${esc(a.income.assetOver ? a.income.assetOver + ' 초과' : '소득 기준 초과')}</span>` : ''}
        </div>
      </div>
      <div class="kv">
        <div><span>${a.rental ? '보증금' : '분양가'}</span><b>${a.minPrice != null ? `${eok(a.minPrice)}${a.maxPrice !== a.minPrice ? ` ~ ${eok(a.maxPrice)}` : ''}` : noRentLabel(l)?.deposit || '공고문 참조'}</b></div>
        <div><span>${a.rental ? '월임대료' : '평당가'}</span><b>${a.rental
          ? (a.minMonthly != null ? `${num(a.minMonthly)}${a.maxMonthly !== a.minMonthly ? `~${num(a.maxMonthly)}` : ''}만원` : noRentLabel(l)?.monthly || '공고문 참조')
          : (a.pyeong ? `${num(a.pyeong)}만원` : '—')}</b></div>
        <div><span>전용면적</span><b>${a.minArea != null ? `${a.minArea} ~ ${a.maxArea}㎡` : '—'}</b></div>
        ${st.key === 'live' && st.until ? `<div><span>접수 마감</span><b>${fmtDate(st.until)}${l.closeTime ? ` ${l.closeTime}` : ''}</b></div>` : ''}
      </div>
      <div class="right">
        ${a.me ? `<div class="match ${tier}"><b>${a.score}</b><span>맞춤도</span></div>` : ''}
        <button class="star${scraps.has(l.id) ? ' on' : ''}" title="${scraps.has(l.id) ? '스크랩 해제' : '스크랩'}" aria-pressed="${scraps.has(l.id)}" data-scrap="${esc(l.id)}" aria-label="${scraps.has(l.id) ? '스크랩 해제' : '스크랩'}">${ICON.star}</button>
      </div>
    </div>
    <div class="reasons">${a.reasons.slice(0, 3).map((r) => `<span class="reason${r.neg ? ' neg' : ''}">${esc(r.t)}</span>`).join('')}
      ${a.rank?.need ? `<span class="reason neg">${esc(a.rank.need)}</span>` : ''}</div>
    </div>`;
  if (a.income?.verdict === 'over') c.classList.add('dim');
  c.onclick = (e) => {
    const id = e.target.closest('[data-scrap]')?.dataset.scrap;
    if (id) { e.stopPropagation(); toggleScrap(id); return; }
    openDrawer(l.id);
  };
  return c;
}

// ── 상세 패널 ────────────────────────────────────────────────────────
// 상세를 닫으면 열었던 자리로 키보드 포커스를 돌려준다
let focusBeforeOverlay = null;
// 상세를 열 때 주소 기록을 하나 쌓아, 휴대폰 뒤로 가기가 상세만 닫게 한다
let drawerPushed = false;

async function openDrawer(id) {
  const drawer = $('#drawer'); const panel = $('#drawerPanel');
  if (drawer.hidden) focusBeforeOverlay = document.activeElement;
  drawer.hidden = false;
  panel.focus();
  // 공고 하나를 가리키는 주소를 남겨 둔다 (#n=SH:310107). 이 주소로 바로 열린다.
  try {
    const url = `${location.pathname}${location.search}#n=${encodeURIComponent(id)}`;
    if (location.hash.startsWith('#n=')) history.replaceState(null, '', url);
    else { history.pushState(null, '', url); drawerPushed = true; }
  } catch { /* 무시 */ }
  panel.innerHTML = `<button class="close-x" data-close aria-label="닫기">${ICON.close}</button><p style="color:var(--text-3)">불러오는 중…</p>`;
  panel.scrollTop = 0;
  const l = listings.find((x) => x.id === id);
  if (!STATIC) {
    try {
      const res = await fetch(`/api/listing?id=${encodeURIComponent(id)}`);
      if (res.ok) Object.assign(l, await res.json());
    } catch { /* 캐시된 내용으로 표시 */ }
  }
  panel.innerHTML = drawerHTML(l, analyze(l));
}

/** 상세의 위치 지도 — 공고문 주소를 지도가 알아듣는 꼴(«시·구 + 도로명 번호» / «동 + 번지»)로 다듬어 띄운다.
 *  공고문 주소엔 단지명·«일원»·블록 번호가 붙어 그대로 넣으면 구글은 엉뚱한 곳을, 네이버는 «결과 없음»을 낸다 (mapq.js) */
const MOBILE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const mapUrls = (q, z) => {
  const u = encodeURIComponent(q);
  return {
    embed: `https://maps.google.com/maps?q=${u}&z=${z}&hl=ko&output=embed`,
    naver: MOBILE ? `https://m.map.naver.com/search2/search.naver?query=${u}` : `https://map.naver.com/p/search/${u}`,
    kakao: MOBILE ? `https://m.map.kakao.com/actions/searchView?q=${u}` : `https://map.kakao.com/?q=${u}`,
  };
};
const zoomOf = (m) => (m.rough ? 13 : m.precise ? 16 : 14);
const hintOf = (m) => (m.rough ? '구·시 단위 (공고문에 이 곳의 자세한 주소가 없어요)' : m.precise ? m.q : `${m.q} · 사업지구라 대략적인 위치예요`);
// 여러 구·시에 걸친 공고 — 구·시마다 지도 자리를 하나씩. 공고문에서 읽은 단지 주소(l.places)가 있으면 그것을 쓴다
function mapPlaces(l) {
  const prov = l.region === '경기' ? '경기도' : '서울특별시';
  const first = mapQuery(l.address, l.gu ? `${prov} ${l.gu}` : '');
  // 매입임대·든든전세처럼 주택형 줄마다 호수 주소가 있으면 («아파트 · 서울특별시 강동구 성내동 548-4 …») 그 주소들로 찍는다
  if (!first?.precise) {
    const seen = new Set();
    const units = (l.models || []).map((x) => /(?:서울특별시|경기도)\s.+/.exec(x.houseType || '')?.[0]).filter(Boolean)
      .map((a) => mapQuery(a)).filter((m) => m?.precise && !seen.has(m.q) && seen.add(m.q));
    if (units.length) return units.map((m) => ({ label: units.length > 1 ? m.q.split(' ').slice(-2).join(' ') : '', m }));
  }
  if (!(l.gus?.length > 1)) return first ? [{ label: '', m: first }] : [];
  return l.gus.map((gu) => {
    const own = l.places?.find((p) => p.gu === gu);
    const m = own ? mapQuery(own.address) : first && !first.rough && first.q.includes(gu) ? first : { q: `${prov} ${gu}`, precise: false, rough: true };
    return { label: gu, m: m || { q: `${prov} ${gu}`, precise: false, rough: true } };
  });
}
function mapSection(l) {
  const places = mapPlaces(l);
  if (!places.length) return '';
  const start = Math.max(0, places.findIndex((p) => p.m.precise));   // 정확한 주소가 있는 곳부터 띄운다
  const { m } = places[start];
  const u = mapUrls(m.q, zoomOf(m));
  const pick = places.length > 1 ? `<div class="chips map-pick" role="group" aria-label="지도에서 볼 구·시">${places.map((p, i) =>
    `<button type="button" class="chip${i === start ? ' on' : ''}" aria-pressed="${i === start}" data-mapq="${esc(p.m.q)}" data-mapz="${zoomOf(p.m)}" data-maph="${esc(hintOf(p.m))}">${esc(p.label)}</button>`).join('')}</div>` : '';
  return `<section>
    <h3>위치 <span class="hint" data-maphint>${places.length > 1 ? `${places.length}곳 · ` : ''}${esc(hintOf(m))}</span></h3>
    ${pick}
    <iframe class="drawer-map" title="${esc(m.q)} 지도" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${u.embed}"></iframe>
    <p class="map-links"><a data-map="naver" href="${u.naver}" target="_blank" rel="noopener">네이버 지도${ICON.ext}</a>
      <a data-map="kakao" href="${u.kakao}" target="_blank" rel="noopener">카카오맵${ICON.ext}</a></p>
    ${l.address && l.address.trim() !== m.q && places.length === 1 ? `<p class="lead small">공고문 주소: ${esc(l.address)}</p>` : ''}
  </section>`;
}
// 위치 버튼: 누른 구·시로 지도와 네이버·카카오 링크를 바꾼다
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mapq]');
  if (!b) return;
  const sec = b.closest('section'), u = mapUrls(b.dataset.mapq, b.dataset.mapz);
  for (const x of sec.querySelectorAll('[data-mapq]')) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }
  const f = sec.querySelector('iframe'); f.src = u.embed; f.title = `${b.dataset.mapq} 지도`;
  sec.querySelector('[data-map=naver]').href = u.naver;
  sec.querySelector('[data-map=kakao]').href = u.kakao;
  const n = sec.querySelectorAll('[data-mapq]').length;
  sec.querySelector('[data-maphint]').textContent = `${n}곳 · ${b.dataset.maph}`;
});

// 분양 공고는 주택형마다 취득세·대출 계산기로 바로 넘긴다 (분양가·면적·지역을 채워서)
const GG_REGULATED = (l) => /과천|광명|성남|의왕|하남/.test(l.gu || '') || /수원시\s*(영통|장안|팔달)|안양시\s*동안|용인시\s*수지/.test(l.address || '');
// '084.9871A' → '84A'
const typeName = (t) => { const n = parseFloat(t); return Number.isFinite(n) ? `${Math.floor(n)}${(String(t).match(/[A-Z]+$/i) || [''])[0]}` : String(t); };
function calcLinks(l, a, models) {
  if (a.rental) return '';
  const priced = models.filter((m) => m.priceManwon > 0);
  if (!priced.length) return '';
  const region = (l.region || '서울') === '서울' ? 'regulated' : GG_REGULATED(l) ? 'regulatedGg' : 'capital';
  const seen = new Set();
  const links = priced.filter((m) => !seen.has(m.houseType) && seen.add(m.houseType)).slice(0, 6).map((m) => {
    const q = new URLSearchParams({ price: m.priceManwon, region, mode: 'sale', over85: (m.exclusiveArea ?? 0) > 85 ? '1' : '0' });
    return `<a class="chip" href="calc.html?${q}">${esc(typeName(m.houseType))} · ${eok(m.priceManwon)}</a>`;
  }).join('');
  return `<p class="lead small" style="margin:10px 0 6px">당첨되면 취득세·대출·필요한 현금은? 주택형을 눌러 계산해 보세요.</p><div class="chips">${links}</div>`;
}

// LH 단지 정보의 «입주예정월»은 단지가 처음 입주한 달이다. 이미 지어진 단지의 예비입주자 공고에선
// «입주 예정 2020년 12월»처럼 지난 날짜가 나와 헷갈린다 → 공고일보다 앞이면 «첫 입주»로 적는다
function moveInLine(l) {
  const m = /^(\d{4})[.\-]?(\d{2})/.exec(String(l.moveIn || '').trim());
  if (!m) return '';
  const ym = `${m[1]}년 ${+m[2]}월`;
  const past = `${m[1]}-${m[2]}` < String(l.noticeDate || '').slice(0, 7);
  return `<p class="lead small" style="margin-top:8px">${past ? `첫 입주 ${ym} · 이미 지어진 단지라 당첨되면 빈 집이 생기는 대로 순번대로 들어가요` : `입주 예정 ${ym}`}</p>`;
}

function drawerHTML(l, a) {
  const w = windows(l);
  const budgetManwon = profile.budgetEok * 10000;

  const tl = scheduleOf(l);

  const models = (l.models || []).slice().sort((x, y) => (x.exclusiveArea ?? 0) - (y.exclusiveArea ?? 0));
  const hasSpecial = models.some((m) => m.specialUnits > 0);

  const priceOf = (m) => (a.rental ? (m.depositManwon ?? m.priceManwon) : m.priceManwon);
  const modelRows = models.map((m) => {
    const price = priceOf(m);
    const fits = price != null && price <= budgetManwon;
    const pp = pyeongPrice(m);
    return `<tr class="${!a.me ? '' : fits ? 'fit' : price != null ? 'over' : ''}">
      <td>${esc(m.houseType)}</td>
      <td>${m.exclusiveArea ?? '—'}</td>
      <td>${num(m.generalUnits)}</td>
      ${hasSpecial ? `<td>${num(m.specialUnits)}</td>` : ''}
      <td><b>${eok(price)}${a.rental && m.depositMaxManwon > price ? ` ~ ${eok(m.depositMaxManwon)}` : ''}</b></td>
      <td>${a.rental ? (m.monthlyManwon != null ? `${num(m.monthlyManwon)}${m.monthlyMaxManwon > m.monthlyManwon ? `~${num(m.monthlyMaxManwon)}` : ''}` : '—') : (pp ? num(pp) : '—')}</td>
      ${a.me ? `<td>${price == null ? '—' : fits ? '예산 내' : '초과'}</td>` : ''}
    </tr>`;
  }).join('');

  // 같은 문서의 PDF판이 함께 올라오는 경우가 많다. 웹에서 읽히는 PDF를 위로 올리고,
  // 짝이 있는 한글 파일은 중복임을 밝혀 덜 헷갈리게 한다.
  const fileKey = (n) => n.replace(/\.(pdf|hwpx?|xlsx?|docx?|zip)$/i, '').replace(/[\s_()\[\]]/g, '').toLowerCase();
  const raw = l.attachments || [];
  const pdfKeys = new Set(raw.filter((f) => /\.pdf$/i.test(f.name)).map((f) => fileKey(f.name)));
  const files = [...raw].sort((a, b) => {
    const rank = (f) => (/\.pdf$/i.test(f.name) ? 0 : pdfKeys.has(fileKey(f.name)) ? 2 : 1);
    return rank(a) - rank(b);
  });

  const filesSection = files.length ? `<section><h3>공고문 첨부</h3><div class="files">${files.map((f) => {
    const pdf = /\.pdf(\?|$)/i.test(f.url) || /\.pdf$/i.test(f.name);
    const hwp = /\.hwpx?(\?|$)/i.test(f.url) || /\.hwpx?$/i.test(f.name);
    // 기관 서버가 첨부를 모두 attachment로 내려보내 브라우저 미리보기가 막힌다.
    // PDF는 구글 뷰어를 거쳐 웹에서 바로 읽고, 한글 파일은 그대로 내려받는다.
    // 기관이 문서뷰어를 제공하면(SH) 그대로 쓰고, 아니면 PDF만 구글 뷰어를 거친다
    const href = f.viewer ? f.url
      : pdf ? `https://docs.google.com/viewer?embedded=true&url=${encodeURIComponent(f.url)}` : f.url;
    return `<a class="file" href="${esc(href)}" target="_blank" rel="noopener">
      <span class="ico">${ICON.file}${pdf ? 'PDF' : hwp ? 'HWP' : '파일'}</span>
      <span class="nm">${esc(f.name)}${!pdf && pdfKeys.has(fileKey(f.name)) ? ' <span class="dupe">· 위 PDF와 같은 문서</span>' : ''}</span>
      <span class="go">${f.viewer || pdf ? '미리보기' : '내려받기'}${ICON.ext}</span>
      ${pdf && !f.viewer ? `<span class="alt" data-dl="${esc(f.url)}" title="파일로 내려받기" aria-label="파일로 내려받기">${ICON.download}</span>` : ''}
    </a>`;
  }).join('')}</div></section>` : '';

  const cmpetRows = (l.cmpet || []).map((r) => `<tr>
      <td>${esc(r.HOUSE_TY || '—')}</td>
      <td>${esc(r.RESIDE_SENM || r.SPSPLY_KND_NM || r.RESIDNT_PRIOR_SENM || '—')}</td>
      <td>${esc(r.SUBSCRPT_RANK_CODE ? r.SUBSCRPT_RANK_CODE + '순위' : '—')}</td>
      <td>${num(Number(r.SUPLY_HSHLDCO ?? r.SPSPLY_KND_HSHLDCO))}</td>
      <td>${num(Number(r.REQ_CNT))}</td>
      <td><b>${esc(r.CMPET_RATE ?? '—')}</b></td>
    </tr>`).join('');

  const scoreRows = (l.score || []).map((r) => `<tr>
      <td>${esc(r.HOUSE_TY)}</td><td>${esc(r.RESIDE_SENM || '—')}</td>
      <td>${esc(r.LWET_SCORE)}</td><td>${esc(r.AVRG_SCORE)}</td><td>${esc(r.TOP_SCORE)}</td>
      ${a.myScore == null ? '' : `<td>${Number(r.LWET_SCORE) > 0 ? (a.myScore >= Number(r.LWET_SCORE) ? '<b style="color:var(--good)">내 가점 통과</b>' : `<span style="color:var(--hot)">${Number(r.LWET_SCORE) - a.myScore}점 부족</span>`) : '—'}</td>`}
    </tr>`).join('');

  const spOffered = SPECIAL_TYPES.filter((t) => models.some((m) => (m.special?.[t.field] || 0) > 0));

  return `
  <button class="close-x" data-close aria-label="닫기">${ICON.close}</button>
  <h2>${esc(l.name)}
    <button class="star${scraps.has(l.id) ? ' on' : ''}" title="${scraps.has(l.id) ? '스크랩 해제' : '스크랩'}" aria-pressed="${scraps.has(l.id)}" data-scrap="${esc(l.id)}" aria-label="${scraps.has(l.id) ? '스크랩 해제' : '스크랩'}">${ICON.star}</button>
    <button class="share" title="이 공고 링크 복사" aria-label="이 공고 링크 복사" data-share="${esc(l.id)}">${ICON.link}</button>
  </h2>
  <p class="lead small">${esc(l.gus?.length > 1 ? `${l.gus.join(' · ')} — ${l.gus.length}개 구·시에 단지가 있습니다` : l.address || '')}</p>
  <div class="badges" style="margin-top:10px">
    <span class="badge ${a.status.key === 'live' ? 'live' : (a.status.key === 'soon' || a.status.key === 'notice' || a.status.key === 'docs') ? 'soon' : 'done'}">${esc(a.status.label)}</span>
    <span class="badge tag">${esc(l.kindLabel)}${subOf(l) ? ' · ' + esc(subOf(l)) : ''}</span>
    ${l.units ? `<span class="badge">총 ${num(l.units)}${l.unitWord || '세대'}</span>` : l.totalUnits ? `<span class="badge">총 ${num(l.totalUnits)}세대</span>` : ''}
    ${l.flags?.priceCap ? '<span class="badge">분양가상한제</span>' : ''}
    ${l.flags?.speculative ? '<span class="badge hot">투기과열지구</span>' : ''}
    ${l.flags?.regulated ? '<span class="badge hot">조정대상지역</span>' : ''}
  </div>

  ${a.rank ? `<section>
    <h3>일반공급 순위</h3>
    <p class="lead small">
      ${a.rank.rank ? `<span class="verdict ${a.rank.rank === 1 ? 'ok' : a.rank.rank === 2 ? 'tight' : 'over'}">${esc(a.rank.label)}</span>` : `<span class="verdict tight">${esc(a.rank.label)}</span>`}
      &nbsp; ${esc(a.rank.why)}
      ${a.rank.need ? `<br><span class="fineprint">${esc(a.rank.need)}</span>` : ''}
    </p>
  </section>` : ''}

  ${a.income?.verdict === 'nolimit' ? `<section>
    <h3>소득 · 자산 기준</h3>
    <p class="lead small"><span class="verdict ok">기준 없음</span> &nbsp; ${esc(a.income.note ?? '')}</p>
  </section>` : ''}

  ${a.income && a.income.verdict !== 'unknown' && a.income.verdict !== 'nolimit' ? `<section>
    <h3>소득 · 자산 기준</h3>
    <p class="lead small">
      <span class="verdict ${a.income.verdict}">${a.income.verdict === 'ok' ? '기준 이내' : a.income.verdict === 'tight' ? '아슬아슬' : '초과'}</span>
      &nbsp; ${a.income.bySolo ? '본인 소득' : '세대 소득'} <b>${a.income.myPercent}%</b> · ${esc(a.income.rule ?? '')} 기준 <b>${a.income.thresholdPercent}%</b>
      ${a.income.thresholdWon ? `(월 ${a.income.thresholdWon.toLocaleString('ko-KR')}원)` : ''}
      ${a.income.assetOver ? `<br><b>${esc(a.income.assetOver)} 한도를 넘습니다.</b>` : ''}
      ${a.income.bySolo ? '<br><span class="fineprint">이 유형의 청년 계층은 본인 소득만 보므로 1인가구 기준으로 계산했습니다.</span>' : ''}
      ${a.income.newbornBonusPct ? `<br><span class="fineprint">출산자녀 가산으로 기준이 ${a.income.newbornBonusPct}%p 올라간 값입니다.</span>` : ''}
      ${a.income.assetLimit != null ? `<br><span class="fineprint">${a.income.assetBySolo ? '본인' : '세대'} 총자산 한도 ${a.income.assetLimit.toLocaleString('ko-KR')}만원${a.income.carLimit ? ` · 자동차 ${a.income.carLimit.toLocaleString('ko-KR')}만원` : ''}</span>` : ''}
    </p>
    ${a.income.note ? `<p class="fineprint">${esc(a.income.note)}</p>` : ''}
    <p class="fineprint">${STD?.urban?.year ?? ''}년 공표 기준(${esc(a.income.basis ?? '')})으로 계산했습니다. 공고마다 우선공급 계층·면적별 예외가 있으니 최종 자격은 공고문을 확인하세요.
      ${a.income.source ? `<a href="${esc(a.income.source)}" target="_blank" rel="noopener">기준 출처${ICON.ext}</a>` : ''}</p>
  </section>` : ''}

  <section>
    <h3>내 조건 맞춤도${a.me ? ` ${a.score}점` : ''}</h3>
    ${a.me ? '' : `<p class="lead small">${signedIn() ? '' : '로그인하고 '}<b>내 조건</b>을 넣으면 맞춤도와 순위, 소득 기준을 계산합니다.</p>`}
    <div class="reasons">${a.reasons.map((r) => `<span class="reason${r.neg ? ' neg' : ''}">${esc(r.t)}</span>`).join('')}</div>
    ${spOffered.length ? `<p class="lead small" style="margin-top:10px">이 단지의 특별공급: ${spOffered.map((t) => esc(t.label)).join(' · ')}</p>` : ''}
  </section>

  <section>
    <h3>청약 일정</h3>
    <div class="timeline">${tl.map((t) => {
      const cls = t.to < TODAY ? 'past' : (t.from <= TODAY && TODAY <= t.to) ? 'now' : 'next';
      const d = dayDiff(t.from);
      const dd = cls === 'next' ? ` · D-${d}` : cls === 'now' ? ' · 진행중' : '';
      return `<div class="tl ${cls}"><div class="dot"></div><div class="lbl">${esc(t.lbl)}${dd}</div>
        <div class="dt">${fmtDate(t.from)}${t.to !== t.from ? ` ~ ${fmtDate(t.to)}` : ''}${t.win && l.closeTime ? ` <b>${l.closeTime}까지</b>${l.closeTimeNote ? ` <span class="fineprint">(${esc(l.closeTimeNote)})</span>` : ''}` : ''}</div></div>`;
    }).join('')}</div>
    ${moveInLine(l)}
  </section>

  ${mapSection(l)}

  ${filesSection}

  <section>
    <h3>${a.rental ? '주택형별 공급 · 임대조건' : '주택형별 공급 · 분양가'}</h3>
    ${models.length ? `<div class="tablewrap"><table>
      <thead><tr><th>주택형</th><th>전용㎡</th><th>${a.rental ? '세대수' : '일반'}</th>${hasSpecial ? '<th>특공</th>' : ''}<th>${a.rental ? '보증금' : '분양가'}</th><th>${a.rental ? '월세(만)' : '평당(만)'}</th>${a.me ? '<th>내 예산</th>' : ''}</tr></thead>
      <tbody>${modelRows}</tbody></table></div>` : '<p class="lead small">주택형 정보가 아직 없습니다.</p>'}
    ${calcLinks(l, a, models)}
    ${l.rent && a.rental && !models.some((m) => m.monthlyManwon != null) ? `<p class="lead small" style="margin-top:8px">공고문 임대조건 표: 보증금 ${eok(l.rent.depositMin)}${l.rent.depositMax !== l.rent.depositMin ? ` ~ ${eok(l.rent.depositMax)}` : ''}, 월 ${num(l.rent.monthlyMin)}${l.rent.monthlyMax !== l.rent.monthlyMin ? `~${num(l.rent.monthlyMax)}` : ''}만원 <span class="fineprint">(계층·주택형별 금액은 공고문 확인)</span></p>` : ''}
  </section>

  ${cmpetRows ? `<section><h3>청약 경쟁률</h3><div class="tablewrap"><table>
    <thead><tr><th>주택형</th><th>구분</th><th>순위</th><th>공급</th><th>접수</th><th>경쟁률</th></tr></thead>
    <tbody>${cmpetRows}</tbody></table></div></section>` : ''}

  ${scoreRows ? `<section><h3>당첨 가점${a.myScore == null ? '' : ` (내 가점 ${a.myScore}점)`}</h3><div class="tablewrap"><table>
    <thead><tr><th>주택형</th><th>지역</th><th>최저</th><th>평균</th><th>최고</th>${a.myScore == null ? '' : '<th>판정</th>'}</tr></thead>
    <tbody>${scoreRows}</tbody></table></div></section>` : ''}

  <section>
    <h3>사업 정보</h3>
    <div class="kv" style="grid-template-columns:repeat(2,1fr);gap:10px">
      ${l.developer ? `<div><span>시행사</span><b>${esc(l.developer)}</b></div>` : ''}
      ${l.builder ? `<div><span>시공사</span><b>${esc(l.builder)}</b></div>` : ''}
      ${l.tel ? `<div><span>문의</span><b>${esc(l.tel)}</b></div>` : ''}
      ${l.noticeDate ? `<div><span>모집공고일</span><b>${fmtDate(l.noticeDate)}</b></div>` : ''}
    </div>
    <p style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">
      ${l.noticeUrl ? `<a href="${esc(l.noticeUrl)}" target="_blank" rel="noopener">${l.source === 'LH' ? 'LH 공고 원문' : '청약홈 공고 원문'}${ICON.ext}</a>` : ''}
      ${l.homepage ? `<a href="${esc(l.homepage)}" target="_blank" rel="noopener">분양 홈페이지${ICON.ext}</a>` : ''}
    </p>
  </section>`;
}

// ── 프로필 모달 ──────────────────────────────────────────────────────
function openProfile() {
  setVal('#pBirth', profile.birthYm || '');
  setVal('#pMarriage', profile.marriageDate || '');
  setVal('#pNoHouseSince', profile.noHouseSince || '');
  setVal('#pAccountYm', profile.accountYm || '');
  setVal('#pFamily', profile.family);
  setVal('#pHousehold', profile.householdCount ?? '');
  setVal('#pNewborn', profile.newbornCount ?? '');
  setVal('#pChildren', profile.children ?? '');
  setVal('#pPayments', profile.payments ?? '');
  setVal('#pDeposit', profile.depositManwon ?? '');
  setVal('#pIncome', profile.incomeManwon ?? '');
  setVal('#pSolo', profile.soloIncomeManwon ?? '');
  setVal('#pSoloAsset', profile.soloAssetManwon ?? '');
  setVal('#pRealEstate', profile.realEstateManwon ?? '');
  setChk('#pDual', !!profile.dualIncome);
  setVal('#pAsset', profile.assetManwon ?? '');
  setVal('#pCar', profile.carManwon ?? '');
  setVal('#pSoloCar', profile.soloCarManwon ?? '');
  setVal('#pBudget', profile.budgetEok);
  setVal('#pAreaMin', profile.areaMin);
  setVal('#pAreaMax', profile.areaMax);
  $('#pResidence').value = profile.residence;
  setVal('#pResidenceCity', profile.residenceCity || '');
  setVal('#pMovedIn', profile.movedInYm || '');
  $('#pCityWrap').hidden = profile.residence !== '경기';
  movedInText(profile.residence);
  try {
    renderProfileChips();
    renderIncomeSrc();
    renderOwnedBefore();
    renderYN();
    updateHints();
    updateScoreOut();
    updateIncomeOut();
  } catch (e) {
    console.error('내 조건 창을 채우다 실패했습니다', e);   // 창은 그래도 연다
  }
  $('#profileModal').hidden = false;
}

// 예·아니요 칩 — 같은 걸 다시 누르면 '모름'으로 돌아간다
function renderYN() {
  for (const row of document.querySelectorAll('#profileModal .chips.yn')) {
    for (const b of row.querySelectorAll('.chip')) b.classList.toggle('on', profile[row.dataset.field] === b.dataset.v);
  }
}
for (const row of document.querySelectorAll('#profileModal .chips.yn')) {
  row.onclick = (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    const f = row.dataset.field;
    profile[f] = profile[f] === b.dataset.v ? null : b.dataset.v;
    renderYN(); updateHints();
  };
}

/** 입력한 사실로 부양가족 수와 특별공급을 짐작해 알려 준다 — 고르는 건 사용자 몫 */
function updateHints() {
  const p = formFromModal();
  const married = !!p.marriageDate;
  const kids = p.children ?? 0;
  const fam = $('#pFamilyHint');
  if (fam) fam.textContent = (married || kids) ? `배우자${married ? ' 1' : ' 0'} + 자녀 ${kids} = 최소 ${(married ? 1 : 0) + kids}명` : '';

  const box = $('#pSpecialHint');
  if (!box) return;
  if (profile.homeInHousehold === 'yes') {
    box.hidden = false;
    box.innerHTML = '<b>등본에 집 가진 사람이 있으면 특별공급은 신청할 수 없습니다.</b>';
    return;
  }
  const age = p.birthYm ? Math.floor(yearsBetween(`${p.birthYm}-01`) ?? 0) : null;
  const yearsMarried = married ? yearsBetween(p.marriageDate) : null;
  const sug = [];
  if (yearsMarried != null && yearsMarried <= 7) sug.push('newlywed');
  if ((p.newbornCount ?? 0) > 0) sug.push('newborn');
  if (kids >= 2) sug.push('multichild');
  if (age != null && age >= 19 && age <= 39) sug.push('youth');
  if (profile.ownedBefore === false && profile.homeInHousehold === 'no') sug.push('firstLife');
  const todo = sug.filter((k) => !profile.special.includes(k));
  if (!sug.length) { box.hidden = true; return; }
  const name = (k) => SPECIAL_TYPES.find((t) => t.key === k)?.label;
  box.hidden = false;
  box.innerHTML = `입력한 내용으로 보면 <b>${sug.map(name).join(' · ')}</b>에 해당할 수 있어요.`
    + (todo.length ? ` <button type="button" class="ghost small" data-special-apply>추천대로 고르기</button>` : ' 모두 골라 두었습니다.')
    + (sug.includes('firstLife') ? '<br><span class="hint">생애최초는 소득세를 5년 이상 낸 적이 있어야 합니다.</span>' : '');
  box.querySelector('[data-special-apply]')?.addEventListener('click', () => {
    for (const k of todo) if (!profile.special.includes(k)) profile.special.push(k);
    renderProfileChips(); updateHints();
  });
}

// 칩만 다시 그린다 — 입력 중인 숫자 필드 값을 건드리지 않기 위해
function renderProfileChips() {
  chipRow($('#pSpecial'), SPECIAL_TYPES, profile.special, (k) => { toggle(profile.special, k); renderProfileChips(); updateHints(); });
  chipRow($('#pGu'), [...SEOUL_GU, ...GYEONGGI_SI].map((g) => ({ key: g, label: g })), profile.gu, (k) => { toggle(profile.gu, k); renderProfileChips(); });
}

function formFromModal() {
  return {
    birthYm: valOf('#pBirth'),
    marriageDate: valOf('#pMarriage'),
    noHouseSince: valOf('#pNoHouseSince'),
    accountYm: valOf('#pAccountYm'),
    family: +valOf('#pFamily') || 0,
    householdCount: valOf('#pHousehold') === '' ? null : Number(valOf('#pHousehold')),
    newbornCount: valOf('#pNewborn') === '' ? 0 : Number(valOf('#pNewborn')),
    children: valOf('#pChildren') === '' ? null : Number(valOf('#pChildren')),
    payments: valOf('#pPayments') === '' ? null : Number(valOf('#pPayments')),
    depositManwon: valOf('#pDeposit') === '' ? null : Number(valOf('#pDeposit')),
  };
}

function updateIncomeOut() {
  const box = $('#incomeOut');
  if (!STD?.urban?.base) { box.textContent = '소득 기준표를 아직 불러오지 못했습니다.'; return; }
  const num = (id) => { const v = valOf('#' + id); return v === '' ? null : Number(v); };
  const size = Math.max(1, Number(valOf('#pHousehold')) || (Number(valOf('#pFamily')) || 0) + 1);
  const u = STD.urban.base, m = STD.median?.base;
  const uBase = u[Math.min(size, Math.max(...Object.keys(u).map(Number)))];
  const tier = Std.guessTier({ ageYears: myAgeYears(), special: profile.special });

  const hh = num('pIncome'), solo = num('pSolo');
  if (hh == null && solo == null) {
    box.innerHTML = `소득을 넣으면 공고마다 기준 대비 위치를 보여줍니다.
      <span class="sub">${STD.urban.year}년 기준 · ${size}인가구 도시근로자 100% = ${uBase.toLocaleString('ko-KR')}원
      ${m ? ` · 중위소득 100% = ${(m[Math.min(size, Math.max(...Object.keys(m).map(Number)))]).toLocaleString('ko-KR')}원` : ''}</span>`;
    return;
  }

  const lines = [];
  if (hh != null) {
    lines.push(`세대 기준 <b>도시근로자 약 ${Math.round(hh * 10000 / uBase * 100)}%</b>` +
      (m ? ` · <b>중위소득 약 ${Math.round(hh * 10000 / m[Math.min(size, Math.max(...Object.keys(m).map(Number)))] * 100)}%</b>` : ''));
  }
  if (solo != null && u[1]) {
    lines.push(`본인 기준 <b>도시근로자 약 ${Math.round(solo * 10000 / u[1] * 100)}%</b> <span class="hint">(1인가구 기준)</span>`);
  }
  box.innerHTML = `${lines.join('<br>')}
    <span class="sub">${STD.urban.year}년 기준 · ${size}인가구 · 계층 판정: ${esc(tier)}<br>
    행복주택 ${size === 1 ? 120 : size === 2 ? 110 : 100}% · 국민임대 ${size === 1 ? 90 : size === 2 ? 80 : 70}% ·
    청년안심주택 120% · 통합공공임대 중위 ${150 + (size === 1 ? 20 : size === 2 ? 10 : 0)}%</span>`;
}

function updateScoreOut() {
  const p = formFromModal();
  const nh = noHouseYearsOf(p), ac = accountYearsOf(p);
  const start = noHouseStart(p);
  const yr = (v) => `${Math.floor(v)}년 ${Math.round((v % 1) * 12)}개월`;
  const note = !p.birthYm
    ? '생년월을 넣으면 무주택 기간이 자동으로 계산됩니다.'
    : start > new Date()
      ? `만 30세(${start.getFullYear()}.${String(start.getMonth() + 1).padStart(2, '0')})가 되면 무주택 기간이 쌓이기 시작합니다.`
      : `무주택 기산일 ${localISO(start)} · ${yr(nh)}${p.accountYm ? ` / 통장 ${yr(ac)}` : ''}`;
  $('#scoreOut').innerHTML =
    `총 <b>${totalScore(p)}점</b> &nbsp;·&nbsp; 무주택 ${noHouseScore(nh, noHouseStarted(p))} + 통장 ${accountScore(ac)} + 부양가족 ${familyScore(p.family)}
     <span class="sub">${esc(note)}</span>`;
}

// ── 메일 알림 설정 ───────────────────────────────────────────────────
function openMail() {
  $('#mPrice').value = watchCfg['최대분양가_억'];
  $('#mDeposit').value = watchCfg['최대보증금_억'];
  $('#mAreaMin').value = watchCfg['전용면적_최소'];
  $('#mAreaMax').value = watchCfg['전용면적_최대'];
  $('#mUnpriced').checked = watchCfg['가격정보없어도_알림'] !== false;
  $('#mSpecialOnly').checked = (watchCfg['해당특별공급'] || []).length > 0;
  const u = Sync.user();
  $('#mSubscribe').checked = notifyEmail;
  $('#mSubscribe').disabled = !u;
  $('#mKakao').checked = notifyKakao;
  $('#mKakao').disabled = !u || !Sync.kakaoAvailable();   // 서버 준비 전에는 고를 수 없다
  $('#mKakao').closest('label').title = Sync.kakaoAvailable() ? '' : '카카오톡 알림은 준비 중이에요';
  $('#mKakaoNote').hidden = !(notifyKakao && !kakaoReady);
  $('#mLoginNote').hidden = !!u;
  // 계정에 이메일이 없으면(카카오) 받을 주소를 직접 받는다
  $('#mEmailRow').hidden = !u || !!u.email;
  $('#mEmail').value = alertEmail || '';
  renderMailChips();
  $('#mailMsg').textContent = '';
  $('#mailMsg').className = 'msg';
  if (Sync.kakaoConnected()) {   // 카카오 동의를 마치고 막 돌아왔다
    $('#mailMsg').className = 'msg ok';
    $('#mailMsg').textContent = '카카오톡 알림을 켰어요. 조건에 맞는 새 공고가 올라오면 카카오톡 «나와의 채팅»으로 보내 드려요.';
  }
  $('#mailManual').hidden = true;
  updateMailPreview();
  $('#mailModal').hidden = false;
}

/** 지금 올라와 있는 공고로 치면 몇 건이 이 조건에 걸리는지 — 서버와 같은 규칙(watch.js)으로 센다 */
function updateMailPreview() {
  const box = $('#mPreview');
  if (!box) return;
  const sp = specialFields();
  const note = $('#mSpecialNote');
  if (note) note.textContent = $('#mSpecialOnly').checked && !sp.length
    ? '내 조건 설정에서 특별공급을 먼저 골라 주세요. 지금은 이 조건을 쓰지 않습니다.'
    : '임대·게시판 공고는 특별공급 배정이 따로 없어 이 조건과 상관없이 받습니다.';
  const match = Watch.makeMatcher(collectMail(), GYEONGGI_SI);
  const open = listings.filter((l) => isRecruit(l) && ['live', 'soon'].includes(statusOf(l).key));
  const hits = open.filter(match);
  box.innerHTML = `지금 접수 중·예정인 공고 ${open.length}건 중 <b>${hits.length}건</b>이 이 조건에 맞습니다.`
    + (hits.length ? `<span class="sub">예: ${hits.slice(0, 3).map((l) => esc(l.name)).join(' · ')}</span>`
      : '<span class="sub">하나도 없으면 조건이 너무 좁을 수 있습니다. 금액·지역·종류를 넓혀 보세요.</span>');
}

function renderMailChips() {
  chipRow($('#mCorners'), CORNERS.map((c) => ({ key: c.key, label: c.label })),
    watchCfg['코너'], (k) => { toggle(watchCfg['코너'], k); renderMailChips(); updateMailPreview(); });
  chipRow($('#mRegion'), REGIONS, watchCfg['관심지역'], (k) => {
    toggle(watchCfg['관심지역'], k);
    watchCfg['관심자치구'] = watchCfg['관심자치구'].filter((g) => watchCfg['관심지역'].includes(GYEONGGI_SI.includes(g) ? '경기' : '서울'));
    renderMailChips(); updateMailPreview();
  });
  const on = watchCfg['관심지역'];
  chipRow($('#mGu'), [...(on.includes('경기') && on.length === 1 ? [] : SEOUL_GU), ...(on.includes('경기') ? GYEONGGI_SI : [])].map((g) => ({ key: g, label: g })),
    watchCfg['관심자치구'], (k) => { toggle(watchCfg['관심자치구'], k); renderMailChips(); updateMailPreview(); });
}

function collectMail() {
  return {
    ...watchCfg,
    '최대분양가_억': +$('#mPrice').value || 0,
    '최대보증금_억': +$('#mDeposit').value || 0,
    '전용면적_최소': +$('#mAreaMin').value || 0,
    '전용면적_최대': +$('#mAreaMax').value || 999,
    '가격정보없어도_알림': $('#mUnpriced').checked,
    '해당특별공급': $('#mSpecialOnly').checked ? specialFields() : [],
    '모집공고만': true,
    '관심지역': watchCfg['관심지역'],
  };
}

async function saveMail() {
  watchCfg = collectMail();
  localStorage.setItem('cheongyak.watch', JSON.stringify(watchCfg));
  notifyEmail = $('#mSubscribe').checked;
  localStorage.setItem('cheongyak.notifyEmail', notifyEmail ? '1' : '0');
  notifyKakao = $('#mKakao').checked;
  localStorage.setItem('cheongyak.notifyKakao', notifyKakao ? '1' : '0');
  if (!notifyKakao) kakaoReady = false;   // 끄면 서버의 토큰도 지운다 (Sync.push)
  alertEmail = $('#mEmail').value.trim();
  localStorage.setItem('cheongyak.alertEmail', alertEmail);
  if (notifyEmail && !Sync.user()?.email && !alertEmail) {
    const m = $('#mailMsg'); m.className = 'msg err';
    m.textContent = '알림을 받으려면 이메일 주소를 입력해 주세요.';
    return;
  }
  const msg = $('#mailMsg');

  if (STATIC) {
    // 공개 사이트에서는 계정(Supabase)이 저장소다. watch.json 은 로컬 개발용이라
    // 방문자에게 보일 일이 아니다 — 예전에는 JSON 을 붙여 넣으라고 띄웠다.
    if (!Sync.user()) {
      msg.className = 'msg ok';
      msg.textContent = '이 브라우저에 저장했습니다. 메일로 받으려면 로그인한 뒤 알림을 켜 주세요.';
      return;
    }
    try {
      await Sync.push({ profile, scraps: [...scraps], watch: watchCfg, notifyEmail, notifyKakao, email: alertEmail });
      if (notifyKakao && !kakaoReady) {
        // 카카오톡은 본인 동의가 있어야 보낼 수 있다 — 동의 화면에 다녀오면 이 창이 다시 열린다
        msg.className = 'msg ok';
        msg.textContent = '저장했어요. 카카오톡 알림 동의 화면으로 이동합니다…';
        try { sessionStorage.setItem('cheongyak.afterLogin', 'mail'); } catch { /* 못 남겨도 동의는 된다 */ }
        await Sync.connectKakaoTalk();
        return;
      }
      msg.className = 'msg ok';
      msg.textContent = notifyEmail && notifyKakao ? '계정에 저장했습니다. 새 공고가 올라오면 메일과 카카오톡으로 알려 드립니다.'
        : notifyEmail ? '계정에 저장했습니다. 조건에 맞는 새 공고가 올라오면 메일로 알려 드립니다.'
          : notifyKakao ? '계정에 저장했습니다. 조건에 맞는 새 공고가 올라오면 카카오톡으로 알려 드립니다.'
            : '계정에 저장했습니다.';
    } catch (e) {
      msg.className = 'msg err';
      msg.textContent = `저장하지 못했습니다: ${e.message}`;
    }
    return;
  }
  schedulePush();
  try {
    const res = await fetch('/api/watch', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(watchCfg),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || '저장 실패');
    msg.className = 'msg ok';
    msg.textContent = 'watch.json에 저장했습니다. 자동 동기화가 곧 GitHub에 올려 다음 갱신부터 반영됩니다.'
      + (Sync.user() ? ' 계정에도 저장했습니다.' : '');
  } catch (e) {
    msg.className = 'msg err';
    msg.textContent = `저장하지 못했습니다: ${e.message}`;
    $('#mailJson').textContent = JSON.stringify(watchCfg, null, 2);
    $('#mailManual').hidden = false;
  }
}

// ── 데이터 로드 ──────────────────────────────────────────────────────
async function load(refresh = false) {
  $('#status').textContent = refresh ? '청약홈에서 다시 가져오는 중…' : '불러오는 중…';

  let data;
  if (STATIC) {
    // 정적 배포: 빌드 시점 스냅샷을 읽는다
    const res = await fetch('data/listings.json', { cache: 'no-cache' });
    if (!res.ok) { $('#status').textContent = '데이터를 불러오지 못했습니다.'; return; }
    data = await res.json();
  } else {
    const res = await fetch(`/api/listings${refresh ? '?refresh=1' : ''}`);
    if (res.status === 428) { showSetup(); return; }
    data = await res.json();
    if (!res.ok) { $('#status').textContent = `오류: ${data.error}`; return; }
  }

  if (Array.isArray(data.corners) && data.corners.length) CORNERS = data.corners;
  if (data.standards) STD = data.standards;
  if (data.watch && !localStorage.getItem('cheongyak.watch')) watchCfg = { ...DEFAULT_WATCH, ...data.watch };
  listings = data.listings || [];
  meta = data;
  cutlineCache = null;

  // 예약 실행은 30분마다 걸어 두었지만 GitHub이 밀어서 실제로는 두세 시간에 한 번씩
  // 돈다. 그래서 주기를 약속하는 대신 자료가 실제로 몇 시간 전 것인지를 적는다.
  const t = new Date(data.builtAt || data.fetchedAt);
  const ageMin = Math.max(0, Math.round((Date.now() - t.getTime()) / 60000));
  const ago = ageMin < 1 ? '방금'
    : ageMin < 60 ? `${ageMin}분 전`
    : ageMin < 1440 ? `${Math.floor(ageMin / 60)}시간 전`
    : `${Math.floor(ageMin / 1440)}일 전`;
  const stale = ageMin > 720 ? ' · 갱신이 밀리고 있습니다' : '';
  const auto = STATIC ? '' : (data.autoRefreshMinutes ? ` · ${data.autoRefreshMinutes}분마다 자동 갱신` : '');
  const when = t.toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' });
  $('#status').textContent = `지난 공고 포함 ${listings.length}건 · ${ago} 갱신${stale}${auto}`;
  $('#status').title = STATIC
    ? `${when} 기준\n예약 실행은 30분 간격으로 걸어 두었지만, GitHub 사정으로 실제로는 보통 2~5시간에 한 번 돕니다.`
    : `${when} 기준`;

  renderSources(data.sources);

  const banner = $('#banner');
  const notes = [...(data.errors || [])];
  // 빌드가 남긴 진단 — 상류 장애나 파싱 회귀를 사용자에게도 알린다
  for (const i of (data.health?.issues || [])) {
    if (i.level === 'error' || i.level === 'warn') notes.push(i.text);
  }
  if (data.enriching) notes.push(`상세 정보(분양가·경쟁률) 수집 중 ${data.progress.done}/${data.progress.total} — 잠시 후 자동 갱신됩니다.`);
  banner.hidden = !notes.length;
  // 길게 늘어놓지 않는다 — 어느 기관이 문제인지만 한 줄로, 자세한 내용은 눌러서 본다
  const who = [['LH', /LH/], ['마이홈', /마이홈/], ['청약홈', /청약홈|\bAPT\b|URBTY|REMNDR/], ['SH', /\bSH\b|SH 공고/],
    ['청년안심주택', /청년안심|YOUTHSAFE/], ['사회주택', /사회주택|SOCO/], ['HUG', /HUG/]]
    .filter(([, re]) => notes.some((n) => re.test(n))).map(([k]) => k);
  const onlyEnrich = notes.length === 1 && data.enriching;
  const head = onlyEnrich ? notes[0]
    : `${who.length ? who.join('·') : '일부'} 공고를 이번에 못 받아 직전 자료로 보여 드려요. 다음 갱신 때 다시 시도해요.`;
  banner.innerHTML = onlyEnrich ? esc(head)
    : `<details><summary>${esc(head)} <span class="hint">자세히</span></summary><ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>`;

  renderAll();
  openFromHash();
  schedulePoll(data.enriching ? 6000 : POLL_MS);
}

// 서버가 주기적으로 새로 받아오므로, 화면도 알아서 따라간다
const POLL_MS = 3 * 60 * 1000;
let pollTimer = null;
function schedulePoll(ms) {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(() => load(false), ms);
}
// 탭으로 돌아오면 즉시 한 번 맞춘다
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(false); });

// 출처마다 사정이 다르다. '연결 안 됨'과 '지금 물량이 없음'을 한 덩어리로
// 묶으면, 멀쩡한데 고장난 줄 알게 된다.
const SOURCE_STATE = {
  ok:     { word: null },
  idle:   { word: '0건으로 조회됨 — 원본도 비었는지 확인해 보세요' },
  stale:  { word: '상류 장애 — 직전 자료를 보여 주는 중' },
  failed: { word: '연결되지 않았습니다' },
};

function renderSources(sources) {
  const box = $('#sources');
  if (!Array.isArray(sources) || !sources.length) { box.hidden = true; return; }
  box.hidden = false;

  const stateOf = (s) => s.state || (s.ok ? 'ok' : 'failed');
  const bad = sources.filter((s) => ['failed', 'stale'].includes(stateOf(s)));
  const idle = sources.filter((s) => stateOf(s) === 'idle');
  box.querySelector('summary').textContent = bad.length
    ? `데이터 연결 상태 — ${sources.length}개 중 ${bad.length}개 문제`
    : idle.length
      ? `데이터 연결 상태 — 모두 정상 (${idle.length}곳은 지금 물량 없음)`
      : `데이터 연결 상태 — ${sources.length}개 모두 정상`;
  if (bad.length) box.open = true;

  $('#sourceList').innerHTML = sources.map((s) => {
    const st = stateOf(s);
    const v = SOURCE_STATE[st] || SOURCE_STATE.ok;
    const note = s.note || v.word;
    return `
    <div class="source${st === 'ok' ? '' : ' off'}">
      <span class="dot ${SOURCE_STATE[st] ? st : 'ok'}" aria-hidden="true"></span>
      <div>
        <div class="nm">${esc(s.name)}${s.count ? ` <span class="hint">${s.count}건</span>` : ''}</div>
        <div class="use">${esc(s.use)}</div>
        <div class="org">${esc(s.org)}${s.required ? ' · 필수' : ''}${s.scraped ? ' · 게시판 직접 수집' : ''}${note ? ` · ${esc(note)}` : ''}</div>
      </div>
      <a href="${esc(s.url)}" target="_blank" rel="noopener">${s.scraped ? '원본' : st === 'failed' ? '활용신청' : '문서'}${ICON.ext}</a>
    </div>`;
  }).join('');
}

function renderAll() { renderMeCard(); renderCorners(); renderFilters(); renderCards(); renderMap(); renderCalendar(); renderLanding(); }

// ── 지도 ─────────────────────────────────────────────────────────────
// 공고에 좌표가 없어 구·시 단위로 모은다. 공고가 많은 곳일수록 건물이 크다.
let view = (() => { try { const v = localStorage.getItem('cheongyak.view'); return ['map', 'calendar'].includes(v) ? v : 'list'; } catch { return 'list'; } })();
let SHAPES = null;
let shapesLoading = null;
const regionOfGu = (g) => (GYEONGGI_SI.includes(g) ? '경기' : '서울');

function paintViewSeg() {
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === view));
  const ml = document.querySelector('.map-link span');
  if (ml) ml.textContent = view === 'map' ? '목록으로 보기' : '지도로 보기';
  $('.content').dataset.view = view;
}

// ── 내 달력 — 스크랩한 공고의 마감·서류·발표·계약 날짜만 ─────────────
let calMonth = TODAY.slice(0, 7);   // 'YYYY-MM'
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

/** 스크랩한 공고의 일정을 날짜별 항목으로 편다. 기간은 시작과 마감 두 날로 나눈다 */
function calendarEvents() {
  const ev = [];
  let missing = 0;
  for (const id of scraps) {
    const l = listings.find((x) => x.id === id);
    if (!l) { missing++; continue; }
    for (const t of scheduleOf(l)) {
      if (t.lbl === '모집공고') continue;
      const kind = /발표$/.test(t.lbl) ? 'result' : t.lbl === '서류 제출' ? 'paper' : t.lbl === '계약' ? 'contract' : 'due';
      if (t.from === t.to) ev.push({ date: t.from, kind, text: t.lbl, l });
      else {
        ev.push({ date: t.from, kind: 'start', text: `${t.lbl} 시작`, l });
        ev.push({ date: t.to, kind, text: kind === 'contract' ? '계약 끝' : `${t.lbl} 마감`, l });
      }
    }
  }
  ev.sort((a, b) => a.date.localeCompare(b.date) || a.l.name.localeCompare(b.l.name));
  return { ev, missing };
}

// 구글 캘린더 구독 — 주소는 누를 때 받아 오고, 화면을 다시 그려도 기억해 둔다
let calUrl = null;
let calSyncOpen = false;
let calMsg = '';
function calSyncPanel() {
  if (!Sync.enabled()) return '';
  return `<section class="cal-sync"><h3>캘린더 연동</h3>
    ${calUrl ? `<div class="cal-url"><input readonly value="${esc(calUrl)}" aria-label="구독 주소">
        <button type="button" class="primary" data-cal-copy>주소 복사</button>
        <a class="ghost btnlike" href="${esc(calUrl.replace(/^https:/, 'webcal:'))}">애플 캘린더</a>
        <a class="ghost btnlike" href="https://calendar.google.com/calendar/u/0/r/settings/addbyurl" target="_blank" rel="noopener">구글 캘린더</a></div>
      <p class="fineprint">구글은 주소를 복사해 「URL로 추가」에 붙여 넣으세요. <button type="button" class="linkish" data-cal-reset>새 주소로 바꾸기</button></p>`
    : calMsg ? '' : '<p class="fineprint">주소를 만드는 중…</p>'}
    ${calMsg ? `<p class="msg">${esc(calMsg)}</p>` : ''}
  </section>`;
}

async function getCalUrl(reset) {
  calMsg = '';
  try {
    await Sync.push({ profile, scraps: [...scraps], watch: watchCfg, notifyEmail, notifyKakao, email: alertEmail });   // 지금 스크랩이 서버에 있어야 달력에 나온다
    calUrl = await Sync.calendarUrl(reset);
    if (reset) calMsg = '새 주소입니다. 캘린더에 다시 추가하세요.';
  } catch (e) {
    calMsg = '주소를 만들지 못했습니다. 잠시 뒤 다시 눌러 주세요.';
    console.warn('달력 주소:', e.message);
  }
  renderCalendar();
}

function renderCalendar() {
  const box = $('#calendar');
  box.hidden = view !== 'calendar';
  if (view !== 'calendar') return;
  const { ev, missing } = calendarEvents();
  if (!scraps.size) {
    box.innerHTML = `<div class="cal-empty"><p>아직 스크랩한 공고가 없습니다.</p>
      <p class="fineprint">공고의 별을 누르면 그 공고의 접수 마감·서류 제출·당첨자 발표·계약 날짜가 이 달력에 모입니다.</p></div>`;
    return;
  }
  const byDate = {};
  for (const e of ev) (byDate[e.date] ??= []).push(e);

  const [y, m] = calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const iso = (d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const chip = (e) => `<button type="button" class="cal-ev ${e.kind}" data-open="${esc(e.l.id)}" title="${esc(e.l.name)} · ${esc(e.text)}"><span>${esc(e.text)}</span> ${esc(e.l.name)}</button>`;
  let cells = '';
  for (let i = 0; i < first.getDay(); i++) cells += '<div class="cal-cell pad"></div>';
  for (let d = 1; d <= days; d++) {
    const date = iso(d);
    const list = byDate[date] || [];
    const wd = (first.getDay() + d - 1) % 7;
    cells += `<div class="cal-cell${date === TODAY ? ' today' : ''}${date < TODAY ? ' past' : ''}${wd === 0 ? ' sun' : ''}">
      <span class="cal-d">${d}</span>${list.slice(0, 3).map(chip).join('')}${list.length > 3 ? `<span class="cal-more">+${list.length - 3}</span>` : ''}</div>`;
  }
  for (let i = (first.getDay() + days) % 7; i && i < 7; i++) cells += '<div class="cal-cell pad"></div>';

  // 오늘부터 다가오는 일정 — 휴대폰에서는 이 목록이 주된 보기다
  const upcoming = ev.filter((e) => e.date >= TODAY).slice(0, 40);
  let lastDate = '';
  const agenda = upcoming.map((e) => {
    const head = e.date !== lastDate ? `<h4>${Number(e.date.slice(5, 7))}.${Number(e.date.slice(8))} (${WEEK[new Date(e.date + 'T00:00').getDay()]})<span class="hint">${e.date === TODAY ? '오늘' : `D-${dayDiff(e.date)}`}</span></h4>` : '';
    lastDate = e.date;
    return `${head}<button type="button" class="ag-row ${e.kind}" data-open="${esc(e.l.id)}"><i aria-hidden="true"></i><b>${esc(e.text)}</b><span>${esc(e.l.name)}</span></button>`;
  }).join('');

  box.innerHTML = `
    <div class="cal-head">
      <div class="cal-nav">
        <button type="button" class="ghost small" data-cal="-1" aria-label="이전 달">${svgIc('<path d="M15 5l-7 7 7 7"/>')}</button>
        <h3>${y}년 ${m}월</h3>
        <button type="button" class="ghost small" data-cal="1" aria-label="다음 달">${svgIc('<path d="M9 5l7 7-7 7"/>')}</button>
        <button type="button" class="ghost small" data-cal="0">이번 달</button>
        ${Sync.enabled() ? `<button type="button" class="ghost small${calSyncOpen ? ' on' : ''}" data-cal-sync aria-expanded="${calSyncOpen}">캘린더 연동</button>` : ''}
      </div>
      <p class="cal-legend"><span><i class="due"></i>마감</span><span><i class="paper"></i>서류</span><span><i class="result"></i>발표</span><span><i class="contract"></i>계약</span><span><i class="start"></i>시작</span></p>
    </div>
    ${calSyncOpen ? calSyncPanel() : ''}
    <div class="cal-grid" role="grid" aria-label="${y}년 ${m}월 스크랩 일정">${WEEK.map((w) => `<div class="cal-w">${w}</div>`).join('')}${cells}</div>
    <section class="agenda"><h3>다가오는 일정 <span class="hint">스크랩 ${scraps.size - missing}건</span></h3>
      ${agenda || '<p class="fineprint">앞으로 남은 일정이 없습니다.</p>'}
      <p class="fineprint">접수가 끝나 목록에서 내려간 공고는 스크랩과 달력에서 자동으로 사라집니다.</p>
    </section>`;
}

// 지도 표시: 'dot' 숫자 동그라미(미니멀), 'bld' 입체 아파트
const MAP_MARK = 'dot';
async function renderMap() {
  const box = $('#map');
  box.hidden = view !== 'map';
  if (view !== 'map') return;
  if (!SHAPES) {
    box.innerHTML = '<p class="fineprint">지도를 불러오는 중…</p>';
    shapesLoading ??= fetch('map-shapes.json').then((r) => r.json());
    try { SHAPES = await shapesLoading; } catch { box.innerHTML = '<p class="fineprint">지도를 불러오지 못했습니다. 새로고침해 보세요.</p>'; shapesLoading = null; return; }
  }
  // 지도는 고른 곳과 상관없이 서울·경기 전체 건수를 보여 준다. 고른 곳은 아래 목록만 좁힌다
  const saved = [filters.gu, filters.region];
  filters.gu = []; filters.region = REGIONS.map((r) => r.key);
  const rows = visible();
  [filters.gu, filters.region] = saved;

  const stats = {};
  let noGu = 0;
  for (const { l, a } of rows) {
    if (!l.gu) { noGu++; continue; }
    for (const g of gusOf(l)) {
      const s = (stats[g] ??= { n: 0, today: 0, near: 0 });
      s.n++;
      if (a.status.key === 'live' && a.status.d === 0) s.today++;
      else if (a.status.key === 'live' && a.status.d != null && a.status.d <= 3) s.near++;
    }
  }
  const max = Math.max(1, ...Object.values(stats).map((s) => s.n));

  const panel = (key, title, shape) => {
    const regs = shape.regions;
    const total = regs.reduce((t, r) => t + (stats[r.name]?.n || 0), 0);
    const short = (n) => n.replace(/(시|군|구)$/, '');
    const fills = regs.map((r) => {
      const s = stats[r.name];
      const on = filters.gu.includes(r.name);
      const lv = s ? Math.min(4, Math.ceil((4 * s.n) / max)) : 0;   // 공고 수로 4단계 농도
      return `<path class="rg${s ? ` has lv${lv}` : ''}${on ? ' on' : ''}" d="${r.d}" data-gu="${esc(r.name)}"><title>${esc(r.name)} · ${s ? `${s.n}건${s.today ? ` (오늘 마감 ${s.today})` : ''}` : '공고 없음'}</title></path>`;
    }).join('');
    // 판상형 아파트 한 동 — 옥탑, 층마다 창 세 칸, 1층 출입구. 공고가 많을수록 높고 층이 많다
    // 숫자 동그라미 — 공고 수만큼 크다
    const dot = (rad, n) => `<circle class="gs" cx="0" cy="${-rad + 1.5}" r="${rad}"/><circle class="bd" cx="0" cy="${-rad}" r="${rad}"/><text class="dn" x="0" y="${(-rad + 4.6).toFixed(1)}" text-anchor="middle">${n}</text>`;
    const apartment = (w, h) => {
      // 비스듬히 본 아파트 한 동 — 앞면·옆면·지붕, 앞면엔 불 켜진 창. 공고가 많을수록 높다
      const d = Math.max(3, w * 0.28), k = d * 0.6;
      const floors = Math.max(2, Math.round(h / 8));
      const cw = (w - 5) / 2, step = (h - 8) / floors;
      let win = '';
      for (let i = 0; i < floors; i++) {
        for (let j = 0; j < 2; j++) win += `<rect class="wn" x="${(-w / 2 + 2.5 + j * cw).toFixed(1)}" y="${(-h + 4 + i * step).toFixed(1)}" width="${(cw - 1.5).toFixed(1)}" height="${Math.min(3, step - 2).toFixed(1)}" rx=".6"/>`;
      }
      const L = -w / 2, R = w / 2;
      return `<ellipse class="gs" cx="${(d / 2).toFixed(1)}" cy="1" rx="${(w / 2 + d).toFixed(1)}" ry="2.6"/>`
        + `<path class="sd" d="M${R} 0L${R + d} ${-k}V${-h - k}L${R} ${-h}Z"/>`
        + `<path class="tp" d="M${L} ${-h}L${L + d} ${-h - k}H${R + d}L${R} ${-h}Z"/>`
        + `<rect class="bd" x="${L}" y="${-h}" width="${w}" height="${h}"/>${win}`;
    };
    // 건물끼리 겹치면 조금씩 밀어 내고, 이름은 비어 있는 쪽(아래·오른쪽·왼쪽·위)에 놓는다
    const ms = regs.filter((r) => stats[r.name]).map((r) => {
      const s = stats[r.name];
      if (MAP_MARK === 'dot') { const d = Math.round(2 * (8 + 8 * Math.sqrt(s.n / max))); return { r, s, x: r.c[0], y: r.c[1], h: d, w: d }; }
      const h = Math.round(14 + 30 * Math.sqrt(s.n / max));
      return { r, s, x: r.c[0], y: r.c[1], h, w: Math.round(h * 0.66) };
    });
    const box = (m) => ({ x1: m.x - m.w / 2 - 2, x2: m.x + m.w / 2 + 2, y1: m.y - m.h - 2, y2: m.y + 2 });
    const hit = (a, b) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;
    for (let it = 0; it < 40; it++) {
      let moved = false;
      for (const a of ms) for (const b of ms) {
        if (a === b || !hit(box(a), box(b))) continue;
        const dx = (a.x - b.x) || 1, dy = (a.y - b.y) || 1;
        const k = 1.5 / Math.hypot(dx, dy);
        a.x += dx * k; a.y += dy * k; moved = true;
      }
      if (!moved) break;
    }
    const taken = ms.map(box);
    const labelOf = (m) => {
      const text = `${short(m.r.name)} ${m.s.n}`;
      const tw = [...text].reduce((t, ch) => t + (/[가-힣]/.test(ch) ? 12.5 : 7), 0);
      const spots = [
        { x: m.x, y: m.y + 14, anchor: 'middle', b: { x1: m.x - tw / 2, x2: m.x + tw / 2, y1: m.y + 2, y2: m.y + 16 } },
        { x: m.x + m.w / 2 + 4, y: m.y - m.h / 2 + 5, anchor: 'start', b: { x1: m.x + m.w / 2 + 2, x2: m.x + m.w / 2 + 6 + tw, y1: m.y - m.h / 2 - 7, y2: m.y - m.h / 2 + 7 } },
        { x: m.x - m.w / 2 - 4, y: m.y - m.h / 2 + 5, anchor: 'end', b: { x1: m.x - m.w / 2 - 6 - tw, x2: m.x - m.w / 2 - 2, y1: m.y - m.h / 2 - 7, y2: m.y - m.h / 2 + 7 } },
        { x: m.x, y: m.y - m.h - 5, anchor: 'middle', b: { x1: m.x - tw / 2, x2: m.x + tw / 2, y1: m.y - m.h - 17, y2: m.y - m.h - 2 } },
      ];
      const cost = (sp) => taken.filter((t) => hit(sp.b, t)).length;
      const best = spots.reduce((a, b) => (cost(b) < cost(a) ? b : a));
      taken.push(best.b);
      return `<text class="lbl${filters.gu.includes(m.r.name) ? ' on' : ''}" x="${Math.round(best.x)}" y="${Math.round(best.y)}" text-anchor="${best.anchor}" data-gu="${esc(m.r.name)}" aria-hidden="true"><tspan class="nm">${esc(short(m.r.name))}</tspan>${MAP_MARK === 'dot' ? '' : ` <tspan class="ct">${m.s.n}</tspan>`}</text>`;
    };
    // 큰 곳부터 좋은 자리를 차지한다
    const labels = [...ms].sort((a, b) => b.s.n - a.s.n).map(labelOf).join('');
    const marks = ms.map((m) => {
      const { r, s, w, h } = m;
      const cls = s.today ? 'today' : s.near ? 'near' : '';
      return `<g class="bld ${cls}${filters.gu.includes(r.name) ? ' on' : ''}" transform="translate(${Math.round(m.x)} ${Math.round(m.y)})" data-gu="${esc(r.name)}" role="button" tabindex="0" aria-pressed="${filters.gu.includes(r.name)}" aria-label="${esc(r.name)} 공고 ${s.n}건${s.today ? `, 오늘 마감 ${s.today}건` : ''}">
        <g class="b">${MAP_MARK === 'dot' ? dot(w / 2, s.n) : apartment(w, h)}</g></g>`;
    }).join('');
    const seoulInGg = shape.seoulOutline ? `<path class="seoul-area" d="${shape.seoulOutline}"><title>서울 — 왼쪽 지도에서 구별로 봅니다</title></path>` : '';
    return `<section class="map-panel">
      <h3>${title} <span class="hint">${total}건</span></h3>
      <svg viewBox="0 0 ${shape.w} ${shape.h}" role="group" aria-label="${title} 지도">${fills}${seoulInGg}${marks}${labels}</svg>
    </section>`;
  };

  box.innerHTML = `<div class="map-panels">
      ${panel('seoul', '서울', SHAPES.seoul)}
      ${panel('gyeonggi', '경기', SHAPES.gyeonggi)}
    </div>
    <p class="map-legend" aria-hidden="true"><span class="ramp"><i class="lv1"></i><i class="lv2"></i><i class="lv3"></i><i class="lv4"></i></span>공고 적음→많음
      <span><b class="near"></b>3일 내 마감</span><span><b class="today"></b>오늘 마감</span></p>
    <p class="fineprint map-note">구·시를 누르면 아래 목록이 그곳 공고로 좁혀집니다. 다시 누르면 풀립니다.
      여러 구·시에 단지가 있는 공고는 그곳마다 하나씩 셉니다.
      ${noGu ? `전세임대처럼 정해진 단지가 없거나 위치를 알 수 없는 ${noGu}건은 지도에 없고 목록에만 있습니다.` : ''}
      경계: 통계청 SGIS(2018), 공공누리 제1유형.</p>`;
  if (mapFocusPending && listings.length) { mapFocusPending = false; focusMap(); }
}
// 휴대폰은 필터가 위에 쌓여 지도가 첫 화면 아래로 밀린다. «공고지도»로 들어오거나 지도를 켜면 지도까지 내려 준다
let mapFocusPending = false;
const focusMap = () => { if (matchMedia('(max-width: 900px)').matches) requestAnimationFrame(() => $('#map').scrollIntoView({ block: 'start' })); };

function toggleMapGu(g) {
  toggle(filters.gu, g);
  // 지도에서 고른 곳만 목록에 남게, 고른 구·시가 있는 지역만 켠다. 다 풀면 서울·경기 둘 다
  const rs = [...new Set(filters.gu.map(regionOfGu))];
  filters.region = rs.length ? rs : REGIONS.map((r) => r.key);
  renderAll();
}


function showSetup() { $('#setup').hidden = false; $('#app').hidden = true; }
// 첫 화면(nado 청약)과 대시보드를 주소로 가른다. ?r=seoul|gyeonggi 는 지역, ?v=map 은 지도로 들어간다.
// 공고 하나를 가리키는 #n=… 주소는 첫 화면을 건너뛴다.
// 인스타·카톡은 링크에 ?fbclid=… 같은 꼬리표를 붙인다 — 우리 주소(r·v)가 없으면 첫 화면이다.
const onLanding = () => { const q = new URLSearchParams(location.search); return !q.has('r') && !q.has('v') && !/^#n=/.test(location.hash); };
function applyRoute() {
  const q = new URLSearchParams(location.search);
  const r = { seoul: '서울', gyeonggi: '경기' }[q.get('r')];
  if (r) { filters.region = [r]; filters.gu = filters.gu.filter((g) => regionOfGu(g) === r); }
  const v = q.get('v') === 'map' ? 'map' : r ? 'list' : null;   // 지역 버튼은 목록으로, 공고지도는 지도로
  if (v) { view = v; paintViewSeg(); }
  if (v === 'map') mapFocusPending = true;
}
function showApp() {
  $('#setup').hidden = true;
  const land = onLanding();
  $('#landing').hidden = !land;
  $('#app').hidden = land;
}
// 첫 화면 숫자는 들어간 뒤 보이는 숫자와 같은 셈법(기본 필터의 visible())으로 센다.
// 접수 중만 적으면 들어가서 «전체 42»를 보고 왜 숫자가 바뀌었는지 모른다
function renderLanding() {
  const rowsFor = (region) => {
    const saved = filters;
    filters = { ...defaultFilters(), region: region ? [region] : REGIONS.map((r) => r.key) };
    try { return visible(); } finally { filters = saved; }
  };
  for (const b of document.querySelectorAll('[data-live]')) {
    const rows = listings.length ? rowsFor(b.dataset.live || null) : [];
    const live = rows.filter((r) => r.a.status.key === 'live').length;
    b.textContent = listings.length ? (b.dataset.live ? live : rows.length) : '–';
    const all = b.closest('.land-tile').querySelector('[data-all]');
    if (all) all.textContent = !listings.length ? '' : b.dataset.live ? `전체 ${rows.length}건` : `서울·경기 ${rows.length}건`;
  }
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-route]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;   // 새 탭으로 여는 건 브라우저에 맡긴다
  e.preventDefault();
  history.pushState(null, '', a.getAttribute('href'));
  if (onLanding()) { filters = defaultFilters(); }
  window.scrollTo(0, 0); applyRoute(); showApp(); renderAll();
});
// 로고는 첫 화면으로 보내지 않고 보던 화면을 새로고침한다 (첫 화면은 위쪽 바·맨 아래 «첫 화면» 링크)
// 필터 고르기 화면(?r= 만 있는 단계)에서는 새로고침해도 같은 화면이라, 고른 조건 그대로 목록을 연다
$('#brandLink').addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  if (isStaged()) { $('#stageGo').click(); return; }
  location.replace(location.pathname + location.search);   // 열린 상세(#n=)는 닫고 다시 받는다
});
window.addEventListener('popstate', () => {
  // 뒤로 가기로 #n= 이 빠졌으면 떠 있는 상세·창을 닫는다
  if (!location.hash.startsWith('#n=')) { drawerPushed = false; closeOverlays(); }
  if (onLanding()) filters = defaultFilters();
  applyRoute(); showApp(); renderAll();
});

// ── 로그인 · 기기 간 동기화 ──────────────────────────────────────────
let notifyEmail = localStorage.getItem('cheongyak.notifyEmail') === '1';
// 카카오톡 알림 — 켰더라도 카카오 동의(토큰)가 계정에 있어야 실제로 간다
let notifyKakao = localStorage.getItem('cheongyak.notifyKakao') === '1';
let kakaoReady = false;
// 카카오 로그인은 이메일을 주지 않으므로 알림용 주소를 따로 받는다
let alertEmail = localStorage.getItem('cheongyak.alertEmail') || '';
let syncTimer = null;
let unsynced = false;   // 아직 계정에 저장되지 않은 변경이 있는지

function renderAuth(u) {
  if (paintedMe !== null && paintedMe !== meReady()) renderAll(); else renderMeCard();   // 로그인·로그아웃하면 맞춤 판정도 다시 그린다
  $('#btnAuth').textContent = u ? Sync.displayName().split('@')[0] : '로그인';
  $('#authedBox').hidden = !u;
  $('#anonBox').hidden = !!u;
  $('#authTitle').textContent = u ? '내 계정' : '로그인';
  if (u) $('#authEmail').textContent = Sync.displayName() + (u.email ? '' : ' (카카오)');
}

/** 로컬 변경을 서버에 반영 — 잦은 저장을 모아서 한 번에 보낸다 */
function schedulePush() {
  if (!Sync.user()) return;
  unsynced = true;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => pushNow().catch((e) => console.warn('동기화 실패:', e.message)), 1200);
}
async function pushNow() {
  clearTimeout(syncTimer);
  await Sync.push({ profile, scraps: [...scraps], watch: watchCfg, notifyEmail, notifyKakao, email: alertEmail });
  unsynced = false;
}
/** 이 기기에 남은 계정 자료를 지운다 — 같은 브라우저를 쓰는 다음 사람에게 보이거나 그 계정으로 올라가지 않게 */
function forgetLocal() {
  for (const k of ['profile', 'scraps', 'watch', 'notifyEmail', 'notifyKakao', 'alertEmail']) localStorage.removeItem(`cheongyak.${k}`);
}

/** 서버 설정을 받아 화면에 반영 */
async function pullAndApply() {
  const row = await Sync.pull();
  if (!row) { schedulePush(); return '이 계정의 첫 동기화입니다 — 지금 설정을 올렸습니다.'; }
  if (row.profile && Object.keys(row.profile).length) {
    profile = migrateProfile({ ...DEFAULT_PROFILE, ...row.profile });
    saveProfile();
  }
  if (Array.isArray(row.scraps)) { scraps = new Set(row.scraps); saveScraps(); }
  if (row.watch && Object.keys(row.watch).length) {
    watchCfg = { ...DEFAULT_WATCH, ...row.watch };
    localStorage.setItem('cheongyak.watch', JSON.stringify(watchCfg));
  }
  notifyEmail = !!row.notify_email;
  localStorage.setItem('cheongyak.notifyEmail', notifyEmail ? '1' : '0');
  kakaoReady = !!row.kakao_ready;
  notifyKakao = !!row.notify_kakao && kakaoReady;
  localStorage.setItem('cheongyak.notifyKakao', notifyKakao ? '1' : '0');
  if (row.email) { alertEmail = row.email; localStorage.setItem('cheongyak.alertEmail', alertEmail); }
  renderAll();
  return `불러왔습니다 — 스크랩 ${scraps.size}건.`;
}

const DOWN_MSG = '로그인 서버가 멈춰 있습니다. Supabase 프로젝트가 일시정지된 상태라, 대시보드에서 되살려야 합니다.';
// supabase-js 는 호스트가 죽어도 'Failed to fetch' 만 던진다. 사람이 읽을 말로 바꾼다.
const authError = (e) => (/failed to fetch|networkerror|load failed/i.test(e.message || '') ? DOWN_MSG : e.message);

// 무료 Supabase 프로젝트는 한동안 안 쓰면 자동으로 멈춘다. 그러면 호스트 이름조차
// 풀리지 않아 어느 버튼을 눌러도 아무 일도 안 일어난다 — 이유를 먼저 알린다.
// 집을 소유한 적 없는 사람에게 빈 날짜칸만 내밀면 뭘 넣으란 건지 알 수 없다.
// 소유 이력부터 묻고, 필요할 때만 날짜를 받는다. 기산일은 생년월·혼인일로 계산된다.
function renderOwnedBefore() {
  const row = $('#pOwnedBefore'), wrap = $('#pNoHouseWrap'), note = $('#pOwnedNote');
  if (!row) return;
  const owned = !!profile.ownedBefore;
  for (const b of row.querySelectorAll('.chip')) b.classList.toggle('on', (b.dataset.owned === 'yes') === owned);
  if (wrap) wrap.hidden = !owned;

  if (!note) return;
  const p = formFromModal();
  const start = noHouseStart(p);
  if (!p.birthYm) { note.textContent = '생년월을 넣으면 무주택 기간이 자동으로 계산됩니다.'; return; }
  if (!owned) {
    note.innerHTML = start > new Date()
      ? `넣을 것이 없습니다. 무주택 기간은 <b>만 30세(${start.getFullYear()}.${String(start.getMonth() + 1).padStart(2, '0')})</b>부터 쌓이기 시작합니다.`
        + ' 그 전에 혼인신고를 하면 그날부터 쌓입니다.'
      : `넣을 것이 없습니다. 생년월${p.marriageDate ? '·혼인신고일' : ''}로 기산일(<b>${localISO(start)}</b>)이 정해집니다.`;
  } else {
    note.textContent = p.noHouseSince
      ? '판 날과 만 30세(혼인 시 혼인신고일) 중 늦은 쪽부터 무주택 기간을 셉니다.'
      : '집을 판 날을 넣어 주세요. 그날부터 무주택 기간을 다시 셉니다.';
  }
}

function applyAuthAvailability() {
  const down = Sync.isReachable() === false;
  const kakaoOn = !down && Sync.hasProvider('kakao');
  $('#btnKakao').disabled = !kakaoOn;
  $('#btnKakao').style.opacity = kakaoOn ? '1' : '.45';
  $('#btnKakao').title = down ? '로그인 서버가 멈춰 있습니다'
    : kakaoOn ? '' : '카카오 로그인은 아직 설정 전입니다';

  const msg = $('#authMsg');
  if (down) {
    msg.className = 'msg warn';
    msg.innerHTML = '<b>로그인 서버가 멈춰 있습니다.</b><br>'
      + '무료 Supabase 프로젝트가 장기 미사용으로 일시정지된 상태라 로그인이 안 됩니다. '
      + '<a href="https://supabase.com/dashboard/project/qihmovkyudfwvdjraagm" target="_blank" rel="noopener">대시보드</a>'
      + '에서 되살리면 바로 복구됩니다.<br>'
      + '<span class="hint">그동안에도 내 조건·스크랩은 이 브라우저에 그대로 저장되니 사이트는 평소처럼 쓰시면 됩니다.</span>';
  } else {
    msg.textContent = ''; msg.className = 'msg';
  }
}

function openAuth() {
  renderAuth(Sync.user());
  applyAuthAvailability();
  $('#syncMsg').textContent = ''; $('#syncMsg').className = 'msg';
  $('#authModal').hidden = false;
  // 확인이 아직 안 끝났으면, 끝나는 대로 다시 칠한다
  Sync.whenProbed?.().then(applyAuthAvailability).catch(() => {});
}

// ── 이벤트 ───────────────────────────────────────────────────────────
$('#keySave').onclick = async () => {
  const msg = $('#keyMsg'); msg.className = 'msg'; msg.textContent = '확인 중…';
  const res = await fetch('/api/key', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ serviceKey: $('#keyInput').value }),
  });
  const data = await res.json();
  if (!res.ok) { msg.className = 'msg err'; msg.textContent = data.error; return; }
  msg.className = 'msg ok'; msg.textContent = '연결됐습니다. 공고를 불러옵니다…';
  showApp(); load(true);
};
$('#keyInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#keySave').click(); });

$('#btnRefresh').onclick = () => load(true);   // 목록만 다시 받기 (빠름)
// 정적 배포에서는 화면이 직접 기관에 물어볼 수 없다. 두 가지를 나눠 둔다.
//  · 새로고침 — 서버에 올라와 있는 최신 스냅샷을 다시 받는다 (브라우저 캐시 우회)
//  · 다시 수집 — 수집 작업을 돌리는 GitHub 작업 페이지를 연다
const RECOLLECT_URL = 'https://github.com/hhkim17/hhkim17.github.io/actions/workflows/refresh.yml';

if ($('#btnReload')) $('#btnReload').onclick = async () => {
  const b = $('#btnReload'); const msg = $('#reloadMsg');
  b.disabled = true; msg.textContent = '다시 받는 중…';
  const before = listings.length;
  try {
    await load(false);
    const t = meta?.builtAt ? new Date(meta.builtAt).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : '';
    msg.textContent = `${listings.length}건을 받았습니다${listings.length !== before ? ` (${before}건 → ${listings.length}건)` : ' · 바뀐 내용 없음'}${t ? ` · ${t} 기준` : ''}`;
  } catch (e) {
    msg.textContent = `받지 못했습니다: ${e.message}`;
  }
  b.disabled = false;
  setTimeout(() => { msg.textContent = ''; }, 8000);
};

if ($('#btnRecollect')) $('#btnRecollect').onclick = () => {
  window.open(RECOLLECT_URL, '_blank', 'noopener');
  $('#reloadMsg').textContent = 'GitHub 작업 페이지에서 Run workflow 를 누르면 3~5분 뒤 반영됩니다.';
};

// «내 맞춤» 메뉴(내 조건·내 달력·메일 알림)는 로그인부터. 카카오 로그인은 페이지를 다시 열기 때문에
// 누른 메뉴를 sessionStorage 에 적어 두고, 로그인되어 돌아오면 이어서 연다.
function needLogin(what) {
  if (!Sync.enabled() || Sync.user()) return false;
  try { sessionStorage.setItem('cheongyak.afterLogin', what); } catch { /* 못 남겨도 로그인 창은 연다 */ }
  openAuth();
  return true;
}
function resumeAfterLogin() {
  let what = null;
  try { what = sessionStorage.getItem('cheongyak.afterLogin'); sessionStorage.removeItem('cheongyak.afterLogin'); } catch { return; }
  if (!what) return;
  $('#authModal').hidden = true;
  if (what === 'profile') openProfile();
  else if (what === 'mail') openMail();
  else if (what === 'calendar' && view !== 'calendar') $('.me-menu [data-view="calendar"]')?.click();
}
if ($('#btnProfile')) $('#btnProfile').onclick = () => needLogin('profile') || openProfile();

if ($('#pOwnedBefore')) $('#pOwnedBefore').onclick = (e) => {
  const b = e.target.closest('.chip');
  if (!b) return;
  profile.ownedBefore = b.dataset.owned === 'yes';
  if (!profile.ownedBefore) setVal('#pNoHouseSince', '');   // 소유한 적 없으면 날짜는 지운다
  renderOwnedBefore();
  updateScoreOut();
  updateHints();
};

// 해당지역 거주기간 — 서울은 서울 전체, 경기는 시·군 단위로 이어서 센다 (등본 «전입일»은 마지막 이사 날짜라 다를 수 있다)
function movedInText(r) {
  const gg = r === '경기';
  $('#pMovedInLabel').textContent = gg ? '지금 시·군에 들어와 살기 시작한 달' : '서울에 들어와 살기 시작한 달';
  $('#pMovedInHint').textContent = gg ? '같은 시·군 안에서 이사한 건 이어서 셉니다. 등본 «주소 변동 이력»에서 확인' : '서울 안에서 구만 옮긴 건 이어서 셉니다. 등본 «주소 변동 이력»에서 확인';
}
$('#pResidence').addEventListener('change', () => { $('#pCityWrap').hidden = $('#pResidence').value !== '경기'; movedInText($('#pResidence').value); });

if ($('#pIncomeKind')) $('#pIncomeKind').onclick = (e) => {
  const b = e.target.closest('.chip');
  if (!b) return;
  profile.incomeKind = b.dataset.kind;
  renderIncomeSrc();
};
$('#btnMail').onclick = () => needLogin('mail') || openMail();
$('#mKakao').onchange = () => { $('#mKakaoNote').hidden = !($('#mKakao').checked && !kakaoReady); };
$('#btnAuth').onclick = openAuth;

$('#btnKakao').onclick = async () => {
  const msg = $('#authMsg');
  try { await Sync.signInWithKakao(); }
  catch (e) {
    msg.className = 'msg err';
    msg.textContent = /provider is not enabled/i.test(e.message)
      ? '카카오 로그인이 아직 켜져 있지 않습니다.'
      : authError(e);
  }
};

$('#btnSignOut').onclick = async () => {
  const msg = $('#syncMsg');
  // 이 기기 자료를 지우므로, 방금 바꾼 것부터 계정에 올린다
  if (unsynced) {
    try { await pushNow(); } catch {
      if (!confirm('방금 바꾼 내용을 계정에 저장하지 못했습니다.\n지금 로그아웃하면 그 내용은 사라집니다. 그래도 로그아웃할까요?')) return;
    }
  }
  try { await Sync.signOut(); } catch (e) { msg.className = 'msg err'; msg.textContent = `로그아웃하지 못했습니다. ${authError(e)}`; return; }
  forgetLocal();
  location.reload();
};
$('#btnDeleteAccount').onclick = async () => {
  if (!confirm('탈퇴하면 계정과 저장된 조건·스크랩·메일 알림 설정이 모두 지워지고 카카오 연결도 끊깁니다. 되돌릴 수 없습니다.\n정말 탈퇴할까요?')) return;
  const msg = $('#syncMsg');
  clearTimeout(syncTimer);   // 삭제 뒤에 밀린 저장이 나가지 않게 한다
  try {
    const unlinked = await Sync.deleteAccount();
    forgetLocal();
    alert(unlinked ? '탈퇴가 끝났습니다. 이용해 주셔서 감사합니다.'
      : '탈퇴가 끝났습니다. 계정과 저장된 내용은 모두 지웠습니다.\n\n카카오 연결은 자동으로 끊지 못했습니다. 카카오톡 설정 → 카카오계정 → 연결된 서비스 관리에서 이 사이트의 연결을 끊어 주세요.');
    location.reload();
  } catch (e) {
    msg.className = 'msg err';
    msg.textContent = '탈퇴하지 못했습니다. 잠시 뒤 다시 시도하거나 seoul.cheongyak.noreply@gmail.com 으로 알려 주세요.';
    console.warn('탈퇴 실패:', e.message);
  }
};

$('#btnSyncNow').onclick = async () => {
  const msg = $('#syncMsg'); msg.className = 'msg'; msg.textContent = '동기화 중…';
  try { msg.className = 'msg ok'; msg.textContent = await pullAndApply(); }
  catch (e) { msg.className = 'msg err'; msg.textContent = e.message; }
};
$('#mSave').onclick = saveMail;
$('#mPresets').onclick = (e) => {
  const k = e.target.closest('[data-preset]')?.dataset.preset;
  if (!k) return;
  watchCfg['코너'] = [...MAIL_PRESETS[k]];
  if (k !== 'buy') $('#mUnpriced').checked = true;   // 임대는 금액이 공고문에만 있는 경우가 많다
  renderMailChips(); updateMailPreview();
};
$('#mailModal').addEventListener('click', (e) => {
  if (e.target.closest('[data-mail-login]')) { $('#mailModal').hidden = true; $('#btnAuth').click(); }
  if (e.target.closest('[data-mail-from-profile]')) {
    $('#mPrice').value = profile.budgetEok; $('#mAreaMin').value = profile.areaMin; $('#mAreaMax').value = profile.areaMax;
    updateMailPreview();
  }
});
for (const id of ['mPrice', 'mDeposit', 'mAreaMin', 'mAreaMax', 'mUnpriced', 'mSpecialOnly']) on('#' + id, 'input', updateMailPreview);
$('#mailCopy').onclick = () => navigator.clipboard?.writeText($('#mailJson').textContent);
$('#fSort').onchange = (e) => { filters.sort = e.target.value; renderCards(); };
$('#fBudget').onchange = (e) => { filters.budgetOnly = e.target.checked; renderCards(); };
$('#fEligible').onchange = (e) => { filters.eligibleOnly = e.target.checked; renderCards(); };
$('#fAnnounce').onchange = (e) => { filters.showAnnouncements = e.target.checked; renderAll(); };
$('#fIncomeFit').onchange = (e) => { filters.incomeFitOnly = e.target.checked; renderCards(); };
$('#fEligibleOnly').onchange = (e) => { filters.eligibleOnly2 = e.target.checked; renderCards(); };
let searchTimer = null;
$('#fSearch').oninput = (e) => {
  filters.q = e.target.value;
  $('#fSearchClear').hidden = !filters.q;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(renderAll, 180);   // 타이핑이 멈추면 그린다
};
$('#fSearchClear').onclick = () => { $('#fSearch').value = ''; filters.q = ''; $('#fSearchClear').hidden = true; renderAll(); };


for (const b of document.querySelectorAll('[data-view]')) {
  b.onclick = () => {
    if (b.dataset.view === 'calendar' && view !== 'calendar' && needLogin('calendar')) return;
    // 찾을 공고 고르기 화면에서 지도·달력을 누르면 결과 화면으로 넘어가 보여 준다 (그 화면에선 지도가 안 보인다)
    if (isStaged()) { const q = new URLSearchParams(location.search); q.set('go', '1'); history.pushState(null, '', `?${q}`); }
    view = view === b.dataset.view ? 'list' : b.dataset.view;   // 한 번 더 누르면 목록으로 돌아간다
    try { localStorage.setItem('cheongyak.view', view); } catch { /* 이 브라우저만의 설정이라 못 남겨도 그만 */ }
    paintViewSeg();
    if (view === 'map') mapFocusPending = true;
    renderMap();
    renderCalendar();
    renderCards();   // 고르기 ↔ 결과 배치를 다시 잡는다
  };
}
paintViewSeg();
$('#calendar').addEventListener('click', (e) => {
  const nav = e.target.closest('[data-cal]');
  if (nav) {
    const step = Number(nav.dataset.cal);
    if (!step) calMonth = TODAY.slice(0, 7);
    else {
      const [y, m] = calMonth.split('-').map(Number);
      const d = new Date(y, m - 1 + step, 1);
      calMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }
    renderCalendar();
    return;
  }
  if (e.target.closest('[data-cal-sync]')) {
    if (!Sync.user()) { $('#btnAuth').click(); return; }   // 로그인해야 주소가 생긴다
    calSyncOpen = !calSyncOpen;
    if (calSyncOpen && !calUrl) getCalUrl(false);
    renderCalendar();
    return;
  }
  if (e.target.closest('[data-cal-reset]')) { if (confirm('예전 주소는 막힙니다. 바꿀까요?')) getCalUrl(true); return; }
  const copy = e.target.closest('[data-cal-copy]');
  if (copy) {
    const input = $('#calendar .cal-url input');
    navigator.clipboard.writeText(input.value).then(() => { copy.textContent = '복사됨'; }, () => { input.select(); });
    return;
  }
  const id = e.target.closest('[data-open]')?.dataset.open;
  if (id) openDrawer(id);
});
$('#map').addEventListener('click', (e) => {
  const g = e.target.closest('[data-gu]')?.dataset.gu;
  if (g) toggleMapGu(g);
});
// 마우스를 올린 구·시는 구역·건물·이름표를 함께 밝힌다
let mapHover = '';
$('#map').addEventListener('mouseover', (e) => {
  const g = e.target.closest('[data-gu]')?.dataset.gu || '';
  if (g === mapHover) return;
  for (const n of $('#map').querySelectorAll('.hl')) n.classList.remove('hl');
  mapHover = g;
  if (g) for (const n of $('#map').querySelectorAll(`[data-gu="${CSS.escape(g)}"]`)) n.classList.add('hl');
});
$('#map').addEventListener('mouseleave', () => {
  for (const n of $('#map').querySelectorAll('.hl')) n.classList.remove('hl');
  mapHover = '';
});
$('#map').addEventListener('keydown', (e) => {
  const g = e.target.closest('.bld')?.dataset.gu;
  if (g && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault(); toggleMapGu(g);
    $(`#map .bld[data-gu="${CSS.escape(g)}"]`)?.focus();   // 다시 그려도 키보드 위치를 잃지 않게
  }
});

$('#stageGo').onclick = () => {
  const q = new URLSearchParams(location.search);
  q.set('go', '1');
  history.pushState(null, '', `?${q}${location.hash}`);   // 뒤로 가기는 필터 고르기로 돌아간다
  renderCards();
  // 휴대폰은 왼쪽 바(내 맞춤·필터)가 위에 쌓인다 — 방금 고른 결과인 공고 목록으로 바로 내려간다
  if (matchMedia('(max-width: 900px)').matches) $('.content').scrollIntoView();
  else window.scrollTo(0, 0);
};

$('#railToggle').onclick = () => {
  const open = $('.rail').classList.toggle('open');
  $('#railToggle').setAttribute('aria-expanded', String(open));
};

$('#fReset').onclick = () => {
  filters = defaultFilters();
  $('#fSearch').value = '';
  $('#fSearchClear').hidden = true;
  renderAll();
};

for (const id of ['pBirth', 'pMarriage', 'pChildren', 'pNewborn']) on('#' + id, 'input', updateHints);
for (const id of ['pBirth', 'pMarriage', 'pNoHouseSince', 'pAccountYm', 'pFamily']) {
  on('#' + id, 'input', updateScoreOut);
  on('#' + id, 'input', renderOwnedBefore);
}
for (const id of ['pIncome', 'pSolo', 'pFamily', 'pHousehold', 'pBirth', 'pDual']) {
  on('#' + id, 'input', updateIncomeOut);
}

$('#pSave').onclick = () => {
  if (!confirm('입력한 내 조건을 저장할까요?')) return;
  profile = {
    ...profile,
    ...formFromModal(),
    incomeManwon: valOf('#pIncome') === '' ? null : Number(valOf('#pIncome')),
    soloIncomeManwon: valOf('#pSolo') === '' ? null : Number(valOf('#pSolo')),
    soloAssetManwon: valOf('#pSoloAsset') === '' ? null : Number(valOf('#pSoloAsset')),
    realEstateManwon: valOf('#pRealEstate') === '' ? null : Number(valOf('#pRealEstate')),
    dualIncome: chkOf('#pDual'),
    assetManwon: valOf('#pAsset') === '' ? null : Number(valOf('#pAsset')),
    carManwon: valOf('#pCar') === '' ? null : Number(valOf('#pCar')),
    soloCarManwon: valOf('#pSoloCar') === '' ? null : Number(valOf('#pSoloCar')),
    budgetEok: +valOf('#pBudget') || 0,
    areaMin: +valOf('#pAreaMin') || 0,
    areaMax: +valOf('#pAreaMax') || 999,
    residence: $('#pResidence').value,
    residenceCity: $('#pResidence').value === '경기' ? $('#pResidenceCity').value : '',
    movedInYm: valOf('#pMovedIn'),
    incomeKind: profile.incomeKind,
    ownedBefore: !!profile.ownedBefore,
  };
  cutlineCache = null;   // 거주지 기준이 바뀌면 커트라인도 다시 잡는다
  saveProfile();
  schedulePush();
  $('#profileModal').hidden = true;
  renderAll();
};

/** 열려 있는 모달·상세 패널을 모두 닫는다. 모달을 새로 만들어도 여기 손댈 일이 없다. */
function closeOverlays() {
  const wasOpen = !$('#drawer').hidden;
  for (const el of document.querySelectorAll('.modal, .drawer')) el.hidden = true;
  if (wasOpen && focusBeforeOverlay?.isConnected) focusBeforeOverlay.focus();
  focusBeforeOverlay = null;
  if (location.hash.startsWith('#n=')) {
    if (drawerPushed) { drawerPushed = false; history.back(); }   // 열 때 쌓은 기록을 걷는다
    else try { history.replaceState(null, '', location.pathname + location.search); } catch { /* 무시 */ }
  }
}

/** 공고 하나를 가리키는 주소 */
const linkTo = (id) => `${location.origin}${location.pathname}#n=${encodeURIComponent(id)}`;

/**
 * 링크를 클립보드에 넣는다. navigator.clipboard 는 보안 컨텍스트에서만 되고
 * 권한이 막혀 있기도 해서, 실패하면 숨긴 입력칸을 거쳐 복사한다.
 */
async function copyLink(id, btn) {
  const url = linkTo(id);
  let ok = false;
  try { await navigator.clipboard.writeText(url); ok = true; } catch { /* 아래로 */ }
  if (!ok) {
    const t = document.createElement('textarea');
    t.value = url; t.setAttribute('readonly', '');
    t.style.cssText = 'position:fixed;top:-100px;opacity:0';
    document.body.appendChild(t); t.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    t.remove();
  }
  if (btn) {
    btn.classList.add('done');
    btn.innerHTML = ok ? ICON.check : ICON.alert;
    btn.title = ok ? '링크를 복사했습니다' : '복사하지 못했습니다 — 주소창을 복사해 주세요';
    setTimeout(() => { btn.classList.remove('done'); btn.innerHTML = ICON.link; btn.title = '이 공고 링크 복사'; }, 1600);
  }
  if (!ok) prompt('아래 주소를 복사하세요', url);   // 마지막 수단
}

/** 주소에 #n=<공고id> 가 있으면 그 공고를 연다 */
function openFromHash() {
  const m = /^#n=(.+)$/.exec(location.hash);
  if (!m) return;
  const id = decodeURIComponent(m[1]);
  if (listings.some((l) => l.id === id)) openDrawer(id);
  else {
    const b = $('#banner');
    b.hidden = false;
    b.textContent = '주소가 가리키는 공고를 찾지 못했습니다. 접수가 끝나 목록에서 내려갔을 수 있습니다.';
  }
}
window.addEventListener('hashchange', openFromHash);

document.addEventListener('click', (e) => {
  const dl = e.target.closest('[data-dl]');
  if (dl) { e.preventDefault(); e.stopPropagation(); window.open(dl.dataset.dl, '_blank', 'noopener'); return; }
  const shareBtn = e.target.closest('[data-share]');
  if (shareBtn) { e.preventDefault(); e.stopPropagation(); copyLink(shareBtn.dataset.share, shareBtn); return; }
  const scrapBtn = e.target.closest('#drawerPanel [data-scrap]');
  if (scrapBtn) { toggleScrap(scrapBtn.dataset.scrap); paintStar(scrapBtn, scraps.has(scrapBtn.dataset.scrap)); return; }
  // 닫기 버튼 안의 아이콘을 눌러도 닫히도록 closest로 찾는다
  if (e.target.closest('[data-close]')) closeOverlays();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeOverlays();
});

// ── 시작 ─────────────────────────────────────────────────────────────
(async () => {
  Sync.initAuth(async (u) => {
    authKnown = true;
    renderAuth(u);
    if (u) { try { await pullAndApply(); } catch (e) { console.warn(e.message); } resumeAfterLogin(); }
  });

  if (STATIC) {
    $('#btnRefresh').hidden = true;   // 정적 배포에는 서버가 없다
    applyRoute(); showApp(); renderMeCard(); load(false);
    return;
  }
  // 개발 서버가 없으면(정적 파일만 띄운 경우) 여기서 조용히 멈춰 버렸다.
  // 그럴 땐 배포본과 똑같이 스냅샷을 읽어 동작하게 둔다.
  try {
    const h = await (await fetch('/api/health')).json();
    if (!h.hasKey) { showSetup(); return; }
  } catch {
    STATIC = true;                    // 개발 서버가 없다 — 스냅샷으로 돈다
    $('#btnRefresh').hidden = true;
  }
  applyRoute(); showApp(); renderMeCard(); load(false);
})();
