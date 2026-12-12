// Plano de Execução V5 (11/12/2026): resgate progressivo dos 3 ingressos (1º pela trilha, 2º na conversa com o curador,
// 3º com contraste), consolidado da maratona com textos montados pelos dados reais, gancho do tempo livre e planos;
// bloco Premissa · Emoção · Feijão nos ingressos; eixos acendendo no quiz; e-mails da recuperação.
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const R = ROOT + '/functions';
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const { chooseNext, lerTexto, ajustar, eixos, FAIXA, choose3 } = await import(R + '/_trilha.js');
const { estadoTrilha } = await import(R + '/api/trilha.js');
const { textoRecup } = await import(R + '/_recupera.js');
const { grauPublico } = await import(R + '/_grau.js');
const { KINDS } = await import(R + '/_metricas.js');
const { PESADO } = await import(R + '/_pesado.js');

// 1. Regras da escolha (servidor, sem IA)
ok(FAIXA(2) === 'Grau de feijão baixo' && FAIXA(5) === 'Grau de feijão médio' && FAIXA(7) === 'Grau de feijão alto' && FAIXA(9) === 'Grau de feijão extremo' && FAIXA(0) === '', 'faixas do Grau de feijão: 1–3 · 4–6 · 7–8 · 9–10');
const r1 = lerTexto('quero algo bem estranho pra dar risada, sem terror e curtinho');
ok(r1.aj.s === 'r' && r1.aj.f === '+' && r1.aj.ev === 't' && r1.aj.tm === 'c' && r1.entendi.length === 4, 'texto livre: entende emoção, feijão, o que evitar e tempo');
ok(lerTexto('pouco tempo hoje').aj.p === undefined, '"pouco tempo" não vira premissa de tempo');
ok(lerTexto('blá blá').entendi.length === 0, 'sem pistas: nada inventado');
ok(ajustar('re-T-x-n-x-x-m', { k: 'feijao', d: '+' }).A[2] === 'x' && ajustar('re-T-e-n-x-x-m', { k: 'feijao', d: '-' }).A[2] === 'c', 'ajuste de feijão sobe ou desce a faixa pedida');
let semRep = true, menos = 0, mais = 0, tot = 0, pesado = 0, contraste = 0;
for (let i = 0; i < 60; i++) {
  const a = ['re-T-e-n-x-x-m', 'g-S-x-t-c-o-l', 'b-*-e-tv-n-x-c', 'p-R-c-n-m-b-m'][i % 4];
  const c = choose3(a, Math.random, { pesado: PESADO })[0].d[0], g1 = grauPublico(c);
  const up = chooseNext(a, [c], { k: 'feijao', d: '+' }), dn = chooseNext(a, [c], { k: 'feijao', d: '-' });
  if (up.d[0] === c || dn.d[0] === c) semRep = false;
  if (g1 && grauPublico(up.d[0])) { tot++; if (grauPublico(up.d[0]) > g1 || g1 >= 9) mais++; if (grauPublico(dn.d[0]) < g1 || g1 <= 2) menos++; }
  if (a.split('-')[3].includes('v') && PESADO[up.d[0]]) pesado++;
  const s3 = chooseNext(a, [c, up.d[0]], { k: 'contraste' });
  if (s3 && ![c, up.d[0]].includes(s3.d[0])) contraste++;
}
ok(semRep, 'o próximo ingresso nunca repete o anterior');
ok(tot > 20 && mais / tot >= 0.85 && menos / tot >= 0.85, `"mais feijão" e "menos feijão" respeitam o 1º ingresso (${mais}/${tot} · ${menos}/${tot})`);
ok(pesado === 0, 'quem pediu para evitar violência não recebe filme pesado no ajuste');
ok(contraste === 60, 'o 3º (contraste) sempre traz um filme novo');
const e = eixos('O Anjo Exterminador (1962)', 'b-S-x-n-x-x-m');
ok(e.ex === 'b' && e.pm === 'E', 'eixos do ingresso: a emoção pedida e a premissa da categoria do filme (a mesma da faixa)');
ok(JSON.stringify(estadoTrilha([{ source: 'trilha', title: 'A' }, { source: 'chat', conv_id: 'trilha:3:p', title: 'C' }, { source: 'chat', conv_id: 'trilha:2', title: 'B' }])) === JSON.stringify({ titles: ['A', 'B'], pend: [3] }), 'estado: resgatados em ordem e os guardados à parte');
ok(KINDS.trilha_resgate === 3 && KINDS.trilha_passo === 3, 'métricas trilha_resgate e trilha_passo 3 aceitas');

