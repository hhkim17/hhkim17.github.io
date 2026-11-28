// Supabase 로그인 · 기기 간 동기화
// 여기 담긴 키는 Supabase가 "공개용"으로 발급한 publishable 키다. 브라우저에 노출되는 것이
// 정상이며, 실제 접근 통제는 테이블의 RLS(행 수준 보안)가 한다.

export const SUPABASE = {
  url: 'https://qihmovkyudfwvdjraagm.supabase.co',
  key: 'sb_publishable_lk5IKQZP2wCvmTohkwAMww_2qw82Tzf',
};

const CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';

let client = null;
let currentUser = null;

const loadScript = (src) => new Promise((res, rej) => {
  const s = document.createElement('script');
  s.src = src; s.onload = res; s.onerror = () => rej(new Error('supabase-js를 불러오지 못했습니다'));
  document.head.appendChild(s);
});

let providers = null;   // 켜져 있는 외부 로그인 제공자
let reachable = null;   // 백엔드에 닿는지 (null=아직 모름, false=응답 없음)

export const user = () => currentUser;
export const hasProvider = (name) => !providers || providers.includes(name);
/** Supabase 프로젝트가 살아 있는지. 무료 플랜은 오래 쉬면 자동으로 멈춘다. */
export const isReachable = () => reachable;

/** 어떤 로그인 방식이 켜져 있는지 미리 확인한다 (안 켜진 버튼으로 보내지 않기 위해) */
async function loadProviders() {
  try {
    const res = await fetch(`${SUPABASE.url}/auth/v1/settings`, { headers: { apikey: SUPABASE.key } });
    const d = await res.json();
    providers = Object.entries(d.external || {}).filter(([, on]) => on).map(([k]) => k);
    reachable = true;
  } catch {
    // 호스트 이름조차 풀리지 않으면(프로젝트 일시정지) 여기로 온다
    providers = null;
    reachable = false;
  }
  return providers;
}
export const enabled = () => !!SUPABASE.url && !!SUPABASE.key;

// 확인은 supabase-js(CDN) 없이도 되는 일이라, 모듈을 읽는 즉시 시작한다.
// initAuth 안에서 하면 CDN 로딩을 기다리느라 로그인 창이 먼저 열려 버렸다.
const probe = loadProviders();
/** 백엔드 확인이 끝나기를 기다린다 */
export const whenProbed = () => probe;

