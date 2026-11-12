---
name: 서울·경기 청약 대시보드
description: 공고마다 남은 날짜를 아파트 외벽 동 번호처럼 칠해 보여 주는 청약·임대 공고 대시보드
colors:
  complex-green: "#0f5c4e"
  complex-green-soft: "#dbeae4"
  slab-mint: "#d3e3dc"
  deadline-orange: "#c2471a"
  near-blush: "#f6e0d4"
  near-ink: "#9e3a14"
  risk-rust: "#b03a17"
  risk-rust-soft: "#f8e1d8"
  caution-ochre: "#855600"
  caution-ochre-soft: "#f5eacd"
  pass-green: "#1f6b3d"
  pass-green-soft: "#e0eee4"
  concrete: "#e3e7e5"
  panel-white: "#fcfdfc"
  concrete-light: "#eef1ef"
  line: "#c6cecb"
  line-soft: "#dce1de"
  ink: "#16201e"
  ink-2: "#3d4946"
  ink-3: "#56625f"
  night-ground: "#0f1514"
  night-panel: "#161e1c"
  night-panel-2: "#1e2826"
  night-line: "#34423e"
  night-ink: "#e4ebe8"
  night-mint: "#7fd0b8"
  night-slab: "#1b3730"
  night-slab-ink: "#8fe0c7"
  night-bar: "#113029"
  night-signal: "#e86a33"
typography:
  numeral-l:
    fontFamily: "Barlow Semi Condensed, Pretendard Variable, sans-serif"
    fontSize: "44px"
    fontWeight: 700
    lineHeight: 0.9
    letterSpacing: "-0.01em"
    fontFeature: "tnum"
  numeral-m:
    fontFamily: "Barlow Semi Condensed, Pretendard Variable, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  numeral-s:
    fontFamily: "Barlow Semi Condensed, Pretendard Variable, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1
    fontFeature: "tnum"
  headline:
    fontFamily: "Pretendard Variable, Pretendard, Apple SD Gothic Neo, sans-serif"
    fontSize: "21px"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Pretendard Variable, Pretendard, Apple SD Gothic Neo, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Pretendard Variable, Pretendard, Apple SD Gothic Neo, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Pretendard Variable, Pretendard, Apple SD Gothic Neo, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.4
rounded:
  r: "4px"
spacing:
  row-gap: "8px"
  panel-pad: "14px"
  gutter: "24px"
  gutter-mobile: "16px"
  rail-gap: "28px"
components:
  button-primary:
    backgroundColor: "{colors.complex-green}"
    textColor: "{colors.panel-white}"
    rounded: "{rounded.r}"
    padding: "9px 18px"
  button-ghost:
    backgroundColor: "{colors.panel-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.r}"
    padding: "7px 12px"
  button-ghost-hover:
    backgroundColor: "{colors.concrete-light}"
  chip:
    backgroundColor: "{colors.panel-white}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.r}"
    padding: "4px 9px"
  chip-on:
    backgroundColor: "{colors.complex-green-soft}"
    textColor: "{colors.complex-green}"
  input:
    backgroundColor: "{colors.panel-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.r}"
    padding: "8px 10px"
  topbar:
    backgroundColor: "{colors.complex-green}"
    textColor: "{colors.panel-white}"
    height: "60px"
    padding: "0 24px"
  listing-row:
    backgroundColor: "{colors.panel-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.r}"
    padding: "13px 14px 12px 18px"
  dday-slab-live:
    backgroundColor: "{colors.slab-mint}"
    textColor: "{colors.complex-green}"
    typography: "{typography.numeral-l}"
    width: "108px"
  dday-slab-today:
    backgroundColor: "{colors.deadline-orange}"
    textColor: "{colors.panel-white}"
  dday-slab-near:
    backgroundColor: "{colors.near-blush}"
    textColor: "{colors.near-ink}"
  dday-slab-waiting:
    backgroundColor: "{colors.concrete-light}"
    textColor: "{colors.ink-2}"
  dday-slab-done:
    backgroundColor: "{colors.concrete-light}"
    textColor: "{colors.ink-3}"
  badge-live:
    backgroundColor: "{colors.complex-green-soft}"
    textColor: "{colors.complex-green}"
    rounded: "{rounded.r}"
    padding: "2px 7px"
  verdict-over:
    backgroundColor: "{colors.risk-rust-soft}"
    textColor: "{colors.risk-rust}"
    rounded: "{rounded.r}"
    padding: "2px 7px"
