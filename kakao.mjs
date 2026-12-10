// 카카오톡 알림 — 메일보다 짧게. 공고 이름 · 구 · 접수일만, 3건까지 보이고 나머지는 «더 보기».
// 카카오 '나에게 보내기'(나와의 채팅) 기본 템플릿을 쓴다: 1건이면 텍스트형, 2건 이상이면 리스트형.
// https://developers.kakao.com/docs/latest/ko/message/message-template
export const SITE = 'https://nadocheongyak.pages.dev/';

const md = (d) => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '');
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const place = (l) => (l.gus?.length > 1 ? `${l.gus[0]} 외 ${l.gus.length - 1}곳` : l.gu || l.region || '');
const when = (l) => (l.receiptStart ? `접수 ${md(l.receiptStart)}${l.receiptEnd && l.receiptEnd !== l.receiptStart ? `~${md(l.receiptEnd)}` : ''}${l.closeTime ? ` ${l.closeTime}` : ''}` : '일정은 공고문 확인');
const link = (url) => ({ web_url: url, mobile_web_url: url });
const detail = (l) => `${SITE}#n=${encodeURIComponent(l.id)}`;

/** 공고 목록 → template_object. test 면 제목에 (테스트) */
export function kakaoTemplate(hits, { test = false } = {}) {
  const head = `${test ? '(테스트) ' : ''}내 조건에 맞는 새 청약 공고 ${hits.length}건`;
  if (hits.length === 1) {
    const [l] = hits;
    return {
      object_type: 'text',
      // 텍스트형은 200자까지
      text: cut(`🏠 ${head}\n\n${l.name}\n${[place(l), l.kindLabel].filter(Boolean).join(' · ')}\n${when(l)}`, 200),
      link: link(detail(l)),
      button_title: '공고 보기',
    };
  }
  const more = hits.length - 3;
  return {
    object_type: 'list',
    header_title: cut(head, 40),
    header_link: link(SITE),
    contents: hits.slice(0, 3).map((l) => ({
      title: cut(l.name, 40),
      description: cut(`${place(l)} · ${when(l)}`, 40),
      link: link(detail(l)),
    })),
    buttons: [{ title: more > 0 ? `${more}건 더 보기` : '전체 보기', link: link(SITE) }],
  };
}
