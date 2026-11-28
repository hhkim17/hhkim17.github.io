#!/usr/bin/env node
// notify/kakao-outbox.json 에 준비된 카카오톡 알림을 '나와의 채팅'으로 보낸다.
//   KAKAO_REST_KEY (카카오 앱 REST API 키) · KAKAO_CLIENT_SECRET (카카오 로그인 보안을 켰을 때만)
//   SUPABASE_URL · SUPABASE_SERVICE_KEY (바뀐 토큰을 저장하고, 끊긴 사람은 알림을 끈다)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUTBOX = path.join(ROOT, 'notify', 'kakao-outbox.json');
if (!fs.existsSync(OUTBOX)) { console.log('보낼 카카오톡이 없습니다.'); process.exit(0); }

const REST = (process.env.KAKAO_REST_KEY || '').trim();
const SECRET = (process.env.KAKAO_CLIENT_SECRET || '').trim();
if (!REST) { console.log('::warning::KAKAO_REST_KEY 가 없어 카카오톡 발송을 건너뜁니다.'); process.exit(0); }
const SB = process.env.SUPABASE_URL, SBKEY = process.env.SUPABASE_SERVICE_KEY;

// 공개 저장소라 Actions 로그를 누구나 읽는다 — 사람은 id 앞 4자로만 가리킨다
const who = (id) => `${String(id).slice(0, 4)}…`;

async function saveProfile(id, patch) {
  if (!SB || !SBKEY) return;
  const res = await fetch(`${SB}/rest/v1/profiles?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { apikey: SBKEY, ...(SBKEY.startsWith('eyJ') ? { Authorization: `Bearer ${SBKEY}` } : {}), 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) console.log(`::warning::${who(id)} 설정 저장 실패 HTTP ${res.status}`);
}

/** 리프레시 토큰 → 액세스 토큰. 리프레시 토큰은 만료 한 달 안쪽이면 새로 나온다 — 그때 저장한다 */
async function accessToken(p) {
  const body = new URLSearchParams({ grant_type: 'refresh_token', client_id: REST, refresh_token: p.refresh, ...(SECRET ? { client_secret: SECRET } : {}) });
  const res = await fetch('https://kauth.kakao.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' }, body });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    // invalid_grant: 사용자가 연결을 끊었거나 두 달 넘게 안 써서 만료 — 다시 동의할 때까지 끈다
    if (j.error === 'invalid_grant') await saveProfile(p.id, { notify_kakao: false, kakao_refresh: null });
    throw new Error(`토큰 갱신 실패 ${j.error || res.status}${j.error === 'invalid_grant' ? ' → 알림을 껐습니다 (다시 켜면 동의 화면이 뜹니다)' : ''}`);
  }
  if (j.refresh_token) await saveProfile(p.id, { kakao_refresh: j.refresh_token });
  return j.access_token;
}

const outbox = JSON.parse(fs.readFileSync(OUTBOX, 'utf8'));
let sent = 0;
for (const p of outbox) {
  try {
    const token = await accessToken(p);
    const res = await fetch('https://kapi.kakao.com/v2/api/talk/memo/default/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
      body: new URLSearchParams({ template_object: JSON.stringify(p.template) }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || j.result_code !== 0) {
      // -402: talk_message 동의가 없다 (동의를 철회했거나 동의 없이 로그인한 토큰)
      if (j.code === -402) await saveProfile(p.id, { notify_kakao: false });
      throw new Error(`발송 실패 ${j.code ?? res.status} ${j.msg || ''}`);
    }
    console.log(`보냄: ${who(p.id)} (${p.count}건)`);
    sent++;
  } catch (e) {
    console.log(`::warning::${who(p.id)} ${e.message}`);
  }
}
console.log(`카카오톡 ${sent}/${outbox.length}건 발송 완료`);
