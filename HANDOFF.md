# 이어받기 안내

이 컴퓨터의 **다른 계정**이나 다른 컴퓨터에서 작업을 이어받을 때 필요한 것만 모았습니다.
기능 설명은 [README.md](README.md)에 있습니다.

> **폴더를 복사하지 마세요.** `/Users/hwanheekim/Desktop/seoul-cheongyak` 는 다른 계정에서 읽히지
> 않고, 복사해도 `cache/` 같은 쓰레기만 따라옵니다. 저장소는 공개되어 있으니 새로 받는 편이 깨끗합니다.

---

## 1. 새 계정에서 시작 (5분)

```bash
# 1) 받기 — 공개 저장소라 로그인 없이 됩니다
git clone https://github.com/hhkim17/hhkim17.github.io.git
cd hhkim17.github.io

# 2) 의존성 (pdfjs-dist 하나뿐입니다)
npm install

# 3) 띄우기
./start.sh          # http://localhost:5173
```

처음 열면 인증키를 넣으라는 화면이 나옵니다. 아래 2번의 키를 붙여넣으면 끝입니다.
키는 그 계정의 `config.json` 에만 저장되고 커밋되지 않습니다.

**Node 18 이상**이면 됩니다 (`node -v` 로 확인).

---

## 2. 넘겨야 할 값

저장소에 없는 것은 **딱 하나**입니다. 나머지는 GitHub나 외부 서비스에 이미 들어 있습니다.

