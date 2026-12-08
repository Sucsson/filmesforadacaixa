// Etapa 6F (celular) em jsdom: página começa no topo, chat trava a página e rola só por dentro, arrasto do botão do chat
// dentro da tela e sem abrir o chat, e "VOLTAR AO CATÁLOGO" na comunidade.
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
w.matchMedia = (q) => ({ matches: /max-width/.test(q), addEventListener() {}, addListener() {} });
w.HTMLFormElement.prototype.requestSubmit = function () { this.dispatchEvent(new w.Event('submit', { cancelable: true })); };
w.IntersectionObserver = class { observe() {} disconnect() {} };
let PAGE = 0; w.scrollTo = () => { PAGE++; };
Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true }); Object.defineProperty(w, 'innerHeight', { value: 800, configurable: true });
w.requestAnimationFrame = (f) => setTimeout(f, 0); w.cancelAnimationFrame = (i) => clearTimeout(i);
w.HTMLElement.prototype.setPointerCapture = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};

try { w.eval(app.replace(/\bawait (initSupabase|refreshMe)\(\)/g, 'await $1()')); } catch (e) { console.log('erro ao carregar:', e.message); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(300);
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const $ = (id) => w.document.getElementById(id);
ok(/history\.scrollRestoration = 'manual'/.test(app) && /if \(!location\.hash\) scrollTo\(0, 0\)/.test(app) && /pageshow/.test(app), 'ao atualizar, a página começa no topo (rolagem antiga não volta)');
// arrasto do botão do chat
const fab = $('chatFab'); fab.hidden = false;
Object.defineProperty(fab, 'offsetWidth', { value: 72 }); Object.defineProperty(fab, 'offsetHeight', { value: 72 });
let RB = { left: 300, top: 600, width: 72, height: 72 }; fab.getBoundingClientRect = () => ({ ...RB, right: RB.left + 72, bottom: RB.top + 72 });
const pe = (type, x, y) => { const e = new w.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }); Object.defineProperty(e, 'pointerId', { value: 1 }); Object.defineProperty(e, 'pointerType', { value: 'touch' }); fab.dispatchEvent(e); };
pe('pointerdown', 330, 630); pe('pointermove', 332, 631); await sleep(10);
ok(!fab.style.left, 'toque parado (menos de 6 px) não move o botão');
pe('pointermove', -500, 5000); await sleep(10);
ok(fab.style.left === '8px' && fab.style.top === (800 - 72 - 8) + 'px', 'arrastar para fora da tela: o botão fica dentro dos limites');
RB = { left: 8, top: 720, width: 72, height: 72 };
pe('pointerup', -500, 5000); await sleep(10);
fab.click(); await sleep(50);
ok(!$('dChat').open && JSON.parse(w.localStorage.getItem('fdc:fab')).x === 8 / 390, 'soltar depois de arrastar não abre o chat e guarda a posição na lateral');
const tm = new w.Event('touchmove', { bubbles: true, cancelable: true }); pe('pointerdown', 40, 750); fab.dispatchEvent(tm); pe('pointerup', 40, 750);
ok(tm.defaultPrevented, 'enquanto o dedo está no botão, a página não rola (iOS)');
// chat: trava a página e rola por dentro
w.scrollY = 1234; PAGE = 0;
fab.click(); await sleep(200);
ok($('dChat').open && w.document.body.style.position === 'fixed' && w.document.body.style.top === '0px' && w.document.body.style.bottom === '0px' && w.document.body.style.overflow === 'hidden', 'chat aberto: a página de trás fica travada no lugar');
let inner = 0; $('chLog').scrollTo = () => { inner++; };
$('chIn').value = 'quero algo estranho'; $('chForm').requestSubmit(); await sleep(150);
ok(PAGE === 0 && inner >= 1, 'enviar mensagem rola só dentro do chat (a página não se mexe)');
$('dChat').close(); $('dChat').dispatchEvent(new w.Event('close')); await sleep(20);
ok(w.document.body.style.position === '' && PAGE === 1, 'fechar o chat destrava e devolve a página ao mesmo lugar');
// comunidade: VOLTAR AO CATÁLOGO
const cb = $('comuBtn');
ok(/VOLTAR AO CATÁLOGO/.test(cb.innerHTML) && /\.comub\.on \.cvolta\{display:flex/.test(html), 'botão da comunidade tem o "VOLTAR AO CATÁLOGO" (aparece no celular dentro da comunidade)');
w.document.body.classList.add('cmode'); w.history.pushState(null, '', '/#comunidade');
cb.click(); await sleep(50);
ok(!w.document.body.classList.contains('cmode') && !w.location.hash, 'tocar em VOLTAR AO CATÁLOGO sai da comunidade e volta ao catálogo');
console.log(`\n${pass} ok, ${fail} falharam`); process.exit(fail ? 1 : 0);
