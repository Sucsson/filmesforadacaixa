import { json, getUser, isAdmin, rpc, lower } from '../../_lib.js';
// Painel do dono: dar perguntas do chat de presente (ex.: compensar uma falha).
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const { email, qty } = await request.json().catch(() => ({}));
  const e = lower(email), n = Math.floor(Number(qty));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return json({ error: 'e-mail inválido' }, 400);
  if (!(n >= 1 && n <= 100)) return json({ error: 'quantidade de 1 a 100' }, 400);
  const balance = await rpc(env, 'add_chat_credits', { p_email: e, p_qty: n });
  return json({ ok: true, balance });
};
