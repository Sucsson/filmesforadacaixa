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
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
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
async function page(ua, { google = true, session = false, ls = {}, gcid = '', url = 'https://pipocacomfeijao.com.br/', dead = false } = {}) {
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w.navigator, 'userAgent', { value: ua });
  Object.defineProperty(w, 'crypto', { value: globalThis.crypto, configurable: true }); w.TextEncoder = TextEncoder; // como no navegador de verdade
  for (const [k, v] of Object.entries(ls)) w.localStorage.setItem(k, JSON.stringify(v));
  const calls = { oauth: [], update: [], idt: [], go: [], out: [] };
  const sess = session ? { access_token: 'tok', user: { id: 'u1', email: 'g@ex.com' } } : null;
  w.__sb = { auth: { getSession: async () => ({ data: { session: sess } }), onAuthStateChange() {}, signOut: async (o) => { calls.out.push(o); }, refreshSession: async () => ({ data: { session: null } }),
    signInWithOAuth: async (o) => { calls.oauth.push(o); return { error: null }; }, updateUser: async (o) => { calls.update.push(o); return { error: null }; }, signInWithIdToken: async (o) => { calls.idt.push(o); return { data: { session: { access_token: 't2', user: { id: 'u2', email: 'g@ex.com' } } }, error: null }; }, signInWithOtp: async () => ({ error: null }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }), upsert: async () => ({}) }) };
  w.__go = calls.go;
  const R = (b) => ({ ok: true, status: 200, json: async () => b });
  w.fetch = async (url) => { const p = String(url);
    if (p.startsWith('/api/config')) return R({ supabaseUrl: 'x', supabaseAnonKey: 'y', google, googleClientId: gcid });
    if (p.startsWith('/api/me')) return R(session && !dead ? { loggedIn: true, active: false, email: 'g@ex.com', picks: { ready: true, left: 3 } } : { loggedIn: false });
    return R({}); };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
  try { w.eval(app + '\nwindow.fdcGo = (u) => window.__go.push(u);\nwindow.__tr = (x) => { TR = x; openD(dTrilha); trDraw(); };'); } catch (e) { console.log('erro ao carregar:', e.message); }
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
{ const { d } = await page(UAS.instaIphone); ok(!d.getElementById('igb') && !d.querySelector('[data-inapp]').hidden, 'Instagram: sem a faixa "abra no Safari" na entrada; aviso só na hora do cadastro (11/12/2026)'); }

// Clique no login
{ const { w, d, calls } = await page(UAS.safariIphone);
  w.eval("askLogin('chat')"); d.getElementById('lgNews').checked = true;
  d.querySelector('#dLogin [data-google]').click(); await sleep(20);
  const o = calls.oauth[0];
  ok(o && o.provider === 'google' && o.options.redirectTo === 'https://pipocacomfeijao.com.br/', 'toque no botão abre o Google e volta para o site');
  ok(JSON.parse(w.localStorage.getItem('filmes-apos-login')) === 'chat', 'depois de entrar, segue para onde a pessoa ia (ex.: chat)');
  ok(!!JSON.parse(w.localStorage.getItem('fdc:mkt')), 'opt-in de novidades guardado para gravar na volta'); }
// Trilha
{ const { w, d, calls } = await page(UAS.chromeAndroid);
  w.__tr({ i: 6, ph: 'mail', a: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] });
  const b = d.querySelector('#trBody [data-google="trilha"]');
  ok(!!b && !b.closest('[data-gsi]').hidden, 'trilha: "Continuar com Google" no passo de criar a conta');
  b.click(); await sleep(20);
  ok(calls.oauth[0] && calls.oauth[0].options.redirectTo.endsWith('/?trilha=a-b-c-d-e-f-g') && JSON.parse(w.localStorage.getItem('fdc:trilha')).a === 'a-b-c-d-e-f-g', 'trilha: volta do Google com as respostas e revela o ingresso'); }
{ const { w, d } = await page(UAS.instaAndroid);
  w.__tr({ i: 6, ph: 'mail', a: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] });
  ok(d.querySelector('#trBody [data-gsi]').hidden && !!d.getElementById('trMail'), 'trilha no Instagram: só o e-mail'); }
