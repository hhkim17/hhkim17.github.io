// 공고문에서 소득·자산 기준을 직접 읽어낸다.
//
// 유형별 일반 기준(standards.mjs)은 제도의 기본값일 뿐이고, 실제 자격은 공고마다 다르다.
// 특히 매입임대·전세임대·사회주택은 공급 계층에 따라 크게 갈려 일반 기준으로는 판정할 수 없다.
// 그래서 공고 본문에 비율이 적혀 있으면 그것을 우선으로 쓴다. 앞으로 올라올 공고도 같은 규칙으로 처리된다.

const num = (v) => Number(String(v).replace(/[^0-9]/g, ''));

/** 한도를 뜻하는 말이 가까이 있어야 기준으로 인정한다 */
const LIMIT_NEAR = /(이하|이내|미만|충족)/;

/**
 * 반환 예:
 *  { incomePct: 120, incomeBasis: 'urban', incomePcts: [100,120],
 *    totalAssetManwon: 34500, carManwon: 4542, evidence: '…' }
 * 확실하지 않으면 그 항목은 넣지 않는다.
 */
export function extractCriteria(text) {
  if (!text) return null;
  const t = String(text).replace(/\s+/g, ' ');
  const out = {};

  // ── 소득 비율 ──
  // '도시근로자 가구원수별 가구당 월평균소득의 120% 이하' / '중위소득 150% 이하'
  const pcts = { urban: [], median: [] };
  // 공고문은 '%' 대신 '퍼센트'라고 쓰기도 한다
  const RE = /(도시\s?근로자[^%퍼]{0,60}?|기준\s?중위\s?소득[^%퍼]{0,40}?|월평균\s?소득[^%퍼]{0,30}?)(\d{2,3})\s?(?:%|퍼센트)/g;
  for (const m of t.matchAll(RE)) {
    const tail = t.slice(m.index + m[0].length, m.index + m[0].length + 16);
    if (!LIMIT_NEAR.test(tail)) continue;
    const pct = Number(m[2]);
    if (pct < 30 || pct > 300) continue;                 // 말이 되는 범위만
    const basis = /중위\s?소득/.test(m[1]) ? 'median' : 'urban';
    if (!pcts[basis].includes(pct)) pcts[basis].push(pct);
    if (!out.evidence) out.evidence = t.slice(Math.max(0, m.index - 40), m.index + m[0].length + 20).trim();
  }
  const basis = pcts.median.length && !pcts.urban.length ? 'median' : (pcts.urban.length ? 'urban' : null);
  if (basis) {
    const list = pcts[basis].sort((a, b) => a - b);
    out.incomeBasis = basis;
    out.incomePcts = list;
    // 공고문에는 계층·가구원수별 숫자가 뒤섞여 나온다. 어느 것이 내게 해당하는지
    // 글만 보고는 가릴 수 없으므로 범위로 남긴다.
    //  · 최솟값 이하면 어떤 기준으로도 통과
    //  · 최댓값 초과면 어떤 기준으로도 탈락
    //  · 그 사이는 단정하지 않는다
    out.incomePctMin = list[0];
    out.incomePctMax = list.at(-1);
  }

  // ── 자산 한도 ──
  // 자산도 계층마다 달라 여러 값이 나온다. 값이 하나로 모일 때만 쓴다.
  // 표에서는 '총자산가액 자동차가액' 처럼 열 이름이 나란히 붙어, 옆 열 숫자를 잘못 집기 쉽다.
  // 낱말과 숫자 사이에 다른 항목 이름이 끼면 버린다.
  const collect = (re, lo, hi, forbid) => {
    const found = new Set();
    for (const m of t.matchAll(re)) {
      const gap = m[0].slice(0, m[0].indexOf(m[1]));
      if (forbid && forbid.test(gap)) continue;
      if (!LIMIT_NEAR.test(t.slice(m.index, m.index + m[0].length + 12))) continue;
      const v = num(m[1]);
      if (v >= lo && v <= hi) found.add(v);
    }
    return [...found];
  };
  // '3억4,500만원'처럼 억 단위가 섞인 표기를 먼저 처리한다
  const eok = [];
  for (const m of t.matchAll(/총\s?자산[^0-9억]{0,24}(\d{1,2})\s*억\s*([\d,]{0,7})\s*만?\s?원?/g)) {
    if (/자\s*동\s*차/.test(m[0])) continue;
    const v = Number(m[1]) * 10000 + (m[2] ? num(m[2]) : 0);
    if (v >= 1000 && v <= 200000) eok.push(v);
  }
  const assets = [...new Set([...eok, ...collect(/총\s?자산[^0-9]{0,24}([\d,]{3,12})\s*만\s?원/g, 1000, 200000, /자\s*동\s*차/)])];
  if (assets.length === 1) out.totalAssetManwon = assets[0];
  else if (assets.length > 1) out.totalAssetRange = [Math.min(...assets), Math.max(...assets)];

  const cars = collect(/자\s?동\s?차[^0-9]{0,24}([\d,]{3,10})\s*만\s?원/g, 1000, 20000, null);
  if (cars.length === 1) out.carManwon = cars[0];
  else if (cars.length > 1) out.carManwon = Math.max(...cars);   // 자동차는 가장 너그러운 값만 확실하다

  // ── 7인 이상 가구 가산액 ──
  // '7인이상의 가구는 6인가구 기준소득금액에 추가 1인당 평균금액 579,278원을 합산'
  const perHead = t.match(/7\s?인\s?이상[^0-9]{0,60}?([\d,]{5,12})\s*원/);
  if (perHead) {
    const v = num(perHead[1]);
    if (v > 100000 && v < 3000000) out.perExtraPersonWon = v;
  }

  // ── 출산자녀 수 가산 ──
  // '출산자녀 2인 이상 20% 가산, 출산자녀 1인 10% 가산'
  const bonus = {};
  for (const m of t.matchAll(/출\s?산\s?자녀\s*(\d)\s*인\s*(이상)?\s*(\d{1,2})\s?%\s?가산/g)) {
    const kids = Number(m[1]);
    bonus[m[2] ? `${kids}+` : `${kids}`] = Number(m[3]);
  }
  if (Object.keys(bonus).length) out.newbornBonusPct = bonus;

  return (out.incomePctMax || out.totalAssetManwon || out.carManwon || out.perExtraPersonWon) ? out : null;
}

