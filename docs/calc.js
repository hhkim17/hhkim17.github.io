// 세금·대출 계산기 — 계산만 한다 (화면은 calc.html). 금액 단위는 모두 '만원'.
// 기준: 2026년 11월 현재 법령·대책. 바뀌면 이 파일의 RULES 만 고치면 된다.
//  - 취득세: 지방세법 제11조·제13조의2, 생애최초 지특법 제36조의3(200만원, 12억 이하, 2028년 말까지),
//    출산·양육 지특법 제36조의5(500만원, 12억 이하, 2024~2028년 출산)
//  - 대출: 6·27 가계부채 대책(수도권 6억 한도, 정책대출 한도 축소, 수도권 생애최초 LTV 70%),
//    10·15 대책(서울 전역·경기 12곳 규제지역, LTV 40%, 15억 초과 4억·25억 초과 2억, 스트레스 금리 3%)

export const RULES = {
  asOf: '2026-11',
  firstHomeCut: 200, birthCut: 500, reliefMaxPrice: 120000,
  // 경기 규제지역 12곳 (10·15 대책)
  gyeonggiRegulated: ['과천시', '광명시', '성남시 분당구', '성남시 수정구', '성남시 중원구', '수원시 영통구', '수원시 장안구', '수원시 팔달구', '안양시 동안구', '용인시 수지구', '의왕시', '하남시'],
  dsrBank: 0.40,
  stress: { capital: 3.0, local: 0.75 },              // 수도권·규제지역 하한 3%, 지방은 2단계(1.5% × 50%)
  stressRatio: {                                        // 금리 유형별 적용비율 (5년 고정·주기 기준)
    capital: { variable: 1, mixed: 0.8, periodic: 0.4, fixed: 0 },
    local: { variable: 1, mixed: 0.6, periodic: 0.3, fixed: 0 },
  },
  capByPrice: [[150000, 60000], [250000, 40000], [Infinity, 20000]],   // 수도권·규제지역 주택구입 주담대 최대한도
};

const won = (x) => Math.round(x);

/** 1주택 표준세율(%) — 6억 이하 1%, 6~9억 (가액×2/3억 − 3)%, 9억 초과 3% */
export function baseRate(price) {
  if (price <= 60000) return 1;
  if (price <= 90000) return Math.round(((price / 10000) * 2 / 3 - 3) * 10000) / 10000;   // 소수점 넷째 자리까지
  return 3;
}

/**
 * 취득세
 * @param {object} p price, over85(bool), regulated(bool), owned(취득 전 세대 주택 수), temporary(일시적 2주택),
 *                   firstHome, birth(감면 대상 출산 가구)
 */
export function acquisitionTax(p) {
  const price = Math.max(0, p.price || 0);
  const n = (p.owned || 0) + 1;                       // 이번 집을 더한 주택 수
  let rate, heavy = false, why;
  if (n === 1) { rate = baseRate(price); why = '1주택 표준세율'; }
  else if (n === 2) {
    if (p.regulated && !p.temporary) { rate = 8; heavy = true; why = '조정대상지역 2주택 중과'; }
    else { rate = baseRate(price); why = p.regulated ? '일시적 2주택 — 1주택 세율' : '비조정지역 2주택 — 1주택 세율'; }
  } else if (n === 3) { rate = p.regulated ? 12 : 8; heavy = true; why = p.regulated ? '조정대상지역 3주택 중과' : '비조정지역 3주택 중과'; }
  else { rate = 12; heavy = true; why = '4주택 이상 중과'; }

  const tax = won(price * rate / 100);
  const edu = won(heavy ? price * 0.004 : tax * 0.1);
  const farmRate = !p.over85 ? 0 : rate === 12 ? 1.0 : rate === 8 ? 0.6 : 0.2;
  const farm = won(price * farmRate / 100);

  // 감면은 무주택자가 12억 이하 집을 살 때만. 생애최초와 출산은 겹치지 않아 큰 쪽 하나를 쓴다
  let relief = 0, reliefName = null;
  const reliefOk = n === 1 && price <= RULES.reliefMaxPrice;
  if (reliefOk) {
    const first = p.firstHome ? Math.min(tax, RULES.firstHomeCut) : 0;
    const birth = p.birth ? Math.min(tax, RULES.birthCut) : 0;
    if (birth >= first && birth > 0) { relief = birth; reliefName = '출산·양육 감면'; }
    else if (first > 0) { relief = first; reliefName = '생애최초 감면'; }
  }
  // 85㎡ 초과 주택은 감면받은 취득세의 20%를 농어촌특별세로 낸다 (85㎡ 이하 서민주택은 비과세)
  const farmOnRelief = p.over85 ? won(relief * 0.2) : 0;
  const total = tax - relief + edu + farm + farmOnRelief;
  return {
    rate, heavy, why, tax, edu, farm, farmRate, relief, reliefName, farmOnRelief, total,
    reliefMissed: n === 1 && price > RULES.reliefMaxPrice && (p.firstHome || p.birth),
    effective: price ? total / price * 100 : 0,
  };
}