// Volta do Google com opt-in marcado
{ const { calls, w } = await page(UAS.desktop, { session: true, ls: { 'fdc:mkt': Date.now() } });
  ok(calls.update.length === 1 && calls.update[0].data.marketing === true && !JSON.parse(w.localStorage.getItem('fdc:mkt')), 'volta do Google: "quero novidades" gravado na conta'); }
{ const { calls } = await page(UAS.desktop, { session: true }); ok(calls.update.length === 0, 'sem opt-in, nada é alterado na conta'); }

// Google voltando direto para o site (com GOOGLE_CLIENT_ID): a tela do Google mostra pipocacomfeijao.com.br
{ const { d, calls, w } = await page(UAS.safariIphone, { gcid: 'cid.apps.googleusercontent.com' });
  d.querySelector('#dLogin [data-google]').click(); await sleep(50);
  const u = calls.go[0] ? new URL(calls.go[0]) : null, g = JSON.parse(w.localStorage.getItem('fdc:gid') || 'null');
  ok(u && u.host === 'accounts.google.com' && u.searchParams.get('client_id') === 'cid.apps.googleusercontent.com' && u.searchParams.get('redirect_uri') === 'https://pipocacomfeijao.com.br/' && calls.oauth.length === 0, 'com o ID do cliente: Google volta direto para pipocacomfeijao.com.br (sem o endereço do Supabase)');
  ok(g && u.searchParams.get('state') === g.state && /^[0-9a-f]{64}$/.test(u.searchParams.get('nonce')) && u.searchParams.get('nonce') !== g.nonce, 'state e nonce (com hash) protegem a volta'); }
{ const { calls, w } = await page(UAS.safariIphone, { gcid: 'cid', url: 'https://pipocacomfeijao.com.br/#id_token=TOKEN123&state=S1', ls: { 'fdc:gid': { nonce: 'N1', state: 'S1', at: Date.now() } } });
  ok(calls.idt[0] && calls.idt[0].provider === 'google' && calls.idt[0].token === 'TOKEN123' && calls.idt[0].nonce === 'N1', 'volta do Google: entra no Supabase com o token');
  ok(!w.location.hash.includes('id_token'), 'o token some do endereço'); }
{ const { calls } = await page(UAS.safariIphone, { gcid: 'cid', url: 'https://pipocacomfeijao.com.br/#id_token=TOKEN123&state=OUTRO', ls: { 'fdc:gid': { nonce: 'N1', state: 'S1', at: Date.now() } } });
  ok(calls.idt.length === 0, 'state diferente (link forjado): não entra'); }
{ const { calls, d } = await page(UAS.safariIphone, { gcid: 'cid', url: 'https://pipocacomfeijao.com.br/#error=access_denied&state=S1', ls: { 'fdc:gid': { nonce: 'N1', state: 'S1', at: Date.now() } } });
  ok(calls.idt.length === 0 && !d.getElementById('dLogin').open, 'cancelou no Google: volta ao site sem erro'); }

// Sessão encerrada em outro aparelho: o site percebe, sai só daqui e mostra "Entrar" (antes ficava "Conta grátis" travada)
{ const { d, calls } = await page(UAS.desktop, { session: true, dead: true });
  ok(calls.out.some((o) => o && o.scope === 'local') && d.getElementById('entrar').textContent === 'Entrar', 'sessão que o servidor recusa: sai deste aparelho e pede para entrar de novo'); }
{ const { d, calls } = await page(UAS.desktop, { session: true });
  d.getElementById('entrar').click(); await sleep(30);
  ok(calls.out.length === 1 && calls.out[0].scope === 'local', '"Sair" encerra só este aparelho (o celular continua logado)'); }

console.log(`\n${pass} ok, ${fail} falharam`);
process.exit(fail ? 1 : 0);
