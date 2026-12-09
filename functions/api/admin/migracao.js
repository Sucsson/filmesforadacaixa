import { json, getUser, isAdmin, isAdminEmail, db, mp, lower, subActive, isFundador, contaDaAssinatura, migracaoMP, planoDoPreapproval } from '../../_lib.js';
// Painel (09/12/2026): quem ainda está na conta antiga do Mercado Pago (CPF) e, portanto, vê o aviso "Renove sua assinatura".
// Mesmas regras do /api/me: assinatura paga (authorized), acesso ativo, não é o dono, e a assinatura está na conta antiga.
// Também mostra quem JÁ renovou na conta do CNPJ (pedido do André: acompanhar os fundadores), inclusive quem renovou e ainda
// está no período sem cobrança ("teste grátis" no Mercado Pago) até a data em que a antiga renovaria.
const resumo = (p) => {
  if (!p) return null;
  const pl = planoDoPreapproval(p), ar = p.auto_recurring || {};
  return { id: p.id, status: p.status, plano: pl.plano, valor: pl.valor, primeira: ar.start_date || null, proxima: p.next_payment_date || null };
};
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const rows = ((await db(env, 'subscriptions?select=email,status,until,preapproval_id&order=until.desc.nullslast')) || [])
    .filter((r) => r.status === 'authorized' && subActive(r) && !isAdminEmail(r.email, env));
  // Checkouts de renovação abertos pelo botão "Renove sua assinatura" (functions/api/subscribe.js): "email|preapproval|plano".
  const evs = (await db(env, 'events?kind=eq.checkout_migracao&select=detail').catch(() => [])) || [];
  const checkouts = {};
  for (const e of evs) { const [em, id] = String(e.detail || '').split('|'); if (em && id) (checkouts[lower(em)] ||= []).push(id); }
  const lista = await Promise.all(rows.map(async (r) => {
    const c = await contaDaAssinatura(env, r.preapproval_id).catch((e) => ({ conta: 'erro', motivo: String(e).slice(0, 120) }));
    const fundador = await isFundador(env, r.email).catch(() => false);
    let renovacao = null, situacao = c.conta === 'nova' ? 'renovou' : c.conta === 'antiga' ? 'nao_renovou' : 'erro';
    if (c.conta === 'nova') {
      renovacao = resumo(await mp(env, `/preapproval/${encodeURIComponent(r.preapproval_id)}`).catch(() => null));
    } else if (c.conta === 'antiga') {
      // O site ainda registra a assinatura antiga: confere se a pessoa abriu (ou concluiu) a renovação na conta nova.
      const ps = (await Promise.all((checkouts[lower(r.email)] || []).map((id) => mp(env, `/preapproval/${encodeURIComponent(id)}`).catch(() => null)))).filter(Boolean);
      const aut = ps.find((p) => p.status === 'authorized'), pend = ps.find((p) => p.status === 'pending');
      if (aut) { situacao = 'renovou_sem_registro'; renovacao = resumo(aut); }
      else if (pend) { situacao = 'checkout_aberto'; renovacao = resumo(pend); }
    }
    return { email: r.email, ate: r.until, fundador, ...c, situacao, renovacao, aviso: migracaoMP(env) && c.conta === 'antiga' && situacao !== 'renovou_sem_registro' };
  }));
  const F = lista.filter((x) => x.fundador);
  const fundadores = { total: F.length, renovaram: F.filter((x) => x.situacao === 'renovou' || x.situacao === 'renovou_sem_registro').length };
  return json({ ligada: migracaoMP(env), fundadores, lista });
};
