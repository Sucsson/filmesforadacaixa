// Desafio do mês (09/12/2026): 3 filmes, quiz de 5 perguntas por filme, +1 por acerto / −1 por erro, só assinantes.
import fs from 'fs';
const R = new URL('../functions', import.meta.url).pathname;
const NATAL = JSON.parse(fs.readFileSync(new URL('../supabase/etapa17.sql', import.meta.url), 'utf8').match(/\$json\$([\s\S]*?)\$json\$/)[1]);
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_KEY: 's', ADMIN_EMAIL: 'dono@ex.com', ANTHROPIC_API_KEY: 'k' };
const fut = new Date(Date.now() + 90 * 864e5).toISOString(), iso = (t) => new Date(t).toISOString();
const T = { subscriptions: [{ email: 'ana@ex.com', status: 'authorized', until: fut }, { email: 'bia@ex.com', status: 'authorized', until: fut }], chat_credits: [{ email: 'ana@ex.com', balance: 2 }, { email: 'bia@ex.com', balance: 10 }],
  credit_ledger: [], desafios: [], desafio_part: [], desafio_resp: [], profiles: [{ email: 'ana@ex.com', nick: 'Ana' }, { email: 'bia@ex.com', nick: 'Bia' }], events: [], posts: [] };
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : op === 'in' ? v.replace(/[()"]/g, '').split(',').includes(String(row[k])) : op === 'lte' ? String(row[k]) <= v : op === 'gte' ? Number(row[k]) >= Number(v) : true);
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const USERS = { tA: { id: 'a', email: 'ana@ex.com' }, tB: { id: 'b', email: 'bia@ex.com' }, tF: { id: 'f', email: 'free@ex.com' }, tD: { id: 'd', email: 'dono@ex.com' } };
let AI = null;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.pathname === '/auth/v1/user') { const x = USERS[(init.headers.authorization || '').slice(7)]; return x ? J(x) : J({}, 401); }
  if (u.host === 'api.anthropic.com') return J({ content: [{ type: 'text', text: AI }] });
  if (u.pathname === '/rest/v1/rpc/desafio_quiz') { const b = body; if (T.desafio_resp.some((r) => r.desafio_id === b.p_desafio && r.email === b.p_email && r.film === b.p_film)) return J(null);
    let c = T.chat_credits.find((x) => x.email === b.p_email); if (!c) T.chat_credits.push(c = { email: b.p_email, balance: 0 });
    const d = b.p_acertos - b.p_erros, ap = d > 0 ? d : -Math.min(-d, c.balance); c.balance += ap; if (ap) T.credit_ledger.push({ email: b.p_email, delta: ap, kind: 'quiz', key: `quiz:${b.p_desafio}:${b.p_film}` });
    T.desafio_resp.push({ desafio_id: b.p_desafio, email: b.p_email, film: b.p_film, acertos: b.p_acertos, erros: b.p_erros, creditos: ap, created_at: iso(Date.now() + T.desafio_resp.length) }); return J({ saldo: c.balance, creditos: ap }); }
  if (u.pathname === '/rest/v1/rpc/grant_credits') { const b = body; if (T.credit_ledger.some((x) => x.email === b.p_email && x.key === b.p_key)) return J(-1); T.credit_ledger.push({ email: b.p_email, delta: b.p_qty, kind: b.p_kind, key: b.p_key, note: b.p_note }); const c = T.chat_credits.find((x) => x.email === b.p_email); c.balance += b.p_qty; return J(c.balance); }
  if (u.pathname.startsWith('/rest/v1/rpc/')) return J(-1);
  if (u.pathname.startsWith('/rest/v1/')) { const t = u.pathname.slice(9), f = parse(u.search.slice(1)); T[t] ||= [];
    if (m === 'GET') return J(T[t].filter((r) => match(r, f)));
    if (m === 'POST') { const k = u.searchParams.get('on_conflict'); for (const r of body) { const ks = k ? k.split(',') : []; const ex = ks.length && T[t].find((x) => ks.every((kk) => x[kk] === r[kk])); if (ex) { if (!/ignore/.test(init.headers.prefer || '')) Object.assign(ex, r); } else T[t].push({ created_at: iso(Date.now()), ...r }); } return J(body, 201); }
    if (m === 'PATCH') { T[t].filter((r) => match(r, f)).forEach((r) => Object.assign(r, body)); return J([]); } }
  throw new Error('fetch ' + m + ' ' + url);
};
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const site = await import(R + '/api/desafio.js'), adm = await import(R + '/api/admin/desafio.js'), D = await import(R + '/_desafio.js');
const req = (path, tok, b) => new Request('https://s' + path, { method: b ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: b ? JSON.stringify(b) : undefined });
const S = async (tok, b) => { const r = await (b ? site.onRequestPost : site.onRequestGet)({ request: req('/api/desafio', tok, b), env }); return { s: r.status, j: await r.json() }; };
const A = async (tok, b) => { const r = await (b ? adm.onRequestPost : adm.onRequestGet)({ request: req('/api/admin/desafio', tok, b), env }); return { s: r.status, j: await r.json() }; };
const bal = (e) => T.chat_credits.find((x) => x.email === e).balance;
const FILMES = Object.keys(NATAL);

