// Briefing do funil (11/12/2026): as 3 indicações grátis saem juntas no fim da trilha, cada uma com direção e
// justificativa editorial; tela de preparação ligada às respostas; oferta logo depois; contas antigas preservadas.
// Supabase simulado; as regras de use_trilha_picks (supabase/etapa18.sql) foram testadas num Postgres 16 real.
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ADMIN_EMAIL: 'dono@site.test' };
const T = { free_picks: [], trail_answers: [], events: [], subscriptions: [], credits: [], chat_credits: [] };
const tokens = { tA: 'ana@ex.com', tB: 'bia@ex.com', tC: 'cai@ex.com', tD: 'dan@ex.com' };
let SQL18 = true;
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
function status(e) {
  const mine = T.free_picks.filter((r) => r.email === e), ntr = mine.filter((r) => r.source === 'trilha').length, nch = mine.filter((r) => r.source === 'chat').length;
  const tot = Math.max(0, 3 - ntr - nch);
  return { used: Math.min(3, ntr + nch), left: tot, trilha_done: ntr > 0, trilha_title: (mine.find((r) => r.source === 'trilha') || {}).title || null,
    trilha_left: ntr === 0 && tot > 0 ? 1 : 0, chat_left: Math.max(0, Math.min(2 - nch, tot - (ntr ? 0 : 1))),
    paid: (T.credits.find((r) => r.email === e) || {}).balance || 0, chat_credits: 0 };
}
function useTres(e, titles) { // imitação de supabase/etapa18.sql
  const mine = T.free_picks.filter((r) => r.email === e);
  if (mine.some((r) => r.source === 'trilha')) return { ok: true, again: true, titles: [...mine.filter((r) => r.source === 'trilha'), ...mine.filter((r) => String(r.conv_id || '').startsWith('trilha:'))].map((r) => r.title) };
  const st = status(e); if (!st.trilha_left) return { ok: false };
  const n = Math.min(st.left, titles.length, 3); if (n < 1) return { ok: false };
  T.free_picks.push({ email: e, source: 'trilha', title: titles[0] });
  for (let i = 2; i <= n; i++) T.free_picks.push({ email: e, source: 'chat', title: titles[i - 1], conv_id: 'trilha:' + i });
  return { ok: true, titles: titles.slice(0, n) };
}
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.pathname === '/auth/v1/user') { const e = tokens[(init.headers.authorization || '').slice(7)]; return e ? J({ id: 'id-' + e, email: e }) : J({}, 401); }
  if (u.pathname.startsWith('/rest/v1/rpc/')) {
    const fn = u.pathname.split('/').pop();
    if (fn === 'free_pick_status') return J(status(body.p_email));
    if (fn === 'use_trilha_picks') return SQL18 ? J(useTres(body.p_email, body.p_titles)) : J({ code: 'PGRST202', message: 'not found' }, 404);
    if (fn === 'use_free_pick') { const e = body.p_email; if (T.free_picks.some((r) => r.email === e && r.source === 'trilha')) return J({ ok: true, again: true }); if (!status(e).trilha_left) return J({ ok: false }); T.free_picks.push({ email: e, source: 'trilha', title: body.p_title }); return J({ ok: true }); }
    return J(null);
  }
  if (u.pathname.startsWith('/rest/v1/')) {
    const t = u.pathname.slice(9); T[t] ||= [];
    if (m === 'GET') { const em = u.searchParams.get('email'); return J(T[t].filter((r) => !em || 'eq.' + r.email === em)); }
    if (m === 'POST') { (Array.isArray(body) ? body : [body]).forEach((r) => T[t].push(r)); return J([]); }
    if (m === 'PATCH') { // filtros eq. (email, conv_id), como o PostgREST
      const f = [...u.searchParams].filter(([k, v]) => v.startsWith('eq.')).map(([k, v]) => [k, v.slice(3)]);
      const hit = T[t].filter((r) => f.every(([k, v]) => String(r[k]) === v)); hit.forEach((r) => Object.assign(r, body));
      return J(hit);
    }
    return J([]);
  }
  throw new Error('fetch não simulado: ' + url);
};
const R = ROOT + '/functions';
const trl = await import(R + '/api/trilha.js');
const { choose3, choose } = await import(R + '/_trilha.js');
const { PESADO } = await import(R + '/_pesado.js');
const CATALOG = (await import(R + '/_catalog.js')).default;
const TEC = (await import(R + '/_tecnica.js')).default;
const call = async (body, tok) => { const req = new Request('https://s.test/api/trilha', { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); const r = await (body ? trl.onRequestPost : trl.onRequestGet)({ request: req, env }); return { s: r.status, j: await r.json() }; };

// 1. Escolha dos 3 filmes
let dist = true, pes = 0, cat = true;
for (let i = 0; i < 150; i++) {
  const a = ['eTldxoc', 'rElfxxm', 'pXfsnol', 'g*mabum', 'bRlsxxc'][i % 5];
  const r = choose3(a, Math.random, { pesado: PESADO });
  if (r.length !== 3 || new Set(r.map((x) => x.d[0])).size !== 3) dist = false;
  if (!r.every((x) => CATALOG.includes(x.d))) cat = false;
  if ((a[2] === 'l' || a[3] === 'f') && r.some((x) => PESADO[x.d[0]])) pes++;
}
ok(dist, 'sempre 3 filmes, sem repetir');
ok(cat, 'os 3 são filmes do catálogo (nada inventado)');
ok(pes === 0, '"Leve, por favor" e "Em família" nunca recebem filme com aviso de conteúdo pesado');
ok(choose3('eTldxoc', () => 0)[0].d === choose('eTldxoc', () => 0).d, 'a 1ª indicação é a mesma escolha de antes (card de demonstração continua valendo)');

// 2. Servidor: conta nova reserva as 3 (Plano V5: resgate progressivo; o 1º na hora, o 2º e o 3º ficam guardados)
let r = await call({ answers: 'eTldxoc' }, 'tA');
ok(r.s === 200 && r.j.films && r.j.films.length === 1 && r.j.pend === 2 && T.free_picks.filter((x) => x.email === 'ana@ex.com').length === 3, 'conta nova: 1º ingresso na hora e os outros 2 reservados (contagem igual)');
r = await call({ resgate: 3 }, 'tA');
ok(r.s === 409, 'não resgata o 3º antes do 2º');
r = await call({ resgate: 2, ajuste: { k: 'feijao', d: '+' } }, 'tA');
ok(r.s === 200 && r.j.films.length === 2 && r.j.pend === 1 && r.j.films[1].aj && r.j.films[1].aj.k === 'feijao', '2º ingresso resgatado com o ajuste pedido');
const g1 = r.j.films[0].fe, g2 = r.j.films[1].fe;
ok(!g1 || !g2 || g2 >= g1, 'pedir mais feijão não devolve um filme com menos feijão que o 1º');
r = await call({ resgate: 2, ajuste: { k: 'manter' } }, 'tA');
ok(r.s === 200 && r.j.again && r.j.films.length === 2, 'resgatar o 2º de novo não troca o filme');
r = await call({ resgate: 3 }, 'tA');
ok(r.s === 200 && r.j.films.length === 3 && r.j.pend === 0 && new Set(r.j.films.map((x) => x.t)).size === 3, '3º ingresso fecha a rodada, sem repetir filme');
ok(r.j.films.every((x) => x.pm && x.ex !== undefined), 'cada ingresso traz Premissa e Emoção para o bloco de convergência');
ok(r.j.films.every((x) => typeof x.cu === 'string' && x.cu.length > 20), 'cada ingresso traz a justificativa editorial da curadoria');
ok(r.j.films.filter((x) => x.di).length >= 2 && r.j.films.every((x) => !x.di || x.di === ((await_tec()[x.t] || {}).di || '').trim()), 'direção vem da ficha técnica (sem ficha, fica vazia)');
ok(r.j.picks.left === 0 && r.j.picks.chat_left === 0 && r.j.picks.used === 3, 'depois da trilha: 3 de 3 usadas, nada sobra no chat');
const t3 = r.j.films.map((x) => x.t);
r = await call({ answers: 'pXfsnol' }, 'tA');
ok(r.s === 200 && r.j.again && JSON.stringify(r.j.films.map((x) => x.t)) === JSON.stringify(t3) && T.free_picks.filter((x) => x.email === 'ana@ex.com').length === 3, 'refazer a trilha devolve os mesmos 3, sem gastar de novo');
r = await call(null, 'tA');
ok(r.s === 200 && JSON.stringify(r.j.films.map((x) => x.t)) === JSON.stringify(t3), 'GET mostra os 3 ingressos de novo (outro aparelho)');

// 3. Contas antigas
T.free_picks.push({ email: 'bia@ex.com', source: 'trilha', title: CATALOG[5][0] });
r = await call(null, 'tB');
ok(r.s === 200 && r.j.films.length === 1 && r.j.picks.chat_left === 2, 'quem já fez a trilha no modelo antigo continua com 1 ingresso e 2 pelo chat');
T.free_picks.push({ email: 'cai@ex.com', source: 'chat', title: CATALOG[9][0], conv_id: 'c1' }); T.credits.push({ email: 'cai@ex.com', balance: 4 });
r = await call({ answers: 'eTldxoc' }, 'tC');
ok(r.s === 200 && r.j.films.length === 1 && r.j.pend === 1 && T.credits[0].balance === 4, 'quem já usou 1 no chat recebe só as 2 que restam (1 na hora e 1 para resgatar), sem tocar em indicações compradas');

// 4. Antes de rodar o etapa18.sql: segue o jeito antigo
SQL18 = false;
r = await call({ answers: 'eTldxoc' }, 'tD');
ok(r.s === 200 && r.j.film && (!r.j.films || r.j.films.length === 1) && T.free_picks.filter((x) => x.email === 'dan@ex.com').length === 1, 'sem o etapa18.sql: 1 ingresso como antes, nada quebra');

// 5. SQL e Painel
const sql = fs.readFileSync(ROOT + '/supabase/etapa18.sql', 'utf8'), av = fs.readFileSync(R + '/_avisos.js', 'utf8');
ok(/use_trilha_picks/.test(sql) && /fdc_trilha_tres/.test(sql) && !/credits set balance/.test(sql), 'SQL cria a função e a prova, e não mexe em créditos');
ok(/\['etapa18', 'supabase\/etapa18\.sql'.*rpc\/fdc_trilha_tres/.test(av), 'etapa18.sql aparece na aba 🗄️ Supabase');

// 6. Tela: preparação, 3 ingressos com "Por que indicamos" e oferta logo depois
const html = fs.readFileSync(ROOT + '/public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
const sleep = (ms) => new Promise((ok2) => setTimeout(ok2, ms));
const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window, d = w.document; let posted = null;
const FILMS = (await call(null, 'tA')).j;
const picks0 = { ready: true, used: 0, left: 3, trilha_done: false, trilha_left: 1, chat_left: 0, paid: 0, chat_credits: 0 };
w.__sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1', email: 'z@ex.com' } } } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => {} }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) };
const RR = (b, s = 200) => ({ ok: s < 300, status: s, json: async () => b, text: async () => JSON.stringify(b) });
w.fetch = async (url, init = {}) => { const p = String(url);
  if (p.startsWith('/api/config')) return RR({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
  if (p.startsWith('/api/me')) return RR({ loggedIn: true, active: false, email: 'z@ex.com', nick: 'Zé', regras: true, picks: picks0 });
  if (p.startsWith('/api/catalog')) return RR(CATALOG.slice(0, 5));
  if (p.startsWith('/api/trilha') && init.method === 'POST') { posted = JSON.parse(init.body); return RR({ ...FILMS, picks: { ...picks0, used: 3, left: 0, trilha_done: true, trilha_left: 0 } }); }
  return RR({}); };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
w.IntersectionObserver = class { observe() {} disconnect() {} };
w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.requestAnimationFrame = (fn) => setTimeout(fn, 0);
w.navigator.sendBeacon = () => true;
try { w.eval(app); } catch (e) { console.log('erro ao carregar:', e.message); }
await sleep(500);
d.querySelector('[data-trilha]').click(); await sleep(50);
const body = d.getElementById('trBody'); let viuPrep = false, passos = '';
for (let i = 0; i < 7; i++) {
  body.querySelector('[data-a]').click(); await sleep(10);
  if (body.querySelector('[data-cont]')) { body.querySelector('[data-cont]').click(); await sleep(10); }
  body.querySelector('[data-next]').click(); await sleep(10);
  if (body.querySelector('.trprep')) { viuPrep = true; passos = body.querySelector('.trprep').textContent; }
  if (viuPrep && process.env.SNAP) { await sleep(700); fs.writeFileSync(process.env.SNAP + '-prep.html', dom.serialize()); }
}
ok(viuPrep && /Interpretando suas preferências/.test(passos) && /Selecionando filmes compatíveis/.test(passos), 'tela de preparação aparece enquanto o servidor escolhe');
ok(/Dar boas risadas/.test(passos), 'a preparação mostra as respostas da própria pessoa');
await sleep(1600);
ok(posted && posted.answers.split('-').length === 7, 'as 7 respostas vão ao servidor');
if (process.env.SNAP) fs.writeFileSync(process.env.SNAP + '-ingressos.html', dom.serialize());
const tk = [...body.querySelectorAll('.tkc')];
ok(tk.length === 3, 'aparecem os 3 ingressos');
ok(tk.every((x) => x.querySelector('.tkcu') && /Por que indicamos/.test(x.textContent)), 'cada ingresso tem "Por que indicamos"');
ok(tk.some((x) => /Direção:/.test(x.textContent)) && /Indicação grátis 2 de 3/.test(tk[1].textContent), 'direção e numeração "2 de 3"');
const pay = body.querySelector('.trpay');
const minis = [...body.querySelectorAll('.trmini')], tempo = body.querySelector('.trtempo');
ok(minis.length === 3 && minis.every((x) => x.compareDocumentPosition(pay) & 4) && /Você desbloqueou seu fim de semana sem perder horas caçando o que assistir!/.test(body.textContent), 'funil da Maratona: conclusão com os 3 resumidos e a oferta logo depois');
ok(pay && /Sua Maratona Pipoca com Feijão está completa/.test(pay.textContent) && /Quero descobrir meu próximo filme/.test(pay.querySelector('[data-paywall]').textContent), 'oferta da conclusão com o botão do documento');
ok(body.querySelector('.trall[hidden]') && body.querySelector('[data-trall]'), 'os 3 ingressos completos ficam em "Ver os 3 ingressos completos"');
tk[2].querySelector('[data-tkfb="1"]').click(); await sleep(10);
ok(body.querySelectorAll('.tkc')[2].querySelector('[data-tkfb="1"]').getAttribute('aria-pressed') === 'true', 'cada ingresso tem sua própria avaliação 👍/👎');
const A = fs.readFileSync(ROOT + '/public/app.js', 'utf8');
ok(!/1 pela trilha de 7 perguntas e 2 pelo chat/.test(A + fs.readFileSync(ROOT + '/public/termos.html', 'utf8') + fs.readFileSync(R + '/_fdc.js', 'utf8')), 'textos do site, Termos e base do chat sem a regra antiga "1 + 2 pelo chat"');
function await_tec() { return TEC; }
console.log(f ? `${f} falharam` : 'todos ok'); process.exit(f ? 1 : 0);
