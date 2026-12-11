// 11/12/2026 (André): o compartilhar do assinante manda um LINK para a página do filme (/f/<código>?ref=…).
// O WhatsApp do iPhone descartava o texto/link quando ia junto com a imagem. Código assinado: sem catálogo público.
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const env = { SUPABASE_SERVICE_KEY: 'svc' };
const FL = await import(ROOT + '/functions/_filme_link.js');
const MW = await import(ROOT + '/functions/_middleware.js');
const CATALOG = (await import(ROOT + '/functions/_catalog.js')).default;
const HTML = fs.readFileSync(ROOT + '/public/index.html', 'utf8');

const t = 'Sharknado (2013)', d0 = CATALOG.find((d) => d[0] === t);
const cod = await FL.codigoFilme(env, t);
ok(d0 && /^[0-9a-z]{1,4}-[0-9a-f]{16}$/.test(cod), 'código curto do filme: posição + assinatura');
ok((await FL.leCodigo(env, cod))[0] === t, 'código válido abre o filme certo');
const outro = CATALOG.indexOf(d0) === 0 ? 1 : 0;
ok(await FL.leCodigo(env, outro.toString(36) + cod.slice(cod.indexOf('-'))) === null, 'trocar a posição no código não abre outro filme (sem percorrer o acervo)');
ok(await FL.leCodigo({ SUPABASE_SERVICE_KEY: 'outra' }, cod) === null, 'código assinado com outra chave é recusado');

const assets = { fetch: async () => new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } }) };
const go = async (path) => MW.onRequest({ request: new Request('https://pipocacomfeijao.com.br' + path), next: async () => new Response('next'), env: { ...env, ASSETS: assets } });
let r = await go('/f/' + cod + '?ref=abc123'); const page = await r.text();
ok(r.status === 200 && /<title>Sharknado \(2013\) · uma indicação do Pipoca com Feijão<\/title>/.test(page), 'página do filme com título próprio');
ok(/og:title" content="Sharknado \(2013\) · uma indicação/.test(page) && page.includes(`og:description" content="${d0[7]}`), 'prévia do WhatsApp com o nome do filme e a sinopse');
ok(/<meta name="robots" content="noindex">/.test(page), 'página do filme fora do Google (sem catálogo público)');
const fm = /window\.__FILME=(\{.*?\});<\/script>/.exec(page); const card = fm && JSON.parse(fm[1]);
ok(card && card.t === t && card.s === d0[7] && card.cu && !('pa' in card), 'card público só com o que a imagem de compartilhar já mostra');
const og = /og:image" content="https:\/\/pipocacomfeijao\.com\.br\/og\/([0-9a-f]{16})\.jpg\?v=\d+"/.exec(page);
ok(og && og[1] === await FL.ogChave(t) && fs.existsSync(ROOT + '/public/og/' + og[1] + '.jpg') && /og:image:height" content="630"/.test(page), 'prévia do link com a imagem do card do filme (1200×630)');
const OGS = (await import(ROOT + '/functions/_og.js')).default;
let faltam = 0; for (const d of CATALOG) if (!OGS.has(d[0]) || !fs.existsSync(ROOT + '/public/og/' + await FL.ogChave(d[0]) + '.jpg')) faltam++;
ok(faltam === 0, 'todos os filmes do catálogo têm imagem de prévia' + (faltam ? ` (faltam ${faltam}: rode scripts/og-imagens.py)` : ''));
ok(/SIGA @PIPOCACOMFEIJAO1/.test(fs.readFileSync(ROOT + '/scripts/og-imagens.py', 'utf8')) && !/Toque para ver/.test(fs.readFileSync(ROOT + '/scripts/og-imagens.py', 'utf8')) && /SIGA @PIPOCACOMFEIJAO1/.test(fs.readFileSync(ROOT + '/public/app.js', 'utf8')), 'prévia do link com selo do Instagram e site (sem "Toque para ver"); imagem de stories com "Siga @pipocacomfeijao1" em destaque');
r = await go('/f/0-0000000000000000');
ok(r.status === 302 && r.headers.get('location') === '/', 'código inválido vai para a página inicial');

// Servidor: /api/carteira?so=ref&t=… devolve o link do filme
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.pathname === '/auth/v1/user') return new Response(JSON.stringify({ id: 'u', email: 'sub@ex.com' }));
  if (u.pathname.startsWith('/rest/v1/subscriptions')) return new Response(JSON.stringify([{ email: 'sub@ex.com', status: 'authorized', until: '2099-01-01T00:00:00Z' }]));
  if (u.pathname.startsWith('/rest/v1/ref_codes')) return new Response(JSON.stringify([{ email: 'sub@ex.com', code: 'abc123' }]));
  return new Response(JSON.stringify([]));
};
const cart = await import(ROOT + '/functions/api/carteira.js');
const req = new Request('https://pipocacomfeijao.com.br/api/carteira?so=ref&t=' + encodeURIComponent(t), { headers: { authorization: 'Bearer x' } });
const j = await (await cart.onRequestGet({ request: req, env: { ...env, SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'a', SITE_URL: 'https://pipocacomfeijao.com.br' } })).json();
ok(j.filme && j.filme.startsWith('https://pipocacomfeijao.com.br/f/' + cod), 'assinante recebe o link da página do filme' + (j.filme ? '' : ' (' + JSON.stringify(j) + ')'));