/** 로그인 상태가 바뀔 때마다 onChange(user)를 부른다 */
export async function initAuth(onChange) {
  if (!enabled()) return null;
  try {
    if (!window.supabase) await loadScript(CDN);
    client = window.supabase.createClient(SUPABASE.url, SUPABASE.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    await probe;
    const { data } = await client.auth.getSession();
    currentUser = data.session?.user ?? null;
    await keepKakaoToken(data.session);
    client.auth.onAuthStateChange((_e, session) => {
      currentUser = session?.user ?? null;
      keepKakaoToken(session);
      onChange?.(currentUser);
    });
    onChange?.(currentUser);
    return currentUser;
  } catch (e) {
    if (reachable === null) reachable = false;
    console.warn('로그인 기능을 켜지 못했습니다:', e.message);
    return null;
  }
}

export async function signInWithKakao() {
  if (providers && !providers.includes('kakao')) {
    throw new Error('카카오 로그인이 아직 켜져 있지 않습니다.');
  }
  // Supabase는 카카오에 account_email·profile_image·profile_nickname을 기본으로 요청한다.
  // 이메일 동의항목은 카카오 비즈앱 심사를 통과해야 열려서, 그 전에는 KOE205가 난다.
  // options.scopes는 기본값에 덧붙기만 하므로, queryParams로 scope를 직접 넘겨 통째로 바꾼다.
  // (알림용 이메일은 앱에서 따로 입력받는다)
  const { error } = await client.auth.signInWithOAuth({
    provider: 'kakao',
    options: {
      redirectTo: location.href.split('#')[0],
      queryParams: { scope: 'profile_nickname' },
    },
  });
  if (error) throw new Error(error.message);
}

// ── 카카오톡 알림 (나와의 채팅) ─────────────────────────────────────
// 카카오 '나에게 보내기'는 그 사람의 토큰으로만 보낼 수 있다. 카카오톡 알림을 켤 때 카카오 동의 화면
// (카카오톡 메시지 전송)을 한 번 거치고, 돌아올 때 세션에 실린 리프레시 토큰을 계정에 맡긴다.
// 서버(send-kakao.mjs)가 그 토큰으로 발송하고, 토큰이 바뀌면 새 값으로 덮어쓴다.
const KAKAO_PENDING = 'cheongyak.kakaoTalkPending';
let kakaoJustConnected = false;
/** 카카오톡 알림 동의 화면으로 보낸다 (페이지를 떠난다) */
export async function connectKakaoTalk() {
  localStorage.setItem(KAKAO_PENDING, '1');
  const { error } = await client.auth.signInWithOAuth({
    provider: 'kakao',
    options: { redirectTo: location.href.split('#')[0], queryParams: { scope: 'profile_nickname,talk_message' } },
  });
  if (error) { localStorage.removeItem(KAKAO_PENDING); throw new Error(error.message); }
}
/** 동의하고 막 돌아왔으면 true (한 번만) — 화면이 «켰어요»를 알린다 */
export const kakaoConnected = () => { const v = kakaoJustConnected; kakaoJustConnected = false; return v; };
async function keepKakaoToken(session) {
  const token = session?.provider_refresh_token;
  if (!token || !localStorage.getItem(KAKAO_PENDING) || !session.user) return;
  localStorage.removeItem(KAKAO_PENDING);
  const { error } = await client.from('profiles').upsert({ id: session.user.id, notify_kakao: true, kakao_refresh: token });
  if (error) console.warn('카카오톡 알림 저장 실패:', error.message);
  else kakaoJustConnected = true;
}

/** 카카오 로그인은 이메일을 주지 않는다 — 표시용 이름을 만들어 준다 */
export function displayName() {
  if (!currentUser) return '';
  const m = currentUser.user_metadata || {};
  return m.name || m.nickname || m.preferred_username || currentUser.email || '내 계정';
}

export async function signOut() {
  const { error } = (await client?.auth.signOut()) ?? {};
  if (error) throw new Error(error.message);
}

/** 회원 탈퇴 — 카카오 연결을 끊고 서버의 본인 계정과 설정을 지운다. 되돌릴 수 없다. 카카오 연결을 못 끊었으면 false */
export async function deleteAccount() {
  const { data, error: fnError } = await client.functions.invoke('withdraw', { method: 'POST' });
  if (fnError) {   // 서버 기능이 안 되면 계정이라도 지운다
    const { error } = await client.rpc('delete_my_account');
    if (error) throw new Error(error.message);
  }
  await client.auth.signOut({ scope: 'local' });   // 계정이 이미 없으니 이 기기의 세션만 정리한다
  return !fnError && data?.unlinked !== false;
}

/** 달력 구독 주소. reset 이면 새 주소를 만들고 예전 주소는 막힌다 */
export async function calendarUrl(reset = false) {
  if (!client || !currentUser) return null;
  const { data, error } = await client.rpc('calendar_token', { reset });
  if (error) throw new Error(error.message);
  return `${SUPABASE.url}/functions/v1/calendar?t=${data}`;
}

// 카카오톡 알림 칸(notify_kakao·kakao_refresh)은 SQL 을 한 번 더 돌려야 생긴다.
// 그 전에도 로그인·동기화가 멈추지 않게, 칸이 없다는 오류면 예전 칸만으로 다시 한다.
const noKakaoCols = (e) => /notify_kakao|kakao_refresh/.test(e?.message || '') && /column|schema cache/i.test(e?.message || '');
let kakaoCols = true;
export const kakaoAvailable = () => kakaoCols;

/** 내 설정을 서버에서 가져온다 (없으면 null) */
export async function pull() {
  if (!client || !currentUser) return null;
  const cols = 'profile, scraps, watch, notify_email, email, updated_at';
  let { data, error } = await client.from('profiles').select(kakaoCols ? `${cols}, notify_kakao, kakao_refresh` : cols).eq('id', currentUser.id).maybeSingle();
  if (error && noKakaoCols(error)) {
    kakaoCols = false;
    ({ data, error } = await client.from('profiles').select(cols).eq('id', currentUser.id).maybeSingle());
  }
  if (error) throw new Error(error.message);
  if (data) { data.kakao_ready = !!data.kakao_refresh; delete data.kakao_refresh; }   // 토큰 자체는 화면에 둘 일이 없다
  return data;
}

/** 내 설정을 서버에 저장한다 */
export async function push({ profile, scraps, watch, notifyEmail, notifyKakao, email }) {
  if (!client || !currentUser) return;
  const row = {
    id: currentUser.id,
    email: currentUser.email || email || null,
    profile, scraps, watch,
    notify_email: !!notifyEmail,
    updated_at: new Date().toISOString(),
  };
  // 카카오톡 알림을 끄면 맡겨 둔 토큰도 지운다 (다시 켤 때 동의 화면을 한 번 더 거친다)
  const kakao = { notify_kakao: !!notifyKakao, ...(notifyKakao ? {} : { kakao_refresh: null }) };
  let { error } = await client.from('profiles').upsert(kakaoCols ? { ...row, ...kakao } : row);
  if (error && noKakaoCols(error)) { kakaoCols = false; ({ error } = await client.from('profiles').upsert(row)); }
  if (error) throw new Error(error.message);
}
