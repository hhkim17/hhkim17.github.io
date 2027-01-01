// 한 번 쓰고 지우는 점검: SH 게시판 2쪽을 여는 방법 찾기
const L = 'https://www.i-sh.co.kr/main/lay2/program/S1T1637C1639/www/brd/m_247/list.do';
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36' };
const first = (h) => (h.match(/getDetailView\('(\d+)'\)/) || [])[1];
const r0 = await fetch(L, { headers: UA }); const h0 = await r0.text();
console.log('1쪽', r0.status, first(h0));
// 페이지 이동 스크립트·폼 살펴보기
for (const m of h0.matchAll(/<form[^>]*>|function\s+\w*(?:page|Page|go|List)\w*\s*\([^)]*\)\s*\{[^}]{0,300}|name="(?:page|pageIndex|curPage|pageNo|cpage)[^"]*"[^>]*>/g)) console.log('  ·', m[0].replace(/\s+/g, ' ').slice(0, 300));
for (const m of h0.matchAll(/<a[^>]*#none[^>]*>[^<]{0,6}<\/a>/g)) { console.log('  a', m[0].slice(0, 200)); break; }
const tries = [
  ['GET page=2', `${L}?page=2`],
  ['GET pageIndex=2', `${L}?pageIndex=2`],
  ['GET curPage=2', `${L}?curPage=2`],
  ['GET pageNo=2', `${L}?pageNo=2`],
  ['GET cpage=2', `${L}?cpage=2`],
];
for (const [n, u] of tries) { try { const r = await fetch(u, { headers: UA }); const h = await r.text(); console.log(n, r.status, first(h)); } catch (e) { console.log(n, e.message); } }
for (const k of ['page', 'pageIndex', 'curPage', 'pageNo', 'cpage']) {
  try { const r = await fetch(L, { method: 'POST', headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: `${k}=2` }); const h = await r.text(); console.log('POST', k, r.status, first(h)); } catch (e) { console.log('POST', k, e.message); }
}