---

# Design System: 서울·경기 청약 대시보드

## Overview

**Creative North Star: "아파트 동 번호"**

단지 입구 표지판과 외벽 동 번호의 세계다. 바탕은 차갑게 칠한 콘크리트 회색, 그 위에 흰 패널을 1px 선으로 얹고, 글자는 먹색으로 쓴다. 브랜드 색은 단지 표지의 짙은 초록 하나이고, 상단 바 전체가 그 초록으로 칠해진다. 목록을 훑는 눈이 멈출 곳은 각 공고 왼쪽의 D-day 칸 하나뿐이다. 남은 날짜를 외벽 숫자처럼 크게 칠해, 오늘·임박 마감만 주황으로 튀어나오게 한다.

밀도는 높다. 공고 한 줄에 상태, 단지명, 금액·면적, 맞춤도 점수, 판정 사유가 함께 놓이고, 장식은 없다. 깊이는 그림자 대신 바탕색 세 단계와 1px 선으로 만든다. 그림자는 겹쳐 뜨는 상세 패널과 모달에만 있다. 움직임은 상태 변화 120ms와 상세 패널이 옆에서 밀려 나오는 동작 하나로 끝난다.

밤 모드는 "밤의 단지"다. 가로등 아래 짙은 청회색 외벽에 숫자는 밝은 민트로 바뀌고, 주황은 그대로 경고를 맡는다. 이전의 색 테마·장면 그림·마스코트는 사용자 확인 아래 모두 걷어냈다.

**Key Characteristics:**
- 차가운 콘크리트 바탕 + 흰 패널 + 먹색 글자, 베이지 없음
- 짙은 초록 하나가 브랜드·상단 바·선택 상태·숫자를 맡음
- 주황은 오늘 마감과 3일 이내 임박에만
- 모서리 4px 한 가지, 구조선 1px 한 가지
- Barlow Semi Condensed 숫자 세 단계(44 · 24 · 15), 한글은 Pretendard
- 공고 행마다 왼쪽 D-day 외벽 숫자 칸
- 아이콘은 한 굵기의 선 SVG, 이모지 없음

## Colors

차가운 회녹색 무채 바탕 위에 단지 초록 하나와, 시간 경고용 주황 하나만 채도를 갖는다.

### Primary
- **단지 표지 초록 (Complex Green)**: 상단 바 바탕, 주 버튼, 선택된 칩·지역 분할 버튼, 고른 코너 탭의 밑줄, 맞춤도 상위 점수, 링크, 포커스 테두리, 스크랩 별의 동그라미. 밤에는 바 바탕이 night-bar로 가라앉고, 글자·숫자 쪽 초록은 밤 민트(night-mint)로 밝아진다.
- **초록 옅은 바탕 (complex-green-soft)**: 선택된 칩 바탕, 접수 중 배지 바탕, 입력 포커스 고리(3px).
- **외벽 민트 (slab-mint)**: 접수 중 공고의 D-day 칸 바탕. 숫자는 단지 초록으로 칠한다.

### Secondary
- **마감 주황 (Deadline Orange)**: 오늘 마감(D-0) 칸 전체 바탕, 상태 표시의 오늘 채움, 요약 줄의 긴급 숫자, 검색어 강조(22% 섞음). 이 색은 "오늘"이라는 뜻 하나만 갖는다.
- **임박 살구 (near-blush / near-ink)**: 마감 1~3일 남은 D-day 칸. 바탕은 옅게, 숫자는 짙은 주황 갈색.

### Tertiary (판정 신호)
- **위험 녹빛 (risk-rust)**: 소득 기준 초과·3순위 판정, 투기과열, 경쟁률 20:1 이상, 오류 메시지, 탈퇴 버튼 hover. 늘 옅은 바탕(risk-rust-soft) 위 글자로만 쓴다.
- **주의 황토 (caution-ochre)**: 아슬아슬 판정, 2순위, 옛 자료 배지, 출처 지연 배너.
- **통과 초록 (pass-green)**: 소득 기준 이내·1순위 판정, 정상 연결된 출처 점, 소득표의 해당 행 바탕.

