// Venda de pacotes de créditos no Pix (09/12/2026): 10 por R$ 12,90 e 30 por R$ 19,90, só assinantes.
import fs from 'fs';
const R = new URL('../functions', import.meta.url).pathname, P = new URL('../public', import.meta.url).pathname;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_KEY: 's', MP_ACCESS_TOKEN: 'NOVA', ADMIN_EMAIL: 'dono@ex.com', SITE_URL: 'https://site.test', RESEND_API_KEY: 'r', CREDITOS_MEIO: 'pix' }; // os testes de Pix; o cartão é testado no fim (sem CREDITOS_MEIO)
const D = 864e5, iso = (t) => new Date(t).toISOString();
const T = { subscriptions: [], pix_orders: [], chat_credits: [], credit_ledger: [], events: [] };
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : op === 'gte' ? String(row[k]) >= v : true);
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const USERS = { tS: { id: 's', email: 'sub@ex.com' }, tF: { id: 'f', email: 'free@ex.com' }, tD: { id: 'd', email: 'dono@ex.com' } };
const MP = new Map(); let nPay = 1000; const MPPOST = []; const PREFS = [];
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/user') { const x = USERS[(init.headers.authorization || '').slice(7)]; return x ? J(x) : J({}, 401); }
  if (u.host === 'sb.test' && u.pathname === '/rest/v1/rpc/add_chat_credits') { let c = T.chat_credits.find((x) => x.email === body.p_email); if (!c) T.chat_credits.push(c = { email: body.p_email, balance: 0 }); c.balance += body.p_qty; T.credit_ledger.push({ email: body.p_email, delta: body.p_qty, kind: body.p_kind, note: body.p_note }); return J(c.balance); }
  if (u.host === 'sb.test' && u.pathname.startsWith('/rest/v1/')) { const t = u.pathname.slice(9); const f = parse(u.search.slice(1)); T[t] ||= [];
    if (m === 'GET') return J(T[t].filter((r) => match(r, f)));
    if (m === 'POST') { const out = body.map((r) => ({ created_at: iso(Date.now()), credited: false, ...r })); T[t].push(...out); return J(out, 201); }
    if (m === 'PATCH') { const rows = T[t].filter((r) => match(r, f)); rows.forEach((r) => Object.assign(r, body)); return J(rows); } }
  if (u.host === 'api.mercadopago.com') {
    if (u.pathname === '/v1/payments' && m === 'POST') { MPPOST.push({ body, headers: init.headers }); const id = ++nPay; const p = { id, status: 'pending', transaction_amount: body.transaction_amount, external_reference: body.external_reference, point_of_interaction: { transaction_data: { qr_code: 'PIXCODE' + id, qr_code_base64: 'QkFTRTY0' } } }; MP.set(String(id), p); return J(p, 201); }
    if (u.pathname === '/checkout/preferences' && m === 'POST') { PREFS.push(body); return J({ id: 'pref' + PREFS.length, init_point: 'https://mp.test/checkout/' + PREFS.length }, 201); }
    if (u.pathname === '/v1/payments/search') { const ref = u.searchParams.get('external_reference'); return J({ results: [...MP.values()].filter((p) => p.external_reference === ref) }); }
    if (u.pathname.startsWith('/v1/payments/')) { const p = MP.get(u.pathname.split('/').pop()); return p ? J(p) : J({ message: 'nf' }, 404); }
    return J({}, 404);
  }
  if (u.host === 'api.resend.com') return J({ id: 'm' });
  if (u.host === 'quebrado.test') throw new Error('rede caiu');
  throw new Error('fetch não simulado: ' + url);
};
const lib = await import(R + '/_lib.js'), cr = await import(R + '/_creditos.js');
const giros = await import(R + '/api/giros.js'), cart = await import(R + '/api/carteira.js');
const req = (body, tok, method = 'POST', url = 'https://site.test/api/giros') => new Request(url, { method, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: method === 'POST' ? JSON.stringify(body) : undefined });
const buy = async (body, tok, e = env) => { const r = await giros.onRequestPost({ request: req(body, tok), env: e }); return { s: r.status, j: await r.json() }; };
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
T.subscriptions.push({ email: 'sub@ex.com', status: 'authorized', until: iso(Date.now() + 30 * D) });

