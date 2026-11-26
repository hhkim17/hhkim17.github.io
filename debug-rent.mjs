// 한 번 쓰고 지우는 점검: 월세를 못 읽은 임대 공고의 공고문에서 임대조건 부분만 찍는다
import fs from 'node:fs';
import { pickNoticePdf, pdfToText } from './pdftext.mjs';
import { extractRent, extractRentRows } from './criteria.mjs';
const d = JSON.parse(fs.readFileSync('docs/data/listings.json', 'utf8'));
const R = new Set(['RENT', 'LH_RENT', 'LH_WELFARE', 'MYHOME_RENT', 'SH', 'HUG', 'YOUTHSAFE']);
const today = new Date().toISOString().slice(0, 10);
const files = (l) => (l.attachments || []).map((f) => (f.file ? { name: f.name, url: f.file } : f)).filter((f) => !f.viewer);
const targets = d.listings.filter((l) => R.has(l.kind) && !['발표', '안내'].includes(l.noticeKind) && (!l.receiptEnd || l.receiptEnd >= today)
  && !l.rent && !(l.models || []).some((m) => m.monthlyManwon != null));
for (const l of targets) {
  console.log(`\n==== ${l.id} | ${l.name}\n  noticePdfUrl=${l.noticePdfUrl || ''} attachments=${(l.attachments || []).length} url=${l.url || ''}`);
  const pdf = pickNoticePdf(files(l)) ?? (l.noticePdfUrl ? { url: l.noticePdfUrl, name: '공고문' } : null);
  if (!pdf) { console.log('  (공고문 없음)'); continue; }
  try {
    const raw = await pdfToText(pdf.url, { maxPages: 14 });
    const t = raw.replace(/\s+/g, ' ');
    console.log(`  글자 ${t.length} · extractRent=${JSON.stringify(extractRent(raw))} rows=${(extractRentRows(raw) || []).length}`);
    const hits = [...t.matchAll(/임\s*대\s*조\s*건|임\s*대\s*보\s*증\s*금|월\s*임\s*대\s*료|보\s*증\s*금/g)].map((m) => m.index);
    const seen = [];
    for (const at of hits) { if (seen.some((s) => Math.abs(s - at) < 900)) continue; seen.push(at); if (seen.length > 4) break;
      console.log(`  --- @${at}\n  ${t.slice(Math.max(0, at - 80), at + 900)}`); }
  } catch (e) { console.log('  읽기 실패', e.message); }
}
