import { json, getUser, mp, db, getCredits, creditPixPayment, chatStatus, CHAT_PACKS } from '../_lib.js';
// POST com kind: 'chat': cria um Pix para um pacote de perguntas ao chat (sai na Etapa 3).
// A compra de indicações avulsas (R$ 2,99) foi encerrada na Etapa 1: as indicações grátis agora são 3 (trilha + chat).
// GET ?id=: confere se um Pix foi pago e credita (vale também para Pix de indicações gerados antes do encerramento).

const brt = (ms) => new Date(ms - 3 * 3600e3).toISOString().replace('Z', '-03:00'); // horário de Brasília

export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const chat = body.kind === 'chat';
  if (!chat) return json({ error: 'encerrado', msg: 'A compra de indicações foi encerrada. Assine para ter indicações ilimitadas.' }, 410);
  const qty = Math.floor(Number(body.qty));
  if (!CHAT_PACKS[qty]) return json({ error: 'quantidade' }, 400);
  const amount = CHAT_PACKS[qty];
  const site = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
  try {
    const pay = await mp(env, '/v1/payments', {
      method: 'POST',
      headers: { 'x-idempotency-key': crypto.randomUUID() },
      body: {
        transaction_amount: amount,
        description: chat ? `${qty} créditos do chat · Filmes Fora da Caixa` : `${qty} ${qty === 1 ? 'indicação' : 'indicações'} · Filmes Fora da Caixa`,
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
