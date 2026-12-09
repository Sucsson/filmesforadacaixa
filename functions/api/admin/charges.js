import { json, getUser, isAdmin, db, mp, PLANOS, PRECO_FUNDADOR } from '../../_lib.js';
import { paymentRow, savePayments } from '../../_analitica.js';
// Painel do dono: cobranças das assinaturas (mensal, anual e fundadores) no cartão, com valor bruto e líquido.
// Busca direto nos pagamentos do Mercado Pago (os de assinatura) e, como reforço,
// nas cobranças de cada assinatura. Junta as duas fontes sem repetir.
const netOf = (p) => {
  const td = p.transaction_details || {};
  if (td.net_received_amount != null) return td.net_received_amount;
  if (Array.isArray(p.fee_details)) return Number(p.transaction_amount || 0) - p.fee_details.reduce((x, f) => x + Number(f.amount || 0), 0);
  return undefined;
};
const subIdOf = (p) => (p.metadata && (p.metadata.preapproval_id || p.metadata.preapprovalId))
  || p.preapproval_id
  || (p.point_of_interaction && p.point_of_interaction.transaction_data && p.point_of_interaction.transaction_data.subscription_id)
  || null;
const isSubPayment = (p) => p.operation_type === 'recurring_payment' || !!subIdOf(p)
  || [PRECO_FUNDADOR, PLANOS.mensal.valor, PLANOS.anual.valor].some((v) => Math.abs(Number(p.transaction_amount || 0) - v) < 0.001)
  || ((p.point_of_interaction && p.point_of_interaction.type) || '').toUpperCase().includes('SUBSCRIPTION');

export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const debug = new URL(request.url).searchParams.has('debug');
  const errors = [];
  const subs = ((await db(env, 'subscriptions?select=email,preapproval_id').catch(() => [])) || []);
  const byPre = Object.fromEntries(subs.filter((s) => s.preapproval_id).map((s) => [s.preapproval_id, s.email]));
  const found = new Map();
  const raw = new Map(); // todos os pagamentos vistos, para a cópia local (tabela payments, Fase 2 do painel)
  const keep = (p, email) => { if (p && p.id) raw.set(String(p.id), paymentRow(p, { email: email || byPre[subIdOf(p)] || null, isSub: isSubPayment })); };
  const add = (p, email) => {
    keep(p, email);
    if (!p || !p.id || found.has(String(p.id))) return;
    found.set(String(p.id), {
      id: p.id,
      email: email || byPre[subIdOf(p)] || (p.payer && p.payer.email) || '—',
      amount: Number(p.transaction_amount || 0),
      net: netOf(p),
      status: p.status,
      date: p.date_approved || p.date_created,
    });
  };

  // 1) Pagamentos recentes da conta que são de assinatura (exclui Pix avulso).
  // Na migração, as duas contas são consultadas AO MESMO TEMPO (antes uma depois da outra: o ↻ Atualizar ficava lento).
  const begin = new Date(Date.now() - 400 * 864e5).toISOString();
  const porConta = await Promise.all((env.MP_ACCESS_TOKEN_ANTIGO ? [undefined, 'antiga'] : [undefined]).map(async (conta) => {
    const lista = [];
    try {
      for (let offset = 0; offset < 1000; offset += 100) {
        const r = await mp(env, `/v1/payments/search?sort=date_created&criteria=desc&range=date_created&begin_date=${encodeURIComponent(begin)}&end_date=NOW&limit=100&offset=${offset}`, { conta });
        const res = (r && r.results) || [];
        lista.push(...res);
        if (res.length < 100) break;
      }
    } catch (e) { errors.push('payments/search' + (conta ? ' (' + conta + ')' : '') + ': ' + e.message); }
    return lista;
  }));
  for (const res of porConta) {
    res.forEach((p) => keep(p));
    res.filter((p) => p.payment_method_id !== 'pix' && isSubPayment(p)).forEach((p) => add(p));
  }

  // 2) Reforço: cobranças de cada assinatura.
  await Promise.all(Object.entries(byPre).map(async ([pre, email]) => {
    try {
      let r = await mp(env, `/authorized_payments/search?preapproval_id=${encodeURIComponent(pre)}`);
      if (env.MP_ACCESS_TOKEN_ANTIGO && !((r && r.results) || []).length) r = await mp(env, `/authorized_payments/search?preapproval_id=${encodeURIComponent(pre)}`, { conta: 'antiga' }).catch(() => r);
      for (const a of (r && r.results) || []) {
        const pid = a.payment && a.payment.id;
        if (!pid || found.has(String(pid))) continue;
        try { add(await mp(env, `/v1/payments/${pid}`), email); } catch (e) { errors.push('payment ' + pid + ': ' + e.message); }
      }
    } catch (e) { errors.push('authorized_payments ' + pre + ': ' + e.message); }
  }));

  const out = [...found.values()].sort((a, b) => new Date(b.date) - new Date(a.date));
  // Toda vez que o Painel abre, a cópia local é atualizada (pelo id do pagamento: nunca duplica).
  const synced = await savePayments(env, [...raw.values()]);
  return json(debug ? { charges: out, errors, subs: Object.keys(byPre).length, synced } : out);
};
