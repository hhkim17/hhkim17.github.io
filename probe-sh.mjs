const L = 'https://www.i-sh.co.kr/main/lay2/program/S1T1637C1639/www/brd/m_247/list.do';
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36' };
const first = (h) => (h.match(/getDetailView\('(\d+)'\)/) || [])[1];
const r0 = await fetch(L, { headers: UA }); const h0 = await r0.text();
const cookie = (r0.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
const form = h0.slice(h0.indexOf('id="mainform"'), h0.indexOf('</form>', h0.indexOf('id="mainform"')));
const fields = [...form.matchAll(/<(?:input|select)[^>]*name="([^"]+)"[^>]*?(?:value="([^"]*)")?[^>]*>/g)].map((m) => [m[1], m[2] ?? '']);
console.log('폼 칸', JSON.stringify(fields));
const gp = h0.match(/function\s+getPaging\s*\([^)]*\)\s*\{[\s\S]{0,600}?\n\s*\}/); console.log('getPaging', gp?.[0].replace(/\s+/g, ' '));
const body = (p) => new URLSearchParams([...fields.filter(([k]) => k !== 'page'), ['page', String(p)]]).toString();
for (const [n, opt] of [
  ['POST 폼 전체', { method: 'POST', headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded', Referer: L }, body: body(2) }],
  ['POST 폼 전체+쿠키', { method: 'POST', headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded', Referer: L, Cookie: cookie }, body: body(2) }],
  ['GET 폼 전체', null],
]) {
  try { const r = opt ? await fetch(L, opt) : await fetch(`${L}?${body(2)}`, { headers: UA }); const h = await r.text(); console.log(n, r.status, first(h), r.status >= 500 ? h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 200) : ''); } catch (e) { console.log(n, e.message); }
}
