// Troca de domínio (Filmes Fora da Caixa → Pipoca com Feijão).
// Quem abrir o endereço antigo vai para o novo, no mesmo caminho (links antigos continuam funcionando).
// As rotas /api/* do endereço antigo continuam respondendo normalmente, para não quebrar o aviso de
// pagamento do Mercado Pago (webhook) nem quem estiver no meio de alguma ação durante a troca.
const OLD = /^(www\.)?filmesforadacaixa\.com\.br$|^www\.pipocacomfeijao\.com\.br$/i; // endereço antigo e o www do novo
export const NEW_ORIGIN = 'https://pipocacomfeijao.com.br';
// 10/12/2026 (Ciclo 1): /assinatura é a página de vendas: o mesmo index.html, que entra no modo "salespage" pelo endereço.
export const PAGINAS = /^\/assinatura\/?$/;
export const onRequest = async ({ request, next, env }) => {
  const u = new URL(request.url);
  if (PAGINAS.test(u.pathname) && !OLD.test(u.hostname) && (request.method === 'GET' || request.method === 'HEAD') && env && env.ASSETS) {
    const r = await env.ASSETS.fetch(new Request(new URL('/', u), request));
    return new Response(r.body, { status: r.status, headers: r.headers });
  }
  if (OLD.test(u.hostname) && !u.pathname.startsWith('/api/') && (request.method === 'GET' || request.method === 'HEAD')) {
    return new Response(null, { status: 301, headers: { location: NEW_ORIGIN + u.pathname + u.search, 'cache-control': 'public, max-age=3600' } });
  }
  return next();
};
