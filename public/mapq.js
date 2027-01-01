// 공고문 주소 → 지도 검색어. 지도는 «시·구 + 도로명 + 건물번호» 또는 «동·리 + 번지»만 있으면 정확히 찾는다.
// 공고문 주소에는 단지명·정비사업명·«일원»·블록 번호가 붙어 있어 그대로 넣으면 엉뚱한 곳을 찍거나(구글) 아무것도 못 찾는다(네이버).
const ROAD = /^(.*?\S(?:로|길)(?:\d+번?길)?\s?\d+(?:-\d+)?)(?=[\s,(\[]|$)/;          // 호매실로 103 · 창룡대로210번길 13
const LOT = /^(.*?\S(?<!개)(?:동|리|가)\s(?:산\s?)?\d+(?:-\d+)?)(?=번|외|[\s,(\[]|$)/;       // 신천동 20-4번지 · 양지리 산105-8
const BLOCK = /^(?:[A-Za-z]{0,3}-?\d+(?:-\d+)*[A-Za-z]?(?:BL|블록|블럭)?|\S*(?:BL|블록|블럭)|내)$/i;   // A-17BL · B2 · 4블록 · Abc-33블록

function clean(raw) {
  let a = raw.replace(/\s+/g, ' ').trim()
    .replace(/(구|시|군)\1(?=\s|$)/g, '$1')        // «강동구구» 오타
    .replace(/([가-힣])\s+(\d+)\s*(로|길)(?=\s|\d|$)/g, '$1$2$3')   // 공고문 글자 띄움: «비전 4 로» → «비전4로»
    .replace(/(\d)\s+(번길|길)(?=\s|\d|$)/g, '$1$2')                // «80 번길» → «80번길»
    .replace(/(로|길)\s+(\d+번?길)(?=\s|$)/g, '$1$2')                // «양곡2로 80번길» → «양곡2로80번길»
    .replace(/\([^)]*\)?|\[[^\]]*\]?/g, ' ')       // (호매실동,○○단지) · [동탄(1) M1블록]
    .split(/[,，]/)[0]                              // «대장동, 오정동, …» → 첫 곳
    .split(/\s(?:일원|일대|외)(?=\s|$)/)[0]         // «…번지 일원 ○○지구 A-17BL» → 번지까지
    .replace(/\s+/g, ' ').trim();
  const m = a.match(ROAD) || a.match(LOT);
  if (m) return { q: m[1], precise: true };
  return { q: a.split(' ').filter((t) => !BLOCK.test(t)).join(' '), precise: false };
}
const hasCity = (q) => /\S(?:시|군|구)(?:\s|$)/.test(q.replace(/^(서울특별시|서울시|인천광역시|경기도)\s?/, ''));

export function mapQuery(address, fallback) {
  const raw = String(address || '');
  let best = clean(raw);
  if (!best.precise) {
    // 괄호 안에 진짜 주소가 있는 경우: «○○지구 4블록(경기도 파주시 동패동 400-7번지 일원)»
    for (const [, inner] of raw.matchAll(/[(\[]([^)\]]+)[)\]]/g)) {
      const c = clean(inner);
      if (!c.precise) continue;
      if (!hasCity(c.q)) c.q = `${best.q.split(' ').slice(0, 2).join(' ')} ${c.q}`.replace(/(\S+시) \1/, '$1');   // «오산시 궐동 822» 앞에 도를 붙인다
      best = c; break;
    }
  }
  // 도·광역시만 남으면 지도가 엉뚱한 곳을 찍는다 → 구·시로
  if (!hasCity(best.q)) return fallback ? { q: fallback, precise: false, rough: true } : null;
  return { ...best, rough: false };
}
