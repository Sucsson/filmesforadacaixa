// Aviso "Renove sua assinatura" (09/12/2026): o MP pode responder 401/403/400 (não só 404) para assinatura de outra conta.
import fs from 'fs';
const R = new URL('../functions', import.meta.url).pathname;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_KEY: 's', MP_ACCESS_TOKEN: 'NOVA', MP_ACCESS_TOKEN_ANTIGO: 'ANTIGA', ADMIN_EMAIL: 'dono@ex.com' };
const fut = new Date(Date.now() + 90 * 864e5).toISOString();
const T = { subscriptions: [{ email: 'fund@ex.com', status: 'authorized', until: fut, preapproval_id: 'A1' }, { email: 'nova@ex.com', status: 'authorized', until: fut, preapproval_id: 'N1' }, { email: 'sem@ex.com', status: 'authorized', until: fut, preapproval_id: null }, { email: 'dono@ex.com', status: 'authorized', until: fut, preapproval_id: 'A2' }], payments: [] };
const CONTAS = { NOVA: { N1: { id: 'N1', status: 'authorized' } }, ANTIGA: { A1: { id: 'A1', status: 'authorized' }, A2: { id: 'A2', status: 'authorized' } } };
let OUTRA = 401; // como a conta nova responde quando a assinatura é da outra conta
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const USERS = { tF: { id: 'f', email: 'fund@ex.com' }, tN: { id: 'n', email: 'nova@ex.com' }, tD: { id: 'd', email: 'dono@ex.com' } };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.pathname === '/auth/v1/user') { const x = USERS[(init.headers.authorization || '').slice(7)]; return x ? J(x) : J({}, 401); }
  if (u.host === 'sb.test') { const t = u.pathname.slice(9); const e = u.searchParams.get('email'); return J((T[t] || []).filter((r) => !e || 'eq.' + r.email === e)); }
  if (u.host === 'api.mercadopago.com') { const tok = init.headers.authorization.slice(7), id = u.pathname.split('/').pop(); const p = CONTAS[tok][id]; return p ? J(p) : J({ message: 'x' }, tok === 'NOVA' ? OUTRA : 404); }
  throw new Error('fetch ' + url);
};
const L = await import(R + '/_lib.js');
let ok = 0, bad = 0; const t = (c, m) => { c ? ok++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
for (const s of [401, 403, 400, 404]) { OUTRA = s; t(await L.naContaAntiga(env, 'A1') === true, `conta nova responde ${s}: reconhece que está na antiga (aviso aparece)`); }
OUTRA = 401;
t(await L.naContaAntiga(env, 'N1') === false, 'assinatura já na conta CNPJ: sem aviso');
OUTRA = 500; t((await L.contaDaAssinatura(env, 'A1')).conta === 'erro', 'erro do MP (500) não vira aviso por engano'); OUTRA = 401;
const d = await L.mp(env, '/preapproval/A1'); t(d && d.id === 'A1', 'consultas no MP também caem para a conta antiga com 401');
const me = (await import(R + '/api/me.js')).onRequestGet;
const get = async (tok) => (await me({ request: new Request('https://s/api/me', { headers: { authorization: 'Bearer ' + tok } }), env })).json();
t((await get('tF')).migrar, 'fundadora na conta antiga recebe o aviso no /api/me');
t(!(await get('tN')).migrar && !(await get('tD')).migrar, 'quem já está no CNPJ e o dono não recebem');
const adm = (await import(R + '/api/admin/migracao.js')).onRequestGet;
const j = await (await adm({ request: new Request('https://s/api/admin/migracao', { headers: { authorization: 'Bearer tD' } }), env })).json();
const by = Object.fromEntries(j.lista.map((x) => [x.email, x]));
t(j.ligada && by['fund@ex.com'].aviso && by['nova@ex.com'].conta === 'nova' && by['sem@ex.com'].conta === 'nenhuma' && /preapproval_id/.test(by['sem@ex.com'].motivo) && !by['dono@ex.com'], 'Painel lista quem vê o aviso, quem já renovou e por quê (sem o dono)');
t((await adm({ request: new Request('https://s/api/admin/migracao', { headers: { authorization: 'Bearer tF' } }), env })).status === 403, 'só o dono vê esse diagnóstico');
const H = fs.readFileSync(new URL('../public/admin.html', import.meta.url), 'utf8');
t(/id="migCard"/.test(H) && /drawMig\(\);/.test(H) && /vê o aviso \(conta antiga, CPF\)/.test(H), 'card "Renovação para o CNPJ" no Painel, em Assinaturas');
console.log(`\n${ok} ok, ${bad} falharam`); if (bad) process.exit(1);
