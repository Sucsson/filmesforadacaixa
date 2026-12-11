// 11/12/2026 (André): a 1ª indicação da trilha aparece SEM e-mail; o e-mail libera as outras duas.
// Um navegador vê sempre o mesmo filme; uma rede, no máximo PREVIA_IP_DIA por dia; o filme visto vira a indicação 1 de 3.
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ADMIN_EMAIL: 'dono@site.test' };
const T = { free_picks: [], trail_answers: [], events: [] };
const tokens = { tA: 'ana@ex.com' };
let EVENTS_OFF = false;
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const likeRx = (v) => new RegExp('^' + v.split('*').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.pathname === '/auth/v1/user') { const e = tokens[(init.headers.authorization || '').slice(7)]; return e ? J({ id: 'id-' + e, email: e }) : J({}, 401); }
  if (u.pathname.startsWith('/rest/v1/rpc/')) {
    const fn = u.pathname.split('/').pop();
    if (fn === 'free_pick_status') { const n = T.free_picks.length; return J({ used: n, left: 3 - n, trilha_done: n > 0, trilha_left: n ? 0 : 1, chat_left: 0, trilha_title: n ? T.free_picks[0].title : null }); }
    if (fn === 'use_trilha_picks') { if (T.free_picks.length) return J({ ok: true, again: true, titles: T.free_picks.map((r) => r.title) }); body.p_titles.forEach((t) => T.free_picks.push({ email: body.p_email, title: t, source: 'x' })); return J({ ok: true, titles: body.p_titles }); }
    return J(null);
  }
  if (u.pathname.startsWith('/rest/v1/')) {
    const t = u.pathname.slice(9); T[t] ||= [];
    if (t === 'events' && EVENTS_OFF) return J({ message: 'fora' }, 500);
    if (m === 'GET') {
      let rows = T[t];
      for (const [k, v] of u.searchParams) {
        if (['select', 'limit', 'order'].includes(k)) continue;
        const i = v.indexOf('.'), op = v.slice(0, i), val = v.slice(i + 1);
        rows = rows.filter((r) => op === 'eq' ? String(r[k]) === val : op === 'like' ? likeRx(val).test(String(r[k])) : op === 'gte' ? String(r[k] || '9') >= val : true);
      }
      const lim = +u.searchParams.get('limit') || 1e9; return J(rows.slice(0, lim));
    }
    if (m === 'POST') { (Array.isArray(body) ? body : [body]).forEach((r) => T[t].push({ created_at: new Date().toISOString(), ...r })); return J([]); }
    return J([]);
  }
  throw new Error('fetch não simulado: ' + url);
};
const trl = await import(ROOT + '/functions/api/trilha.js');
const CATALOG = (await import(ROOT + '/functions/_catalog.js')).default;
const post = async (body, { tok, ip = '1.1.1.1' } = {}) => {
  const h = { 'content-type': 'application/json', 'cf-connecting-ip': ip }; if (tok) h.authorization = 'Bearer ' + tok;
  const r = await trl.onRequestPost({ request: new Request('https://s.test/api/trilha', { method: 'POST', headers: h, body: JSON.stringify(body) }), env });
  return { s: r.status, j: await r.json() };
};
const V = (n) => ('navegador' + n).padEnd(20, 'x');

