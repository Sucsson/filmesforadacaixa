// Recompensa "discussão movimentada" (09/12/2026): +5 créditos por discussão aberta que recebe comentários de 3 pessoas diferentes.
import fs from 'fs';
const R = new URL('../functions', import.meta.url).pathname;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_KEY: 's' };
const D = 864e5, iso = (t) => new Date(t).toISOString();
const T = { subscriptions: [], posts: [], credit_ledger: [] };
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : op === 'in' ? v.replace(/[()]/g, '').split(',').includes(String(row[k])) : true);
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.pathname === '/rest/v1/rpc/grant_credits') { if (T.credit_ledger.some((x) => x.email === body.p_email && x.key === body.p_key)) return J(-1); T.credit_ledger.push({ email: body.p_email, delta: body.p_qty, kind: body.p_kind, key: body.p_key, note: body.p_note }); return J(body.p_qty); }
  if (u.pathname.startsWith('/rest/v1/')) { const t = u.pathname.slice(9); T[t] ||= []; if (m === 'GET') return J(T[t].filter((r) => match(r, parse(u.search.slice(1))))); return J([]); }
  return J({});
};
// 10/12/2026: discussões fora do site (CONVERSA = false). A recompensa fica adormecida; aqui a chave é ligada só para conferir que ela ainda funciona.
globalThis.__PCF_CONVERSA = true;
const cr = await import(R + '/_creditos.js');
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const sub = (email, ativo = true) => T.subscriptions.push({ email, status: 'authorized', until: iso(Date.now() + (ativo ? 30 : -30) * D) });
let id = 0; const post = (o) => { const p = { id: ++id, status: 'ok', created_at: iso(Date.now()), ...o }; T.posts.push(p); return p; };
const soma = (e, k = 'discussao') => T.credit_ledger.filter((x) => x.email === e && x.kind === k).reduce((a, x) => a + x.delta, 0);

sub('ana@ex.com'); sub('nao@ex.com', false);
const t1 = post({ email: 'ana@ex.com', kind: 'topic', film: 'Borgman', title: 'Quem são eles?' });
post({ email: 'b@ex.com', kind: 'comment', parent_id: t1.id });
post({ email: 'b@ex.com', kind: 'comment', parent_id: t1.id }); // mesma pessoa de novo
post({ email: 'ana@ex.com', kind: 'comment', parent_id: t1.id }); // a própria autora
post({ email: 'c@ex.com', kind: 'comment', parent_id: t1.id, status: 'removed' }); // removido não conta
await cr.rewardDiscussions(env, 'ana@ex.com', t1.id);
ok(soma('ana@ex.com') === 0, 'só 1 pessoa diferente (repetições, a autora e comentário removido não contam): sem créditos');
post({ email: 'c@ex.com', kind: 'comment', parent_id: t1.id });
await cr.rewardDiscussions(env, 'ana@ex.com', t1.id);
ok(soma('ana@ex.com') === 0, '2 pessoas: ainda não');
post({ email: 'D@ex.com', kind: 'comment', parent_id: t1.id });
await cr.rewardDiscussions(env, 'ana@ex.com', t1.id);
ok(soma('ana@ex.com') === 5, '3 pessoas diferentes comentaram: +5 créditos');
post({ email: 'e@ex.com', kind: 'comment', parent_id: t1.id });
await cr.rewardDiscussions(env, 'ana@ex.com', t1.id); await cr.checkRewards(env, 'ana@ex.com').catch(() => {});
ok(soma('ana@ex.com') === 5, 'mais comentários na mesma discussão não pagam de novo');
const t2 = post({ email: 'ana@ex.com', kind: 'topic', film: 'Vivarium', title: 'O final' });
for (const e of ['x@ex.com', 'y@ex.com', 'z@ex.com']) post({ email: e, kind: 'comment', parent_id: t2.id });
await cr.checkRewards(env, 'ana@ex.com');
ok(soma('ana@ex.com') === 10, 'outra discussão que chega a 3 pessoas: +5 de novo (vale para cada discussão)');
const t3 = post({ email: 'nao@ex.com', kind: 'topic', film: 'X', title: 'Y' });
for (const e of ['x@ex.com', 'y@ex.com', 'z@ex.com']) post({ email: e, kind: 'comment', parent_id: t3.id });
await cr.rewardDiscussions(env, 'nao@ex.com', t3.id);
ok(soma('nao@ex.com') === 0, 'quem não está com a assinatura ativa não ganha');
const rv = post({ email: 'ana@ex.com', kind: 'review', film: 'Frailty' });
for (const e of ['x@ex.com', 'y@ex.com', 'z@ex.com']) post({ email: e, kind: 'comment', parent_id: rv.id });
await cr.checkRewards(env, 'ana@ex.com');
ok(soma('ana@ex.com') === 10, 'comentários numa RESENHA não contam como discussão');
ok(cr.REWARDS.DISCUSSION === 5 && cr.REWARDS.DISCUSSION_PEOPLE === 3 && cr.PUBLIC_RULES.some((r) => r.k === 'discussao' && /3 pessoas diferentes: \+5/.test(r.t)), 'regra pública divulgada na carteira');
const C = fs.readFileSync(R + '/api/comunidade.js', 'utf8'), H = fs.readFileSync(new URL('../public/index.html', import.meta.url).pathname, 'utf8'), A = fs.readFileSync(new URL('../public/app.js', import.meta.url).pathname, 'utf8'), TM = fs.readFileSync(new URL('../public/termos.html', import.meta.url).pathname, 'utf8');
ok(/parentRow\.kind === 'topic' && parentRow\.email !== me\) await rewardDiscussions\(env, parentRow\.email, parentRow\.id\)/.test(C), 'ao comentar numa discussão, o site confere na hora a recompensa de quem abriu');
// 10/12/2026: com as discussões fora do ar, a recompensa NÃO é anunciada no site nem nos Termos (o aviso no editor de discussão fica, porque o editor só aparece com CONVERSA ligado)
ok(!/comentam sua discussão/.test(H) && /kind === 'topic' && !o\.id \?/.test(A) && !/por discussão aberta por você/.test(TM), 'sem discussões no ar: recompensa não anunciada na Comunidade nem nos Termos');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
