// Migração para a conta do CNPJ no Mercado Pago (dez/2026): duas contas simuladas (CPF antiga e CNPJ nova), banco simulado.
import fs from 'fs';
const R = new URL('../functions', import.meta.url).pathname, P = new URL('../public', import.meta.url).pathname;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', MP_ACCESS_TOKEN: 'NOVA', MP_ACCESS_TOKEN_ANTIGO: 'ANTIGA', RESEND_API_KEY: 're', SITE_URL: 'https://site.test', ADMIN_EMAIL: 'dono@site.test', MP_WEBHOOK_SECRET: 'segnova', MP_WEBHOOK_SECRET_ANTIGO: 'segantiga' };
const D = 864e5, iso = (t) => new Date(t).toISOString();
const T = { subscriptions: [], sub_claims: [], events: [], sub_history: [], payments: [] };
const CONTAS = { NOVA: new Map(), ANTIGA: new Map() }; let preN = 0; const PUTS = [];
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'on_conflict', 'order', 'limit'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : op === 'in' ? v.replace(/[()]/g, '').split(',').includes(String(row[k])) : op === 'gte' ? String(row[k]) >= v : op === 'is' ? (v === 'null' ? row[k] == null : true) : op === 'like' ? new RegExp('^' + v.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(String(row[k] || '')) : true);
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const USERS = { tokF: { id: 'uf', email: 'fund@ex.com' }, tokN: { id: 'un', email: 'novo@ex.com' } };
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
const sub = await import(R + '/api/subscribe.js'), me = await import(R + '/api/me.js'), hook = await import(R + '/api/mp-webhook.js');
const req = (body, tok, method = 'POST', url = 'https://site.test/x') => new Request(url, { method, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: method === 'POST' ? JSON.stringify(body) : undefined });
const call = async (body, tok) => { const r = await sub.onRequestPost({ request: req(body, tok), env }); return { s: r.status, j: await r.json() }; };
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };

// Cenário: fundador com assinatura de R$ 9,99 na conta ANTIGA, acesso pago até daqui a 20 dias.
CONTAS.ANTIGA.set('OLD1', { id: 'OLD1', status: 'authorized', external_reference: 'uf', payer_email: 'fund@ex.com', next_payment_date: iso(Date.now() + 17 * D), auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: 9.99 } });
T.subscriptions.push({ email: 'fund@ex.com', user_id: 'uf', preapproval_id: 'OLD1', status: 'authorized', until: iso(Date.now() + 20 * D) });
T.payments.push({ id: '1', email: 'fund@ex.com', kind: 'assinatura', status: 'approved', amount: 9.99, preapproval_id: 'OLD1' });

// 1. Leitura de uma assinatura que só existe na conta antiga
const p = await lib.mp(env, '/preapproval/OLD1');
ok(p.id === 'OLD1', 'consulta de assinatura cai na conta antiga quando não existe na nova');
ok(await lib.naContaAntiga(env, 'OLD1') === true, 'identifica assinatura que ainda está na conta antiga');
ok(await lib.isFundador(env, 'fund@ex.com') && !(await lib.isFundador(env, 'novo@ex.com')), 'fundador = quem já pagou R$ 9,99');

// 2. /api/me avisa o fundador
let r = await me.onRequestGet({ request: req(null, 'tokF', 'GET'), env }); let j = await r.json();
ok(j.migrar && j.migrar.fundador === true && j.migrar.ate, '/api/me pede a renovação na conta nova (fundador)');
r = await me.onRequestGet({ request: req(null, 'tokF', 'GET'), env: { ...env, MP_ACCESS_TOKEN_ANTIGO: '' } }); j = await r.json();
ok(!j.migrar, 'sem a conta antiga configurada (fora da migração), nada de aviso');

