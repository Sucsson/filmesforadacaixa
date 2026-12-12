// Funil de aquisição e resgate da Maratona (12/12/2026, docs/funil-maratona.md): 1º ingresso pelo Quiz, 2º pelo Chat
// (2 seções: entender o momento e refinar), 3º pelos Filtros (Premissa · Emoção · Grau de feijão, cards borrados),
// página da Maratona na conta grátis (3 vagas com a ferramenta de origem) e conclusão com a assinatura. Supabase simulado.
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

const T3 = await import(R + '/_trilha.js');
const { KINDS } = await import(R + '/_metricas.js');
const { grauPublico } = await import(R + '/_grau.js');
const CUR = (await import(R + '/_curadoria.js')).default;

// 1. Regras dos filtros (sem IA)
let vazio = 0, combos = 0, det = true, faixa = true;
for (const p of 'ETRAIXSDM') for (const e of T3.EMO12) for (const g of 'bmax') {
  combos++; const c = T3.candidatosFiltro({ p, e, g }, [], 're-T-e-n-x-x-m', { pesado: PESADO });
  if (!c.length) vazio++;
  if (c.map((x) => x.d[0]).join('|') !== T3.candidatosFiltro({ p, e, g }, [], 're-T-e-n-x-x-m', { pesado: PESADO }).map((x) => x.d[0]).join('|')) det = false;
  const [lo, hi] = T3.FILTRO_G[g];
  for (const x of c) { const cu = CUR[x.d[0]], gr = grauPublico(x.d[0]) || 0; if (x.n === 3 && !(cu[1].includes(p) && cu[0].includes(e) && gr >= lo && gr <= hi)) faixa = false; }
}
ok(combos === 432 && vazio === 0, 'as 432 combinações de filtros sempre têm seleção');
ok(det, 'mesmos filtros = mesma seleção, na mesma ordem (a escolha do card vale entre os dois pedidos)');
ok(faixa, 'os marcados com as 3 características têm de fato Premissa, Emoção e Grau de feijão pedidos');
const c1 = T3.candidatosFiltro({ p: 'T', e: 'n', g: 'a' }, [], null);
ok(c1.length >= 3 && c1.length <= 6 && c1.every((x) => x.n === 3), 'Tempo fora de ordem + nó na cabeça + Grau alto: até 6, todos com as 3');
const usados = c1.slice(0, 2).map((x) => x.d[0]);
ok(!T3.candidatosFiltro({ p: 'T', e: 'n', g: 'a' }, usados, null).some((x) => usados.includes(x.d[0])), 'nunca repete um ingresso já resgatado');
ok(!T3.candidatosFiltro({ p: 'E', e: 'r', g: 'm' }, [], 're-T-e-v-x-x-m', { pesado: PESADO }).some((x) => PESADO[x.d[0]]), 'quem pediu para evitar violência não recebe filme pesado nos filtros');
ok(T3.porqueFiltro(c1[0], { p: 'T', e: 'n', g: 'a' }).join('|') === 'premissa Tempo fora de ordem|para dar um nó na cabeça|Grau de feijão alto', 'motivos do ingresso = as características que o filme tem');
ok(!T3.filtrosOk({ p: 'Z', e: 'r', g: 'b' }) && !T3.filtrosOk({ p: 'E', e: 'q', g: 'b' }) && !T3.filtrosOk({ p: 'E', e: 'r', g: 'z' }) && T3.filtrosOk({ p: 'E', e: 'r', g: 'b' }), 'filtros inválidos são recusados');
const ch = T3.ajustar('re-T-e-n-x-x-m', { k: 'chat', txt: 'quero dar risada', d: '+', tm: 'c' });
ok(ch.A[0] === 'r' && ch.A[2] === 'x' && ch.A[6] === 'c' && ch.fe === '+', 'chat: o texto (seção 1) e o refinamento (seção 2) entram juntos');
ok(T3.ajustar('re-T-e-n-x-x-m', { k: 'chat', txt: 'algo bem estranho', d: '-' }).A[2] === 'x', 'chat: se o texto já falou do Grau de feijão, vale o que a pessoa escreveu');
ok(KINDS.trilha_passo === 5, 'métrica trilha_passo vai até 5 (abriu Filtros · viu a conclusão)');

