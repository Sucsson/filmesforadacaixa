// Testes da Etapa 6D: Meu Perfil Cinematográfico (regras, endpoint sem gastar créditos, respostas da pessoa, uso no chat).
// Supabase e Anthropic simulados (mesmo esquema da Etapa 3A).
const R = new URL('../functions', import.meta.url).pathname;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ANTHROPIC_API_KEY: 'ak', ADMIN_EMAIL: 'dono@site.test', SITE_URL: 'https://site.test' };
const T = { subscriptions: [], free_picks: [], free_spins: [], credits: [], chat_credits: [], chat_messages: [], chat_usage: [], trail_answers: [], events: [], chat_feedback: [] };
const tokens = { tA: 'ana@ex.com', tB: 'bia@ex.com', tS: 'sub@ex.com' };
let AI = [], aiCalls = 0, LAST = null;
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'on_conflict', 'order', 'limit'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : op === 'gte' ? String(row[k]) >= v : true);
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
// --- imitação de free_pick_status / use_free_pick
function status(e) {
  const fs = T.free_spins.find((r) => r.email === e); const legacy = fs ? Math.max(0, Math.min(3, 3 - fs.welcome_left)) : 0;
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
  if (u.host === 'sb.test' && u.pathname === '/rest/v1/cine_profiles' && globalThis.SEM_TABELA) return J({ message: 'relation does not exist' }, 404);
  if (u.host === 'sb.test' && u.pathname.startsWith('/rest/v1/')) {
    const t = u.pathname.slice(9); const f = parse(u.search.slice(1)); T[t] ||= [];
    if (m === 'GET') return J(T[t].filter((r) => match(r, f)));
    if (m === 'POST') { const rows = Array.isArray(body) ? body : [body]; for (const r of rows) { const k = u.searchParams.get('on_conflict'); const ex = k && T[t].find((x) => x[k] === r[k]); if (ex) Object.assign(ex, r); else T[t].push({ id: T[t].length + 1, created_at: new Date().toISOString(), ...r }); } return J(rows); }
    if (m === 'DELETE') { T[t] = T[t].filter((r) => !match(r, f)); return J([]); }
  }
  if (u.host === 'api.anthropic.com') { aiCalls++; LAST = body; const a = AI.shift(); if (a === 'fail') return J({ error: { type: 'overloaded' } }, 529); return J({ content: [{ type: 'text', text: a }], usage: {} }); }
  if (u.host === 'api.resend.com') return J({ id: 'm' });
  throw new Error('fetch não simulado: ' + m + ' ' + url);
};
const CATALOG = (await import(R + '/_catalog.js')).default;
const TEC = (await import(R + '/_tecnica.js')).default;
const { FDC_TEXT, SUGGESTIONS, ASKS_ACCOUNT } = await import(R + '/_fdc.js');
const { PRICE, CHAT_GIFT, FREE_PICKS } = await import(R + '/_lib.js');
const chat = await import(R + '/api/chat.js');
const req = (body, tok, m = 'POST') => new Request('https://site.test/x', { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, ...(m === 'POST' ? { body: JSON.stringify(body) } : {}) });
const call = async (body, tok, m = 'POST') => { const r = await chat['onRequest' + (m === 'POST' ? 'Post' : 'Get')]({ request: req(body, tok, m), env }); return { s: r.status, j: await r.json() }; };
let pass = 0, fail = 0; const ok = (c, name) => { if (c) { pass++; console.log('✅', name); } else { fail++; console.log('❌', name); } };
const sys = () => LAST.system.map((b) => b.text).join('\n\n');
const bal = (e) => (T.chat_credits.find((r) => r.email === e) || {}).balance;
const idx = (t) => CATALOG.findIndex((d) => d[0] === t);
const Q = (content) => ({ messages: [{ role: 'user', content }], conv: 'convteste0001' });


const P = await import(R + '/_perfil.js');
const perfilApi = await import(R + '/api/perfil.js');
const pcall = async (m, tok, body, qs = '') => { const rq = new Request('https://site.test/api/perfil' + qs, { method: m, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, ...(body ? { body: JSON.stringify(body) } : {}) }); const r = await perfilApi['onRequest' + m[0] + m.slice(1).toLowerCase()]({ request: rq, env }); return { s: r.status, j: await r.json() }; };
const B1 = 'Borgman (2013)';
const hasB = idx(B1) >= 0;

