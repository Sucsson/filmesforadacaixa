import { json, mp, db, getSub, upsertSub, untilFromPreapproval, hmacHex, lower, creditPixPayment, sendWelcome, notify } from '../_lib.js';
// Recebe os avisos do Mercado Pago e atualiza a assinatura no banco.
// Cadastre no Mercado Pago: https://filmesforadacaixa.com.br/api/mp-webhook
// com os eventos "Planos e assinaturas". Os Pix de giros avulsos avisam
// este mesmo endereço (notification_url de cada pagamento).

async function validSignature(request, env, dataId) {
  if (!env.MP_WEBHOOK_SECRET) return true; // sem segredo configurado, aceita (só para testes)
  const sig = request.headers.get('x-signature') || '';
  const reqId = request.headers.get('x-request-id') || '';
  const parts = Object.fromEntries(sig.split(',').map((kv) => kv.trim().split('=')));
  if (!parts.ts || !parts.v1) return false;
  const manifest = `id:${lower(dataId)};request-id:${reqId};ts:${parts.ts};`;
  return (await hmacHex(env.MP_WEBHOOK_SECRET, manifest)) === parts.v1;
}

async function syncPreapproval(env, id) {
  const p = await mp(env, `/preapproval/${id}`);
  let email = lower(p.external_reference || '');
  if (!email.includes('@')) { // referência pode ser o id do usuário: acha pelo id da assinatura
    const rows = await db(env, `subscriptions?preapproval_id=eq.${encodeURIComponent(p.id)}&select=email`).catch(() => null);
    email = rows && rows[0] ? rows[0].email : lower(p.payer_email || '');
  }
  if (!email) return;
  const prev = await getSub(env, email);
  await upsertSub(env, {
    email,
    user_id: prev ? prev.user_id : null,
    preapproval_id: p.id,
    status: p.status,
    until: untilFromPreapproval(p, prev ? prev.until : null),
  });
  // Primeira vez que a assinatura fica ativa: manda o e-mail de boas-vindas com o link de acesso.
  if (p.status === 'authorized' && (!prev || prev.status !== 'authorized')) {
    await sendWelcome(env, email);
    await notify(env, 'assinatura_nova', `Nova assinatura: ${email}`, [`${email} assinou o acervo completo no cartão.`]);
  } else if (prev && prev.status !== p.status && ['cancelled', 'paused'].includes(p.status)) {
    await notify(env, 'assinatura_' + p.status, `Assinatura ${p.status === 'cancelled' ? 'cancelada' : 'pausada'}: ${email}`,
      [`A assinatura de ${email} foi ${p.status === 'cancelled' ? 'cancelada' : 'pausada'}. O acesso continua até ${prev.until ? new Date(prev.until).toLocaleDateString('pt-BR') : 'o fim do período pago'}.`]);
  }
}

export const onRequestPost = async ({ request, env }) => {
  const url = new URL(request.url);
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const type = body.type || url.searchParams.get('type') || url.searchParams.get('topic') || '';
  const dataId = (body.data && body.data.id) || url.searchParams.get('data.id') || url.searchParams.get('id') || '';
  if (!dataId) return json({ ok: true, ignored: 'sem id' });
  const isPayment = type === 'payment' || type.startsWith('payment.');
  const isSub = type.includes('preapproval') || type.includes('authorized_payment');
  if (!isPayment && !isSub) return json({ ok: true, ignored: type || 'sem tipo' });
  // Pagamentos avulsos são sempre conferidos direto na API do Mercado Pago,
  // então o aviso em si não precisa ser confiável.
  if (!isPayment && !(await validSignature(request, env, dataId))) return json({ error: 'assinatura inválida' }, 401);
  try {
    if (isPayment) {
      if (/^\d+$/.test(String(dataId))) await creditPixPayment(env, await mp(env, `/v1/payments/${dataId}`));
    } else if (type.includes('authorized_payment')) {
      const pay = await mp(env, `/authorized_payments/${dataId}`);
      if (pay.preapproval_id) await syncPreapproval(env, pay.preapproval_id);
      const ps = pay.payment && pay.payment.status;
      // O Mercado Pago pode repetir o mesmo aviso: só avisa uma vez por cobrança.
      const seen = ps ? await db(env, `events?detail=like.*ref%20${encodeURIComponent(dataId)}*&select=id&limit=1`).catch(() => []) : [];
      if (seen && seen.length) return json({ ok: true });
      if (ps === 'rejected') {
        const rows = await db(env, `subscriptions?preapproval_id=eq.${encodeURIComponent(pay.preapproval_id)}&select=email`).catch(() => null);
        const who = rows && rows[0] ? rows[0].email : 'um assinante';
        await notify(env, 'cobranca_recusada', `Cobrança recusada: ${who}`, [`O cartão de ${who} recusou a cobrança mensal (${pay.payment.status_detail || 'sem detalhe'}). O Mercado Pago costuma tentar de novo nos próximos dias.`, `ref ${dataId}`]);
      } else if (ps === 'approved') {
        await notify(env, 'cobranca_paga', 'Cobrança mensal paga', [`Uma renovação de assinatura foi paga: R$ ${Number(pay.transaction_amount || 0).toFixed(2).replace('.', ',')}.`, `ref ${dataId}`]);
      }
    } else if (type.includes('preapproval')) {
      await syncPreapproval(env, dataId);
    }
    return json({ ok: true });
  } catch (e) {
    // 500 faz o Mercado Pago tentar de novo mais tarde.
    await notify(env, 'erro_webhook', 'Erro ao processar aviso do Mercado Pago', [`Tipo: ${type}`, String(e.message || e).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[e-mail]').slice(0, 300)], 'erro');
    return json({ error: String(e.message || e) }, 500);
  }
};
