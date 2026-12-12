// Ciclo 1 · parte 2 (10/12/2026): página /assinatura, "Como funciona", "além da experiência gratuita" e perguntas frequentes.
// Os preços e créditos escritos no site têm de bater com o código (fonte única: _lib.js e _creditos.js).
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
const H = fs.readFileSync(ROOT + 'public/index.html', 'utf8'), A = fs.readFileSync(ROOT + 'public/app.js', 'utf8');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const brl = (n) => n.toFixed(2).replace('.', ',');
const { PLANOS } = await import(ROOT + 'functions/_lib.js');
const { PACOTES, REWARDS } = await import(ROOT + 'functions/_creditos.js');
const sec = (id) => { const i = H.indexOf(`id="${id}"`); return H.slice(i, H.indexOf('</section>', i)); };
const como = sec('como'), alem = sec('alem'), as = sec('assinatura');
ok(/Como funciona/.test(como) && (como.match(/<li>/g) || []).length === 3 && !/data-trilha/.test(como), '"Como funciona" em 3 passos (o botão fica só no topo, depois do ingresso e no fim; 11/12/2026)');
// 11/12/2026 (André, home enxuta): a seção "além da experiência gratuita" virou 4 cartões curtos junto dos planos
ok(!/id="alem"/.test(H) && !/id="pilares"/.test(H) && /Com a assinatura, você desbloqueia o catálogo completo, acesso ao curador pelo chat e seu Perfil Cinematográfico/.test(como), 'o que a assinatura inclui fica no passo 3 (pilares juntados ao Como funciona, 11/12/2026)');
ok(!/class="fa\b|<li class=""><div class="fa/.test(como + alem), 'sem vitrine de filmes na página inicial (D1)');
ok(/Você nunca mais precisa depender de sorte para encontrar um bom filme\./.test(as), 'promessa comercial como título da assinatura');
ok(as.includes(`R$ ${brl(PLANOS.anual.valor)}`) && as.includes(`R$ ${brl(PLANOS.mensal.valor)}`) && as.includes('R$ 8,33') && as.includes('35%'), 'preços dos planos iguais ao código (Anual, Mensal, R$ 8,33, 35%)');
ok(!/9,99/.test(as), 'Mensal de fundador fora da página pública');
ok(as.includes(`${REWARDS.GIFT + REWARDS.ANUAL} créditos`) && as.includes(`${REWARDS.GIFT} créditos`), 'créditos de boas-vindas iguais ao código (20 no Anual, 10 no Mensal)');
ok(as.includes(`${PACOTES.c10.qty} por R$ ${brl(PACOTES.c10.valor)}`) && as.includes(`${PACOTES.c30.qty} por R$ ${brl(PACOTES.c30.valor)}`) && /class="aextra sp-only"/.test(as), 'pacotes de créditos numa linha secundária, com os preços do código');
ok(/Cada filme indicado pelo curador usa 1 crédito/.test(as) && !/chat ilimitado/i.test(as), 'deixa claro que o chat usa créditos (não é ilimitado)');
ok(!/toda semana/i.test(as), 'sem promessa de frequência');
ok((as.match(/<details/g) || []).length >= 6, 'perguntas frequentes');
ok(/data-plano="anual"/.test(as) && /data-plano="mensal"/.test(as) && /function abrirPlano/.test(A), 'botões dos planos abrem a assinatura com o plano marcado');
ok(/href="\/assinatura">Planos</.test(H) && /href="\/assinatura">Assinatura e planos</.test(H), 'link para /assinatura no topo e no rodapé');
ok(/classList\.add\("salespage"\)/.test(H), '/assinatura entra no modo página de vendas antes do primeiro desenho');
ok(/\/assinatura<\/loc>/.test(fs.readFileSync(ROOT + 'public/sitemap.xml', 'utf8')), '/assinatura no sitemap');
// rota no servidor
const mw = await import(ROOT + 'functions/_middleware.js');
let pedido = null;
const env = { ASSETS: { fetch: async (req) => { pedido = new URL(req.url).pathname; return new Response('<html>index</html>', { status: 200, headers: { 'content-type': 'text/html' } }); } } };
let r = await mw.onRequest({ request: new Request('https://pipocacomfeijao.com.br/assinatura'), next: async () => new Response('next'), env });
ok(r.status === 200 && pedido === '/' && (await r.text()).includes('index'), '/assinatura devolve o index.html');
r = await mw.onRequest({ request: new Request('https://pipocacomfeijao.com.br/outra'), next: async () => new Response('next'), env });
ok((await r.text()) === 'next', 'outras rotas seguem normais');
r = await mw.onRequest({ request: new Request('https://filmesforadacaixa.com.br/assinatura'), next: async () => new Response('next'), env });
ok(r.status === 301 && r.headers.get('location') === 'https://pipocacomfeijao.com.br/assinatura', 'domínio antigo continua redirecionando');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