// 1. Regras puras
const now = Date.parse('2026-12-08T15:00:00Z');
ok(P.deveGerar(null, { m: 1 }, { now }).motivo === 'pouco' && P.deveGerar(null, { m: 2 }, { now }).gerar, 'sem histórico suficiente não gera; com 2 mensagens gera a 1ª vez');
const row0 = { perfil: { itens: [] }, base: { m: 4 }, updated_at: new Date(now - 10 * 60000).toISOString(), gen_day: '2026-12-08', gen_n: 1 };
ok(!P.deveGerar(row0, { m: 9 }, { now }).gerar && P.deveGerar({ ...row0, updated_at: new Date(now - 40 * 60000).toISOString() }, { m: 7 }, { now }).gerar, 'atualiza sozinho só com histórico novo e depois de 30 min');
ok(!P.deveGerar({ ...row0, updated_at: new Date(now - 40 * 60000).toISOString() }, { m: 5 }, { now }).gerar, '1 mensagem nova não basta para atualizar sozinho');
ok(P.deveGerar(row0, { m: 4 }, { now, force: true }).motivo === 'igual' && P.deveGerar(row0, { m: 4 }, { now, force: true, notasMudaram: true }).gerar, '"Atualizar agora": só se houver algo novo (histórico ou respostas)');
ok(P.deveGerar({ ...row0, gen_n: P.PERFIL.MAX_DIA }, { m: 30 }, { now, force: true }).motivo === 'limite', `no máximo ${P.PERFIL.MAX_DIA} atualizações por dia`);
const ev0 = { rows: [{ role: 'user', content: 'vi Borgman e amei o intruso que ninguém questiona' }, { role: 'assistant', content: 'Veja.', films: ['Dente Canino (2009)'] }], marks: { 'O Lagosta (2015)': 'bom' } };
const raw = JSON.stringify({ resumo: 'Você parece gostar de intrusos inexplicáveis.', itens: [
  { cat: 'emocao', t: 'Estranheza', d: 'Você falou do intruso.', tipo: 'busca', filmes: ['Borgman', 'Filme Inventado'], forca: 3 },
  { cat: 'xyz', t: 'Inválido' }, { cat: 'premissa', t: 'Intrusos enigmáticos', filmes: ['Dente Canino (2009)'], forca: 9 }, { cat: 'evita', t: 'Gore', d: 'x' }],
  referencias: [{ t: 'O Lagosta (2015)', por: 'absurdo seco' }, { t: 'Matrix', por: 'inventado' }] });
const L0 = P.limpar('texto antes ' + raw + ' depois', ev0, { itens: { [P.itemId('evita', 'Gore')]: { s: 'no', t: 'Gore' } } });
ok(L0.itens.length === 2 && L0.itens[0].filmes.join() === 'Borgman' && L0.itens[1].forca === 3, 'limpa a resposta: categoria inválida e filme inventado saem; força entre 1 e 3');
ok(!L0.itens.some((i) => i.t === 'Gore') && L0.referencias.length === 1 && L0.itens[0].tipo === 'busca', 'item rejeitado não volta; referência só com filme do histórico; tipo da emoção');
const notas1 = P.anotar({}, L0, { id: L0.itens[0].id, s: 'ok' });
const L1 = P.limpar(JSON.stringify({ resumo: 'r', itens: [{ cat: 'estilo', t: 'Ritmo lento' }] }), ev0, notas1);
ok(L1.itens.some((i) => i.t === 'Estranheza'), 'o que a pessoa confirmou continua mesmo se a IA deixar de citar');
ok(P.anotar({}, L0, { id: 'nao-existe', s: 'ok' }) === null && P.anotar({}, L0, { id: L0.itens[1].id, s: 'fix', txt: 'x' }) === null && P.nuance({}, 'oi') === null, 'resposta inválida (item inexistente, correção vazia) é recusada');
const notas2 = P.anotar(P.anotar(notas1, L0, { id: L0.itens[1].id, s: 'no' }), L0, { id: L0.itens[0].id, s: 'fix', txt: 'é mais a sensação de ameaça calma' });
const T0 = P.paraTela(L0, P.nuance(notas2, 'nada de violência gráfica'));
ok(T0.itens.length === 1 && T0.itens[0].s === 'fix' && T0.rejeitados[0].t === 'Intrusos enigmáticos' && T0.nuances.length === 1, 'tela: rejeitado some (com desfazer), correção e nuance aparecem');
const ev2 = P.evidencia(ev0, P.nuance(notas2, 'nada de violência gráfica'));
ok(/ELA REJEITOU \(não repita\): Intrusos enigmáticos/.test(ev2) && /CORREÇÕES DELA: Estranheza → "é mais a sensação de ameaça calma"/.test(ev2) && /NUANCES/.test(ev2) && /PESSOA: vi Borgman/.test(ev2), 'IA recebe o histórico e as respostas da pessoa ao perfil');
ok(/REJEITOU estas leituras \(não use\): Intrusos enigmáticos/.test(P.perfilParaChat({ perfil: L0, notas: notas2 })), 'chat recebe o que a pessoa rejeitou');

