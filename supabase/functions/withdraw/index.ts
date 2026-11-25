// 회원 탈퇴 — 카카오 연결을 끊고 본인 계정을 지운다.
//   POST /functions/v1/withdraw   (로그인한 사람의 Authorization 헤더)
// Supabase 대시보드 → Edge Functions 에 이 파일 그대로 올리고, JWT 검증은 끈다(아래에서 직접 확인한다).
// 함수 비밀값 KAKAO_ADMIN_KEY 에 카카오 앱의 어드민 키를 넣는다.
// 카카오 연결을 못 끊어도 탈퇴는 막지 않는다 — 결과(unlinked)를 돌려주면 화면이 직접 끊는 방법을 알린다.

const SITE = globalThis.Deno?.env.get('SITE_URL') ?? 'https://nadocheongyak.pages.dev';
const CORS = {
  'Access-Control-Allow-Origin': SITE,
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });

/** 카카오 연결을 끊는다. 이미 끊긴 회원(-101)도 끊긴 것으로 본다 */
async function unlinkKakao(kakaoId) {
  const key = Deno.env.get('KAKAO_ADMIN_KEY');
  if (!key) { console.error('KAKAO_ADMIN_KEY 가 없습니다'); return false; }
  try {
    const res = await fetch('https://kapi.kakao.com/v1/user/unlink', {
      method: 'POST',
      headers: { Authorization: `KakaoAK ${key}`, 'content-type': 'application/x-www-form-urlencoded;charset=utf-8' },
      body: new URLSearchParams({ target_id_type: 'user_id', target_id: kakaoId }),
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) return true;
    const code = (await res.json().catch(() => ({}))).code;
    if (code === -101) return true;
    console.error('카카오 연결 끊기 실패', res.status, code);
  } catch (e) { console.error('카카오 연결 끊기 실패', e.message); }
  return false;
}

async function handle(req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const auth = req.headers.get('authorization') ?? '';
  const headers = { apikey: req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY'), Authorization: auth };

  // 토큰의 주인을 서버에 물어본다. 카카오 회원번호는 본인이 고칠 수 없는 identities 에서만 읽는다
  const who = await fetch(`${url}/auth/v1/user`, { headers });
  if (!who.ok) return json({ error: 'not authenticated' }, 401);
  const user = await who.json();
  const kakao = (user.identities ?? []).find((i) => i.provider === 'kakao');
  const unlinked = kakao ? await unlinkKakao(String(kakao.id)) : null;   // null — 카카오 계정이 아니다

  // 본인 토큰으로 부르므로 본인 계정만 지워진다
  const del = await fetch(`${url}/rest/v1/rpc/delete_my_account`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: '{}' });
  if (!del.ok) { console.error('계정 삭제 실패', del.status); return json({ error: 'delete failed', unlinked }, 502); }
  return json({ unlinked });
}

if (globalThis.Deno) Deno.serve(handle);
