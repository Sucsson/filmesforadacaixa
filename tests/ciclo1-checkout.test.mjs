// Checkout (Ciclo 1, 10/12/2026): resumo com o que é cobrado hoje e a renovação; volta do Mercado Pago com a situação
// real da assinatura (aprovada, pendente, não concluída), consultada só para LEITURA. Nenhuma regra de cobrança muda.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
const A = fs.readFileSync(ROOT + 'public/app.js', 'utf8');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const C = await import(ROOT + 'functions/_checkout.js');
ok(C.situacao('authorized') === 'aprovada' && C.situacao('pending') === 'pendente' && C.situacao('cancelled') === 'nao_concluida' && C.situacao('paused') === 'nao_concluida' && C.situacao('x') === 'desconhecida', 'situações do Mercado Pago traduzidas');
const CALLS = [];
const MP = { abc123abc123abc123ab: { id: 'abc123abc123abc123ab', status: 'cancelled', payer_email: 'segredo@ex.com', transaction_amount: 99.9 } };
globalThis.fetch = async (url, init = {}) => { const u = new URL(url); CALLS.push([init.method || 'GET', u.pathname]); const id = u.pathname.split('/').pop(); const p = MP[id]; return new Response(p ? JSON.stringify(p) : '{"message":"not found"}', { status: p ? 200 : 404 }); };
const api = await import(ROOT + 'functions/api/checkout.js');
const env = { MP_ACCESS_TOKEN: 't' };
let r = await api.onRequestGet({ request: new Request('https://x/api/checkout?id=abc123abc123abc123ab'), env }); let j = await r.json();
ok(j.situacao === 'nao_concluida' && Object.keys(j).length === 1, 'devolve só a situação (sem e-mail nem valor)');
ok(CALLS.every(([m]) => m === 'GET'), 'só leitura no Mercado Pago (nenhuma alteração)');
r = await api.onRequestGet({ request: new Request('https://x/api/checkout?id=../../x'), env }); ok(r.status === 400, 'id inválido recusado');
r = await api.onRequestGet({ request: new Request('https://x/api/checkout?id=naoexisteaquinao12345'), env }); j = await r.json(); ok(j.situacao === 'desconhecida', 'assinatura não encontrada: situação desconhecida (mensagem neutra)');
const S = fs.readFileSync(ROOT + 'functions/api/subscribe.js', 'utf8');
ok(/json\(\{ url: p\.init_point, id: p\.id,/.test(S), 'o checkout devolve o id da assinatura para a tela de volta');
ok(/LS\.set\('fdc:checkout', \{ id: j\.id/.test(A) && /async function voltaCheckout/.test(A) && /qs\.get\('preapproval_id'\)/.test(A), 'tela de volta consulta a situação (id da volta ou guardado no navegador)');
ok(/então a assinatura não foi criada/.test(A) && /Tentar de novo/.test(A) && /Estamos liberando o seu acesso/.test(A), 'mensagens das três situações, com "Tentar de novo"');
ok(!/situacao[^\n]*(SUB|setActive|upsertSub)/.test(A + fs.readFileSync(ROOT + 'functions/api/checkout.js', 'utf8')), 'a consulta não libera acesso (só o aviso do Mercado Pago libera)');
ok(/R\$ 99,90 cobrados hoje, de uma vez · renova em \$\{dataBR\(maisMeses\(12\)\)\}/.test(A) && /R\$ 12,90 cobrados hoje · renova todo mês \(a próxima em/.test(A), 'resumo: cobrado hoje e data da renovação (Anual e Mensal)');
const { PLANOS } = await import(ROOT + 'functions/_lib.js');
ok(PLANOS.anual.valor === 99.9 && PLANOS.mensal.valor === 12.9, 'valores do resumo iguais ao código');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
