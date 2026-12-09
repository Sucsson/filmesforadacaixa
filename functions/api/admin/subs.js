import { json, getUser, isAdmin, isAdminEmail, db, upsertSub, getSub, lower } from '../../_lib.js';
import { logCourtesy } from '../../_analitica.js';
// Painel do dono: lista as assinaturas, libera dias manualmente (cortesia), edita a data e retira o acesso de uma cortesia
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
  const { email, until, note, reason, retirar } = await request.json();
  const e = lower(email);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return json({ error: 'e-mail inválido' }, 400);
  // Retirar acesso de uma CORTESIA: o acesso acaba agora e a conta volta a ser grátis. Assinatura paga não é mexida aqui
  // (cancelamento de quem paga é no Mercado Pago). O histórico e o registro da cortesia ficam guardados.
  if (retirar) {
    const prev = await getSub(env, e);
    if (!prev || prev.status !== 'manual') return json({ error: prev && prev.status === 'authorized' ? 'é uma assinatura paga (cancele no Mercado Pago)' : 'não há cortesia para este e-mail' }, 400);
    // 1 minuto no passado: o acesso já acabou para o servidor e para qualquer relógio levemente adiantado ou atrasado.
    const now = new Date(Date.now() - 60e3).toISOString();
    await upsertSub(env, { email: e, user_id: prev.user_id, preapproval_id: prev.preapproval_id, status: 'manual', until: now, note: prev.note },
      { prev, source: 'painel', reason: 'cortesia retirada pelo dono', actor: user.email });
    await db(env, `courtesies?email=eq.${encodeURIComponent(e)}&until=gt.${now}`, { method: 'PATCH', body: { until: now } }).catch(() => {});
    return json({ ok: true, retirado: true });
  }
  const t = new Date(until);
  if (isNaN(t)) return json({ error: 'data inválida' }, 400);
  // Motivo da cortesia (Fase 2 do painel): guardado com data e responsável em courtesies; também vai na observação.
  const why = String(reason ?? note ?? '').trim().slice(0, 200) || null;
  const prev = await getSub(env, e);
  const status = prev && prev.status === 'authorized' ? prev.status : 'manual';
  await upsertSub(env, {
    email: e,
    user_id: prev ? prev.user_id : null,
    preapproval_id: prev ? prev.preapproval_id : null,
    status,
    until: t.toISOString(),
    note: why ?? (prev ? prev.note : null),
  }, { prev, source: 'painel', reason: status === 'manual' ? 'cortesia' + (why ? ': ' + why : '') : 'data de acesso estendida pelo dono' + (why ? ': ' + why : ''), actor: user.email });
  // Assinante pagante com data estendida não é cortesia nova (só vai para o histórico).
  if (status === 'manual') await logCourtesy(env, { email: e, actor: user.email, reason: why, until: t.toISOString(), prev });
  return json({ ok: true });
};
