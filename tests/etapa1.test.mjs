// Testes da Etapa 1 (experiência grátis): prévias bloqueadas, trilha de 7 perguntas, 3 indicações com contagem
// central, chat que só gasta indicação ao entregar um filme, paywall e fim da compra de indicações.
// Supabase, Anthropic e Mercado Pago simulados. As regras das funções SQL (supabase/etapa1.sql) são imitadas aqui;
// o SQL em si foi testado num Postgres de verdade.
const R = new URL('../functions', import.meta.url).pathname;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ANTHROPIC_API_KEY: 'ak', ADMIN_EMAIL: 'dono@site.test', SITE_URL: 'https://site.test' };
const T = { subscriptions: [], free_picks: [], free_spins: [], credits: [], chat_credits: [], chat_messages: [], chat_usage: [], trail_answers: [], events: [], chat_feedback: [] };
const tokens = { tA: 'ana@ex.com', tB: 'bia@ex.com', tS: 'sub@ex.com' };
let AI = [], aiCalls = 0;
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'on_conflict', 'order', 'limit'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : op === 'gte' ? String(row[k]) >= v : true);
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
// --- imitação de free_pick_status / use_free_pick
function status(e) {
  const legacy = 0; // boas-vindas antigas não contam (etapa15.sql)
  const mine = T.free_picks.filter((r) => r.email === e), ntr = mine.filter((r) => r.source === 'trilha').length, nch = mine.filter((r) => r.source === 'chat').length;
  const tot = Math.max(0, 3 - legacy - ntr - nch);
  return { used: Math.min(3, legacy + ntr + nch), left: tot, trilha_done: ntr > 0, trilha_title: (mine.find((r) => r.source === 'trilha') || {}).title || null,
    trilha_left: ntr === 0 && tot > 0 ? 1 : 0, chat_left: Math.max(0, Math.min(2 - nch, tot - (ntr ? 0 : 1))),
    paid: (T.credits.find((r) => r.email === e) || {}).balance || 0, chat_credits: (T.chat_credits.find((r) => r.email === e) || {}).balance || 0 };
}
function use(e, src, title, conv) {
  const ex = T.free_picks.find((r) => r.email === e && (src === 'trilha' ? r.source === 'trilha' : r.conv_id === conv));
  if (ex) return { ok: true, again: true, source: ex.source, title: ex.title };
  const st = status(e);
  if (src === 'trilha') { if (st.trilha_left) { T.free_picks.push({ email: e, source: 'trilha', title }); return { ok: true, source: 'trilha' }; } return { ok: false }; }
  if (st.chat_left) { T.free_picks.push({ email: e, source: 'chat', title, conv_id: conv }); return { ok: true, source: 'chat' }; }
  const c = T.credits.find((r) => r.email === e && r.balance > 0); if (c) { c.balance--; T.free_picks.push({ email: e, source: 'paid', title, conv_id: conv }); return { ok: true, source: 'paid' }; }
  return { ok: false };
}
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/user') { const e = tokens[(init.headers.authorization || '').slice(7)]; return e ? J({ id: 'id-' + e, email: e }) : J({}, 401); }
  if (u.host === 'sb.test' && u.pathname.startsWith('/rest/v1/rpc/')) {
    const fn = u.pathname.split('/').pop();
    if (fn === 'free_pick_status') return J(status(body.p_email));
    if (fn === 'use_free_pick') return J(use(body.p_email, body.p_source, body.p_title, body.p_conv));
    if (fn === 'give_chat_gift') return J(false);
    if (fn === 'use_chat_credit') { const c = T.chat_credits.find((r) => r.email === body.p_email && r.balance > 0); if (!c) return J(-1); c.balance--; return J(c.balance); }
    if (fn === 'add_chat_credits') { const c = T.chat_credits.find((r) => r.email === body.p_email); c.balance += body.p_qty; return J(c.balance); }
  }
  if (u.host === 'sb.test' && u.pathname.startsWith('/rest/v1/')) {
    const t = u.pathname.slice(9); const f = parse(u.search.slice(1)); T[t] ||= [];
    if (m === 'GET') return J(T[t].filter((r) => match(r, f)));
    if (m === 'POST') { const rows = Array.isArray(body) ? body : [body]; for (const r of rows) { const k = u.searchParams.get('on_conflict'); const ex = k && T[t].find((x) => x[k] === r[k]); if (ex) Object.assign(ex, r); else T[t].push({ id: T[t].length + 1, created_at: new Date().toISOString(), ...r }); } return J(rows); }
    if (m === 'DELETE') { T[t] = T[t].filter((r) => !match(r, f)); return J([]); }
  }
  if (u.host === 'api.anthropic.com') { aiCalls++; const a = AI.shift(); if (a === 'fail') return J({ error: { type: 'overloaded' } }, 529); return J({ content: [{ type: 'text', text: a }], usage: {} }); }
  if (u.host === 'api.resend.com') return J({ id: 'm' });
  throw new Error('fetch não simulado: ' + m + ' ' + url);
};
const CATALOG = (await import(R + '/_catalog.js')).default;
const trilha = await import(R + '/_trilha.js');
const roll = await import(R + '/api/roll.js'), trl = await import(R + '/api/trilha.js'), chat = await import(R + '/api/chat.js'), giros = await import(R + '/api/giros.js'), me = await import(R + '/api/me.js');
const req = (body, tok, m = 'POST') => new Request('https://site.test/x', { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, ...(m === 'POST' ? { body: JSON.stringify(body) } : {}) });
const call = async (mod, body, tok, m = 'POST') => { const r = await mod['onRequest' + (m === 'POST' ? 'Post' : 'Get')]({ request: req(body, tok, m), env }); return { s: r.status, j: await r.json() }; };
let pass = 0, fail = 0; const ok = (c, name) => { if (c) { pass++; console.log('✅', name); } else { fail++; console.log('❌', name); } };
const idx = (t) => CATALOG.findIndex((d) => d[0] === t);
const FILM = CATALOG[10][0], FILM2 = CATALOG[20][0];

