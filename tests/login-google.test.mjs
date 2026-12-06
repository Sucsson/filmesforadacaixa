// Login com Google: só aparece quando está ligado no Supabase e o navegador é comum (Safari, Chrome…);
// escondido no navegador do Instagram e de outros apps. Precisa do jsdom: npm i --no-save jsdom
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- /api/config ----------
let SETTINGS = { external: { google: true } }, FAILS = false;
globalThis.fetch = async (url) => { if (FAILS) throw new Error('rede'); return new Response(JSON.stringify(String(url).includes('/auth/v1/settings') ? SETTINGS : {}), { status: 200 }); };
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon' };
let cfgMod = await import(ROOT + '/functions/api/config.js?a');
ok((await (await cfgMod.onRequestGet({ env })).json()).google === true, 'config: Google ligado no Supabase -> google: true');
SETTINGS = { external: { google: false } }; cfgMod = await import(ROOT + '/functions/api/config.js?b');
ok((await (await cfgMod.onRequestGet({ env })).json()).google === false, 'config: Google desligado -> botão não aparece');
FAILS = true; cfgMod = await import(ROOT + '/functions/api/config.js?c');
ok((await (await cfgMod.onRequestGet({ env })).json()).google === false, 'config: Supabase fora do ar -> sem botão (login por e-mail segue)');

// ---------- interface ----------
const html = fs.readFileSync(ROOT + '/public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^import \{ createClient \}.*$/m, 'const createClient = () => window.__sb;');
const UAS = {
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  safariIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  chromeIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  instaIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 356.0.0.24.84 (iPhone15,2; iOS 18_1; pt_BR)',
  instaAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Instagram 356.0.0.37.92 Android',
  facebook: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0]',
  webviewAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36',
};
async function page(ua, { google = true, session = false, ls = {} } = {}) {
  const dom = new JSDOM(html, { url: 'https://filmesforadacaixa.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w.navigator, 'userAgent', { value: ua });
  for (const [k, v] of Object.entries(ls)) w.localStorage.setItem(k, JSON.stringify(v));
  const calls = { oauth: [], update: [] };
  const sess = session ? { access_token: 'tok', user: { id: 'u1', email: 'g@ex.com' } } : null;
  w.__sb = { auth: { getSession: async () => ({ data: { session: sess } }), onAuthStateChange() {}, signOut: async () => {},
    signInWithOAuth: async (o) => { calls.oauth.push(o); return { error: null }; }, updateUser: async (o) => { calls.update.push(o); return { error: null }; }, signInWithOtp: async () => ({ error: null }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }), upsert: async () => ({}) }) };
  const R = (b) => ({ ok: true, status: 200, json: async () => b });
  w.fetch = async (url) => { const p = String(url);
    if (p.startsWith('/api/config')) return R({ supabaseUrl: 'x', supabaseAnonKey: 'y', google });
    if (p.startsWith('/api/me')) return R(session ? { loggedIn: true, active: false, email: 'g@ex.com', picks: { ready: true, left: 3 } } : { loggedIn: false });
    return R({}); };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
  try { w.eval(app + '\nwindow.__tr = (x) => { TR = x; openD(dTrilha); trDraw(); };'); } catch (e) { console.log('erro ao carregar:', e.message); }
  await sleep(300);
  return { w, d: w.document, calls };
}
const gsiVisible = (d) => !d.querySelector('#dLogin [data-gsi]').hidden;

for (const k of ['chromeAndroid', 'safariIphone', 'chromeIphone', 'desktop']) {
  const { d } = await page(UAS[k]);
  ok(gsiVisible(d), `botão "Continuar com Google" aparece (${k})`);
}
for (const k of ['instaIphone', 'instaAndroid', 'facebook', 'webviewAndroid']) {
  const { d } = await page(UAS[k]);
  ok(!gsiVisible(d) && !!d.querySelector('#lgForm'), `sem botão do Google, só o link por e-mail (${k})`);
}
{ const { d } = await page(UAS.desktop, { google: false }); ok(!gsiVisible(d), 'Google desligado no Supabase: sem botão'); }
{ const { d } = await page(UAS.instaIphone); ok(d.getElementById('igb').classList.contains('on'), 'Instagram continua vendo o aviso "abra no Safari ou no Chrome"'); }

// Clique no login
{ const { w, d, calls } = await page(UAS.safariIphone);
  w.eval("askLogin('chat')"); d.getElementById('lgNews').checked = true;
  d.querySelector('#dLogin [data-google]').click(); await sleep(20);
  const o = calls.oauth[0];
  ok(o && o.provider === 'google' && o.options.redirectTo === 'https://filmesforadacaixa.com.br/', 'toque no botão abre o Google e volta para o site');
  ok(JSON.parse(w.localStorage.getItem('filmes-apos-login')) === 'chat', 'depois de entrar, segue para onde a pessoa ia (ex.: chat)');
  ok(!!JSON.parse(w.localStorage.getItem('fdc:mkt')), 'opt-in de novidades guardado para gravar na volta'); }
// Trilha
{ const { w, d, calls } = await page(UAS.chromeAndroid);
  w.__tr({ i: 6, ph: 'mail', a: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] });
  const b = d.querySelector('#trBody [data-google="trilha"]');
  ok(!!b && !b.closest('[data-gsi]').hidden, 'trilha: "Continuar com Google" no passo de criar a conta');
  b.click(); await sleep(20);
  ok(calls.oauth[0] && calls.oauth[0].options.redirectTo.endsWith('/?trilha=abcdefg') && JSON.parse(w.localStorage.getItem('fdc:trilha')).a === 'abcdefg', 'trilha: volta do Google com as respostas e revela o ingresso'); }
{ const { w, d } = await page(UAS.instaAndroid);
  w.__tr({ i: 6, ph: 'mail', a: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] });
  ok(d.querySelector('#trBody [data-gsi]').hidden && !!d.getElementById('trMail'), 'trilha no Instagram: só o e-mail'); }
// Volta do Google com opt-in marcado
{ const { calls, w } = await page(UAS.desktop, { session: true, ls: { 'fdc:mkt': Date.now() } });
  ok(calls.update.length === 1 && calls.update[0].data.marketing === true && !JSON.parse(w.localStorage.getItem('fdc:mkt')), 'volta do Google: "quero novidades" gravado na conta'); }
{ const { calls } = await page(UAS.desktop, { session: true }); ok(calls.update.length === 0, 'sem opt-in, nada é alterado na conta'); }

console.log(`\n${pass} ok, ${fail} falharam`);
process.exit(fail ? 1 : 0);