/**
 * 공고문 「임대조건」 표에서 임대보증금·월임대료를 읽는다. 단위는 만원.
 * LH 표는 한 줄에 「보증금 계 · 계약금 · 잔금 · 월임대료」가 이어진다. 계 = 계약금 + 잔금 인
 * 네 숫자를 찾으면 넷째가 월임대료다 — 이 관계가 맞을 때만 읽어, 다른 숫자를 잘못 집지 않는다.
 * 공고문 숫자가 반올림으로 100원쯤 어긋나기도 해서 0.1% 까지는 맞는 것으로 본다.
 * 반환: { depositMin, depositMax, monthlyMin, monthlyMax } 또는 null
 */
/**
 * 청년안심주택 추가모집 공고문의 «[공급현황] (단위 : 원|만원) … 기준 보증금 기준 임대료 … (18A) 1107 호 106,000,000 448,800» 표.
 * 줄마다 «타입) [호수]» 뒤에 보증금·임대료 두 숫자가 온다.
 */
function basePairs(t) {
  const h = t.match(/단\s*위\s*[:：]\s*(만\s*원|원)\s*\)[^\[]{0,120}?기\s*준\s*보\s*증\s*금\s*기\s*준\s*임\s*대\s*료/);
  if (!h) return null;
  const won = !/만/.test(h[1]);
  const seg = t.slice(h.index + h[0].length, h.index + h[0].length + 1500).split(/합\s*계/)[0];
  const deposits = [], monthlies = [];
  for (const m of seg.matchAll(/(?:\)|호)\s+([\d,]{3,})\s+([\d,]+)(?=\s|$)/g)) {
    let d = Number(m[1].replace(/,/g, '')), r = Number(m[2].replace(/,/g, ''));
    if (won) { d /= 1e4; r /= 1e4; }
    if (d >= 100 && r >= 1 && r <= 300 && d >= r * 3) { deposits.push(Math.round(d * 10) / 10); monthlies.push(Math.round(r * 10) / 10); }
  }
  if (!monthlies.length) return null;
  return { depositMin: Math.min(...deposits), depositMax: Math.max(...deposits), monthlyMin: Math.min(...monthlies), monthlyMax: Math.max(...monthlies) };
}

