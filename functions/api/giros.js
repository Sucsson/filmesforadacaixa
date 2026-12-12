import { json, getUser, mp, db, getCredits, creditPixPayment, chatStatus, isAdmin, canSeeCatalog, lower, notify } from '../_lib.js';
import { PACOTES, vendaAtiva, meioCreditos } from '../_creditos.js';
// Compras no Pix: indicações avulsas seguem encerradas (Etapa 1). Pacotes de créditos do chat RELIGADOS em 09/12/2026,
// só para assinantes (functions/_creditos.js: PACOTES). POST { kind: 'chat', pacote: 'c10' | 'c30' } -> cartão (Checkout do Mercado Pago).
// GET ?id=: confere se um Pix foi pago e credita (o aviso do Mercado Pago também credita, pelo webhook).

const brData = (t) => { const d = new Date(t - 3 * 3600e3); return d.toISOString().replace('Z', '-03:00'); }; // horário de Brasília

export const onRequestPost = async (ctx) => {
  // Sempre responde em JSON (antes, um erro fora do try virava página de erro e o Safari mostrava "The string did not match the expected pattern")
  try { return await comprar(ctx); } catch (e) {
    await registrarErro(ctx.env, 'geral', e).catch(() => {});
    return json({ error: 'interno', msg: 'Não consegui gerar o Pix agora. Tente de novo em instantes.' }, 500);
  }
};
// Erro ao gerar o Pix: vai para Alertas no Painel (e e-mail), com o motivo devolvido pelo Mercado Pago
async function registrarErro(env, onde, e) {
  const t = String((e && e.message) || e).slice(0, 400);
  console.log('pix', onde, t);
  await notify(env, 'pix_erro', 'Erro ao gerar Pix de créditos', [`Etapa: ${onde}`, t], 'erro');
}

async function comprar({ request, env }) {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const body = await request.json().catch(() => ({}));
  if (body.kind !== 'chat') return json({ error: 'encerrado', msg: 'A compra de indicações foi encerrada. Assine para ter indicações ilimitadas.' }, 410);
  if (!vendaAtiva(env)) return json({ error: 'encerrado', msg: 'A venda de créditos está pausada. Seus créditos também são conquistados aqui dentro: veja como na sua carteira.' }, 410);
  const pk = PACOTES[body.pacote];
  if (!pk) return json({ error: 'pacote', msg: 'Pacote inválido.' }, 400);
  if (isAdmin(user, env)) return json({ error: 'dono', msg: 'A conta do dono já tem o chat sem limite.' }, 403);
  if (!(await canSeeCatalog(user, env))) return json({ error: 'assinante', msg: 'A compra de créditos é para assinantes.' }, 403);
  const email = lower(user.email);
  try {
    // Trava contra excesso: no máximo 3 Pix em aberto na última meia hora
    const desde = new Date(Date.now() - 30 * 60e3).toISOString();
    const abertos = (await db(env, `pix_orders?email=eq.${encodeURIComponent(email)}&credited=eq.false&created_at=gte.${encodeURIComponent(desde)}&select=id`).catch(() => [])) || [];
    if (abertos.length >= 3) return json({ error: 'limite', msg: 'Você já tem Pix em aberto. Pague um deles ou espere alguns minutos.' }, 429);
    const site = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
    if (meioCreditos(env) === 'cartao') { // Checkout do Mercado Pago só com cartão, à vista; o pedido tem id próprio
      const oid = 'c-' + crypto.randomUUID();
      const pref = await mp(env, '/checkout/preferences', { method: 'POST', body: {
        items: [{ id: pk.id, title: `Pipoca com Feijão: ${pk.qty} créditos do chat`, quantity: 1, unit_price: pk.valor, currency_id: 'BRL' }],
        payer: { email }, external_reference: `chat:${pk.id}:${email}:${oid}`, notification_url: `${site}/api/mp-webhook`,
        back_urls: { success: `${site}/?creditos=${oid}`, pending: `${site}/?creditos=${oid}`, failure: `${site}/?creditos=${oid}&falhou=1` }, auto_return: 'approved',
        payment_methods: { excluded_payment_types: [{ id: 'ticket' }, { id: 'bank_transfer' }, { id: 'atm' }], installments: 1 },
      } });
      if (!pref || !pref.init_point) throw new Error('checkout sem link');
      await db(env, 'pix_orders', { method: 'POST', body: [{ id: oid, email, qty: pk.qty, amount: pk.valor, status: 'checkout', kind: 'chat' }] });
      return json({ meio: 'cartao', oid, url: pref.init_point, qty: pk.qty, amount: pk.valor });
    }
    const pay = await mp(env, '/v1/payments', { method: 'POST', headers: { 'X-Idempotency-Key': crypto.randomUUID() }, body: {
      transaction_amount: pk.valor, description: `Pipoca com Feijão: ${pk.qty} créditos do chat`, payment_method_id: 'pix',
      payer: { email }, external_reference: `chat:${pk.id}:${email}`, notification_url: `${site}/api/mp-webhook`,
      date_of_expiration: brData(Date.now() + 30 * 60e3),
    } });
    const td = (pay.point_of_interaction && pay.point_of_interaction.transaction_data) || {};
    if (!pay.id || !td.qr_code || Math.abs(Number(pay.transaction_amount) - pk.valor) > 0.009) throw new Error('pix sem QR ou valor diferente');
    await db(env, 'pix_orders', { method: 'POST', body: [{ id: String(pay.id), email, qty: pk.qty, amount: pk.valor, status: pay.status, kind: 'chat' }] });
    return json({ id: String(pay.id), kind: 'chat', qty: pk.qty, amount: pk.valor, qr: td.qr_code, img: td.qr_code_base64 || '' });
  } catch (e) {
    await registrarErro(env, 'mercadopago', e).catch(() => {});
    return json({ error: 'mp', msg: 'Não consegui gerar o Pix agora. Tente de novo em instantes.' }, 502);
  }
}

