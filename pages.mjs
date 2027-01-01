// 검색엔진·애드센스용 정적 페이지
//
// 대시보드(index.html)는 공고를 JS로 그려서, 구글 봇이 보면 「공고 0건」인 빈 페이지다.
// 그래서 빌드할 때 공고마다 HTML을 한 장씩 따로 만든다. 사람이 읽어도 쓸모 있게
// 일정·공급 내역·소득 기준·경쟁률을 표로 풀고, 유형 설명과 확인할 점을 붙인다.
//
//   docs/notice/index.html          지금 볼 만한 공고 모음
//   docs/notice/<slug>.html         공고 한 건
//   docs/notice/type/<corner>.html  유형별 모음 + 유형 설명
//   docs/articles/*.html            청약 가이드 글 (articles/*.html 원고로 만든다)
//   docs/sitemap.xml, robots.txt
//
// 마감된 공고는 docs/data/archive.json 에 1년 동안 남겨 페이지를 유지한다.
// 경쟁률이 붙는 건 마감 뒤라, 지난 공고 페이지가 오히려 더 쓸모 있다.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CORNERS } from './normalize.mjs';
import { RULES, ruleKeyOf } from './standards.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

// 도메인을 연결하면 여기(또는 저장소 변수 SITE_URL)만 바꾸면 된다. 끝에 / 없이.
export const SITE = (process.env.SITE_URL || 'https://nadocheongyak.pages.dev').replace(/\/$/, '');
const ADSENSE = 'ca-pub-3460630643289134';
const ARCHIVE_DAYS = 365;

// ── 작은 도우미 ──────────────────────────────────────────────────────
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const todayKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '');
const fmtDate = (d, withYear = true) => {
  if (!isDate(d)) return '';
  const [y, m, day] = d.split('-').map(Number);
  const w = DOW[new Date(Date.UTC(y, m - 1, day)).getUTCDay()];
  return `${withYear ? `${y}.` : ''}${m}.${day}(${w})`;
};
const fmtRange = (a, b, withYear = true) => {
  if (!isDate(a) && !isDate(b)) return '';
  if (!isDate(b) || a === b) return fmtDate(a || b, withYear);
  if (!isDate(a)) return `~ ${fmtDate(b, withYear)}`;
  return `${fmtDate(a, withYear)} ~ ${fmtDate(b, withYear && a.slice(0, 4) !== b.slice(0, 4))}`;
};
const won = (manwon) => {
  if (manwon == null || !Number.isFinite(+manwon)) return '';
  const v = Math.round(+manwon);
  const eok = Math.floor(v / 10000), rest = v % 10000;
  if (!eok) return `${rest.toLocaleString('ko-KR')}만원`;
  return rest ? `${eok}억 ${rest.toLocaleString('ko-KR')}만원` : `${eok}억원`;
};
const wonRange = (a, b) => (a == null ? won(b) : b == null || a === b ? won(a) : `${won(a)} ~ ${won(b)}`);
const pyeong = (m2) => (m2 ? Math.round(m2 / 3.3058) : null);
const moveInText = (s) => {
  const m = /^(\d{4})[.\-]?(\d{2})/.exec(String(s ?? '').trim());
  return m ? `${m[1]}년 ${+m[2]}월` : '';
};
const pastMoveIn = (l) => {
  const m = /^(\d{4})[.\-]?(\d{2})/.exec(String(l.moveIn ?? '').trim());
  return !!m && `${m[1]}-${m[2]}` < String(l.noticeDate || '').slice(0, 7);
};
const cleanName = (n) => String(n ?? '').replace(/\s+/g, ' ').trim();

export const slugOf = (l) => String(l.id).toLowerCase().replace(/[^a-z0-9_]+/g, '-').replace(/^-|-$/g, '');
const noticeHref = (l) => `/notice/${slugOf(l)}`;
const cornerOf = (key) => CORNERS.find((c) => c.key === key) ?? CORNERS.at(-1);
const regionOf = (l) => (l.region || (/경기/.test(l.areaName ?? '') ? '경기' : /서울/.test(l.areaName ?? '') ? '서울' : l.areaName || ''));
const placeOf = (l) => [regionOf(l), l.gu].filter(Boolean).join(' ');

/** open: 접수 중 · upcoming: 접수 예정 · closed: 마감 · always: 상시 · unknown: 일정 공고문 확인 */
export function statusOf(l, today = todayKST()) {
  if (l.alwaysOpen) return isDate(l.receiptEnd) && l.receiptEnd < today ? 'closed' : 'always';
  const s = l.receiptStart || l.specialStart || l.rank1Start, e = l.receiptEnd || l.rank2End || l.rank1End || s;
  if (!isDate(s) && !isDate(e)) return 'unknown';
  if (isDate(e) && e < today) return 'closed';
  if (isDate(s) && s > today) return 'upcoming';
  return 'open';
}
const STATUS_LABEL = { open: '접수 중', upcoming: '접수 예정', closed: '접수 마감', always: '상시 모집', unknown: '일정 확인 필요' };

