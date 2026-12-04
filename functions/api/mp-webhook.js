import { json, mp, getSub, upsertSub, untilFromPreapproval, hmacHex, lower } from '../_lib.js';
// Recebe os avisos do Mercado Pago e atualiza a assinatura no banco.
// Cadastre no Mercado Pago: https://filmesforadacaixa.com.br/api/mp-webhook
// com os eventos "Planos e assinaturas".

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
  const email = lower(p.external_reference || p.payer_email);
  if (!email) return;
  const prev = await getSub(env, email);
  await upsertSub(env, {
    email,
    user_id: prev ? prev.user_id : null,
    preapproval_id: p.id,
    status: p.status,
    until: untilFromPreapproval(p, prev ? prev.until : null),
  });
}

export const onRequestPost = async ({ request, env }) => {
  const url = new URL(request.url);
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const type = body.type || url.searchParams.get('type') || url.searchParams.get('topic') || '';
  const dataId = (body.data && body.data.id) || url.searchParams.get('data.id') || url.searchParams.get('id') || '';
  if (!dataId) return json({ ok: true, ignored: 'sem id' });
  if (!(await validSignature(request, env, dataId))) return json({ error: 'assinatura inválida' }, 401);
  try {
    if (type.includes('authorized_payment')) {
      const pay = await mp(env, `/authorized_payments/${dataId}`);
      if (pay.preapproval_id) await syncPreapproval(env, pay.preapproval_id);
    } else if (type.includes('preapproval')) {
      await syncPreapproval(env, dataId);
    }
    return json({ ok: true });
  } catch (e) {
    // 500 faz o Mercado Pago tentar de novo mais tarde.
    return json({ error: String(e.message || e) }, 500);
  }
};
