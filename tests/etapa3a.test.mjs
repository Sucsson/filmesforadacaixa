// Testes da Etapa 3A (chat): central de conhecimento do FDC, ficha técnica sem invenção, dados só da própria conta,
// perguntas sugeridas e dúvidas sobre o FDC sem gastar crédito. Supabase e Anthropic simulados (mesmo esquema da Etapa 1).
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

// 1. Base de conhecimento montada das constantes reais
ok(FDC_TEXT.includes('R$ ' + PRICE.toFixed(2).replace('.', ',')) && FDC_TEXT.includes(`exatamente ${FREE_PICKS} indicações grátis`) && CHAT_GIFT === 0 && /Não há presente de créditos ao assinar/.test(FDC_TEXT), 'base do FDC usa preço e indicações reais; sem presente ao assinar');
ok(/NÃO é streaming/.test(FDC_TEXT) && /não invente outras/.test(FDC_TEXT), 'base: não é streaming e não promete recompensas que ainda não existem');
ok(!/denúncias de pessoas diferentes|REPORT_LIMIT|3 denúncias/i.test(FDC_TEXT), 'base não revela o mecanismo de moderação/antifraude');
ok(SUGGESTIONS.length === 5 && SUGGESTIONS.every(([t, q]) => t && q.length >= 3), 'botões sugeridos: 5 assuntos');
ok(ASKS_ACCOUNT.test('quantos créditos eu tenho?') && !ASKS_ACCOUNT.test('quem dirigiu esse filme?'), 'detecta perguntas sobre a própria conta');

// 2. Ficha técnica
ok(Object.keys(TEC).every((t) => idx(t) >= 0), 'ficha técnica: todos os títulos existem no catálogo');
ok(Object.values(TEC).every((f) => !f.cf || ['média', 'baixa'].includes(f.cf)), 'ficha técnica: confiança só média/baixa/alta');
// Sem ficha técnica: um filme que ainda não tem (ou, com o acervo completo, uma série, que fica sem ficha técnica de propósito).
const sem = [CATALOG.findIndex((d) => !TEC[d[0]] && d[11] != null), CATALOG.findIndex((d) => !TEC[d[0]])].find((i) => i >= 0);
ok(chat.fichaText(idx('Quero Ser John Malkovich (1999)')).includes('Direção: Spike Jonze') && (sem === undefined || chat.fichaText(sem).includes('Sem ficha técnica: não afirme elenco')), 'ficha com direção quando existe; aviso para não inventar quando falta');
ok(/Também no catálogo: .*Yorgos Lanthimos em .*Dente Canino/.test(chat.fichaText(idx('O Lagosta (2015)'))), 'ficha cruza a mesma pessoa em outros filmes do catálogo');

// 3. Assinante: pergunta sobre o FDC não gasta crédito; resposta limpa e com sugestões
T.subscriptions.push({ email: 'sub@ex.com', until: new Date(Date.now() + 30 * 864e5).toISOString(), status: 'authorized' });
T.chat_credits.push({ email: 'sub@ex.com', balance: 5 }); T.chat_credits.push({ email: 'bia@ex.com', balance: 77 });
AI.push('O FDC é uma plataforma de curadoria, não um streaming.\nTIPO: fdc\nSUGESTÕES: Como funciona o HYPAR? | O que inclui a assinatura?\nFILMES: nenhum');
let r = await call(Q('Posso assistir aos filmes pelo site?'), 'tS');
ok(r.s === 200 && r.j.fdc === true && bal('sub@ex.com') === 5 && r.j.chat === 5, 'dúvida sobre o FDC não desconta crédito');
ok(r.j.reply === 'O FDC é uma plataforma de curadoria, não um streaming.' && r.j.next.length === 2 && r.j.next[0] === 'Como funciona o HYPAR?', 'linhas de controle saem da resposta; sugestões vêm separadas');
ok(sys().includes('BASE DO PIPOCA COM FEIJÃO') && LAST.system.some((b) => b.cache_control && b.text.startsWith('CATÁLOGO')) && LAST.system[0].text.includes('NÃO é streaming'), 'IA recebe a base do FDC antes do catálogo (que fica em cache)');
ok(!sys().includes('(privados, só desta pessoa)'), 'pergunta geral não busca dados da conta');
ok(T.events.filter((e) => e.kind === 'chat_fdc').length === 1, 'dúvida sobre o FDC registrada (para o limite diário)');

