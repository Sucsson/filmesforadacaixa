// Painel › Cortesias: editar a data e retirar o acesso de uma cortesia (dez/2026). Banco e Mercado Pago simulados.
import fs from 'fs';
const R = new URL('../functions', import.meta.url).pathname;
const P = new URL('../public', import.meta.url).pathname;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', MP_ACCESS_TOKEN: 'mp', RESEND_API_KEY: 're', SITE_URL: 'https://site.test', ADMIN_EMAIL: 'dono@site.test' };
const T = { subscriptions: [], sub_claims: [], events: [], sub_history: [], payments: [], courtesies: [] };
const D = 864e5, iso = (t) => new Date(t).toISOString();
let pre = new Map(), preN = 0, mails = [], puts = [], AUTH = {}, MPAMOUNT = null;
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'on_conflict', 'order', 'limit'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : op === 'gt' ? String(row[k]) > v : op === 'gte' ? String(row[k]) >= v : op === 'is' ? (v === 'null' ? row[k] == null : true) : op === 'like' ? new RegExp('^' + v.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(String(row[k] || '')) : true);
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.host === 'sb.test' && u.pathname.startsWith('/rest/v1/')) {
    const t = u.pathname.slice(9); const f = parse(u.search.slice(1)); T[t] ||= [];
    if (m === 'GET') return J(T[t].filter((r) => match(r, f)));
    if (m === 'POST') { const out = []; for (const r of body) { const k = u.searchParams.get('on_conflict'); const ex = k && T[t].find((x) => x[k] === r[k]); if (ex) { Object.assign(ex, r); out.push(ex); continue; } const row = { created_at: iso(Date.now()), ...r }; T[t].push(row); out.push(row); } return J(out, 201); }
    if (m === 'PATCH') { const rows = T[t].filter((r) => match(r, f)); rows.forEach((r) => Object.assign(r, body)); return J(rows); }
  }
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/user') { const usr = AUTH[(init.headers.authorization || '').slice(7)]; return usr ? J(usr) : J({}, 401); }
  if (u.host === 'api.mercadopago.com') {
    if (u.pathname === '/preapproval' && m === 'POST') {
      const id = 'P' + (++preN); const ar = { ...body.auto_recurring, ...(MPAMOUNT != null ? { transaction_amount: MPAMOUNT } : {}) };
      pre.set(id, { id, status: 'pending', reason: body.reason, external_reference: body.external_reference, payer_email: body.payer_email, init_point: 'https://mp.test/' + id, auto_recurring: ar });
      return J(pre.get(id), 201);
    }
    if (u.pathname.startsWith('/preapproval/')) { const p = pre.get(u.pathname.split('/').pop()); if (!p) return J({}, 404); if (m === 'PUT') { puts.push([p.id, body]); Object.assign(p, body); } return J(p); }
    if (u.pathname.startsWith('/authorized_payments/')) { const id = u.pathname.split('/').pop(); return J(AP[id] || {}, AP[id] ? 200 : 404); }
    if (u.pathname.startsWith('/v1/payments/')) return J({ id: u.pathname.split('/').pop(), status: 'approved', transaction_amount: 0 });
  }
  if (u.host === 'api.resend.com') { mails.push(body); return J({ id: 'm' }); }
  throw new Error('fetch não simulado: ' + m + ' ' + url);
};
const AP = {};

const lib = await import(R + '/_lib.js'), subs = await import(R + '/api/admin/subs.js'), sub = await import(R + '/api/subscribe.js');
AUTH.dono = { id: 'ud', email: 'dono@site.test' }; AUTH.alt = { id: 'ua', email: 'alt@ex.com', created_at: '2026-11-01' };
const post = async (mod, body, tok) => { const r = await mod.onRequestPost({ request: new Request('https://site.test/x', { method: 'POST', headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body) }), env }); return { s: r.status, j: await r.json() }; };
let pass = 0, fail = 0; const ok = (c, name) => { if (c) { pass++; console.log('✅', name); } else { fail++; console.log('❌', name); } };

