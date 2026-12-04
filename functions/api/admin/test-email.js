import { json, getUser, isAdmin, sendWelcome } from '../../_lib.js';
// Painel do dono: manda o e-mail de boas-vindas para o próprio dono, para conferir como chega.
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  if (!env.RESEND_API_KEY) return json({ error: 'RESEND_API_KEY não configurada' });
  const ok = await sendWelcome(env, user.email);
  return json(ok ? { ok: true, to: user.email } : { error: 'o Resend recusou o envio' });
};
