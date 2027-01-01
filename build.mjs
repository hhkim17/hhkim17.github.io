#!/usr/bin/env node
// 정적 사이트 빌드 — 공고를 전부 받아 docs/ 에 넣는다.
// GitHub Pages가 docs/ 를 그대로 서빙하므로 서버 없이 누구나 열 수 있다.
//   node build.mjs           (config.json 또는 APPLYHOME_SERVICE_KEY 사용)

import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getServiceKey } from './store.mjs';
import { scrapeNotes } from './scrape.mjs';
import { collectListings, enrichMany, readCriteriaMany, isClosed, sourceStatus, log, state, APPLYHOME_TIME } from './collect.mjs';
import { CORNERS } from './normalize.mjs';
import { assess, carryable, carryableBroken, inspect, markSources, sanitize } from './health.mjs';
import { buildPages } from './pages.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const OUT = path.join(ROOT, 'docs');

// 브라우저가 index.html 과 app.js 를 서로 다른 시점 것으로 물고 있으면
// 화면 조각이 어긋나 버튼이 죽는다. 그래서 주소에 내용 해시를 붙여
// 코드가 바뀌면 반드시 새로 받게 한다.
const stampAssets = () => {
  const files = ['app.js', 'styles.css', 'standards.js', 'rank.js', 'sync.js', 'watch.js', 'calc.js', 'mapq.js']
    .filter((f) => fs.existsSync(path.join(OUT, f)));
  const h = crypto.createHash('sha1');
  for (const f of files) h.update(fs.readFileSync(path.join(OUT, f)));
  const v = h.digest('hex').slice(0, 8);

  const idx = path.join(OUT, 'index.html');
  fs.writeFileSync(idx, fs.readFileSync(idx, 'utf8')
    .replace(/(href|src)="((?:styles\.css|app\.js))"/g, `$1="$2?v=${v}"`));

  // 계산기 페이지도 같은 해시로 묶는다 (calc.js 와 styles.css 를 옛것으로 물면 화면이 깨진다)
  const calc = path.join(OUT, 'calc.html');
  if (fs.existsSync(calc)) fs.writeFileSync(calc, fs.readFileSync(calc, 'utf8')
    .replace(/href="styles\.css"/, `href="styles.css?v=${v}"`)
    .replace(/from '\.\/calc\.js'/, `from './calc.js?v=${v}'`));

  const appJs = path.join(OUT, 'app.js');
  fs.writeFileSync(appJs, fs.readFileSync(appJs, 'utf8')
    .replace(/from '\.\/(sync|standards|rank|watch|mapq)\.js'/g, `from './$1.js?v=${v}'`));
  return v;
};

const copyAssets = () => {
  // 기준표는 standards.mjs 하나만 고치면 되도록, 화면용 사본을 여기서 만든다
  fs.copyFileSync(path.join(ROOT, 'standards.mjs'), path.join(PUBLIC, 'standards.js'));
  fs.copyFileSync(path.join(ROOT, 'watch.mjs'), path.join(PUBLIC, 'watch.js'));   // 메일 알림 규칙도 화면과 같이 쓴다
  fs.mkdirSync(path.join(OUT, 'data'), { recursive: true });
  for (const f of fs.readdirSync(PUBLIC)) fs.copyFileSync(path.join(PUBLIC, f), path.join(OUT, f));
  fs.writeFileSync(path.join(OUT, '.nojekyll'), ''); // _ 로 시작하는 파일도 서빙되게
  return stampAssets();
};

// --assets: 화면 코드만 docs/ 로 복사한다. 인증키도, API 호출도 필요 없다.
// 코드를 고치면 곧바로 사이트에 반영하기 위한 경로.
if (process.argv.includes('--assets')) {
  copyAssets();
  buildPages(OUT, { log });   // 페이지 틀을 고쳤을 수도 있으니 지금 데이터로 다시 만든다
  log('화면 코드만 docs/ 로 복사했습니다 (데이터는 그대로).');
  process.exit(0);
}

const key = getServiceKey();
if (!key) {
  console.error('인증키가 없습니다. config.json 을 만들거나 APPLYHOME_SERVICE_KEY 를 지정하세요.');
  process.exit(1);
}

