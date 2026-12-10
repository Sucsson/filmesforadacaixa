// Testes da Fase 2 do painel de inteligência (08/12/2026): estrutura analítica.
// Supabase e Mercado Pago simulados em memória. O SQL (supabase/etapa8.sql) foi testado num Postgres 16 real na entrega.
// Precisa do jsdom: npm i --no-save jsdom
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const F = ROOT + '/functions', P = ROOT + '/public';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', MP_ACCESS_TOKEN: 'mp', SITE_URL: 'https://site.test', ADMIN_EMAIL: 'dono@site.test' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
let T = {}, MISSING = new Set(), LOG = [];
const tokens = { tDono: 'dono@site.test', tAna: 'ana@ex.com' };
const MPP = {}, MPAY = {}, PRE = {};
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'on_conflict', 'order', 'limit'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : true);
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/user') { const e = tokens[((init.headers || {}).authorization || '').slice(7)]; return e ? J({ id: 'id-' + e, email: e }) : J({}, 401); }
  if (u.host === 'sb.test' && u.pathname.startsWith('/rest/v1/')) {
    const t = u.pathname.slice(9); LOG.push([m, t, u.search]);
    if (MISSING.has(t)) return J({ message: 'relation does not exist' }, 404);
    const oc = u.searchParams.get('on_conflict');
    if (t === 'metrics' && oc && oc.includes('ref') && MISSING.has('metrics.ref')) return J({ message: 'column ref does not exist' }, 400);
    T[t] ||= []; const f = parse(u.search.slice(1));
    if (m === 'GET') return J(T[t].filter((r) => match(r, f)));
    if (m === 'POST') {
      const keys = oc ? oc.split(',') : null; const ignore = /ignore-duplicates/.test((init.headers || {}).prefer || '');
      for (const r of body) { const ex = keys && T[t].find((x) => keys.every((k) => String(x[k] ?? '') === String(r[k] ?? ''))); if (ex) { if (!ignore) Object.assign(ex, r); continue; } T[t].push({ created_at: new Date().toISOString(), ...r }); }
      return J(body);
    }
    if (m === 'PATCH') { const rows = T[t].filter((r) => match(r, f)); rows.forEach((r) => Object.assign(r, body)); return J(rows); }
  }
  if (u.host === 'api.mercadopago.com') {
    if (u.pathname.startsWith('/authorized_payments/')) return J(MPP[u.pathname.split('/').pop()]);
    if (u.pathname.startsWith('/v1/payments/search')) return J({ results: Object.values(MPAY) });
    if (u.pathname.startsWith('/v1/payments/')) { const p = MPAY[u.pathname.split('/').pop()]; return p ? J(p) : J({}, 404); }
    if (u.pathname === '/preapproval' && m === 'POST') { const id = 'P' + (Object.keys(PRE).length + 1); PRE[id] = { id, status: 'pending', init_point: 'https://mp.test/' + id, external_reference: body.external_reference }; return J(PRE[id]); }
    if (u.pathname.startsWith('/preapproval/')) return J(PRE[u.pathname.split('/').pop()] || {});
  }
  if (u.host === 'api.resend.com') return J({ id: 'm' });
  throw new Error('fetch não simulado: ' + m + ' ' + url);
};
const SID = 'abcdefghijklmnop12', SID2 = 'zyxwvutsrqponmlk34', SID3 = 'novonavegador99999';
const req = (path, body, tok, ua = 'Mozilla/5.0 (iPhone)') => new Request('https://site.test' + path, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'content-type': 'application/json', 'user-agent': ua, ...(tok ? { authorization: 'Bearer ' + tok } : {}) } });

