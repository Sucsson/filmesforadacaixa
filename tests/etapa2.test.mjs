// Testes da Etapa 2 (Comunidade): acesso só de assinantes, apelido e regras, resenhas, respostas, discussão,
// HYPAR, denúncias, moderação, limites contra spam e rankings que só aparecem com dados reais.
// Supabase simulado; as funções SQL (supabase/etapa2.sql) foram testadas num Postgres de verdade.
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
// 10/12/2026: as discussões e respostas saíram do site (CONVERSA = false em _comunidade.js). Este teste liga a chave
// só aqui, para garantir que a função adormecida continua funcionando se um dia voltar. O site desligado: tests/sem-conversa.test.mjs.
globalThis.__PCF_CONVERSA = true;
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

// 1. Acesso
let r = await go(api, null, null); ok(r.s === 401, 'sem login: 401');
r = await go(api, null, 'tF'); ok(r.s === 403, 'conta grátis não lê a comunidade (403)');
r = await go(api, null, 'tF', '?film=' + encodeURIComponent(F1)); ok(r.s === 403, 'conta grátis não lê a página do filme');
r = await go(api, { action: 'post', kind: 'review', film: F1, body: REV(0) }, 'tF'); ok(r.s === 403, 'conta grátis não publica');

// 2. Apelido e regras
r = await go(api, { action: 'post', kind: 'review', film: F1, body: REV(1) }, 'tA'); ok(r.s === 400 && r.j.error === 'perfil', 'sem apelido não publica');
r = await go(api, { action: 'nick', nick: 'Ana' }, 'tA'); ok(r.s === 400 && r.j.error === 'regras', 'precisa aceitar as regras');
r = await go(api, { action: 'nick', nick: 'admin', rules: true }, 'tA'); ok(r.s === 400, 'apelido reservado recusado');
r = await go(api, { action: 'nick', nick: 'a<b>', rules: true }, 'tA'); ok(r.s === 400, 'apelido com caracteres inválidos recusado');
r = await go(api, { action: 'nick', nick: 'Ana Cine', rules: true }, 'tA'); ok(r.s === 200, 'apelido criado');
r = await go(api, { action: 'nick', nick: 'ana cine', rules: true }, 'tB'); ok(r.s === 409, 'apelido repetido (maiúsculas) recusado');
for (const [t, n] of [['tB', 'Bia'], ['tC', 'Caio'], ['tD', 'Duda']]) await go(api, { action: 'nick', nick: n, rules: true }, t);

// 3. Resenhas
r = await go(api, { action: 'post', kind: 'review', film: 'Filme Inventado', body: REV(1) }, 'tA'); ok(r.s === 400, 'filme fora do catálogo recusado');
r = await go(api, { action: 'post', kind: 'review', film: F1, body: 'curta demais' }, 'tA'); ok(r.s === 400, 'resenha curta recusada');
r = await go(api, { action: 'post', kind: 'review', film: F1, body: REV(1) + ' veja www.site.com' }, 'tA'); ok(r.s === 400 && /Links/.test(r.j.msg), 'links recusados');
r = await go(api, { action: 'post', kind: 'review', film: F1, body: 'a'.repeat(120) }, 'tA'); ok(r.s === 400, 'texto repetido/vazio recusado');
r = await go(api, { action: 'post', kind: 'review', film: F1, body: REV(1), spoiler: true }, 'tA'); const rA = r.j.id; ok(r.s === 200 && rA, 'resenha publicada');
r = await go(api, { action: 'post', kind: 'review', film: F2, body: REV(2) }, 'tA'); ok(r.s === 429, 'intervalo mínimo entre publicações');
wait();
r = await go(api, { action: 'post', kind: 'review', film: F1, body: REV(3) }, 'tA'); ok(r.s === 409 && r.j.id === rA, 'uma resenha por filme (deve editar)');
wait();
r = await go(api, { action: 'post', kind: 'review', film: F2, body: REV(1) }, 'tA'); ok(r.s === 409 && r.j.error === 'repetido', 'mesmo texto em outro filme recusado');

// 4. Leitura: sem e-mail de ninguém
r = await go(api, null, 'tB', '?film=' + encodeURIComponent(F1));
ok(r.s === 200 && r.j.reviews.length === 1 && r.j.reviews[0].nick === 'Ana Cine' && r.j.reviews[0].spoiler, 'página do filme mostra a resenha com apelido e aviso de spoiler');
ok(!JSON.stringify(r.j).includes('@ex.com'), 'nenhum e-mail sai para os outros membros');

// 5. HYPAR
r = await go(api, { action: 'hype', id: rA }, 'tA'); ok(r.s === 400, 'HYPAR na própria resenha: recusado');
r = await go(api, { action: 'hype', id: rA }, 'tB'); ok(r.j.hyped && r.j.hypes === 1, 'HYPAR registrado');
r = await go(api, { action: 'hype', id: rA }, 'tB'); ok(!r.j.hyped && r.j.hypes === 0, 'segundo toque retira (um por pessoa)');
await go(api, { action: 'hype', id: rA }, 'tB'); await go(api, { action: 'hype', id: rA }, 'tC');
ok(T.posts.find((p) => p.id === rA).hypes === 2 && T.hypes.length === 2, 'contagem de HYPAR auditável (2 pessoas)');

