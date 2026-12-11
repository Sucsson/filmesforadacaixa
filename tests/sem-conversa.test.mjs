// 10/12/2026 (decisão do André): sem nenhuma função de conversa entre usuários. Sem Discussões (fórum) e sem
// respostas/comentários em resenhas. Resenhas e HYPAR continuam. Os dados antigos ficam no banco, só não aparecem.
// (Mock do Supabase copiado de tests/etapa2.test.mjs, que confere a função adormecida com a chave ligada.)
import fs from 'fs';
const R = new URL('../functions', import.meta.url).pathname;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ADMIN_EMAIL: 'dono@site.test', SITE_URL: 'https://site.test' };
const T = { subscriptions: [], profiles: [], posts: [], hypes: [], reports: [], events: [] };
const tokens = { tA: 'ana@ex.com', tB: 'bia@ex.com', tC: 'caio@ex.com', tD: 'duda@ex.com', tF: 'free@ex.com', tO: 'dono@site.test' };
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'on_conflict', 'order', 'limit'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : op === 'gte' ? String(row[k]) >= v : op === 'gt' ? Number(row[k]) > Number(v) : true);
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
let pid = 0;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/user') { const e = tokens[(init.headers.authorization || '').slice(7)]; return e ? J({ id: 'id-' + e, email: e }) : J({}, 401); }
  if (u.pathname === '/rest/v1/rpc/hype_toggle') {
    const p = T.posts.find((x) => x.id === body.p_post), e = body.p_email;
    if (!p || p.kind !== 'review' || p.status !== 'ok') return J({ ok: false, error: 'post' });
    if (p.email === e) return J({ ok: false, error: 'proprio' });
    if (T.profiles.some((x) => x.email === e && x.banned)) return J({ ok: false, error: 'suspenso' });
    const i = T.hypes.findIndex((h) => h.post_id === p.id && h.email === e);
    if (i >= 0) { T.hypes.splice(i, 1); p.hypes--; return J({ ok: true, hyped: false, hypes: p.hypes }); }
    T.hypes.push({ post_id: p.id, email: e, created_at: new Date().toISOString() }); p.hypes++; return J({ ok: true, hyped: true, hypes: p.hypes });
  }
  if (u.pathname === '/rest/v1/rpc/report_post') {
    const p = T.posts.find((x) => x.id === body.p_post), e = body.p_email;
    if (!p || p.status !== 'ok') return J({ ok: false, error: 'post' }); if (p.email === e) return J({ ok: false, error: 'proprio' });
    if (T.reports.some((r) => r.post_id === p.id && r.email === e)) return J({ ok: true, again: true });
    T.reports.push({ post_id: p.id, email: e, reason: body.p_reason, resolved: false }); p.reports++; if (p.reports >= body.p_limit) p.status = 'hidden';
    return J({ ok: true, reports: p.reports, hidden: p.status === 'hidden' });
  }
  if (u.host === 'sb.test' && u.pathname.startsWith('/rest/v1/')) {
    const t = u.pathname.slice(9); const f = parse(u.search.slice(1)); T[t] ||= [];
    if (m === 'GET') return J(T[t].filter((r) => match(r, f)));
    if (m === 'POST') { const rows = Array.isArray(body) ? body : [body]; const out = []; for (const r of rows) { const k = u.searchParams.get('on_conflict'); const ex = k && T[t].find((x) => x[k] === r[k]); if (ex) { Object.assign(ex, r); out.push(ex); } else { const row = { ...(t === 'posts' ? { id: ++pid, hypes: 0, reports: 0, status: 'ok', parent_id: null, spoiler: false, edited_at: null } : {}), ...(t === 'profiles' ? { banned: false } : {}), created_at: new Date().toISOString(), ...r }; T[t].push(row); out.push(row); } } return J(out); }
    if (m === 'PATCH') { const rows = T[t].filter((r) => match(r, f)); rows.forEach((r) => Object.assign(r, body)); return J(rows); }
  }
  if (u.host === 'api.resend.com') return J({ id: 'm' });
  throw new Error('fetch não simulado: ' + m + ' ' + url);
};
const CATALOG = (await import(R + '/_catalog.js')).default;
const C = await import(R + '/_comunidade.js');
const api = await import(R + '/api/comunidade.js'), adm = await import(R + '/api/admin/comunidade.js');
const sub = (e) => T.subscriptions.push({ email: e, until: new Date(Date.now() + 864e5).toISOString() });
['ana@ex.com', 'bia@ex.com', 'caio@ex.com', 'duda@ex.com'].forEach(sub);
const go = async (mod, body, tok, qs = '') => { const req = new Request('https://site.test/api/comunidade' + qs, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); const r = await mod[body ? 'onRequestPost' : 'onRequestGet']({ request: req, env }); return { s: r.status, j: await r.json() }; };
const wait = () => T.posts.forEach((p) => { p.created_at = new Date(new Date(p.created_at).getTime() - 25e3).toISOString(); }); // simula o intervalo entre publicações
let pass = 0, fail = 0; const ok = (c, name) => { if (c) { pass++; console.log('✅', name); } else { fail++; console.log('❌', name); } };
const F1 = CATALOG[1][0], F2 = CATALOG[2][0], F3 = CATALOG[3][0], F4 = CATALOG[4][0];
const REV = (n) => `Uma resenha de verdade número ${n}: o filme mexe com a ideia de identidade, tem um clima estranho e uma premissa que fica na cabeça depois dos créditos.`;

