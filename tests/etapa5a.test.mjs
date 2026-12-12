// Testes da Etapa 5A: mapa "Onde assistir" (VOD) sem links, estados internos e relatório de cobertura no Painel.
// Precisa do jsdom: npm i --no-save jsdom
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const F = ROOT + '/functions', P = ROOT + '/public';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ADMIN_EMAIL: 'dono@site.test', SITE_URL: 'https://site.test' };
const tokens = { tDono: 'dono@site.test', tSub: 'sub@ex.com' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
let DBFAIL = false;
const CATALOG = (await import(F + '/_catalog.js')).default;
const ONDE = (await import(F + '/_onde.js')).default;
const { vodStatus, vodPublic, vodReport, VOD, PLATAFORMAS, TIPOS } = await import(F + '/_vod.js');
const titles = CATALOG.map((d) => d[0]);
const PEND = titles.find((t) => !ONDE[t]);
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.pathname === '/auth/v1/user') { const e = tokens[((init.headers || {}).authorization || '').slice(7)]; return e ? J({ id: 'id-' + e, email: e }) : J({}, 401); }
  if (DBFAIL && u.pathname.startsWith('/rest/')) return J({ message: 'x' }, 500);
  if (u.pathname === '/rest/v1/free_picks') return J([{ email: 'a@ex.com', title: PEND }, { email: 'b@ex.com', title: PEND }, { email: 'dono@site.test', title: titles[499] }]);
  if (u.pathname === '/rest/v1/user_state') return J([{ lista: [PEND, titles[498]] }, { lista: [titles[498]] }]);
  return J([]);
};

// ---------- estados ----------
const now = Date.parse('2026-12-10T15:00:00-03:00');
const O = {
  A: { at: '2026-12-05', br: [{ s: 'Netflix', t: 'assinatura', u: 'https://www.netflix.com/br/title/1' }, { s: 'Netflix', t: 'aluguel' }] },
  B: { at: '2026-12-05', br: [] },
  C: { at: '2026-10-01', br: [{ s: 'MUBI', t: 'assinatura', u: 'https://mubi.com/x' }] },
  D: { at: '2026-12-08', br: [{ s: 'Max', t: 'compra' }], div: 'Max mostra, Google não' },
  E: { at: '2026-12-09', br: [{ s: 'Google Play', t: 'aluguel', src: 'conferido no app' }] },
};
ok(vodStatus('A', now, O).st === 'confirmado' && vodStatus('A', now, O).p.join() === 'Netflix', 'confirmado (plataforma repetida aparece uma vez)');
ok(vodStatus('B', now, O).st === 'nao_confirmado', 'conferido sem plataforma = sem confirmação (não "indisponível")');
ok(vodStatus('Z', now, O).st === 'pendente', 'nunca conferido = pendente');
ok(vodStatus('C', now, O).st === 'vencido', `conferência com mais de ${VOD.VALIDADE_DIAS} dias = vencido`);
ok(vodStatus('D', now, O).st === 'divergente', 'fontes discordando = divergente');
ok(vodStatus('E', now, O).st === 'confirmado', 'aluguel também conta como disponibilidade');
ok(vodStatus('A', now, O).src[0].o === 'netflix.com' && vodStatus('E', now, O).src[0].o === 'conferido no app', 'origem de cada confirmação registrada');
ok(JSON.stringify(vodPublic('A', now, O)) === '{"p":["Netflix"]}', 'público recebe só o nome da plataforma');
ok(['B', 'C', 'D', 'Z'].every((t) => vodPublic(t, now, O).p.length === 0), 'vencido, divergente, sem confirmação e pendente: nada aparece com ✅');
const rep = vodReport(now, O, { Z: { rec: 3, sav: 0 }, C: { rec: 0, sav: 1 } }, ['A', 'B', 'C', 'D', 'E', 'Z']);
ok(rep.total === 6 && rep.counts.confirmado === 2 && rep.counts.nao_confirmado === 1 && rep.counts.pendente === 1 && rep.counts.vencido === 1 && rep.counts.divergente === 1, 'relatório: contagem por estado');
ok(rep.coverage === 33.3 && rep.checked === 50, 'relatório: % de cobertura e % conferido em dia');
ok(rep.queue[0].t === 'Z' && rep.queue[1].t === 'C' && rep.queue.map((x) => x.t).join() === 'Z,C,D,B', 'fila: mais indicados/salvos primeiro, depois divergentes, vencidos e os não encontrados (todos, 10/12/2026)');
ok(rep.platforms.map((p) => p.s).join() === 'Netflix,Google Play' || rep.platforms.map((p) => p.s).join() === 'Google Play,Netflix', 'plataformas contam só confirmações em dia');