// ── 유형 설명 (공고 페이지와 유형 페이지에 붙는다) ─────────────────────────
// CORNERS.desc 는 목록 한 줄용이라 짧다. 처음 보는 사람이 「이게 나한테 해당하나」를
// 가늠할 수 있게 조금 더 풀어 쓴다. 숫자는 standards.mjs 에서 확인한 것만 쓴다.
const CORNER_GUIDE = {
  apt: {
    who: '청약통장이 있는 만 19세 이상이면 신청할 수 있어요. 민영주택은 지역·면적별 예치금, 국민주택은 납입 횟수로 1순위를 가리고, 일반공급은 가점제와 추첨제를 섞어 당첨자를 뽑아요.',
    tips: ['특별공급(신혼부부·생애최초·다자녀 등)은 일반공급보다 하루 이틀 먼저 접수해요.', '같은 날 발표하는 공고는 하나만 당첨이 인정되니, 발표일이 겹치는지 확인하세요.', '투기과열지구·조정대상지역이면 세대주 요건과 재당첨 제한이 붙어요.'],
    article: 'cheongyak-score',
  },
  remnant: {
    who: '본청약에서 계약되지 않았거나 부적격으로 취소된 세대를 다시 뽑는 공고예요. 2025년 6월부터 무주택세대구성원만 신청할 수 있고, 거주지역 요건은 시장·군수·구청장이 단지마다 정해요.',
    tips: ['청약통장이 없어도 되고, 대부분 추첨이라 가점이 낮아도 기회가 있어요.', '접수가 하루뿐인 경우가 많아요. 날짜를 꼭 메모하세요.', '당첨되면 일반 청약 당첨과 똑같이 재당첨 제한 등이 적용될 수 있어요.'],
    article: 'remnant-guide',
  },
  officetel: {
    who: '오피스텔·도시형생활주택·생활형숙박시설은 주택 청약 규칙을 따르지 않아요. 청약통장 없이 신청하고, 보통 추첨으로 뽑아요.',
    tips: ['주택 수 산정, 대출, 전매 규정이 아파트와 달라요. 계약 전에 따로 확인하세요.', '청약금(신청금)을 미리 내는 공고도 있어요. 낙첨되면 돌려받는 일정을 확인하세요.'],
    article: 'notice-reading',
  },
  lhsale: {
    who: 'LH·SH 같은 공공기관이 짓는 분양주택이에요. 무주택세대구성원이어야 하고, 공급 유형마다 소득·자산 기준이 붙어요.',
    tips: ['신혼희망타운은 혼인 7년 이내 신혼부부, 예비신혼부부, 6세 이하 자녀를 둔 한부모가족이 대상이에요.', '공공분양은 국민주택이라 1순위를 납입 횟수로 가려요.'],
    article: 'income-standards',
  },
  happy: {
    who: '대학생·청년·신혼부부·고령자 등에게 시세보다 낮게 빌려주는 공공임대예요. 계층마다 소득·자산 기준과 거주 기간이 달라요.',
    tips: ['청년 계층은 신청자가 세대원이면 본인 소득·자산만 봐요.', '맞벌이 신혼부부는 소득 기준이 120%까지 완화돼요.', '예비입주자 모집이면 바로 입주하는 게 아니라 순번을 받아 빈집이 날 때 들어가요.'],
    article: 'happy-housing',
  },
  longterm: {
    who: '월세 없이 보증금만 내고 오래 사는 전세형 임대예요. 면적과 유형에 따라 소득 기준이 달라요.',
    tips: ['보증금이 시세 기준으로 정해져 목돈이 필요해요.', '면적별 소득 기준은 공고문 표에서 확인하세요.'],
    article: 'income-standards',
  },
  youth: {
    who: '서울시 청년안심주택(옛 역세권 청년주택)이에요. 만 19~39세 무주택 청년과 신혼부부가 대상이에요. 공공임대분과 민간임대분으로 나뉘고, 소득 기준을 넘으면 민간임대 일반공급으로만 넣을 수 있어요.',
    tips: ['역세권이라 교통이 좋지만 같은 단지라도 타입별 보증금·월세 차이가 커요.', '보증금 비율을 높여 월세를 낮추는 전환이 가능한 단지가 많아요.'],
    article: 'rental-types',
  },
  purchase: {
    who: '공사가 기존 주택(다가구·오피스텔 등)을 사들여 다시 빌려주는 임대예요. 청년·신혼부부·고령자 등 계층별로 따로 모집해요.',
    tips: ['집마다 위치와 상태가 제각각이라 공고에 붙은 주택 목록을 꼭 보세요.', '소득·자산 기준이 계층마다 크게 달라요.'],
    article: 'rental-types',
  },
  jeonsae: {
    who: '내가 살 집을 직접 구해 오면 공사가 집주인과 전세계약을 맺고 다시 빌려주는 방식이에요.',
    tips: ['당첨 뒤 정해진 기간 안에 집을 찾아야 해요. 지원 한도 안의 전셋집인지 미리 알아보세요.', '집주인이 공사와 계약하는 데 동의해야 해요.'],
    article: 'rental-types',
  },
  social: {
    who: '사회적기업·협동조합 같은 사회적경제 주체가 운영하는 임대주택이에요. 시세보다 낮은 임대료로 길게 살 수 있어요.',
    tips: ['운영 기관마다 입주 조건과 공동체 규칙이 달라요.', '상시 모집이 많아 빈방이 나는 대로 접수해요.'],
    article: 'rental-types',
  },
  publichome: {
    who: '국민임대·영구임대·통합공공임대처럼 소득·자산 기준으로 입주자를 뽑는 공공임대예요.',
    tips: ['통합공공임대는 기준 중위소득, 국민임대는 도시근로자 월평균소득을 기준으로 봐요.', '순위와 배점(거주 기간, 부양가족, 납입 횟수 등)으로 뽑는 경우가 많아요.'],
    article: 'income-standards',
  },
  publicrent: {
    who: '민간이 짓고 공공이 지원하는 임대주택이에요. 시세보다 낮은 임대료로 8~10년 살 수 있어요.',
    tips: ['특별공급(청년·신혼부부)과 일반공급의 자격이 달라요.', '임대료 인상률에 상한이 있어요.'],
    article: 'rental-types',
  },
  hug: {
    who: 'HUG가 전세사기 피해 주택 등을 사들여 다시 빌려주는 든든전세예요. 무주택세대구성원이면 소득·자산과 관계없이 신청할 수 있어요.',
    tips: ['주변 시세의 90% 수준 전세보증금으로, 2년 계약을 갱신해 최장 8년 살 수 있어요.', '집마다 상태가 달라 현장 확인이 중요해요.'],
    article: 'rental-types',
  },
  welfare: {
    who: '주거 취약계층, 고령자, 장애인 등을 위한 주거복지 공고예요.',
    tips: ['대상과 서류가 공고마다 크게 달라요. 공고문을 처음부터 끝까지 읽어 보세요.'],
    article: 'notice-reading',
  },
  etc: {
    who: '한 유형으로 나누기 어려운 공고예요.',
    tips: ['공고문에서 신청 자격과 일정을 꼭 확인하세요.'],
    article: 'notice-reading',
  },
};

const SPECIAL_LABEL = { multichild: '다자녀', newlywed: '신혼부부', firstLife: '생애최초', oldParents: '노부모부양', institution: '기관추천', transfer: '이전기관', youth: '청년', newborn: '신생아', etc: '기타' };