// 2. E-mails
const site = 'https://s.test';
const e1 = textoRecup(1, { titulos: ['Filme A (2001)'], pend: 2, grau: 7, site, sair: '#' });
ok(/2 ingressos grátis para resgatar/.test(e1.paras.join(' ')) && e1.cta[0] === 'Resgatar meus ingressos', 'e-mail 1 lembra dos ingressos ainda guardados');
const e1b = textoRecup(1, { titulos: ['A', 'B', 'C'], pend: 0, grau: 7, site, sair: '#' });
ok(!/para resgatar/.test(e1b.paras.join(' ')) && e1b.cta[0] === 'Ver minhas indicações', 'sem ingressos guardados, o e-mail 1 continua como antes');
const e3 = textoRecup(3, { titulos: [], site, sair: '#' });
ok(/tempo livre da semana é curto, errar a escolha de um filme pode custar seu único momento de lazer/.test(e3.paras[0]) && /atendimento personalizado com o curador/.test(e3.paras.join(' ')), 'e-mail 3 abre com o gancho do tempo livre');
const RC = fs.readFileSync(R + '/_recupera.js', 'utf8'), VOD = fs.readFileSync(R + '/api/admin/vod.js', 'utf8');
ok(/:p\$\/\.test/.test(RC) && /:p\$\/\.test/.test(VOD), 'ingresso ainda guardado não entra no e-mail nem na demanda do "onde assistir"');

