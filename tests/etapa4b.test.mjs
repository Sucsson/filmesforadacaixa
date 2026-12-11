// Testes da Etapa 4B: bastidores e ficha técnica para assinantes (sem vazar o acervo para visitantes),
// bastidores no conhecimento do chat, e ícone da tela inicial (manifest, iOS, Android, favicon).
// Precisa do jsdom: npm i --no-save jsdom
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const F = ROOT + '/functions', P = ROOT + '/public';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ADMIN_EMAIL: 'dono@site.test', SITE_URL: 'https://site.test' };
const tokens = { tFree: 'gratis@ex.com', tSub: 'sub@ex.com' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.pathname === '/auth/v1/user') { const e = tokens[((init.headers || {}).authorization || '').slice(7)]; return e ? J({ id: 'id-' + e, email: e }) : J({}, 401); }
  if (u.pathname === '/rest/v1/subscriptions') { const e = decodeURIComponent((u.search.match(/email=eq\.([^&]+)/) || [])[1] || ''); return J(e === 'sub@ex.com' ? [{ email: e, until: new Date(Date.now() + 9 * 864e5).toISOString() }] : []); }
  return J([]);
};
const CATALOG = (await import(F + '/_catalog.js')).default;
const BAST = (await import(F + '/_bastidores.js')).default;
const TEC = (await import(F + '/_tecnica.js')).default;

// ---------- bastidores fora do site público ----------
ok(!fs.existsSync(P + '/bastidores.json'), 'public/bastidores.json removido (listava os títulos do acervo para qualquer visitante)');
ok(!/bastidores\.json/.test(fs.readFileSync(P + '/app.js', 'utf8')), 'o site não busca mais arquivo público de bastidores');
ok(Object.keys(BAST).length >= 349 && Object.keys(BAST).every((t) => CATALOG.some((d) => d[0] === t)), `bastidores no servidor (${Object.keys(BAST).length}), todos de filmes do catálogo`);
const cat = await import(F + '/api/catalog.js');
const call = (tok) => cat.onRequestGet({ request: new Request('https://site.test/api/catalog', { headers: tok ? { authorization: 'Bearer ' + tok } : {} }), env });
ok((await call('tFree')).status === 403, 'conta grátis não recebe bastidores nem ficha do acervo');
const rows = await (await call('tSub')).json();
ok(rows.every((r) => r.length === 25), 'assinante: campos 19 (bastidores), 20 (ficha técnica), 21 (onde assistir), 22 (Grau de feijão), 23 (classificação indicativa) e 24 (aviso de conteúdo pesado)');
const r0 = rows[0];
ok(r0[19] === BAST[r0[0]] && r0[20].di === TEC[r0[0]].di, 'bastidores e ficha técnica chegam no filme certo');
ok(rows.filter((r) => r[20]).length === Object.keys(TEC).length, 'ficha técnica só onde existe (nada inventado)');
const { filmCard } = await import(F + '/_lib.js');
const fc = filmCard(CATALOG[0], ['', 'E', '']);
ok(fc.b === BAST[CATALOG[0][0]] && !('el' in fc), 'filme já revelado (ingresso/chat) leva só a curiosidade de bastidores');
const chat = await import(F + '/api/chat.js');
ok(chat.fichaText(0).includes('Bastidores (curiosidade confirmada') && chat.fichaText(0).includes(BAST[CATALOG[0][0]]), 'chat conhece os bastidores do filme');

