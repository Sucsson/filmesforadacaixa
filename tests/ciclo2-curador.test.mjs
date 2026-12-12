// Ciclo 2 (11/12/2026): primeira conversa do assinante com o curador: apresentação curta (como funciona e custo) e pontos de partida novos.
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let HIST = [];
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const CATALOG = (await import(ROOT + '/functions/_catalog.js')).default;
const rows = CATALOG.slice(0, 8).map((d) => [...d, '', 'E', '', '', '', '', '', '', '', [], 7, '', '']);
const html = fs.readFileSync(ROOT + '/public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function abrir(me) {
  const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; const TR = [];
  w.__sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1', email: 'a@ex.com' } } } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => {} }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }), upsert: async () => ({}) }) };
  const R = (b) => ({ ok: true, status: 200, json: async () => b, text: async () => JSON.stringify(b) });
  w.fetch = async (url, init = {}) => { const p = String(url);
    if (p.startsWith('/api/track')) { TR.push(JSON.parse(init.body || '{}')); return R({}); }
    if (p.startsWith('/api/config')) return R({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
    if (p.startsWith('/api/me')) return R(me);
    if (p.startsWith('/api/catalog')) return R(rows);
    if (p.startsWith('/api/chat')) return R({ chat: 5, on: true, history: HIST });
    return R({}); };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  w.navigator.sendBeacon = (u, b) => { try { TR.push(JSON.parse(b)); } catch (e) {} return true; };
  try { w.eval(app); } catch (e) { console.log('erro ao carregar:', e.message); }
  await sleep(500); return { w, d: w.document, TR };
}


HIST = [];
let { w, d } = await abrir({ loggedIn: true, active: true, email: 'a@ex.com', nick: 'Ana', regras: true, until: '2027-01-10T00:00:00Z' });
d.getElementById('chatFab').click(); await sleep(150);
const intro = d.querySelector('#chLog .chm.intro');
ok(intro && /Seu curador está pronto/.test(intro.textContent) && /Cada filme indicado usa 1 crédito \(você tem 5\)/.test(intro.textContent) && /não gastam/.test(intro.textContent), 'assinante sem conversas: apresentação do curador com o custo e o saldo');
const qs = [...d.querySelectorAll('#chQs button')].map((b) => b.textContent);
ok(qs.includes('Um filme parecido com um que eu amei: …') && qs.includes('Quero algo para hoje à noite, a dois ou em grupo'), 'pontos de partida novos');
[...d.querySelectorAll('#chQs button')].find((b) => /amei/.test(b.textContent)).click(); await sleep(20);
ok(d.getElementById('chIn').value === 'Um filme parecido com um que eu amei: ', 'o ponto de partida com "…" só preenche a caixa');
HIST = [{ role: 'user', content: 'oi', at: '2026-12-01T10:00:00Z' }, { role: 'assistant', content: 'Olá', at: '2026-12-01T10:00:05Z' }];
({ w, d } = await abrir({ loggedIn: true, active: true, email: 'b@ex.com', nick: 'Bia', regras: true, until: '2027-01-10T00:00:00Z' }));
d.getElementById('chatFab').click(); await sleep(150);
ok(!d.querySelector('#chLog .chm.intro'), 'quem já conversou não vê a apresentação de novo');
HIST = [];
({ w, d } = await abrir({ loggedIn: true, active: false, email: 'g@ex.com', picks: { ready: true, used: 0, left: 3, trilha_left: 1, chat_left: 2 } }));
d.getElementById('chatFab').click(); await sleep(150);
ok(!d.querySelector('#chLog .chm.intro'), 'conta grátis não vê a apresentação de créditos (o chat dela não usa créditos)');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
