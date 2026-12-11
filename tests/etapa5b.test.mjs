// Testes da Etapa 5B: métricas (eventos anônimos do funil, origem, "ativo" com login) e a seção Métricas do Painel.
// A função SQL fdc_metrics (supabase/etapa5.sql) foi testada num Postgres 16 real na entrega.
// Precisa do jsdom: npm i --no-save jsdom
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const F = ROOT + '/functions', P = ROOT + '/public';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ADMIN_EMAIL: 'dono@site.test, andre.x@gmail.com', SITE_URL: 'https://site.test' };
const tokens = { tDono: 'andrex@gmail.com', tSub: 'sub@ex.com' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
let ROWS = [], RPC = null, DBFAIL = false, RPCFAIL = false;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.pathname === '/auth/v1/user') { const e = tokens[((init.headers || {}).authorization || '').slice(7)]; return e ? J({ id: 'id-' + e, email: e }) : J({}, 401); }
  if (u.pathname === '/rest/v1/metrics') { if (DBFAIL) return J({ message: 'relation does not exist' }, 404); ROWS.push({ q: u.search, prefer: init.headers.prefer, body: JSON.parse(init.body) }); return new Response(null, { status: 201 }); }
  if (u.pathname === '/rest/v1/rpc/fdc_metrics') { if (RPCFAIL) return J({ message: 'no function' }, 404); RPC = JSON.parse(init.body); return J({ days: RPC.p_days, funnel: [] }); }
  return J([]);
};
const { cleanEvent, KINDS, SOURCES, spDay } = await import(F + '/_metricas.js');
const SID = 'abcdefghij0123456789';

// ---------- validação ----------
ok(cleanEvent({ sid: SID, k: 'trilha_q', s: 3, src: 'instagram' }).step === 3, 'pergunta da trilha aceita (1 a 7)');
ok(!cleanEvent({ sid: SID, k: 'trilha_q', s: 0 }) && !cleanEvent({ sid: SID, k: 'trilha_q', s: 8 }), 'pergunta fora de 1..7 recusada');
ok(!cleanEvent({ sid: SID, k: 'hack' }) && !cleanEvent({ sid: 'curto', k: 'visita' }) && !cleanEvent({ sid: SID + ';drop', k: 'visita' }), 'tipo de evento e id do navegador validados');
ok(cleanEvent({ sid: SID, k: 'visita', src: 'qualquer' }).src === 'direto' && SOURCES.includes('instagram'), 'origem desconhecida vira "direto"');
ok(cleanEvent({ sid: SID, k: 'visita', email: 'x@y.com' }).email === undefined, 'navegador não consegue mandar e-mail');
ok(cleanEvent({ sid: SID, k: 'visita' }).day === spDay(), 'dia no horário de Brasília');

// ---------- /api/track ----------
const tr = await import(F + '/api/track.js');
const post = (b, tok, ua = 'Mozilla/5.0') => tr.onRequestPost({ request: new Request('https://site.test/api/track', { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), headers: { 'user-agent': ua, ...(tok ? { authorization: 'Bearer ' + tok } : {}) } }), env });
let r = await post({ sid: SID, k: 'trilha_q', s: 2, src: 'instagram' });
ok(r.status === 204 && ROWS.length === 1 && ROWS[0].body[0].kind === 'trilha_q' && ROWS[0].body[0].src === 'instagram' && !('email' in ROWS[0].body[0]), 'evento anônimo gravado (sem e-mail)');
ok(/on_conflict=sid,kind,step,day/.test(ROWS[0].q) && /ignore-duplicates/.test(ROWS[0].prefer), 'uma vez por etapa por dia por navegador (repetição ignorada)');
ROWS = []; r = await post({ sid: SID, k: 'ativo' });
ok(r.status === 204 && ROWS.length === 0, '"ativo" sem login não grava');
r = await post({ sid: SID, k: 'ativo' }, 'tSub');
ok(ROWS.length === 1 && ROWS[0].body[0].email === 'sub@ex.com', '"ativo" com login grava o e-mail conferido pelo servidor');
ROWS = []; await post({ sid: SID, k: 'ativo' }, 'tDono');
ok(ROWS[0].body[0].email === 'dono@site.test', 'dono (inclusive Gmail com pontos) gravado com o e-mail de dono, para ficar de fora');
ROWS = []; await post({ sid: SID, k: 'visita' }, null, 'Googlebot/2.1');
await post('x'.repeat(500)); await post('{nada'); await post({ sid: SID, k: 'outra' });
ok(ROWS.length === 0, 'robôs, corpo grande, JSON inválido e evento desconhecido: nada gravado');
DBFAIL = true; r = await post({ sid: SID, k: 'visita' }); DBFAIL = false;
ok(r.status === 204, 'sem a tabela (etapa5.sql não rodado): responde 204 e o site segue normal');