// ---------- regras dos eventos ----------
const M = await import(F + '/_metricas.js');
ok(M.cleanEvent({ sid: SID, k: 'bastidores', r: 'Coherence (2013)', dev: 'celular' }).ref === 'Coherence (2013)', 'evento de filme guarda o título (ref) e o aparelho');
ok(!M.cleanEvent({ sid: SID, k: 'onde' }) && !M.cleanEvent({ sid: SID, k: 'salvar', r: '   ' }), 'evento de filme sem título é recusado');
ok(M.cleanEvent({ sid: SID, k: 'busca', r: 'Fale com ana@ex.com 21 99999-8888' }).ref === 'fale com [e-mail] [número]', 'busca: minúsculas, sem e-mail nem números longos');
ok(!M.cleanEvent({ sid: SID, k: 'busca', r: 'a' }), 'busca de 1 letra não conta');
ok(M.cleanEvent({ sid: SID, k: 'paywall', s: 1 }) && M.cleanEvent({ sid: SID, k: 'paywall', s: 2 }) && !M.cleanEvent({ sid: SID, k: 'paywall', s: 0 }) && !M.cleanEvent({ sid: SID, k: 'paywall', s: 3 }), 'paywall só com motivo 1 (3 indicações) ou 2 (bloqueado)');
ok(M.cleanEvent({ sid: SID, k: 'avaliar', s: 1, r: 'X' }) && !M.cleanEvent({ sid: SID, k: 'avaliar', s: 0, r: 'X' }), 'avaliação: 1 = 👍, 2 = 👎');
ok(!M.cleanEvent({ sid: SID, k: 'checkout' }) && 'checkout' in M.SERVER_KINDS, 'checkout só pode ser gravado pelo servidor');
ok(M.cleanEvent({ sid: SID, k: 'visita', dev: 'geladeira' }).dev === undefined, 'aparelho desconhecido é ignorado');
ok(M.deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)') === 'celular' && M.deviceOf('Mozilla/5.0 (iPad; CPU OS 17_0)') === 'tablet' && M.deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64)') === 'computador', 'tipo de aparelho pelo navegador');
const A = M.cleanAttr({ us: 'Instagram', um: 'Bio', uc: 'Dez-2026', ut: '', uk: '', rf: 'l.instagram.com', lp: '/', dv: 'celular', d: '2026-12-01' }, SID, 'instagram');
ok(A.utm_source === 'instagram' && A.utm_medium === 'bio' && A.utm_campaign === 'dez-2026' && A.utm_content === null && A.referrer === 'l.instagram.com' && A.first_day === '2026-12-01', 'origem completa: os 5 UTM, domínio de onde veio e dia da 1ª visita');
ok(M.cleanAttr({ rf: 'evil.com/<script>', lp: 'javascript:x', d: '2999-01-01' }, SID, 'x').referrer === null && M.cleanAttr({ lp: 'javascript:x' }, SID, 'x').landing === '/' && M.cleanAttr({ d: '2999-01-01' }, SID, 'x').first_day === M.spDay(), 'origem: domínio, página e data inválidos são descartados');
ok(M.cleanAttr({}, 'curto', 'x') === null, 'origem sem id de navegador válido não é gravada');

// ---------- /api/track ----------
const tr = await import(F + '/api/track.js');
await tr.onRequestPost({ request: req('/api/track', { sid: SID, k: 'visita', src: 'instagram', dev: 'celular', a: { us: 'instagram', um: 'bio', uc: 'dez', lp: '/', dv: 'celular', d: M.spDay() } }), env });
ok(T.visitors && T.visitors.length === 1 && T.visitors[0].utm_campaign === 'dez' && T.visitors[0].dev === 'celular', 'visita grava a origem do navegador (visitors)');
await tr.onRequestPost({ request: req('/api/track', { sid: SID, k: 'visita', src: 'google', a: { us: 'google' } }), env });
ok(T.visitors.length === 1 && T.visitors[0].src === 'instagram', 'a 1ª origem do navegador nunca é trocada');
for (const t of ['Coherence (2013)', 'Vivarium (2019)', 'Vivarium (2019)']) await tr.onRequestPost({ request: req('/api/track', { sid: SID, k: 'bastidores', r: t, dev: 'celular' }), env });
ok(T.metrics.filter((r) => r.kind === 'bastidores').length === 2, 'filmes diferentes no mesmo dia contam os dois; o mesmo filme conta uma vez');
ok(LOG.some(([m, t, q]) => t === 'metrics' && /on_conflict=sid%2Ckind%2Cstep%2Cday%2Cref|on_conflict=sid,kind,step,day,ref/.test(q)), 'regra de 1 por dia inclui o objeto (ref)');
await tr.onRequestPost({ request: req('/api/track', { sid: SID, k: 'ativo', src: 'instagram', a: { us: 'instagram' } }, 'tAna'), env });
ok(T.user_origin && T.user_origin.length === 1 && T.user_origin[0].email === 'ana@ex.com' && T.user_origin[0].utm_medium === 'bio' && T.user_origin[0].via === 'login', 'no login, a origem do navegador fica ligada à conta');
await tr.onRequestPost({ request: req('/api/track', { sid: SID2, k: 'ativo', src: 'google', a: { us: 'google' } }, 'tAna'), env });
ok(T.user_origin.length === 1 && T.user_origin[0].utm_source === 'instagram', 'a 1ª origem da conta nunca é trocada (outro aparelho depois não muda)');
await tr.onRequestPost({ request: req('/api/track', { sid: SID, k: 'ativo' }, 'tDono'), env });
ok(!T.user_origin.some((r) => r.email === 'dono@site.test'), 'conta do dono não ganha origem');
// Antes do etapa8.sql: grava no formato antigo
MISSING.add('metrics.ref'); const before = T.metrics.length;
await tr.onRequestPost({ request: req('/api/track', { sid: SID2, k: 'cta' }), env });
await tr.onRequestPost({ request: req('/api/track', { sid: SID2, k: 'onde', r: 'X' }), env });
const last = T.metrics[T.metrics.length - 1];
ok(T.metrics.length === before + 1 && last.kind === 'cta' && !('ref' in last) && !('dev' in last), 'sem o etapa8.sql: eventos antigos continuam (formato antigo) e os novos esperam o SQL');
MISSING.delete('metrics.ref');
MISSING.add('visitors'); MISSING.add('user_origin');
const r0 = await tr.onRequestPost({ request: req('/api/track', { sid: SID2, k: 'ativo', a: {} }, 'tAna'), env });
ok(r0.status === 204, 'sem as tabelas novas a métrica nunca dá erro (sempre 204)');
MISSING.clear();