/** 매매 중개보수 상한 (2021.10 개정 요율) */
export function brokerFee(price) {
  const t = [[5000, 0.6, 25], [20000, 0.5, 80], [90000, 0.4], [120000, 0.5], [150000, 0.6], [Infinity, 0.7]];
  const [, pct, cap] = t.find(([upto]) => price < upto);
  const fee = price * pct / 100;
  return { pct, fee: won(cap ? Math.min(fee, cap) : fee) };
}

/** 원리금균등 월 상환액 */
export function monthly(amount, ratePct, years) {
  const r = ratePct / 100 / 12, n = years * 12;
  if (!amount || !n) return 0;
  return r ? amount * r / (1 - (1 + r) ** -n) : amount / n;
}
/** 월 상환액으로 빌릴 수 있는 원금 */
export function principalFor(monthlyPay, ratePct, years) {
  const r = ratePct / 100 / 12, n = years * 12;
  if (monthlyPay <= 0 || !n) return 0;
  return r ? monthlyPay * (1 - (1 + r) ** -n) / r : monthlyPay * n;
}

const area = (p) => (p.region === 'local' ? 'local' : 'capital');   // 서울·경기 규제지역도 수도권으로 본다

/** 시중은행 주택담보대출 (DSR 40%, 스트레스 DSR) */
export function bankLoan(p) {
  const price = p.price, regulated = p.region === 'regulated', capital = area(p) === 'capital';
  const notes = [];
  let ltv;
  if (p.owned >= 2) ltv = capital ? 0 : 60;
  else if (p.owned === 1) ltv = capital ? (p.temporary ? (regulated ? 40 : 70) : 0) : 60;
  else if (p.firstHome) ltv = capital ? 70 : 80;
  else ltv = regulated ? 40 : 70;
  if (capital && p.owned >= 1 && !ltv) notes.push('수도권·규제지역은 기존 집을 팔 계획이 없는 1주택 이상이면 집 사는 주담대를 받을 수 없어요.');
  if (capital && p.owned === 1 && ltv) notes.push('기존 집을 6개월 안에 처분하는 조건이에요.');
  if (capital && p.owned === 0) notes.push('대출을 받으면 6개월 안에 전입해야 해요.');

  const byLtv = price * ltv / 100;
  const cap = capital ? RULES.capByPrice.find(([upto]) => price <= upto)[1] : Infinity;
  const stress = Math.round(RULES.stress[area(p)] * RULES.stressRatio[area(p)][p.rateType || 'mixed'] * 100) / 100;
  const room = (p.income * RULES.dsrBank - (p.otherDebt || 0)) / 12;   // 한 달에 갚을 수 있는 원리금 (만원)
  const byDsr = principalFor(room, p.rate + stress, p.years);
  const amount = Math.max(0, Math.min(byLtv, cap, byDsr));
  const limitBy = amount === 0 ? (ltv ? 'DSR' : 'LTV') : amount === byLtv ? 'LTV' : amount === cap ? '최대한도' : 'DSR';
  return {
    key: 'bank', name: '시중은행 주담대', ok: amount > 0, ltv, byLtv: won(byLtv), cap, byDsr: won(Math.max(0, byDsr)), stress,
    amount: won(Math.floor(amount / 100) * 100), limitBy, rate: p.rate, years: p.years, notes,
  };
}