export function extractRent(text) {
  if (!text) return null;
  const t = String(text).replace(/\s+/g, ' ');
  const base = basePairs(t);
  if (base) return base;
  const at = t.search(/임\s*대\s*조\s*건/);
  if (at < 0) return rentPairs(t) ?? wonPairs(t);
  const part = t.slice(at, at + 6000);
  if (!/월\s*임\s*대\s*료/.test(part)) return rentPairs(t) ?? wonPairs(t);
  const nums = [...part.matchAll(/\d{1,3}(?:,\d{3})+/g)].map((m) => Number(m[0].replace(/,/g, '')));
  const deposits = [], monthlies = [];
  for (let i = 0; i + 3 < nums.length; i++) {
    const [total, down, rest, monthly] = nums.slice(i, i + 4);
    // 보증금이 100만원 아래인 줄은 다른 표(전환·관리비 등)의 숫자다
    if (total >= 1000000 && Math.abs(down + rest - total) <= Math.max(10, total * 0.001) && monthly >= 1000 && monthly < total) {
      deposits.push(total); monthlies.push(monthly);
      i += 3;
    }
  }
  const man = (w) => Math.round(w / 1000) / 10;   // 원 → 만원(소수 한 자리)
  if (!monthlies.length) return rentPairs(t) ?? wonPairs(t);
  return {
    depositMin: man(Math.min(...deposits)), depositMax: man(Math.max(...deposits)),
    monthlyMin: man(Math.min(...monthlies)), monthlyMax: man(Math.max(...monthlies)),
  };
}

/**
 * 청년안심주택 공고문: 「보증금 임대료」 머리 아래에 보증금 비율별(30·35·40%)로
 * 「12,820 109」처럼 만원 단위 짝이 이어진다. 합계 줄 앞까지만 본다.
 * 보증금이 월임대료의 열 배는 넘어야 짝으로 본다 — 다른 숫자를 집지 않게.
 */
/**
 * SH 공고문: 「(임대)보증금 (원|천원) (월)임대료 (원)」 머리 아래에 보증금·월임대료가 원 단위로 붙어 나온다.
 * 보증금을 「계 · 계약금 · 잔금」으로 쪼갠 표는 계 = 계약금 + 잔금 이면 넷째 숫자를 월임대료로 본다.
 * 보증금 100만원 이상, 월임대료 1만~300만원, 보증금이 월임대료의 세 배 이상인 짝만 받는다.
 */
