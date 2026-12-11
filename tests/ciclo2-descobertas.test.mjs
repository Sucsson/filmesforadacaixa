// Ciclo 2 (10/12/2026): aba "descobertas" com os filmes que a plataforma indicou (curador, sorteios, trilha), mais recentes primeiro.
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

const T1 = rows[2][0], T2 = rows[5][0];
HIST = [{ role: 'user', content: 'quero algo estranho', at: '2026-12-01T10:00:00Z' }, { role: 'assistant', content: 'Que tal…', at: '2026-12-01T10:00:05Z', films: [{ t: T1 }] }];
let { w, d } = await abrir({ loggedIn: true, active: true, email: 'a@ex.com', nick: 'Ana', regras: true, until: '2027-01-10T00:00:00Z' });
const btn = () => d.querySelector('#stats [data-tab="desc"]');
ok(btn() && /descobertas/.test(btn().textContent) && btn().querySelector('b').textContent === '1', 'aba "descobertas" com 1 filme indicado pelo curador');
w.localStorage.setItem('pcf:desc', JSON.stringify({ [T2]: { o: 'sorteio', at: Date.parse('2026-12-05T10:00:00Z') } }));
btn().click(); await sleep(80);
const cards = [...d.querySelectorAll('#list ul > li')];
ok(cards.length === 2, 'mostra os filmes do curador e do sorteio (2)');
ok(cards[0].querySelector('.acts').dataset.t === T2 && /Sorteado/.test(cards[0].querySelector('.dorig').textContent), 'mais recente primeiro, com a origem (🎲 Sorteado)');
ok(/Indicado pelo curador · 01\/12/.test(cards[1].querySelector('.dorig').textContent), 'origem e data do filme do curador');
w.localStorage.setItem('pcf:desc', '{}');
({ w, d } = await abrir({ loggedIn: true, active: true, email: 'b@ex.com', nick: 'Bia', regras: true, until: '2027-01-10T00:00:00Z' }));
const A = fs.readFileSync(ROOT + '/public/app.js', 'utf8');
ok(/descAdd\(PICK\[0\], 'sorteio'\)/.test(A) && /descAdd\(d\[0\], 'gosto'\)/.test(A) && /descAdd\((j\.film|f)\.t, 'trilha'\)/.test(A), 'sorteio, sorteio pelo gosto e trilha entram nas descobertas');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