ok(cr.PACOTES.c10.qty === 10 && cr.PACOTES.c10.valor === 12.9 && Object.keys(cr.PACOTES).length === 2 && cr.PACOTES.c5.qty === 5 && cr.PACOTES.c5.valor === 9.9, 'oferta: 10 créditos por R$ 12,90 (12/12/2026)');
let r = await buy({ kind: 'chat', pacote: 'c10' }, null); ok(r.s === 401, 'sem login não compra');
r = await buy({ kind: 'chat', pacote: 'c10' }, 'tF'); ok(r.s === 403 && /assinantes/.test(r.j.msg), 'conta grátis não compra (só assinantes)');
r = await buy({ kind: 'chat', pacote: 'c10' }, 'tD'); ok(r.s === 403, 'o dono não compra (chat sem limite)');
r = await buy({ kind: 'giros', qty: 3 }, 'tS'); ok(r.s === 410, 'compra de indicações continua encerrada');
r = await buy({ kind: 'chat', pacote: 'c999' }, 'tS'); ok(r.s === 400, 'pacote inválido é recusado');
r = await buy({ kind: 'chat', pacote: 'c10' }, 'tS', { ...env, CREDITOS_VENDA_DESLIGADA: '1' }); ok(r.s === 410 && /pausada/.test(r.j.msg), 'com a venda pausada no Cloudflare, nada é vendido');
r = await buy({ kind: 'chat', pacote: 'c10' }, 'tS');
const p1 = MPPOST[0];
ok(r.s === 200 && r.j.qr === 'PIXCODE' + r.j.id && r.j.img && r.j.qty === 10 && r.j.amount === 12.9, 'assinante gera o Pix do pacote de 10 (QR e copia e cola)');
ok(p1.body.transaction_amount === 12.9 && p1.body.payment_method_id === 'pix' && p1.body.payer.email === 'sub@ex.com' && p1.body.external_reference === 'chat:c10:sub@ex.com' && p1.body.notification_url === 'https://site.test/api/mp-webhook' && /-03:00$/.test(p1.body.date_of_expiration) && p1.headers['X-Idempotency-Key'], 'Pix criado na conta nova com valor, aviso, validade de 30 min e chave de idempotência');
ok(T.pix_orders.some((o) => o.id === r.j.id && o.qty === 10 && o.amount === 12.9 && o.kind === 'chat' && !o.credited), 'pedido registrado (ainda não creditado)');
// pagou
const pay = MP.get(r.j.id); pay.status = 'approved';
let g = await giros.onRequestGet({ request: req(null, 'tS', 'GET', 'https://site.test/api/giros?id=' + r.j.id), env }); let gj = await g.json();
ok(gj.credited && T.chat_credits.find((x) => x.email === 'sub@ex.com').balance === 10 && T.credit_ledger.some((x) => x.kind === 'pix' && /Pacote de 10 créditos/.test(x.note)), 'pagamento confirmado: +10 créditos na carteira, com o motivo no histórico');
await lib.creditPixPayment(env, pay); await giros.onRequestGet({ request: req(null, 'tS', 'GET', 'https://site.test/api/giros?id=' + r.j.id), env });
ok(T.chat_credits.find((x) => x.email === 'sub@ex.com').balance === 10, 'aviso repetido (webhook + conferência) não credita duas vezes');
ok(T.events.some((e) => e.kind === 'pix_pago'), 'dono avisado da compra');
// pacote com valor adulterado no pagamento
r = await buy({ kind: 'chat', pacote: 'c10' }, 'tS'); const p30 = MP.get(r.j.id);
ok(MPPOST[1].body.transaction_amount === 12.9 && r.j.qty === 10, 'pacote de 10 sai por R$ 12,90');
p30.status = 'approved'; p30.transaction_amount = 5.9;
await lib.creditPixPayment(env, p30);
ok(T.chat_credits.find((x) => x.email === 'sub@ex.com').balance === 10 && T.events.some((e) => e.kind === 'pix_valor'), 'valor pago diferente do pedido: não credita e avisa o dono');
p30.transaction_amount = 12.9; await lib.creditPixPayment(env, p30);
ok(T.chat_credits.find((x) => x.email === 'sub@ex.com').balance === 20, 'com o valor certo, +10 créditos');
// trava de Pix em aberto
await buy({ kind: 'chat', pacote: 'c10' }, 'tS'); await buy({ kind: 'chat', pacote: 'c10' }, 'tS'); await buy({ kind: 'chat', pacote: 'c10' }, 'tS');
r = await buy({ kind: 'chat', pacote: 'c10' }, 'tS'); ok(r.s === 429, 'no máximo 3 Pix em aberto na última meia hora');
// carteira
T.chat_credits.push({ email: 'free@ex.com', balance: 0 });
const cw = async (tok, e = env) => (await cart.onRequestGet({ request: req(null, tok, 'GET', 'https://site.test/api/carteira'), env: e })).json();
let w = await cw('tS'); ok(w.packs && w.packs.length === 2 && w.packs.some((p) => p.qty === 5 && p.valor === 9.9) && w.packs.some((p) => p.qty === 10 && p.valor === 12.9), 'carteira do assinante mostra a oferta de 10 por R$ 12,90');
w = await cw('tF'); ok(!w.packs || !w.packs.length, 'conta grátis não vê pacotes');
w = await cw('tS', { ...env, CREDITOS_VENDA_DESLIGADA: '1' }); ok(!w.packs.length, 'venda pausada: pacotes somem da carteira');
// erro inesperado no servidor: responde em JSON (nunca página de erro) e registra o motivo para o dono
{ const ev = T.events.length; const e2 = { ...env, SUPABASE_URL: 'https://quebrado.test' };
  const rq = await giros.onRequestPost({ request: req({ kind: 'chat', pacote: 'c10' }, 'tS'), env: e2 }).catch(() => null);
  ok(rq && rq.headers.get('content-type').includes('application/json') && (await rq.json()).msg, 'erro inesperado: resposta continua em JSON, com mensagem legível'); }
