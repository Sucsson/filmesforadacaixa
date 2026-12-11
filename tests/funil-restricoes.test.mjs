// 11/12/2026 (briefing do funil): pergunta 4 da trilha virou "Tem algo que você prefere evitar?" (várias respostas)
// e a pergunta 1 aceita até 2 sensações. Respostas antigas (7 letras) continuam valendo.
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const T = await import(ROOT + '/functions/_trilha.js');
const { PESADO } = await import(ROOT + '/functions/_pesado.js');
const FICHAS = (await import(ROOT + '/functions/_fichas.js')).default;

ok(JSON.stringify(T.validAnswers('re-T-e-tv-c-x-m')) === JSON.stringify(['re', 'T', 'e', 'tv', 'c', 'x', 'm']), 'formato novo: uma parte por pergunta');
ok(JSON.stringify(T.validAnswers('er-T-e-vt-c-x-m')) === JSON.stringify(['re', 'T', 'e', 'tv', 'c', 'x', 'm']), 'ordem das letras não importa');
ok(T.validAnswers('eTmfxoc')[3] === 'tv' && T.validAnswers('eTmdxoc')[3] === 'n' && T.validAnswers('eTldxoc')[3] === 't' && T.validAnswers('eTldxoc')[2] === 'e', 'resposta antiga: "em família" vira evitar sustos e violência; "leve" vira evitar sustos; tensão vira "na medida"');
ok(!T.validAnswers('rep-T-l-n-c-x-m'), 'pergunta 1: no máximo 2 sensações');
ok(!T.validAnswers('r-T-l-nt-c-x-m'), '"Topo tudo" não combina com outras restrições');
ok(!T.validAnswers('r-TE-l-n-c-x-m'), 'as outras perguntas têm uma resposta só');
ok(T.validAnswers('r-T-l-tvlho-c-x-m'), 'pode evitar as 5 coisas ao mesmo tempo');

const has = (d, g) => d[8].split(', ').includes(g);
const quebra = { t: 0, v: 0, h: 0, o: 0 };
const SEN = 'rebpag', IDE = 'ETRMIXS*', INT = 'cex', ERA = 'cmnx', ORI = 'buox', TEM = 'cml', EV = ['t', 'v', 'h', 'o', 'tvho', 'tv'];
const pick = (s) => s[Math.floor(Math.random() * s.length)];
for (let i = 0; i < 300; i++) {
  const ev = pick(EV), a = [pick(SEN), pick(IDE), pick(INT), ev, pick(ERA), pick(ORI), pick(TEM)].join('-');
  for (const x of T.choose3(a, Math.random, { pesado: PESADO })) {
    const d = x.d;
    if (ev.includes('t') && (has(d, 'Terror') || /alguns sustos|vários sustos|muitos sustos/.test((FICHAS[d[0]] || {}).su || ''))) quebra.t++;
    if (ev.includes('v') && PESADO[d[0]]) quebra.v++;
    if (ev.includes('h') && has(d, 'Animação')) quebra.h++;
    if (ev.includes('o') && d[4] < 1970) quebra.o++;
  }
}
ok(!quebra.t, 'evitar sustos e terror: nenhum filme de terror ou com sustos');
ok(!quebra.v, 'evitar violência pesada: nenhum filme com aviso de conteúdo pesado');
ok(!quebra.h, 'evitar animação: nenhuma animação');
ok(!quebra.o, 'evitar filmes antigos: nada antes de 1970');
let lentos = 0, n = 0; for (let i = 0; i < 100; i++) for (const x of T.choose3('p-*-e-l-x-x-l')) { n++; if (/^(muito )?lento/.test((FICHAS[x.d[0]] || {}).ri || '')) lentos++; }
ok(lentos / n < 0.2, `evitar ritmo lento: filmes lentos quase não aparecem (${lentos} de ${n})`);
const duas = T.choose3('re-*-e-n-x-x-m');
ok(duas.some((x) => /para dar boas risadas e se emocionar/.test(x.why[0] || '')), 'duas sensações: a curadoria procura filmes que juntam as duas e diz isso no ingresso');