// ---------- dados reais ----------
ok(Object.keys(ONDE).every((t) => titles.includes(t)), 'todo título de _onde.js existe no catálogo');
ok(Object.values(ONDE).every((o) => !o.at /* 10/12/2026: pendente de conferência manual */ || /^\d{4}-\d{2}-\d{2}$/.test(o.at) && Date.parse(o.at) <= Date.now() + 864e5), 'datas de conferência válidas (sem data futura)');
const bad = Object.values(ONDE).flatMap((o) => o.br).filter((x) => !PLATAFORMAS.includes(x.s) || !TIPOS.includes(x.t));
ok(!bad.length, 'nomes de plataforma e tipos padronizados' + (bad.length ? ': ' + JSON.stringify(bad.slice(0, 3)) : ''));

// ---------- API pública ----------
const onde = await import(F + '/api/onde.js');
const withLink = Object.keys(ONDE).find((t) => ONDE[t].br.some((x) => x.u));
const rj = await (await onde.onRequestGet({ request: new Request('https://site.test/api/onde?t=' + encodeURIComponent(withLink)) })).text();
ok(!/http|assinatura|aluguel|"at"|"ex"|nota|src/.test(rj) && Object.keys(JSON.parse(rj)).every((k) => k === 'p' || k === 'fora'), '/api/onde: só os nomes, e outros países só com país e plataforma (sem link, tipo, data ou nota)');
ok(JSON.stringify(await (await onde.onRequestGet({ request: new Request('https://site.test/api/onde?t=nada') })).json()) === '{"p":[]}', '/api/onde: título desconhecido não quebra');

// ---------- Painel ----------
const adm = await import(F + '/api/admin/vod.js');
const call = (tok) => adm.onRequestGet({ request: new Request('https://site.test/api/admin/vod', { headers: tok ? { authorization: 'Bearer ' + tok } : {} }), env });
ok((await call('tSub')).status === 403 && (await call()).status === 403, 'relatório só para o dono');
const R1 = await (await call('tDono')).json();
ok(R1.all.length === CATALOG.length && new Set(R1.all.map((x) => x.t)).size === CATALOG.length, 'CSV do catálogo inteiro tem todos os filmes, uma vez cada');
ok(R1.total === CATALOG.length && Object.values(R1.counts).reduce((a, b) => a + b, 0) === CATALOG.length, 'relatório cobre o catálogo inteiro (cada filme em um estado)');
if (PEND) ok(R1.queue[0].t === PEND && R1.queue[0].rec === 2 && R1.queue[0].sav === 1, 'fila começa pelo filme mais indicado/salvo ainda sem conferência');
else ok(R1.queue.every((x) => x.st !== 'confirmado'), 'catálogo todo conferido: fila só com o que precisa reconferir');
{ // a ordem da fila pela procura, com dados de teste (não depende do estado real do _onde.js)
  const rq = vodReport(Date.parse('2026-12-10T12:00:00-03:00'), {}, { [titles[3]]: { rec: 2, sav: 1 } }, titles.slice(0, 10));
  ok(rq.queue[0].t === titles[3] && rq.queue.length === 10, 'fila começa pelo filme mais indicado/salvo ainda sem conferência (dados de teste)');
}
ok(!R1.queue.some((x) => x.t === titles[499] && x.rec), 'indicações do próprio dono não contam como procura');
DBFAIL = true; const R2 = await (await call('tDono')).json(); DBFAIL = false;
ok(R2.partial === true && R2.total === CATALOG.length, 'sem banco: relatório sai mesmo assim (avisa que ignorou a procura)');
const admin = fs.readFileSync(P + '/admin.html', 'utf8');
ok(/href="#vod"/.test(admin) && /id="vodCard"/.test(admin) && /\/api\/admin\/vod/.test(admin), 'Painel: seção "Onde assistir" com o relatório');
ok(/não é indisponibilidade comprovada/.test(admin) && /ANCINE/.test(admin), 'Painel explica que sem confirmação não é indisponível e cita a referência da ANCINE');

// ---------- site ----------
const app = fs.readFileSync(P + '/app.js', 'utf8'), html = fs.readFileSync(P + '/index.html', 'utf8');
ok(!/google\.com\/search/.test(app) && !/data-onde="[^"]*"[^>]*target=/.test(app) && !/data-onde="\$\{[^}]*\}"[^>]*target=/.test(app), 'botões "Onde assistir" não levam a links externos');
ok(!/oGoogle/.test(html + app) && !/primevideo\.com|netflix\.com\/search/.test(app), 'sem busca no Google nem links das plataformas');
ok(/não quer dizer que ele esteja indisponível/.test(fs.readFileSync(F + '/_fdc.js', 'utf8')), 'chat sabe que sem confirmação não é indisponível e não dá links');