function wonPairs(t) {
  const deposits = [], monthlies = [];
  // 단위는 «보증금(천원)» 또는 «보증금 천원 ( )» 꼴로 붙는다 (LH 행복주택). «보증금액»도 같다 (청년안심주택)
  const heads = [...t.matchAll(/보\s*증\s*금\s*액?\s*(?:옵\s*션\s*)?(?:\(\s*(천\s*원|원)\s*\)|(천\s*원|원)\s*\(\s*\))?\s*(월\s*)?임\s*대\s*료/g)];
  for (const [n, h] of heads.entries()) {
    const k = /천/.test(h[1] || h[2] || '') ? 1000 : 1;
    const end = Math.min(h.index + 1500, heads[n + 1]?.index ?? Infinity);   // 다음 표 머리 앞까지만
    // «(+)42,000 126,400 141,660» 은 최대전환시 조건(증감액·보증금·월임대료) — 기본 조건이 아니라 지운다
    // 다음 표(«( 단위 : 원 )» 소득 기준표 등)의 숫자를 보증금·월임대료로 읽지 않게 거기서 자른다
    const seg = t.slice(h.index, end).split(/단\s*위\s*[:：]/)[0].replace(/(?:\([+-]\)|[+-])\s*[\d,]+\s+[\d,]+\s+[\d,]+/g, ' ');   // «(+)» 대신 «+»만 쓰기도 한다
    const nums = [...seg.matchAll(/\d{1,3}(?:,\d{3})+/g)].map((m) => Number(m[0].replace(/,/g, '')));
    for (let i = 0; i + 1 < nums.length; i++) {
      const split = i + 3 < nums.length && nums[i] === nums[i + 1] + nums[i + 2];
      // 계약금 칸이 병합돼 «계 잔금 월임대료»만 남은 줄 (잔금이 계보다 조금 작다)
      const merged = !split && i + 2 < nums.length && nums[i + 1] < nums[i] && nums[i] - nums[i + 1] <= nums[i] * 0.2;
      const dep = nums[i] * k, mon = split ? nums[i + 3] : merged ? nums[i + 2] : nums[i + 1];
      if (dep >= 1000000 && mon >= 10000 && mon <= 3000000 && dep >= mon * 3) {
        deposits.push(dep); monthlies.push(mon);
        i += split ? 3 : merged ? 2 : 1;
      }
    }
    if (monthlies.length) break;   // 첫 표만 본다 — 뒤의 «전환 시 임대조건» 표는 기본 조건이 아니다
  }
  if (!monthlies.length) return null;
  const man = (w) => Math.round(w / 1000) / 10;
  return {
    depositMin: man(Math.min(...deposits)), depositMax: man(Math.max(...deposits)),
    monthlyMin: man(Math.min(...monthlies)), monthlyMax: man(Math.max(...monthlies)),
  };
}

function rentPairs(t) {
  const at = t.search(/보증금\s*임대료/);
  if (at < 0) return null;
  const seg = t.slice(at, at + 2500).split(/합\s*계/)[0];
  const deposits = [], monthlies = [];
  // 월임대료는 «42.6»처럼 소수 한 자리로 적기도 한다 (청년안심주택, 단위 만원)
  for (const m of seg.matchAll(/(\d{1,3}(?:,\d{3})+)\s+(\d{1,3}(?:\.\d)?)(?![\d,.])/g)) {
    const dep = Number(m[1].replace(/,/g, '')), mon = Number(m[2]);
    if (dep >= 500 && dep <= 200000 && mon >= 5 && dep >= mon * 10) { deposits.push(dep); monthlies.push(mon); }
  }
  if (!monthlies.length) return null;
  return {
    depositMin: Math.min(...deposits), depositMax: Math.max(...deposits),
    monthlyMin: Math.min(...monthlies), monthlyMax: Math.max(...monthlies),
  };
}

/**
 * 공고문 가격표에서 분양가(만원) 범위를 읽는다 — LH 공공분양 잔여세대·공가 매각 공고는 공급정보 API 에 값이 없다.
 * 표의 한 줄은 「주택가격 · 계약금 · 잔금(· 융자금)」이고 앞의 하나가 뒤 둘(셋)의 합이다. 이 관계가 맞는 숫자만 가격으로 본다.
 * 단위는 원(천만 이상) 또는 「단위 : 천원」. 옵션·발코니 합계와 마이너스옵션 가격은 뺀다.
 * 반환: { min, max } 또는 null
 */
export function extractSalePrice(text) {
  const t = String(text || '').replace(/\s+/g, ' ');
  const start = t.search(/주\s*택\s*가\s*격|분\s*양\s*가\s*격|공\s*급\s*금\s*액|공\s*급\s*가\s*격/);
  if (start < 0) return null;
  const body = t.slice(start);
  const toks = [...body.matchAll(/\d{1,3}(?:,\d{3})+/g)].map((m) => ({ v: Number(m[0].replace(/,/g, '')), i: m.index }));
  const out = [];
  for (let k = 0; k + 2 < toks.length; k++) {
    const [a, b, c, d] = [0, 1, 2, 3].map((j) => toks[k + j]?.v);
    // 주택가격 = 뒤이은 계약금·중도금들·잔금(·융자금)의 합 (LH 공공분양은 중도금이 6회까지 나뉜다 — 끝수 차이 몇 원은 허용)
    let sumOk = a === b + c || (d < a && a === b + c + d);
    if (!sumOk && b < a && c < a) {
      let acc = 0;
      for (let j = 1; j <= 12 && toks[k + j]; j++) {
        const v = toks[k + j].v; if (v >= a) break;
        acc += v;
        if (j >= 3 && Math.abs(acc - a) <= j) { sumOk = true; break; }
        if (acc > a + 12) break;
      }
    }
    if (!(b < a && c < a) || !sumOk) continue;
    const before = body.slice(0, toks[k].i);
    if (/합\s*계|확\s*장|품\s*목|마\s*이\s*너\s*스|공\s*사\s*비|부\s*담\s*액/.test(before.slice(-14))) continue;   // 발코니 확장 공사비 표 숫자는 분양가가 아니다
    const unit = a >= 1e7 ? 1e-4 : /천\s*원/.test(before.slice(-3000)) ? 0.1 : 0;
    const man = a * unit;
    if (man >= 5000 && man <= 300000) out.push(Math.round(man));
  }
  return out.length ? { min: Math.min(...out), max: Math.max(...out) } : null;
}

