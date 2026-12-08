// 상류가 흔들려도 사이트가 거짓말하지 않게 하는 곳.
//
// 이 시스템이 실제로 겪은 고장은 세 종류였다.
//   1) 청약홈이 오류가 아니라 totalCount 0 을 돌려준다 — 조용히 목록이 빈다.
//   2) 한 출처만 죽는데 다른 출처가 늘어 합계로는 티가 안 난다.
//   3) 게시판 구조가 바뀌어 파싱이 깨진다 — 건수는 그대로인데 접수기간이 사라진다.
// 건수 하나만 보는 방어로는 셋 다 못 잡아서, 판단 근거를 여기 모았다.

/** 공고 종류가 어느 출처에서 오는지 — 출처 단위로 살았는지 죽었는지 보기 위한 표 */
export const KIND_SOURCE = {
  APT: 'applyhome-detail',
  REMNDR: 'applyhome-detail',
  URBTY: 'applyhome-detail',
  RENT: 'applyhome-detail',
  LH_RENT: 'lh-notice',
  LH_SALE: 'lh-notice',
  LH_WELFARE: 'myhome',
  MYHOME_RENT: 'myhome',
  SH: 'sh-board',
  HUG: 'hug-board',
  YOUTHSAFE: 'soco',
};

const DAY = 86400000;

/** 출처가 통째로 비었다고 볼 최소 건수 — 원래 한두 건이던 출처는 0이어도 이상하지 않다 */
const VANISH_MIN = 5;
/** 이만큼 지난 자료는 더 이어 붙이지 않는다. 접수가 끝났을 가능성이 높다. */
const CARRY_MAX_DAYS = 7;
/** 합계가 이 아래로 떨어지면 통째로 손대지 않는다 */
const TOTAL_FLOOR = 0.6;

/**
 * 직전 자료 중 이어 붙여도 되는 것. 접수가 끝난 공고나 이미 오래 이어 온 공고는 뺀다.
 * HUG 든든전세가 마감되어 0건이 됐는데 '상류 장애'로 읽혀 마감된 14건을 계속 냈고,
 * staleFrom 을 빌드마다 새로 찍어 7일 상한도 걸리지 않았다.
 */
export function carryable(l, now = Date.now()) {
  const today = new Date(now + 9 * 3600000).toISOString().slice(0, 10);   // KST
  if (l.receiptEnd && l.receiptEnd < today) return false;
  if (l.staleFrom && (now - l.staleFrom) / DAY > CARRY_MAX_DAYS) return false;
  return true;
}

/**
 * 상류가 죽은 출처를 메울 때 쓰는 기준 — 마감된 공고도 '지난 공고'로 그대로 남긴다.
 * 마감된 공고를 빼고 메우면 청약홈이 한밤중에 무순위·오피스텔을 0건으로 돌려줄 때
 * 지난 공고 170여 건이 한꺼번에 빠져 합계가 바닥 아래로 떨어지고, 그 바람에
 * 멀쩡한 LH·SH 새 공고까지 통째로 묶였다 (11.30 LH 가좌·휘경 공고가 15시간 늦게 실림).
 * 접수 중인 것은 7일 상한을 그대로 둔다.
 */
export function carryableBroken(l, now = Date.now()) {
  if (l.staleFrom && (now - l.staleFrom) / DAY > CARRY_MAX_DAYS) return false;
  return true;
}

const countBy = (rows, f) => rows.reduce((m, r) => (m[f(r)] = (m[f(r)] || 0) + 1, m), {});
const pct = (n, d) => (d ? n / d : 0);

/**
 * 직전 스냅샷과 이번 수집을 견주어 무엇을 할지 정한다.
 *   publish — 그대로 낸다
 *   carry   — 죽은 출처만 직전 값으로 메우고 낸다
 *   hold    — 손대지 않는다 (전면 장애)
 */