// 1. Sorteio de prévias (títulos só com números, como 1408, colidiam por acaso com o nº do ingresso): ilimitado, sem login e sem nada que identifique o filme
let leak = false;
for (let i = 0; i < 300; i++) {
  const r = await call(roll, null, null, 'GET'); const txt = JSON.stringify(r.j);
  if (Object.keys(r.j.prev).sort().join() !== 'n,p' || !/^[A-Z]$/.test(r.j.prev.p) || CATALOG.some((d) => txt.includes(d[0]) || (d[10] && d[10].length > 3 && !/^[\d:]+$/.test(d[10]) && txt.includes(d[10])))) leak = true;
}
ok(!leak, 'prévias: 300 sorteios só com categoria e nº de ingresso, sem título/ano/sinopse/índice');
ok(T.free_picks.length === 0, 'prévias não gastam indicação');

// 2. Trilha de 7 perguntas
ok(trilha.validAnswers('eTldxoc') && !trilha.validAnswers('eTldxo') && !trilha.validAnswers('zTldxoc'), 'trilha aceita exatamente 7 respostas válidas');
let fam = 0; for (let i = 0; i < 200; i++) if (trilha.choose('rElfxxm').d[8].includes('Terror')) fam++;
ok(fam === 0, 'leve + em família nunca indica terror');
ok(trilha.choose('eTldxoc').d[11] != null, 'trilha não indica série');
let r = await call(trl, { answers: 'eTldxoc' }); ok(r.s === 401, 'trilha exige conta');
r = await call(trl, { answers: 'xxx' }, 'tA'); ok(r.s === 400, 'respostas inválidas: 400');
r = await call(trl, { answers: 'eTldxoc' }, 'tA');
const t1 = r.j.film && r.j.film.t;
ok(r.s === 200 && idx(t1) >= 0 && r.j.picks.used === 1 && r.j.picks.trilha_done, '1ª indicação: filme do catálogo, registrada como 1 de 3');
ok(T.trail_answers.some((x) => x.email === 'ana@ex.com' && x.answers === 'e-T-e-t-x-o-c'), 'respostas da trilha guardadas (formato novo; resposta antiga: "leve" vira evitar sustos e terror, tensão vira "na medida")');
r = await call(trl, { answers: 'rElfxxm' }, 'tA');
ok(r.s === 200 && r.j.film.t === t1 && r.j.again && T.free_picks.filter((x) => x.source === 'trilha').length === 1, 'refazer/atualizar a trilha devolve o mesmo ingresso sem gastar de novo');
r = await call(trl, null, 'tA', 'GET'); ok(r.j.film && r.j.film.t === t1, 'ingresso pode ser reaberto (outro aparelho)');