// ---------- /api/admin/metricas ----------
const adm = await import(F + '/api/admin/metricas.js');
const get = (tok, q = '') => adm.onRequestGet({ request: new Request('https://site.test/api/admin/metricas' + q, { headers: tok ? { authorization: 'Bearer ' + tok } : {} }), env });
ok((await get('tSub')).status === 403 && (await get()).status === 403, 'métricas só para o dono');
let m = await (await get('tDono', '?d=7')).json();
ok(m.days === 7 && RPC.p_days === 7 && m.labels.instagram === 'Instagram', 'período escolhido vai para o banco');
ok(RPC.p_skip.includes('dono@site.test') && RPC.p_skip.includes('andrex@gmail.com'), 'e-mails do dono (também sem pontos no Gmail) ficam fora das contas');
await get('tDono', '?d=9999'); ok(RPC.p_days === 365, 'período limitado a 365 dias');
RPCFAIL = true; m = await (await get('tDono')).json(); RPCFAIL = false;
ok(m.missing === true, 'sem o etapa5.sql: Painel avisa para rodar');

// ---------- SQL ----------
const sql = fs.readFileSync(ROOT + '/supabase/etapa5.sql', 'utf8');
ok(/create unique index if not exists metrics_uq on public\.metrics \(sid, kind, step, day\)/.test(sql) && /enable row level security/.test(sql), 'tabela de métricas: única por dia e fechada ao navegador');
ok(/security definer/.test(sql) && /revoke all on function public\.fdc_metrics/.test(sql) && /to_regclass\('public\.posts'\)/.test(sql), 'função só para o servidor e funciona mesmo sem as tabelas de outras etapas');
ok(!/delete from|drop table|truncate/i.test(sql), 'SQL não apaga nada');
for (const k of Object.keys(KINDS)) if (k !== 'ativo' && k !== 'visita') ok(new RegExp(`track\\('${k}'`).test(fs.readFileSync(P + '/app.js', 'utf8')), `site registra "${k}"`);

// ---------- Painel ----------
const admin = fs.readFileSync(P + '/admin.html', 'utf8');
ok(/href="#metricas"/.test(admin) && /id="metCard"/.test(admin) && /\/api\/admin\/metricas\?d=/.test(admin), 'Painel: seção Métricas com período');
ok(/Funil da trilha/.test(admin) && /Origem e Instagram/.test(admin) && /Comunidade<\/h2>/.test(admin) && /Créditos e chat/.test(admin) && /Retenção e assinatura/.test(admin), 'Painel: funil, origem/Instagram, comunidade, créditos/chat e retenção');
ok(/Insights/.test(admin) && /utm_source=instagram/.test(admin), 'Painel explica o que vem do Instagram e o link da bio');
ok(/Métricas de uso/.test(fs.readFileSync(P + '/termos.html', 'utf8')), 'Política de Privacidade explica as métricas');

