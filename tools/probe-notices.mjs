// 공고문 글자를 몇 건 뽑아 /tmp/probe 에 남긴다 (세대 수 읽기 규칙을 만들 때 쓰는 점검용)
import fs from 'fs';
import { pdfToText, pickNoticePdf } from '../pdftext.mjs';
const kinds = (process.argv[2] || 'SH,YOUTHSAFE').split(',');
const L = JSON.parse(fs.readFileSync('docs/data/listings.json')).listings
  .filter((l) => kinds.includes(l.kind) && ['서울', '경기'].includes(l.region) && l.noticeKind !== '발표');
fs.mkdirSync('/tmp/probe', { recursive: true });
let n = 0;
for (const l of L) {
  const files = (l.attachments || []).map((f) => (f.file ? { name: f.name, url: f.file } : f)).filter((f) => !f.viewer);
  const p = pickNoticePdf(files) ?? (l.noticePdfUrl ? { url: l.noticePdfUrl, name: '공고문' } : null);
  if (!p) continue;
  try {
    const t = await pdfToText(p.url, { maxPages: 12 });
    fs.writeFileSync(`/tmp/probe/${l.kind}_${String(n).padStart(2, '0')}.txt`, `${l.id}\n${l.name}\n${l.kindLabel}\n${t}`);
    console.log('ok', l.kind, l.name.slice(0, 40));
    console.log('<<<DOC ' + l.kind + ' ' + l.id + ' ' + l.name + ' | ' + l.kindLabel + '\n' + t.slice(0, 20000) + '\n>>>');
    if (++n >= 40) break;
  } catch (e) { console.log('fail', l.kind, e.message); }
}