// 4. Indicação de filme continua cobrando 1 crédito
AI.push(`Para algo estranho:\n\nO Lagosta...\nSUGESTÕES: Quem é o diretor? | Tem algo mais leve?\nFILMES: ${idx('O Lagosta (2015)')}`);
r = await call(Q('quero algo estranho'), 'tS');
ok(r.s === 200 && r.j.films.length === 1 && bal('sub@ex.com') === 4 && !r.j.fdc && r.j.next.length === 2, 'indicação de filme gasta 1 crédito e traz sugestões');

// 5. A IA não pode transformar indicação em resposta grátis marcando TIPO: fdc
AI.push(`Veja este.\nTIPO: fdc\nFILMES: ${idx('O Lagosta (2015)')}`);
r = await call(Q('me indica'), 'tS');
ok(bal('sub@ex.com') === 3 && r.j.fdc === false, 'TIPO fdc com filme indicado é cobrado');

// 6. Limite diário de dúvidas grátis
for (let i = 0; i < 25; i++) T.events.push({ kind: 'chat_fdc', detail: 'sub@ex.com', created_at: new Date().toISOString() });
AI.push('Resposta.\nTIPO: fdc\nFILMES: nenhum');
r = await call(Q('como funciona o ranking?'), 'tS');
ok(bal('sub@ex.com') === 3, 'dúvida sem filme não gasta crédito, em qualquer quantidade (12/12/2026: só filme indicado gasta)');

// 7. Ficha técnica e pessoas mandadas para a IA
AI.push('Resposta.\nFILMES: nenhum');
await call(Q('Quem dirigiu Quero Ser John Malkovich?'), 'tS');
ok(sys().includes('FICHA TÉCNICA') && sys().includes('Direção: Spike Jonze'), 'pergunta sobre o filme manda a ficha técnica');
AI.push('Resposta.\nFILMES: nenhum');
await call(Q('o que mais tem do Yorgos Lanthimos no catálogo?'), 'tS');
ok(['O Lagosta (2015)', 'Dente Canino (2009)'].every((t) => sys().includes(t + ' (')), 'pergunta sobre uma pessoa manda as fichas dos filmes dela');

// 8. Dados só da própria conta
T.chat_credits.find((x) => x.email === 'sub@ex.com').balance = 10;
T.profiles = [{ email: 'sub@ex.com', nick: 'cinefila' }, { email: 'bia@ex.com', nick: 'bia' }];
T.posts = [{ email: 'sub@ex.com', kind: 'review', status: 'ok', hypes: 4 }, { email: 'bia@ex.com', kind: 'review', status: 'ok', hypes: 9 }];
AI.push('Você tem créditos.\nTIPO: fdc\nFILMES: nenhum');
r = await call(Q('quantos créditos eu tenho? e quantas resenhas da bia@ex.com?'), 'tS');
const s8 = sys();
ok(s8.includes('DADOS DA CONTA DE QUEM PERGUNTA') && s8.includes('Créditos do chat: 10') && s8.includes('@cinefila') && s8.includes('4 HYPAR'), 'pergunta sobre a conta traz saldo, assinatura e comunidade da pessoa');
const d8 = LAST.system.map((b) => b.text).find((t) => t.startsWith('DADOS DA CONTA')) || '';
ok(!sys().includes('bia@ex.com') && !d8.includes('77') && !d8.includes('@bia') && !d8.includes('9 HYPAR'), 'nunca manda dados de outro usuário');

// 9. Conta grátis: dúvida sobre o FDC não gasta indicação
AI.push('Na conta grátis você tem 3 indicações.\nTIPO: fdc\nSUGESTÕES: Como funciona a assinatura?\nFILMES: nenhum');
r = await call({ messages: [{ role: 'user', content: 'como funcionam minhas indicações grátis?' }], conv: 'convana00001' }, 'tA');
ok(r.s === 200 && r.j.picks.used === 0 && r.j.fdc && r.j.next.length === 1, 'conta grátis: dúvida sobre o FDC não gasta indicação');
ok(sys().includes('Indicações grátis usadas: 0 de 3') && sys().includes('Se a pessoa só perguntar sobre o Pipoca com Feijão'), 'conta grátis: IA vê as indicações da pessoa');

// 10. GET entrega os botões sugeridos
r = await call(null, 'tS', 'GET');
ok(r.s === 200 && r.j.sug && r.j.sug.length === 5, 'GET /api/chat traz os assuntos sugeridos');

console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
