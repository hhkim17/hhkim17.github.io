---
version: 1
slug: "public-index-html"
primary_target: "public/index.html"
related_targets: ["public/about.html","public/privacy.html"]
---

# 메인 대시보드 (public/index.html)

Scope: 공고 목록 메인 화면과 같은 스타일을 쓰는 about.html·privacy.html. Mode: Operate.
Audience/job: 일반 공개 사용자가 지금 넣을 수 있는 서울·경기 공고를 찾아 내 조건으로 고른다. 컴퓨터와 휴대폰 비중이 비슷하다.
Constraints: 기능·마크업 의미 유지, 다크 모드 유지, 기존 색 테마·장면 그림·마스코트는 정리(사용자 확인). AdSense 광고 자리 유지.

## Direction contract

THESIS: 공고마다 남은 날짜를 아파트 외벽 동 번호처럼 크게 칠해, 목록을 훑는 눈이 급한 공고에서 먼저 멈춘다. 회색 카드 그리드, 큰 숫자 KPI 타일, 이모지 탭, 마스코트 장식을 거부한다.
OWN-WORLD: 차가운 도장 콘크리트 회색 바탕(베이지 금지)과 흰 패널, 먹색 글자. 단지 표지의 짙은 초록이 브랜드와 숫자, 주황은 오늘·임박 경고에만. 선은 1px 한 가지, 모서리 반경 4px 한 가지. 숫자는 Barlow Semi Condensed 굵게(세 크기만), 본문은 Pretendard, 금액·면적·날짜는 고정폭 숫자. 다크는 밤의 단지: 짙은 청회색 바탕, 밝은 민트 숫자.
STORY: 방문자는 오늘·이번 주 마감 공고를 먼저 알아보고, 맞춤도와 판정 사유로 고른 뒤, 상세에서 일정·주택형·공고문을 확인한다.
FIRST VIEWPORT: 위 64px 바(이름, 검색, 내 조건·메일 알림·로그인). 왼쪽 248px 필터 레일(지역 분할 버튼, 상태, 대상, 기관, 구·시). 오른쪽 한 줄 상태 요약, 코너 탭(이모지 없이 이름과 건수), 공고 목록. 각 공고 왼쪽 칸에 D-day를 외벽 숫자로: 오늘 마감은 주황 바탕, 접수 중은 민트 바탕 초록 숫자, 예정은 회색 바탕에 시작일. 접수 상태는 고정 칸 표시(채움=접수 중, 빈 원=예정, 줄 그음=마감). 스크랩은 별을 동그라미 친 표시.
FORM: 아파트 동 번호 — 내 후보 목록 3위. seed:1d7dc106954d06dd. Signature: D-day 외벽 숫자 칸. Motion grammar: 상태 변화 120ms ease-out, 상세 패널만 옆에서 밀려 나온다, 그 밖의 입장 애니메이션 없음.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