// 직전 스냅샷 — 상류 API 장애로 텅 빈 결과가 나왔을 때 덮어쓰지 않기 위한 기준
const prevPath = path.join(OUT, 'data', 'listings.json');
let prev = null;
let carried = [];   // 상류가 죽은 출처를 직전 스냅샷에서 그대로 가져온 것
try { prev = JSON.parse(fs.readFileSync(prevPath, 'utf8')); } catch { /* 첫 빌드 */ }

const data = await collectListings(key);

// 상류가 흔들려도 사이트가 거짓말하지 않게 — 판단은 health.mjs 가 한다
// SH 게시판을 1쪽만 읽은 날은 나머지 SH 공고를 직전 자료에서 이어 붙인다 (새 글은 1쪽에 올라온다)
if (scrapeNotes.shPartial && prev) {
  const have = new Set(data.listings.map((l) => l.id));
  const older = prev.listings.filter((l) => l.kind === 'SH' && !have.has(l.id));
  data.listings.push(...older);
  log(`SH 게시판 2쪽부터 열리지 않아 지난 SH 공고 ${older.length}건을 직전 자료에서 이어 붙였습니다.`);
}
const verdict = assess(prev, data);
for (const i of verdict.issues) {
  log(i.level === 'info' ? `  ${i.text}` : `::${i.level === 'error' ? 'error' : 'warning'}::${i.text}`);
}
// 어떤 공고가 못 읽혔는지 남겨 둬야 다음에 고칠 수 있다
for (const m of (verdict.missing || []).slice(0, 15)) log(`    · ${m.name?.slice(0, 60)} (${m.noticeUrl})`);

if (verdict.decision === 'hold') {
  data.errors.forEach((e) => log(`  ⚠︎ ${e}`));
  copyAssets();   // 화면 코드는 최신으로 두되 데이터는 그대로 둔다
  buildPages(OUT, { log });
  log('데이터를 갱신하지 않고 화면 코드만 반영했습니다.');
  process.exit(0);
}
if (verdict.decision === 'carry') {
  // 처음 이어 붙인 시각을 지켜야 7일 상한이 걸린다 — 빌드마다 새로 찍으면 영원히 남는다
  carried = prev.listings.filter((l) => verdict.carryKinds.includes(l.kind) && carryableBroken(l))
    .map((l) => ({ ...l, staleFrom: l.staleFrom ?? prev.builtAt }));
}

log(`상세 보강 (${data.listings.length}건)`);
let last = 0;
await enrichMany(key, data.listings, (done, total) => {
  if (done - last >= 25 || done === total) { log(`  ${done}/${total}`); last = done; }
});

// 공고문(PDF)에서 소득·자산 기준을 읽는다 — 유형별 일반 기준보다 정확하다
await readCriteriaMany(data.listings, (done, total) => {
  if (done % 5 === 0 || done === total) log(`  공고문 ${done}/${total}`);
});

// 공고문 서버(LH 등)가 잠시 막히면 이번에 못 읽는다 — 같은 공고는 직전에 읽어 둔 값을 이어 쓴다.
// 공고문은 바뀌지 않으므로 직전 값이 그대로 맞다. (예: 11.21 LH 47건이 fetch failed 로 월세가 사라졌다)
const prevById = new Map((prev?.listings ?? []).map((l) => [l.id, l]));
let kept = 0;
for (const l of data.listings) {
  const p = prevById.get(l.id);
  if (!p) continue;
  let hit = false;
  for (const k of ['rent', 'price', 'criteria', 'gus', 'address', 'gu']) if (l[k] == null && p[k] != null) { l[k] = p[k]; hit = true; }
  if (hit) kept++;
}
if (kept) log(`  공고문 값 ${kept}건은 직전 자료에서 이어 썼습니다`);

// 읽어 낸 값의 상식 검사 — 틀린 날짜·금액은 지워 「공고문 확인」으로 둔다
for (const l of data.listings) {
  const fixed = sanitize(l);
  if (fixed.length) log(`  이상값 지움(${l.name.slice(0, 20)}): ${fixed.join(', ')}`);
}