// Tela: quem abre o link vê o card e o convite para a trilha
const html = page.replace(/<script type="module"[^>]*><\/script>/, '');
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
const sleep = (ms) => new Promise((o) => setTimeout(o, ms));
const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/f/' + cod + '?ref=abc123', runScripts: 'dangerously', pretendToBeVisual: true });
const w = dom.window, doc = w.document; const TRK = [];
w.__sb = { auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => {} } };
const RR = (b) => ({ ok: true, status: 200, json: async () => b, text: async () => JSON.stringify(b) });
w.fetch = async (u, init = {}) => { const p = String(u); if (p.startsWith('/api/track')) { TRK.push(JSON.parse(init.body || '{}')); return RR({}); } if (p.startsWith('/api/config')) return RR({ supabaseUrl: 'x', supabaseAnonKey: 'y' }); if (p.startsWith('/api/me')) return RR({ loggedIn: false }); return RR({}); };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
w.IntersectionObserver = class { observe() {} disconnect() {} };
w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.requestAnimationFrame = (fn) => setTimeout(fn, 0);
w.navigator.sendBeacon = (u, b) => { try { TRK.push(JSON.parse(b)); } catch (e) {} return true; };
try { w.eval(app); } catch (e) { console.log('erro ao carregar:', e.message); }
await sleep(600);
const tb = doc.getElementById('trBody');
if (process.env.SNAP) fs.writeFileSync(process.env.SNAP + '-amigo.html', dom.serialize().replace(/<script[\s\S]*?<\/script>/g, ''));
ok(doc.getElementById('dTrilha').open && /Sharknado/.test(tb.textContent) && /Uma indicação do Pipoca com Feijão/.test(tb.textContent), 'quem abre o link vê o card do filme');
ok(!tb.querySelector('.row') && /Por que indicamos/.test(tb.textContent), 'card sem botões de assinante, com o "Por que indicamos"');
ok(tb.querySelector('[data-trstart]') && /3 indicações grátis/.test(tb.textContent), 'convite para a trilha logo abaixo');
ok(w.location.pathname === '/' && /abc123/.test(w.localStorage.getItem('fdc:ref') || ''), 'endereço volta para a página inicial e a indicação fica guardada (crédito para quem compartilhou)');
tb.querySelector('[data-trstart]').click(); await sleep(20);
ok(/Pergunta 1 de 7/.test(tb.textContent), '"Descobrir os meus filmes" começa a trilha');

const A = fs.readFileSync(ROOT + '/public/app.js', 'utf8');
ok(/data-sh="link"/.test(A) && /url: link/.test(A) && /data-sh="img"/.test(A), 'no celular, o assinante escolhe: enviar o link (com url) ou a imagem');
ok(/navigator\.share\(\{ files: \[file\] \}\)/.test(A) && !/navigator\.share\(\{ files: \[file\], text \}\)/.test(A), 'a opção da imagem manda só a imagem, sem texto nem link');
ok(/navigator\.share\(\{ title: `\$\{base\(d\[0\]\)\} · Pipoca com Feijão`, url: link \}\)/.test(A), 'opção do link manda só o link (sem repetir o título na mensagem)');
ok(!/Admit one/i.test(A), 'ingresso sem "Admit one" (em português: Indicação)');
console.log(f ? `${f} falharam` : 'todos ok'); process.exit(f ? 1 : 0);