// ---------- cartão (padrão desde 10/12/2026, tarde; o Pix só com CREDITOS_MEIO=pix) ----------
const envC = { ...env, CREDITOS_MEIO: 'cartao' };
{ const { meioCreditos } = await import(R + '/_creditos.js'); ok(meioCreditos({}) === 'cartao' && meioCreditos({ CREDITOS_MEIO: 'pix' }) === 'pix', 'cartão é o padrão (10/12/2026, tarde); Pix só com CREDITOS_MEIO=pix'); }
T.pix_orders.forEach((o) => { o.credited = true; }); // limpa a trava de Pix em aberto
r = await buy({ kind: 'chat', pacote: 'c10' }, 'tS', envC);
const pf = PREFS[PREFS.length - 1];
ok(r.s === 200 && r.j.meio === 'cartao' && r.j.url === 'https://mp.test/checkout/' + PREFS.length && /^c-[0-9a-f-]{36}$/.test(r.j.oid), 'cartão: gera o link do Checkout do Mercado Pago');
ok(pf.items[0].unit_price === 12.9 && pf.items[0].quantity === 1 && pf.payment_methods.installments === 1 && pf.payment_methods.excluded_payment_types.some((x) => x.id === 'bank_transfer') && pf.payment_methods.excluded_payment_types.some((x) => x.id === 'ticket') && pf.external_reference === `chat:c10:sub@ex.com:${r.j.oid}` && pf.back_urls.success === `https://site.test/?creditos=${r.j.oid}` && pf.notification_url === 'https://site.test/api/mp-webhook', 'Checkout só cartão, à vista, R$ 12,90, com pedido próprio, volta ao site e aviso');
ok(T.pix_orders.some((o) => o.id === r.j.oid && o.qty === 10 && o.amount === 12.9 && !o.credited), 'pedido do cartão registrado');
const antes = T.chat_credits.find((x) => x.email === 'sub@ex.com').balance;
let gc = await (await giros.onRequestGet({ request: req(null, 'tS', 'GET', 'https://site.test/api/giros?id=' + r.j.oid), env: envC })).json();
ok(!gc.credited && T.chat_credits.find((x) => x.email === 'sub@ex.com').balance === antes, 'antes de pagar: nada creditado');
const pc = { id: ++nPay, status: 'approved', transaction_amount: 12.9, external_reference: pf.external_reference }; MP.set(String(pc.id), pc);
gc = await (await giros.onRequestGet({ request: req(null, 'tS', 'GET', 'https://site.test/api/giros?id=' + r.j.oid), env: envC })).json();
ok(gc.credited && gc.qty === 10 && T.chat_credits.find((x) => x.email === 'sub@ex.com').balance === antes + 10 && T.credit_ledger.some((x) => x.kind === 'cartao'), 'pagou no cartão: +10 créditos ao voltar ao site (histórico "Compra no cartão")');
await lib.creditPixPayment(envC, pc);
ok(T.chat_credits.find((x) => x.email === 'sub@ex.com').balance === antes + 10 && T.events.some((e) => e.kind === 'pix_pago' && /no cartão/.test(e.detail)), 'aviso do Mercado Pago depois: não credita de novo; dono avisado "Compra no cartão"');
gc = await giros.onRequestGet({ request: req(null, 'tF', 'GET', 'https://site.test/api/giros?id=' + r.j.oid), env: envC }); ok(gc.status === 404, 'ninguém confere o pedido de outra pessoa');
w = await cw('tS', envC); ok(w.meio === 'cartao', 'carteira informa que o pagamento é no cartão');
ok(/Pagar <b>\$\{brl\(p\.valor\)\}<\/b> no cartão/.test(fs.readFileSync(P + '/app.js', 'utf8')) && /voltaCompra\(\)/.test(fs.readFileSync(P + '/app.js', 'utf8')), 'tela: botão "Pagar no cartão" e confirmação ao voltar do Mercado Pago');
// textos
const A = fs.readFileSync(P + '/app.js', 'utf8'), TM = fs.readFileSync(P + '/termos.html', 'utf8'), F = fs.readFileSync(R + '/_fdc.js', 'utf8');
ok(/⚡ Quer agilizar\?/.test(A) && /buyCredits\(okb\.dataset\.buy\)/.test(A) && /id="wBuyGo" hidden>Confirmar</.test(A) && /Gerar Pix de <b>/.test(A) && /startPix\(\{ kind: 'chat', pacote \}/.test(A), 'carteira: seção "Quer agilizar?": escolhe o pacote e confirma no botão para gerar o Pix');
ok(/5 créditos por R\$ 9,90<\/b> ou <b>10 créditos por R\$ 12,90<\/b>/.test(TM) && !/foi encerrada\. Quem já comprou/.test(TM), 'Termos: preços e regras da compra');
ok(/5 créditos por R\$ 9,90 ou 10 créditos por R\$ 12,90/.test(F), 'chat sabe explicar a compra');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
