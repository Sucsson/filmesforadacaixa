import { json, getUser, mp, db, getCredits, creditPixPayment, chatStatus, GIRO_PRICE, GIRO_MAX, CHAT_PACKS } from '../_lib.js';
// POST: cria um Pix para comprar indicações avulsas (R$ 2,99 cada) ou, com kind: 'chat', um pacote de perguntas ao chat.
// GET ?id=: confere se o Pix foi pago e devolve o saldo de giros.

const brt = (ms) => new Date(ms - 3 * 3600e3).toISOString().replace('Z', '-03:00'); // horário de Brasília

export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const chat = body.kind === 'chat';
  const qty = Math.floor(Number(body.qty));
  if (chat ? !CHAT_PACKS[qty] : !(qty >= 1 && qty <= GIRO_MAX)) return json({ error: 'quantidade' }, 400);
  const amount = chat ? CHAT_PACKS[qty] : Math.round(qty * GIRO_PRICE * 100) / 100;
  const site = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
  try {
    const pay = await mp(env, '/v1/payments', {
      method: 'POST',
      headers: { 'x-idempotency-key': crypto.randomUUID() },
      body: {
        transaction_amount: amount,
        description: chat ? `${qty} perguntas ao chat · Filmes Fora da Caixa` : `${qty} ${qty === 1 ? 'indicação' : 'indicações'} · Filmes Fora da Caixa`,
        payment_method_id: 'pix',
        payer: { email: user.email },
        external_reference: `${chat ? 'chat' : 'giros'}:${qty}`,
        notification_url: `${site}/api/mp-webhook`,
        date_of_expiration: brt(Date.now() + 30 * 60e3),
      },
    });
    await db(env, 'pix_orders', {
      method: 'POST',
      body: [{ id: String(pay.id), email: user.email, qty, amount, status: pay.status, ...(chat ? { kind: 'chat' } : {}) }],
    });
    const tx = (pay.point_of_interaction && pay.point_of_interaction.transaction_data) || {};
    return json({ id: String(pay.id), qty, amount, kind: chat ? 'chat' : 'giros', qr: tx.qr_code || '', img: tx.qr_code_base64 || '' });
  } catch (e) {
    return json({ error: 'mp', detail: String(e.message || e) }, 502);
  }
};

export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const id = new URL(request.url).searchParams.get('id') || '';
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