### Neutral
- **칠한 콘크리트 (concrete)**: 페이지 바탕.
- **패널 흰색 (panel-white)**: 공고 행, 입력칸, 상세 패널, 모달, 문서 페이지.
- **옅은 콘크리트 (concrete-light)**: 예정·발표·마감 D-day 칸, hover 바탕, 계산 결과·안내 상자.
- **선 (line / line-soft)**: 모든 테두리와 구획선. 패널 안쪽 구획은 line-soft.
- **먹 3단 (ink / ink-2 / ink-3)**: 본문, 보조 글, 꼬리표·흐린 글. ink-3도 흰 패널에서 본문 대비 4.5:1을 넘도록 잡혀 있다.

### Named Rules
**The 오늘만 주황 Rule.** 마감 주황은 오늘 마감과 3일 이내 임박에만 쓴다. 강조, 신규, 인기 같은 다른 뜻을 이 색에 싣지 않는다.

**The 초록 하나 Rule.** 브랜드 색은 단지 초록 하나다. 두 번째 브랜드 색이나 섹션별 색 테마를 만들지 않는다.

**The 판정은 옅은 바탕 위 Rule.** 녹빛·황토·통과 초록은 옅은 짝 바탕 위 글자로만 쓰고, 큰 면을 칠하지 않는다. 큰 면을 칠하는 색은 D-day 칸뿐이다.

## Typography

**Display Font:** Barlow Semi Condensed (숫자 전용, 600·700, 대체는 Pretendard)
**Body Font:** Pretendard Variable (대체: Apple SD Gothic Neo, Malgun Gothic, Noto Sans KR)

**Character:** 좁고 단단한 반압축 숫자가 외벽 페인트처럼 서고, 한글은 Pretendard가 차분하게 받친다. 숫자 글꼴은 숫자에만 쓰고 한글 제목에는 쓰지 않는다.

### Hierarchy
- **Numeral L** (700, 44px, 0.9): D-day 칸의 큰 숫자 하나. 560px 아래에서는 30px로 줄인다. "상시"·"마감"처럼 한글이 들어가면 Pretendard 800, 자간 -0.04em으로 같은 크기를 쓴다.
- **Numeral M** (700, 24px, 1): 맞춤도 점수, 내 가점, 가점 계산 결과.
- **Numeral S** (600, 15px, 1): 요약 줄 숫자, 코너 탭 건수.
- **Headline** (700, 21px, 1.35): 상세 패널 제목. 모달 제목은 19px, 문서 페이지 제목은 24px.
- **Title** (700, 16px, 1.35): 공고 단지명. 560px 아래 15px.
- **Body** (400, 14px, 1.55): 기본 글. 문서 페이지는 줄 간격 1.75, 폭 760px.
- **Label** (600, 12px): 필터 묶음 이름, 표 머리, 배지(12px), D-day 칸 아래 설명(11.5px). 대문자 변환이나 넓은 자간 없음.

### Named Rules
**The 세 숫자 Rule.** 큰 숫자는 44 · 24 · 15 세 크기뿐이다. 새 숫자 표시는 이 셋 중 하나에 맞춘다.

**The 고정폭 숫자 Rule.** 금액·면적·날짜·점수가 들어가는 곳(입력칸, 표, kv 칸, 숫자 글꼴)은 모두 tabular-nums로 자릿수를 맞춘다.

**The 단어 끊지 않기 Rule.** 한글은 keep-all로 어절 단위에서만 줄을 바꾼다.

## Layout

상단 바(60px, 고정) 아래 최대 1480px 폭의 두 칸 격자: 왼쪽 248px 필터 레일(스크롤 따라 붙음), 오른쪽 목록, 사이 28px. 바깥 여백은 24px.

목록은 공고 행을 세로로 8px 간격으로 쌓는다. 그리드 카드가 아니라 한 줄 한 공고다. 요약은 타일이 아니라 한 줄의 숫자 나열이고, 코너 탭은 이름과 건수만 있는 밑줄 탭이다. 공고 행 안쪽은 1100px 이상에서 제목 | 금액·면적(2열, 왼쪽 line-soft 구획선) | 점수·스크랩 세 칸, 그보다 좁으면 제목·점수 위, 금액 4열 아래로 접힌다.

- **900px 아래:** 상단 바가 고정을 풀고 줄바꿈, 검색이 한 줄 전체를 차지한다. 레일은 목록 위로 올라가고 "필터·정렬" 버튼으로 접고 편다. 코너 탭은 가로 스크롤. 여백 16px.
- **560px 아래:** D-day 칸 108px → 76px, 큰 숫자 44 → 30px, 금액 칸 2열, 모달 내부 격자 1열, 문서 페이지는 테두리 없이 화면 전체.