// ---------- histórico de assinatura ----------
const lib = await import(F + '/_lib.js');
ok(lib.subChanged(null, { status: 'pending' }) && !lib.subChanged({ status: 'authorized', until: '2026-12-30T00:00:00Z' }, { status: 'authorized', until: '2026-12-30T00:00:30Z' }) && lib.subChanged({ status: 'authorized', until: '2026-12-30T00:00:00Z' }, { status: 'authorized', until: '2027-01-30T00:00:00Z' }) && lib.subChanged({ status: 'authorized' }, { status: 'cancelled' }), 'histórico: só registra mudança de status ou de data (mais de 1 min)');
T.subscriptions = [{ email: 'bia@ex.com', status: 'authorized', until: '2026-12-20T00:00:00Z', preapproval_id: 'PB' }];
PRE.PB = { id: 'PB', status: 'authorized', external_reference: 'bia@ex.com', next_payment_date: '2027-01-17T00:00:00Z' };
await lib.syncPreapproval(env, 'PB');
let H = (T.sub_history || []).filter((h) => h.email === 'bia@ex.com');
ok(H.length === 1 && H[0].source === 'mercadopago' && H[0].status_from === 'authorized' && H[0].status_to === 'authorized' && /renovação/.test(H[0].reason), 'renovação do Mercado Pago entra no histórico');
await lib.syncPreapproval(env, 'PB');
ok((T.sub_history || []).filter((h) => h.email === 'bia@ex.com').length === 1, 'o mesmo aviso repetido não duplica o histórico');
PRE.PB.status = 'cancelled'; await lib.syncPreapproval(env, 'PB');
H = T.sub_history.filter((h) => h.email === 'bia@ex.com');
ok(H.length === 2 && H[1].status_to === 'cancelled' && H[1].status_from === 'authorized', 'cancelamento entra no histórico (de → para)');
MISSING.add('sub_history'); PRE.PB.status = 'paused';
let crashed = false; try { await lib.syncPreapproval(env, 'PB'); } catch (e) { crashed = true; }
ok(!crashed && T.subscriptions.find((x) => x.email === 'bia@ex.com').status === 'paused', 'sem a tabela sub_history a assinatura continua sendo atualizada');
MISSING.clear();

// ---------- cortesias ----------
const subs = await import(F + '/api/admin/subs.js');
let r = await subs.onRequestPost({ request: req('/api/admin/subs', { email: 'Caio@Ex.com', until: '2027-01-15T23:59:00-03:00', reason: 'Sorteio ou promoção · sorteio de dezembro' }, 'tDono'), env });
const C = (T.courtesies || [])[0];
ok((await r.json()).ok && C && C.email === 'caio@ex.com' && C.granted_by === 'dono@site.test' && C.reason === 'Sorteio ou promoção · sorteio de dezembro' && C.until && C.prev_status === null, 'cortesia registrada com responsável, motivo, validade e situação anterior');
ok(T.subscriptions.find((x) => x.email === 'caio@ex.com').note === 'Sorteio ou promoção · sorteio de dezembro' && T.sub_history.some((h) => h.email === 'caio@ex.com' && h.source === 'painel' && h.status_to === 'manual' && h.actor === 'dono@site.test'), 'cortesia aparece também na observação e no histórico de assinatura');
T.subscriptions.push({ email: 'pag@ex.com', status: 'authorized', until: '2026-12-20T00:00:00Z' });
await subs.onRequestPost({ request: req('/api/admin/subs', { email: 'pag@ex.com', until: '2027-02-01T00:00:00Z', reason: 'Compensação por falha' }, 'tDono'), env });
ok(!T.courtesies.some((c) => c.email === 'pag@ex.com') && T.sub_history.some((h) => h.email === 'pag@ex.com' && /estendida/.test(h.reason)), 'estender a data de quem paga não vira cortesia (só histórico)');
r = await subs.onRequestPost({ request: req('/api/admin/subs', { email: 'x@ex.com', until: '2027-01-01' }, 'tAna'), env });
ok(r.status === 403, 'só o dono dá cortesia');

