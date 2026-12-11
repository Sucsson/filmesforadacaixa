// Ciclo 2 (11/12/2026): Meu Perfil Cinematográfico sem dados mostra o caminho (conversar OU avaliar 3 filmes), com progresso e atalhos.
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let HIST = [], FALTA = { m: 1, msgs: 2, av: 0, avs: 3 };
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
    if (p.startsWith('/api/perfil')) return R({ ready: true, perfil: null, pouco: true, falta: FALTA });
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



const P = await import(ROOT + '/functions/_perfil.js');
const fa = P.falta(P.baseOf({ rows: [{ role: 'user' }], marks: { a: 'bom' }, feedback: {}, reviews: [] }));
ok(fa.m === 1 && fa.msgs === P.PERFIL.MIN_FALAS && fa.av === 1 && fa.avs === 3, 'servidor calcula quanto falta (mensagens e avaliações)');
const API = fs.readFileSync(ROOT + '/functions/api/perfil.js', 'utf8');
ok(/pouco: true, falta: falta\(base\)/.test(API), 'a resposta "pouco" leva o que falta');
let { d } = await abrir({ loggedIn: true, active: true, email: 'a@ex.com', nick: 'Ana', regras: true, until: '2027-01-10T00:00:00Z' });
d.querySelector('[data-perfil]').click(); await sleep(200);
const box = d.getElementById('pfBody');
ok(/ganha forma assim que você fizer uma destas/.test(box.textContent) && /1 de 2/.test(box.textContent) && /0 de 3/.test(box.textContent), 'mostra as duas trilhas com o progresso');
ok(box.querySelector('[data-pfchat].ppb') && box.querySelector('[data-pfcat]'), 'assinante: atalhos Conversar e Avaliar filmes');
FALTA = { m: 0, msgs: 2, av: 0, avs: 3 };
({ d } = await abrir({ loggedIn: true, active: false, email: 'g@ex.com', picks: { ready: true, used: 1, left: 2, trilha_left: 0, chat_left: 2, trilha_done: true } }));
d.querySelector('[data-perfil]').click(); await sleep(200);
ok(d.getElementById('pfBody').querySelector('[data-pfticket]'), 'conta grátis que fez a trilha: atalho "Avaliar meu ingresso"');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