// ---------- site (jsdom) ----------
async function site(url, sess, ua) {
  const page = fs.readFileSync(P + '/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
  const app = fs.readFileSync(P + '/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
  const dom = new JSDOM(page, { url, runScripts: 'outside-only', pretendToBeVisual: true, beforeParse: (win) => Object.defineProperty(win.navigator, 'userAgent', { get: () => ua || 'Mozilla/5.0 (iPhone) Safari' }) });
  const w = dom.window, sent = [];
  w.__sb = { auth: { getSession: async () => ({ data: { session: sess } }), onAuthStateChange() {}, signOut: async () => {}, refreshSession: async () => ({ data: { session: null } }) }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }), upsert: async () => ({}) }) };
  const R = (b) => ({ ok: true, status: 200, json: async () => b });
  w.fetch = async (u, init = {}) => { const p = String(u);
    if (p.startsWith('/api/track')) { sent.push({ ...JSON.parse(init.body), auth: (init.headers || {}).authorization || '' }); return { ok: true, status: 204 }; }
    if (p.startsWith('/api/config')) return R({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
    if (p.startsWith('/api/me')) return R(sess ? { loggedIn: true, active: false, email: 'gr@ex.com', picks: { ready: true, left: 3, trilha_left: 1, chat_left: 2 } } : { loggedIn: false });
    return R({}); };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
  w.eval(app);
  await new Promise((r) => setTimeout(r, 400));
  return { w, d: w.document, sent };
}
let S = await site('https://pipocacomfeijao.com.br/?utm_source=instagram', null);
ok(S.sent.length === 1 && S.sent[0].k === 'visita' && S.sent[0].src === 'instagram' && /^[A-Za-z0-9]{16,40}$/.test(S.sent[0].sid) && !S.sent[0].auth, 'visitante: visita anônima com a origem (Instagram)');
S.d.querySelector('#hero [data-trilha]').click(); await new Promise((r) => setTimeout(r, 30));
ok(S.sent.some((e) => e.k === 'cta') && S.sent.some((e) => e.k === 'trilha_inicio'), 'chamada principal e início da trilha contados');
S.d.querySelector('#trBody [data-a]').click(); await new Promise((r) => setTimeout(r, 20));
S.d.querySelector('#trBody [data-cont]').click(); await new Promise((r) => setTimeout(r, 20)); // pergunta 1 aceita até 2 respostas: confirma com Continuar
ok(S.sent.some((e) => e.k === 'trilha_q' && e.s === 1), 'resposta da pergunta 1 contada');
S.d.querySelector('#trBody [data-next]').click(); await new Promise((r) => setTimeout(r, 20));
S.d.querySelector('#trBack').click(); await new Promise((r) => setTimeout(r, 20));
S.d.querySelector('#trBack').click(); await new Promise((r) => setTimeout(r, 20));
S.d.querySelector('#trBody [data-a]').click(); await new Promise((r) => setTimeout(r, 20));
if (S.d.querySelector('#trBody [data-cont]:not([disabled])')) S.d.querySelector('#trBody [data-cont]').click(); await new Promise((r) => setTimeout(r, 20));
ok(S.sent.filter((e) => e.k === 'trilha_q' && e.s === 1).length === 1, 'voltar e responder de novo não conta duas vezes');
const sid1 = S.sent[0].sid;
S = await site('https://pipocacomfeijao.com.br/', null, 'Mozilla/5.0 (iPhone) Instagram 300.0');
ok(S.sent[0].src === 'instagram', 'navegador do app do Instagram reconhecido como origem');
S = await site('https://pipocacomfeijao.com.br/?ref=abc123', { access_token: 'tok', user: { id: 'u1', email: 'gr@ex.com' } });
const at = S.sent.find((e) => e.k === 'ativo'), vi = S.sent.find((e) => e.k === 'visita');
ok(S.sent[0].src === 'indicacao', 'link de indicação vira a origem "indicação"');
ok(at && at.auth === 'Bearer tok' && vi && !vi.auth, 'logado: "ativo" vai com o login (para retenção), a visita segue anônima');
ok(sid1 && S.sent[0].sid !== sid1, 'cada navegador tem o seu número aleatório');

console.log(`\n${pass} ok, ${fail} falharam`);
process.exit(fail ? 1 : 0);
