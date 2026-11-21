// 엑셀(.xlsx) 첫 시트를 행 배열로 읽는다 — LH 매입임대는 주택별 임대조건을 공고문이 아니라
// 첨부 엑셀(「공급대상주택목록」)에 싣는다. 라이브러리 없이 zip 을 직접 푼다.
import zlib from 'node:zlib';

function unzip(buf) {
  const files = {};
  // 중앙 디렉터리 끝(EOCD)에서 목록을 읽는다 — 로컬 헤더의 크기 칸은 비어 있을 수 있다
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip 아님');
  let p = buf.readUInt32LE(e + 16);
  const n = buf.readUInt16LE(e + 10);
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extra = buf.readUInt16LE(p + 30), comment = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    files[name] = method === 8 ? zlib.inflateRawSync(raw) : raw;
    p += 46 + nameLen + extra + comment;
  }
  return files;
}

const unxml = (s) => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const colOf = (ref) => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** @returns {string[][]} 첫 시트의 행들 (빈 칸은 '') */
export function xlsxRows(buf) {
  const f = unzip(buf);
  const shared = [...String(f['xl/sharedStrings.xml'] || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => unxml(m[1]));
  const sheet = String(f['xl/worksheets/sheet1.xml'] || '');
  const rows = [];
  for (const r of sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const c of r[1].matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const v = (c[3] || '').match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? unxml(c[3] || '');
      row[colOf(c[1])] = / t="s"/.test(c[2]) ? shared[Number(v)] ?? '' : v;
    }
    rows.push(Array.from(row, (x) => x ?? ''));
  }
  return rows;
}

/** 주택목록 표에서 보증금·월임대료 범위(만원)를 뽑는다. 머리 행의 «임대보증금(원)», «월임대료(원)» 칸을 짝짓는다. */
export function rentFromRows(rows) {
  const hi = rows.findIndex((r) => r.some((c) => /보\s*증\s*금/.test(c)) && r.some((c) => /월\s*임\s*대\s*료/.test(c)));
  if (hi < 0) return null;
  const head = rows[hi];
  const unit = (c) => (/천\s*원/.test(c) ? 0.1 : /만\s*원/.test(c) ? 1 : 0.0001);   // → 만원
  // 보증금 칸 바로 오른쪽(또는 그 다음)의 월임대료 칸을 짝으로 본다
  const pairs = [];
  head.forEach((c, i) => {
    if (!/보\s*증\s*금/.test(c)) return;
    const j = head.findIndex((d, k) => k > i && /월\s*임\s*대\s*료/.test(d));
    if (j > i && j - i <= 2) pairs.push([i, j, unit(c), unit(head[j])]);
  });
  const deposits = [], monthlies = [];
  for (const r of rows.slice(hi + 1)) {
    for (const [i, j, ui, uj] of pairs) {
      const d = Number(String(r[i]).replace(/,/g, '')), m = Number(String(r[j]).replace(/,/g, ''));
      if (d > 0 && m > 0) { deposits.push(d * ui); monthlies.push(m * uj); }
    }
  }
  if (!monthlies.length) return null;
  const r1 = (x) => Math.round(x * 10) / 10;
  return {
    depositMin: r1(Math.min(...deposits)), depositMax: r1(Math.max(...deposits)),
    monthlyMin: r1(Math.min(...monthlies)), monthlyMax: r1(Math.max(...monthlies)),
  };
}
