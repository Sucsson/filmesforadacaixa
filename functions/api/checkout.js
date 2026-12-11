import { json, mp } from '../_lib.js';
import { ID_OK, situacao } from '../_checkout.js';
// GET /api/checkout?id=<id da assinatura no Mercado Pago> -> { situacao: 'aprovada' | 'pendente' | 'nao_concluida' | 'desconhecida' }
// Usado na volta do Mercado Pago para explicar o que aconteceu. Só leitura (veja functions/_checkout.js).
export const onRequestGet = async ({ request, env }) => {
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!ID_OK.test(id)) return json({ situacao: 'desconhecida' }, 400);
  try {
    const p = await mp(env, `/preapproval/${id}`);
    return json({ situacao: situacao(p && p.status) }, 200, { 'cache-control': 'no-store' });
  } catch (e) {
    return json({ situacao: 'desconhecida' }, 200, { 'cache-control': 'no-store' });
  }
};