| 값 | 어디에 있나 | 새 계정이 해야 할 일 |
|---|---|---|
| **공공데이터포털 인증키** | 기존 계정의 `config.json` (64자) | 같은 키를 다시 넣거나, [포털 마이페이지](https://www.data.go.kr/iim/api/selectAPIAcountView.do)에서 확인 |
| GitHub Actions 비밀값 5개 | GitHub 저장소 Settings → Secrets | 이미 등록돼 있음. 건드릴 일 없음 |
| Supabase URL·공개키 | `public/sync.js` 안 (공개용이라 커밋돼 있음) | 없음 |
| 카카오 REST 키 | Supabase 대시보드 Auth 설정 | 없음 |

GitHub Secrets 에 들어 있는 것: `APPLYHOME_SERVICE_KEY`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`. `MAIL_TO` 는 지웠습니다(있으면 그 주소에 `watch.json` 조건으로도 보냅니다).
**이름만 보이고 값은 다시 볼 수 없습니다.** 잃어버리면 새로 발급해 덮어써야 합니다.

> 인증키를 주고받을 때 메신저나 메일에 그대로 붙이지 마세요. 포털에서 다시 확인하는 쪽이 안전합니다.

---

## 3. 어디서 무엇이 돌아가나

이 프로젝트는 **내 컴퓨터가 꺼져 있어도 돌아갑니다.** 로컬은 개발용일 뿐입니다.

| | 사는 곳 | 하는 일 |
|---|---|---|
| 사이트 | Cloudflare Pages — https://nadocheongyak.pages.dev/ (GitHub Actions 가 갱신 때마다 docs/ 를 올린다) | 사람들이 보는 화면 |
| 데이터 수집 | GitHub Actions `청약 데이터 갱신` | 몇 시간마다 기관에서 공고를 받아 `docs/data/listings.json` 로 커밋 |
| 메일 알림 | 같은 워크플로의 뒷부분 | 새 공고가 조건에 맞으면 발송 |
| 로컬 서버 | `./start.sh` | 코드 고칠 때만. 안 띄워도 사이트는 멀쩡함 |

**화면 코드만 고쳤다면** 수집을 돌릴 필요 없이 이것으로 충분합니다.

```bash
node build.mjs --assets   # public/ → docs/ 복사 (데이터는 그대로)
```

**데이터까지 새로 받으려면** `node build.mjs` 입니다. 5분쯤 걸립니다.

---

## 4. GitHub 에 올리려면

저장소는 `hhkim17` 소유입니다. 다른 계정에서 **읽기는 그냥 되지만 쓰기는 권한이 필요**합니다.
둘 중 하나를 고르세요.

```bash
# 방법 A — 같은 GitHub 계정으로 로그인 (가장 간단)
gh auth login
```

방법 B — 다른 GitHub 계정을 쓸 거라면, `hhkim17` 로 로그인해서
Settings → Collaborators 에 그 계정을 추가합니다.

`./start.sh` 는 코드가 바뀔 때마다 자동으로 커밋·푸시합니다(`autosync.mjs`).
끄고 싶으면 `NO_AUTOSYNC=1 ./start.sh`.
자동 푸시에는 `config.json` 이나 `.env` 가 섞이면 중단하는 장치가 들어 있습니다.

---

## 5. 지금 열려 있는 일

이어받는 사람이 바로 집을 수 있게 적어 둡니다. (2026-10-06 기준)

1. **HUG 든든전세 마감일이 두 군데서 다릅니다.**
   목록 표는 `10.12`, 공고문 본문은 `신청접수 9.30 10:00 ~ 10.8 17:00` 입니다.
   지금 사이트는 목록 값(10.12)을 쓰고 있어, 더 이른 공고문 쪽으로 맞추는 게 안전합니다.
   `scrape.mjs` 의 `scrapeHug()` 가 목록 표에서 기간을 읽습니다.
   (10-14) 이 공고는 끝나 HUG 가 0건입니다. 다음 든든전세 공고가 올라오면 다시 확인하세요.

2. **구독자 메일이 동작하지 않습니다.**
   `SUPABASE_URL`·`SUPABASE_SERVICE_KEY` 시크릿이 없어서, 사이트에서 메일을 남긴 사람에게는
   알림이 가지 않습니다. 워크플로 로그에
   `Supabase 설정이 없어 구독자 목록은 건너뜁니다` 로 찍힙니다.
   고치는 법: Supabase 대시보드 → Project Settings → API Keys 의 **secret 키**(`sb_secret_…`)를
   `gh secret set SUPABASE_SERVICE_KEY` 로, 프로젝트 주소를 `SUPABASE_URL` 로 등록합니다.
   secret 키는 모든 행을 읽을 수 있으니 저장소·채팅에 붙이지 마세요.

3. **자치구가 안 적힌 공고가 있습니다.** (11-26 손봄)
   SH 게시판 목록에 구 정보가 없습니다. 지금은 제목의 동 이름(`normalize.mjs` 의 `PLACE_ALIAS`)으로 구를 채우고,
   그래도 없으면 «서울 여러 곳»으로 보여 주며 어느 구를 골라도 함께 나옵니다(메일 알림 규칙과 같음).
   새 동네 이름이 자주 보이면 `PLACE_ALIAS` 에 넣으세요. 낱말로도 쓰이는 이름은 «…동»으로 넣습니다.

4. **취득세·대출 계산기(`calc.html`, 계산은 `public/calc.js`)는 규제가 바뀌면 손봐야 합니다.**
   세율·감면·LTV·한도·스트레스 금리는 `calc.js` 맨 위 `RULES` 와 `POLICY` 에 모여 있습니다.
   지금 기준은 2026년 11월(6·27, 10·15 대책)입니다. 2027년 지방세 개편안(40세 미만 생애최초 300만 원,
   조정지역 일시적 2주택 처분기한 2년)은 국회 통과 뒤 반영하세요.

---

## 6. 되풀이된 함정

같은 데서 또 막히지 않도록, 실제로 겪은 것만 적습니다.

**0건을 "없다"로 읽지 마세요.** HUG 든든전세가 늘 0건이었는데, 그냥 열면
`view_Count=N` 이라 목록을 안 주는 페이지였습니다. 실제로는 418호가 접수 중이었습니다.
출처가 0건이면 반드시 **원본 페이지를 직접 열어** 비었는지 확인하세요. 소스 패널의
`원본 ↗` 링크가 그 용도입니다.

**청약홈은 장애일 때 오류 대신 `totalCount: 0` 을 줍니다.** 그래서 `health.mjs` 가
출처별로 "있던 게 사라졌는지"를 봅니다. 건수 합계만 보면 다른 출처가 늘어 가려집니다.

**캐시 키에 한글이 들어가면 뭉개집니다.** 파일명 치환으로 `…:강서구` 와 `…:금천구` 가
같은 파일이 되어 서로의 데이터를 덮어썼습니다. 지금은 해시를 붙여 막아 뒀습니다.

**공고문 날짜 서식이 제각각입니다.** `‘26.9.9.`, `2026년 8월 11일`, `2026.08.20.~2026.08.26`,
공백이 지워져 붙어 버린 `26.09.1026.09.10~` 까지 나옵니다. 새 서식이 나오면
빌드가 `접수기간을 못 읽은 모집공고 N건` 으로 알려 주고 제목·링크를 로그에 남깁니다.

**반대로, 0건이 정말 "끝났다"일 때도 있습니다.** HUG 든든전세가 마감되어 비었는데
빌드가 「상류 장애」로 읽고 마감된 14건을 이틀 넘게 계속 냈습니다. 지금은 접수가 끝난
공고는 이어 붙이지 않고, 처음 이어 붙인 시각(`staleFrom`)을 지켜 7일이 지나면 놓습니다
(`health.mjs` 의 `carryable()`).

**사이트는 Cloudflare Pages(`nadocheongyak.pages.dev`)에서 나갑니다.** 저장소는 비공개이고 GitHub Pages 는 쓰지 않습니다. 배포는 `refresh.yml` 의 마지막 단계(wrangler)가 하고, 정기 갱신은 공고 내용이 바뀐 때만 올립니다(무료 배포 한도). `ads.txt` 는 `docs/` 맨 앞에 있어 새 주소에서도 그대로 서빙됩니다.옛 링크를 넘겨 주는 `docs/seoul-cheongyak/` 는 `build.mjs` 가 만듭니다. 전체 빌드가 `docs/` 를 지우니 거기에 직접 넣은 파일은 사라집니다.

**경기는 호출 한도 때문에 최근 120일 공고만 받습니다.** 공고마다 상세 API를 여러 번 부르고 CI 에는 캐시가 없습니다. 접수 중인 공고는 기간과 상관없이 남깁니다 (`collect.mjs` 의 `GYEONGGI_LOOKBACK_DAYS`). 지역과 예치금 점검은 `node test-region.mjs` 입니다.

**구독자의 기본 지역은 서울입니다.** `관심지역` 값이 없으면 경기 메일을 보내지 않습니다. 이 값을 빼면 경기 공고 전체가 새 공고 메일로 나갑니다.

**화면 조각 하나가 전체를 죽일 수 있습니다.** 공고 한 건에서 `analyze()` 가 터져 목록이
통째로 빈 적이 있습니다. 지금은 실패한 건만 「표시 오류」로 두고 나머지는 삽니다.

**방금 만든 빌드가 늘 최신은 아닙니다.** 워크플로가 푸시 충돌 때 `docs/` 를 자기 빌드로
통째로 덮어써, 더 옛 커밋에서 시작한 실행이 새 테마 파일을 지우고 `styles.css` 를 되돌린
적이 있습니다(`aa9a302`). 지금은 재시도 때 origin/main 의 `public/` 으로
`node build.mjs --assets` 를 다시 돌리고, 이 실행에서는 새로 받은 `docs/data/` 만 가져옵니다.
`?v=` 해시도 내용에서 나오므로, 화면 파일은 한쪽 빌드로 통째로 맞추고 합치지 마세요.

---

## 7. 건강 상태 확인

이어받은 뒤 제대로 돌아가는지 한 번에 보려면:

```bash
curl -s https://nadocheongyak.pages.dev/data/listings.json | node -e '
const d=JSON.parse(require("fs").readFileSync(0,"utf8"));
console.log("공고", d.listings.length, "건 |", new Date(d.builtAt).toLocaleString("ko-KR"));
console.log("출처 정상", (d.sources||[]).filter(s=>s.state==="ok").length+"/"+(d.sources||[]).length);
console.log("진단", JSON.stringify(d.health?.issues||[]));'
```

정상이면 공고 300건 내외, 출처 9/9, 진단 `[]` 입니다.
사이트 상단에 **「갱신이 밀리고 있습니다」**가 뜨면 Actions 가 멈춘 것이니
저장소 Actions 탭에서 `청약 데이터 갱신` 을 열어 `Run workflow` 를 눌러 보세요.


## 카카오톡 알림 (나와의 채팅) — 2026-11-28 추가

메일 알림과 나란히, 새 공고를 각자의 카카오톡 «나와의 채팅»으로 보낸다. 사업자등록 없이 무료로 쓰는
카카오 '나에게 보내기' API라서, 받는 사람이 카카오 로그인 + «카카오톡 메시지 전송» 동의를 한 경우에만 간다.

- 화면: 새 공고 알림 설정 → «카카오톡» 체크 → 저장 → 카카오 동의 화면 → 돌아오면 리프레시 토큰을 계정(profiles.kakao_refresh)에 저장 (`public/sync.js`)
- 발송: `notify.mjs` 가 사람별 `notify/kakao-outbox.json` 을 만들고, `send-kakao.mjs` 가 토큰을 갱신해 보낸다.
  문구는 `kakao.mjs` (1건이면 텍스트형, 2건 이상이면 3건까지 리스트형 + «N건 더 보기»)
- 토큰이 끊기면(연결 해제·두 달 미사용) 그 사람의 카카오톡 알림을 끈다. 다시 켜면 동의 화면이 뜬다.

처음 한 번 해야 할 일:
1. Supabase SQL Editor 에서 `supabase-schema.sql` 맨 아래 «카카오톡 알림» 세 줄을 Run
2. 카카오 developers → 내 애플리케이션 → 카카오 로그인 → 동의항목 → «카카오톡 메시지 전송(talk_message)»을 «선택 동의»로
3. 같은 앱 → 앱 설정 → 플랫폼 → Web 사이트 도메인에 `https://nadocheongyak.pages.dev` 가 있는지 (메시지 링크가 이 도메인이어야 열린다)
4. GitHub 저장소 Secrets 에 `KAKAO_REST_KEY`(앱 키 → REST API 키), 카카오 로그인 «Client Secret»을 켜 두었다면 `KAKAO_CLIENT_SECRET`
