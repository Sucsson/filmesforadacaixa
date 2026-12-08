// Testes da Etapa 4A (descoberta): data de inclusão e mural "Recém Adicionados do Mês" (sem simular novidades),
// filtros com Premissa/Sentimento em destaque e "Filtros avançados", etiqueta e filtro de adaptação literária, chat.
// Servidor com Supabase simulado; interface em jsdom (precisa do jsdom: npm i --no-save jsdom).
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const F = ROOT + '/functions';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };

const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ADMIN_EMAIL: 'dono@site.test', SITE_URL: 'https://site.test' };
const tokens = { tAdm: 'dono@site.test', tFree: 'gratis@ex.com', tSub: 'sub@ex.com' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/user') { const e = tokens[((init.headers || {}).authorization || '').slice(7)]; return e ? J({ id: 'id-' + e, email: e }) : J({}, 401); }
  if (u.host === 'sb.test' && u.pathname === '/rest/v1/subscriptions') {
    const e = decodeURIComponent((u.search.match(/email=eq\.([^&]+)/) || [])[1] || '');
    return J(e === 'sub@ex.com' ? [{ email: e, until: new Date(Date.now() + 20 * 864e5).toISOString() }] : []);
  }
  if (u.host === 'sb.test') return J([]);
  return realFetch(url, init);
};

const CATALOG = (await import(F + '/_catalog.js')).default;
const ADAPT = (await import(F + '/_adaptacoes.js')).default;
const INCL = (await import(F + '/_inclusao.js')).default;
const { JANELA_DIAS } = await import(F + '/_inclusao.js');
const INICIAL = JSON.parse(fs.readFileSync(ROOT + '/curadoria/acervo-inicial.json', 'utf8'));
const titles = new Set(CATALOG.map((d) => d[0]));