let r = await post({ answers: 'eTldxoc', vid: V(1), previa: true });
ok(r.s === 200 && r.j.film && r.j.pv && r.j.previa && CATALOG.some((d) => d[0] === r.j.film.t), 'visitante sem e-mail recebe a 1ª indicação (filme do catálogo, com o ingresso assinado)');
ok(r.j.film.cu && r.j.film.cu.length > 20, 'a prévia já traz o "Por que indicamos"');
const t1 = r.j.film.t, pv1 = r.j.pv;
ok(T.events.length === 1 && !T.events[0].detail.includes('1.1.1.1') && !T.events[0].detail.includes(V(1)), 'registro guarda só resumos (hash), nunca o IP nem o navegador');
r = await post({ answers: 'rElfxxm', vid: V(1), previa: true }, { ip: '9.9.9.9' });
ok(r.s === 200 && r.j.film.t === t1 && T.events.length === 1, 'mesmo navegador refazendo a trilha (até de outra rede) vê o mesmo filme');
r = await post({ answers: 'eTldxoc', vid: V(2), previa: true }); ok(r.s === 200, '2º navegador na mesma rede: ok');
r = await post({ answers: 'eTldxoc', vid: V(3), previa: true }); ok(r.s === 200, '3º navegador na mesma rede: ok');
r = await post({ answers: 'eTldxoc', vid: V(4), previa: true }); ok(r.s === 429 && r.j.error === 'previa_limite', `4º navegador na mesma rede no mesmo dia: bloqueado (limite ${trl.PREVIA_IP_DIA})`);
r = await post({ answers: 'eTldxoc', vid: 'curto', previa: true }, { ip: '2.2.2.2' }); ok(r.s === 400, 'sem identificador de navegador válido: recusado');
r = await post({ answers: 'eTldxoc' }); ok(r.s === 401, 'sem "previa": continua exigindo login');
EVENTS_OFF = true; r = await post({ answers: 'eTldxoc', vid: V(5), previa: true }, { ip: '3.3.3.3' }); EVENTS_OFF = false;
ok(r.s === 503, 'sem conseguir registrar, não mostra (a tela pede o e-mail)');

r = await post({ answers: 'eTldxoc', previa: pv1 }, { tok: 'tA' });
ok(r.s === 200 && r.j.films && r.j.films[0].t === t1 && r.j.films.length === 1 && r.j.pend === 2, 'ao criar a conta, o filme visto vira a indicação 1 de 3 e os outros 2 ficam guardados para o resgate (Plano V5)');
const falso = Buffer.from(CATALOG[3][0]).toString('base64url') + '.' + '0'.repeat(24);
ok((await trl.lePrevia(env, falso)) === null && (await trl.lePrevia(env, pv1))[0] === t1, 'ingresso adulterado é ignorado (não dá para escolher o filme grátis)');

