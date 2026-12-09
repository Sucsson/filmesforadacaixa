// Painel › Renovação para o CNPJ: mostra quais fundadores já renovaram (09/12/2026, pedido do André). Mesmo simulador de migracao-mp.
import fs from 'fs';
const R = new URL('../functions', import.meta.url).pathname, P = new URL('../public', import.meta.url).pathname;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', MP_ACCESS_TOKEN: 'NOVA', MP_ACCESS_TOKEN_ANTIGO: 'ANTIGA', RESEND_API_KEY: 're', SITE_URL: 'https://site.test', ADMIN_EMAIL: 'dono@site.test', MP_WEBHOOK_SECRET: 'segnova', MP_WEBHOOK_SECRET_ANTIGO: 'segantiga' };
const D = 864e5, iso = (t) => new Date(t).toISOString();
const T = { subscriptions: [], sub_claims: [], events: [], sub_history: [], payments: [] };
const CONTAS = { NOVA: new Map(), ANTIGA: new Map() }; let preN = 0; const PUTS = [];
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'on_conflict', 'order', 'limit'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : op === 'in' ? v.replace(/[()]/g, '').split(',').includes(String(row[k])) : op === 'gte' ? String(row[k]) >= v : op === 'is' ? (v === 'null' ? row[k] == null : true) : op === 'like' ? new RegExp('^' + v.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(String(row[k] || '')) : true);
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const USERS = { tokF: { id: 'uf', email: 'fund@ex.com' }, tokN: { id: 'un', email: 'novo@ex.com' }, tokG: { id: 'ug', email: 'fund2@ex.com' }, tokD: { id: 'ud', email: 'dono@site.test' } };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.host === 'sb.test' && u.pathname === '/rest/v1/rpc/grant_credits') { T.credit_ledger ||= []; if (T.credit_ledger.some((x) => x.email === body.p_email && x.key === body.p_key)) return J(-1); T.credit_ledger.push({ email: body.p_email, delta: body.p_qty, kind: body.p_kind, key: body.p_key }); return J(body.p_qty); }
  if (u.host === 'sb.test' && u.pathname.startsWith('/rest/v1/')) { const t = u.pathname.slice(9); const f = parse(u.search.slice(1)); T[t] ||= [];
    if (m === 'GET') return J(T[t].filter((r) => match(r, f)));
    if (m === 'POST') { const out = []; for (const r of body) { const k = u.searchParams.get('on_conflict'); const ex = k && T[t].find((x) => x[k] === r[k]); if (ex) { Object.assign(ex, r); out.push(ex); continue; } const row = { created_at: iso(Date.now()), ...r }; T[t].push(row); out.push(row); } return J(out, 201); }
    if (m === 'PATCH') { const rows = T[t].filter((r) => match(r, f)); rows.forEach((r) => Object.assign(r, body)); return J(rows); } }
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/user') { const usr = USERS[(init.headers.authorization || '').slice(7)]; return usr ? J(usr) : J({}, 401); }
  if (u.host === 'api.mercadopago.com') {
    const tok = (init.headers.authorization || '').slice(7); const C = CONTAS[tok]; if (!C) return J({ message: 'token' }, 401);
    if (u.pathname === '/preapproval' && m === 'POST') { const id = tok[0] + (++preN); C.set(id, { id, status: 'pending', external_reference: body.external_reference, payer_email: body.payer_email, init_point: 'https://mp.test/' + id, auto_recurring: body.auto_recurring, reason: body.reason }); return J(C.get(id), 201); }
    if (u.pathname.startsWith('/preapproval/')) { const p = C.get(u.pathname.split('/').pop()); if (!p) return J({ message: 'not found' }, 404); if (m === 'PUT') { PUTS.push([tok, p.id, body]); Object.assign(p, body); } return J(p); }
    if (u.pathname === '/v1/payments/search') return J({ results: tok === 'ANTIGA' ? [{ id: 900, status: 'approved', transaction_amount: 9.99, operation_type: 'recurring_payment', date_created: iso(Date.now() - 5 * D) }] : [] });
    if (u.pathname.startsWith('/authorized_payments/search')) return J({ results: [] });
    return J({}, 404);
  }
  if (u.host === 'api.resend.com') return J({ id: 'm' });
  throw new Error('fetch não simulado: ' + m + ' ' + url);
};
const lib = await import(R + '/_lib.js');
const sub = await import(R + '/api/subscribe.js'), me = await import(R + '/api/me.js'), mig = await import(R + '/api/admin/migracao.js');
const req = (body, tok, method = 'POST', url = 'https://site.test/x') => new Request(url, { method, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: method === 'POST' ? JSON.stringify(body) : undefined });
const call = async (body, tok) => { const r = await sub.onRequestPost({ request: req(body, tok), env }); return { s: r.status, j: await r.json() }; };
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };

// Cenário: fundador com assinatura de R$ 9,99 na conta ANTIGA, acesso pago até daqui a 20 dias.
CONTAS.ANTIGA.set('OLD1', { id: 'OLD1', status: 'authorized', external_reference: 'uf', payer_email: 'fund@ex.com', next_payment_date: iso(Date.now() + 17 * D), auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: 9.99 } });
T.subscriptions.push({ email: 'fund@ex.com', user_id: 'uf', preapproval_id: 'OLD1', status: 'authorized', until: iso(Date.now() + 20 * D) });
T.payments.push({ id: '1', email: 'fund@ex.com', kind: 'assinatura', status: 'approved', amount: 9.99, preapproval_id: 'OLD1' });