// ── 공통 틀 ─────────────────────────────────────────────────────────
const HEAD_COMMON = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<script>try{var t=localStorage.getItem("theme");if(t)document.documentElement.dataset.theme=t}catch(e){}function nadoTheme(){var d=document.documentElement,dark=d.dataset.theme?d.dataset.theme==="dark":matchMedia("(prefers-color-scheme: dark)").matches;d.dataset.theme=dark?"light":"dark";try{localStorage.setItem("theme",d.dataset.theme)}catch(e){}}</script>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE}" crossorigin="anonymous"></script>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@600;700&family=Gaegu:wght@700&display=swap">
<link rel="stylesheet" href="/styles.css">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='5' fill='%23163a20'/><path d='M9 26V9h14v17M13 13h2M17 13h2M13 17h2M17 17h2M14 26v-4h4v4' fill='none' stroke='white' stroke-width='2'/></svg>">`;

const NAV = `<header class="pg-top"><div class="pg-top-in">
<a class="pg-logo" href="/"><span class="nado">nado</span><span class="cy">청약</span></a>
<nav aria-label="사이트"><a href="/notice/">공고 모음</a><a href="/articles/">청약 가이드</a><a href="/" class="pg-app">대시보드 열기</a></nav>
</div></header>`;

const FOOT = `<footer class="pg-foot">
<p><a href="/">대시보드</a> · <a href="/notice/">공고 모음</a> · <a href="/articles/">청약 가이드</a> · <a href="/calc.html">취득세·대출 계산기</a> · <a href="/guide.html">이용 방법</a> · <a href="/about.html">소개</a> · <a href="/privacy.html">개인정보처리방침</a> · <a href="mailto:seoul.cheongyak.noreply@gmail.com">문의</a></p>
<p>나도청약은 공공기관이 공개한 공고를 모아 정리하는 개인 운영 사이트예요. 정부·공급기관과 관계가 없고, 자동으로 읽은 정보라 틀릴 수 있어요. 신청 전에 반드시 공고문 원본을 확인하세요.</p>
</footer>`;

const STATUS_SCRIPT = `<script>
// 페이지는 빌드할 때 만들어지므로, 접수 상태는 여는 날짜로 다시 계산한다
(()=>{const t=new Date(Date.now()+9*36e5).toISOString().slice(0,10);
const L={open:'접수 중',upcoming:'접수 예정',closed:'접수 마감',always:'상시 모집'};
for(const el of document.querySelectorAll('[data-s]')){const s=el.dataset.s,e=el.dataset.e||s,a=el.dataset.a==='1';
let k=a?(e&&e<t?'closed':'always'):(!s&&!e)?null:(e&&e<t)?'closed':(s&&s>t)?'upcoming':'open';
if(!k)continue;el.textContent=L[k];el.className=el.className.replace(/\\bst-\\w+/g,'')+' st-'+k;}})();
</script>`;

function layout({ title, description, pathname, body, jsonLd, noindex = false }) {
  const canonical = SITE + pathname;
  return `<!doctype html>
<html lang="ko">
<head>
${HEAD_COMMON}
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
${noindex ? '<meta name="robots" content="noindex,follow">\n' : ''}<meta property="og:type" content="website">
<meta property="og:site_name" content="나도청약">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>\n` : ''}</head>
<body class="pg">
${NAV}
<main class="doc pg-main">
${body}
</main>
${FOOT}
${STATUS_SCRIPT}
</body>
</html>
`;
}

const statusBadge = (l) => {
  const st = statusOf(l);
  const s = l.receiptStart || l.specialStart || l.rank1Start || '';
  const e = l.receiptEnd || l.rank2End || l.rank1End || '';
  return `<span class="st st-${st}" data-s="${esc(s)}" data-e="${esc(e)}" data-a="${l.alwaysOpen ? 1 : 0}">${STATUS_LABEL[st]}</span>`;
};

const breadcrumbLd = (items) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + p })),
});

// ── 공고 한 건 ───────────────────────────────────────────────────────
function scheduleRows(l) {
  const rows = [
    ['모집공고일', fmtDate(l.noticeDate)],
    ['특별공급 접수', fmtRange(l.specialStart, l.specialEnd)],
  ];
  if (l.rank1EtcStart || l.rank2Start) {
    rows.push(['1순위 해당지역', fmtRange(l.rank1Start, l.rank1End)]);
    rows.push(['1순위 기타지역', fmtRange(l.rank1EtcStart, l.rank1EtcEnd)]);
    rows.push(['2순위', fmtRange(l.rank2Start, l.rank2End)]);
  } else {
    rows.push([l.alwaysOpen ? '접수 기간(상시)' : '청약 접수', `${fmtRange(l.receiptStart, l.receiptEnd)}${l.closeTime && fmtRange(l.receiptStart, l.receiptEnd) ? ` (${l.closeTime}까지${l.closeTimeNote ? `, ${l.closeTimeNote}` : ''})` : ''}`]);
  }
  rows.push(
    ['서류심사 대상자 발표', fmtDate(l.docsResultDate)],
    ['서류 제출', fmtRange(l.docStart, l.docEnd)],
    ['당첨자 발표', fmtDate(l.resultDate)],
    ['계약', fmtRange(l.contractStart, l.contractEnd)],
    // LH 단지 정보의 «입주예정월»은 단지가 처음 입주한 달이다. 이미 지어진 단지의 예비입주자 공고에선 몇 년 전 날짜가 나온다
    ...(pastMoveIn(l) ? [['첫 입주', `${moveInText(l.moveIn)} (이미 지어진 단지 · 빈 집이 생기면 순번대로 입주)`]] : [['입주 예정', moveInText(l.moveIn)]]),
  );
  return rows.filter(([, v]) => v);
}

function modelTable(l) {
  const ms = (l.models ?? []).filter((m) => m.exclusiveArea || m.generalUnits || m.priceManwon || m.depositManwon);
  if (!ms.length) return '';
  const hasPrice = ms.some((m) => m.priceManwon);
  const hasRent = ms.some((m) => m.monthlyManwon != null || (m.depositManwon && !m.priceManwon));
  const hasSpecial = ms.some((m) => m.specialUnits);
  const typeName = (m) => {
    const t = String(m.houseType ?? m.modelNo ?? '').replace(/^.*·\s*/, '').replace(/^-\s*/, '').trim();
    return /^\d{3}\.\d+/.test(t) ? `${parseFloat(t)}${t.replace(/^[\d.]+/, '')}` : t;
  };
  const rows = ms.slice(0, 40).map((m) => `<tr><td>${esc(typeName(m))}</td>`
    + `<td>${m.exclusiveArea ? `${(+m.exclusiveArea).toFixed(2)}㎡ <small>(약 ${pyeong(m.exclusiveArea)}평)</small>` : '–'}</td>`
    + `<td>${(m.generalUnits ?? 0) + (m.specialUnits ?? 0) || '–'}${hasSpecial ? ` <small>(특공 ${m.specialUnits ?? 0})</small>` : ''}</td>`
    + (hasPrice ? `<td>${m.priceManwon ? won(m.priceManwon) : '–'}</td>` : '')
    + (hasRent && !hasPrice ? `<td>${m.depositManwon != null ? won(m.depositManwon) : '–'}</td><td>${m.monthlyManwon != null ? `${m.monthlyManwon}만원` : '–'}</td>` : '')
    + '</tr>').join('');
  const more = ms.length > 40 ? `<p class="fineprint">타입이 많아 40개까지만 보여요. 나머지는 공고문을 확인하세요.</p>` : '';
  return `<h2>공급 내역</h2>