ok(FILMES.length === 3 && FILMES.every((f) => D.validarPerguntas(NATAL[f])) && FILMES.includes('Brazil (1985)'), 'desafio de Natal pronto: 3 filmes do catálogo, 5 perguntas válidas cada');
const CAT = (await import(R + '/_catalog.js')).default.map((c) => c[0]); ok(FILMES.every((f) => CAT.includes(f)), 'os 3 filmes existem no catálogo');
ok(FILMES.every((f) => new Set(NATAL[f].map((p) => p.c)).size >= 3), 'resposta certa em posições variadas');
// Painel: salvar e lançar
let r = await A('tA'); ok(r.s === 403, 'Painel do desafio só para o dono');
r = await A('tD', { acao: 'salvar', titulo: 'Natal', filmes: FILMES, perguntas: { ...NATAL, [FILMES[0]]: NATAL[FILMES[0]].slice(0, 4) } }); ok(r.s === 400 && /5 perguntas/.test(r.j.msg), 'não salva com pergunta faltando');
r = await A('tD', { acao: 'salvar', titulo: 'Natal fora do óbvio', filmes: FILMES, perguntas: NATAL }); const ID = r.j.id; ok(r.j.ok && T.desafios[0].status === 'rascunho', 'salva como rascunho');
r = await S('tA'); ok(r.j.desafio === null, 'rascunho não aparece no site');
r = await A('tD', { acao: 'lancar', id: ID }); const d0 = T.desafios[0];
ok(r.j.ok && d0.status === 'ativo' && Math.round((Date.parse(d0.fim) - Date.parse(d0.inicio)) / 864e5) === 30, 'lançar: no ar por 30 dias');
// Site
ok((await S('tF')).s === 403 && (await S(null)).s === 401, 'só assinantes (conta grátis e visitante não)');
r = await S('tA'); ok(r.j.desafio.titulo === 'Natal fora do óbvio' && r.j.desafio.perguntas[FILMES[0]].length === 5 && !JSON.stringify(r.j.desafio).includes('"c":'), 'site recebe as perguntas SEM o gabarito');
r = await S('tA', { acao: 'quiz', film: FILMES[0], respostas: [0, 0, 0, 0, 0] }); ok(r.s === 409 && /participar/.test(r.j.msg), 'quiz só depois de "Quero participar"');
await S('tA', { acao: 'participar' }); await S('tA', { acao: 'participar' }); ok(T.desafio_part.length === 1, 'participar (uma vez só)');
const certas = (f) => NATAL[f].map((p) => p.c);
r = await S('tA', { acao: 'quiz', film: FILMES[0], respostas: certas(FILMES[0]) });
ok(r.j.ok && r.j.acertos === 5 && r.j.creditos === 5 && bal('ana@ex.com') === 7 && r.j.gabarito.every((g) => g.ok), '5 acertos: +5 créditos');
r = await S('tA', { acao: 'quiz', film: FILMES[0], respostas: certas(FILMES[0]) }); ok(r.s === 409 && bal('ana@ex.com') === 7, 'cada quiz só uma vez');
const errado = (f) => NATAL[f].map((p) => (p.c + 1) % 4);
r = await S('tA', { acao: 'quiz', film: FILMES[1], respostas: [certas(FILMES[1])[0], ...errado(FILMES[1]).slice(1)] });
ok(r.j.acertos === 1 && r.j.erros === 4 && r.j.creditos === -3 && bal('ana@ex.com') === 4, '1 acerto e 4 erros: −3 créditos');
T.chat_credits.find((x) => x.email === 'ana@ex.com').balance = 1;
r = await S('tA', { acao: 'quiz', film: FILMES[2], respostas: errado(FILMES[2]) }); ok(r.j.erros === 5 && r.j.creditos === -1 && bal('ana@ex.com') === 0, 'erro tira crédito, mas o saldo nunca fica negativo');
await S('tB', { acao: 'participar' }); await S('tB', { acao: 'quiz', film: FILMES[0], respostas: certas(FILMES[0]) });
r = await S('tB'); ok(r.j.placar[0].nick === 'Bia' && r.j.placar[0].pontos === 5 && r.j.placar[1].nick === 'Ana' && r.j.placar[1].pontos === 5 - 3 - 5 && r.j.meu.pos === 1 && r.j.feitos[FILMES[0]].acertos === 5, 'placar: pontos = acertos − erros (mesmo sem saldo para descontar)');
ok(r.j.participantes === 2, 'conta participantes');
r = await A('tD'); ok(r.j.desafios[0].quizzes === 4 && r.j.desafios[0].placar.length === 2, 'Painel vê participantes, quizzes e placar');
r = await A('tD', { acao: 'salvar', id: ID, titulo: 'Natal 2', filmes: [CAT[0], CAT[1], CAT[2]], perguntas: {} }); ok(r.j.ok && T.desafios[0].titulo === 'Natal 2' && T.desafios[0].filmes[0] === FILMES[0], 'desafio no ar: só o nome muda (filmes e gabarito ficam)');
// Resenha de filme do desafio vale o dobro
const { checkRewards } = await import(R + '/_creditos.js');
T.posts.push({ email: 'bia@ex.com', kind: 'review', status: 'ok', film: FILMES[1], created_at: iso(Date.now() - 25 * 3600e3), hypes: 0 }, { email: 'bia@ex.com', kind: 'review', status: 'ok', film: 'Pi (1998)', created_at: iso(Date.now() - 26 * 3600e3), hypes: 0 });
d0.inicio = iso(Date.now() - 2 * 864e5);
const b0 = bal('bia@ex.com'); await checkRewards(env, 'bia@ex.com'); await checkRewards(env, 'bia@ex.com');
const L = T.credit_ledger.filter((x) => x.email === 'bia@ex.com' && /^resenha_filme:/.test(x.key || ''));
ok(L.find((x) => x.key === 'resenha_filme:' + FILMES[1]).delta === 4 && L.find((x) => x.key === 'resenha_filme:Pi (1998)').delta === 2 && L.length === 2, 'resenha do desafio +4, resenha comum +2, uma vez por filme (12/12/2026)');
ok(bal('bia@ex.com') === b0 + 4 + 2, '…sem bônus separado da primeira resenha (12/12/2026)');
// Ranking do mês soma o quiz (acertos − erros)
const C = await import(R + '/_comunidade.js');
const rk = C.workRank([{ email: 'a', kind: 'quiz', delta: 5 }, { email: 'a', kind: 'quiz', delta: -3 }, { email: 'b', kind: 'quiz', delta: 1 }, { email: 'c', kind: 'resenha', delta: 3 }, { email: 'd', kind: 'quiz', delta: -2 }], { a: 'A', b: 'B', c: 'C', d: 'D' });
ok(rk[0].nick === 'C' && rk[1].nick === 'A' && rk[1].credits === 2 && !rk.some((x) => x.nick === 'D'), 'ranking: quiz conta o saldo (acertos − erros); quem ficou negativo não entra');
// Carteira mostra as regras do desafio só com desafio no ar
const cart = await import(R + '/api/carteira.js');
r = await (await cart.onRequestGet({ request: req('/api/carteira', 'tB'), env })).json(); ok(r.rules.some((x) => x.k === 'quiz'), 'carteira mostra a regra do quiz com desafio no ar');
await A('tD', { acao: 'encerrar', id: ID }); r = await (await cart.onRequestGet({ request: req('/api/carteira', 'tB'), env })).json(); ok(!r.rules.some((x) => x.k === 'quiz') && r.rules.some((x) => x.k === 'resenhas'), 'sem desafio: some a regra do quiz; fica a da resenha');
r = await S('tA'); ok(r.j.desafio === null, 'encerrado: sai do site');
// IA sugere perguntas
AI = JSON.stringify(NATAL[FILMES[2]]); r = await A('tD', { acao: 'gerar', film: FILMES[2] }); ok(r.j.ok && r.j.perguntas.length === 5, 'IA sugere 5 perguntas para revisar');
AI = 'não sei'; r = await A('tD', { acao: 'gerar', film: FILMES[2] }); ok(r.s === 502, 'resposta inválida da IA não vira pergunta');
// Telas
const H = fs.readFileSync(new URL('../public/admin.html', import.meta.url), 'utf8'), APP = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), IX = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
ok(/id="desCard"/.test(H) && /Gerar perguntas com IA/.test(H) && /Lançar agora \(30 dias\)/.test(H), 'Painel › Comunidade: editor do desafio (IA sugere, dono revisa e lança)');
ok(/<div id="cDes"><\/div>/.test(APP) && /Quero participar: vou assistir aos 3 filmes/.test(APP) && /id="dQuiz"/.test(IX), 'site: quadro do desafio na Comunidade e janela do quiz');
ok(/'etapa17', 'supabase\/etapa17.sql'/.test(fs.readFileSync(R + '/_avisos.js', 'utf8')), 'etapa17.sql na aba Supabase do Painel');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
