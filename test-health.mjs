// 자가 점검: node test-health.mjs
import assert from 'node:assert';
import { assess, sanitize } from './health.mjs';
import { lhNotices } from './lh.mjs';

const row = (kind, receiptEnd) => ({ kind, receiptEnd });
const FUTURE = '2999-01-01', PAST = '2000-01-01';
const prev = (rows) => ({ builtAt: Date.now(), listings: rows });
const others = Array.from({ length: 50 }, () => row('APT', FUTURE));

// 접수 중 2건 + 마감 20건이던 종류가 0이 되면 고장
const mixed = [...others, row('REMNDR', FUTURE), row('REMNDR', FUTURE), ...Array(20).fill(row('REMNDR', PAST))];
assert.deepStrictEqual(assess(prev(mixed), { listings: others }).carryKinds, ['REMNDR']);

// 전부 마감이던 종류가 0이 되는 건 고장이 아니다 (HUG 사례)
const closed = [...others, ...Array(14).fill(row('HUG', PAST))];
assert.deepStrictEqual(assess(prev(closed), { listings: others }).carryKinds, []);

// LH 공고에 합쳐진 마이홈 공고는 사라진 게 아니다
const mh = Array.from({ length: 6 }, (_, i) => ({ id: `MH${i}`, kind: 'MYHOME_SALE', receiptEnd: FUTURE }));
const lhRow = { kind: 'LH_SALE', receiptEnd: FUTURE, mergedIds: mh.map((r) => r.id) };
assert.deepStrictEqual(assess(prev([...others, ...mh]), { listings: [...others, lhRow] }).carryKinds, []);

// 원래 몇 건 안 되던 종류는 0이어도 고장이 아니다
const small = [...others, row('RENT', FUTURE), row('RENT', FUTURE)];
assert.deepStrictEqual(assess(prev(small), { listings: others }).carryKinds, []);

// LH 서버가 죽으면 32구간을 다 돌지 않고 3번째 실패에서 멈춘다
let calls = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async () => { calls++; throw new Error('boom'); };   // 재시도 없는 오류
await assert.rejects(lhNotices('k', { cnpCd: '11' }), /boom/);
assert.strictEqual(calls, 3);
globalThis.fetch = realFetch;

// 이상값은 지운다: 공고보다 몇 해 앞선 발표일, 접수 전 발표, 터무니없는 월임대료
const odd = { noticeDate: '2026-11-19', receiptStart: '2026-11-30', resultDate: '2019-09-27', docsResultDate: '2026-11-20',
  contractEnd: '2029-04-30', rent: { depositMin: 612, depositMax: 29341, monthlyMin: 1.1, monthlyMax: 28 } };
assert.deepStrictEqual(sanitize(odd).length, 3);
assert.strictEqual(odd.resultDate, null); assert.strictEqual(odd.docsResultDate, null); assert.strictEqual(odd.rent, null);
assert.strictEqual(odd.contractEnd, '2029-04-30');   // 예비입주자 계약은 몇 해 이어질 수 있다
assert.deepStrictEqual(sanitize({ noticeDate: '2026-11-19', receiptStart: '2026-11-30', rent: { depositMin: 648.8, depositMax: 2149, monthlyMin: 5.5, monthlyMax: 6.8 } }), []);

console.log('ok');
