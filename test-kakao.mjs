// 카카오톡 알림 문구 — node test-kakao.mjs
import { kakaoTemplate } from './kakao.mjs';
const L = (i, o = {}) => ({ id: `SH:${i}`, name: `2026년 테스트 행복주택 입주자 모집공고 ${i}번 단지 아주 긴 이름입니다`, gu: '마포구', kindLabel: '행복주택', receiptStart: '2026-12-03', receiptEnd: '2026-12-05', ...o });
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const one = kakaoTemplate([L(1)]);
ok(one.object_type === 'text' && one.text.length <= 200, '1건은 텍스트형, 200자 이내');
ok(one.text.includes('접수 12/3~12/5') && one.text.includes('마포구'), '1건: 구와 접수일');
ok(one.link.web_url.includes('#n=SH%3A1'), '1건: 공고로 바로 가는 링크');
const five = kakaoTemplate([1, 2, 3, 4, 5].map((i) => L(i, i === 2 ? { gus: ['송파구', '강동구', '강남구'] } : {})));
ok(five.object_type === 'list' && five.contents.length === 3, '여러 건은 리스트형 3건');
ok(five.buttons[0].title === '2건 더 보기', '나머지는 더 보기 버튼');
ok(five.contents.every((c) => c.title.length <= 40 && c.description.length <= 40), '항목 제목·설명 40자 이내');
ok(five.contents[1].description.startsWith('송파구 외 2곳'), '여러 곳 공고는 «외 N곳»');
ok(kakaoTemplate([L(1), L(2)]).buttons[0].title === '전체 보기', '3건 이하면 전체 보기');
ok(kakaoTemplate([L(1, { receiptStart: null })]).text.includes('일정은 공고문 확인'), '일정 없음');
if (bad) process.exit(1);
console.log('카카오톡 알림 문구 통과');
