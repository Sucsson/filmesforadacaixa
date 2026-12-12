// Teste de interface do chat (Etapas 3A e 3B) em jsdom: assuntos sugeridos, envio direto e sugestões de continuação.
// Precisa do jsdom: npm i --no-save jsdom  (depois: node tests/interface-chat.test.mjs)
import { JSDOM } from 'jsdom';
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const html = fs.readFileSync(ROOT + '/public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/?ref=abcd2345', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
const SUG = (await import(ROOT + '/functions/_fdc.js')).SUGGESTIONS;
const posts = [], CP = [], PP = [];
w.__sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1', email: 'sub@ex.com' } } } }), onAuthStateChange() {}, signOut: async () => {} } };
const R = (b) => ({ ok: true, status: 200, json: async () => b });
w.fetch = async (url, init = {}) => {
  const p = String(url);
  if (p.startsWith('/api/config')) return R({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
  if (p.startsWith('/api/me')) return R({ loggedIn: true, active: true, email: 'sub@ex.com' });
  if (p.startsWith('/api/chat') && (init.method || 'GET') === 'GET') return R({ chat: 7, mode: 'credits', ready: true, on: true, history: [], feedback: {}, sug: SUG });
  if (p.startsWith('/api/chat') && init.method === 'POST') { CP.push(JSON.parse(init.body)); return R({ reply: 'O FDC é curadoria.', films: [], chat: 7, fdc: true, next: ['Como funciona o HYPAR?', 'O que inclui a assinatura?'] }); }
  if (p.startsWith('/api/perfil') && init.method === 'POST') { PP.push(JSON.parse(init.body)); return R({ ready: true, updated_at: '2026-12-08T04:00:00Z', pendente: true, perfil: { resumo: 'Você parece gostar de estranheza.', itens: [{ id: 'emocao-estranheza', cat: 'emocao', t: 'Estranheza', d: 'x', tipo: 'busca', filmes: [], forca: 2, s: 'ok' }], referencias: [], rejeitados: [], nuances: [] } }); }
  if (p.startsWith('/api/perfil')) return R({ ready: true, updated_at: '2026-12-08T04:00:00Z', perfil: { resumo: 'Você parece gostar de estranheza.', itens: [{ id: 'emocao-estranheza', cat: 'emocao', t: 'Estranheza', d: 'Você falou disso.', tipo: 'busca', filmes: ['Borgman'], forca: 2 }], referencias: [], rejeitados: [], nuances: [] } });
  if (p.startsWith('/api/carteira') && init.method === 'POST') { posts.push({ carteira: JSON.parse(init.body) }); return R({ ok: true }); }
  if (p.startsWith('/api/carteira')) return R({ ready: true, sub: true, balance: 16, earned: 16, spent: 0, notices: [{ id: 1, delta: 3, kind: 'hypar', note: 'Sua resenha de Pi alcançou 10 HYPAR' }], rules: [{ k: 'presente', t: '🎁 Presente de assinante: +10' }, { k: 'resenha', t: '✍️ Primeira resenha: +3' }, { k: 'indicacao', t: '🤝 Amigo que assinar: +15' }], ref: { code: 'xyz12345', link: 'https://site/?ref=xyz12345', reward: 15, friends: [{ who: 'no***@ex.com', status: 'recompensada', at: new Date().toISOString() }] }, history: [{ at: new Date().toISOString(), delta: 3, kind: 'hypar', label: 'Reconhecimento da comunidade', note: 'Sua resenha de Pi alcançou 10 HYPAR' }, { at: new Date().toISOString(), delta: -2, kind: 'chat', label: 'Conversas no chat', note: '2 mensagens' }] });
  return R(p.startsWith('/api/catalog') ? [] : {});
};
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
w.HTMLFormElement.prototype.requestSubmit = function () { this.dispatchEvent(new w.Event('submit', { cancelable: true })); };
w.IntersectionObserver = class { observe() {} disconnect() {} };
w.scrollTo = () => {};
try { w.eval(app.replace(/\bawait (initSupabase|refreshMe)\(\)/g, 'await $1()')); } catch (e) { console.log('erro ao carregar:', e.message); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(300);
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const $ = (id) => w.document.getElementById(id);
ok($('chQs').querySelectorAll('button').length >= 2, 'pontos de partida aparecem antes de abrir o chat (lista padrão)');
$('chatFab').click(); await sleep(200);
ok($('dChat').querySelector('h3').textContent === 'Pergunte ao PCF', 'título "Pergunte ao PCF"');
const starts = [...$('chQs').querySelectorAll('button')];
ok(starts.length === 4 && !!$('chQs').querySelector('[data-surp]'), 'sugestões enxutas: "Me surpreenda!" + 3 pontos de partida');
ok($('chHelp').hidden && $('chCats').querySelectorAll('button').length === 4, 'dúvidas sobre o PCF ficam recolhidas (4 assuntos)');
starts.find((x) => /…$/.test(x.textContent)).click(); await sleep(20);
ok(CP.length === 0 && /^Um filme parecido com um que eu amei: $/.test($('chIn').value), 'ponto de partida com "…" só preenche a caixa para a pessoa completar');
$('chIn').value = '';
$('chMore').click(); await sleep(20);
ok(!$('chHelp').hidden && $('chMore').getAttribute('aria-expanded') === 'true', '"Dúvidas sobre o Pipoca com Feijão" abre os assuntos');
$('chCats').querySelectorAll('button')[0].click(); await sleep(20);
const qs = [...$('chHq').querySelectorAll('button')].map((b) => b.textContent);
ok(qs[0] === 'O que é o Pipoca com Feijão?', 'assunto mostra as perguntas dele');
$('chHq').querySelector('button').click(); await sleep(100);
ok(CP.length === 1 && CP[0].messages.at(-1).content === 'O que é o Pipoca com Feijão?', 'tocar numa pergunta já envia ao chat');
ok(!$('chWal').hidden && !$('chNew').hidden && $('chNew').textContent.includes('Nova conversa'), 'abaixo dos créditos: Carteira e Nova conversa (assinante)');
const nx = $('chLog').querySelectorAll('.chnext button');
ok(nx.length === 2 && nx[0].textContent === 'Como funciona o HYPAR?', 'sugestões de continuação abaixo da resposta');
ok(/não gastam crédito/.test($('chMsg').textContent), 'aviso de que dúvida sobre o FDC não gastou crédito');
nx[0].click(); await sleep(100);
ok(CP.length === 2 && CP[1].messages.at(-1).content === 'Como funciona o HYPAR?' && $('chLog').querySelectorAll('.chnext').length === 1, 'tocar numa sugestão envia e troca as sugestões');
ok(CP[0].estilo === 'duvida' && CP[1].estilo === 'duvida', 'dúvidas sobre o Pipoca com Feijão vão sem a escolha e não gastam (12/12/2026)');
$('chNew').click(); await sleep(20);
$('chIn').value = 'quero rir muito'; $('chForm').requestSubmit(); await sleep(50);
const esc = $('chLog').querySelector('.chesc');
ok(CP.length === 2 && esc && /Quero logo a indicação/.test(esc.textContent) && /Quero especificar mais/.test(esc.textContent) && /2 filmes · 2 créditos/.test(esc.textContent) && !/É só uma dúvida/.test(esc.textContent), 'pedido novo: antes de responder, botões "logo" (1 filme) e "especificar mais" (2 filmes)');
esc.querySelector('[data-e="logo"]').click(); await sleep(100);
ok(CP.length === 3 && CP[2].estilo === 'logo' && CP[2].messages.at(-1).content === 'quero rir muito' && !$('chLog').querySelector('.chesc'), 'escolher envia o pedido com o estilo');
ok(posts.some((x) => x.carteira && x.carteira.code === 'abcd2345') && !w.localStorage.getItem('fdc:ref') && !w.location.search.includes('ref='), 'link ?ref= é guardado, enviado após o login e limpo do endereço');
ok(!$('walBtn').hidden && !w.document.querySelector('[data-pack]'), 'botão Carteira ao lado do e-mail e nenhum pacote à venda');
$('walBtn').click(); await sleep(150);
const wb = $('wBody').textContent;
ok(/16/.test(wb) && /alcançou 10 HYPAR/.test(wb) && $('wLink').value.includes('ref=xyz12345') && /créditos recebidos/.test(wb) && !/2 mensagens/.test(wb) && !/<h4>Histórico/.test(wb), 'carteira: saldo, aviso, link e amigos (sem histórico)');
// Meu Perfil Cinematográfico (6D)
w.document.querySelector('[data-perfil]').click(); await sleep(150);
ok($('dPerf').open && /Você parece gostar de estranheza/.test($('pfBody').textContent) && /Experiências que você procura/.test($('pfBody').textContent) && /você procura/.test($('pfBody').textContent), 'Meu perfil: abre com resumo, categoria e tipo da emoção');
$('pfBody').querySelector('[data-pf="ok"]').click(); await sleep(100);
ok(PP.length === 1 && PP[0].action === 'item' && PP[0].s === 'ok' && PP[0].id === 'emocao-estranheza' && /Você confirmou/.test($('pfBody').textContent), 'confirmar uma percepção salva e mostra o estado');
$('pfNu').value = 'sem violência gráfica'; $('pfBody').querySelector('[data-pfnu]').click(); await sleep(100);
ok(PP.length === 2 && PP[1].action === 'nuance' && PP[1].txt === 'sem violência gráfica', 'acrescentar nuance envia o texto');
console.log(`\n${pass} ok, ${fail} falharam`); process.exit(fail ? 1 : 0);