// 6. Respostas e discussão
r = await go(api, { action: 'post', kind: 'comment', film: F1, parent: rA, body: 'Concordo, a cena final é forte.' }, 'tB'); ok(r.s === 200, 'resposta a uma resenha');
wait();
r = await go(api, { action: 'post', kind: 'comment', film: F2, parent: rA, body: 'Resposta enviada com outro filme' }, 'tB'); ok(r.s === 200 && T.posts.find((p) => p.id === r.j.id).film === F1, 'resposta sempre fica no filme do que está respondendo');
wait();
r = await go(api, { action: 'post', kind: 'comment', parent: 99999, body: 'resposta a nada' }, 'tB'); ok(r.s === 400, 'resposta a algo que não existe é recusada');
r = await go(api, { action: 'post', kind: 'comment', film: F1, body: 'Comentário solto sem responder nada' }, 'tC'); ok(r.s === 400, 'comentário solto (sem responder a nada) é recusado');
wait();
r = await go(api, { action: 'post', kind: 'topic', film: F1, title: 'O porão é simbólico?', body: 'Alguém achou que o porão representa a culpa do personagem?' }, 'tC'); const tC = r.j.id; ok(r.s === 200 && tC, 'discussão aberta sobre o filme');
r = await go(api, null, 'tD', '?film=' + encodeURIComponent(F1));
ok(r.j.reviews[0].answers.length === 2 && r.j.topics.length === 1 && r.j.topics[0].title === 'O porão é simbólico?', 'respostas ficam na resenha e a discussão aparece na página do filme');

// 7. Editar e excluir
r = await go(api, { action: 'edit', id: rA, body: REV(9) }, 'tB'); ok(r.s === 404, 'não edita resenha de outra pessoa');
r = await go(api, { action: 'edit', id: rA, body: REV(9), spoiler: false }, 'tA'); ok(r.s === 200 && T.posts.find((p) => p.id === rA).edited_at, 'autora edita a própria resenha');
wait();
const cB = T.posts.find((p) => p.email === 'bia@ex.com' && p.kind === 'comment').id;
r = await go(api, { action: 'delete', id: cB }, 'tB'); ok(r.s === 200 && T.posts.find((p) => p.id === cB).body === '' && T.posts.find((p) => p.id === cB).status === 'deleted', 'excluir apaga o texto');

// 7b. Fórum: Discussões e pontos de vista
wait();
r = await go(api, { action: 'post', kind: 'topic', title: 'Oi', body: 'texto qualquer aqui' }, 'tD'); ok(r.s === 400 && r.j.error === 'titulo', 'discussão precisa de título');
r = await go(api, { action: 'post', kind: 'topic', title: 'Filmes que mudaram sua cabeça', body: 'Quais filmes do catálogo mudaram o jeito como vocês veem as coisas?' }, 'tD'); const tG = r.j.id;
ok(r.s === 200 && T.posts.find((p) => p.id === tG).film === null, 'discussão sem filme (cinema em geral)');
wait();
r = await go(api, { action: 'post', kind: 'topic', film: 'Inventado', title: 'Título válido aqui', body: 'texto com conteúdo suficiente' }, 'tD'); ok(r.s === 400, 'discussão com filme fora do catálogo recusada');
r = await go(api, { action: 'post', kind: 'comment', parent: tG, body: 'Para mim foi Relatos Selvagens, sem dúvida.' }, 'tA'); ok(r.s === 200, 'resposta no fórum');
r = await go(api, null, 'tB', '?forum=1');
ok(r.s === 200 && r.j.topics[0].id === tG && r.j.topics[0].replies === 1 && r.j.topics.length === 2, 'fórum lista os tópicos, o mais movimentado primeiro, com nº de respostas');
r = await go(api, null, 'tB', '?forum=1&film=' + encodeURIComponent(F1)); ok(r.j.topics.length === 1 && r.j.topics[0].id === tC, 'fórum filtrado por filme');
r = await go(api, null, 'tB', '?topic=' + tG); ok(r.j.topic.title === 'Filmes que mudaram sua cabeça' && r.j.answers.length === 1 && !JSON.stringify(r.j).includes('@ex.com'), 'página do tópico com respostas, sem e-mails');
r = await go(api, { action: 'hype', id: tG }, 'tA'); ok(r.s === 404 || r.s === 400, 'HYPAR é só para resenhas');
r = await go(api, { action: 'edit', id: tG, title: 'Filmes que mudaram a sua cabeça', body: 'Quais filmes do catálogo mudaram o jeito como vocês veem o mundo?' }, 'tD'); ok(r.s === 200 && T.posts.find((p) => p.id === tG).title === 'Filmes que mudaram a sua cabeça', 'autor edita título e texto da discussão');
r = await go(api, null, 'tF', '?forum=1'); ok(r.s === 403, 'conta grátis não lê o fórum');

