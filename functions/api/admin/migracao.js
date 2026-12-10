import { json, getUser, isAdmin, isAdminEmail, db, mp, lower, subActive, isFundador, contaDaAssinatura, migracaoMP, planoDoPreapproval, magicLink, MAIL_FROM_PADRAO } from '../../_lib.js';
import { emailLembrete, textoLembrete, ASSUNTO } from '../../_lembrete.js';
// Painel (09/12/2026): quem ainda está na conta antiga do Mercado Pago (CPF) e, portanto, vê o aviso "Renove sua assinatura".
// Mesmas regras do /api/me: assinatura paga (authorized), acesso ativo, não é o dono, e a assinatura está na conta antiga.
// Também mostra quem JÁ renovou na conta do CNPJ (pedido do André: acompanhar os fundadores), inclusive quem renovou e ainda
// está no período sem cobrança ("teste grátis" no Mercado Pago) até a data em que a antiga renovaria.
const resumo = (p) => {
  if (!p) return null;
  const pl = planoDoPreapproval(p), ar = p.auto_recurring || {};
  return { id: p.id, status: p.status, plano: pl.plano, valor: pl.valor, primeira: ar.start_date || null, proxima: p.next_payment_date || null };
};
async function situacao(env) {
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
  // Lembretes por e-mail já enviados (10/12/2026): último envio por pessoa.
  const lem = (await db(env, 'events?kind=eq.lembrete_migracao&select=detail,created_at&order=created_at.desc&limit=500').catch(() => [])) || [];
  const ultimo = {}; for (const e of lem) { const em = lower(String(e.detail || '').split('|')[0]); if (em && !ultimo[em]) ultimo[em] = e.created_at; }
  for (const x of lista) x.lembrete = ultimo[lower(x.email)] || null;
  return { ligada: migracaoMP(env), fundadores, lista };
}
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  return json(await situacao(env));
};
// POST { acao: 'previa' | 'enviar' }: lembrete por e-mail para quem ainda vê o aviso (assinatura ativa na conta antiga e sem renovação concluída).
// Um e-mail por pessoa (ninguém vê o endereço de ninguém). 'enviar' pula quem recebeu nos últimos 3 dias.
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  let b = {}; try { b = await request.json(); } catch (e) {}
  const S = await situacao(env);
  if (!S.ligada) return json({ error: 'desligada', msg: 'Migração desligada: ninguém está na conta antiga.' }, 400);
  const alvo = S.lista.filter((x) => x.aviso && x.situacao !== 'renovou_sem_registro');
  const recente = (x) => x.lembrete && Date.now() - Date.parse(x.lembrete) < 3 * 864e5;
  const exemplo = alvo.find((x) => x.fundador) || alvo[0] || { fundador: true, ate: null };
  if (b.acao !== 'enviar') return json({ assunto: ASSUNTO, texto: textoLembrete(exemplo), para: alvo.map((x) => ({ email: x.email, fundador: x.fundador, ate: x.ate, lembrete: x.lembrete, pula: !!recente(x) })) });
  if (!env.RESEND_API_KEY) return json({ error: 'email', msg: 'Falta RESEND_API_KEY no Cloudflare.' }, 400);
  const site = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
  const res = [];
  for (const x of alvo) {
    if (recente(x)) { res.push({ email: x.email, ok: false, motivo: 'já recebeu nos últimos 3 dias' }); continue; }
    const link = (await magicLink(env, x.email, site, '/?renovar=1')) || site + '/?renovar=1';
    const m = emailLembrete({ fundador: x.fundador, ate: x.ate, link });
    let ok = false, motivo = '';
    try {
      const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: env.MAIL_FROM || MAIL_FROM_PADRAO, reply_to: env.MAIL_REPLY_TO || 'contato@pipocacomfeijao.com.br', to: [x.email], subject: m.subject, html: m.html, text: m.text }) });
      ok = r.ok; if (!ok) motivo = 'e-mail recusado (' + r.status + ')';
    } catch (e) { motivo = 'falha ao enviar'; }
    if (ok) await db(env, 'events', { method: 'POST', body: [{ kind: 'lembrete_migracao', level: 'info', detail: lower(x.email) + '|' + (x.fundador ? 'fundador' : 'assinante') }] }).catch(() => {});
    res.push({ email: x.email, ok, motivo });
  }
  return json({ ok: true, enviados: res.filter((r) => r.ok).length, res });
};