export function assess(prev, next) {
  const issues = [];
  const add = (level, text) => issues.push({ level, text });

  const after = next.listings ?? [];
  // 다른 공고에 합쳐진 것(마이홈이 다시 실은 LH 공고)은 사라진 게 아니다
  const merged = new Set(after.flatMap((l) => l.mergedIds || []));
  const before = (prev?.listings ?? []).filter((l) => !merged.has(l.id));

  // ── 1. 출처별 생사 ────────────────────────────────────────────────
  // 마감으로 사라진 건 고장이 아니므로, 아직 살아 있어야 할 공고만 센다
  const live = before.filter((l) => carryable(l));
  const pb = countBy(live, (l) => l.kind);
  const nb = countBy(after, (l) => l.kind);
  const allPb = countBy(before, (l) => l.kind);
  for (const k of Object.keys(allPb)) {
    if (allPb[k] >= VANISH_MIN && !pb[k] && !nb[k]) add('info', `${k} 공고가 모두 마감되어 비었습니다 (${allPb[k]}건)`);
  }
  // 0이 된 것뿐 아니라 '거의 다 사라진' 것도 고장으로 본다. 청약홈이 42건을
  // 3건으로 돌려준 적이 있는데, 0이 아니라는 이유로 그냥 통과했다.
  // 접수 중인 것이 몇 건뿐이어도 마감 포함 건수가 많으면 고장이다. 무순위 122건(접수 중 소수)이 조용히 사라진 적이 있다.
  const dead = Object.keys(pb).filter((k) => allPb[k] >= VANISH_MIN && !nb[k]);
  const crippled = Object.keys(pb).filter((k) => pb[k] >= 20 && nb[k] && nb[k] < pb[k] * 0.3);
  const broken = [...dead, ...crippled];

  // ── 2. 메워 봐도 모자라면 손대지 않는다 ───────────────────────────
  const prevAge = prev?.builtAt ? (Date.now() - prev.builtAt) / DAY : Infinity;
  const canCarry = before.length > 0 && prevAge <= CARRY_MAX_DAYS;
  // 합계 판단에는 마감된 공고까지 메운 건수를 쓰고, '옛 자료 비중'은 접수 중인 것만 센다
  const carriedAll = canCarry ? before.filter((l) => broken.includes(l.kind) && carryableBroken(l)).length : 0;
  const carriedCount = canCarry ? live.filter((l) => broken.includes(l.kind)).length : 0;
  const projected = after.length + carriedAll;
  const detail = broken.map((k) => `${k}(${pb[k]}건→${nb[k] || 0})`).join(', ');

  if (before.length) {
    if (projected < before.length * TOTAL_FLOOR) {
      add('error', `직전 자료로 메워도 ${before.length}건 → ${projected}건입니다. 전면 장애로 보고 갱신하지 않습니다`);
      return { decision: 'hold', carryKinds: [], issues, counts: { before: before.length, after: after.length } };
    }
    // 낼 것의 대부분이 옛 자료라면, 새로 냈다고 말할 수 없다
    if (carriedCount > projected * 0.6) {
      add('error', `내보낼 ${projected}건 중 ${carriedCount}건이 직전 자료입니다. 갱신하지 않습니다`);
      return { decision: 'hold', carryKinds: [], issues, counts: { before: before.length, after: after.length } };
    }
  }

  // ── 3. 부분 장애는 그 출처만 메운다 ───────────────────────────────
  let carryKinds = [];
  if (broken.length) {
    if (!canCarry) {
      add('error', `출처가 고장났는데 직전 자료도 ${Math.floor(prevAge)}일 지나 이어 붙이지 않습니다: ${detail}`);
    } else {
      carryKinds = broken;
      add('warn', `상류 장애로 보입니다 — ${detail}. 해당 공고는 직전 자료를 그대로 씁니다`);
    }
  }

  // ── 4. 파싱 회귀 — 건수는 같은데 알맹이가 빠지는 경우 ─────────────
  // 상류 장애로 통째로 빠진 종류(carryKinds)는 양쪽에서 빼고 비교한다. 청약홈 아파트·오피스텔은 자치구가
  // 거의 다 붙어 있어서, 그것만 0건이 되면 남은 게시판 글 비율로 '인식률이 떨어졌다'는 헛경보가 났다
  const kept = (rows) => rows.filter((l) => !carryKinds.includes(l.kind));
  const rate = (rows, f) => pct(rows.filter(f).length, rows.length);
  const openBefore = kept(before).filter((l) => l.noticeKind === '모집');
  const openAfter = kept(after).filter((l) => l.noticeKind === '모집');
  if (openBefore.length >= 20 && openAfter.length >= 20) {
    const b = rate(openBefore, (l) => l.receiptStart || l.receiptEnd);
    const a = rate(openAfter, (l) => l.receiptStart || l.receiptEnd);
    if (b - a > 0.2) {
      add('warn', `모집공고 접수기간 인식률이 ${(b * 100).toFixed(0)}% → ${(a * 100).toFixed(0)}% 로 떨어졌습니다 (공고문 서식이 바뀌었을 수 있습니다)`);
    }
  }
  if (kept(before).length >= 50 && kept(after).length >= 50) {
    const b = rate(kept(before), (l) => l.gu);
    const a = rate(kept(after), (l) => l.gu);
    if (b - a > 0.2) add('warn', `자치구 인식률이 ${(b * 100).toFixed(0)}% → ${(a * 100).toFixed(0)}% 로 떨어졌습니다`);
  }

  // ── 5. 접수기간을 못 읽은 모집공고 ────────────────────────────────
  // 서식이 제각각이라 새 공고에서 또 깨진다. 사람이 하나씩 발견해 알려 주는
  // 대신, 빌드가 스스로 세어 알린다. 출처별로 묶어야 어디가 깨졌는지 보인다.
  const missing = after.filter((l) => l.noticeKind === '모집' && !l.receiptStart && !l.receiptEnd && !l.alwaysOpen);
  if (missing.length) {
    const bySrc = countBy(missing, (l) => KIND_SOURCE[l.kind] || l.kind);
    const openCount = after.filter((l) => l.noticeKind === '모집').length;
    const share = pct(missing.length, openCount);
    add(share > 0.3 ? 'warn' : 'info',
      `접수기간을 못 읽은 모집공고 ${missing.length}건 (${Object.entries(bySrc).map(([k, v]) => `${k} ${v}`).join(', ')})`);
  }

  return {
    missing,
    decision: carryKinds.length ? 'carry' : 'publish',
    carryKinds,
    issues,
    counts: { before: before.length, after: after.length },
  };
}