let r = await go(api, null, null); ok(r.s === 401, 'sem login: 401');
ok(C.CONVERSA === false, 'chave CONVERSA desligada no site');
for (const [t, n] of [['tA', 'Ana'], ['tB', 'Bia'], ['tC', 'Caio']]) await go(api, { action: 'nick', nick: n, rules: true }, t);
r = await go(api, { action: 'post', kind: 'review', film: F1, body: REV(1) }, 'tA'); const rA = r.j.id; ok(r.s === 200 && rA, 'resenha continua sendo publicada');
wait();
r = await go(api, { action: 'hype', id: rA }, 'tB'); ok(r.s === 200 && r.j.hyped, 'HYPAR continua');
r = await go(api, { action: 'post', kind: 'comment', parent: rA, body: 'Concordo, a cena final é forte.' }, 'tB'); ok(r.s === 410 && r.j.error === 'desligado', 'resposta a resenha recusada (410)');
r = await go(api, { action: 'post', kind: 'topic', film: F1, title: 'O porão é simbólico?', body: 'Alguém achou que o porão representa a culpa?' }, 'tC'); ok(r.s === 410, 'abrir discussão recusado (410)');
ok(!T.posts.some((p) => p.kind !== 'review'), 'nada além de resenhas foi gravado');
// dados antigos (de antes de desligar) continuam no banco, mas não aparecem
T.posts.push({ id: 9001, email: 'bia@ex.com', film: F1, kind: 'comment', parent_id: rA, body: 'resposta antiga', status: 'ok', hypes: 0, reports: 0, created_at: new Date().toISOString() });
T.posts.push({ id: 9002, email: 'caio@ex.com', film: F1, kind: 'topic', title: 'Tópico antigo', body: 'texto antigo de discussão', status: 'ok', hypes: 0, reports: 0, created_at: new Date().toISOString() });
r = await go(api, null, 'tC', '?film=' + encodeURIComponent(F1));
ok(r.s === 200 && r.j.reviews.length === 1 && r.j.reviews[0].answers.length === 0 && r.j.reviews[0].replies === 0 && r.j.topics.length === 0, 'página do filme: só resenhas, sem respostas nem discussões antigas');
r = await go(api, null, 'tC', '?forum=1'); ok(r.s === 410, 'fórum fora do ar (410)');
r = await go(api, null, 'tC', '?topic=9002'); ok(r.s === 410, 'tópico antigo fora do ar (410)');
r = await go(api, null, 'tC'); ok(r.s === 200 && r.j.topics.length === 0 && !JSON.stringify(r.j.recent).includes('resposta antiga'), 'início da comunidade sem discussões');
r = await go(api, null, 'tC', '?counts=1'); ok(r.s === 200 && r.j.counts[F1].r === 1 && r.j.counts[F1].d === 0, 'contagem dos cards só com resenhas');
ok(T.posts.some((p) => p.id === 9001) && T.posts.some((p) => p.id === 9002), 'dados antigos não foram apagados');
// textos do site
const ROOT = new URL('..', import.meta.url).pathname;
const H = fs.readFileSync(ROOT + 'public/index.html', 'utf8'), A = fs.readFileSync(ROOT + 'public/app.js', 'utf8'), TM = fs.readFileSync(ROOT + 'public/termos.html', 'utf8');
const comu = H.slice(H.indexOf('id="comu"'), H.indexOf('<div class="bar" id="bar">'));
ok(!/Discussões e pontos de vista|discuss/i.test(comu) && !/Resenhas, discussões/.test(H), 'página de entrada sem Discussões');
ok(/const CONVERSA = false;/.test(A), 'site com a chave desligada (app.js)');
ok(/não há fórum, discussões, respostas nem comentários em resenhas/.test(TM), 'Termos explicam que não há conversa entre membros');
const cr = await import(R + '/_creditos.js'); ok(!cr.PUBLIC_RULES.some((x) => x.k === 'discussao'), 'carteira não divulga a recompensa de discussão');
const fdc = await import(R + '/_fdc.js'); const txt = typeof fdc.FDC_TEXT === 'function' ? fdc.FDC_TEXT() : fdc.FDC_TEXT;
ok(/não há discussões, fórum, respostas nem comentários em resenhas/.test(txt) && !/Discussão movimentada/.test(txt) && !JSON.stringify(fdc.SUGGESTIONS).includes('discussões'), 'chat sabe que não há discussões');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
