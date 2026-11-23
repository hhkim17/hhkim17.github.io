// 자가 점검: node test-rent.mjs — 공고문 임대조건 표에서 월임대료를 읽는지
import assert from 'node:assert';
import { extractRent, extractRentRows } from './criteria.mjs';
import { applyTypeRent } from './collect.mjs';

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
// LH 행복주택 — «보증금 천원 ( )» 꼴 단위, «(+)…» 최대전환 조건은 건너뛴다
assert.deepStrictEqual(extractRent('임대보증금 천원 ( ) 월 임대료 원 ( ) 계 계약금 잔금 임 대 보 증 금 천원 ( ) 월 임대료 원 ( ) 서울 삼전 26 신혼부부 9 0 10 26.21 84,400 4,220 80,180 351,660 (+)42,000 126,400 141,660 10~14 (-)70,000 14,400 555,820'),
  { depositMin: 8440, depositMax: 8440, monthlyMin: 35.2, monthlyMax: 35.2 });
// 청년안심주택 — «보증금액 임대료»·«보증금 옵션 임대료» (원), 뒤의 소득 기준표(«단위 : 원»)는 읽지 않는다
assert.deepStrictEqual(extractRent('공급 유형 보증금액 임대료 일반공급 청년 18.88m2 803 호 1 84,000,000 339,800 합 계 2 소득 ( 단위 : 원 ) 1 순위 100% 3,813,363 5,866,270 11,192,382 (579,278 원)'),
  { depositMin: 8400, depositMax: 8400, monthlyMin: 34, monthlyMax: 34 });
assert.deepStrictEqual(extractRent('호수 보증금 옵션 임대료 청년 특별 공급 1506 호 17.94 ㎡ 1 35,200,000 보증금 40% 278,430'),
  { depositMin: 3520, depositMax: 3520, monthlyMin: 27.8, monthlyMax: 27.8 });
// 만원 단위에 소수 한 자리 월임대료
assert.deepStrictEqual(extractRent('공급 호수 보증금 40% 보증금 임대료 청년 일반 17.75m2 (510 호 ) 1 5,300 42.6 합 계 2'),
  { depositMin: 5300, depositMax: 5300, monthlyMin: 42.6, monthlyMax: 42.6 });
// LH 행복주택(수원당수) — «+ 8,000» 꼴 전환 조건, 계약금 병합으로 «계 잔금 월임대료»만 있는 줄
assert.deepStrictEqual(extractRent('임대보증금 ( 천원 ) 월임대료 ( 원 ) 임대보증금 ( 천원 ) 월임대료 ( 원 ) 계 계약금 잔금 수원당수 1 단지 14A 23,460 1,000 22,460 103,610 + 8,000 31,460 63,610 - 17,000 6,460 153,190 청년 ( 소득 有 ) 24,840 23,840 109,710 + 9,000 33,840 64,710 - 18,000 6,840 162,210'),
  { depositMin: 2346, depositMax: 2484, monthlyMin: 10.4, monthlyMax: 11 });
// LH 매입임대 주택목록 엑셀 — 수급자·그 외 두 묶음의 보증금·월임대료(원)를 모두 본다
const { rentFromRows } = await import('./xlsx.mjs');
assert.deepStrictEqual(rentFromRows([
  ['순번', '주택정보', '', '임대조건'],
  ['', '주소', '임대보증금(원)', '월임대료(원)', '임대보증금(원)', '월임대료(원)'],
  ['1', '경기도 의정부시', '17380000', '301720', '17380000', '416020'],
  ['', '주소', '임대보증금(원)', '월임대료(원)', '임대보증금(원)', '월임대료(원)'],
  ['2', '경기도 고양시', '9702000', '358880', '9702000', '488660'],
]), { depositMin: 970.2, depositMax: 1738, monthlyMin: 30.2, monthlyMax: 48.9 });
// 행복주택(수서역세권, 2026.11) — 주택형별 줄. 같은 26.54㎡ 라도 대상(주거급여·청년)이 다르면 따로 붙인다
const susu = '임대보증금 ( 천원 ) 월 임대료 ( 원 ) 26A 주거급여 수급자 86 0 30 26.54 13.9212 18.7801 59.2 78,600 3,930 74,670 275,100 (+)33,000 111,600 110,100 26A 청년 ( 소득 無 ) 10 0 10 26.54 13.9212 18.7801 59.2 89,080 4,454 84,626 312,000 (+)37,000 126,080 127,000 청년 ( 소득 有 ) 94,320 4,716 89,604 330,000 (+)39,000';
const rows = extractRentRows(susu);
assert.strictEqual(rows.length, 3);
const ms = [{ houseType: 'A1BL · 26A(주거급여수급자)', exclusiveArea: 26.54 }, { houseType: 'A2BL · 26A(청년)', exclusiveArea: 26.54 }];
applyTypeRent(ms, rows);
assert.deepStrictEqual([ms[0].depositManwon, ms[0].monthlyManwon], [7860, 27.5]);
assert.deepStrictEqual([ms[1].depositManwon, ms[1].depositMaxManwon, ms[1].monthlyManwon, ms[1].monthlyMaxManwon], [8908, 9432, 31.2, 33]);
console.log('임대료 읽기 통과');