/**
 * 낼 준비가 된 목록을 마지막으로 훑는다. 여기서 걸리는 건 상류 탓이 아니라
 * 우리 코드가 잘못 만든 값이다.
 */
export function inspect(listings) {
  const issues = [];
  const seen = new Set();
  const bad = { 중복: 0, 빈이름: 0, 빈링크: 0, 잘못된주소: 0, 날짜역전: 0, 미래공고일: 0, 과도한접수기간: 0 };
  const today = new Date().toISOString().slice(0, 10);

  for (const l of listings) {
    if (seen.has(l.id)) bad.중복++; else seen.add(l.id);
    if (!String(l.name || '').trim()) bad.빈이름++;
    if (!l.noticeUrl) bad.빈링크++;
    else if (!/^https?:\/\//.test(l.noticeUrl)) bad.잘못된주소++;
    if (l.receiptStart && l.receiptEnd && l.receiptStart > l.receiptEnd) bad.날짜역전++;
    if (l.noticeDate && l.noticeDate > today) bad.미래공고일++;
    // 수시모집은 정말로 길다. 그건 API가 준 값이니 건드리지 않고, 게시판에서
    // 긁어 온 것만 본다 — 파싱이 어긋나면 여기서 드러난다.
    if (l.source === 'SH' && l.receiptStart && l.receiptEnd
        && (new Date(l.receiptEnd) - new Date(l.receiptStart)) / DAY > 60) bad.과도한접수기간++;
  }

  // 몇 건 어긋난 것과 정규화가 통째로 깨진 것은 다르다. 이름이나 링크가 절반쯤
  // 비었다면 그건 개별 공고 문제가 아니라 코드가 망가진 것이라, 내보내면 안 된다.
  const n = listings.length || 1;
  const fatal = n >= 30 && (bad.빈이름 / n > 0.2 || bad.빈링크 / n > 0.2 || bad.중복 / n > 0.2);

  for (const [k, cnt] of Object.entries(bad)) {
    if (!cnt) continue;
    const share = cnt / n;
    issues.push({
      level: fatal && share > 0.2 ? 'error' : 'warn',
      text: `${k} ${cnt}건${share > 0.05 ? ` (${(share * 100).toFixed(0)}%)` : ''}`,
    });
  }
  return { issues, fatal };
}

/** 출처 상태를 실제 수집 결과로 다시 매긴다 (예전에는 청약홈을 아예 검사하지 않았다) */
export function markSources(sources, listings, carryKinds = []) {
  const byKind = countBy(listings, (l) => l.kind);
  const bySource = {};
  for (const [kind, n] of Object.entries(byKind)) {
    const s = KIND_SOURCE[kind];
    if (s) bySource[s] = (bySource[s] || 0) + n;
  }
  const carried = new Set(carryKinds.map((k) => KIND_SOURCE[k]).filter(Boolean));

  return sources.map((s) => {
    if (carried.has(s.id)) return { ...s, ok: false, state: 'stale', note: '상류 장애 — 직전 자료를 보여 주는 중' };
    if (!s.ok) return { ...s, state: 'failed' };
    // 보조 API는 공고를 만들어 내지 않고 상세(경쟁률·첨부·주택형)만 채운다
    if (s.role === 'support') return { ...s, state: 'ok' };
    const n = bySource[s.id];
    // HUG 가 그랬듯, 0건은 '없다'가 아니라 '우리가 0건으로 받아 왔다'일 뿐이다.
    // 단정해서 적었다가 수집기가 잘못 묻고 있는 걸 반년 가까이 못 봤다.
    if (n === undefined) return { ...s, state: 'idle', note: '0건으로 조회됨 — 원본도 비었는지 확인해 보세요' };
    return { ...s, state: 'ok', count: n };
  });
}

const DATE_KEYS = ['receiptStart', 'receiptEnd', 'specialStart', 'specialEnd', 'rank1Start', 'rank1End', 'docsResultDate',
  'resultDate', 'docStart', 'docEnd', 'contractStart', 'contractEnd'];
const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);