/**
 * 임대조건 표를 주택형별로 읽는다. 한 줄은 「[형] [대상] (… 전용 공용 …) 보증금 계 · 계약금 · 잔금 · 월임대료」이고
 * 계 = 계약금 + 잔금 인 묶음만 줄로 본다. 형·면적이 없는 줄(청년 소득 有, 「나」군 …)은 바로 위 형·면적을 잇는다.
 * code  — 형 이름(55A1, 46A-H1, 26D, 36 …)  area — 줄에 전용면적이 있으면 그 값
 * label — 그 줄의 대상 글자(공백 뺌). 같은 형이 대상마다 다르면 가려 쓰라고 둔다.
 * 반환: [{ code, area, label, deposit, monthly }] (만원) — 없으면 []
 */
export function extractRentRows(text) {
  const t = String(text || '').replace(/\s+/g, ' ');
  const at = t.search(/임\s*대\s*보\s*증\s*금/);
  if (at < 0) return [];
  const body = t.slice(at);
  const toks = [...body.matchAll(/\d{1,3}(?:,\d{3})+/g)];
  const CODE = /(?:^|[\s(])(\d{2,3}[A-Z]{0,2}\d?(?:-[A-Z]{0,2}\d)?)(?=형|\s|\(|$)(?!\s*%)/g;
  const rows = [];
  let code = null, area = null, group = '';
  for (let k = 0; k + 3 < toks.length; k++) {
    const [a, b, c, d] = toks.slice(k, k + 4).map((m) => Number(m[0].replace(/,/g, '')));
    if (!(b < a && c < a) || Math.abs(a - b - c) > a * 0.001 || !(d >= 10000 && d < 3000000)) continue;
    // 줄 머리는 바로 앞 숫자 묶음 뒤부터 — 앞 줄의 전환 보증금 칸(«(+)37,000») 숫자를 형 이름으로 읽지 않게
    const head = body.slice(k ? toks[k - 1].index + toks[k - 1][0].length : 0, toks[k].index);
    const codes = [...head.matchAll(CODE)].map((m) => m[1]);
    const lead = codes.find((x) => /[A-Z]/.test(x)) ?? codes[0];
    const ar = head.match(/(\d{1,3}\.\d{2})\s+\d{1,3}\.\d{3,4}\s/);
    if (lead) { code = lead; area = ar ? Number(ar[1]) : null; } else if (ar) area = Number(ar[1]);
    const own = head.replace(/[\s\d.,()+\-%~]/g, '');
    // 「나」군처럼 대상 글자가 없는 이어진 줄은 같은 형의 대상(주거약자용 …)을 물려받는다
    if (lead) group = own;
    const label = lead || /청년|대학생|신혼|한부모|고령|주거급여|수급자|장애|주거약자/.test(own) ? own : group + own;
    const deposit = a >= 1e6 ? a / 1e4 : a / 10;   // 원 또는 천원 → 만원
    rows.push({ code, area, label, deposit: Math.round(deposit * 10) / 10, monthly: Math.round(d / 1000) / 10 });
    k += 3;
  }
  return rows.filter((r) => r.code || r.area);
}
