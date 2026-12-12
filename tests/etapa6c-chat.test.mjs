// Testes da Etapa 6C (chat "Pergunte ao PCF"): conversa interpretativa (até 2 rodadas de perguntas e então indica,
// no máximo 2 filmes), 1 crédito por mensagem, aprendizado pelo histórico (não repetir, respeitar gostos e restrições),
// conversa guardada com o id. Supabase e Anthropic simulados (mesmo esquema da Etapa 3A).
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


const G = await import(R + '/_gosto.js');
const fs = await import('fs');
const IDX = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const APP = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const L1 = 'O Lagosta (2015)', D1 = 'Dente Canino (2009)', M1 = 'Quero Ser John Malkovich (1999)';

// 1. Regras puras: rodadas e etapa
ok(G.rounds([{ role: 'user', content: 'a' }]) === 0, 'sem resposta do curador: 0 rodadas');
const conv2 = [{ role: 'user', content: 'vi Borgman' }, { role: 'assistant', content: 'O que te pegou nele?', k: 'q' }, { role: 'user', content: 'o desconforto' }, { role: 'assistant', content: 'Sozinho ou acompanhado?', k: 'q' }, { role: 'user', content: 'sozinho' }];
ok(G.rounds(conv2) === 2 && /indique AGORA 1 ou 2 filmes/.test(G.stageText(conv2)), 'depois de 2 rodadas de perguntas: indica agora');
ok(/rodada 1 de 2/.test(G.stageText(conv2.slice(0, 1))) && /rodada 2 de 2/.test(G.stageText(conv2.slice(0, 3))), 'rodada 1 e 2: pode perguntar');
ok(G.rounds([...conv2, { role: 'assistant', content: 'Veja X.', k: 'r' }, { role: 'user', content: 'outro' }]) === 0, 'indicação zera as rodadas');
ok(G.kindOf({ content: 'Prefere leve ou tenso?' }) === 'q' && G.kindOf({ content: 'Veja.', films: ['x'] }) === 'r' && G.kindOf({ content: 'O diretor é Fulano.' }) === '', 'histórico antigo sem tipo: deduz pergunta/indicação');
ok(/EXATAMENTE 1 filme/.test(G.stageText(conv2, { free: true })), 'conta grátis: indica 1 filme');
const tt = G.tasteText({ rows: [{ role: 'assistant', films: [L1], content: 'x' }, { role: 'user', content: 'odeio filme de terror', conv: 'antiga' }, { role: 'user', content: 'mensagem de agora', conv: 'atual' }],
  feedback: { [D1]: 'ruim' }, marks: { [M1]: 'bom', 'Título que não existe': 'bom' }, lista: ['Pi (1998)'], conv: 'atual', current: [] });
ok(tt.includes('Já indicados a ela (não repetir): #' + idx(L1) + ' ' + L1) && tt.includes('NÃO curtiu 👎 (entenda o que evitar): #' + idx(D1)) && tt.includes('gostou 👍: #' + idx(M1)), 'perfil de gosto: indicados, reações e avaliações');
ok(tt.includes('"odeio filme de terror"') && !tt.includes('mensagem de agora') && !tt.includes('Título que não existe'), 'perfil: falas antigas entram, as da conversa atual e títulos fora do catálogo não');
ok(G.tasteText({}) === '', 'sem histórico: nenhum bloco de perfil');

// 2. Assinante: pergunta de descoberta COBRA 1 crédito (decisão de 08/12) e é marcada como pergunta
T.subscriptions.push({ email: 'sub@ex.com', until: new Date(Date.now() + 30 * 864e5).toISOString(), status: 'authorized' });
T.chat_credits.push({ email: 'sub@ex.com', balance: 10 });
AI.push('Borgman mexe com várias coisas: o desconforto, a ambiguidade, o intruso enigmático. O que mais te pegou?\nESCLARECER: sim\nSUGESTÕES: O desconforto | O intruso estranho | Outra coisa\nFILMES: nenhum');
let r = await call({ messages: [{ role: 'user', content: 'vi Borgman e quero algo parecido' }], conv: 'convsub00001' }, 'tS');
ok(r.s === 200 && r.j.clarify === true && r.j.k === 'q' && bal('sub@ex.com') === 10 && r.j.chat === 10, 'pergunta do curador: não gasta crédito (12/12/2026: só filme indicado gasta), marcada como pergunta (k=q)');
ok(r.j.next.length <= 3 && !/ESCLARECER|SUGEST|FILMES/.test(r.j.reply), 'linhas de controle saem da resposta');
ok(/rodada 1 de 2/.test(sys()) && /Entenda antes de indicar/.test(sys()) && /Borgman/.test(LAST.system[0].text), 'IA recebe as instruções interpretativas e a etapa da conversa');
ok(T.chat_messages.filter((m) => m.conv === 'convsub00001').length === 2, 'conversa do assinante guardada com o id (para separar conversas)');

