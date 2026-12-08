import { json, getUser, isAdmin, isAdminEmail, db, upsertSub, getSub, lower } from '../../_lib.js';
// Painel do dono: lista as assinaturas e permite liberar dias manualmente
// (por exemplo, para quem assinou pelo Pix antes da mudança).
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const rows = await db(env, 'subscriptions?select=*&order=until.desc.nullslast');
  // owner: conta do dono/desenvolvedor (testes). Os indicadores do Painel não a contam, como já acontece em Leads.
  return json((rows || []).map((r) => (isAdminEmail(r.email, env) ? { ...r, owner: true } : r)));
};
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const { email, until, note } = await request.json();
  const e = lower(email);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return json({ error: 'e-mail inválido' }, 400);
  const t = new Date(until);
  if (isNaN(t)) return json({ error: 'data inválida' }, 400);
  const prev = await getSub(env, e);
  await upsertSub(env, {
    email: e,
    user_id: prev ? prev.user_id : null,
    preapproval_id: prev ? prev.preapproval_id : null,
    status: prev && prev.status === 'authorized' ? prev.status : 'manual',
    until: t.toISOString(),
    note: note ?? (prev ? prev.note : null),
  });
  return json({ ok: true });
};