<div class="tbl"><table class="doc-table"><thead><tr><th>타입</th><th>전용면적</th><th>세대 수</th>${hasPrice ? '<th>분양가(최고가 기준)</th>' : ''}${hasRent && !hasPrice ? '<th>보증금</th><th>월 임대료</th>' : ''}</tr></thead>
<tbody>${rows}</tbody></table></div>${more}`;
}

function specialSummary(l) {
  const sum = {};
  for (const m of l.models ?? []) for (const [k, v] of Object.entries(m.special ?? {})) if (v) sum[k] = (sum[k] ?? 0) + v;
  const parts = Object.entries(sum).filter(([, v]) => v > 0).map(([k, v]) => `${SPECIAL_LABEL[k] ?? k} ${v}세대`);
  if (!parts.length) return '';
  return `<p><b>특별공급 배정</b>: ${parts.join(' · ')}</p>`;
}

function incomeTable(basis, pctList, std, sizes = [1, 2, 3, 4]) {
  const table = basis === 'median' ? std?.median?.base : std?.urban?.base;
  if (!table) return '';
  const year = (basis === 'median' ? std?.median?.year : std?.urban?.year) ?? '';
  const pcts = [...new Set(pctList)].filter(Boolean).sort((a, b) => a - b).slice(0, 3);
  if (!pcts.length) return '';
  const head = pcts.map((p) => `<th>${p}%</th>`).join('');
  const rows = sizes.filter((n) => table[n]).map((n) => `<tr><td>${n}인 가구</td>${pcts.map((p) => `<td>${Math.round(table[n] * p / 100 / 10000).toLocaleString('ko-KR')}만원</td>`).join('')}</tr>`).join('');
  return `<div class="tbl"><table class="doc-table"><thead><tr><th>${year}년 ${basis === 'median' ? '기준 중위소득' : '도시근로자 월평균소득'}</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function criteriaBlock(l, std) {
  const c = l.criteria;
  const key = ruleKeyOf(l);
  const rule = key && RULES[key];
  if (c?.incomePctMax != null) {
    const basis = c.incomeBasis === 'median' ? 'median' : 'urban';
    const pcts = c.incomePcts?.length ? c.incomePcts : [c.incomePctMin, c.incomePctMax];
    return `<h2>소득·자산 기준</h2>
<p>공고문에서 읽은 기준은 <b>${basis === 'median' ? '기준 중위소득' : '도시근로자 가구원수별 월평균소득'}의 ${c.incomePctMin === c.incomePctMax ? `${c.incomePctMax}%` : `${c.incomePctMin}~${c.incomePctMax}%`} 이하</b>예요. 계층과 가구원 수에 따라 다른 비율이 적용될 수 있어요.</p>
${incomeTable(basis, pcts, std)}
<ul>${c.totalAssetManwon ? `<li>총자산 ${won(c.totalAssetManwon)} 이하</li>` : ''}${c.carManwon ? `<li>자동차 ${won(c.carManwon)} 이하</li>` : ''}${c.newbornBonusPct ? `<li>출산 자녀가 있으면 소득 기준이 완화돼요 (1명 +${c.newbornBonusPct['1'] ?? 10}%p, 2명 이상 +${c.newbornBonusPct['2+'] ?? 20}%p).</li>` : ''}</ul>
<p class="fineprint">공고문 PDF에서 자동으로 읽은 값이에요. 계층(청년·신혼부부·고령자 등)마다 소득·자산 한도가 따로 있는 경우가 많으니, 내 계층의 기준은 공고문 표에서 확인하세요.</p>`;
  }
  if (rule && rule.basis !== 'none' && rule.income) {
    const basis = rule.basis;
    const base = rule.income.pct ?? rule.income.ceiling;
    const pcts = [base, ...Object.values(rule.income.bySize ?? {}), rule.income.dual].filter(Boolean);
    return `<h2>소득·자산 기준 (${esc(rule.label)} 일반 기준)</h2>
<p>이 공고문에서 기준표를 따로 읽지 못해, ${esc(rule.label)} 유형의 일반 기준을 보여 드려요. ${rule.verified ? '' : '유형 안에서도 공고마다 달라 참고만 하세요. '}실제 기준은 공고문이 우선이에요.</p>
${incomeTable(basis, pcts, std)}
${rule.assets ? `<ul>${Object.entries(rule.assets).map(([k, v]) => `<li>${esc(k)} 계층 총자산 ${won(v)} 이하</li>`).join('')}${rule.car ? `<li>자동차 ${won(rule.car)} 이하</li>` : ''}</ul>` : ''}
${rule.note ? `<p class="fineprint">${esc(rule.note)}</p>` : ''}`;
  }
  if (rule?.basis === 'none' && rule.note) return `<h2>소득·자산 기준</h2><p>${esc(rule.note)}</p>`;
  return '';
}