// 3. Duas rodadas depois: a etapa manda indicar
AI.push(`Pelo desconforto e pela ameaça silenciosa:\n\nO Lagosta...\n\nDente Canino...\nFILMES: ${idx(L1)}, ${idx(D1)}`);
r = await call({ messages: conv2.map((m) => ({ ...m })), conv: 'convsub00001' }, 'tS');
ok(/já foram 2 rodadas/.test(sys()) && r.j.films.length === 2 && r.j.k === 'r' && bal('sub@ex.com') === 8, 'após 2 rodadas: indica (máx. 2 filmes) e cobra 1 crédito');

// 4. Aprendizado: o que já foi indicado/avaliado vai para a IA; repetir provoca nova escolha
T.chat_feedback.push({ email: 'sub@ex.com', title: L1, vote: 'ruim' });
T.user_state = [{ user_id: 'id-sub@ex.com', marks: { [M1]: 'bom' }, lista: [] }, { user_id: 'id-bia@ex.com', marks: { 'Pi (1998)': 'bom' }, lista: [] }];
T.chat_messages.push({ email: 'bia@ex.com', role: 'assistant', content: 'x', films: ['Pi (1998)'] });
const calls0 = aiCalls;
AI.push(`Que tal este?\nFILMES: ${idx(L1)}`, `Então este, inédito para você:\nFILMES: ${idx('Pi (1998)')}`);
r = await call({ messages: [{ role: 'user', content: 'quero algo estranho, pode indicar direto' }], conv: 'convsub00002' }, 'tS');
const s4 = LAST.system.map((b) => b.text).find((t) => t.startsWith('PERFIL DE GOSTO')) || '';
ok(s4.includes(L1) && s4.includes(D1) && s4.includes('NÃO curtiu 👎') && s4.includes(M1) && s4.includes('vi Borgman'), 'perfil: já indicados, reações, avaliações e falas anteriores');
ok(!s4.includes('Pi (1998)'), 'perfil nunca traz dados de outra pessoa');
ok(aiCalls - calls0 === 2 && /já foi indicado ou avaliado/.test(sys()) && r.j.films.length === 1 && r.j.films[0].t === 'Pi (1998)' && bal('sub@ex.com') === 7, 'IA repetiu um filme: pede outro uma vez, sem cobrar a mais');
AI.push(`Sim, é este:\nFILMES: ${idx(L1)}`);
const calls1 = aiCalls;
r = await call({ messages: [{ role: 'user', content: 'me fala de novo do O Lagosta' }], conv: 'convsub00003' }, 'tS');
ok(aiCalls - calls1 === 1 && r.j.films[0].t === L1, 'se a pessoa pergunta por um filme já indicado, ele pode voltar');

// 5. Falha da IA continua devolvendo o crédito
AI.push('fail');
r = await call({ messages: [{ role: 'user', content: 'oi' }], conv: 'convsub00004' }, 'tS');
ok(r.s === 502 && bal('sub@ex.com') === 6, 'falha da IA: crédito devolvido');

// 6. Conta grátis: segue sem gastar com perguntas e indica 1 filme no fim
AI.push('O que te atrai mais?\nESCLARECER: sim\nFILMES: nenhum');
r = await call({ messages: [{ role: 'user', content: 'quero uma indicação' }], conv: 'convana00009' }, 'tA');
ok(r.s === 200 && r.j.clarify && r.j.picks.used === 0 && /MODO CONTA GRÁTIS/.test(sys()), 'conta grátis: pergunta não gasta indicação');

