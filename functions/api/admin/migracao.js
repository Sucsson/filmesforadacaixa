import { json, getUser, isAdmin, isAdminEmail, db, subActive, isFundador, contaDaAssinatura, migracaoMP } from '../../_lib.js';
// Painel (09/12/2026): quem ainda está na conta antiga do Mercado Pago (CPF) e, portanto, vê o aviso "Renove sua assinatura".
// Mesmas regras do /api/me: assinatura paga (authorized), acesso ativo, não é o dono, e a assinatura está na conta antiga.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const rows = ((await db(env, 'subscriptions?select=email,status,until,preapproval_id&order=until.desc.nullslast')) || [])
    .filter((r) => r.status === 'authorized' && subActive(r) && !isAdminEmail(r.email, env));
  const lista = await Promise.all(rows.map(async (r) => {
    const c = await contaDaAssinatura(env, r.preapproval_id).catch((e) => ({ conta: 'erro', motivo: String(e).slice(0, 120) }));
    return { email: r.email, ate: r.until, fundador: await isFundador(env, r.email).catch(() => false), ...c, aviso: migracaoMP(env) && c.conta === 'antiga' };
  }));
  return json({ ligada: migracaoMP(env), lista });
};
