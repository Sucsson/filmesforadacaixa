import { json, getUser, getAuthUser, setAppMeta, sha256Hex } from '../_lib.js';
// Confirmação de e-mail de uma conta criada pela assinatura sem login.
// Só quem abriu o e-mail tem o código (v). Ao confirmar: derruba todas as OUTRAS sessões da conta
// (inclusive a de quem pagou digitando o e-mail de outra pessoa) e tira a marca de "não confirmado".
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const { v } = await request.json().catch(() => ({}));
  const u = await getAuthUser(env, user.id);
  const am = (u && u.app_metadata) || {};
  if (!am.claim_unverified) return json({ ok: true, already: true });
  if (!v || (await sha256Hex(String(v))) !== am.claim_nonce) return json({ error: 'codigo' }, 403);
  const token = (request.headers.get('authorization') || '').slice(7);
  await fetch(`${env.SUPABASE_URL}/auth/v1/logout?scope=others`, { method: 'POST', headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}` } }).catch(() => {});
  await setAppMeta(env, user.id, { claim_unverified: null, claim_nonce: null });
  return json({ ok: true });
};
