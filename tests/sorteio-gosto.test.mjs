// "Sortear pelo meu gosto" (09/12/2026): só assinantes, 1 crédito, a IA escolhe pelo perfil; card com a cara do modo.
import fs from 'fs';
const R = new URL('../functions', import.meta.url).pathname, P = new URL('../public', import.meta.url).pathname;
const CATALOG = (await import(R + '/_catalog.js')).default;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_KEY: 's', ANTHROPIC_API_KEY: 'k', ADMIN_EMAIL: 'dono@ex.com' };
const T = { subscriptions: [{ email: 'sub@ex.com', status: 'authorized', until: new Date(Date.now() + 9e8).toISOString() }], chat_credits: [{ email: 'sub@ex.com', balance: 3, gift_given: true }], credit_ledger: [], events: [], chat_messages: [], chat_feedback: [{ email: 'sub@ex.com', title: CATALOG[7][0], vote: 'bom' }], user_state: [], cine_profiles: [], chat_usage: [] };
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'order', 'limit'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : op === 'like' ? String(row[k] || '').startsWith(v.replace(/\*$/, '')) : true);
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const USERS = { tS: { id: 's', email: 'sub@ex.com' }, tF: { id: 'f', email: 'free@ex.com' } };
let AI = { ok: true, text: 'FILMES: 5' }, LASTAI = null;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.pathname === '/auth/v1/user') { const x = USERS[(init.headers.authorization || '').slice(7)]; return x ? J(x) : J({}, 401); }
  if (u.pathname === '/rest/v1/rpc/use_chat_credit') { const c = T.chat_credits.find((x) => x.email === body.p_email); if (!c || c.balance <= 0) return J(-1); c.balance--; return J(c.balance); }
  if (u.pathname === '/rest/v1/rpc/give_chat_gift') return J(false);
  if (u.pathname === '/rest/v1/rpc/add_chat_credits') { const c = T.chat_credits.find((x) => x.email === body.p_email); c.balance += body.p_qty; T.credit_ledger.push({ kind: body.p_kind, delta: body.p_qty }); return J(c.balance); }
  if (u.pathname.startsWith('/rest/v1/')) { const t = u.pathname.slice(9); T[t] ||= []; if (m === 'GET') return J(T[t].filter((r) => match(r, parse(u.search.slice(1))))); if (m === 'POST') { T[t].push(...body); return J(body, 201); } return J([]); }
  if (u.host === 'api.anthropic.com') { LASTAI = body; return AI.ok ? J({ content: [{ type: 'text', text: AI.text }], usage: { input_tokens: 100, output_tokens: 5 } }) : J({ error: 'x' }, 500); }
  throw new Error('fetch não simulado: ' + url);
};
const cur = await import(R + '/api/curador.js');
const call = async (tok, modo) => { const r = await cur.onRequestPost({ request: new Request('https://site.test/api/curador', { method: 'POST', headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify({ modo }) }), env }); return { s: r.status, j: await r.json() }; };
const bal = () => T.chat_credits.find((x) => x.email === 'sub@ex.com').balance;
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };

let r = await call(null); ok(r.s === 401, 'sem login: não sorteia');
r = await call('tF'); ok(r.s === 403, 'conta grátis: só assinantes');
r = await call('tS', 'poca');
ok(r.s === 200 && r.j.t === CATALOG[5][0] && bal() === 2 && r.j.chat === 2, 'assinante: sai a indicação escolhida pela IA e gasta 1 crédito');
const sys = LASTAI.system.map((b) => b.text).join('\n');
ok(/SORTEIO PELO GOSTO/.test(sys) && sys.includes(CATALOG[7][0]) && /PRIMEIRO o pedido e o gosto/.test(sys) && LASTAI.max_tokens <= 60, 'a IA recebe o gosto da pessoa (avaliações/perfil) e o critério único; resposta curta (só o número)');
ok(T.events.some((e) => e.kind === 'sorteio_gosto' && e.detail === 'sub@ex.com|' + CATALOG[5][0]) && T.chat_usage.length === 1, 'sorteio registrado (não repete depois) e custo da IA contado');
r = await call('tS', 'jao'); const sys2 = LASTAI.system.map((b) => b.text).join('\n');
ok(/Grau de feijão mais alto/.test(sys2) && /JÁ MOSTRADOS[^\n]*\b5\b/.test(sys2), 'critério com mais feijão vai para a IA; o filme já sorteado entra na lista de não repetir');
ok(r.s === 200 && r.j.t !== CATALOG[5][0] && bal() === 2, 'IA repetiu um já sorteado: sai outro filme e o crédito volta');
AI = { ok: false }; const b0 = bal(); r = await call('tS', 'poca');
ok(r.s === 502 && bal() === b0 && /devolvido/.test(r.j.msg), 'IA fora do ar: crédito devolvido');
AI = { ok: true, text: 'FILMES: 9' }; T.chat_credits[0].balance = 0; r = await call('tS', 'poca');
ok(r.s === 402 && r.j.chat === 0, 'sem créditos: avisa e não sorteia');
const A = fs.readFileSync(P + '/app.js', 'utf8'), H = fs.readFileSync(P + '/index.html', 'utf8');
ok(/id="rollG" hidden>[^]*Sortear pelo meu gosto<small>1 crédito<\/small>/.test(H) && /rollG\.hidden = !FULL\(\)/.test(A), 'botão "Sortear pelo meu gosto · 1 crédito", só para assinantes');
ok(/pickEl\.classList\.toggle\('g-jao', g === 'jao'\)/.test(A) && !/g-poca/.test(H + A) && /src="\/cena\/feijao-solo\.webp(\?v=\d+)?"/.test(A) && !/Escolhido|combina com você/.test(A.slice(A.indexOf('function showPick'), A.indexOf('function showPick') + 3000)), 'card sempre com o feijão (10/12/2026), sem texto de explicação');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
