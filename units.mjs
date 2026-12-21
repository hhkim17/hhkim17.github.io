// 공고문 글자에서 이번에 모집하는 세대 수 읽기 — 청년안심주택(«금회 추가모집 N세대»)·SH(«공급규모 : 총 N세대», 매입임대 표의 «N 호»)
const num = (s) => Number(String(s).replace(/,/g, ''));
/** 공고문 글자에서 이번에 모집하는 세대 수를 읽는다 (없으면 null) */
export function extractUnits(text = '') { return extractUnitsW(text)?.n ?? null; }

/** 세대 수와 단위(세대·호) — {n, w} 또는 null. LH 매입임대·SH 사회주택은 «호»로 쓴다 */
export function extractUnitsW(text = '') {
  const t = text.replace(/\s+/g, ' ');
  // 청년안심주택: «공급호수 : 총 270 세대 중 공공지원민간임대 195 세대 중 금회(금번) 추가모집 … 2 세대»
  const h = t.match(/공급\s*호수\s*:\s*(.{0,400})/);
  if (h) {
    const s = h[1].split(/ - (?:단\s*지\s*명|시\s*행\s*사)/)[0];
    const k = s.search(/금회|금번/);
    if (k >= 0) {
      const m = s.slice(k).match(/([\d,]+)\s*세대/);
      return m ? { n: num(m[1]), w: '세대' } : null;   // 금회 몇 세대가 없으면 예비자 모집 — 세대 수를 단정하지 않는다
    }
    const p = s.match(/공공지원\s*민간임대\s*(?:전체\s*)?([\d,]+)\s*세대/);
    if (p) return { n: num(p[1]), w: '세대' };
    const a = s.match(/총\s*([\d,]+)\s*세대/);
    if (a) return { n: num(a[1]), w: '세대' };
  }
  // SH 등: «공급규모 : 총 97 세대», «모집호수 : 총 7,000호», «공급대상주택 : 25 호», «공급 형태 : 2 세대»
  const g = t.match(/(?:공급\s*규모|모집\s*호수|공급\s*호수|공급\s*세대\s*수?|모집\s*세대\s*수?|공급\s*대상\s*주택|공급\s*형태|공급\s*물량)\s*:\s*(?:총\s*)?([\d,]+)\s*(세대|호|가구)(?![가-힣])/);
  if (g) return { n: num(g[1]), w: g[2] === '가구' ? '세대' : g[2] };
  // 매입임대 표: «모집호수 계 … 보증금 임대료 503 호 원룸 26.03 … 342,000 1 호»
  const tb = t.match(/모집\s*호수[^:]{0,300}?\d{1,3}(?:,\d{3})+\s+(\d{1,3})\s*호(?![가-힣])/);
  if (tb) return { n: num(tb[1]), w: '호' };
  // «303호 원룸 1세대 추가 모집»
  const r = t.match(/([\d,]+)\s*세대\s*추가\s*모집/);
  if (r) return { n: num(r[1]), w: '세대' };
  // SH 사회주택·매입임대: «모집 세대 … 2F 101 호 47.28 (57.57) …», «공실 정보 … 화곡 304 호 21 ㎡» — 표에 나온 호실 수를 센다
  const hd = t.search(/모집\s*세대|공실\s*정보/);
  if (hd >= 0) {
    const rooms = new Set([...t.slice(hd, hd + 4000).matchAll(/(?<![제\d])(\d{3,4})\s*호\s+\d{1,3}(?:\.\d+)?\s*(?:㎡|\(|\d)/g)].map((m) => m[1]));
    if (rooms.size) return { n: rooms.size, w: '호' };
  }
  return null;
}

/** 세대 수 없이 예비자만 모집하는 공고인지 («금회 … 예비자», «예비입주자 모집») */
export function isWaitlist(text = '') {
  const t = text.replace(/\s+/g, ' ');
  const h = t.match(/공급\s*호수\s*:\s*(.{0,400})/);
  if (h) {
    const s = h[1].split(/ - (?:단\s*지\s*명|시\s*행\s*사)/)[0];
    const k = s.search(/금회|금번/);
    if (k >= 0 && /예비/.test(s.slice(k)) && !/[\d,]+\s*세대/.test(s.slice(k))) return true;
  }
  return false;
}