// 8. Rankings só com dados reais
r = await go(api, null, 'tA'); ok(r.j.top === null && r.j.ranking === null && r.j.commented === null && r.j.topics.length === 2, 'com pouca participação os rankings não aparecem; discussões em destaque aparecem');
ok(r.j.recent.length === 1 && r.j.relevant.length === 1 && r.j.me.hypes === 2, 'recentes, destaques e HYPAR recebido aparecem');
const now = Date.now(), mk = (id, email, film, kind, hypes, d = 1) => ({ id, email, film, kind, hypes, created_at: new Date(now - d * 864e5).toISOString() });
const P = [mk(1, 'a', 'X', 'review', 3), mk(2, 'b', 'X', 'comment', 0), mk(3, 'b', 'Y', 'review', 1), mk(4, 'c', 'Y', 'comment', 0), mk(5, 'c', 'Z', 'review', 2), mk(6, 'a', 'Z', 'comment', 0), mk(7, 'd', 'W', 'review', 0)];
ok(C.topFilms(P, []).length === 3 && !C.topFilms(P, []).some((f) => f.film === 'W'), 'Top filmes: só filmes com 2+ pessoas');
ok(C.writers(P, { a: 'A', b: 'B', c: 'C', d: 'D' }).length === 3 && !C.writers(P, { a: 'A', b: 'B', c: 'C', d: 'D' }).some((w) => w.nick === 'D'), 'escritores: sem HYPAR de outra pessoa não entra');
const Q = [mk(1, 'a', 'Pop', 'review', 2), ...[2, 3, 4, 5].map((i) => mk(i, 'x' + i, 'Pop', 'review', 2)), mk(9, 'b', 'Raro', 'review', 2), mk(10, 'c', 'Outro', 'review', 1)];
const W = C.writers(Q, { a: 'A', b: 'B', c: 'C', x2: 'X2', x3: 'X3', x4: 'X4', x5: 'X5' });
ok(W.findIndex((w) => w.nick === 'B') < W.findIndex((w) => w.nick === 'A'), 'resenha boa de filme pouco resenhado ganha destaque');

// 9. Denúncias e moderação
r = await go(api, { action: 'report', id: rA, reason: 'Spam ou propaganda' }, 'tA'); ok(r.s === 400, 'não denuncia a própria resenha');
for (const t of ['tB', 'tB', 'tC']) await go(api, { action: 'report', id: rA, reason: 'Spoiler sem aviso' }, t);
ok(T.posts.find((p) => p.id === rA).status === 'ok' && T.posts.find((p) => p.id === rA).reports === 2, 'denúncia repetida da mesma pessoa não conta');
await go(api, { action: 'report', id: rA, reason: 'Spoiler sem aviso' }, 'tD');
ok(T.posts.find((p) => p.id === rA).status === 'hidden' && T.events.some((e) => e.kind === 'comunidade_oculta'), '3 denúncias: ocultada e dono avisado');
r = await go(api, null, 'tB', '?film=' + encodeURIComponent(F1)); ok(r.j.reviews.length === 0, 'oculta some para os membros');
r = await go(adm, null, 'tA'); ok(r.s === 403, 'painel de moderação só do dono');
r = await go(adm, null, 'tO'); ok(r.j.queue.some((p) => p.id === rA && p.reasons.length === 3), 'dono vê a fila com os motivos');
r = await go(adm, { action: 'restore', id: rA }, 'tO'); ok(T.posts.find((p) => p.id === rA).status === 'ok' && T.posts.find((p) => p.id === rA).reports === 0, 'dono restaura e zera as denúncias');
r = await go(adm, { action: 'ban', nick: 'caio' }, 'tO'); ok(T.profiles.find((p) => p.nick === 'Caio').banned, 'dono suspende um apelido');
wait();
r = await go(api, { action: 'post', kind: 'comment', film: F3, body: 'oi pessoal' }, 'tC'); ok(r.s === 403, 'suspenso não publica');
r = await go(api, { action: 'hype', id: rA }, 'tC'); ok(r.s === 403, 'suspenso não dá HYPAR');
r = await go(api, null, 'tB', '?film=' + encodeURIComponent(F1)); ok(r.j.topics.length === 0, 'publicações de suspenso somem');
r = await go(adm, { action: 'remove', id: rA }, 'tO'); r = await go(api, null, 'tB', '?film=' + encodeURIComponent(F1)); ok(r.j.reviews.length === 0, 'removida pelo dono sai do site');

// 10. Limite por hora
T.posts.push(...Array.from({ length: 8 }, (_, i) => ({ id: ++pid, email: 'duda@ex.com', film: F4, kind: 'comment', body: 'msg ' + i, status: 'ok', hypes: 0, reports: 0, created_at: new Date(Date.now() - (i + 1) * 60e3).toISOString() })));
r = await go(api, { action: 'post', kind: 'comment', film: F4, body: 'mais uma mensagem nova' }, 'tD'); ok(r.s === 429, 'limite de publicações por hora');

console.log(`\n${pass} ok, ${fail} falharam`);
if (fail) process.exit(1);
