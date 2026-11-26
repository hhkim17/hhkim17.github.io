// 한 번 쓰고 지우는 점검: SH 문서변환(htmlConverter) 결과에서 임대조건이 읽히는지
import { fetchRetry } from './net.mjs';
const UA = 'Mozilla/5.0';
for (const [seq, fileSeq] of [[313268, 1], [313225, 1]]) {
  const conv = `https://www.i-sh.co.kr/main/com/util/htmlConverter.do?brd_id=GS0401&seq=${seq}&data_tp=A&file_seq=${fileSeq}`;
  const res = await fetchRetry(conv, { headers: { 'User-Agent': UA }, redirect: 'manual' });
  const loc = res.headers.get('location'); console.log(`\n==== ${seq} status=${res.status} loc=${loc}`);
  if (!loc) continue;
  const u = new URL(loc, 'https://www.i-sh.co.kr'); const fn = u.searchParams.get('fn'), rs = u.searchParams.get('rs');
  for (let i = 1; i <= 6; i++) {
    let r; try { r = await fetchRetry(`https://www.i-sh.co.kr${rs}${fn}.files/${fn}_${i}.xml`, { headers: { 'User-Agent': UA }, retries: 1 }); } catch (e) { console.log('  page', i, e.message); break; }
    if (!r.ok) { console.log('  page', i, r.status); break; }
    const xml = await r.text();
    if (i === 1) console.log('  XML 앞부분:', xml.slice(0, 700).replace(/\n/g, ' '));
    const spaced = xml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const at = spaced.search(/보\s*증\s*금|임\s*대\s*료/);
    console.log(`  page ${i} 글자 ${spaced.length}`, at >= 0 ? `\n  …${spaced.slice(Math.max(0, at - 200), at + 1200)}` : '');
  }
}