// ---------- dados ----------
ok(Object.keys(ADAPT).length >= 50, `adaptações literárias cadastradas (${Object.keys(ADAPT).length})`);
ok(Object.keys(ADAPT).every((t) => titles.has(t)), 'toda adaptação aponta para um filme que existe no catálogo');
const TIPOS = ['romance', 'novela', 'conto', 'contos', 'livro', 'não ficção', 'memórias'];
ok(Object.values(ADAPT).every((a) => Array.isArray(a) && TIPOS.includes(a[0]) && a[1] && a[2]), 'cada adaptação tem tipo válido, obra e autor');
ok(ADAPT['Laranja Mecânica (1971)'] && /Burgess/.test(ADAPT['Laranja Mecânica (1971)'][2]), 'Laranja Mecânica: romance de Anthony Burgess');
ok(!ADAPT['Primer (2004)'] && !ADAPT['Tekkonkinkreet (2006)'], 'sem adaptação presumida (roteiro original e mangá ficam de fora)');
ok(CATALOG.every((d) => INICIAL.includes(d[0]) || /^\d{4}-\d{2}-\d{2}$/.test(INCL[d[0]] || '')), 'todo filme novo (fora do acervo inicial) tem data de inclusão');
ok(Object.keys(INCL).every((t) => titles.has(t)), 'datas de inclusão só de filmes do catálogo');
ok(Object.values(INCL).every((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Date.parse(v) <= Date.now() + 864e5), 'datas de inclusão válidas e não futuras');
ok(JANELA_DIAS === 30, 'janela do mural: 30 dias');

// ---------- /api/catalog ----------
const cat = await import(F + '/api/catalog.js');
const call = (tok) => cat.onRequestGet({ request: new Request('https://site.test/api/catalog', { headers: tok ? { authorization: 'Bearer ' + tok } : {} }), env });
ok((await call()).status === 401, 'catálogo sem login: 401');
ok((await call('tFree')).status === 403, 'catálogo para conta grátis: 403 (adaptações e datas não vazam)');
const rows = await (await call('tSub')).json();
ok(rows.length === CATALOG.length && rows.every((r) => r.length >= 19), 'assinante recebe o catálogo com os campos 17 (inclusão) e 18 (adaptação)');
const L = rows.find((r) => r[0] === 'Laranja Mecânica (1971)'), P = rows.find((r) => r[0] === 'Primer (2004)');
ok(Array.isArray(L[18]) && L[18][0] === 'romance' && P[18] === '', 'adaptação só no filme confirmado');
ok(rows.filter((r) => INICIAL.includes(r[0])).every((r) => r[17] === ''), 'acervo inicial sem data: nunca aparece como novidade');

// ---------- filmCard (ingresso, chat, página do filme) e chat ----------
const { filmCard } = await import(F + '/_lib.js');
ok(filmCard(CATALOG.find((d) => d[0] === 'Clube da Luta (1999)'), ['', 'E', '']).a[2] === 'Chuck Palahniuk', 'card curto do filme leva a adaptação (a)');
ok(filmCard(CATALOG.find((d) => d[0] === 'Primer (2004)'), ['', 'E', '']).a === null, 'card curto sem adaptação: a = null');
const chat = await import(F + '/api/chat.js');
const iL = CATALOG.findIndex((d) => d[0] === 'Laranja Mecânica (1971)'), iP = CATALOG.findIndex((d) => d[0] === 'Primer (2004)');
ok(/Adaptação literária CONFIRMADA: baseado no romance .*Anthony Burgess/.test(chat.fichaText(iL)), 'chat: ficha diz a adaptação confirmada');
ok(/Adaptação literária: não confirmada/.test(chat.fichaText(iP)), 'chat: sem confirmação, o chat não afirma que é baseado em livro');
const { FDC_TEXT } = await import(F + '/_fdc.js');
ok(/Recém Adicionados do Mês/.test(FDC_TEXT) && /Adaptação literária/.test(FDC_TEXT) && /Filtros avançados/.test(FDC_TEXT), 'central de conhecimento explica mural, etiqueta e filtros avançados');

// ---------- interface (jsdom) ----------
const html = fs.readFileSync(ROOT + '/public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^import \{ createClient \}.*$/m, 'const createClient = () => window.__sb;');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const day = (n) => new Date(Date.now() - n * 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
async function page(catRows, me = { loggedIn: true, active: true, email: 'sub@ex.com' }) {
  const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.__sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1', email: me.email } } } }), onAuthStateChange() {}, signOut: async () => {} }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }), upsert: async () => ({}) }) };
  const R = (b) => ({ ok: true, status: 200, json: async () => b });
  w.fetch = async (url) => {
    const p = String(url);
    if (p.startsWith('/api/config')) return R({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
    if (p.startsWith('/api/me')) return R(me);
    if (p.startsWith('/api/catalog')) return R(catRows);
    if (p.startsWith('/api/favs')) return R([]);
    return R({});
  };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
  try { w.eval(app); } catch (e) { console.log('erro ao carregar:', e.message); }
  await sleep(400);
  return w;
}
const fire = (w, el) => el.dispatchEvent(new w.Event('change', { bubbles: true }));
const sample = rows.slice(0, 40).map((r) => [...r]);
// Cenário 1: sem inclusões recentes -> nada de mural
let w = await page(sample);
let d = w.document;
ok(d.querySelectorAll('#list ul:not(.tec) > li').length === 40, 'catálogo carregou na interface');
ok(!d.querySelector('.novos'), 'sem filmes novos de verdade: o mural não aparece (nada simulado)');
ok(d.querySelector('#more').textContent.includes('Filtros avançados'), 'botão chama "Filtros avançados"');
ok(!!d.querySelector('.fkey #prem') && !!d.querySelector('.fkey #sent'), 'Premissa e Sentimento ficam juntos no destaque da curadoria');
ok(!!d.querySelector('#fmore #orig') && !!d.querySelector('#fmore #pais') && !!d.querySelector('#fmore #gen'), 'demais filtros dentro de "Filtros avançados" (nenhum removido)');
const lit = [...d.querySelectorAll('#list ul:not(.tec) > li')].filter((li) => li.querySelector('.lit'));
ok(lit.length === sample.filter((r) => r[18]).length && lit.length > 0, 'etiqueta "Adaptação literária" só nos filmes confirmados');
ok(/📚 Adaptação literária/.test(lit[0].textContent) && /Baseado (no|na|nos) /.test(lit[0].textContent), 'etiqueta mostra o livro de origem e o autor');
d.querySelector('#orig').value = 'lit'; fire(w, d.querySelector('#orig')); await sleep(20);
ok(d.querySelectorAll('#list ul:not(.tec) > li').length === lit.length, 'filtro "Adaptações literárias" mostra só as adaptações');
ok(!d.querySelector('#clr').hidden && d.querySelector('#moreN').textContent === '1', 'filtro avançado em uso aparece no contador e libera "Limpar filtros"');

// Cenário 2: 2 inclusões neste mês e 1 antiga
const s2 = sample.map((r) => [...r]);
s2[3][17] = day(1); s2[5][17] = day(25); s2[7][17] = day(45);
w = await page(s2); d = w.document;
const mural = d.querySelector('.novos');
ok(!!mural && /Recém Adicionados do Mês/.test(mural.textContent) && !/últimos 30 dias/.test(mural.textContent) && /Novo no catálogo/.test(mural.textContent) && !/Adicionado em/.test(mural.textContent), 'com inclusões reais, o mural aparece (sem subtexto; selo "Novo no catálogo")');
const inMural = [...mural.querySelectorAll('ul:not(.tec) > li > .t')].map((x) => x.textContent);
ok(inMural.length === 2 && inMural[0].startsWith(s2[3][0].replace(/\s*\(\d{4}\)$/, '')), 'mural mostra só os do mês, o mais recente primeiro');
ok(!inMural.some((t) => t.startsWith(s2[7][0].replace(/\s*\(\d{4}\)$/, ''))), 'filme incluído há 45 dias não é novidade');
ok(!!mural.querySelector('.cmb[href^="#comunidade/filme/"]'), 'cards do mural levam à página do filme');
d.querySelector('#q').value = 'a'; d.querySelector('#q').dispatchEvent(new w.Event('input')); await sleep(20);
ok(!d.querySelector('.novos'), 'com busca ativa, o mural sai da frente');
d.querySelector('#q').value = ''; d.querySelector('#vis').value = 'novo'; fire(w, d.querySelector('#vis')); await sleep(20);
ok(d.querySelectorAll('#list ul:not(.tec) > li').length === 2 && !d.querySelector('.novos'), 'filtro "Recém-adicionados" lista os 2 do mês');

// Cenário 3: conta grátis não recebe nada disso
w = await page([], { loggedIn: true, active: false, email: 'gratis@ex.com', picks: { ready: true, left: 2 } }); d = w.document;
ok(!d.querySelector('.novos') && !d.querySelector('#list ul:not(.tec) > li'), 'conta grátis: sem mural nem catálogo');

console.log(`\n${pass} ok, ${fail} falharam`);
process.exit(fail ? 1 : 0);