// 2. Endpoint
globalThis.SEM_TABELA = true;
let r = await pcall('GET', 'tS');
ok(r.s === 200 && r.j.ready === false, 'sem o etapa6d.sql: responde "ready: false" sem quebrar');
globalThis.SEM_TABELA = false;
T.subscriptions.push({ email: 'sub@ex.com', until: new Date(Date.now() + 30 * 864e5).toISOString(), status: 'authorized' });
T.chat_credits.push({ email: 'sub@ex.com', balance: 10 });
let calls = aiCalls;
r = await pcall('GET', 'tS');
ok(r.s === 200 && r.j.ready && r.j.pouco && !r.j.perfil && aiCalls === calls, 'pouco histórico: pede para conversar, sem chamar a IA');
T.chat_messages.push({ email: 'sub@ex.com', role: 'user', content: 'vi Borgman e amei o intruso que ninguém questiona', created_at: '2026-12-01' }, { email: 'sub@ex.com', role: 'assistant', content: 'O que te pegou?', created_at: '2026-12-01' }, { email: 'sub@ex.com', role: 'user', content: 'a calma dele, odeio sangue', created_at: '2026-12-01' });
T.chat_messages.push({ email: 'bia@ex.com', role: 'user', content: 'SEGREDO DA BIA', created_at: '2026-12-01' });
T.posts = [{ email: 'sub@ex.com', kind: 'review', status: 'ok', film: 'O Lagosta (2015)', body: 'absurdo com cara séria' }];
AI.push(raw);
r = await pcall('GET', 'tS');
ok(r.j.gerado && r.j.perfil.itens.length >= 2 && r.j.perfil.resumo && aiCalls === calls + 1 && bal('sub@ex.com') === 10, 'gera o perfil com a IA e não gasta crédito');
const pr = LAST.messages[0].content;
ok(/vi Borgman/.test(pr) && /absurdo com cara séria/.test(pr) && !/SEGREDO DA BIA/.test(pr) && /HIPÓTESE/.test(LAST.system), 'IA recebe só o histórico desta pessoa (conversas e resenhas)');
ok(T.events.some((e) => e.kind === 'perfil_ia') && !T.chat_usage.length, 'custo do perfil registrado à parte (fora da média por mensagem do chat)');
r = await pcall('GET', 'tS');
ok(!r.j.gerado && aiCalls === calls + 1 && r.j.perfil.itens.length >= 2, 'abrir de novo não chama a IA (nada novo)');
const it = r.j.perfil.itens[0];
r = await pcall('POST', 'tS', { action: 'item', id: it.id, s: 'ok' });
ok(r.s === 200 && r.j.perfil.itens.find((i) => i.id === it.id).s === 'ok' && r.j.pendente, 'confirmar uma percepção');
r = await pcall('POST', 'tS', { action: 'item', id: r.j.perfil.itens[1].id, s: 'no' });
ok(r.j.perfil.rejeitados.length === 1, 'rejeitar uma percepção');
r = await pcall('POST', 'tS', { action: 'nuance', txt: 'gosto de estranheza, mas sem gore' });
ok(r.j.perfil.nuances.length === 1 && T.cine_profiles.length === 1 && T.cine_profiles[0].email === 'sub@ex.com', 'acrescentar uma nuance (guardado só na conta da pessoa)');
ok((await pcall('POST', 'tS', { action: 'item', id: 'inexistente', s: 'ok' })).s === 400, 'item inexistente: erro');
// atualizar agora (respostas novas) usa as respostas e não gasta crédito
T.cine_profiles[0].updated_at = new Date(Date.now() - 60000).toISOString();
AI.push(JSON.stringify({ resumo: 'Atualizado.', itens: [{ cat: 'estilo', t: 'Calma ameaçadora', forca: 2 }] }));
r = await pcall('GET', 'tS', null, '?force=1');
ok(r.j.gerado && /ELA CONFIRMOU/.test(LAST.messages[0].content) && /gosto de estranheza, mas sem gore/.test(LAST.messages[0].content) && r.j.perfil.itens.some((i) => i.id === it.id) && bal('sub@ex.com') === 10, '"Atualizar agora": IA usa as respostas, mantém o confirmado e não gasta crédito');
// chat recebe o perfil
AI.push('Resposta.\nFILMES: nenhum');
await call({ messages: [{ role: 'user', content: 'me indica algo' }], conv: 'convsub0d001' }, 'tS');
ok(/Hipóteses do Meu Perfil Cinematográfico/.test(sys()) && /Nuances que ela escreveu: "gosto de estranheza, mas sem gore"/.test(sys()), 'o chat usa o perfil (hipóteses, confirmações, rejeições e nuances)');
// outra pessoa não vê o perfil
r = await pcall('GET', 'tB');
ok(!r.j.perfil, 'outra pessoa não vê este perfil');
r = await pcall('DELETE', 'tS');
ok(r.j.ok && !T.cine_profiles.some((x) => x.email === 'sub@ex.com'), 'apagar meu perfil');