export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const id = new URL(request.url).searchParams.get('id') || '';
  if (/^c-[0-9a-f-]{36}$/.test(id)) return pedidoCartao(env, user, id);
  if (!/^\d+$/.test(id)) return json({ error: 'id' }, 400);
  try {
    const rows = await db(env, `pix_orders?id=eq.${id}&select=*`);
    const o = rows && rows[0];
    if (!o || o.email !== user.email) return json({ error: 'pedido' }, 404);
    let status = o.status, credited = o.credited;
    if (!credited) {
      // Caso o aviso do Mercado Pago ainda não tenha chegado, pergunta direto.
      const pay = await mp(env, `/v1/payments/${id}`);
      status = pay.status;
      if (status === 'approved') { await creditPixPayment(env, pay); credited = true; }
      else if (status !== o.status) await db(env, `pix_orders?id=eq.${id}`, { method: 'PATCH', body: { status } });
    }
    return json({ status, credited, credits: await getCredits(env, user.email), chat: (await chatStatus(env, user)).chat });
  } catch (e) {
    return json({ error: 'mp', detail: String(e.message || e) }, 502);
  }
};

// Volta do Checkout (cartão): confere o pedido; se o aviso ainda não chegou, procura o pagamento no Mercado Pago.
async function pedidoCartao(env, user, oid) {
  try {
    const o = ((await db(env, `pix_orders?id=eq.${encodeURIComponent(oid)}&select=*`)) || [])[0];
    if (!o || o.email !== lower(user.email)) return json({ error: 'pedido' }, 404);
    let status = o.status, credited = o.credited;
    if (!credited) {
      const ref = `chat:${Object.values(PACOTES).find((p) => p.qty === o.qty)?.id || ''}:${o.email}:${oid}`;
      const r = await mp(env, `/v1/payments/search?external_reference=${encodeURIComponent(ref)}&sort=date_created&criteria=desc`).catch(() => null);
      const pays = (r && r.results) || [];
      const ok = pays.find((p) => p.status === 'approved');
      if (ok) { await creditPixPayment(env, ok); credited = true; status = 'approved'; }
      else if (pays[0]) status = pays[0].status;
    }
    return json({ status, credited, qty: o.qty, chat: (await chatStatus(env, user)).chat });
  } catch (e) { return json({ error: 'mp', msg: 'Não consegui conferir o pagamento agora.' }, 502); }
}
