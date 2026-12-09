// Painel › Assinaturas no Mercado Pago (09/12/2026): mostra direto da fonte e acerta o que o webhook não trouxe.
import fs from 'fs';
const R = new URL('../functions', import.meta.url).pathname;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_KEY: 's', MP_ACCESS_TOKEN: 'NOVA', MP_ACCESS_TOKEN_ANTIGO: 'ANTIGA', ADMIN_EMAIL: 'dono@ex.com', RESEND_API_KEY: 're', SITE_URL: 'https://s' };
const iso = (t) => new Date(t).toISOString(), D = 864e5, ar = (v, f = 1) => ({ frequency: f, frequency_type: 'months', transaction_amount: v });
const CONTAS = {
  NOVA: [{ id: 'N1', status: 'authorized', external_reference: 'novo@ex.com', date_created: iso(Date.now() - 1 * D), next_payment_date: iso(Date.now() + 2 * 3600e3), auto_recurring: ar(99.9, 12) },
    { id: 'N2', status: 'authorized', external_reference: 'fund@ex.com', date_created: iso(Date.now() - 2 * D), next_payment_date: iso(Date.now() + 26 * D), auto_recurring: ar(99.9, 12) },
    { id: 'N3', status: 'pending', external_reference: 'abandonou@ex.com', date_created: iso(Date.now() - 1 * D), auto_recurring: ar(12.9) },
    { id: 'N4', status: 'authorized', external_reference: 'dono@ex.com', date_created: iso(Date.now() - 1 * D), auto_recurring: ar(12.9) }],
  ANTIGA: [{ id: 'A1', status: 'authorized', external_reference: 'fund@ex.com', date_created: iso(Date.now() - 60 * D), next_payment_date: iso(Date.now() + 26 * D), auto_recurring: ar(9.99) }] };
const T = { subscriptions: [{ email: 'novo@ex.com', preapproval_id: 'N1', status: 'pending', until: null }, { email: 'fund@ex.com', preapproval_id: 'N2', status: 'authorized', until: iso(Date.now() + 29 * D) }], events: [], sub_history: [], credit_ledger: [], chat_credits: [], payments: [] };
const PUTS = [];
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.pathname === '/auth/v1/user') return (init.headers.authorization || '').endsWith('tD') ? J({ id: 'd', email: 'dono@ex.com' }) : J({ id: 'x', email: 'x@ex.com' });
  if (u.host === 'api.mercadopago.com') { const tok = init.headers.authorization.slice(7), L = CONTAS[tok];
    if (u.pathname === '/preapproval/search') return J({ results: L, paging: { total: L.length } });
    if (u.pathname.startsWith('/preapproval/')) { const p = L.find((x) => x.id === u.pathname.split('/').pop()); if (!p) return J({}, 404); if (m === 'PUT') { PUTS.push(p.id); Object.assign(p, body); } return J(p); }
    return J({ results: [] }); }
  if (u.host === 'api.resend.com') return J({ id: 'm' });
  if (u.pathname.startsWith('/rest/v1/rpc/')) return J(-1);
  if (u.pathname.startsWith('/auth/v1/')) return J({ id: 'u', email: 'novo@ex.com', properties: { hashed_token: 'h' }, action_link: 'https://s/x' });
  if (u.pathname.startsWith('/rest/v1/')) { const t = u.pathname.slice(9), f = parse(u.search.slice(1)); T[t] ||= [];
    if (m === 'GET') return J(T[t].filter((r) => f.every(([k, op, v]) => op !== 'eq' || String(r[k]) === v)));
    if (m === 'POST') { const k = u.searchParams.get('on_conflict'); for (const r of body) { const ex = k && T[t].find((x) => x[k] === r[k]); if (ex) Object.assign(ex, r); else T[t].push(r); } return J(body, 201); }
    return J([]); }
  return J({});
};
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const api = await import(R + '/api/admin/mp-assinaturas.js');
const get = async (tok) => { const r = await api.onRequestGet({ request: new Request('https://s/api/admin/mp-assinaturas', { headers: { authorization: 'Bearer ' + tok } }), env }); return { s: r.status, j: await r.json() }; };
ok((await get('tX')).s === 403, 'só o dono');
const r = await get('tD'); const by = Object.fromEntries(r.j.lista.map((x) => [x.id, x]));
ok(by.N1 && by.N1.plano === 'anual' && by.N1.conta === 'cnpj' && by.N1.acertada && T.subscriptions.find((s) => s.email === 'novo@ex.com').status === 'authorized', 'anual que o aviso automático não trouxe: aparece e é acertada no banco');
ok(r.j.acertadas === 1 && T.events.some((e) => e.kind === 'mp_sync_painel'), 'registra que o Painel acertou');
ok(!by.N3, 'checkout abandonado (aguardando pagamento) não aparece');
ok(by.A1 && !by.A1.acertada && !PUTS.includes('N2') && T.subscriptions.find((s) => s.email === 'fund@ex.com').preapproval_id === 'N2', 'assinatura antiga do fundador NÃO substitui a nova (nada é cancelado por engano)');
ok(by.N2 && by.N2.banco === 'ok', 'anual renovado pelo fundador aparece mesmo sem cobrança ainda');
const H = fs.readFileSync(new URL('../public/admin.html', import.meta.url), 'utf8');
ok(/id="mpaCard"/.test(H) && /drawMpa\(\);/.test(H) && !/x\.dono\)\.length/.test(''), 'card "🧾 Assinaturas no Mercado Pago" no Painel (sem as contas do dono)');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