/**
 * 공고문·게시판에서 읽어 낸 값 중 말이 안 되는 것을 지운다. 지운 칸은 화면에 「공고문 확인」으로 남는다.
 * 틀린 값을 보여 주는 것보다 비워 두는 편이 낫다 — 2026 공고에 발표일 2019-09-27, 월임대료 1.1만원이 실린 적이 있다.
 * @returns {string[]} 지운 칸 설명 (로그용)
 */
export function sanitize(l) {
  const fixed = [];
  const base = l.noticeDate;
  for (const k of DATE_KEYS) {
    const v = l[k];
    if (v == null) continue;
    const bad = !/^\d{4}-\d{2}-\d{2}$/.test(v) || (base && (v < addDays(base, -30) || v > addDays(base, 3 * 365)));
    if (bad) { fixed.push(`${k}=${v}`); l[k] = null; }
  }
  // 발표는 접수가 시작된 뒤에 있다
  const start = l.receiptStart || l.specialStart || l.rank1Start;
  for (const k of ['docsResultDate', 'resultDate']) if (l[k] && start && l[k] < start) { fixed.push(`${k}=${l[k]}`); l[k] = null; }
  const r = l.rent;
  if (r && (r.depositMin > r.depositMax || r.monthlyMin > r.monthlyMax || r.depositMin < 50 || r.depositMax > 150000
    || r.monthlyMin < 2 || r.monthlyMax > 300)) { fixed.push(`rent=${r.depositMin}~${r.depositMax}/${r.monthlyMin}~${r.monthlyMax}`); l.rent = null; }
  const p = l.price;
  if (p && (p.min > p.max || p.min < 5000 || p.max > 300000)) { fixed.push(`price=${p.min}~${p.max}`); l.price = null; }
  return fixed;
}
