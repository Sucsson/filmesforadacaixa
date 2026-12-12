// 12/12/2026 (André): os 3 créditos do mês valem só até o fim do mês (não acumulam); os outros são permanentes.
let ok = 0, bad = 0; const t = (c, m) => { c ? ok++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc' };
let T;
const reset = (ledger, bal) => { T = { credit_ledger: ledger.map((r, i) => ({ id: i + 1, email: 'a@ex.com', ...r })), chat_credits: [{ email: 'a@ex.com', balance: bal }] }; };
const filt = (rows, q) => { for (const [k, v] of q) { if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue; const i = v.indexOf('.'), op = v.slice(0, i), val = v.slice(i + 1);
  rows = rows.filter((r) => op === 'eq' ? String(r[k]) === val : op === 'gte' ? String(r[k]) >= val : op === 'lt' ? String(r[k]) < val : true); } return rows; };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), tb = u.pathname.split('/').pop(), q = [...u.searchParams], m = init.method || 'GET';
  let rows = filt(T[tb] || [], q);
  if (m === 'GET') { const o = u.searchParams.get('order'); if (o && o.startsWith('created_at.desc')) rows = [...rows].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)); const l = +u.searchParams.get('limit') || 1e9; return new Response(JSON.stringify(rows.slice(0, l)), { status: 200 }); }
  if (m === 'POST') { const out = []; for (const b of JSON.parse(init.body)) { if (T[tb].some((r) => r.email === b.email && r.key && r.key === b.key)) continue; const r = { id: T[tb].length + 1, created_at: '2027-01-02T12:00:00Z', ...b }; T[tb].push(r); out.push(r); } return new Response(JSON.stringify(out), { status: 201 }); }
  if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach((r) => Object.assign(r, b)); return new Response(JSON.stringify(rows), { status: 200 }); }
};
const L = await import('../functions/_lib.js');
// dezembro: ganhou 3 do mês + 5 de presente, usou 1 filme; em janeiro, os 2 do mês que sobraram expiram
reset([{ kind: 'presente', delta: 5, key: 'presente', created_at: '2026-12-01T10:00:00Z' }, { kind: 'mensal', delta: 3, key: 'mensal:2026-12', created_at: '2026-12-01T10:00:00Z' }, { kind: 'chat', delta: -1, created_at: '2026-12-05T10:00:00Z' }], 7);
t(await L.mensalResta(env, 'a@ex.com', 7, '2026-12') === 2, 'em dezembro: restam 2 créditos do mês (os do mês são usados primeiro)');
t(await L.expirarMensal(env, 'a@ex.com', '2026-12') === 0 && T.chat_credits[0].balance === 7, 'no próprio mês nada expira');
t(await L.expirarMensal(env, 'a@ex.com', '2027-01') === 2 && T.chat_credits[0].balance === 5 && T.credit_ledger.some((r) => r.kind === 'expirou' && r.delta === -2 && r.key === 'expira:2026-12'), 'na virada para janeiro: os 2 do mês que sobraram saem; os 5 permanentes ficam');
t(await L.expirarMensal(env, 'a@ex.com', '2027-01') === 0 && T.chat_credits[0].balance === 5, 'nunca expira duas vezes');
// usou mais do que os 3 do mês: nada a expirar
reset([{ kind: 'mensal', delta: 3, key: 'mensal:2026-12', created_at: '2026-12-01T10:00:00Z' }, ...[1, 2, 3, 4].map((d) => ({ kind: 'chat', delta: -1, created_at: `2026-12-0${d + 1}T10:00:00Z` }))], 6);
t(await L.expirarMensal(env, 'a@ex.com', '2027-01') === 0 && T.chat_credits[0].balance === 6, 'quem usou os 3 do mês não perde nada');
// gasto em janeiro não conta para dezembro
reset([{ kind: 'mensal', delta: 3, key: 'mensal:2026-12', created_at: '2026-12-01T10:00:00Z' }, { kind: 'chat', delta: -1, created_at: '2027-01-01T05:00:00Z' }], 9);
t(await L.expirarMensal(env, 'a@ex.com', '2027-01') === 3 && T.chat_credits[0].balance === 6, 'gasto depois da virada não conta para o mês anterior');
const C = await import('../functions/_creditos.js');
t(C.PUBLIC_RULES.some((r) => r.k === 'mensal' && /valem até o fim do mês/.test(r.t)) && C.LABELS.expirou, 'carteira explica que os do mês valem até o fim do mês');
console.log(`\n${ok} ok, ${bad} falharam`); if (bad) process.exit(1);