// ---------- checkout iniciado ----------
const sb = await import(F + '/api/subscribe.js');
r = await sb.onRequestPost({ request: req('/api/subscribe', { email: 'novo@ex.com', sid: SID3, src: 'instagram', a: { us: 'instagram', um: 'reels', uc: 'premissas', dv: 'celular' } }), env });
const rj = await r.json();
const ck = T.metrics.find((x) => x.kind === 'checkout' && x.sid === SID3);
ok(rj.url && ck && ck.step === 0 && ck.src === 'instagram', 'checkout iniciado gravado pelo servidor quando o Mercado Pago abre (visitante = 0)');
const uo = T.user_origin.find((x) => x.email === 'novo@ex.com');
ok(uo && uo.via === 'assinatura' && uo.utm_medium === 'reels' && uo.utm_campaign === 'premissas', 'quem assina sem conta já fica com a origem da 1ª visita');
ok(T.sub_history.some((h) => h.email === 'novo@ex.com' && h.source === 'checkout' && h.status_to === 'pending'), 'checkout aberto entra no histórico como "aguardando pagamento"');
r = await sb.onRequestPost({ request: req('/api/subscribe', { email: 'outro@ex.com' }), env });
ok((await r.json()).url, 'navegador antigo (sem sid) continua assinando normalmente');

// ---------- pagamentos (cópia local) ----------
const AN = await import(F + '/_analitica.js');
const pay = { id: 9001, status: 'approved', status_detail: 'accredited', payment_method_id: 'master', transaction_amount: 9.99, transaction_amount_refunded: 0, fee_details: [{ amount: 0.5 }], transaction_details: { net_received_amount: 9.49 }, date_created: '2026-12-08T10:00:00Z', date_approved: '2026-12-08T10:00:05Z', payer: { email: 'PAYER@MP.com' }, metadata: { preapproval_id: 'PB' } };
const row = AN.paymentRow(pay);
ok(row.id === '9001' && row.kind === 'assinatura' && row.amount === 9.99 && row.fee === 0.5 && row.net === 9.49 && row.email === 'payer@mp.com' && row.preapproval_id === 'PB', 'pagamento do MP vira linha com bruto, taxa, líquido e assinatura');
ok(AN.paymentRow({ id: 1, payment_method_id: 'pix', transaction_amount: 2.99 }).kind === 'pix' && AN.paymentRow({ id: 2, transaction_amount: 5 }).kind === 'outro', 'Pix e pagamentos avulsos ficam separados das assinaturas');
await AN.savePayments(env, [row]); await AN.savePayments(env, [{ ...row, status: 'refunded', refunded: 9.99 }]);
ok(T.payments.length === 1 && T.payments[0].status === 'refunded' && T.payments[0].refunded === 9.99, 'gravar o mesmo pagamento de novo atualiza, nunca duplica (idempotente pelo id)');
T.payments = [];
MPAY[9001] = pay; MPP['555'] = { id: '555', preapproval_id: 'PB', transaction_amount: 9.99, payment: { id: 9001, status: 'approved' } };
const wh = await import(F + '/api/mp-webhook.js');
await wh.onRequestPost({ request: req('/api/mp-webhook', { type: 'subscription_authorized_payment', data: { id: '555' } }), env });
ok(T.payments.length === 1 && T.payments[0].email === 'bia@ex.com' && T.payments[0].kind === 'assinatura' && T.payments[0].net === 9.49, 'aviso de cobrança do Mercado Pago grava o pagamento com o e-mail do assinante');
MPAY[9002] = { ...pay, id: 9002, payment_method_id: 'pix', transaction_amount: 2.99, metadata: {} };
const ch = await import(F + '/api/admin/charges.js');
const cr = await ch.onRequestGet({ request: new Request('https://site.test/api/admin/charges?debug=1', { headers: { authorization: 'Bearer tDono' } }), env });
const cj = await cr.json();
ok(cj.synced === 2 && T.payments.length === 2 && T.payments.find((p) => p.id === '9002').kind === 'pix' && cj.charges.length === 1, 'abrir o Painel copia todos os pagamentos (inclusive Pix) e a lista de cobranças continua só com assinaturas');
MISSING.add('payments');
const cr2 = await ch.onRequestGet({ request: new Request('https://site.test/api/admin/charges', { headers: { authorization: 'Bearer tDono' } }), env });
ok(cr2.status === 200 && (await cr2.json()).length === 1, 'sem a tabela payments o Financeiro funciona igual');
MISSING.clear();