// Tela
const html = fs.readFileSync(ROOT + '/public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
const sleep = (ms) => new Promise((o) => setTimeout(o, ms));
const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window, d = w.document; let sent = null;
w.__sb = { auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => {} } };
const RR = (b, s = 200) => ({ ok: s < 300, status: s, json: async () => b, text: async () => JSON.stringify(b) });
w.fetch = async (u, init = {}) => { const p = String(u); if (p.startsWith('/api/config')) return RR({}); if (p.startsWith('/api/me')) return RR({ loggedIn: false }); if (p.startsWith('/api/trilha')) { sent = JSON.parse(init.body); return RR({ error: 'x' }, 503); } return RR({}); };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
w.IntersectionObserver = class { observe() {} disconnect() {} };
w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.requestAnimationFrame = (fn) => setTimeout(fn, 0);
w.navigator.sendBeacon = () => true;
try { w.eval(app); } catch (e) { console.log('erro ao carregar:', e.message); }
await sleep(500);
d.querySelector('[data-trilha]').click(); await sleep(30);
const b = d.getElementById('trBody'), A = (k) => b.querySelector(`[data-a="${k}"]`), click = async (el) => { el.click(); await sleep(10); };
ok(/Escolha até 2/.test(b.textContent) && b.querySelector('[data-cont]').disabled, 'pergunta 1: "Escolha até 2" e Continuar só depois de escolher');
await click(A('r')); await click(A('e'));
ok(A('r').getAttribute('aria-pressed') === 'true' && A('e').getAttribute('aria-pressed') === 'true' && !b.querySelector('[data-cont]').disabled, 'marca duas sensações');
await click(A('p'));
ok(A('r').getAttribute('aria-pressed') === 'false' && A('p').getAttribute('aria-pressed') === 'true', 'a terceira troca a mais antiga (continua no máximo 2)');
await click(b.querySelector('[data-cont]')); await click(b.querySelector('[data-next]'));
await click(A('E')); await click(b.querySelector('[data-next]'));
if (process.env.SNAP) { await sleep(400); fs.writeFileSync(process.env.SNAP + '-feijao.html', dom.serialize()); }
await click(A('e')); await click(b.querySelector('[data-next]'));
ok(/Tem algo que você prefere evitar\?/.test(b.textContent) && /Marque quantas quiser/.test(b.textContent), 'pergunta 4: o que evitar, com várias respostas');
await click(A('t')); await click(A('h'));
await click(A('n'));
ok(A('n').getAttribute('aria-pressed') === 'true' && A('t').getAttribute('aria-pressed') === 'false', '"Topo tudo" desmarca as outras');
await click(A('v'));
ok(A('n').getAttribute('aria-pressed') === 'false' && A('v').getAttribute('aria-pressed') === 'true', 'marcar uma restrição desmarca "Topo tudo"');
await click(A('o')); if (process.env.SNAP) fs.writeFileSync(process.env.SNAP + '-evitar.html', dom.serialize()); await click(b.querySelector('[data-cont]')); await click(b.querySelector('[data-next]'));
for (const k of ['x', 'x', 'm']) { await click(A(k)); await click(b.querySelector('[data-next]')); }
await sleep(1200);
const sv = JSON.parse(w.localStorage.getItem('fdc:trilha') || '{}'); // 11/12/2026: sem prévia, as respostas ficam guardadas até o e-mail
ok(sv.a === 'ep-E-e-vo-x-x-m', 'respostas no formato novo (' + sv.a + ')');
ok(/Violência pesada, Filmes antigos/.test(b.textContent) && /Me emocionar e Pensar na vida/.test(b.textContent), 'resumo antes do e-mail mostra as duas sensações e as restrições');
const A2 = fs.readFileSync(ROOT + '/public/app.js', 'utf8');
ok(!/q: 'Com quem você vai assistir\?'/.test(A2), 'pergunta "Com quem você vai assistir?" saiu');
console.log(f ? `${f} falharam` : 'todos ok'); process.exit(f ? 1 : 0);