간격은 4 · 6 · 8 · 10 · 12 · 14 · 18 · 22 · 28px 사이에서 고르며, 패널 안쪽은 12~14px, 페이지 단위는 22~28px이다.

## Elevation & Depth

평평하다. 깊이는 바탕색 세 단계(콘크리트 → 흰 패널 → 옅은 콘크리트)와 1px 선으로 만든다. 공고 행, 칩, 입력칸, 필터 레일에는 그림자가 없고, hover는 테두리를 ink-3으로 짙게 바꾸는 것으로 표현한다.

### Shadow Vocabulary
- **떠오름 (`--lift`)**: 상세 패널과 모달처럼 화면 위에 겹쳐 뜨는 판에만. 밤에는 더 짙은 값으로 바뀐다(사이드카 참고). 뒤에는 scrim을 깐다.

### Named Rules
**The 겹칠 때만 그림자 Rule.** 그림자는 다른 판 위에 떠 있는 상세 패널·모달에만 쓴다. 목록 안의 어떤 요소도 그림자로 들어 올리지 않는다.

## Shapes

모서리는 4px 한 가지(`--r`)다. 버튼, 칩, 입력, 공고 행, 패널, 모달, 배지, 코드까지 같다. 예외는 원이 뜻을 갖는 곳뿐이다: 상태 표시(10px 원), 스크랩·공유 버튼(32px 원), 일정 타임라인 점, 출처 상태 점. 지역 분할 버튼은 두 칸이 붙어 바깥 모서리만 4px다.

구조선은 1px 한 가지다. 2px은 상태를 그리는 표시에만 쓴다: 상태 원의 테두리, 고른 코너 탭 밑줄, 마감 숫자의 취소선, 포커스 테두리, 타임라인 점. 접힘 화살표는 1.75px 선으로 그린 꺾쇠다(아이콘과 같은 굵기).

### Named Rules
**The 한 모서리 Rule.** 4px 말고 다른 반경을 만들지 않는다. 둥글게 하고 싶으면 원(50%)이고, 그 원은 상태나 스크랩처럼 뜻이 있어야 한다.

## Components

### Buttons
담백하고 단단하다. 칠한 표지판처럼 면과 선만 있다.
- **Shape:** 4px 모서리, 1px 테두리 칸 확보.
- **Primary:** 단지 초록 바탕, 흰 글자, 600, 9px 18px. hover는 초록에 먹색 14%를 섞어 한 톤 가라앉힌다.
- **Ghost:** 흰 패널 바탕, 1px 선, 13px 500, 7px 12px. hover는 테두리 ink-3 + 옅은 콘크리트 바탕. 상단 바 위에서는 투명 바탕에 흰 32% 선, hover 시 흰 10% 바탕.
- **Small:** 5px 10px, 12px.
- **Focus:** 모든 요소 2px 초록 outline, 2px 띄움. 상단 바 위에서는 흰색.

### Chips
- **Style:** 흰 패널 바탕, 1px 선, ink-2 글자, 12.5px, 4px 9px.
- **State:** 고르면 초록 옅은 바탕 + 초록 테두리·글자 + 600. 지역(서울·경기)만은 붙은 두 칸 분할 버튼이고, 고른 칸을 초록으로 꽉 채운다.

### Cards / Containers
- **Corner Style:** 4px.
- **Background:** 흰 패널. 안내·계산 결과 상자는 옅은 콘크리트, 경고 상자는 위험 옅은 바탕.
- **Shadow Strategy:** 없음. 상세 패널·모달만 떠오름.
- **Border:** 1px line, hover 시 ink-3.
- **Internal Padding:** 12~14px(행·카드), 26~28px(상세 패널·모달), 32~40px(문서 페이지).

### Inputs / Fields
- **Style:** 흰 패널 바탕, 1px 선, 4px, 8px 10px, 숫자는 고정폭.
- **Focus:** 테두리 초록 + 3px 초록 옅은 고리. 상단 바 검색칸은 평소 흰 13% 반투명, 포커스 시 흰 패널로 바뀌고 고리 없음.
- **Label:** 필드 위 12.5px 500 ink-2, 보조 설명은 12px ink-3.

