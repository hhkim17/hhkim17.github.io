// 자가 점검: node test-calendar.mjs — 달력 구독 파일이 iCalendar 규칙을 지키는지
import assert from 'node:assert';
import { buildIcs, eventsOf } from './supabase/functions/calendar/index.ts';

const l = {
  id: 'APT:2026820014:2026820014', name: '남양주왕숙 A-2블록 신혼희망타운(공공분양), 잔여세대; 추가입주자모집공고 아주 긴 이름', gu: '남양주시', kindLabel: '아파트',
  kind: 'APT', specialStart: '2026-11-09', specialEnd: '2026-11-09', rank1Start: '2026-11-10', rank1End: '2026-11-11',
  docStart: '2026-11-20', docEnd: '2026-11-30', resultDate: '2026-11-19', contractStart: '2026-12-01', contractEnd: '2026-12-03',
};
assert.deepStrictEqual(eventsOf(l).map((e) => `${e.date} ${e.text}`), [
  '2026-11-09 특별공급 접수', '2026-11-10 1순위 (해당지역) 시작', '2026-11-11 1순위 (해당지역) 마감',
  '2026-11-20 서류 제출 시작', '2026-11-30 서류 제출 마감', '2026-11-19 당첨자 발표', '2026-12-01 계약 시작', '2026-12-03 계약 끝',
]);

const ics = buildIcs([l], [l.id, 'gone'], new Date('2026-11-12T00:00:00Z'));
const lines = ics.split('\r\n');
assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
assert.strictEqual(lines.filter((x) => x === 'BEGIN:VEVENT').length, 8);
for (const x of lines) assert.ok(new TextEncoder().encode(x).length <= 75, `75바이트 초과: ${x}`);
assert.ok(ics.includes('DTSTART;VALUE=DATE:20261130\r\nDTEND;VALUE=DATE:20261201'));   // 달 넘어가는 다음 날
const summary = ics.replace(/\r\n /g, '').split('\r\n').find((x) => x.startsWith('SUMMARY:특별공급'));
assert.ok(summary.includes('\\,') && summary.includes('\;'));   // 쉼표·쌍반점 이스케이프
assert.ok(!ics.includes('gone'));
const uids = lines.filter((x) => x.startsWith('UID:'));
assert.strictEqual(new Set(uids).size, uids.length);
console.log('달력 구독 파일 통과');