// 2. Servidor
let r = await call({ answers: 're-T-e-n-x-x-m' }, 'tA');
ok(r.s === 200 && r.j.pend === 2 && r.j.films.length === 1, 'Quiz: revela o 1º e guarda 2 vagas');
r = await call({ resgate: 3, filtros: { p: 'T', e: 'n', g: 'a' } }, 'tA');
ok(r.s === 409, 'os ingressos saem na ordem: Filtros só depois do Chat');
const antes = JSON.stringify(T.free_picks);
r = await call({ resgate: 2, ler: 'quero algo para dar risada, sem terror' }, 'tA');
ok(r.s === 200 && r.j.entendi.includes('para dar boas risadas') && r.j.entendi.includes('sem sustos') && r.j.feijao === false && JSON.stringify(T.free_picks) === antes, 'Chat, seção 1: o curador diz o que entendeu e nada é gravado');
r = await call({ resgate: 2, ajuste: { k: 'chat', txt: 'quero algo para dar risada, sem terror', d: '+' } }, 'tA');
const f2 = r.j.films && r.j.films[1];
ok(r.s === 200 && r.j.pend === 1 && f2 && f2.aj.k === 'chat' && f2.aj.entendi.length === 2, 'Chat, seção 2: refina e revela o 2º');
const fl = { p: 'T', e: 'n', g: 'a' };
r = await call({ resgate: 3, filtros: fl }, 'tA');
const naoGravou = T.free_picks.some((x) => x.email === 'ana@ex.com' && x.conv_id === 'trilha:3:p');
ok(r.s === 200 && r.j.sel >= 3 && r.j.exato === r.j.sel && !r.j.films && !JSON.stringify(r.j).includes('(') && naoGravou, 'Filtros: a seleção volta só com a quantidade (nenhum título antes da escolha) e nada é gravado');
ok((await call({ resgate: 3, filtros: { p: 'Q', e: 'n', g: 'a' } }, 'tA')).s === 400 && (await call({ resgate: 3, filtros: fl, escolha: 9 }, 'tA')).s === 400, 'filtro inválido ou card fora da seleção: 400');
const usadosA = r.j.sel && T.free_picks.filter((x) => x.email === 'ana@ex.com' && !/:p$/.test(x.conv_id || '')).map((x) => x.title);
const esperado = T3.candidatosFiltro(fl, usadosA, 're-T-e-n-x-x-m', { pesado: PESADO })[1].d[0];
r = await call({ resgate: 3, filtros: fl, escolha: 1 }, 'tA');
const f3 = r.j.films && r.j.films[2];
ok(r.s === 200 && r.j.pend === 0 && f3 && f3.t === esperado && f3.aj.k === 'filtros' && f3.aj.exato === true && f3.pm === 'T' && f3.why.length === 3, 'Filtros: o card escolhido é revelado (o mesmo da seleção) e vira o 3º');
ok(T.free_picks.some((x) => x.email === 'ana@ex.com' && x.conv_id === 'trilha:3' && x.title === esperado), 'o 3º fica gravado na vaga reservada (contagem igual)');
r = await call({ resgate: 3, filtros: fl, escolha: 0 }, 'tA');
ok(r.s === 200 && r.j.again && r.j.films[2].t === esperado, 'pedir de novo não troca o ingresso já revelado');
ok(T.events.some((e) => /^n:3\|a:filtros\|f:Tna\|x:1$/.test(e.detail || '')), 'evento trilha_resgate registra os filtros usados');