// ---------- ícone da tela inicial ----------
const html = fs.readFileSync(P + '/index.html', 'utf8');
const man = JSON.parse(fs.readFileSync(P + '/manifest.webmanifest', 'utf8'));
ok(/<link rel="manifest" href="\/manifest.webmanifest">/.test(html), 'manifest ligado na página');
ok(/rel="apple-touch-icon" sizes="180x180" href="\/icons\/apple-touch-icon.png(\?v=\d+)?"/.test(html), 'iOS: apple-touch-icon 180x180');
ok(/apple-mobile-web-app-title/.test(html), 'iOS: nome curto na tela de início');
ok(man.icons.some((i) => i.sizes === '192x192') && man.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any') && man.icons.some((i) => i.purpose === 'maskable'), 'Android: ícones 192, 512 e maskable');
ok(man.display === 'browser' && man.start_url === '/', 'abre no navegador (o login por link continua funcionando no celular)');
ok(man.icons.every((i) => fs.existsSync(P + i.src.split('?')[0])) && fs.existsSync(P + '/icons/apple-touch-icon.png') && fs.existsSync(P + '/favicon.ico'), 'arquivos dos ícones existem');
ok(/og:image" content="https:\/\/pipocacomfeijao\.com\.br\/compartilhar\.jpg(\?v=\d+)?"/.test(html) && fs.existsSync(P + '/compartilhar.jpg') && fs.statSync(P + '/compartilhar.jpg').size < 300000, 'imagem de compartilhamento: feijão (10/12/2026), endereço completo e arquivo leve (WhatsApp)');
for (const f of ['admin.html', 'termos.html']) ok(/favicon/.test(fs.readFileSync(P + '/' + f, 'utf8')), `favicon também em ${f}`);

// ---------- interface ----------
const page = fs.readFileSync(P + '/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const app = fs.readFileSync(P + '/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
const dom = new JSDOM(page, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
w.__sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1', email: 'sub@ex.com' } } } }), onAuthStateChange() {}, signOut: async () => {} }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }), upsert: async () => ({}) }) };
const R = (b) => ({ ok: true, status: 200, json: async () => b });
w.fetch = async (url) => { const p = String(url);
  if (p.startsWith('/api/config')) return R({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
  if (p.startsWith('/api/me')) return R({ loggedIn: true, active: true, email: 'sub@ex.com' });
  if (p.startsWith('/api/catalog')) return R(rows.slice(0, 62));
  if (p.startsWith('/api/favs')) return R([]);
  return R({}); };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
w.IntersectionObserver = class { observe() {} disconnect() {} };
w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
w.eval(app);
await new Promise((r) => setTimeout(r, 400));
const d = w.document;
const card = (t) => [...d.querySelectorAll('#list ul:not(.tec) > li')].find((li) => li.querySelector('.acts').dataset.t === t);
const nic = card('O Homem dos Sonhos');
ok(!!nic && !!nic.querySelector('.bsb'), 'card com 🎬 Bastidores');
const box = nic.querySelector('.bst');
ok(box.hidden, 'bastidores começam fechados');
nic.querySelector('.bsb').click();
ok(!box.hidden && box.textContent.includes(BAST['O Homem dos Sonhos']), 'abre com a curiosidade de bastidores');
ok(/Ficha técnica/.test(box.textContent) && /Direção/.test(box.textContent) && /Kristoffer Borgli/.test(box.textContent), 'ficha técnica junto (direção, elenco…)');
const also = box.querySelector('[data-find]');
ok(!!also && /Também no catálogo/.test(box.textContent) && /Nicolas Cage/.test(box.textContent), '"Também no catálogo": Nicolas Cage em outro filme do FDC');
ok(![...box.querySelectorAll('.tec strong')].some((x) => /Las Vegas|Outra Face|\)/.test(x.textContent)), 'trabalhos entre parênteses não viram nomes de pessoas');
const target = also.dataset.find; also.click(); await new Promise((r) => setTimeout(r, 20));
const vis = [...d.querySelectorAll('#list ul:not(.tec) > li')].map((li) => li.querySelector('.acts').dataset.t);
ok(vis.includes(target), 'tocar no título leva até o filme na lista');
const noTec = rows.slice(0, 62).find((r) => !r[19] && !r[20]);
ok(!noTec || !card(noTec[0]).querySelector('.bsb'), 'sem bastidores nem ficha: sem botão 🎬');

console.log(`\n${pass} ok, ${fail} falharam`);
process.exit(fail ? 1 : 0);
