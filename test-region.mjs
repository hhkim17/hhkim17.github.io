// 지역 판정과 예치금 자가 점검: node test-region.mjs
import assert from 'node:assert/strict';
import { guFromAddress, regionOf, addressFrom, gusFrom } from './normalize.mjs';
import { depositFor, judgeRank } from './rank.mjs';

assert.equal(guFromAddress('경기도 수원시 장안구 정자동'), '수원시');
assert.equal(guFromAddress('경기 남양주시 다산동'), '남양주시');
assert.equal(guFromAddress('남양주왕숙 행복주택'), '남양주시');
assert.equal(guFromAddress('양주옥정 행복주택'), '양주시');
assert.equal(guFromAddress('서울특별시 강남구 역삼동'), '강남구');
assert.equal(guFromAddress('대흥역 리마크빌 마포'), '마포구');
assert.equal(guFromAddress('경기도 광명시 중앙로'), '광명시');
assert.equal(guFromAddress('[정정공고]화성동탄2 10년 분양전환공공임대주택'), '화성시');   // '성동'에 걸리면 안 된다
assert.equal(guFromAddress('[정정] 고덕강일지구 3단지 토지임대부 분양주택'), '강동구');
assert.equal(guFromAddress('고양지축 B-1블록 공공분양주택'), '고양시');
assert.equal(guFromAddress('[민간임대] 공덕역 e·seo(이서) 추가모집공고'), '마포구');
assert.equal(guFromAddress('[정정공고]평택시.안성시 지역 10년 공공임대'), null);   // 두 곳이면 단정하지 않는다
assert.equal(addressFrom('- 주택위치 : 서울특별시 용산구 효창원로 80 (6호선)'), '서울특별시 용산구');
assert.equal(addressFrom('BRICK위치서울특별시종로구창신동'), '서울특별시 종로구');
assert.equal(addressFrom('1순위 : 해당 공급 대상 주택 소재지(서울특별시 용산구)'), null);
assert.equal(regionOf({ areaName: '경기', address: '경기도 수원시' }), '경기');
assert.equal(regionOf({ areaName: '서울', address: '서울특별시 강남구' }), '서울');
assert.equal(regionOf({ areaName: '', address: '', gu: '하남시' }), '경기');
assert.equal(depositFor(84), 300);
assert.equal(depositFor(84, '경기'), 200);
assert.equal(depositFor(120, '경기'), 400);
assert.equal(depositFor(120, '서울'), 1000);
const apt = { kind: 'APT', kindLabel: '민영', flags: {} };
assert.equal(judgeRank(apt, { accountYears: 2, depositManwon: 200, residence: '경기' }, 84).rank, 1);
assert.equal(judgeRank(apt, { accountYears: 2, depositManwon: 200, residence: '서울' }, 84).rank, 2);
// 규제지역은 세대주가 아니거나 5년 안에 당첨된 세대면 1순위가 막힌다
const reg = { kind: 'APT', kindLabel: '민영', flags: { speculative: true } };
const full = { accountYears: 3, depositManwon: 300, residence: '서울' };
assert.equal(judgeRank(reg, full, 84).rank, 1);
assert.equal(judgeRank(reg, { ...full, householdHead: 'no' }, 84).rank, 2);
assert.equal(judgeRank(reg, { ...full, wonRecently: 'yes' }, 84).rank, 2);
assert.equal(judgeRank(apt, { ...full, householdHead: 'no' }, 84).rank, 1);   // 규제지역이 아니면 상관없다
const pubReg = { kind: 'APT', kindLabel: '국민', flags: { regulated: true } };
assert.equal(judgeRank(pubReg, { accountYears: 3, payments: 30, householdHead: 'no' }, 59).rank, 2);
// 여러 단지 공고: 단지 주소는 모두, 사옥·접수처 주소는 뺀다
assert.deepEqual(gusFrom('중랑구 양원S1 92 서울 중랑구 망우동 양원역로 92 동작구 대방 서울 동작구 여의대방로 44길 금천구 독산 서울 금천구 한내로 69-15'), ['중랑구', '동작구', '금천구']);
assert.deepEqual(gusFrom('주소 : 서울특별시 은평구 통일로 943 06336 서울특별시 강남구 개포로 621 우편접수처 : 서울시 영등포구 영등포로 143 주소 경기도 성남시 분당구 성남대로 LH 경기남부지역본부'), ['은평구']);
console.log('지역 판정 통과');
