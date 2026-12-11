// 11/12/2026 (André): conta grátis sem indicações sobrando vê os 3 filmes no formato do card do assinante, lado a lado,
// sem o botão "Ver minhas indicações".
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const CATALOG = (await import(ROOT + '/functions/_catalog.js')).default;
const html = fs.readFileSync(ROOT + '/public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window, d = w.document;
const mk = (x, fe) => ({ t: x[0], y: x[4], c: x[5], g: x[8], m: x[11], r: x[9], s: x[7], o: x[10], p: 'E', l: '', fe, ex: 'r', pm: 'E', a: null, b: null });
const F = [mk(CATALOG[0], 5), mk(CATALOG[1], 8), mk(CATALOG[2], 10)];
let gets = 0;
w.__sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1', email: 'z@ex.com' } } } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => {} }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) };
const RR = (b, s = 200) => ({ ok: s < 300, status: s, json: async () => b, text: async () => JSON.stringify(b) });
const picks = { ready: true, used: 3, left: 0, trilha_done: true, trilha_left: 0, chat_left: 0, paid: 0, chat_credits: 0, pend: 0 };
w.fetch = async (url, init = {}) => { const p = String(url);
  if (p.startsWith('/api/config')) return RR({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
  if (p.startsWith('/api/me')) return RR({ loggedIn: true, active: false, email: 'z@ex.com', nick: 'Zé', regras: true, picks });
  if (p.startsWith('/api/catalog')) return RR(CATALOG.slice(0, 5));
  if (p.startsWith('/api/trilha') && (!init.method || init.method === 'GET')) { gets++; return RR({ film: F[0], films: F, pend: 0, picks }); }
  return RR({}); };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
w.IntersectionObserver = class { observe() {} disconnect() {} };
w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.requestAnimationFrame = (fn) => setTimeout(fn, 0);
w.navigator.sendBeacon = () => true;
try { w.eval(app); } catch (e) { console.log('erro ao carregar:', e.message); }
await sleep(700);
const q = [...d.querySelectorAll('.fb')].find((x) => x.querySelector('.qcards'));
if (process.env.SNAP) fs.writeFileSync(process.env.SNAP + '-qind.html', dom.serialize());
ok(q && q.querySelectorAll('.qcards > li').length === 3, 'os 3 filmes aparecem em cards');
ok(q && [...q.querySelectorAll('.qcards > li')].every((li) => li.querySelector('.acts [data-v="bom"]') && li.querySelector('.acts [data-v="salvar"]') && li.querySelector('a[data-onde]') && li.querySelector('.sy')), 'mesmo formato do card do assinante (sinopse, 👍/👎, Salvar, Onde assistir)');
ok(q && !q.querySelector('[data-ticket]') && !q.querySelector('.fbt'), 'sem "Ver minhas indicações" e sem os canhotos');
ok(q && q.querySelector('[data-paywall]'), 'oferta continua logo abaixo');
ok(gets === 1, 'busca os filmes uma vez só');
q.querySelector('.qcards > li .acts [data-v="salvar"]').click(); await sleep(20);
const q2 = [...d.querySelectorAll('.fb')].find((x) => x.querySelector('.qcards'));
ok(q2.querySelector('.qcards > li .acts [data-v="salvar"]').getAttribute('aria-pressed') === 'true', 'Salvar funciona no card');
const css = fs.readFileSync(ROOT + '/public/index.html', 'utf8');
ok(/\.qind ul\.qcards\{display:flex;gap:12px;overflow-x:auto/.test(css) && /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/.test(css), 'lado a lado: rolagem horizontal no celular, 3 colunas no computador');
console.log(f ? `${f} falharam` : 'todos ok'); process.exit(f ? 1 : 0);
