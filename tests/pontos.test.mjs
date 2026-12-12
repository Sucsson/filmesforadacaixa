// 11/12/2026 (André): pontos conquistados participando (créditos ganhos com resenhas, HYPAR, amigos indicados e Desafio do Mês), ao lado do nome.
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const { pontosDe } = await import(ROOT + '/functions/_comunidade.js');
const L = [{ kind: 'resenha', delta: 3 }, { kind: 'hypar', delta: 3 }, { kind: 'indicacao', delta: 10 }, { kind: 'quiz', delta: 4 }, { kind: 'quiz', delta: -1 },
  { kind: 'presente', delta: 10 }, { kind: 'anual', delta: 10 }, { kind: 'mensal', delta: 10 }, { kind: 'cartao', delta: 40 }, { kind: 'chat', delta: -1 }];
ok(pontosDe(L) === 19, 'soma só a participação (resenha, HYPAR, amigos, desafio com acertos − erros); presente, planos, compras e uso do chat não contam');
ok(pontosDe([{ kind: 'quiz', delta: -3 }]) === 0 && pontosDe([]) === 0, 'nunca negativo');
const ME = fs.readFileSync(ROOT + '/functions/api/me.js', 'utf8');
ok(/pontos: pontosDe\(/.test(ME) && /credit_ledger\?email=eq\./.test(ME), '/api/me devolve os pontos da própria conta');
const html = fs.readFileSync(ROOT + '/public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window, d = w.document;
w.__sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1', email: 'z@ex.com' } } } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => {} }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) };
const RR = (b, s = 200) => ({ ok: s < 300, status: s, json: async () => b, text: async () => JSON.stringify(b) });
w.fetch = async (url) => { const p = String(url);
  if (p.startsWith('/api/config')) return RR({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
  if (p.startsWith('/api/me')) return RR({ loggedIn: true, active: false, email: 'z@ex.com', nick: 'Zé do Picadinho', regras: true, pontos: 23, picks: { ready: true, used: 0, left: 3, trilha_left: 1 } });
  return RR({}); };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
w.IntersectionObserver = class { observe() {} disconnect() {} };
w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.requestAnimationFrame = (fn) => setTimeout(fn, 0);
w.navigator.sendBeacon = () => true;
try { w.eval(app); } catch (e) { console.log('erro ao carregar:', e.message); }
await sleep(600);
const a = d.getElementById('acct');
ok(a && /Zé do Picadinho/.test(a.textContent) && a.querySelector('.emr .apts') && /🏆 23 pontos/.test(a.querySelector('.apts').textContent), 'ao lado do nome: 🏆 23 pontos');
console.log(f ? `${f} falharam` : 'todos ok'); process.exit(f ? 1 : 0);
