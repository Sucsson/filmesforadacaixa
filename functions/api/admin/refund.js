import { json, getUser, isAdmin, db, mp, getSub, upsertSub, notify, lower } from '../../_lib.js';
// Painel do dono: devolve uma cobrança de assinatura no cartão e cancela a assinatura.
// POST { payment_id, email } — só o dono. A devolução é do valor total e o acesso acaba na hora.
// O Mercado Pago recebe uma chave de idempotência por pagamento, então repetir o pedido não devolve duas vezes.
const subIdOf = (p) => (p.metadata && (p.metadata.preapproval_id || p.metadata.preapprovalId))
  || p.preapproval_id
  || (p.point_of_interaction && p.point_of_interaction.transaction_data && p.point_of_interaction.transaction_data.subscription_id)
  || null;
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const { payment_id, email } = await request.json().catch(() => ({}));
  if (!/^\d+$/.test(String(payment_id || ''))) return json({ error: 'pagamento' }, 400);
  let pay;
  try { pay = await mp(env, `/v1/payments/${payment_id}`); } catch (e) { return json({ error: 'mp', msg: 'Pagamento não encontrado no Mercado Pago.' }, 404); }
  if (pay.status === 'refunded') return json({ ok: true, already: true, msg: 'Este pagamento já tinha sido devolvido.' });
  if (pay.status !== 'approved') return json({ error: 'status', msg: 'Só dá para devolver cobranças aprovadas (esta está: ' + pay.status + ').' }, 409);
  if (pay.payment_method_id === 'pix') return json({ error: 'pix', msg: 'Este painel devolve só cobranças de assinatura no cartão.' }, 400);
  const who = lower(email);
  const sub = who ? await getSub(env, who) : null;
  const pre = subIdOf(pay) || (sub && sub.preapproval_id) || null;
  // 1) devolução total
  let refundErr = null;
  try { await mp(env, `/v1/payments/${payment_id}/refunds`, { method: 'POST', body: {}, headers: { 'X-Idempotency-Key': 'fdc-refund-' + payment_id } }); }
  catch (e) { refundErr = String(e.message || e); }
  if (refundErr) {
    await notify(env, 'erro_reembolso', 'Falha ao devolver cobrança', [`Pagamento ${payment_id}`, refundErr.slice(0, 300)], 'erro');
    return json({ error: 'refund', msg: 'O Mercado Pago não aceitou a devolução: ' + refundErr.replace(/^.*?\{/, '{').slice(0, 200) }, 502);
  }
  // 2) cancela a assinatura (para não cobrar de novo) e 3) corta o acesso
  let cancelErr = null;
  if (pre) { try { await mp(env, `/preapproval/${pre}`, { method: 'PUT', body: { status: 'cancelled' } }); } catch (e) { cancelErr = String(e.message || e); } }
  if (sub) await upsertSub(env, { email: sub.email, user_id: sub.user_id, preapproval_id: sub.preapproval_id, status: 'cancelled', until: new Date().toISOString(), note: 'reembolsado pelo painel' }, { prev: sub, source: 'reembolso', reason: 'cobrança ' + payment_id + ' devolvida pelo Painel', actor: user.email });
  await notify(env, 'reembolso', `Cobrança devolvida: ${who || 'assinante'}`, [`Devolvido ${Number(pay.transaction_amount || 0).toFixed(2).replace('.', ',')} do pagamento ${payment_id}.`, pre ? (cancelErr ? 'Assinatura NÃO foi cancelada: ' + cancelErr.slice(0, 160) : 'Assinatura cancelada.') : 'Assinatura não encontrada para cancelar.']);
  return json({ ok: true, cancelled: !!pre && !cancelErr, msg: pre && cancelErr ? 'Dinheiro devolvido, mas a assinatura não foi cancelada. Cancele no Mercado Pago.' : !pre ? 'Dinheiro devolvido. Não achei a assinatura para cancelar: confira no Mercado Pago.' : 'Dinheiro devolvido e assinatura cancelada.' });
};