// 3. Interface e textos
const fs = await import('fs');
const IDX = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
ok(/id="pfBtn" data-perfil/.test(IDX) && /id="chPf"/.test(IDX) && /<h3 id="pfTit">Meu Perfil Cinematográfico<\/h3>/.test(IDX) && /não gasta créditos/.test(IDX), 'botão "Meu perfil" no topo e no chat; janela privada sem gastar créditos');
ok(/Meu Perfil Cinematográfico/.test(FDC_TEXT), 'chat sabe explicar o Meu Perfil');
// Conta grátis (decisão do André, 08/12/2026): o Meu Perfil continua disponível sem assinatura
T.chat_messages.push({ email: 'ana@ex.com', role: 'user', content: 'gostei de Vivarium, a sensação de estar preso', created_at: '2026-12-02' }, { email: 'ana@ex.com', role: 'assistant', content: 'O que te pegou?', created_at: '2026-12-02' }, { email: 'ana@ex.com', role: 'user', content: 'o absurdo do subúrbio', created_at: '2026-12-02' });
ok(!T.subscriptions.some((x) => x.email === 'ana@ex.com'), 'ana é conta grátis (sem assinatura)');
AI.push(raw); calls = aiCalls;
r = await pcall('GET', 'tA');
ok(r.s === 200 && r.j.ready && r.j.gerado && r.j.perfil.itens.length >= 1 && aiCalls === calls + 1, 'conta grátis: consulta e gera o Meu Perfil');
r = await pcall('POST', 'tA', { action: 'nuance', txt: 'curto absurdo sem sangue' });
ok(r.s === 200, 'conta grátis: pode responder ao perfil (nuance)');
const API_SRC = fs.readFileSync(new URL('../functions/api/perfil.js', import.meta.url), 'utf8');
ok(!/subActive|getSub|error: 'assinatura'|, 403\)/.test(API_SRC.replace(/^\s*\/\/.*$/gm, '')) && /gratis \? \{ maxDia: TETO\.PERFIL_GRATIS_DIA \}/.test(API_SRC), 'servidor do perfil não exige assinatura (a conta grátis só tem o limite de 1 atualização por dia)');
const APP = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
ok(/\$\('pfBtn'\)\.hidden = !SESSION;/.test(APP) && !/\$\('chPf'\)\.hidden/.test(APP) && /liberado para TODAS as contas, inclusive a conta grátis/.test(FDC_TEXT), 'botão aparece para qualquer conta logada (grátis inclusive) e o chat sabe que é liberado na conta grátis');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