let r = await post(subs, { email: 'alt@ex.com', retirar: true }, 'alt'); ok(r.s === 403, 'só o dono retira acesso');
r = await post(subs, { email: 'alt@ex.com', until: iso(Date.now() + 30 * D), reason: 'Teste' }, 'dono');
ok(r.j.ok && lib.subActive(T.subscriptions.find((s) => s.email === 'alt@ex.com')) && T.courtesies.length === 1, 'cortesia criada');
// editar: nova data
r = await post(subs, { email: 'alt@ex.com', until: iso(Date.now() + 5 * D), reason: 'Teste' }, 'dono');
ok(r.j.ok && Math.abs(new Date(T.subscriptions.find((s) => s.email === 'alt@ex.com').until) - (Date.now() + 5 * D)) < 60e3, 'editar: a data da cortesia muda');
// visitante tentando assinar com o e-mail da cortesia ativa: bloqueado
r = await post(sub, { email: 'alt@ex.com', plano: 'mensal' }); ok(r.s === 409, 'com a cortesia ativa, o e-mail não abre checkout como visitante');
// retirar
r = await post(subs, { email: 'alt@ex.com', retirar: true }, 'dono');
const s = T.subscriptions.find((x) => x.email === 'alt@ex.com');
ok(r.j.ok && r.j.retirado && !lib.subActive(s) && s.status === 'manual' && new Date(s.until) <= Date.now() - 50e3, 'retirar: acesso acaba na hora, com 1 minuto de margem para relógios (conta volta a ser grátis)');
ok(T.courtesies.every((c) => new Date(c.until) <= Date.now()) && T.courtesies.length === 2, 'retirar: registros de cortesia encerrados, não apagados');
ok(T.sub_history.some((h) => h.email === 'alt@ex.com' && /cortesia retirada/.test(h.reason || '')), 'retirar: fica no histórico da assinatura');
// depois de retirar: dá para testar a assinatura com este e-mail
r = await post(sub, { email: 'alt@ex.com', plano: 'anual' }); ok(r.s === 200 && r.j.url && r.j.plano === 'anual', 'depois de retirar, o e-mail consegue abrir o checkout (teste do plano)');
r = await post(sub, { plano: 'mensal' }, 'alt'); ok(r.s === 200 && r.j.url, 'logado com a conta ex-cortesia também abre o checkout');
// não mexe em assinatura paga
T.subscriptions.push({ email: 'pago@ex.com', status: 'authorized', until: iso(Date.now() + 20 * D), preapproval_id: 'PZ' });
r = await post(subs, { email: 'pago@ex.com', retirar: true }, 'dono');
ok(r.s === 400 && /Mercado Pago/.test(r.j.error) && lib.subActive(T.subscriptions.find((x) => x.email === 'pago@ex.com')), 'assinatura paga não é retirada pelo Painel');
r = await post(subs, { email: 'ninguem@ex.com', retirar: true }, 'dono'); ok(r.s === 400, 'e-mail sem cortesia: recusado');
// tela
const A = fs.readFileSync(P + '/admin.html', 'utf8');
ok(/r\.headers\.get\('date'\)/.test(A) && /load\(okMsg\)/.test(A) && !/load\(true\)/.test(A) && /timeZone: 'America\/Sao_Paulo'/.test(A), 'Painel usa a hora do servidor, mostra a mensagem certa e a data de edição no horário de Brasília');
ok(/data-gedit=/.test(A) && /data-gdel=/.test(A) && /✏️ Editar/.test(A) && /⛔ Retirar acesso/.test(A) && /retirar: true/.test(A) && /confirm\('Retirar agora o acesso/.test(A), 'Painel: botões Editar e Retirar acesso nas cortesias ativas, com confirmação');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
