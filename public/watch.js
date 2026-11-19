// 메일 알림 조건(watch)으로 공고를 고르는 규칙.
// 서버(notify.mjs)가 메일을 고를 때와, 화면의 「메일 알림 설정」 미리보기가 같은 규칙을 쓴다.
// build.mjs 가 public/watch.js 로 복사하니 여기만 고친다.

export const RENTAL_KINDS = ['RENT', 'LH_RENT', 'LH_WELFARE', 'MYHOME_RENT', 'SH', 'HUG', 'YOUTHSAFE'];
const RENTAL = new Set(RENTAL_KINDS);
// 예전 코너 이름 — 지금은 더 잘게 나뉘었다
const LEGACY_CORNERS = { lhrent: ['publichome', 'happy'], sh: ['purchase', 'longterm', 'youth', 'social'] };
export const normalizeCorners = (list) => [...new Set(list.flatMap((k) => LEGACY_CORNERS[k] || [k]))];
const manwon = (eok) => (eok == null ? Infinity : eok * 10000);

/** 조건(watch) 하나로 공고를 거르는 판정 함수를 만든다 — 구독자마다 조건이 다르다. gyeonggiSi 는 경기 시·군 이름 목록 */
export function makeMatcher(watch, gyeonggiSi) {
  const priceCap = manwon(watch['최대분양가_억']);
  const depositCap = manwon(watch['최대보증금_억']);
  const corners = normalizeCorners(watch['코너'] || []);
  const gus = watch['관심자치구'] || [];
  // 경기를 넣기 전에 구독한 사람은 값이 없다 — 켜지 않은 지역의 메일을 보내지 않는다
  const regions = watch['관심지역']?.length ? watch['관심지역'] : ['서울'];
  const areaMin = watch['전용면적_최소'] ?? 0;
  const areaMax = watch['전용면적_최대'] ?? 9999;
  const specials = watch['해당특별공급'] || [];
  const allowUnpriced = watch['가격정보없어도_알림'] !== false;
  const recruitOnly = watch['모집공고만'] !== false;

  return function matches(l) {
    if (!regions.includes(l.region || '서울')) return false;
    if (corners.length && !corners.includes(l.corner)) return false;
    // 게시판 공고는 '당첨자 발표'·'안내'가 섞인다 — 알림은 모집공고만
    if (recruitOnly && l.noticeKind && l.noticeKind !== '모집') return false;
    // 자치구를 알 수 없는 공고(게시판 수집분 등)는 지역 필터로 걸러내지 않는다.
    // 구·시는 같은 지역 안에서만 좁힌다 — 강남구를 고른 채 경기를 켜도 경기 공고가 와야 한다
    const gusHere = gus.filter((g) => (gyeonggiSi.includes(g) ? '경기' : '서울') === (l.region || '서울'));
    if (gusHere.length && l.gu && !(l.gus?.length ? l.gus : [l.gu]).some((g) => gusHere.includes(g))) return false;

    const models = l.models || [];
    const rental = RENTAL.has(l.kind);
    const cap = rental ? depositCap : priceCap;
    const priceOf = (m) => (rental ? (m.depositManwon ?? m.priceManwon) : m.priceManwon);
    const priced = models.filter((m) => priceOf(m) != null);

    if (priced.length) { if (!priced.some((m) => priceOf(m) <= cap)) return false; }
    // 주택형별 금액이 없으면 공고문 임대조건 표에서 읽은 최저 보증금으로 본다
    else if (rental && l.rent?.depositMin != null) { if (l.rent.depositMin > cap) return false; }
    else if (!allowUnpriced) return false;

    const areas = models.map((m) => m.exclusiveArea).filter((a) => a != null);
    if (areas.length && !areas.some((a) => a >= areaMin && a <= areaMax)) return false;

    // 특별공급 조건은 해당 세대가 배정된 공고에만 적용한다(임대·게시판 공고는 통과)
    if (specials.length && models.some((m) => m.specialUnits > 0)) {
      const hit = specials.some((k) => models.some((m) => (m.special?.[k] || 0) > 0));
      if (!hit) return false;
    }
    return true;
  };
}