// ---------- /api/admin/coleta ----------
const co = await import(F + '/api/admin/coleta.js');
globalThis.__rpc = null;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => { if (String(url).includes('/rpc/fdc_coleta')) { globalThis.__rpc = JSON.parse(init.body); return J({ days: 7, events: [] }); } return realFetch(url, init); };
let cj2 = await (await co.onRequestGet({ request: new Request('https://site.test/api/admin/coleta?d=30', { headers: { authorization: 'Bearer tDono' } }), env })).json();
ok(globalThis.__rpc.p_days === 30 && globalThis.__rpc.p_skip.includes('dono@site.test') && cj2.labels.instagram === 'Instagram', 'coleta: período e contas do dono de fora');
ok((await co.onRequestGet({ request: new Request('https://site.test/api/admin/coleta', { headers: { authorization: 'Bearer tAna' } }), env })).status === 403, 'coleta: só o dono');
globalThis.fetch = async (url, init = {}) => (String(url).includes('/rpc/') ? J({ message: 'no function' }, 404) : realFetch(url, init));
cj2 = await (await co.onRequestGet({ request: new Request('https://site.test/api/admin/coleta', { headers: { authorization: 'Bearer tDono' } }), env })).json();
ok(cj2.missing === true, 'coleta: sem o SQL, o Painel pede para rodar');
globalThis.fetch = realFetch;

// ---------- SQL e aviso ----------
const sql = fs.readFileSync(ROOT + '/supabase/etapa8.sql', 'utf8');
ok(!/\b(drop\s+table|delete\s+from|truncate)\b/i.test(sql) && /create table if not exists public\.sub_history/.test(sql) && /public\.payments/.test(sql) && /public\.courtesies/.test(sql) && /public\.visitors/.test(sql) && /public\.user_origin/.test(sql) && /fdc_coleta/.test(sql), 'etapa8.sql cria as tabelas e não apaga dados');
const AV = await import(F + '/_avisos.js');
ok(AV.SQLS.some(([k, f]) => k === 'etapa8' && f === 'supabase/etapa8.sql'), 'etapa8.sql aparece na aba 🗄️ Supabase e nos Avisos');

// ---------- site: eventos no app ----------
const app = fs.readFileSync(P + '/app.js', 'utf8');
for (const k of ['limite', 'paywall', 'bastidores', 'onde', 'busca', 'filtro', 'sorteado', 'avaliar', 'salvar']) ok(new RegExp(`track\\('${k}'`).test(app), `site registra "${k}"`);
ok(/body\.sid = MSID; body\.src = MSRC; body\.a = MATTR/.test(app), 'assinatura leva o id do navegador e a origem (checkout e origem da conta)');
ok(/utm_medium/.test(app) && /utm_campaign/.test(app) && /utm_content/.test(app) && /utm_term/.test(app), 'site lê os 5 parâmetros UTM');
const html = fs.readFileSync(P + '/index.html', 'utf8');
ok(/app\.js\?v=202612(0[89]|1[0-9])\w+/.test(html), 'versão do app.js subiu (cache)');
ok(/tipo de aparelho/.test(fs.readFileSync(P + '/termos.html', 'utf8')), 'Política de Privacidade explica a coleta nova');