// 7. Interface e textos
ok(/<h3>Pergunte ao PCF<\/h3>/.test(IDX) && /id="chMore"/.test(IDX) && /id="chHelp" hidden/.test(IDX) && /id="chWal"/.test(IDX), 'chat: título, dúvidas recolhidas e Carteira abaixo do saldo');
ok(/id="chatShow"[^>]*><img src="\/cena\/fab-jao.webp(\?v=\d+)?"/.test(IDX) && /body\.nochat \.totop\{bottom:calc\(88px/.test(IDX) && /\.chatshow\{position:fixed;right:14px;bottom:calc\(20px/.test(IDX), 'chat escondido: o feijão logo abaixo da seta de voltar ao topo');
ok(/k: k \|\| ''/.test(APP) && /j\.k != null/.test(APP), 'app manda e guarda o tipo de cada resposta (pergunta/indicação)');
ok(/cada filme indicado pelo chat usa 1 crédito/.test(FDC_TEXT) && /Quero especificar mais/.test(FDC_TEXT) && /até 2 rodadas de perguntas/.test(FDC_TEXT), 'base do FDC explica a cobrança e o jeito de conversar');

// 8. Custo por mensagem acima de R$ 0,04 (média de 7 dias): e-mail ao dono, no máximo 1 por dia
{ const f0 = globalThis.fetch; let mails = 0;
  globalThis.fetch = async (url, init = {}) => { const u = new URL(url);
    if (u.host === 'api.resend.com') { mails++; return J({ id: 'm' }); }
    if (u.host === 'api.anthropic.com') { const r0 = await f0(url, init); const b0 = await r0.json(); b0.usage = { input_tokens: 90000, output_tokens: 400 }; return J(b0); }
    return f0(url, init); };
  env.RESEND_API_KEY = 'rk'; T.chat_usage = [];
  T.chat_credits.find((x) => x.email === 'sub@ex.com').balance = 10;
  AI.push('Resposta.\nFILMES: nenhum', 'Resposta.\nFILMES: nenhum');
  await call({ messages: [{ role: 'user', content: 'é triste?' }], conv: 'convsub00010' }, 'tS'); await new Promise((res) => setTimeout(res, 30));
  await call({ messages: [{ role: 'user', content: 'é longo?' }], conv: 'convsub00010' }, 'tS'); await new Promise((res) => setTimeout(res, 30));
  ok(mails === 1 && T.events.filter((e) => e.kind === 'custo_chat_alto').length === 1, 'custo médio acima de R$ 0,04: 1 e-mail ao dono (não repete no mesmo dia)');
  globalThis.fetch = f0; delete env.RESEND_API_KEY; }

{ // 12/12/2026 (André): 1 crédito por filme indicado; o assinante escolhe "logo" (1 filme) ou "especificar mais" (2 filmes)
  const A2 = CATALOG[5][0], B2 = CATALOG[9][0], C2 = CATALOG[14][0];
  T.chat_credits = [{ email: 'sub@ex.com', balance: 10 }]; T.chat_messages = [];
  AI.push(`Este e este.\nFILMES: ${idx(A2)}, ${idx(B2)}`);
  let r = await call({ messages: [{ role: 'user', content: 'quero rir' }], conv: 'convest00001', estilo: 'logo' }, 'tS');
  ok(r.s === 200 && r.j.films.length === 1 && r.j.usados === 1 && bal('sub@ex.com') === 9 && r.j.chat === 9 && /indicação LOGO/.test(sys()) && /EXATAMENTE 1 filme/.test(sys()), '"Quero logo a indicação": 1 filme, 1 crédito, sem perguntas');
  AI.push('O que você quer sentir?\nESCLARECER: sim\nFILMES: nenhum');
  r = await call({ messages: [{ role: 'user', content: 'quero algo estranho' }], conv: 'convest00002', estilo: 'conversa' }, 'tS');
  ok(r.s === 200 && r.j.clarify && !r.j.films.length && bal('sub@ex.com') === 9 && /especificar mais/.test(sys()) && /EXATAMENTE 2 filmes/.test(sys()), '"Quero especificar mais": pergunta não gasta crédito');
  AI.push(`Dois.\nFILMES: ${idx(B2)}, ${idx(C2)}`);
  r = await call({ messages: [{ role: 'user', content: 'quero algo estranho' }, { role: 'assistant', content: 'O que você quer sentir?', k: 'q' }, { role: 'user', content: 'desconforto' }], conv: 'convest00002', estilo: 'conversa' }, 'tS');
  ok(r.s === 200 && r.j.films.length === 2 && r.j.usados === 2 && bal('sub@ex.com') === 7, '"especificar mais": 2 filmes, 2 créditos');
  AI.push(`Sim, tem.\nFILMES: ${idx(A2)}`);
  r = await call({ messages: [{ role: 'user', content: 'tem sustos?' }], conv: 'convest00002', estilo: 'duvida' }, 'tS');
  ok(r.s === 200 && !r.j.films.length && r.j.usados === 0 && bal('sub@ex.com') === 7 && /só uma dúvida/.test(sys()), '"É só uma dúvida": nenhum filme, nenhum crédito');
  T.chat_credits[0].balance = 1;
  AI.push(`Dois.\nFILMES: ${idx(A2)}, ${idx(C2)}`);
  r = await call({ messages: [{ role: 'user', content: 'me indica' }], conv: 'convest00003', estilo: 'conversa' }, 'tS');
  ok(r.s === 200 && r.j.films.length === 1 && bal('sub@ex.com') === 0 && /EXATAMENTE 1 filme/.test(sys()), 'com 1 crédito só, vem 1 filme (nunca saldo negativo)');
  r = await call({ messages: [{ role: 'user', content: 'mais um' }], conv: 'convest00004', estilo: 'logo' }, 'tS');
  ok(r.s === 402, 'sem crédito: pede para recarregar');
  const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  ok(/data-e="logo">🎯 Quero logo a indicação/.test(app) && /data-e="conversa">💬 Quero especificar mais/.test(app) && /data-e="duvida">❓ É só uma dúvida/.test(app) && /if \(chPrecisaEscolher\(\)\) \{ chEscolha\(t\); return; \}/.test(app), 'site: botões de escolha antes de enviar o pedido');
}

console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
