#!/usr/bin/env node
// 새로 올라온 공고 중 watch.json 조건에 맞는 것만 골라 메일 본문을 만든다.
//   node notify.mjs <이전 listings.json 경로>
// 보낼 게 있으면 notify/email.html + notify/subject.txt 를 남기고 exit 0,
// 없으면 파일을 만들지 않는다. (워크플로가 파일 존재 여부로 발송을 결정)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GYEONGGI_SI } from './normalize.mjs';
import { makeMatcher, RENTAL_KINDS } from './watch.mjs';
import { kakaoTemplate } from './kakao.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'notify');
const SITE = 'https://nadocheongyak.pages.dev/';

const read = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };

// --test: 새 공고가 없어도 최근 공고로 메일을 만들어 발송 경로를 점검한다
const TEST = process.argv.includes('--test');

const prev = read(process.argv[2] || path.join(ROOT, '.prev-listings.json'));
const curr = read(path.join(ROOT, 'docs', 'data', 'listings.json'));
const watch = read(path.join(ROOT, 'watch.json')) || {};

if (!curr) { console.error('빌드 결과가 없습니다.'); process.exit(1); }
if (!prev && !TEST) { console.log('비교할 이전 스냅샷이 없습니다 — 첫 실행으로 보고 알림을 보내지 않습니다.'); process.exit(0); }

const known = new Set((prev?.listings || []).map((l) => l.id));
// 수집이 잠깐 끊겼다 돌아오면 마감된 공고도 목록에 없던 것처럼 보인다 — 접수가 끝난 공고는 새 공고가 아니다
const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);   // KST
// 알림은 모집공고만 — 게시판의 '당첨자 발표'·'서류심사 대상자'·'계약 안내' 같은 글은 보내지 않는다 (시험 발송도 같다)
const recruit = (l) => !l.noticeKind || l.noticeKind === '모집';
// 이미 알림을 보낸 공고 — 실행이 겹치거나, 수집이 잠깐 빠졌다 돌아온 공고를 다시 보내지 않는다 (60일 보관)
const SENT = path.join(ROOT, 'docs', 'data', 'notified.json');
const sent = read(SENT) || {};
const cutoff = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
for (const [id, d] of Object.entries(sent)) if (d < cutoff) delete sent[id];
let fresh = (curr.listings || []).filter((l) => recruit(l) && !known.has(l.id) && !sent[l.id] && !(l.receiptEnd && l.receiptEnd < today));
if (!TEST) {
  for (const l of fresh) sent[l.id] = today;
  fs.mkdirSync(path.dirname(SENT), { recursive: true });
  fs.writeFileSync(SENT, JSON.stringify(sent));
}
console.log(`새 공고 ${fresh.length}건 (전체 ${curr.listings.length}건)`);

if (TEST && !fresh.length) {
  fresh = curr.listings.filter((l) => recruit(l) && !(l.receiptEnd && l.receiptEnd < today))
    .sort((a, b) => (b.noticeDate || '').localeCompare(a.noticeDate || '')).slice(0, 5);
  console.log(`[테스트] 새 공고가 없어 최근 ${fresh.length}건으로 발송 경로를 점검합니다.`);
}

// ── 조건 맞추기 ──────────────────────────────────────────────────────
const RENTAL = new Set(RENTAL_KINDS);