function cmpetBlock(l) {
  const rows = (l.cmpet ?? []).filter((r) => r && (r.CMPET_RATE != null || r.REQ_CNT != null));
  if (!rows.length) return '';
  const body = rows.slice(0, 30).map((r) => `<tr><td>${esc(String(r.HOUSE_TY ?? r.MODEL_NO ?? '').replace(/^0+(?=\d)/, ''))}</td><td>${esc(r.RESIDE_SENM ?? r.RESIDNT_PRIOR_SENM ?? '')}${r.SUBSCRPT_RANK_CODE ? ` ${r.SUBSCRPT_RANK_CODE}순위` : ''}</td><td>${r.SUPLY_HSHLDCO ?? '–'}</td><td>${r.REQ_CNT != null ? Number(r.REQ_CNT).toLocaleString('ko-KR') : '–'}</td><td>${esc(r.CMPET_RATE ?? '–')}</td></tr>`).join('');
  return `<h2>청약 경쟁률</h2>
<p>청약홈이 공개한 접수 결과예요. 경쟁률 앞의 <b>△</b>는 신청자가 공급 세대보다 그만큼 모자랐다(미달)는 뜻이에요.</p>
<div class="tbl"><table class="doc-table"><thead><tr><th>타입</th><th>구분</th><th>공급</th><th>접수</th><th>경쟁률</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

function checkpoints(l) {
  const out = [];
  const s = l.receiptStart || l.rank1Start, e = l.receiptEnd || l.rank1End;
  if (isDate(s) && s === e && !l.alwaysOpen) out.push(`접수가 <b>${fmtDate(s, false)} 하루</b>뿐이에요.`);
  if (l.flags?.speculative) out.push('투기과열지구 공고예요. 1순위는 세대주만 될 수 있고, 5년 안에 당첨된 세대는 1순위가 될 수 없어요.');
  else if (l.flags?.regulated) out.push('조정대상지역 공고예요. 1순위에 세대주 요건과 재당첨 제한이 붙어요.');
  if (l.flags?.priceCap) out.push('분양가상한제 적용 단지예요. 전매 제한과 실거주 의무가 붙을 수 있어요.');
  if (l.corner === 'remnant') out.push('무순위 공고는 무주택세대구성원만 신청할 수 있어요. 거주지역 요건은 공고문에서 확인하세요.');
  if ((l.models ?? []).some((m) => /주거약자/.test(m.houseType ?? m.modelNo ?? ''))) out.push('주거약자용 세대가 함께 있어요. 고령자·장애인 등 대상이 따로 정해져 있어요.');
  if (/예비입주자|예비자/.test(l.name)) out.push('예비입주자 모집이라 당첨되면 순번을 받고, 빈집이 생길 때 차례로 입주해요.');
  if (/입주자격\s*완화/.test(l.name)) out.push('입주자격을 평소보다 완화한 모집이에요. 기존 기준에 안 맞았던 분도 다시 확인해 보세요.');
  if (l.staleFrom) out.push('기관 서버 문제로 최근 정보를 다시 받지 못했어요. 일정이 바뀌었을 수 있으니 원문을 확인하세요.');
  return out;
}

function summarySentence(l) {
  const corner = cornerOf(l.corner);
  const units = l.totalUnits || (l.models ?? []).reduce((a, m) => a + (m.generalUnits ?? 0) + (m.specialUnits ?? 0), 0) || null;
  const prices = (l.models ?? []).map((m) => m.priceManwon).filter(Boolean);
  const deps = (l.models ?? []).map((m) => m.depositManwon).filter((v) => v != null);
  const mons = (l.models ?? []).map((m) => m.monthlyManwon).filter((v) => v != null);
  let money = '';
  if (prices.length) money = `분양가는 ${wonRange(Math.min(...prices), Math.max(...prices))}`;
  else if (l.rent?.depositMin != null) money = `보증금 ${wonRange(l.rent.depositMin, l.rent.depositMax)}${l.rent.monthlyMin != null ? `, 월 ${l.rent.monthlyMin === l.rent.monthlyMax ? l.rent.monthlyMin : `${l.rent.monthlyMin}~${l.rent.monthlyMax}`}만원` : ''}`;
  else if (deps.length) money = `보증금 ${wonRange(Math.min(...deps), Math.max(...deps))}${mons.length ? `, 월 ${Math.min(...mons)}~${Math.max(...mons)}만원` : ''}`;
  else if (l.price?.min) money = `가격은 ${wonRange(l.price.min, l.price.max)}`;
  const where = placeOf(l) || '서울·경기';
  const st = statusOf(l);
  const when = st === 'always' ? '상시로 접수해요'
    : isDate(l.receiptStart || l.rank1Start) ? `접수는 ${fmtRange(l.receiptStart || l.specialStart || l.rank1Start, l.receiptEnd || l.rank2End || l.rank1End)}이에요`
    : '접수 일정은 공고문에서 확인해야 해요';
  return `${where}에서 나온 <b>${esc(corner.label)}</b> 공고예요${units ? `. 모두 ${units.toLocaleString('ko-KR')}세대를 공급하고` : ''}${money ? `${units ? ', ' : '. '}${money}예요` : ''}. ${when}.`;
}

function noticePage(l, { std, sameCorner, sameGu, articles }) {
  const corner = cornerOf(l.corner);
  const guide = CORNER_GUIDE[corner.key] ?? CORNER_GUIDE.etc;
  const art = articles.find((a) => a.slug === guide.article);
  const sched = scheduleRows(l);
  const cps = checkpoints(l);
  const pdfs = (l.attachments ?? []).filter((a) => /공고/.test(a.name ?? '') || /\.pdf$/i.test(a.name ?? '')).slice(0, 6);
  const name = cleanName(l.name);
  const listLi = (x) => `<li><a href="${noticeHref(x)}">${esc(cleanName(x.name))}</a> <small>${esc(placeOf(x))} · ${statusBadge(x)}</small></li>`;

  const body = `<nav class="crumb"><a href="/notice/">공고 모음</a> › <a href="/notice/type/${corner.key}">${esc(corner.label)}</a></nav>
<p class="pg-tags">${statusBadge(l)} <span>${esc(placeOf(l))}</span> <span>${esc(l.kindLabel ?? corner.label)}${l.subType && l.subType !== l.kindLabel ? ` · ${esc(l.subType)}` : ''}</span> <span>${esc(l.agency ?? '')}</span></p>
<h1>${esc(name)}</h1>
<p class="lead">${summarySentence(l)}</p>
<p><a class="pg-cta" href="/#n=${encodeURIComponent(l.id)}">내 조건으로 자격·가점 확인하기 →</a></p>

${sched.length ? `<h2>청약 일정</h2>
<div class="tbl"><table class="doc-table pg-kv"><tbody>${sched.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</tbody></table></div>` : `<h2>청약 일정</h2><p>이 공고는 일정을 자동으로 읽지 못했어요. 아래 공고문 원문에서 확인하세요.</p>`}

${modelTable(l)}
${l.rent && !(l.models ?? []).some((m) => m.depositManwon != null) ? `<p><b>임대 조건</b>: 보증금 ${wonRange(l.rent.depositMin, l.rent.depositMax)}${l.rent.monthlyMin != null ? ` · 월 임대료 ${l.rent.monthlyMin}~${l.rent.monthlyMax}만원` : ''}</p>` : ''}
${specialSummary(l)}
${criteriaBlock(l, std)}
${cmpetBlock(l)}

${cps.length ? `<h2>신청 전에 확인할 점</h2><ul>${cps.map((c) => `<li>${c}</li>`).join('')}</ul>` : ''}

<h2>${esc(corner.label)}, 어떤 공고인가요?</h2>
<p>${esc(guide.who)}</p>
<ul>${guide.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
${art ? `<p>더 알아보기: <a href="/articles/${art.slug}">${esc(art.title)}</a></p>` : ''}

<h2>공고 정보</h2>
<div class="tbl"><table class="doc-table pg-kv"><tbody>
${l.address ? `<tr><th>위치</th><td>${esc(l.address)}</td></tr>` : ''}
${l.developer ? `<tr><th>시행·공급</th><td>${esc(l.developer)}</td></tr>` : ''}
${l.builder ? `<tr><th>시공</th><td>${esc(l.builder)}</td></tr>` : ''}
${l.tel ? `<tr><th>문의 전화</th><td>${esc(l.tel)}</td></tr>` : ''}
<tr><th>공고 원문</th><td><a href="${esc(l.noticeUrl)}" target="_blank" rel="noopener nofollow">기관 사이트에서 보기</a>${l.homepage ? ` · <a href="${esc(l.homepage)}" target="_blank" rel="noopener nofollow">분양·단지 홈페이지</a>` : ''}</td></tr>
${pdfs.length ? `<tr><th>첨부 문서</th><td>${pdfs.map((a) => `<a href="${esc(a.url)}" target="_blank" rel="noopener nofollow">${esc(a.name)}</a>`).join('<br>')}</td></tr>` : ''}
</tbody></table></div>

${sameGu.length ? `<h2>${esc(placeOf(l))}의 다른 공고</h2><ul class="pg-list">${sameGu.map(listLi).join('')}</ul>` : ''}
${sameCorner.length ? `<h2>다른 ${esc(corner.label)} 공고</h2><ul class="pg-list">${sameCorner.map(listLi).join('')}</ul>` : ''}

<p class="fineprint">이 페이지는 공공기관이 공개한 공고를 나도청약이 자동으로 읽어 정리한 것이에요. 금액·일정·자격은 틀리거나 바뀔 수 있으니 신청 전에 반드시 공고문 원본을 확인하세요.</p>`;

  const desc = `${placeOf(l)} ${corner.label} · ${name}. ${l.receiptStart ? `접수 ${fmtRange(l.receiptStart, l.receiptEnd)}. ` : ''}일정, 공급 세대, ${(l.models ?? []).some((m) => m.priceManwon) ? '분양가' : '보증금·임대료'}, 소득 기준을 한눈에 정리했어요.`;
  return layout({
    title: `${name} · ${corner.label} 청약 일정과 자격 | 나도청약`,
    description: desc.slice(0, 160),
    pathname: noticeHref(l),
    body,
    jsonLd: breadcrumbLd([['공고 모음', '/notice/'], [corner.label, `/notice/type/${corner.key}`], [name, noticeHref(l)]]),
  });
}

// ── 목록 페이지 ──────────────────────────────────────────────────────
const sortForList = (a, b) => {
  const rank = { open: 0, upcoming: 1, always: 2, unknown: 3, closed: 4 };
  const d = rank[statusOf(a)] - rank[statusOf(b)];
  if (d) return d;
  const ka = a.receiptEnd || a.receiptStart || a.noticeDate || '', kb = b.receiptEnd || b.receiptStart || b.noticeDate || '';
  return statusOf(a) === 'closed' ? kb.localeCompare(ka) : ka.localeCompare(kb);
};

function listTable(items) {
  if (!items.length) return '<p>지금은 이 유형의 공고가 없어요.</p>';
  return `<div class="tbl"><table class="doc-table pg-tbl"><thead><tr><th>상태</th><th>공고</th><th>지역</th><th>접수</th></tr></thead><tbody>
${items.map((l) => `<tr><td>${statusBadge(l)}</td><td><a href="${noticeHref(l)}">${esc(cleanName(l.name))}</a></td><td>${esc(placeOf(l))}</td><td>${l.alwaysOpen ? '상시' : esc(fmtRange(l.receiptStart || l.specialStart || l.rank1Start, l.receiptEnd || l.rank2End || l.rank1End, false)) || '공고문 확인'}</td></tr>`).join('\n')}
</tbody></table></div>`;
}

function cornerPage(corner, live, closed) {
  const g = CORNER_GUIDE[corner.key] ?? CORNER_GUIDE.etc;
  const body = `<nav class="crumb"><a href="/notice/">공고 모음</a></nav>
<h1>서울·경기 ${esc(corner.label)} 공고</h1>
<p class="lead">${esc(corner.desc)}</p>
<h2>누가 신청할 수 있나요?</h2>
<p>${esc(g.who)}</p>
<ul>${g.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
<h2>지금 볼 수 있는 공고 (${live.length}건)</h2>
${listTable(live)}
${closed.length ? `<h2>최근 마감된 공고</h2><p>마감 뒤에는 경쟁률이 공개되는 공고가 많아요. 다음 청약을 준비할 때 참고하세요.</p>${listTable(closed.slice(0, 40))}` : ''}`;
  return layout({
    title: `서울·경기 ${corner.label} 공고 모음 | 나도청약`,
    description: `서울·경기 ${corner.label} 공고 ${live.length}건의 접수 일정과 자격을 모았어요. ${corner.desc}`.slice(0, 160),
    pathname: `/notice/type/${corner.key}`,
    body,
    jsonLd: breadcrumbLd([['공고 모음', '/notice/'], [corner.label, `/notice/type/${corner.key}`]]),
  });
}

function indexPage(live, byCorner, builtAt) {
  const open = live.filter((l) => statusOf(l) === 'open');
  const upcoming = live.filter((l) => statusOf(l) === 'upcoming');
  const soon = [...open].sort((a, b) => (a.receiptEnd || '').localeCompare(b.receiptEnd || '')).slice(0, 15);
  const cornerLinks = CORNERS.filter((c) => byCorner[c.key]?.live.length || byCorner[c.key]?.closed.length)
    .map((c) => `<li><a href="/notice/type/${c.key}">${c.icon} ${esc(c.label)}</a> <small>${byCorner[c.key].live.length}건</small> — ${esc(c.desc)}</li>`).join('');
  const d = new Date(builtAt + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  const body = `<h1>서울·경기 청약·임대 공고 모음</h1>
<p class="lead">청약홈, LH, SH, GH, 마이홈, 서울시 청년안심주택 등에 흩어진 서울·경기 공고를 한곳에 모았어요. 지금 접수 중인 공고는 <b>${open.length}건</b>, 접수 예정인 공고는 <b>${upcoming.length}건</b>이에요. <small>(${d} 기준)</small></p>
<p><a class="pg-cta" href="/">내 조건에 맞는 공고만 보기 →</a></p>
<h2>유형별로 보기</h2>
<ul class="pg-corners">${cornerLinks}</ul>
<h2>마감이 가까운 공고</h2>
${listTable(soon)}
<h2>접수 예정 공고</h2>
${listTable([...upcoming].sort(sortForList).slice(0, 30))}
<h2>처음이라면</h2>
<p>청약이 처음이면 <a href="/articles/notice-reading">공고문 읽는 법</a>과 <a href="/articles/cheongyak-score">청약 가점 계산법</a>부터 읽어 보세요. 임대주택을 찾는다면 <a href="/articles/rental-types">공공임대 유형 비교</a>가 도움이 돼요.</p>`;
  return layout({
    title: '서울·경기 청약·임대 공고 모음 — 접수 중·예정 공고 한눈에 | 나도청약',
    description: `서울·경기 아파트 분양, 무순위, 행복주택, 청년안심주택, 공공임대 공고를 한곳에. 접수 중 ${open.length}건, 접수 예정 ${upcoming.length}건의 일정과 자격을 정리했어요.`,
    pathname: '/notice/',
    body,
  });
}

// ── 가이드 글 ───────────────────────────────────────────────────────
// articles/*.html 원고: 맨 위 주석에 메타를 적고 본문은 HTML 조각으로 쓴다.
//   <!-- title: ... -->  <!-- description: ... -->  <!-- date: 2026-11-26 -->  <!-- updated: ... -->
// 본문 안에서 쓸 수 있는 자리표시:
//   {{income:happy}}     standards 의 최신 소득 기준표 (RULES 키)
//   {{income:urban:100,120}} / {{income:median:100,150}}
//   {{listings:remnant}} 그 유형의 지금 볼 수 있는 공고 (최대 8건)
export function loadArticles() {
  const dir = path.join(ROOT, 'articles');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.html')).map((f) => {
    const raw = fs.readFileSync(path.join(dir, f), 'utf8');
    const meta = {};
    for (const m of raw.matchAll(/<!--\s*(\w+):\s*([\s\S]*?)\s*-->/g)) meta[m[1]] = m[2];
    return { slug: f.replace(/\.html$/, ''), title: meta.title ?? f, description: meta.description ?? '', date: meta.date ?? '', updated: meta.updated ?? meta.date ?? '', order: +(meta.order ?? 99), body: raw.replace(/<!--\s*\w+:[\s\S]*?-->\s*/g, '') };
  }).sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
}

function fillArticle(body, { std, byCorner }) {
  return body
    .replace(/\{\{income:(urban|median):([\d,]+)\}\}/g, (_, basis, list) => incomeTable(basis, list.split(',').map(Number), std, [1, 2, 3, 4, 5, 6]))
    .replace(/\{\{income:(\w+)\}\}/g, (_, key) => {
      const r = RULES[key];
      if (!r?.income) return '';
      return incomeTable(r.basis, [r.income.pct ?? r.income.ceiling, ...Object.values(r.income.bySize ?? {}), r.income.dual].filter(Boolean), std, [1, 2, 3, 4, 5, 6]);
    })
    .replace(/\{\{listings:(\w+)\}\}/g, (_, key) => {
      const live = (byCorner[key]?.live ?? []).slice(0, 8);
      if (!live.length) return '<p class="fineprint">지금은 이 유형의 공고가 없어요. 새 공고가 나오면 이 자리에 자동으로 올라와요.</p>';
      return `<ul class="pg-list">${live.map((x) => `<li><a href="${noticeHref(x)}">${esc(cleanName(x.name))}</a> <small>${esc(placeOf(x))} · ${statusBadge(x)}</small></li>`).join('')}</ul>
<p><a href="/notice/type/${key}">${esc(cornerOf(key).label)} 공고 전체 보기 →</a></p>`;
    });
}

function articlePage(a, all, ctx) {
  const others = all.filter((x) => x.slug !== a.slug);
  const body = `<nav class="crumb"><a href="/articles/">청약 가이드</a></nav>
<h1>${esc(a.title)}</h1>
<p class="fineprint">나도청약 · ${a.updated && a.updated !== a.date ? `${esc(a.updated)} 고침` : esc(a.date)}</p>
<article class="pg-article">
${fillArticle(a.body, ctx)}
</article>
<h2>다른 가이드</h2>
<ul class="pg-list">${others.map((x) => `<li><a href="/articles/${x.slug}">${esc(x.title)}</a></li>`).join('')}</ul>
<p class="fineprint">이 글은 작성일 기준의 제도와 나도청약이 확인한 공식 안내를 바탕으로 썼어요. 제도는 바뀔 수 있고 공고마다 예외가 있으니, 신청 전에는 꼭 해당 공고문을 확인하세요. 틀린 내용을 발견하면 <a href="mailto:seoul.cheongyak.noreply@gmail.com">메일</a>로 알려 주세요.</p>`;
  return layout({
    title: `${a.title} | 나도청약`,
    description: a.description,
    pathname: `/articles/${a.slug}`,
    body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.description, datePublished: a.date, dateModified: a.updated || a.date, author: { '@type': 'Organization', name: '나도청약' }, publisher: { '@type': 'Organization', name: '나도청약' }, mainEntityOfPage: `${SITE}/articles/${a.slug}` },
  });
}

function articleIndex(articles) {
  const body = `<h1>청약 가이드</h1>
<p class="lead">청약 공고를 처음 보는 분도 스스로 판단할 수 있게, 자주 헷갈리는 제도를 쉬운 말로 정리했어요. 소득 기준표와 공고 목록은 매일 자동으로 최신 자료로 바뀌어요.</p>
<ul class="pg-articles">${articles.map((a) => `<li><a href="/articles/${a.slug}"><b>${esc(a.title)}</b></a><br><span>${esc(a.description)}</span></li>`).join('')}</ul>`;
  return layout({ title: '청약 가이드 — 가점, 무순위, 행복주택, 소득 기준 쉽게 정리 | 나도청약', description: '청약 가점 계산, 무순위(줍줍) 신청, 행복주택·청년안심주택 자격, 공공임대 소득 기준, 공고문 읽는 법을 쉽게 정리했어요.', pathname: '/articles/', body });
}

// ── 보관함 ───────────────────────────────────────────────────────────
/** 이번 목록과 직전 보관함을 합친다. 1년 지난 공고는 버린다. */
export function mergeArchive(prevArchive, listings, now = Date.now()) {
  const cutoff = new Date(now - ARCHIVE_DAYS * 86400e3).toISOString().slice(0, 10);
  const map = new Map();
  for (const l of prevArchive ?? []) map.set(l.id, l);
  for (const l of listings) map.set(l.id, l);
  const live = new Set(listings.map((l) => l.id));
  return [...map.values()].filter((l) => live.has(l.id) || (l.noticeDate || l.receiptEnd || '9999') >= cutoff);
}

// ── 한꺼번에 만들기 ──────────────────────────────────────────────────
export function buildPages(outDir, { log = console.log } = {}) {
  const dataPath = path.join(outDir, 'data', 'listings.json');
  if (!fs.existsSync(dataPath)) { log('공고 데이터가 없어 정적 페이지를 건너뜁니다.'); return; }
  const snap = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  const archivePath = path.join(outDir, 'data', 'archive.json');
  let archive = [];
  try { archive = JSON.parse(fs.readFileSync(archivePath, 'utf8')).listings ?? []; } catch { /* 처음 */ }
  archive = mergeArchive(archive, snap.listings ?? []);
  fs.writeFileSync(archivePath, JSON.stringify({ updatedAt: snap.builtAt, listings: archive }));

  const std = snap.standards;
  const today = todayKST();
  // 당첨자 발표 글은 내용이 거의 없어 페이지를 만들지 않는다 (얇은 페이지는 검색·광고 심사에 해롭다)
  const all = archive.filter((l) => l.noticeKind !== '발표');
  const liveIds = new Set((snap.listings ?? []).map((l) => l.id));
  const isLive = (l) => liveIds.has(l.id) && statusOf(l, today) !== 'closed';

  const byCorner = {};
  for (const c of CORNERS) byCorner[c.key] = { live: [], closed: [] };
  for (const l of all) {
    const b = byCorner[l.corner] ?? byCorner.etc;
    (isLive(l) ? b.live : b.closed).push(l);
  }
  for (const b of Object.values(byCorner)) { b.live.sort(sortForList); b.closed.sort(sortForList); }

  const articles = loadArticles();
  const nDir = path.join(outDir, 'notice');
  fs.rmSync(nDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(nDir, 'type'), { recursive: true });

  const urls = [];
  const seen = new Set();
  for (const l of all) {
    const slug = slugOf(l);
    if (seen.has(slug)) continue;
    seen.add(slug);
    const pool = byCorner[l.corner] ?? byCorner.etc;
    const dated = (x) => statusOf(x, today) !== 'unknown';
    const sameCorner = pool.live.filter((x) => x.id !== l.id && dated(x)).slice(0, 6);
    const sameGu = l.gu ? all.filter((x) => x.id !== l.id && x.gu === l.gu && isLive(x) && dated(x) && x.corner !== l.corner).slice(0, 5) : [];
    fs.writeFileSync(path.join(nDir, `${slug}.html`), noticePage(l, { std, sameCorner, sameGu, articles }));
    urls.push({ loc: noticeHref(l), lastmod: l.noticeDate });
  }
  for (const c of CORNERS) {
    const b = byCorner[c.key];
    if (!b.live.length && !b.closed.length) continue;
    fs.writeFileSync(path.join(nDir, 'type', `${c.key}.html`), cornerPage(c, b.live, b.closed));
    urls.push({ loc: `/notice/type/${c.key}` });
  }
  const live = all.filter(isLive);
  fs.writeFileSync(path.join(nDir, 'index.html'), indexPage(live, byCorner, snap.builtAt ?? Date.now()));
  urls.push({ loc: '/notice/' });

  const aDir = path.join(outDir, 'articles');
  fs.rmSync(aDir, { recursive: true, force: true });
  fs.mkdirSync(aDir, { recursive: true });
  for (const a of articles) {
    fs.writeFileSync(path.join(aDir, `${a.slug}.html`), articlePage(a, articles, { std, byCorner }));
    urls.push({ loc: `/articles/${a.slug}`, lastmod: a.updated || a.date });
  }
  fs.writeFileSync(path.join(aDir, 'index.html'), articleIndex(articles));
  urls.push({ loc: '/articles/' });

  for (const p of ['/', '/calc.html', '/guide.html', '/about.html']) urls.push({ loc: p });
  fs.writeFileSync(path.join(outDir, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `<url><loc>${esc(SITE + u.loc)}</loc>${isDate(u.lastmod) ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`);
  fs.writeFileSync(path.join(outDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  log(`정적 페이지: 공고 ${seen.size}장(지금 ${live.length} · 지난 ${seen.size - live.length}) · 유형 ${Object.values(byCorner).filter((b) => b.live.length || b.closed.length).length}장 · 가이드 ${articles.length}편 · 사이트맵 ${urls.length}개 주소`);
}

// 단독 실행: node pages.mjs  (docs/data/listings.json 으로 페이지만 다시 만든다)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildPages(path.join(ROOT, 'docs'));
}
