// 스크랩한 공고의 일정을 달력 구독 파일(.ics)로 내준다.
// 구글 캘린더에 이 주소를 「URL로 추가」하면 구글이 몇 시간마다 다시 읽어 간다(구글이 정하며 앞당길 수 없다).
// 이 파일은 요청 때마다 profiles.scraps 를 새로 읽어 만들므로, 늦어지는 건 달력 앱이 다시 읽는 간격뿐이다.
//   GET /functions/v1/calendar?t=<32자리 토큰>
// Supabase 대시보드 → Edge Functions 에 이 파일 그대로 올리고, JWT 검증은 끈다(구글은 로그인 헤더를 못 보낸다).
// 토큰은 profiles.cal_token 이고, 사이트의 「내 달력」에서 만들고 바꾼다.

// 사이트 주소를 옮기면 함수 비밀값 LISTINGS_URL·SITE_URL 만 바꾸면 된다
const SITE = globalThis.Deno?.env.get('SITE_URL') ?? 'https://nadocheongyak.pages.dev';
const LISTINGS = globalThis.Deno?.env.get('LISTINGS_URL') ?? `${SITE}/data/listings.json`;

// ── 일정 — public/app.js 의 windows()·scheduleOf() 와 같은 규칙 ──────────
function windows(l) {
  const w = [];
  if (l.specialStart) w.push({ label: '특별공급 접수', from: l.specialStart, to: l.specialEnd || l.specialStart });
  if (l.rank1Start) w.push({ label: l.kind === 'APT' ? '1순위 (해당지역)' : '접수', from: l.rank1Start, to: l.rank1End || l.rank1Start });
  if (l.kind === 'APT' && l.rank1EtcStart) w.push({ label: '1순위 (기타지역)', from: l.rank1EtcStart, to: l.rank1EtcEnd || l.rank1EtcStart });
  if (l.kind === 'APT' && l.rank2Start) w.push({ label: '2순위', from: l.rank2Start, to: l.rank2End || l.rank2Start });
  if (!w.length && l.receiptStart) w.push({ label: '청약 접수', from: l.receiptStart, to: l.receiptEnd || l.receiptStart });
  return w.filter((x) => x.from);
}

/** 공고 하나를 하루짜리 일정들로 편다. 기간은 시작일과 마감일 두 개로 나눈다 */
export function eventsOf(l) {
  const items = [
    ...windows(l).map((x) => ({ lbl: x.label, from: x.from, to: x.to })),
    ...(l.docsResultDate ? [{ lbl: '서류심사 대상자 발표', from: l.docsResultDate, to: l.docsResultDate }] : []),
    ...(l.docStart ? [{ lbl: '서류 제출', from: l.docStart, to: l.docEnd || l.docStart }] : []),
    ...(l.resultDate ? [{ lbl: '당첨자 발표', from: l.resultDate, to: l.resultDate }] : []),
    ...(l.contractStart ? [{ lbl: '계약', from: l.contractStart, to: l.contractEnd || l.contractStart }] : []),
  ];
  const out = [];
  for (const t of items) {
    if (t.from === t.to) out.push({ date: t.from, text: t.lbl });
    else {
      out.push({ date: t.from, text: `${t.lbl} 시작` });
      out.push({ date: t.to, text: t.lbl === '계약' ? '계약 끝' : `${t.lbl} 마감` });
    }
  }
  return out;
}

// ── iCalendar 글자 규칙 ─────────────────────────────────────────────
const escText = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const ymd = (iso) => iso.replace(/-/g, '');
const nextDay = (iso) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

/** 한 줄은 75바이트를 넘기지 않는다 — 한글은 3바이트라 글자 수가 아니라 바이트로 자른다 */
function fold(line) {
  const enc = new TextEncoder();
  const parts = [];
  let cur = '';
  let limit = 75;
  for (const ch of line) {
    if (enc.encode(cur + ch).length > limit) { parts.push(cur); cur = ''; limit = 74; }
    cur += ch;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

export function buildIcs(listings, scrapIds, now = new Date()) {
  const byId = new Map(listings.map((l) => [l.id, l]));
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//seoul-gyeonggi-cheongyak//calendar//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:청약 스크랩 일정', 'X-WR-TIMEZONE:Asia/Seoul', 'REFRESH-INTERVAL;VALUE=DURATION:PT15M', 'X-PUBLISHED-TTL:PT15M',   // 달력 앱에 «15분마다 다시 읽어 달라»는 힌트
  ];
  for (const id of scrapIds) {
    const l = byId.get(id);
    if (!l) continue;   // 목록에서 사라진 공고는 날짜를 알 수 없다
    const link = `${SITE}/#n=${encodeURIComponent(l.id)}`;
    for (const e of eventsOf(l)) {
      lines.push(
        'BEGIN:VEVENT',
        fold(`UID:${(l.id + '-' + e.date + '-' + e.text).replace(/[^\p{L}\p{N}-]/gu, '-')}@cheongyak`),
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${ymd(e.date)}`,
        `DTEND;VALUE=DATE:${ymd(nextDay(e.date))}`,
        fold(`SUMMARY:${escText(`${e.text} · ${l.name}`)}`),
        fold(`DESCRIPTION:${escText(`${[l.gus?.join("·") || l.gu, l.kindLabel].filter(Boolean).join(' · ')}\n자세히 보기: ${link}`)}`),
        fold(`URL:${link}`),
        'TRANSP:TRANSPARENT',
        'END:VEVENT',
      );
    }
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

// ── 요청 처리 ────────────────────────────────────────────────────────
async function handle(req) {
  const t = new URL(req.url).searchParams.get('t') ?? '';
  if (!/^[0-9a-f]{32}$/.test(t)) return new Response('not found', { status: 404 });

  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const res = await fetch(`${url}/rest/v1/profiles?select=scraps&cal_token=eq.${t}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) return new Response('lookup failed', { status: 502 });
  const [row] = await res.json();
  if (!row) return new Response('not found', { status: 404 });

  const lr = await fetch(LISTINGS);
  if (!lr.ok) return new Response('listings unavailable', { status: 502 });
  const { listings = [] } = await lr.json();

  return new Response(buildIcs(listings, row.scraps ?? []), {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': 'inline; filename="cheongyak.ics"',
      'cache-control': 'no-cache',   // 스크랩을 바꾸면 다음 요청에 바로 반영되게 — 중간 캐시가 붙들지 않게
    },
  });
}

if (globalThis.Deno) Deno.serve(handle);