/** 정책대출 — 주택도시기금 디딤돌·신생아 특례, 주택금융공사 보금자리론. DSR 대신 DTI 60% */
const POLICY = [
  {
    key: 'baby', name: '신생아 특례 디딤돌', rate: 2.7, years: 30,
    check: (p) => [
      [p.birth, '대출 신청일 기준 2년 안에 아이를 낳았거나 입양한 가구만 돼요.'],
      [p.owned === 0, '무주택 세대주만 돼요 (1주택은 대환만).'],
      [p.income <= 20000, '부부합산 연소득 2억 원 이하만 돼요.'],
      [p.price <= 90000, '주택 평가액 9억 원 이하만 돼요.'],
      [!p.over85, '전용 85㎡ 이하만 돼요 (읍·면 100㎡).'],
    ],
    limit: () => 40000,
  },
  {
    key: 'didim', name: '디딤돌 대출', rate: 3.4, years: 30,
    check: (p) => {
      const inc = p.newlywed ? 8500 : (p.firstHome || p.kids >= 2) ? 7000 : 6000;
      const max = (p.newlywed || p.kids >= 2) ? 60000 : 50000;
      return [
        [p.owned === 0, '무주택 세대주만 돼요.'],
        [p.income <= inc, `부부합산 연소득 ${fmt(inc)} 이하만 돼요.`],
        [p.price <= max, `주택 평가액 ${fmt(max)} 이하만 돼요.`],
        [!p.over85, '전용 85㎡ 이하만 돼요 (읍·면 100㎡).'],
      ];
    },
    limit: (p) => (p.newlywed || p.kids >= 2 ? 32000 : p.firstHome ? 24000 : 20000),
  },
  {
    key: 'bogeum', name: '보금자리론', rate: 4.3, years: 40,
    check: (p) => {
      const inc = p.kids >= 2 ? 10000 : p.kids === 1 ? 9000 : p.newlywed ? 8500 : 7000;
      return [
        [p.owned === 0 || (p.owned === 1 && p.temporary), '무주택이거나, 기존 1주택을 3년 안에 팔 때만 돼요.'],
        [p.income <= inc, `부부합산 연소득 ${fmt(inc)} 이하만 돼요.`],
        [p.price <= 60000, '주택가격 6억 원 이하만 돼요.'],
      ];
    },
    limit: (p) => (p.firstHome && p.owned === 0 ? 42000 : p.kids >= 2 ? 40000 : 36000),
  },
];

export function policyLoans(p, rates = {}) {
  return POLICY.map((d) => {
    const fails = d.check(p).filter(([ok]) => !ok).map(([, why]) => why);
    const rate = rates[d.key] ?? d.rate, years = d.years;
    const ltv = p.firstHome && p.owned === 0 && area(p) === 'local' ? 80 : 70;
    const byLtv = p.price * ltv / 100, cap = d.limit(p);
    const byDti = principalFor((p.income * 0.6 - (p.otherDebt || 0)) / 12, rate, years);
    const amount = fails.length ? 0 : Math.max(0, Math.min(byLtv, cap, byDti));
    const limitBy = amount === byLtv ? 'LTV' : amount === cap ? '최대한도' : 'DTI';
    return { key: d.key, name: d.name, ok: !fails.length && amount > 0, fails, ltv, cap, byLtv: won(byLtv), byDti: won(Math.max(0, byDti)), amount: won(Math.floor(amount / 100) * 100), limitBy, rate, years, notes: [] };
  });
}

/** 분양(청약 당첨) 자금 일정 — 계약금 · 중도금 · 잔금 */
export function saleSchedule(p, loan, tax) {
  const price = p.price;
  const deposit = price * p.depositPct / 100;
  const middle = price * p.middlePct / 100;
  const middleLoan = Math.min(middle, price * p.middleLoanPct / 100);
  const balance = price - deposit - middle;
  const atMoveIn = balance + middleLoan - loan + tax;    // 입주 때: 잔금 + 중도금대출 갚기 − 잔금대출 + 취득세
  return {
    deposit: won(deposit), middle: won(middle), middleLoan: won(middleLoan), middleSelf: won(middle - middleLoan),
    balance: won(balance), atMoveIn: won(atMoveIn), cash: won(deposit + middle - middleLoan + atMoveIn),
  };
}

/** 금액 표시 — 12345 → '1억 2,345만 원' */
export function fmt(man, unit = ' 원') {
  const v = Math.round(man || 0), neg = v < 0, a = Math.abs(v);
  if (!a) return `0${unit.trim()}`;
  const eok = Math.floor(a / 10000), rest = a % 10000;
  const s = eok ? `${eok}억${rest ? ` ${rest.toLocaleString('ko-KR')}만` : ''}` : `${rest.toLocaleString('ko-KR')}만`;
  return `${neg ? '−' : ''}${s}${unit}`;
}
