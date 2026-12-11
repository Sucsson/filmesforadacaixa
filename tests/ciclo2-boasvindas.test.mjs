// Ciclo 2 (10/12/2026): primeiros passos do assinante (sortear, Perfil, curador, lista), um de cada vez, com "Ocultar";
// e "Sugira um filme" como link discreto no topo do assinante. Teste de interface em jsdom.
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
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
    return R({}); };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  w.navigator.sendBeacon = (u, b) => { try { TR.push(JSON.parse(b)); } catch (e) {} return true; };
  try { w.eval(app); } catch (e) { console.log('erro ao carregar:', e.message); }
  await sleep(500); return { w, d: w.document, TR };
}
let { w, d, TR } = await abrir({ loggedIn: true, active: true, email: 'a@ex.com', nick: 'Ana', regras: true, until: '2027-01-10T00:00:00Z' });
const pp = () => d.getElementById('pp');
ok(pp() && !pp().hidden && /Primeiros passos no Acervo Completo/.test(pp().textContent) && /0 de 4/.test(pp().textContent), 'assinante vê os primeiros passos (0 de 4)');
ok(pp().querySelectorAll('.ppb').length === 1 && pp().querySelector('[data-pp-roll]'), 'um passo de cada vez: só o próximo tem botão (Sortear)');
ok(d.getElementById('pick').compareDocumentPosition(pp()) & 4, 'o quadro fica depois do filme sorteado');
pp().querySelector('[data-pp-roll]').click(); await sleep(100);
ok(/1 de 4/.test(pp().textContent) && pp().querySelector('li.ok') && pp().querySelector('[data-perfil].ppb'), 'sortear marca o 1º passo e o próximo é o Perfil');
d.querySelector('#list .acts [data-v="salvar"]').click(); await sleep(50);
ok(/2 de 4/.test(pp().textContent), 'salvar um filme marca o passo da lista');
pp().querySelector('[data-pp-fim]').click(); await sleep(50);
ok(pp().hidden, '"Ocultar" fecha o quadro');
ok(JSON.parse(w.localStorage.getItem('pcf:pp:u1') || '{}').fim, 'a escolha de ocultar fica guardada no aparelho');
({ d } = await abrir({ loggedIn: true, active: false, email: 'g@ex.com', picks: { ready: true, used: 0, left: 3, trilha_left: 1, chat_left: 2 } }));
ok(!d.getElementById('pp') || d.getElementById('pp').hidden, 'conta grátis não vê os primeiros passos');
({ d } = await abrir({ loggedIn: true, active: true, admin: true, email: 'dono@ex.com' }));
ok(!d.getElementById('pp') || d.getElementById('pp').hidden, 'o dono não vê os primeiros passos');
const H = fs.readFileSync(ROOT + '/public/index.html', 'utf8');
ok(/body:not\(\.guest\) \.rolls \.sgr\{/.test(H), '"Sugira um filme" vira link discreto no topo do assinante');
const M = await import(ROOT + '/functions/_metricas.js');
ok(M.cleanEvent({ k: 'boasvindas', s: 3, sid: 'a'.repeat(20) }) && !M.cleanEvent({ k: 'boasvindas', s: 5, sid: 'a'.repeat(20) }), 'evento boasvindas (0 a 4) aceito');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
