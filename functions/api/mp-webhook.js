import { json, mp, db, hmacHex, lower, creditPixPayment, notify, syncPreapproval, planoDoValor, NOME_PLANO } from '../_lib.js';
import { rewardReferral } from '../_creditos.js';
import { paymentRow, savePayments } from '../_analitica.js';
// Recebe os avisos do Mercado Pago e atualiza a assinatura no banco.
// Cadastre no Mercado Pago: https://pipocacomfeijao.com.br/api/mp-webhook
// com os eventos "Planos e assinaturas". Os Pix de giros avulsos avisam
// este mesmo endereço (notification_url de cada pagamento).

async function validSignature(request, env, dataId) {
  if (!env.MP_WEBHOOK_SECRET) return true; // sem segredo configurado, aceita (só para testes)
  const sig = request.headers.get('x-signature') || '';
  const reqId = request.headers.get('x-request-id') || '';
  const parts = Object.fromEntries(sig.split(',').map((kv) => kv.trim().split('=')));
  if (!parts.ts || !parts.v1) return false;
  const manifest = `id:${lower(dataId)};request-id:${reqId};ts:${parts.ts};`;
  // Durante a migração, os avisos podem vir da conta do CNPJ ou da antiga (CPF): vale o segredo de qualquer uma.
  for (const sec of [env.MP_WEBHOOK_SECRET, env.MP_WEBHOOK_SECRET_ANTIGO].filter(Boolean)) if ((await hmacHex(sec, manifest)) === parts.v1) return true;
  return false;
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
      if (/^\d+$/.test(String(dataId))) {
        const p = await mp(env, `/v1/payments/${dataId}`);
        await creditPixPayment(env, p);
        await savePayments(env, [paymentRow(p)]); // cópia local (Fase 2 do painel); sem a tabela, só pula
      }
    } else if (type.includes('authorized_payment')) {
      const pay = await mp(env, `/authorized_payments/${dataId}`);
      if (pay.preapproval_id) await syncPreapproval(env, pay.preapproval_id);
      const ps = pay.payment && pay.payment.status;
      // Cópia local do pagamento, com taxas e líquido (Fase 2 do painel). Falhar aqui não atrapalha o resto.
      if (pay.payment && pay.payment.id) {
        try {
          const full = await mp(env, `/v1/payments/${pay.payment.id}`);
          const who = pay.preapproval_id ? await db(env, `subscriptions?preapproval_id=eq.${encodeURIComponent(pay.preapproval_id)}&select=email`).catch(() => null) : null;
          await savePayments(env, [paymentRow({ preapproval_id: pay.preapproval_id, ...full }, { email: who && who[0] ? who[0].email : null, kind: 'assinatura' })]);
        } catch (e) { console.log('payments', String(e.message || e).slice(0, 160)); }
      }
      // Pagamento confirmado: se a pessoa foi indicada por um amigo, ele ganha os créditos (uma vez só; repetir o aviso não paga de novo).
      if (ps === 'approved' && pay.preapproval_id) {
        const who = await db(env, `subscriptions?preapproval_id=eq.${encodeURIComponent(pay.preapproval_id)}&select=email`).catch(() => null);
        if (who && who[0]) await rewardReferral(env, who[0].email).catch((e) => console.log('indicacao', String(e).slice(0, 200)));
      }
      // O Mercado Pago pode repetir o mesmo aviso: só avisa uma vez por cobrança.
      const seen = ps ? await db(env, `events?detail=like.*ref%20${encodeURIComponent(dataId)}*&select=id&limit=1`).catch(() => []) : [];
      if (seen && seen.length) return json({ ok: true });
      if (ps === 'rejected') {
        const rows = await db(env, `subscriptions?preapproval_id=eq.${encodeURIComponent(pay.preapproval_id)}&select=email`).catch(() => null);
        const who = rows && rows[0] ? rows[0].email : 'um assinante';
        const pl = planoDoValor(pay.transaction_amount);
        await notify(env, 'cobranca_recusada', `Cobrança recusada: ${who}`, [`O cartão de ${who} recusou a cobrança do plano ${NOME_PLANO[pl.plano]} (R$ ${Number(pay.transaction_amount || 0).toFixed(2).replace('.', ',')}; ${pay.payment.status_detail || 'sem detalhe'}). O Mercado Pago costuma tentar de novo nos próximos dias.`, `ref ${dataId}`]);
      } else if (ps === 'approved') {
        const pl = planoDoValor(pay.transaction_amount);
        await notify(env, 'cobranca_paga', `Cobrança paga (plano ${NOME_PLANO[pl.plano]})`, [`Uma cobrança de assinatura foi paga: R$ ${Number(pay.transaction_amount || 0).toFixed(2).replace('.', ',')} (plano ${NOME_PLANO[pl.plano]}${pl.meses >= 12 ? ', vale 12 meses' : ''}).`, `ref ${dataId}`]);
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