// 3. Plano de fundador: só para fundador e só na migração
r = await call({ plano: 'fundador', email: 'x@ex.com' }); ok(r.s === 403, 'visitante não assina o plano de fundador');
r = await call({ plano: 'fundador' }, 'tokN'); ok(r.s === 403, 'quem não é fundador não assina o plano de R$ 9,99');
r = await call({ plano: 'fundador' }, 'tokF');
const nova = [...CONTAS.NOVA.values()].pop();
ok(r.s === 200 && r.j.url && r.j.plano === 'fundador' && nova.auto_recurring.transaction_amount === 9.99 && nova.auto_recurring.frequency === 1, 'fundador renova o Mensal de fundador (R$ 9,99) na conta NOVA');
const ini = new Date(nova.auto_recurring.start_date).getTime();
ok(Math.abs(ini - (Date.now() + 17 * D)) < 60e3 && r.j.inicio, 'a nova só começa a cobrar quando a antiga renovaria (sem cobrança agora)');
ok(T.subscriptions.find((s) => s.email === 'fund@ex.com').status === 'authorized' && lib.subActive(T.subscriptions.find((s) => s.email === 'fund@ex.com')), 'abrir o checkout não mexe no acesso do fundador');
r = await call({ plano: 'anual' }, 'tokF');
const novaA = [...CONTAS.NOVA.values()].pop();
ok(r.s === 200 && novaA.auto_recurring.transaction_amount === 99.9 && novaA.auto_recurring.frequency === 12 && novaA.auto_recurring.start_date, 'ou escolhe o Anual (R$ 99,90), também começando na data da renovação');
ok(CONTAS.NOVA.get(nova.id).status === 'cancelled', 'o checkout anterior não pago é cancelado (só vale o último)');

// 4. Pagou na conta nova: a antiga é cancelada sozinha, sem perder o acesso
novaA.status = 'authorized'; novaA.next_payment_date = novaA.auto_recurring.start_date;
const ateAntes = T.subscriptions.find((s) => s.email === 'fund@ex.com').until;
await lib.syncPreapproval(env, novaA.id);
const s = T.subscriptions.find((x) => x.email === 'fund@ex.com');
ok(s.preapproval_id === novaA.id && s.status === 'authorized', 'a assinatura do site passa a ser a da conta nova');
ok(CONTAS.ANTIGA.get('OLD1').status === 'cancelled' && PUTS.some(([t, id]) => t === 'ANTIGA' && id === 'OLD1'), 'a assinatura antiga (conta do CPF) é cancelada automaticamente: sem cobrança dupla');
ok(new Date(s.until) >= new Date(ateAntes), 'o acesso já pago não encolhe');
ok(T.events.some((e) => e.kind === 'assinatura_trocada'), 'dono avisado da troca');
const cred = (e) => (T.credit_ledger || []).filter((x) => x.email === e && x.kind === 'anual').reduce((a, x) => a + x.delta, 0);
ok(cred('fund@ex.com') === 5, 'fundador que renova no Anual ganha +5 créditos (as boas-vindas ele já tinha)');
const cr = await import(R + '/_creditos.js');
ok(await cr.rewardAnnual(env, 'fund@ex.com') === -1 && cred('fund@ex.com') === 5, 'os +5 do Anual são dados uma vez só');
ok(cr.REWARDS.ANUAL === 5 && cr.PUBLIC_RULES.some((x) => x.k === 'anual' && /\+5 créditos extras.*10 no total/.test(x.t)), 'regra pública: +5 no Anual, 10 no total com o presente (12/12/2026)');
r = await me.onRequestGet({ request: req(null, 'tokF', 'GET'), env }); j = await r.json();
ok(!j.migrar, 'depois de migrado, o aviso some');

// 5. Aviso atrasado da conta antiga (cancelamento) não derruba o acesso
await lib.syncPreapproval(env, 'OLD1');
ok(T.subscriptions.find((x) => x.email === 'fund@ex.com').preapproval_id === novaA.id && lib.subActive(T.subscriptions.find((x) => x.email === 'fund@ex.com')), 'aviso de cancelamento da assinatura antiga não mexe na nova');

