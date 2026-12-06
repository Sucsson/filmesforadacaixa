import { json, getUser, mp, db, getCredits, creditPixPayment, chatStatus } from '../_lib.js';
// Compras no Pix ENCERRADAS: indicações avulsas na Etapa 1, pacotes de créditos do chat na Etapa 3B.
// Os créditos agora são conquistados (functions/_creditos.js). O POST responde 410 para qualquer compra.
// GET ?id=: confere se um Pix foi pago e credita (vale também para Pix de indicações gerados antes do encerramento).

export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const body = await request.json().catch(() => ({}));
  return json({ error: 'encerrado', msg: body.kind === 'chat' ? 'A compra de créditos foi encerrada. Seus créditos são conquistados aqui dentro: veja como na sua carteira.' : 'A compra de indicações foi encerrada. Assine para ter indicações ilimitadas.' }, 410);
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