// 3. Tela: conta grátis faz a trilha, resgata o 2º na conversa e o 3º, e vê o consolidado
const html = fs.readFileSync(ROOT + '/public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
const CATALOG = (await import(R + '/_catalog.js')).default;
const sleep = (ms) => new Promise((ok2) => setTimeout(ok2, ms));
const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window, d = w.document; const posts = [];
const mk = (t, fe, ex, pm) => { const x = CATALOG.find((c) => c[0] === t); return { t, y: x[4], c: x[5], g: x[8], m: x[11], r: x[9], s: x[7], p: pm, l: '', fe, ex, pm, cu: 'Uma escolha da curadoria para o seu momento.', di: '', why: ['para ficar intrigado'] }; };
const F = [mk(CATALOG[0][0], 5, 'r', 'E'), mk(CATALOG[1][0], 8, 'g', 'S'), mk(CATALOG[2][0], 10, 'b', 'R')];
const picks0 = { ready: true, used: 0, left: 3, trilha_done: false, trilha_left: 1, chat_left: 0, paid: 0, chat_credits: 0 };
w.__sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1', email: 'z@ex.com' } } } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => {} }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) };
const RR = (b, s = 200) => ({ ok: s < 300, status: s, json: async () => b, text: async () => JSON.stringify(b) });
const pk = (pend) => ({ ...picks0, used: 3, left: 0, trilha_done: true, trilha_left: 0, pend });
w.fetch = async (url, init = {}) => { const p = String(url);
  if (p.startsWith('/api/config')) return RR({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
  if (p.startsWith('/api/me')) return RR({ loggedIn: true, active: false, email: 'z@ex.com', nick: 'Zé', regras: true, picks: picks0 });
  if (p.startsWith('/api/catalog')) return RR(CATALOG.slice(0, 5));
  if (p.startsWith('/api/trilha') && init.method === 'POST') {
    const b = JSON.parse(init.body); posts.push(b);
    if (b.resgate === 2) return RR({ film: F[0], films: [F[0], { ...F[1], aj: { k: 'livre', entendi: ['para ficar intrigado', 'Grau de feijão mais alto'] } }], pend: 1, novo: F[1].t, picks: pk(1) });
    if (b.resgate === 3) return RR({ film: F[0], films: [F[0], F[1], { ...F[2], aj: { k: 'contraste', entendi: [] } }], pend: 0, novo: F[2].t, picks: pk(0) });
    return RR({ film: F[0], why: F[0].why, films: [F[0]], pend: 2, picks: pk(2) });
  }
  return RR({}); };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
w.IntersectionObserver = class { observe() {} disconnect() {} };
w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.requestAnimationFrame = (fn) => setTimeout(fn, 0);
w.navigator.sendBeacon = () => true;
try { w.eval(app); } catch (er) { console.log('erro ao carregar:', er.message); }
await sleep(500);
d.querySelector('[data-trilha]').click(); await sleep(50);
const body = d.getElementById('trBody');
ok(body.querySelector('.trax') && !body.querySelector('.trax span.on'), 'quiz: os eixos Emoção + Premissa + Feijão aparecem, ainda apagados');
for (let i = 0; i < 7; i++) {
  body.querySelector('[data-a]').click(); await sleep(10);
  if (body.querySelector('[data-cont]')) { body.querySelector('[data-cont]').click(); await sleep(10); }
  body.querySelector('[data-next]').click(); await sleep(10);
  if (i === 2) ok(body.querySelectorAll('.trax span.on').length === 3 && /Calibrando seu Grau de feijão/.test(body.textContent), 'depois da 3ª pergunta, os 3 eixos acesos e o microtexto do Feijão');
}
await sleep(1600);
if (process.env.SNAP) fs.writeFileSync(process.env.SNAP + '-1.html', dom.serialize());
ok(body.querySelectorAll('.tkc').length === 1 && body.querySelector('.tkcv') && /Grau de feijãoMédio · 5/.test(body.querySelector('.tkcv').textContent) && /Para dar boas risadas/.test(body.querySelector('.tkcv').textContent) && /E se…\?/.test(body.querySelector('.tkcv').textContent), 'conta nova: só o 1º ingresso, com o bloco Premissa · Emoção · Grau de feijão');
ok(/2 ingressos gratuitos/.test(body.textContent) && body.querySelector('[data-conv]') && /Resgatar meu 2º ingresso no chat/.test(body.querySelector('[data-conv]').textContent), 'ponte para o 2º ingresso no chat');
body.querySelector('[data-conv]').click(); await sleep(20);
const chips = [...body.querySelectorAll('[data-cv]')].map((b) => b.textContent.trim());
if (process.env.SNAP) fs.writeFileSync(process.env.SNAP + '-conv.html', dom.serialize());
ok(chips.length === 4 && /Manter a mesma vibe/.test(chips[0]) && /Ajustar o Grau de feijão/.test(chips[1]) && /Mudar a Emoção e a Premissa/.test(chips[2]) && /Escrever do meu jeito/.test(chips[3]), 'conversa do 2º: pergunta do curador e os 4 atalhos');
body.querySelector('[data-cv="feijao"]').click(); await sleep(10);
ok(/Grau de feijão 5/.test(body.textContent) && body.querySelector('[data-cv="f+"]') && body.querySelector('[data-cv="f-"]'), 'ajustar o feijão: mostra o grau do 1º e pergunta mais ou menos');
d.getElementById('trBack').click(); await sleep(10);
ok(body.querySelectorAll('[data-cv]').length === 4, 'voltar retorna aos 4 atalhos');
body.querySelector('[data-cv="livre"]').click(); await sleep(10);
d.getElementById('trLivre').value = 'algo intrigante e mais estranho';
body.querySelector('#trLivreF').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); await sleep(30);
ok(body.querySelector('.cvb.typing'), 'enquanto escolhe, o curador aparece "digitando"');
await sleep(1400);
ok(posts.some((p) => p.resgate === 2 && p.ajuste.k === 'livre' && /intrigante/.test(p.ajuste.txt)), 'o texto vai ao servidor como ajuste do 2º');
ok(/Entendi: para ficar intrigado · Grau de feijão mais alto/.test(body.textContent) && body.querySelectorAll('.tkc').length === 1 && body.querySelectorAll('.trmini').length === 1, '2º ingresso: o curador diz o que entendeu; o 1º fica resumido acima');
if (process.env.SNAP) fs.writeFileSync(process.env.SNAP + '-2.html', dom.serialize());
ok(/Falta 1 ingresso gratuito/.test(body.textContent) && body.querySelector('[data-res3]') && /3º e último ingresso grátis/.test(body.querySelector('[data-res3]').textContent), 'ponte para o 3º e último');
body.querySelector('[data-res3]').click(); await sleep(1500);
ok(posts.some((p) => p.resgate === 3), '3º pedido ao servidor');
const txt = body.textContent;
if (process.env.SNAP) fs.writeFileSync(process.env.SNAP + '-maratona.html', dom.serialize());
ok(body.querySelectorAll('.trmini').length === 3 && /seleção de 3 títulos para maratonar o fim de semana/.test(txt), 'consolidado dos 3 para maratonar o fim de semana');
ok(/cada um carrega um Grau de feijão, uma Emoção e uma Premissa diferentes/.test(txt) && /um título de Grau de feijão médio para dar boas risadas com E se…\?/.test(txt) && /outro de Grau de feijão alto para roer as unhas com Experimentos psicológicos/.test(txt) && /outro de Grau de feijão extremo para ficar de boca aberta com Realidades alternativas/.test(txt), 'o texto do consolidado usa as combinações reais dos 3 ingressos');
ok(/tempo livre da semana é curto/.test(body.querySelector('.trtempo').textContent) && /atendimento personalizado com o curador/.test(body.querySelector('.trtempo').textContent), 'virada: gancho do tempo livre e atendimento com o curador');
ok(body.querySelector('.trpay [data-paywall]'), 'planos logo depois');
body.querySelector('[data-trall]').click(); await sleep(10);
ok(!body.querySelector('.trall').hidden && body.querySelectorAll('.trall .tkc').length === 3, '"Ver os 3 ingressos completos" abre os ingressos');
// Combinações repetidas: o texto não promete "tudo diferente" (funções do app.js avaliadas à parte)
const pega = (re) => { const m = app.match(re); if (!m) throw new Error('não achei ' + re); return m[0]; };
const fns = [/const PREM = \{[\s\S]*?\n\};/, /const EXPN = \{.*\};/, /const FAIXA = .*;/, /const cvLbl = .*;/, /function trMaratonaTxt\(fs\) \{[\s\S]*?\n\}/].map(pega).join('\n');
const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const maratonaTxt = new Function('esc', fns + '\nreturn trMaratonaTxt;')(esc);
const rep = maratonaTxt([{ ...F[0] }, { ...F[1], ex: 'r' }, { ...F[2] }]).replace(/<[^>]+>/g, '');
ok(!/cada um carrega um Grau de feijão, uma Emoção e uma Premissa diferentes/.test(rep) && /cada um entra com a sua própria combinação/.test(rep), 'quando algum eixo se repete, o texto não diz que tudo é diferente');
// Quota: ingressos guardados aparecem no topo da conta grátis
const dom2 = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
const w2 = dom2.window;
Object.assign(w2, { __sb: w.__sb, matchMedia: w.matchMedia, IntersectionObserver: w.IntersectionObserver, scrollTo: () => {}, requestAnimationFrame: (fn) => setTimeout(fn, 0) });
w2.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w2.HTMLDialogElement.prototype.close = function () { this.open = false; };
w2.HTMLElement.prototype.scrollIntoView = () => {}; w2.navigator.sendBeacon = () => true;
w2.fetch = async (url) => { const p = String(url);
  if (p.startsWith('/api/config')) return RR({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
  if (p.startsWith('/api/me')) return RR({ loggedIn: true, active: false, email: 'z@ex.com', nick: 'Zé', regras: true, picks: pk(2) });
  if (p.startsWith('/api/catalog')) return RR(CATALOG.slice(0, 5));
  return RR({}); };
try { w2.eval(app); } catch (er) { console.log('erro ao carregar 2:', er.message); }
await sleep(600);
const qh = [...w2.document.querySelectorAll('.fb')].map((x) => x.innerHTML).join(' ');
ok(/2 ingressos grátis<\/b> para resgatar/.test(qh) && /Resgatar meu 2º ingresso/.test(qh), 'topo da conta grátis: "Você ainda tem 2 ingressos grátis para resgatar"');
console.log(f ? `${f} falharam` : 'todos ok'); process.exit(f ? 1 : 0);