// 6. Quem já está na conta nova não abre outra
r = await call({ plano: 'mensal' }, 'tokF'); ok(r.s === 409, 'assinante na conta nova não abre outra assinatura');
r = await call({ plano: 'fundador' }, 'tokF'); ok(r.s === 409 || r.s === 403, 'fundador já migrado não reabre o plano de fundador');

// 7. Aviso do Mercado Pago assinado com o segredo de qualquer uma das contas
const sig = async (sec, id) => { const ts = '123'; const v1 = await lib.hmacHex(sec, `id:${id};request-id:rq;ts:${ts};`); return `ts=${ts},v1=${v1}`; };
const hreq = async (sec) => new Request('https://site.test/api/mp-webhook?type=subscription_preapproval&data.id=' + novaA.id, { method: 'POST', headers: { 'content-type': 'application/json', 'x-request-id': 'rq', 'x-signature': await sig(sec, novaA.id.toLowerCase()) }, body: '{}' });
ok((await hook.onRequestPost({ request: await hreq('segnova'), env })).status === 200, 'aviso assinado pela conta nova: aceito');
ok((await hook.onRequestPost({ request: await hreq('segantiga'), env })).status === 200, 'aviso assinado pela conta antiga: aceito');
ok((await hook.onRequestPost({ request: await hreq('outro'), env })).status === 401, 'aviso com assinatura falsa: recusado');

// 7b. Novos assinantes: Anual ganha +10; Mensal não
CONTAS.NOVA.set('NA1', { id: 'NA1', status: 'authorized', external_reference: 'anual@ex.com', payer_email: 'anual@ex.com', next_payment_date: iso(Date.now() + 365 * D), auto_recurring: { frequency: 12, frequency_type: 'months', transaction_amount: 99.9 } });
CONTAS.NOVA.set('NM1', { id: 'NM1', status: 'authorized', external_reference: 'mensal@ex.com', payer_email: 'mensal@ex.com', next_payment_date: iso(Date.now() + 30 * D), auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: 12.9 } });
await lib.syncPreapproval(env, 'NA1'); await lib.syncPreapproval(env, 'NM1'); await lib.syncPreapproval(env, 'NA1');
ok(cred('anual@ex.com') === 5, 'novo assinante no Anual ganha +5 créditos (além dos 5 de boas-vindas), uma vez só');
ok(cred('mensal@ex.com') === 0, 'novo assinante no Mensal não ganha o bônus do Anual');

// 8. Telas
const H = fs.readFileSync(P + '/index.html', 'utf8'), A = fs.readFileSync(P + '/app.js', 'utf8');
ok(!/<label class="pl pl-fund"/.test(H) && /const FUND_HTML = \(\) => '<label class="pl pl-fund"><input type="radio" name="plano" value="fundador">/.test(A) && /id="migNota" hidden/.test(H) && /class="pl pl-mensal"/.test(H), 'janela: plano de fundador escondido por padrão e aviso de renovação');
ok(/ME\.migrar \? '<button type="button" class="qmig"/.test(A) && /openApoio\(false, ME\.migrar\)/.test(A) && /Nada é cobrado agora:/.test(A), 'assinante a migrar vê o botão de renovação, sem cobrança agora');
ok(/🎁 \+5 créditos<small>no plano Anual/.test(A) && /class="plt plg">🎁 10 créditos/.test(H) && /Escolhendo o Anual, você ganha \+5 créditos/.test(A) && /@keyframes qmPulse/.test(H), 'botão chamativo do fundador com +5 créditos no Anual');
ok(/No Anual: 10 créditos no chat<\/b> \(5 de boas-vindas \+ 5 de bônus pela escolha do Anual\)/.test(H) && /MIG \? '🎁 \+5 créditos' : '🎁 10 créditos'/.test(A), 'janela anuncia 10 créditos no Anual (5 + 5); para fundador, +5');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
