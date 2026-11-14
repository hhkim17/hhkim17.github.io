// 청년안심주택 본문 [공급일정] 읽기 자가 점검: node test-schedule.mjs
import assert from 'node:assert/strict';
import { youthSafeSchedule } from './scrape.mjs';

// 송정역 케이제이타워 최초모집 (2026.11)
const kj = '[공급일정] ■모집공고 : ‘26. 11. 03. (화) ■청약신청 : ‘26. 11. 11. (수) 09:00 ~ 11. 15. (일) 23:00 ■서류심사 대상자 발표 : ‘26. 11. 17. (화) 17:00 ■당첨자 서류 제출(이메일) : ‘26. 11. 17. (화) ~ 11. 23. (월) ■세대 확인: ‘26. 11. 19. (목) ~ 11. 20. (금) ■계약체결: ‘26. 11. 26. (목) 10:00 ~ 11. 29. (일) ■입주지정기간(예정) : ‘26. 12. 01. (화) 10:00 ~ 27. 01. 15. (금) 17:00 [청약신청] ■ 청약신청 페이지 : https://kjtower.com';
assert.deepEqual(youthSafeSchedule(kj), {
  from: '2026-11-11', to: '2026-11-15', docsResultDate: '2026-11-17', resultDate: null,
  docStart: '2026-11-17', docEnd: '2026-11-23', contractStart: '2026-11-26', contractEnd: '2026-11-29',
});
// 날짜 대신 «추후 개별 연락»이면 비워 둔다 (공덕역 이서 추가모집)
const eseo = '[공급일정] ■모집공고 : ‘26. 11. 12. (목) ■청약신청 : ‘26. 11. 16. (월) 00:00 ~ 11. 18. (수) 23:00 ■서류심사 대상자 발표 : ‘26. 11. 19. (목) 17:00 ■ 서류사본제출(이메일) : 추후 개별 연락 ■계약체결 및 원본서류제출 : 추후 개별 연락';
const e = youthSafeSchedule(eseo);
assert.equal(e.docsResultDate, '2026-11-19');
assert.equal(e.docStart, null);
assert.equal(e.contractStart, null);
console.log('공급일정 읽기 통과');