// ---------- filtro "Onde assistir" ----------
globalThis.fetch = ((f) => async (url, init = {}) => { const u = new URL(url); if (u.pathname === '/rest/v1/subscriptions') return J([{ email: 'sub@ex.com', until: new Date(Date.now() + 9 * 864e5).toISOString() }]); return f(url, init); })(globalThis.fetch);
const catRes = await (await (await import(F + '/api/catalog.js')).onRequestGet({ request: new Request('https://s.test/api/catalog', { headers: { authorization: 'Bearer tSub' } }), env })).json();
const confT = Object.keys(ONDE).filter((t) => vodStatus(t).st === 'confirmado');
ok(catRes.every((r) => Array.isArray(r[21])) && catRes.filter((r) => r[21].length).length === confT.length, 'catálogo do assinante traz as plataformas confirmadas (campo 21), só as em dia');
ok(!JSON.stringify(catRes.map((r) => r[21])).includes('http'), 'campo 21 só com nomes, sem links');
const page2 = html.replace(/<script type="module"[^>]*><\/script>/, '');
ok(/<div class="fkey"[\s\S]*?<\/div>\s*<select id="onde"/.test(page2) && /<div class="fmore" id="fmore"[^>]*>\s*<select id="cont"/.test(page2), 'filtro "Onde assistir" fica nos filtros principais; continentes dentro de "Filtros avançados"');

const page = html.replace(/<script type="module"[^>]*><\/script>/, '');
const appJs = app.replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
const dom = new JSDOM(page, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
w.__sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1', email: 'sub@ex.com' } } } }), onAuthStateChange() {}, signOut: async () => {} }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }), upsert: async () => ({}) }) };
const Rs = (b) => ({ ok: true, status: 200, json: async () => b });
const catRows = CATALOG.slice(0, 40).map((d) => [...d, ...Array(21 - d.length).fill(null)]).map((d) => (d[1] = d[1] || '', d));
let asked = '';
const catRows40 = catRes.slice(0, 40);
w.fetch = async (url) => { const p = String(url);
  if (p.startsWith('/api/config')) return Rs({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
  if (p.startsWith('/api/me')) return Rs({ loggedIn: true, active: true, email: 'sub@ex.com' });
  if (p.startsWith('/api/catalog')) return Rs(catRows40);
  if (p.startsWith('/api/onde')) { asked = decodeURIComponent(p.split('t=')[1]); return Rs(/Malkovich/.test(asked) ? { p: ['Claro tv+'] } : { p: [] }); }
  if (p.startsWith('/api/favs')) return Rs([]);
  return Rs({}); };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
w.IntersectionObserver = class { observe() {} disconnect() {} };
w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
w.eval(appJs);
await new Promise((r) => setTimeout(r, 500));
const d = w.document;
const btns = [...d.querySelectorAll('#list [data-onde]')];
ok(btns.length > 0 && btns.every((a) => !a.target && !/^https?:/.test(a.getAttribute('href') || '')), 'cards do catálogo: "Onde assistir" abre o quadro do site, sem link externo');
const mal = btns.find((a) => /Malkovich/.test(a.dataset.onde));
mal.click(); await new Promise((r) => setTimeout(r, 30));
const body = d.getElementById('oBody');
ok(d.getElementById('dOnde').open && body.querySelector('.osv svg.ock') && /Claro tv\+/.test(body.textContent) && !/✅/.test(body.textContent), 'quadro mostra a plataforma com o selo de confirmação do site');
ok(!body.querySelector('a') && !/Aluguel|Assinatura|Incluído|R\$|Abrir/.test(body.textContent) && !d.querySelector('#dOnde a'), 'quadro sem links, preço ou tipo de acesso');
const other = btns.find((a) => !/Malkovich/.test(a.dataset.onde));
other.click(); await new Promise((r) => setTimeout(r, 30));
ok(/Ainda não encontramos este filme em plataformas oficiais/.test(body.textContent) && !body.querySelector('svg.ock'), 'sem confirmação: frase de plataformas oficiais (11/12/2026)');

const selW = d.getElementById('onde');
ok(selW.options[0].textContent.includes('Onde assistir') && [...selW.options].some((o) => o.value === 'Claro tv+'), 'filtro lista as plataformas confirmadas');
ok(![...selW.options].some((o) => /sem confirma|indispon/i.test(o.textContent)), 'filtro não tem opção "sem confirmação" (não é indisponibilidade)');
selW.value = 'Claro tv+'; selW.dispatchEvent(new w.Event('change')); await new Promise((r) => setTimeout(r, 30));
const vis = [...d.querySelectorAll('#list .acts')].map((a) => a.dataset.t);
const want = catRows40.filter((r) => r[21].includes('Claro tv+')).map((r) => r[0]);
ok(vis.length === want.length && want.every((t) => vis.includes(t)), `filtrar por Claro tv+ mostra só os filmes confirmados lá (${want.length})`);
ok(!d.getElementById('clr').hidden, 'filtro conta para "Limpar filtros"');
d.getElementById('clr').click(); await new Promise((r) => setTimeout(r, 30));
ok(selW.value === '' && d.querySelectorAll('#list .acts').length === 40, 'limpar filtros volta a mostrar todos');

console.log(`\n${pass} ok, ${fail} falharam`);
process.exit(fail ? 1 : 0);