// ── 받는 사람 모으기 ────────────────────────────────────────────────
// 1) 저장소 주인 (watch.json + MAIL_TO)
// 2) 사이트에서 로그인해 알림을 켠 구독자 (Supabase) — 메일·카카오톡을 각각 켜고 끈다
async function subscribers() {
  const list = [];
  const owner = process.env.MAIL_TO;   // 없으면 보내지 않는다. 발송 계정은 답장을 안 보는 전용 계정이다
  if (owner) list.push({ email: owner, watch, label: '주인', mail: true });

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) {
    console.log('Supabase 설정이 없어 구독자 목록은 건너뜁니다.');
    return list;
  }
  try {
    const res = await fetch(`${url}/rest/v1/profiles?select=id,email,watch,notify_email,notify_kakao,kakao_refresh&or=(notify_email.eq.true,notify_kakao.eq.true)`, {
      // 새 비밀 키(sb_secret_…)는 JWT 가 아니라 Bearer 로 보내면 거부된다. 예전 service_role 키(eyJ…)만 붙인다
      headers: { apikey: key, ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    for (const r of rows) {
      const mail = r.notify_email && !!r.email && !list.some((x) => x.mail && x.email === r.email);
      const kakao = r.notify_kakao && r.kakao_refresh ? { id: r.id, refresh: r.kakao_refresh } : null;
      if (!mail && !kakao) continue;
      list.push({ email: r.email, mail, kakao, id: r.id, watch: { ...watch, ...(r.watch || {}) }, label: '구독자' });
    }
    console.log(`구독자 ${rows.length}명을 불러왔습니다.`);
  } catch (e) {
    console.log(`구독자 목록을 못 불러왔습니다: ${e.message}`);
  }
  return list;
}

const people = await subscribers();
if (!people.length) { console.log('받는 사람이 없습니다.'); process.exit(0); }

// ── 메일 본문 ────────────────────────────────────────────────────────
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const eok = (m) => (m == null ? null : `${(m / 10000).toFixed(m / 10000 >= 10 ? 1 : 2)}억`);
const cornerLabel = (k) => (curr.corners || []).find((c) => c.key === k)?.label || k;

const card = (l) => {
  const rental = RENTAL.has(l.kind);
  const priceOf = (m) => (rental ? (m.depositManwon ?? m.priceManwon) : m.priceManwon);
  const prices = (l.models || []).map(priceOf).filter((v) => v != null);
  const areas = (l.models || []).map((m) => m.exclusiveArea).filter((a) => a != null);
  const line = [l.gus?.join('·') || l.gu, l.kindLabel, l.totalUnits ? `${l.totalUnits.toLocaleString('ko-KR')}세대` : null].filter(Boolean).join(' · ');
  const money = prices.length
    ? `${rental ? '보증금' : '분양가'} ${eok(Math.min(...prices))}${Math.max(...prices) !== Math.min(...prices) ? ` ~ ${eok(Math.max(...prices))}` : ''}`
    : '금액은 공고문 참조';
  const area = areas.length ? `전용 ${Math.min(...areas)}~${Math.max(...areas)}㎡` : '';
  const when = l.receiptStart
    ? `접수 ${l.receiptStart}${l.receiptEnd && l.receiptEnd !== l.receiptStart ? ` ~ ${l.receiptEnd}` : ''}${l.closeTime ? ` ${l.closeTime}까지` : ''}`
    : '일정은 공고 원문 확인';

  return `<tr><td style="padding:14px 16px;border:1px solid #e3e6ec;border-radius:10px;background:#fff">
    <div style="font-size:15px;font-weight:700;color:#14171c">${esc(l.name)}</div>
    <div style="font-size:12px;color:#7b8494;margin-top:3px">${esc(line)}</div>
    <div style="font-size:13px;color:#2f3540;margin-top:8px">${esc(money)}${area ? ` · ${esc(area)}` : ''}</div>
    <div style="font-size:13px;color:#2f3540;margin-top:2px">${esc(when)}</div>
    ${l.noticeUrl ? `<div style="margin-top:9px"><a href="${esc(l.noticeUrl)}" style="color:#2f6fe4;font-size:13px">공고 원문 보기 →</a></div>` : ''}
  </td></tr><tr><td style="height:10px"></td></tr>`;
};

/** HTML만 보내면 스팸으로 분류되기 쉽다 — 같은 내용의 텍스트본을 함께 넣는다 */
function buildText(hits) {
  const lines = [`내 조건에 맞는 새 청약 공고 ${hits.length}건`, `${new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} 기준`, ''];
  const byCorner = {};
  for (const l of hits) (byCorner[l.corner] ||= []).push(l);
  for (const [k, list] of Object.entries(byCorner)) {
    lines.push(`■ ${cornerLabel(k)} (${list.length}건)`);
    for (const l of list) {
      const rental = RENTAL.has(l.kind);
      const priceOf = (m) => (rental ? (m.depositManwon ?? m.priceManwon) : m.priceManwon);
      const prices = (l.models || []).map(priceOf).filter((v) => v != null);
      lines.push(`  · ${l.name}`);
      lines.push(`    ${[l.gus?.join('·') || l.gu, l.kindLabel].filter(Boolean).join(' / ')}` +
        (prices.length ? ` / ${rental ? '보증금' : '분양가'} ${eok(Math.min(...prices))}~` : '') +
        (l.receiptStart ? ` / 접수 ${l.receiptStart}` : ' / 일정은 공고문 확인'));
      if (l.noticeUrl) lines.push(`    ${l.noticeUrl}`);
    }
    lines.push('');
  }
  lines.push(`전체 보기: ${SITE}`);
  lines.push('알림을 끄려면 대시보드에서 로그인 후 메일 알림 수신 설정을 꺼 주세요.');
  return lines.join('\n');
}

function buildHtml(hits) {
  const byCorner = {};
  for (const l of hits) (byCorner[l.corner] ||= []).push(l);
  return `<div style="font-family:-apple-system,'Apple SD Gothic Neo','Noto Sans KR',sans-serif;background:#f5f6f8;padding:24px">
  <div style="max-width:640px;margin:0 auto">
    <h1 style="font-size:19px;color:#14171c;margin:0 0 4px">${TEST ? '[테스트] ' : ''}내 조건에 맞는 새 청약 공고 ${hits.length}건</h1>
    <p style="font-size:13px;color:#7b8494;margin:0 0 20px">${new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} 기준</p>
    ${Object.entries(byCorner).map(([k, list]) => `
      <h2 style="font-size:13px;color:#7b8494;margin:22px 0 10px">${esc(cornerLabel(k))} · ${list.length}건</h2>
      <table style="width:100%;border-collapse:separate;border-spacing:0">${list.map(card).join('')}</table>`).join('')}
    <p style="margin-top:26px"><a href="${SITE}" style="display:inline-block;background:#2f6fe4;color:#fff;text-decoration:none;padding:11px 20px;border-radius:8px;font-size:14px">대시보드에서 전체 보기</a></p>
    <p style="font-size:11px;color:#9aa2b0;margin-top:20px;line-height:1.7">
      알림을 끄려면 대시보드에서 로그인 후 「메일 알림」의 수신 설정을 꺼 주세요.<br>
      일정·자격·금액은 반드시 공고 원문을 확인하세요. 이 메일은 공개 데이터를 모아 자동 발송된 것입니다.
    </p>
  </div>
</div>`;
}

// 공개 저장소라 Actions 로그를 누구나 읽는다 — 주소를 그대로 찍지 않는다
const maskEmail = (e) => String(e).replace(/^(.).*(@.*)$/, '$1***$2');

// ── 사람마다 조건이 다르므로 각자에게 맞는 메일을 만든다 ─────────────
const outbox = [];
// shortcut: 지정 시험 발송 때는 다른 사람에게 보내지 않으므로, 그 실행에 진짜 새 공고가 있으면 그들은 놓친다. 잦아지면 시험 전용 작업으로 분리
const only = TEST && process.env.TEST_ONLY;
const kakaoOut = [];
// 시험 발송 대상은 메일 주소(가린 꼴) 또는 사용자 id 앞 4자로 고른다
const picked = (p) => maskEmail(p.email) === only || (p.id && `${String(p.id).slice(0, 4)}…` === only);
for (const person of only ? people.filter(picked) : people) {
  let hits = fresh.filter(makeMatcher(person.watch, GYEONGGI_SI));
  if (!hits.length && TEST) hits = fresh.slice(0, 3);
  console.log(`  ${person.label} ${person.mail ? maskEmail(person.email) : `${String(person.id).slice(0, 4)}…`}${person.kakao ? ' +카톡' : ''}: ${hits.length}건`);
  if (!hits.length) continue;
  if (person.kakao) kakaoOut.push({ ...person.kakao, count: hits.length, template: kakaoTemplate(hits, { test: TEST }) });
  if (!person.mail) continue;
  outbox.push({
    to: person.email,
    subject: `${TEST ? '(테스트) ' : ''}서울·경기 청약 새 공고 ${hits.length}건 · ${hits[0].name.slice(0, 30)}${hits.length > 1 ? ' 외' : ''}`,
    html: buildHtml(hits),
    text: buildText(hits),
  });
}

fs.mkdirSync(OUT, { recursive: true });
if (kakaoOut.length) {
  fs.writeFileSync(path.join(OUT, 'kakao-outbox.json'), JSON.stringify(kakaoOut));
  console.log(`보낼 카카오톡 ${kakaoOut.length}건을 준비했습니다.`);
}
if (!outbox.length) { console.log('보낼 메일이 없습니다.'); process.exit(0); }

fs.writeFileSync(path.join(OUT, 'outbox.json'), JSON.stringify(outbox, null, 2));
console.log(`보낼 메일 ${outbox.length}통을 준비했습니다.`);
