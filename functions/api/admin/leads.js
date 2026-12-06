import { json, getUser, isAdmin, db, lower, mp } from '../../_lib.js';

const DETAIL = {
  cc_rejected_insufficient_amount: 'saldo ou limite insuficiente', cc_rejected_bad_filled_security_code: 'código de segurança errado',
  cc_rejected_bad_filled_date: 'validade do cartão errada', cc_rejected_bad_filled_card_number: 'número do cartão errado',
  cc_rejected_bad_filled_other: 'dados do cartão errados', cc_rejected_high_risk: 'recusado pela segurança do Mercado Pago',
  cc_rejected_call_for_authorize: 'o banco pediu autorização', cc_rejected_card_disabled: 'cartão desativado',
  cc_rejected_max_attempts: 'muitas tentativas', cc_rejected_duplicated_payment: 'pagamento duplicado',
  cc_rejected_blacklist: 'cartão bloqueado', cc_rejected_other_reason: 'recusado pelo banco',
};
const d = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '');

// Explica, a partir do histórico no Mercado Pago, por que uma assinatura não está ativa.
async function why(env, pre, status) {
  try {
    const [p, ap] = await Promise.all([
      mp(env, `/preapproval/${pre}`),
      mp(env, `/authorized_payments/search?preapproval_id=${encodeURIComponent(pre)}`).catch(() => ({ results: [] })),
    ]);
    const list = (ap && ap.results) || [];
    const paid = list.filter((a) => (a.payment && a.payment.status) === 'approved' || a.status === 'processed').length;
    const rej = list.filter((a) => (a.payment && a.payment.status) === 'rejected');
    const last = rej[0] && rej[0].payment && rej[0].payment.status_detail;
    const when = p.status === 'cancelled' || p.status === 'paused' ? ` em ${d(p.last_modified)}` : '';
    const st = { cancelled: 'cancelada', paused: 'pausada', pending: 'aguardando pagamento' }[p.status] || p.status;
    if (paid) return `pagou ${paid} ${paid === 1 ? 'mês' : 'meses'}${rej.length ? `, depois o cartão foi recusado (${DETAIL[last] || 'recusado'})` : ''}; ${st}${when}`;
    if (rej.length) return `nunca pagou: cartão recusado ${rej.length} ${rej.length === 1 ? 'vez' : 'vezes'} (${DETAIL[last] || last || 'recusado'}); ${st}${when}`;
    return `nunca chegou a pagar (abriu o pagamento e não concluiu); ${st}${when}`;
  } catch (e) { return status === 'manual' ? null : 'não consegui consultar no Mercado Pago'; }
}
// Painel do dono: todos os e-mails cadastrados no site (leads), com a situação de cada um.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const users = [];
  for (let page = 1; page <= 20; page++) {
    const r = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers: { apikey: env.SUPABASE_SERVICE_KEY } });
    if (!r.ok) return json({ error: 'auth', status: r.status }, 502);
    const j = await r.json();
    const list = j.users || [];
    users.push(...list);
    if (list.length < 1000) break;
  }
  const safe = (p) => db(env, p).catch(() => []);
  const [subs, spins, credits, chat, pix, abuse, picks] = await Promise.all([
    safe('subscriptions?select=email,status,until,preapproval_id'),
    safe('free_spins?select=email,welcome_left,last_free_week'),
    safe('credits?select=email,balance'),
    safe('chat_credits?select=email,balance'),
    safe('pix_orders?select=email,amount,credited,status'),
    safe('events?kind=eq.chat_abuso&select=detail'),
    safe('free_picks?select=email,source'),
  ]);
  const FP = {}; for (const p of picks || []) if (p.source === 'trilha' || p.source === 'chat') { const e = lower(p.email); FP[e] = (FP[e] || 0) + 1; }
  const by = (rows) => Object.fromEntries((rows || []).map((r) => [lower(r.email), r]));
  const S = by(subs), F = by(spins), C = by(credits), H = by(chat), P = {};
  for (const o of pix || []) if (o.credited || o.status === 'approved') { const e = lower(o.email); (P[e] = P[e] || { n: 0, total: 0 }); P[e].n++; P[e].total += Number(o.amount || 0); }
  const AB = {}; for (const a of abuse || []) { const e = lower(a.detail); AB[e] = (AB[e] || 0) + 1; }
  const now = Date.now();
  // Para assinaturas que não estão ativas, busca o motivo no Mercado Pago (até 40 por vez).
  const inactive = (subs || []).filter((s) => s.preapproval_id && !(s.until && new Date(s.until) > now)).slice(0, 40);
  const WHY = {};
  await Promise.all(inactive.map(async (s) => { WHY[lower(s.email)] = await why(env, s.preapproval_id, s.status); }));
  const dev = lower(env.ADMIN_EMAIL); // a conta do dono/desenvolvedor não entra na lista
  const out = users.filter((u) => u.email && lower(u.email) !== dev).map((u) => {
    const e = lower(u.email), s = S[e];
    return {
      email: e,
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at || null,
      confirmed: !!(u.email_confirmed_at || u.confirmed_at),
      marketing: !!(u.user_metadata && u.user_metadata.marketing), // aceitou receber novidades por e-mail
      sub: s ? { status: s.status, active: !!(s.until && new Date(s.until) > now), until: s.until, why: WHY[e] || null } : null,
      used: Math.min(3, (F[e] ? 3 - F[e].welcome_left : 0) + (FP[e] || 0)), // das 3 indicações grátis (sistema antigo + trilha/chat)
      credits: C[e] ? C[e].balance : 0,
      chat: H[e] ? H[e].balance : 0,
      pix: P[e] || { n: 0, total: 0 },
      abuse: AB[e] || 0,
    };
  }).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return json(out);
};