// 3. Tela
const html = fs.readFileSync(ROOT + '/public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
const hero = (html.match(/<div class="hero" id="hero">[\s\S]*?<\/div>/) || [''])[0];
ok(/Descubra sua próxima maratona/.test(hero) && /Três ingressos\. Três maneiras de encontrar filmes que combinam com você\./.test(hero) && /Resgatar meu primeiro ingresso/.test(hero), 'topo: título, "Três ingressos. Três maneiras…" e "Resgatar meu primeiro ingresso"');
ok(!/fora da caixa/i.test(app + html), 'sem "fora da caixa" nos textos do site');
const sleep = (ms) => new Promise((ok2) => setTimeout(ok2, ms));
const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window, d = w.document; const posts = [];
const mk = (t, fe, ex, pm, extra = {}) => { const x = CATALOG.find((c) => c[0] === t); return { t, y: x[4], c: x[5], g: x[8], m: x[11], r: x[9], s: x[7], p: pm, l: '', fe, ex, pm, cu: 'Uma escolha da curadoria.', di: '', why: ['para dar boas risadas'], ...extra }; };
const F = [mk(CATALOG[0][0], 5, 'r', 'E'), mk(CATALOG[1][0], 8, 'g', 'S', { aj: { k: 'chat', entendi: ['para dar boas risadas'] } }), mk(CATALOG[2][0], 8, 'n', 'T', { aj: { k: 'filtros', p: 'T', e: 'n', g: 'a', exato: true } })];
const picks0 = { ready: true, used: 0, left: 3, trilha_done: false, trilha_left: 1, chat_left: 0, paid: 0, chat_credits: 0 };
const pk = (pend) => ({ ...picks0, used: 3, left: 0, trilha_done: true, trilha_left: 0, pend });
w.__sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1', email: 'z@ex.com' } } } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => {} }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) };
let EST = { film: F[0], films: [F[0]], pend: 2, picks: pk(2) };
const RR = (b, s = 200) => ({ ok: s < 300, status: s, json: async () => b, text: async () => JSON.stringify(b) });
w.fetch = async (url, init = {}) => { const p = String(url);
  if (p.startsWith('/api/config')) return RR({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
  if (p.startsWith('/api/me')) return RR({ loggedIn: true, active: false, email: 'z@ex.com', nick: 'Zé', regras: true, picks: picks0 });
  if (p.startsWith('/api/catalog')) return RR(CATALOG.slice(0, 5));
  if (p.startsWith('/api/trilha') && init.method === 'POST') {
    const b = JSON.parse(init.body); posts.push(b);
    if (b.ler) return RR({ entendi: ['para dar boas risadas'], feijao: false });
    if (b.resgate === 2) { EST = { film: F[0], films: [F[0], F[1]], pend: 1, picks: pk(1) }; return RR({ ...EST, novo: F[1].t }); }
    if (b.resgate === 3 && b.escolha == null) return RR({ sel: 5, exato: 3 });
    if (b.resgate === 3) { EST = { film: F[0], films: F, pend: 0, picks: pk(0) }; return RR({ ...EST, novo: F[2].t }); }
    return RR({ film: F[0], why: F[0].why, films: [F[0]], pend: 2, picks: pk(2) });
  }
  if (p.startsWith('/api/trilha')) return RR(EST);
  return RR({}); };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
w.IntersectionObserver = class { observe() {} disconnect() {} };
w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.requestAnimationFrame = (fn) => setTimeout(fn, 0);
w.navigator.sendBeacon = () => true;
try { w.eval(app); } catch (er) { console.log('erro ao carregar:', er.message); }
await sleep(500);
d.querySelector('[data-trilha]').click(); await sleep(50);
const body = d.getElementById('trBody'), dlg = d.getElementById('dTrilha'), quota = d.getElementById('quota');
for (let i = 0; i < 7; i++) {
  body.querySelector('[data-a]').click(); await sleep(10);
  if (body.querySelector('[data-cont]')) { body.querySelector('[data-cont]').click(); await sleep(10); }
  body.querySelector('[data-next]').click(); await sleep(10);
}
await sleep(1600);
const snap = (n) => { if (process.env.SNAP) fs.writeFileSync(process.env.SNAP + '-' + n + '.html', dom.serialize()); };
snap('1');
ok(body.querySelectorAll('.tkc').length === 1 && /Ingresso 1 de 3 · Quiz/.test(body.textContent) && body.querySelector('[data-mara]') && /Resgatar meu ingresso/.test(body.querySelector('[data-mara]').textContent), '1º ingresso (Quiz) revelado, com "Resgatar meu ingresso"');
body.querySelector('[data-mara]').click(); await sleep(30);
snap('pag1');
const slots = () => [...quota.querySelectorAll('.mslot')];
ok(!dlg.open && quota.querySelector('.mara') && slots().length === 3 && /Quiz/.test(slots()[0].querySelector('.mtag').textContent) && /Ingresso conquistado/.test(slots()[0].textContent) && slots()[1].classList.contains('mvazio') && slots()[2].classList.contains('mvazio'), 'página da Maratona: 3 vagas, o 1º conquistado (Quiz) e 2 vazias');
ok(/Seu primeiro filme já está escolhido\. Mas e se você pudesse simplesmente conversar/.test(quota.textContent) && /Resgatar segundo ingresso/.test(quota.querySelector('.mbox').textContent), 'caixa de condução para o 2º ingresso');
ok(quota.querySelector('.mtools') && /Chat de descoberta/.test(quota.textContent) && quota.querySelectorAll('.mfx button').length === 3 && quota.querySelector('.mfx button').disabled, 'chat e barra de filtros na página (filtros bloqueados até o 2º)');
quota.querySelector('.mbox [data-ticket]').click(); await sleep(400);
snap('chat');
ok(dlg.open && /Que bom ter você por aqui! Vamos encontrar mais um filme para sua maratona\?/.test(body.textContent) && /o que você gostaria de assistir neste momento\?/.test(body.textContent) && d.getElementById('trLivre'), 'Chat: mensagem inicial do documento e campo para escrever');
d.getElementById('trLivre').value = 'algo para dar risada';
body.querySelector('#trLivreF').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); await sleep(700);
ok(posts.some((p) => p.ler === 'algo para dar risada') && /Entendi: para dar boas risadas/.test(body.textContent) && /Para refinar a busca/.test(body.textContent) && body.querySelector('[data-c2="f+"]'), 'Chat, seção 2: o curador diz o que entendeu e faz uma pergunta para refinar');
body.querySelector('[data-c2="f+"]').click(); await sleep(1500);
snap('2');
ok(posts.some((p) => p.resgate === 2 && p.ajuste && p.ajuste.k === 'chat' && p.ajuste.d === '+' && p.ajuste.txt === 'algo para dar risada'), 'texto e refinamento vão juntos ao servidor');
ok(/Ingresso 2 de 3 · Chat/.test(body.textContent) && /Encontrei pelo que você contou: para dar boas risadas/.test(body.textContent) && body.querySelector('[data-mara]'), '2º revelado com a justificativa e "Resgatar meu ingresso"');
body.querySelector('[data-mara]').click(); await sleep(30);
ok(!dlg.open && /Chat/.test(slots()[1].querySelector('.mtag').textContent) && !slots()[1].classList.contains('mvazio') && /Agora vamos encontrar um filme do seu jeito/.test(quota.textContent) && /Resgatar terceiro ingresso/.test(quota.textContent) && !quota.querySelector('.mfx button').disabled, 'página: 2º na vaga do Chat e a caixa do 3º; filtros liberados');
quota.querySelector('.mfx button').click(); await sleep(400);
snap('filt');
ok(dlg.open && body.querySelectorAll('[data-fp]').length === 9 && /Que tipo de história você quer encontrar\?/.test(body.textContent) && body.querySelectorAll('.flstep li').length === 3, 'Filtros, passo 1: as 9 premissas com símbolo e descrição');
body.querySelector('[data-fp="T"]').click(); await sleep(10);
ok(body.querySelectorAll('[data-fe]').length === 12 && /O que você quer sentir\?/.test(body.textContent), 'passo 2: os 12 estados emocionais');
d.getElementById('trBack').click(); await sleep(10);
ok(body.querySelectorAll('[data-fp]').length === 9 && body.querySelector('[data-fp="T"]').getAttribute('aria-pressed') === 'true', 'voltar mantém a premissa escolhida');
body.querySelector('[data-fp="T"]').click(); await sleep(10);
body.querySelector('[data-fe="n"]').click(); await sleep(10);
ok(body.querySelectorAll('[data-fg]').length === 4 && /1 a 3/.test(body.textContent) && /9 a 10/.test(body.textContent), 'passo 3: Grau de feijão em 4 faixas');
body.querySelector('[data-fg="a"]').click(); await sleep(10);
ok(/Encontramos o caminho da sua próxima descoberta\./.test(body.textContent) && /Tempo fora de ordem/.test(body.textContent) && /Para dar um nó na cabeça/.test(body.textContent) && /Mostrar minha seleção/.test(body.querySelector('[data-flsel]').textContent), 'confirmação com as 3 escolhas e "Mostrar minha seleção"');
body.querySelector('[data-flsel]').click(); await sleep(50);
snap('sel');
ok(posts.some((p) => p.resgate === 3 && p.filtros && p.escolha == null) && body.querySelectorAll('.flcard').length === 5 && !/\(\d{4}\)/.test(body.querySelector('.flsel').textContent) && /3 filmes reúnem as três características/.test(body.textContent), 'seleção: 5 cards borrados, sem título, com o aviso de quantos têm as 3');
body.querySelectorAll('.flcard')[3].click(); await sleep(1500);
ok(posts.some((p) => p.resgate === 3 && p.escolha === 3 && p.filtros.p === 'T' && p.filtros.e === 'n' && p.filtros.g === 'a'), 'o card escolhido vai ao servidor');
ok(/Ingresso 3 de 3 · Filtros/.test(body.textContent) && /reúne as três características/.test(body.textContent) && body.querySelector('[data-mara]'), '3º revelado com "Resgatar meu ingresso"');
body.querySelector('[data-mara]').click(); await sleep(30);
snap('fim');
ok(dlg.open && /Você desbloqueou seu fim de semana sem perder horas caçando o que assistir!/.test(body.textContent) && /Sua Maratona Pipoca com Feijão está completa\./.test(body.textContent) && /Mas essa foi só uma pequena amostra/.test(body.textContent) && body.querySelectorAll('.mfim .fbben li').length === 4 && /Quero descobrir meu próximo filme/.test(body.querySelector('.mfim [data-paywall]').textContent), 'conclusão: texto do documento, 4 benefícios e "Quero descobrir meu próximo filme"');
ok(body.querySelectorAll('.trmini').length === 3 && /Quiz/.test(body.querySelectorAll('.trmini')[0].textContent) && /Filtros/.test(body.querySelectorAll('.trmini')[2].textContent), 'os 3 ingressos resumidos com a ferramenta de cada um');
dlg.close(); w.eval('showQuota()'); await sleep(20);
ok(slots().length === 3 && !quota.querySelector('.mvazio') && /Filtros/.test(slots()[2].querySelector('.mtag').textContent) && quota.querySelector('.mfim [data-paywall]') && !quota.querySelector('.mtools'), 'página com a Maratona completa e a conversão para a assinatura');

// 4. Correção (12/12/2026): conta com a Maratona completa e só 1 filme guardado no aparelho não fica em "Carregando…"
{
  const dom3 = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w3 = dom3.window;
  w3.localStorage.setItem('pcf:qind:u1', JSON.stringify([F[0]]));
  w3.localStorage.setItem('fdc:me', JSON.stringify({ loggedIn: true, active: false, email: 'z@ex.com', picks: pk(0) }));
  Object.assign(w3, { __sb: w.__sb, matchMedia: w.matchMedia, IntersectionObserver: w.IntersectionObserver, scrollTo: () => {}, requestAnimationFrame: (fn) => setTimeout(fn, 0) });
  w3.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w3.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w3.HTMLElement.prototype.scrollIntoView = () => {}; w3.navigator.sendBeacon = () => true;
  let gets = 0, falha = true;
  w3.fetch = async (url, init = {}) => { const p = String(url);
    if (p.startsWith('/api/config')) return RR({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
    if (p.startsWith('/api/me')) return RR({ loggedIn: true, active: false, email: 'z@ex.com', nick: 'Zé', regras: true, picks: pk(0) });
    if (p.startsWith('/api/catalog')) return RR(CATALOG.slice(0, 5));
    if (p.startsWith('/api/trilha')) { gets++; return falha && gets === 1 ? RR({ error: 'x' }, 500) : RR({ film: F[0], films: F, pend: 0, picks: pk(0) }); }
    return RR({}); };
  try { w3.eval(app); } catch (er) { console.log('erro ao carregar 3:', er.message); }
  await sleep(700);
  const q3 = w3.document.getElementById('quota');
  ok(!/Carregando/.test(q3.textContent) && q3.querySelector('[data-mrel]'), 'se a busca falha, a vaga não fica em "Carregando…": aparece "Tentar de novo"');
  falha = false; q3.querySelector('[data-mrel]').click(); await sleep(300);
  ok(q3.querySelectorAll('.mslot').length === 3 && !q3.querySelector('.mvazio') && !/Carregando/.test(q3.textContent), 'depois de buscar de novo, os 3 filmes aparecem nas vagas');
}
console.log(f ? `${f} falharam` : 'todos ok'); process.exit(f ? 1 : 0);
