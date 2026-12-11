// Etapa 6B: resenhas abrem embaixo do card do catálogo (sem sair da página), com contagem em destaque,
// spoiler escondido, ordem (card compacto, contagem, resenhas, discussões, "Sua resenha" no fim) e selo no 💬.
import fs from 'fs';
import { JSDOM } from 'jsdom';
import { test } from 'node:test'; import assert from 'node:assert';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const F = ROOT + '/functions';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const CATALOG = (await import(F + '/_catalog.js')).default;
const rows = CATALOG.slice(0, 12).map((d) => [...d, '', 'E', '', '', '', '', '', '', '', [], 7]);
const T0 = rows[2][0];
const html = fs.readFileSync(ROOT + '/public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rev = (id, o = {}) => ({ id, nick: 'ana', film: T0, kind: 'review', body: 'Uma resenha longa o bastante sobre o filme, com impressões e cenas marcantes. '.repeat(2), spoiler: false, hypes: 2, at: new Date().toISOString(), mine: false, hyped: false, replies: 0, answers: [], ...o });
let FILM = { me: { nick: 'eu', banned: false }, rules: ['seja gentil'], cfg: { REVIEW_MIN: 80 }, film: { t: T0 }, reviews: [rev(1), rev(2, { spoiler: true, body: 'O final revela que tudo era um sonho. '.repeat(3) })], topics: [{ id: 9, title: 'Teoria do final', nick: 'bia', film: T0, replies: 1, at: new Date().toISOString(), body: 'x' }] };
const POSTS = [], CALLS = [];
const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
w.__sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1', email: 'sub@ex.com' } } } }), onAuthStateChange() {}, signOut: async () => {} }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }), upsert: async () => ({}) }) };
const R = (b, s = 200) => ({ ok: s < 400, status: s, json: async () => b, text: async () => JSON.stringify(b) });
w.fetch = async (url, init = {}) => {
  const p = String(url); CALLS.push(p.slice(0,30));
  if (p.startsWith('/api/config')) return R({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
  if (p.startsWith('/api/me')) return R({ loggedIn: true, active: true, email: 'sub@ex.com' });
  if (p.startsWith('/api/catalog')) return R(rows);
  if (p.startsWith('/api/comunidade?counts=1')) return R({ counts: { [T0]: { r: FILM.reviews.length, d: 1 } } });
  if (p.startsWith('/api/comunidade?film=')) return R(FILM);
  if (p === '/api/comunidade' && init.method === 'POST' && globalThis.FAIL_HYPE && JSON.parse(init.body).action === 'hype') return R({ error: 'perfil', msg: 'Escolha um apelido público antes de participar.' }, 400);
  if (p === '/api/comunidade' && init.method === 'POST') { const b = JSON.parse(init.body); POSTS.push(b); if (b.action === 'post' && b.kind === 'review') FILM = { ...FILM, reviews: [...FILM.reviews, rev(3, { mine: true, nick: 'eu', body: b.body })] }; return R({ ok: true, id: 3 }); }
  return R({});
};
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
w.IntersectionObserver = class { observe() {} disconnect() {} };
w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
w.requestAnimationFrame = (f) => setTimeout(f, 0);
try { w.eval(app); } catch (e) { console.log('erro ao carregar:', e.message); }
await sleep(500);
const d = w.document;
const card = () => [...d.querySelectorAll('#list ul:not(.tec) > li')].find((li) => li.querySelector(`.acts[data-t="${T0.replace(/"/g, '\\"')}"]`));
let b = card().querySelector('.cmb');
ok(b && b.tagName === 'BUTTON' && b.classList.contains('has') && b.querySelector('b').textContent === '2', '💬 do card mostra quantas resenhas o filme tem (selo dourado)');
const before = w.location.href;
b.click(); await sleep(50);
const li = card(), box = li.querySelector('.rvx');
ok(w.location.href === before && li.classList.contains('rvopen') && !!box, 'abre embaixo do card, sem mudar de página');
ok(li.querySelector('.cmb').getAttribute('aria-expanded') === 'true', 'botão indica que está aberto');
ok(/⭐ 2 resenhas sobre este filme!/.test(box.querySelector('.rvcount').textContent), 'contagem em destaque ("⭐ 2 resenhas sobre este filme!")');
const order = [...box.children].map((x) => x.className || x.tagName);
const iC = order.indexOf('rvcount'), iR = order.findIndex((c) => /cpost/.test(c)), iD = order.findIndex((c, i) => c === 'rvsec' && /Discussões/.test(box.children[i].textContent)), iF = order.indexOf('rvsec rvme');
ok(iC >= 0 && iC < iR && iD === -1 && iR < iF, 'ordem: contagem, resenhas, "Sua resenha" no fim (sem discussões desde 10/12/2026)');
if (process.env.SNAP) fs.writeFileSync(process.env.SNAP, d.documentElement.outerHTML.replace(/<script[\s\S]*?<\/script>/g, ''));
const posts = box.querySelectorAll('.cpost');
ok(!posts[0].querySelector('details') && /cenas marcantes/.test(posts[0].querySelector('.cb').textContent), 'resenha sem spoiler aparece inteira');
// 08/12/2026: escritor em destaque e texto aberto; spoiler fica desfocado até tocar no card
ok(!!posts[0].querySelector('.crau .cav') && /^@/.test(posts[0].querySelector('.crau .cnick').textContent), 'resenha: escritor em destaque (avatar e @apelido no topo)');
ok(!posts[0].classList.contains('cr-spo') && !/Ler completa/.test(posts[0].textContent), 'resenha sem spoiler já aberta, sem "Ler completa"');
const sp = posts[1];
ok(sp.classList.contains('cr-spo') && /Contém spoiler/.test(sp.querySelector('.crau .crtags .crtag.spo').textContent) && !sp.querySelector('.crx'), 'spoiler: etiqueta logo abaixo do apelido, texto aberto');
ok(!!posts[0].querySelector('[data-hype]') && !posts[0].querySelector('[data-reply]') && !!posts[0].querySelector('[data-rep]'), 'HYPAR e denunciar continuam; sem responder (10/12/2026)');
posts[0].querySelector('[data-hype]').click(); await sleep(30);
ok(POSTS.some((p) => p.action === 'hype' && p.id === 1), 'HYPAR funciona dentro do card');
{ const hb = posts[0].querySelector('[data-hype]'); ok(hb.classList.contains('on') && hb.querySelector('b').textContent === '3', 'HYPAR responde na hora (acende e soma no toque)'); }
const hb0 = posts[0].querySelector('[data-hype]'), st0 = hb0.classList.contains('on'), n0 = hb0.querySelector('b').textContent;
globalThis.FAIL_HYPE = true; hb0.click(); await sleep(30); globalThis.FAIL_HYPE = false;
ok(hb0.classList.contains('on') === st0 && hb0.querySelector('b').textContent === n0, 'HYPAR recusado: o botão volta como estava');
{ const m = posts[0].querySelector('.chmsg'); ok(m && /apelido público/.test(m.textContent) && !!m.querySelector('[data-escolher-nome]'), 'HYPAR recusado: explica o porquê na hora e, sem nome, já mostra o botão para escolher (10/12/2026)'); }
// publicar resenha pelo card: recarrega e a contagem sobe
const f = box.querySelector('.ced[data-kind=review]');
f.querySelector('textarea').value = 'Minha resenha com bastante coisa para dizer sobre o filme e o que ele despertou em mim ao assistir.';
f.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(80);
ok(POSTS.some((p) => p.action === 'post' && p.kind === 'review' && p.film === T0), 'publica a resenha pelo card');
ok(/⭐ 3 resenhas/.test(card().querySelector('.rvcount').textContent) && card().querySelector('.cmb b').textContent === '3' && w.location.href === before, 'contagem atualiza sozinha e continua na mesma página');
ok(!card().querySelector('.rvx .ced[data-kind=review]'), 'quem já resenhou não vê o formulário de novo');
// fechar
card().querySelector('[data-rvx]').click(); await sleep(20);
ok(!card().classList.contains('rvopen') && !card().querySelector('.rvx'), 'fecha e o card volta ao normal');
// mural: continua levando à página
ok(/rvBtn\(d\[0\], mural\)/.test(app) && /item\(d, true\)/.test(app), 'cards do mural levam à página do filme');
// servidor
const C = fs.readFileSync(F + '/api/comunidade.js', 'utf8');
ok(/q\.get\('counts'\)/.test(C) && /kind=in\.\(\$\{CONVERSA \? 'review,topic' : 'review'\}\)/.test(C), 'servidor devolve as contagens por filme');
console.log(`\n${pass} ok, ${fail} falha(s)`);
test('etapa 6B — resenhas no card', () => assert.strictEqual(fail, 0));