// track() no navegador: manda ref/dev, origem só na visita e no login, e não repete no mesmo dia
{
  const sent = [];
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://site.test/?utm_source=instagram&utm_medium=bio&utm_campaign=dez', referrer: 'https://l.instagram.com/' });
  const w = dom.window; const store = {};
  const LS = { get: (k, d) => (k in store ? JSON.parse(store[k]) : d), set: (k, v) => { store[k] = JSON.stringify(v); } };
  const src = app.slice(app.indexOf('const MSID'), app.indexOf('async function initSupabase'));
  const fn = new w.Function('LS', 'UA', 'authHeaders', 'fetch', 'location', 'document', 'navigator', src + '; return { track, MATTR, MDEV };');
  const X = fn(LS, 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)', () => ({}), (u, o) => { sent.push(JSON.parse(o.body)); return Promise.resolve({}); }, w.location, w.document, { maxTouchPoints: 5 });
  X.track('visita'); X.track('bastidores', 0, 'Coherence (2013)'); X.track('bastidores', 0, 'Coherence (2013)'); X.track('bastidores', 0, 'Vivarium (2019)');
  ok(X.MDEV === 'celular' && X.MATTR.us === 'instagram' && X.MATTR.um === 'bio' && X.MATTR.uc === 'dez' && X.MATTR.rf === 'l.instagram.com', 'navegador guarda aparelho e origem completa da 1ª visita');
  ok(sent.length === 3 && sent[0].a && sent[0].a.uc === 'dez' && !sent[1].a && sent[1].r === 'Coherence (2013)' && sent[1].dev === 'celular', 'eventos levam o objeto e o aparelho; a origem vai só na visita');
}

// ---------- Painel ----------
const adm = fs.readFileSync(P + '/admin.html', 'utf8');
ok(/href="#coleta"/.test(adm) && /id="coleta"/.test(adm) && /drawColeta\(\)/.test(adm), 'Painel: seção 🧪 Coleta de dados no menu');
ok(/id="mt"/.test(adm) && /reason: nt \? mt \+ ' · ' \+ nt : mt/.test(adm) && /id="giftLog"/.test(adm), 'Painel: cortesia com motivo e histórico');
{ // desenha a seção com dados de exemplo
  const dom = new JSDOM('<!doctype html><body><div id="colCard"></div><div id="giftLog"></div></body>');
  const w = dom.window;
  const code = adm.slice(adm.indexOf('let COL_D = 7;'), adm.indexOf('// Mapa "Onde assistir" (VOD)'));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const data = { days: 7, labels: { instagram: 'Instagram' }, events: [{ k: 'paywall', s: 1, people: 3, rows: 3 }, { k: 'checkout', s: 0, people: 1, rows: 1 }],
    top: { bastidores: [{ ref: 'Coherence (2013)', n: 2 }], busca: [{ ref: '<b>x</b>', n: 1 }] }, devices: { celular: 3, computador: 1 },
    visitors: [{ src: 'instagram', medium: 'bio', campaign: 'dez', dev: 'celular', n: 4 }], origin: { accounts: 8, linked: 2 },
    history: { rows: 1, last: [{ email: 'a@x.com', status_from: 'pending', status_to: 'authorized', until_to: '2027-01-01', source: 'mercadopago', created_at: '2026-12-08' }] },
    payments: { rows: 3, approved: 3, lastSync: '2026-12-08T10:00:00Z' }, courtesies: [{ email: 'c@x.com', granted_at: '2026-12-08', granted_by: 'dono@site.test', reason: 'Teste', until: '2099-01-01' }] };
  const run = new w.Function('document', 'fetch', 'H', 'esc', code + '; return drawColeta();');
  await run(w.document, async () => ({ json: async () => data }), {}, esc);
  const t = w.document.getElementById('colCard').textContent, g = w.document.getElementById('giftLog').textContent;
  ok(/Viu o paywall/.test(t) && /depois das 3 indicações/.test(t) && /Checkout aberto/.test(t) && /Coherence \(2013\)/.test(t) && /75%/.test(t) && /2 de 8/.test(t) && /cartão ativo/.test(t), 'Coleta de dados mostra eventos, filmes, aparelho, origem e histórico');
  ok(!w.document.querySelector('#colCard b b') && /<b>x<\/b>/.test(t), 'texto vindo do banco é escapado');
  ok(/c@x\.com/.test(g) && /Teste/.test(g) && /dono@site\.test/.test(g) && /Ativa/.test(g), 'histórico de cortesias com data, responsável e motivo');
  await run(w.document, async () => ({ json: async () => ({ missing: true }) }), {}, esc);
  ok(/etapa8\.sql/.test(w.document.getElementById('colCard').textContent), 'sem o SQL, a seção explica o que rodar');
}

console.log(`\n${pass} ok, ${fail} falharam`);
if (fail) process.exit(1);