// Tela do visitante
const html = fs.readFileSync(ROOT + '/public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
const sleep = (ms) => new Promise((o) => setTimeout(o, ms));
const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window, d = w.document; let sent = null, otp = null;
w.__sb = { auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signInWithOtp: async (o) => { otp = o; return {}; }, signOut: async () => {} } };
const RR = (b, s = 200) => ({ ok: s < 300, status: s, json: async () => b, text: async () => JSON.stringify(b) });
let LIMITE = false;
w.fetch = async (url, init = {}) => { const p = String(url);
  if (p.startsWith('/api/config')) return RR({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
  if (p.startsWith('/api/me')) return RR({ loggedIn: false });
  if (p.startsWith('/api/trilha') && init.method === 'POST') { sent = JSON.parse(init.body); if (LIMITE) return RR({ error: 'previa_limite' }, 429); const x = await post(sent, { ip: '7.7.7.7' }); return RR(x.j, x.s); }
  return RR({}); };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
w.IntersectionObserver = class { observe() {} disconnect() {} };
w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.requestAnimationFrame = (fn) => setTimeout(fn, 0);
w.navigator.sendBeacon = () => true;
try { w.eval(app); } catch (e) { console.log('erro ao carregar:', e.message); }
await sleep(500);
const fazer = async () => { d.querySelector('[data-trilha]').click(); await sleep(50); const b = d.getElementById('trBody');
  for (let i = 0; i < 7; i++) { b.querySelector('[data-a]').click(); await sleep(10); if (b.querySelector('[data-cont]')) { b.querySelector('[data-cont]').click(); await sleep(10); } b.querySelector('[data-next]').click(); await sleep(10); }
  await sleep(1700); return b; };
let body = await fazer();
ok(sent && sent.previa === true && /^[A-Za-z0-9]{16,40}$/.test(sent.vid) && sent.answers.split('-').length === 7, 'visitante: as respostas vão ao servidor com o identificador do navegador, sem login');
if (process.env.SNAP) fs.writeFileSync(process.env.SNAP + '-previa.html', dom.serialize());
const tk = body.querySelectorAll('.tkc');
ok(tk.length === 1 && /Indicação grátis 1 de 3/.test(tk[0].textContent) && /Por que indicamos/.test(tk[0].textContent), 'aparece o ingresso 1 de 3 com o "Por que indicamos"');
ok(!tk[0].querySelector('.row') && !tk[0].querySelector('.tkfb'), 'sem botões de salvar/avaliar antes da conta');
// 11/12/2026 (André): ingresso → página explicando a plataforma → como resgatar os outros 2 (com o pedido de e-mail)
ok(!body.querySelector('#trMail') && body.querySelector('[data-prv="plat"]'), 'depois do ingresso, "Continuar" (sem pedir e-mail ainda)');
ok(/convergência de Premissa, Emoção e Feijão/.test(body.querySelector('.trponte').textContent) && /2 ingressos gratuitos/.test(body.textContent) && /Resgatar meu 2º ingresso no chat/.test(body.querySelector('[data-prv="resgate"]').textContent), 'Plano V5: leitura do critério e ponte para o 2º ingresso no chat');
ok(tk[0].querySelector('.tkcv') && /Premissa/.test(tk[0].querySelector('.tkcv').textContent) && /Feijão/.test(tk[0].querySelector('.tkcv').textContent), 'Plano V5: ingresso com o bloco Premissa · Emoção · Feijão');
ok(w.localStorage.getItem('pcf:resgatou') && !d.body.classList.contains('entrada'), 'resgatou o 1º: a página atrás volta a ser a completa');
body.querySelector('[data-prv="plat"]').click(); await sleep(30);
ok(/Como o Pipoca com Feijão funciona/.test(body.textContent) && /Grau de Feijão/.test(body.textContent) && /Não exibimos os filmes aqui/.test(body.textContent) && body.querySelector('[data-prv="resgate"]'), 'página que explica a plataforma');
body.querySelector('[data-prv="resgate"]').click(); await sleep(30);
ok(/Como resgatar os outros 2/.test(body.textContent) && body.querySelector('#trMail') && body.querySelectorAll('.trres3 li').length === 3, 'depois, como resgatar os outros 2: 3 passos e o pedido de e-mail');
d.getElementById('trEmail').value = 'novo@ex.com'; body.querySelector('#trMail').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); await sleep(50);
ok(otp && /\?trilha=([A-Za-z*]{1,5}-){6}[A-Za-z*]{1,5}&pv=/.test(otp.options.emailRedirectTo), 'o link do e-mail leva as respostas e o filme visto (funciona em outro aparelho)');
d.getElementById('dTrilha').close();
d.querySelector('[data-trilha]').click(); await sleep(50);
ok(d.getElementById('trBody').querySelectorAll('.tkc').length === 1 && d.getElementById('trBody').querySelector('[data-prv="plat"]'), 'reabrir a trilha mostra o mesmo ingresso, sem nova pergunta');
w.localStorage.removeItem('fdc:trilha'); d.getElementById('dTrilha').close(); LIMITE = true;
body = await fazer();
ok(!body.querySelector('.tkc') && body.querySelector('#trMail'), 'limite da rede: a tela pede o e-mail como antes');
const A = fs.readFileSync(ROOT + '/public/termos.html', 'utf8');
ok(/1ª indicação sem cadastro/.test(A) && /nunca o endereço de IP/.test(A), 'Política de Privacidade explica o registro');
console.log(f ? `${f} falharam` : 'todos ok'); process.exit(f ? 1 : 0);
