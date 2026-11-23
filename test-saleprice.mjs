// 자가 점검: node test-saleprice.mjs — LH 공고문 가격표에서 분양가를 읽는지
import assert from 'node:assert';
import { extractSalePrice } from './criteria.mjs';

// 의정부우정 A-1 잔여세대(2026.11) — 「단위 : 천원」, 주택가격 = 계약금 + 잔금 + 융자금, 마이너스옵션 줄은 뺀다
const uijeongbu = '■ 분양가격 납부조건 등 안내 [ 단위 : 천원 ] 주택형 타입 층별 타입별 주택가격 계약금 ( 천만원 정액제 ) 잔금 융자금 059.0000 O 59A1 1 층 기본형 367,140 10,000 302,140 55,000 5 층 ~ 최상층 기본형 390,580 10,000 325,580 55,000 마이너스옵션 362,412 10,000 297,412 55,000';
assert.deepStrictEqual(extractSalePrice(uijeongbu), { min: 36714, max: 39058 });

// 고양지축 B-1(2026.11) — 원 단위. 앞의 옵션 «합계»는 분양가가 아니다
const jichuk = '공급금액 안내 합계 34,749,000 3,716,000 31,033,000 블록 주택형 동 호 타입별 주택가격 계약금 10% 잔금 융자금 B-1 059.9300B 106 2103 기본형 464,060,000 46,406,000 362,654,000 55,000,000 084.8800A 103 1602 기본형 655,830,000 65,583,000 515,247,000 75,000,000';
assert.deepStrictEqual(extractSalePrice(jichuk), { min: 46406, max: 65583 });

// 안성 동인힐타운 공가 매각 — 「분양가격(원) · 계약금 · 잔금」
const anseong = '분양가격 ( 원 ) 난방방식 59A A 102 59.7100 13.3100 73.0200 110,000,000 11,000,000 99,000,000 개별난방 2013 A 202 59.7100 13.3100 73.0200 119,500,000 11,950,000 107,550,000';
assert.deepStrictEqual(extractSalePrice(anseong), { min: 11000, max: 11950 });

// 합이 맞지 않으면 읽지 않는다
assert.strictEqual(extractSalePrice('분양가격 400,000,000 40,000,000 300,000,000'), null);
console.log('saleprice ok');
