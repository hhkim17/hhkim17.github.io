// 자가 점검: node test-watch.mjs — 메일 알림 조건이 공고를 맞게 고르는지
import assert from 'node:assert';
import { makeMatcher } from './watch.mjs';
const GG = ['수원시', '과천시'];
const base = { '코너': [], '관심지역': ['서울', '경기'], '최대분양가_억': 9, '최대보증금_억': 1, '가격정보없어도_알림': false };
const m = makeMatcher(base, GG);
// 청년안심주택은 임대다 — 공고문에서 읽은 최저 보증금으로 보증금 한도를 본다
assert.equal(m({ kind: 'YOUTHSAFE', region: '서울', corner: 'youth', models: [], rent: { depositMin: 6000 } }), true);
assert.equal(m({ kind: 'YOUTHSAFE', region: '서울', corner: 'youth', models: [], rent: { depositMin: 12820 } }), false);
// 금액을 모르면 '금액 없는 공고도 받기'를 꺼 두었을 때 뺀다
assert.equal(m({ kind: 'SH', region: '서울', corner: 'purchase', models: [] }), false);
assert.equal(makeMatcher({ ...base, '가격정보없어도_알림': true }, GG)({ kind: 'SH', region: '서울', corner: 'purchase', models: [] }), true);
// 분양가 한도
assert.equal(m({ kind: 'APT', region: '경기', gu: '수원시', corner: 'apt', models: [{ priceManwon: 80000, exclusiveArea: 84 }] }), true);
assert.equal(m({ kind: 'APT', region: '경기', gu: '수원시', corner: 'apt', models: [{ priceManwon: 120000, exclusiveArea: 84 }] }), false);
// 구·시는 같은 지역 안에서만 좁힌다
const g = makeMatcher({ ...base, '관심자치구': ['강남구'] }, GG);
assert.equal(g({ kind: 'APT', region: '경기', gu: '수원시', corner: 'apt', models: [{ priceManwon: 50000 }] }), true);
assert.equal(g({ kind: 'APT', region: '서울', gu: '송파구', corner: 'apt', models: [{ priceManwon: 50000 }] }), false);
console.log('메일 조건 통과');