// 상류가 죽어 새로 못 받은 출처를 직전 값으로 채운다 (이미 보강된 것들이라 그대로 둔다)
if (carried.length) {
  const have = new Set(data.listings.map((l) => l.id));
  const add = carried.filter((l) => !have.has(l.id));
  data.listings.push(...add);
  log(`직전 스냅샷에서 ${add.length}건을 이어 붙였습니다.`);
}

// 낼 준비가 된 목록을 마지막으로 훑는다 — 여기서 걸리면 우리 코드 탓이다
const { issues: flaws, fatal } = inspect(data.listings);
for (const f of flaws) log(`::${f.level === 'error' ? 'error' : 'warning'}::데이터 점검 — ${f.text}`);
if (fatal) {
  // 이름이나 링크가 대량으로 비었다 — 개별 공고가 아니라 정규화가 깨진 것이다
  log('::error::정상적인 공고 형태가 아닙니다. 데이터를 갱신하지 않고 직전 것을 지킵니다.');
  copyAssets();
  buildPages(OUT, { log });
  process.exit(0);
}

// 접수 마감된 공고는 경쟁률이 나오므로 한 번 더 확인해 둔다
const closed = data.listings.filter((l) => isClosed(l) && !l.cmpet).length;

// 접수 마감 시각 — LH 는 목록의 접수 일시(«… ~ 2026.12.23 16:10»)에서, 청약홈 공고는 운영시간(17:30)으로
// LH 목록의 접수 일시가 공고문에서 읽은 값보다 정확하다 — 있으면 그것을 쓴다
for (const l of data.listings) {
  const lh = /~\s*\S+\s+(\d{1,2}):(\d{2})/.exec(l.acceptNote || '');
  if (lh) l.closeTime = `${lh[1].padStart(2, '0')}:${lh[2]}`;
  else if (!l.closeTime && APPLYHOME_TIME.has(l.kind)) { l.closeTime = '17:30'; l.closeTimeNote = '청약홈 운영시간'; }
}

const snapshot = {
  builtAt: Date.now(),
  fetchedAt: data.fetchedAt,
  errors: data.errors,
  lhBlocked: data.lhBlocked,
  cmpetBlocked: state.cmpetBlocked,
  corners: CORNERS,
  // 공표 페이지가 점검 중이면 표가 빠져 소득 판정이 멈춘다 — 못 읽은 표는 직전 값을 유지한다
  standards: { ...prev?.standards, ...data.standards },
  sources: markSources(sourceStatus(data), data.listings, verdict.carryKinds),
  health: { checkedAt: Date.now(), issues: [...verdict.issues, ...flaws] },
  listings: data.listings,
};

// 마감된 공고 페이지를 1년 동안 남기는 보관함 — docs/ 를 통째로 지우기 전에 챙겨 둔다
const archivePath = path.join(OUT, 'data', 'archive.json');
const archiveRaw = fs.existsSync(archivePath) ? fs.readFileSync(archivePath) : null;
// 알림을 이미 보낸 공고 목록(notify.mjs) — 같은 공고를 두 번 보내지 않으려고 docs/ 를 지워도 남긴다
const notifiedPath = path.join(OUT, 'data', 'notified.json');
const notifiedRaw = fs.existsSync(notifiedPath) ? fs.readFileSync(notifiedPath) : null;

fs.rmSync(OUT, { recursive: true, force: true });
copyAssets();
fs.writeFileSync(path.join(OUT, 'data', 'listings.json'), JSON.stringify(snapshot));
if (notifiedRaw) fs.writeFileSync(notifiedPath, notifiedRaw);
if (archiveRaw) fs.writeFileSync(archivePath, archiveRaw);
buildPages(OUT, { log });   // 공고마다 검색엔진이 읽을 수 있는 HTML 페이지

const kb = (fs.statSync(path.join(OUT, 'data', 'listings.json')).size / 1024).toFixed(0);
const byCorner = {};
for (const l of data.listings) byCorner[l.corner] = (byCorner[l.corner] || 0) + 1;

log(`빌드 완료 → docs/  (${data.listings.length}건, ${kb}KB, 경쟁률 미공개 ${closed}건)`);
log(`코너별: ${Object.entries(byCorner).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
if (data.errors.length) data.errors.forEach((e) => log(`  ⚠︎ ${e}`));