### Navigation
- **상단 바:** 초록 면 전체, 60px, 단지 건물 선화 로고(30px 칸, 흰 14% 바탕), 제목 15.5px, 갱신 상태 11.5px 흰 74%.
- **코너 탭:** 배경 없는 글자 탭, 13.5px. hover는 2px 선 밑줄, 고르면 700 + 2px 초록 밑줄 + 건수 숫자가 초록. 건수 0인 탭은 60% 흐리게.
- **필터 레일:** 묶음마다 1px 윗선, 12px 600 ink-3 묶음 이름.

### Badges / Verdicts
12px, 2px 7px, 4px 모서리. 기본은 투명 바탕 1px 선. 상태·판정은 테두리를 지우고 옅은 짝 바탕 위 짙은 글자: 접수 회차(초록), 예정·마감(콘크리트), 투기과열·경쟁률·초과(녹빛), 아슬아슬·옛 자료(황토), 이내·1순위(통과 초록).

### D-day 외벽 숫자 칸 (서명 컴포넌트)
공고 행 왼쪽 108px(모바일 76px) 칸 전체를 칠하고, 가운데에 큰 숫자 하나와 그 아래 11.5px 설명 한 줄을 둔다. 오른쪽 1px 선으로 본문과 가른다.
- **s-today:** 오늘 마감. 칸 전체 마감 주황, 흰 숫자 "D-0", "오늘 마감".
- **s-near:** 마감 1~3일. 임박 살구 바탕, 짙은 주황 숫자.
- **s-live:** 접수 중. 외벽 민트 바탕, 초록 숫자 "D-n" 또는 한글 "상시".
- **s-soon / s-wait / s-notice:** 예정·당첨 발표·공고. 옅은 콘크리트 바탕, ink-2 날짜(월.일).
- **s-done:** 마감. 옅은 콘크리트, ink-3 "마감"에 2px 취소선.

### 상태 표시와 스크랩
- **상태 표시:** 단지명 앞 같은 자리의 10px 원. 채움 = 접수 중(초록, 오늘이면 주황), 빈 원 = 예정·발표(ink-3), 사선 그은 원 = 마감.
- **스크랩:** 32px 원형 버튼 안 별 아이콘. 고르면 별을 초록으로 채우고 1.5px 초록 원을 두른다. 누르는 순간만 0.26s 동그라미 치는 동작, reduced-motion이면 생략.

### 아이콘
24 격자, 선 1.75px, 둥근 끝·둥근 이음, 채움 없음, currentColor. 기본 18px, 버튼·링크 안 15px. 같은 굵기의 선 SVG만 쓴다.

### 움직임
상태 변화(색·테두리·밑줄)는 120ms, `cubic-bezier(.2,.8,.2,1)`. 상세 패널만 32px 옆에서 200ms로 밀려 나온다. 목록·탭·카드에는 입장 애니메이션이 없다.

## Do's and Don'ts

### Do:
- **Do** 공고를 한 줄 행으로 쌓고, 행마다 왼쪽에 D-day 외벽 숫자 칸을 둔다.
- **Do** 큰 숫자는 Barlow Semi Condensed 44 · 24 · 15px 세 크기 중 하나로, 고정폭 숫자로 쓴다.
- **Do** 모서리는 4px, 구조선은 1px로 통일하고, 2px은 상태 표시·선택 밑줄·포커스에만 쓴다.
- **Do** 깊이는 콘크리트 → 흰 패널 → 옅은 콘크리트 세 바탕과 1px 선으로 만든다.
- **Do** 판정 배지에는 옅은 짝 바탕 위 짙은 글자를 쓰고, 판정에는 사유를 함께 붙인다.
- **Do** 새 색을 쓸 때 밤 모드 값도 함께 정한다(밤의 단지: 짙은 청회색, 민트 숫자).

### Don't:
- **Don't** 마감 주황을 오늘·임박 마감 말고 다른 강조에 쓰지 않는다.
- **Don't** 베이지·크림 같은 따뜻한 바탕을 쓰지 않는다. 바탕은 차가운 콘크리트 회색이다.
- **Don't** 회색 카드 그리드나 큰 숫자 KPI 타일로 요약하지 않는다. 요약은 한 줄이다.
- **Don't** 탭·버튼·제목에 이모지를 쓰지 않는다. 아이콘은 한 굵기의 선 SVG다.
- **Don't** 마스코트, 장면 그림, 색 테마 전환을 다시 들이지 않는다.
- **Don't** 목록 안 요소에 그림자를 주지 않는다. 그림자는 겹쳐 뜨는 판에만.
- **Don't** 4px 말고 다른 모서리 반경을 만들지 않는다.
