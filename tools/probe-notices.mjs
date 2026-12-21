// 점검용: 공고문 글자를 로그로 남긴다. 인자: 공고 id 를 쉼표로
import fs from 'fs';
import { pdfToText, pickNoticePdf } from '../pdftext.mjs';
const ids = (process.argv[2] || '').split(',');
const L = JSON.parse(fs.readFileSync('docs/data/listings.json')).listings.filter((l) => ids.includes(l.id));
for (const l of L) {
  const files = (l.attachments || []).map((f) => (f.file ? { name: f.name, url: f.file } : f)).filter((f) => !f.viewer);
  const p = pickNoticePdf(files) ?? (l.noticePdfUrl ? { url: l.noticePdfUrl, name: '공고문' } : null);
  if (!p) { console.log('no pdf', l.id, JSON.stringify(files).slice(0, 300)); continue; }
  try { const t = await pdfToText(p.url, { maxPages: 12 }); console.log('PICK ' + l.id + ' ' + p.name); console.log('<<<DOC ' + l.id + '\n' + t.slice(0, 40000) + '\n>>>'); }
  catch (e) { console.log('fail', l.id, e.message); }
}