// Segundo fundador, também na conta antiga, que só vai abrir a renovação sem concluir.
CONTAS.ANTIGA.set('OLD2', { id: 'OLD2', status: 'authorized', external_reference: 'ug', payer_email: 'fund2@ex.com', next_payment_date: iso(Date.now() + 10 * D), auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: 9.99 } });
T.subscriptions.push({ email: 'fund2@ex.com', user_id: 'ug', preapproval_id: 'OLD2', status: 'authorized', until: iso(Date.now() + 13 * D) });
T.payments.push({ id: '2', email: 'fund2@ex.com', kind: 'assinatura', status: 'approved', amount: 9.99, preapproval_id: 'OLD2' });
const painel = async () => (await mig.onRequestGet({ request: req(null, 'tokD', 'GET'), env })).json();
const de = (j, e) => j.lista.find((x) => x.email === e);

let j = await painel();
ok(j.ligada && j.fundadores.total === 2 && j.fundadores.renovaram === 0, 'antes: 0 de 2 fundadores renovaram');
ok(de(j, 'fund@ex.com').situacao === 'nao_renovou' && de(j, 'fund@ex.com').aviso, 'fundador que não renovou aparece como "ainda não renovou"');
const nega = await mig.onRequestGet({ request: req(null, 'tokF', 'GET'), env }); ok(nega.status === 403, 'só o dono vê a lista');

// Fundador 1 renova no Mensal de fundador e conclui no Mercado Pago, mas o aviso automático (webhook) ainda não chegou.
let r = await call({ plano: 'fundador' }, 'tokF'); ok(r.s === 200, 'fundador abre a renovação');
const nova = [...CONTAS.NOVA.values()].pop(); nova.status = 'authorized'; nova.next_payment_date = nova.auto_recurring.start_date;
// Fundador 2 só abre a renovação.
r = await call({ plano: 'anual' }, 'tokG'); ok(r.s === 200, 'segundo fundador abre a renovação');
j = await painel();
const f1 = de(j, 'fund@ex.com'), f2 = de(j, 'fund2@ex.com');
ok(f1.situacao === 'renovou_sem_registro' && !f1.aviso && f1.renovacao.plano === 'fundador' && f1.renovacao.valor === 9.99, 'renovou (ainda sem cobrança): aparece como renovado, com o plano escolhido');
ok(Date.parse(f1.renovacao.primeira) > Date.now() + 16 * D, 'mostra a data da 1ª cobrança (quando a antiga renovaria)');
ok(f2.situacao === 'checkout_aberto' && f2.renovacao.plano === 'anual', 'quem só abriu o checkout aparece como "abriu a renovação, não concluiu"');
ok(j.fundadores.renovaram === 1 && j.fundadores.total === 2, 'resumo: 1 de 2 fundadores renovaram');

// Quem já renovou não vê mais o botão e não consegue abrir outra renovação (que cancelaria a feita).
let m = await (await me.onRequestGet({ request: req(null, 'tokF', 'GET'), env })).json();
ok(!m.migrar, 'botão "Renove sua assinatura" some para quem já renovou');
m = await (await me.onRequestGet({ request: req(null, 'tokG', 'GET'), env })).json();
ok(m.migrar && m.migrar.fundador, 'quem só abriu o checkout continua vendo o botão');
r = await call({ plano: 'fundador' }, 'tokF');
ok(r.s === 409 && r.j.error === 'renovado' && CONTAS.NOVA.get(nova.id).status === 'authorized', 'renovação já feita não é cancelada por um checkout novo');
// Fundador 2 abre de novo: o checkout anterior (não pago) é cancelado, como antes.
const ant2 = [...CONTAS.NOVA.values()].find((p) => p.payer_email === 'fund2@ex.com');
r = await call({ plano: 'fundador' }, 'tokG');
ok(r.s === 200 && CONTAS.NOVA.get(ant2.id).status === 'cancelled', 'checkout anterior não pago continua sendo cancelado');

// Chegou o aviso do Mercado Pago: o site registra a nova e o Painel mostra "renovou (conta CNPJ)".
await lib.syncPreapproval(env, nova.id);
j = await painel();
ok(de(j, 'fund@ex.com').situacao === 'renovou' && de(j, 'fund@ex.com').conta === 'nova' && de(j, 'fund@ex.com').renovacao.plano === 'fundador', 'depois do registro: renovou (conta CNPJ), com o plano');
ok(j.fundadores.renovaram === 1, 'resumo continua 1 de 2');

// Tela do Painel
const H = fs.readFileSync(P + '/admin.html', 'utf8');
ok(/Fundadores: \$\{F\.renovaram\} de \$\{F\.total\}/.test(H) && /renovou_sem_registro/.test(H) && /abriu a renovação, não concluiu/.test(H) && /sem cobrança até lá/.test(H), 'card mostra o resumo dos fundadores, a situação e a 1ª cobrança');

console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
