// 자가 점검: node test-rent.mjs — 공고문 임대조건 표에서 월임대료를 읽는지
import assert from 'node:assert';
import { extractRent } from './criteria.mjs';

// 수원 영구임대 공고문(2026.11)에서 뽑은 실제 글자
const suwon = '※ 중복신청 불가 ■ 임대조건 공급형별 ( ㎡ ) 가군 ( 생계 · 의료급여수급자 등 ) 나군 ( 일반 등 ) 임대보증금 ( 원 ) 월 임대료 ( 원 ) 임대보증금 ( 원 ) 월 임대료 ( 원 ) 계 계약금 ( 계약 시 ) 잔금 ( 입주 시 ) 계 계약금 ( 계약 시 ) 잔금 ( 입주 시 ) 39.04 2,747,000 137,350 2,609,650 54,660 6,361,000 318,050 6,042,950 87,890 39.87 43.90 3,263,000 163,150 3,099,850 64,920 7,555,000 377,750 7,177,350 104,380 • 공고된 임대조건은';
assert.deepStrictEqual(extractRent(suwon), { depositMin: 274.7, depositMax: 755.5, monthlyMin: 5.5, monthlyMax: 10.4 });

// 계 = 계약금 + 잔금 이 안 맞는 숫자 묶음은 읽지 않는다
assert.strictEqual(extractRent('임대조건 월 임대료 1,000,000 200,000 300,000 50,000'), null);
// 임대조건 표가 없으면 null
assert.strictEqual(extractRent('모집공고 신청자격 1,000,000 50,000 950,000 30,000'), null);
// 청년안심주택(공덕역 이서, 2026.11) — 만원 단위 「보증금 임대료」 짝
const youth = '타입 ) 공급 호수 보증금 30% 보증금 35% 보증금 40% 보증금 임대료 보증금 임대료 보증금 임대료 청년 또는 신혼부부 37.36 (37 TYPE) 1 12,820 109 14,960 102 17,100 94 청년 또는 신혼부부 42.57 (42 TYPE) 29 14,560 124 16,990 116 19,410 107 합 계 30 - 임대보증금을';
assert.deepStrictEqual(extractRent(youth), { depositMin: 12820, depositMax: 19410, monthlyMin: 94, monthlyMax: 124 });
// SH 공고문 — 원 단위 짝, 천원 단위 + 계=계약금+잔금, 뒤따르는 «전환 시» 표는 보지 않는다
assert.deepStrictEqual(extractRent('주택 호수 보증금 ( 원 ) 임대료 ( 원 ) 입주일 수락 203 호 43 ㎡ 68 ㎡ 2 룸 160,338,400 444,000 2027. 01. 21.'),
  { depositMin: 16033.8, depositMax: 16033.8, monthlyMin: 44.4, monthlyMax: 44.4 });
assert.deepStrictEqual(extractRent('임대보증금 ( 천원 ) 월임대료 ( 원 ) 계 계약금 잔금 신정도시마을 39 ㎡ 44,000 4,400 39,600 335,000 1 개동 임대보증금 ( 천원 ) 월 임대료 ( 원 ) 44,000 335,000 (+) 80,000 134,000'),
  { depositMin: 4400, depositMax: 4400, monthlyMin: 33.5, monthlyMax: 33.5 });
console.log('임대료 읽기 통과');