// 3. Chat da conta grátis: só gasta ao entregar um filme, 1 por conversa
const conv1 = 'conv00000001', conv2 = 'conv00000002', conv3 = 'conv00000003';
const U = (t) => ({ messages: [{ role: 'user', content: t }], conv: conv1 });
r = await call(chat, { messages: [{ role: 'user', content: 'oi' }] }, 'tA'); ok(r.s === 400, 'conta grátis precisa do id da conversa');
AI = ['Prefere algo leve ou tenso?\nESCLARECER: sim\nFILMES: nenhum'];
r = await call(chat, U('quero um filme'), 'tA');
ok(r.s === 200 && r.j.clarify && r.j.picks.used === 1, 'pergunta para afinar o pedido: não gasta indicação');
AI = [`Indico este e aquele.\nFILMES: ${idx(FILM)}, ${idx(FILM2)}`];
r = await call(chat, { messages: [{ role: 'user', content: 'quero um filme' }, { role: 'assistant', content: 'Prefere?' }, { role: 'user', content: 'leve' }], conv: conv1 }, 'tA');
ok(r.s === 200 && r.j.films.length === 1 && r.j.films[0].t === FILM && r.j.picked && r.j.picks.used === 2, 'filme entregue: exatamente 1 filme e 2ª indicação contada');
AI = [`Tem sustos leves.\nFILMES: ${idx(FILM2)}`];
r = await call(chat, U('tem susto?'), 'tA');
ok(r.s === 200 && r.j.films.length === 0 && !r.j.picked && r.j.picks.used === 2, 'dúvida na mesma conversa: não gasta e não traz filme novo');
AI = ['fail'];
r = await call(chat, { ...U('outro'), conv: conv2 }, 'tA');
ok(r.s === 502 && r.j.picks.used === 2, 'falha da IA: nenhuma indicação gasta');
AI = [`Este.\nFILMES: ${idx(FILM2)}`];
r = await call(chat, { ...U('outro'), conv: conv2 }, 'tA');
ok(r.s === 200 && r.j.picks.used === 3 && r.j.picks.left === 0, '3ª indicação pelo chat');
const before = aiCalls;
r = await call(chat, { ...U('mais um'), conv: conv3 }, 'tA');
ok(r.s === 402 && r.j.error === 'paywall' && aiCalls === before, 'depois da 3ª: paywall, sem chamar a IA');
AI = ['Sim, é leve.\nFILMES: nenhum'];
r = await call(chat, { ...U('é longo?'), conv: conv2 }, 'tA');
ok(r.s === 200, 'mesmo sem indicações, dá para tirar dúvida sobre o filme já indicado');
{ const mine = T.free_picks.filter((x) => x.email === 'ana@ex.com'); ok(mine.length === 3 && mine.every((x) => x.title) && mine.filter((x) => x.source === 'chat').every((x) => x.conv_id), 'registro: 3 indicações, cada uma com o filme (e a conversa, no chat)'); }

// 4. Cotas e saldos antigos
T.free_spins.push({ email: 'bia@ex.com', welcome_left: 0 }); T.credits.push({ email: 'bia@ex.com', balance: 1 });
r = await call(me, null, 'tB', 'GET');
ok(r.j.picks.left === 3 && r.j.picks.paid === 1, 'quem já usou as 3 de boas-vindas antigas ganha as 3 novas (conta só a regra nova); indicação comprada aparece');
for (const c of ['x1', 'x2', 'x3']) T.free_picks.push({ email: 'bia@ex.com', source: 'chat', title: 'Antes', conv_id: 'convbia' + c, created_at: new Date().toISOString() });
r = await call(me, null, 'tB', 'GET'); ok(r.j.picks.left === 0, 'depois das 3 novas, acabou');
AI = [`Este.\nFILMES: ${idx(FILM)}`];
r = await call(chat, { ...U('quero'), conv: 'convbia00001' }, 'tB');
ok(r.s === 200 && r.j.picked && T.credits[0].balance === 0, 'indicação comprada antes continua valendo no chat');
r = await call(trl, { answers: 'eTldxoc' }, 'tB'); ok(r.s === 402, 'sem indicações: trilha devolve paywall');

// 5. Assinante: continua no modelo de créditos, a trilha não mexe em contagem
T.subscriptions.push({ email: 'sub@ex.com', until: new Date(Date.now() + 864e5).toISOString() }); T.chat_credits.push({ email: 'sub@ex.com', balance: 5 });
r = await call(trl, { answers: 'eTldxoc' }, 'tS'); ok(r.s === 200 && r.j.full && !T.free_picks.some((x) => x.email === 'sub@ex.com'), 'assinante faz a trilha sem gastar indicação');
AI = [`Este.\nFILMES: ${idx(FILM)}, ${idx(FILM2)}`];
r = await call(chat, { messages: [{ role: 'user', content: 'quero' }] }, 'tS');
ok(r.s === 200 && r.j.films.length === 2 && r.j.chat === 3 && r.j.usados === 2, 'assinante: 1 crédito por filme indicado (12/12/2026)');

// 6. Compra de indicações no Pix encerrada
r = await call(giros, { qty: 3 }, 'tA'); ok(r.s === 410, 'compra de indicações no Pix: encerrada');

console.log(`\n${pass} ok, ${fail} falharam`);
if (fail) process.exit(1);
