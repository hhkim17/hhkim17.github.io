// 자가 점검: node test-withdraw.mjs — 탈퇴 서버 기능이 카카오 연결을 끊고 본인 계정만 지우는지
import assert from 'node:assert';
let handle;
const env = { SUPABASE_URL: 'https://db', KAKAO_ADMIN_KEY: 'test-admin' };
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handle = h; } };
console.error = () => {};
await import('./supabase/functions/withdraw/index.ts');

async function run({ token = 'me', identities = [{ provider: 'kakao', id: '777' }], kakao = [200, { id: 777 }], del = 204, method = 'POST' } = {}) {
  const calls = [];
  globalThis.fetch = async (u, o = {}) => {
    calls.push([String(u), o]);
    if (u.endsWith('/auth/v1/user')) return o.headers.Authorization === 'Bearer me' ? Response.json({ id: 'u1', identities, user_metadata: { provider_id: '999' } }) : new Response('', { status: 401 });
    if (u.includes('kapi.kakao.com')) { if (kakao === 'down') throw new Error('timeout'); return Response.json(kakao[1], { status: kakao[0] }); }
    return new Response(null, { status: del });
  };
  const res = await handle(new Request('https://fn/withdraw', { method, headers: token ? { authorization: `Bearer ${token}`, apikey: 'pub' } : {} }));
  return { status: res.status, body: await res.json().catch(() => null), calls, cors: res.headers.get('access-control-allow-origin') };
}
const hit = (r, s) => r.calls.find(([u]) => u.includes(s));

let r = await run();
assert.deepStrictEqual([r.status, r.body], [200, { unlinked: true }]);
assert.strictEqual(String(hit(r, 'kapi')[1].body), 'target_id_type=user_id&target_id=777');   // 본인이 고칠 수 있는 user_metadata 는 쓰지 않는다
assert.strictEqual(hit(r, 'kapi')[1].headers.Authorization, 'KakaoAK test-admin');
assert.strictEqual(hit(r, 'delete_my_account')[1].headers.Authorization, 'Bearer me');         // 본인 토큰으로 지운다
assert.strictEqual(r.cors, 'https://nadocheongyak.pages.dev');

r = await run({ token: 'stranger' });                                  // 로그인하지 않았으면 아무것도 하지 않는다
assert.ok(r.status === 401 && !hit(r, 'kapi') && !hit(r, 'delete'));
r = await run({ identities: [{ provider: 'email', id: 'x' }] });        // 카카오 계정이 아니면 탈퇴만
assert.ok(r.body.unlinked === null && !hit(r, 'kapi') && hit(r, 'delete'));
assert.strictEqual((await run({ kakao: [400, { code: -101 }] })).body.unlinked, true);          // 이미 끊긴 회원
for (const kakao of [[401, { code: -401 }], 'down']) {                  // 카카오가 실패해도 탈퇴는 된다
  r = await run({ kakao });
  assert.ok(r.status === 200 && r.body.unlinked === false && hit(r, 'delete'));
}
delete env.KAKAO_ADMIN_KEY;
r = await run();
assert.ok(r.status === 200 && r.body.unlinked === false && !hit(r, 'kapi'));
assert.strictEqual((await run({ del: 500 })).status, 502);
assert.strictEqual((await run({ method: 'OPTIONS' })).status, 204);
assert.strictEqual((await run({ method: 'GET' })).status, 405);
console.log('탈퇴 통과');
