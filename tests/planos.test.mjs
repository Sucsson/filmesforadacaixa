// Planos mensal (R$ 12,90) e anual (R$ 99,90) + fundadores em R$ 9,99 (dez/2026).
// Supabase, Mercado Pago e Resend simulados: nenhuma cobrança real.
import fs from 'fs';
const R = new URL('../functions', import.meta.url).pathname;
const P = new URL('../public', import.meta.url).pathname;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', MP_ACCESS_TOKEN: 'mp', RESEND_API_KEY: 're', SITE_URL: 'https://site.test', ADMIN_EMAIL: 'dono@site.test' };
const T = { subscriptions: [], sub_claims: [], events: [], sub_history: [], payments: [] };
const D = 864e5, iso = (t) => new Date(t).toISOString();
let pre = new Map(), preN = 0, mails = [], puts = [], AUTH = {}, MPAMOUNT = null;
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'on_conflict', 'order', 'limit'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : op === 'gt' || op === 'gte' ? String(row[k]) >= v : op === 'is' ? (v === 'null' ? row[k] == null : true) : op === 'like' ? new RegExp('^' + v.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(String(row[k] || '')) : true);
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
const lib = await import(R + '/_lib.js');
const sub = await import(R + '/api/subscribe.js'), hook = await import(R + '/api/mp-webhook.js');
const N = await import(R + '/_negocio.js');
const { FDC_TEXT } = await import(R + '/_fdc.js');
const req = (body, tok) => new Request('https://site.test/x', { method: 'POST', headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body) });
const call = async (body, tok) => { const r = await sub.onRequestPost({ request: req(body, tok), env }); return { s: r.status, j: await r.json() }; };
let pass = 0, fail = 0; const ok = (c, name) => { if (c) { pass++; console.log('✅', name); } else { fail++; console.log('❌', name); } };
const last = () => pre.get('P' + preN);

// 1. Constantes e classificação
ok(lib.PLANOS.mensal.valor === 12.9 && lib.PLANOS.mensal.meses === 1 && lib.PLANOS.anual.valor === 99.9 && lib.PLANOS.anual.meses === 12 && lib.PRECO_FUNDADOR === 9.99, 'planos: mensal 12,90 (1 mês), anual 99,90 (12 meses), fundador 9,99');
ok(Math.round((lib.PLANOS.mensal.valor * 12 - lib.PLANOS.anual.valor) * 100) === 5490 && (lib.PLANOS.anual.valor / 12).toFixed(2) === '8.32' || (lib.PLANOS.anual.valor / 12).toFixed(3) === '8.325', 'economia de R$ 54,90; equivalente mensal 8,325 (exibido R$ 8,33)');
ok(lib.planoDoValor(99.9).plano === 'anual' && lib.planoDoValor(12.9).plano === 'mensal' && lib.planoDoValor(9.99).plano === 'fundador' && Math.abs(lib.planoDoValor(99.9).mensal - 8.325) < 1e-9, 'classificação pelo valor da cobrança');
ok(lib.planoDoPreapproval({ auto_recurring: { frequency: 12, frequency_type: 'months', transaction_amount: 99.9 } }).plano === 'anual' && lib.planoDoPreapproval({ auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: 9.99 } }).plano === 'fundador', 'classificação pelo preapproval do Mercado Pago');

// 2. Checkout mensal e anual
let r = await call({ email: 'men@ex.com', plano: 'mensal' });
ok(r.s === 200 && r.j.url && r.j.plano === 'mensal' && r.j.valor === 12.9, 'plano mensal abre checkout');
ok(last().auto_recurring.frequency === 1 && last().auto_recurring.frequency_type === 'months' && last().auto_recurring.transaction_amount === 12.9 && /Mensal/.test(last().reason), 'mensal: R$ 12,90 a cada 1 mês no Mercado Pago');
r = await call({ email: 'anu@ex.com', plano: 'anual' });
ok(r.s === 200 && r.j.plano === 'anual' && r.j.valor === 99.9, 'plano anual abre checkout');
ok(last().auto_recurring.frequency === 12 && last().auto_recurring.frequency_type === 'months' && last().auto_recurring.transaction_amount === 99.9 && /Anual/.test(last().reason), 'anual: R$ 99,90 de uma vez, a cada 12 meses (nunca 12 × 8,33)');
r = await call({ email: 'sem@ex.com' }); ok(r.s === 200 && last().auto_recurring.transaction_amount === 12.9, 'sem plano informado: mensal');
let n0 = preN; r = await call({ email: 'x@ex.com', plano: 'vitalicio' }); ok(r.s === 400 && r.j.error === 'plano' && preN === n0, 'plano inventado: recusado, nada criado no Mercado Pago');
r = await call({ email: 'x@ex.com', plano: 'anual', valor: 1, transaction_amount: 1 }); ok(last().auto_recurring.transaction_amount === 99.9, 'valor vindo do navegador é ignorado (o servidor define o preço)');

// 3. Mercado Pago gravou outro valor: cancela e não deixa pagar
MPAMOUNT = 1; puts = [];
r = await call({ email: 'div@ex.com', plano: 'mensal' });
ok(!r.j.url && r.j.error === 'mp' && puts.some(([id, b]) => id === 'P' + preN && b.status === 'cancelled'), 'valor divergente no Mercado Pago: checkout cancelado, sem link de pagamento');
MPAMOUNT = null;

// 4. Checkout aberto e não pago: o novo cancela o antigo (evita pagar dois)
r = await call({ email: 'troca@ex.com', plano: 'mensal' }); const old = 'P' + preN; puts = [];
r = await call({ email: 'troca@ex.com', plano: 'anual' });
ok(r.s === 200 && puts.some(([id, b]) => id === old && b.status === 'cancelled'), 'checkout antigo não pago é cancelado ao abrir outro');
ok(T.subscriptions.find((s) => s.email === 'troca@ex.com').preapproval_id === 'P' + preN, 'assinatura aponta para o checkout novo');

// 5. Fundador (R$ 9,99) com assinatura ativa: não abre outra, nada muda no contrato dele
pre.set('PF', { id: 'PF', status: 'authorized', external_reference: 'uf', payer_email: 'fund@ex.com', next_payment_date: iso(Date.now() + 20 * D), auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: 9.99 } });
T.subscriptions.push({ email: 'fund@ex.com', user_id: 'uf', preapproval_id: 'PF', status: 'authorized', until: iso(Date.now() + 23 * D) });
AUTH.tokF = { id: 'uf', email: 'fund@ex.com', created_at: '2026-11-01' };
n0 = preN; puts = [];
r = await call({ plano: 'mensal' }, 'tokF');
ok(r.s === 409 && r.j.error === 'assinante' && preN === n0 && !puts.length, 'fundador logado não cria assinatura nova (sem cobrança duplicada)');
await lib.syncPreapproval(env, 'PF');
const f = T.subscriptions.find((s) => s.email === 'fund@ex.com');
ok(f.status === 'authorized' && f.preapproval_id === 'PF' && pre.get('PF').auto_recurring.transaction_amount === 9.99 && !puts.length, 'sincronizar o fundador mantém R$ 9,99 e não altera nada no Mercado Pago');
ok(!fs.readFileSync(R + '/_lib.js', 'utf8').match(/transaction_amount\s*:\s*(PRICE|PLANOS)[^}]*method:\s*'PUT'/) && !/auto_recurring[^\n]*PUT|PUT[^\n]*auto_recurring/.test(fs.readFileSync(R + '/api/subscribe.js', 'utf8') + fs.readFileSync(R + '/_lib.js', 'utf8')), 'nenhum código muda o valor de uma assinatura existente');

// 6. Anual aprovado: acesso por 12 meses (+3 dias de folga)
const pa = [...pre.values()].find((p) => p.payer_email === 'anu@ex.com'); pa.status = 'authorized'; pa.next_payment_date = iso(Date.now() + 365 * D);
mails = []; await lib.syncPreapproval(env, pa.id);
const sa = T.subscriptions.find((s) => s.email === 'anu@ex.com');
ok(sa.status === 'authorized' && Math.abs(new Date(sa.until) - (Date.now() + 368 * D)) < 60e3, 'anual aprovado: acesso até a próxima cobrança anual + 3 dias');
ok(T.events.some((e) => e.kind === 'assinatura_nova' && /plano anual, R\$ 99,90 por ano/.test(e.detail)), 'aviso ao dono diz o plano e o valor');
// aviso atrasado de outra assinatura (cancelada) da mesma pessoa não derruba a atual
pre.set('PX', { id: 'PX', status: 'cancelled', external_reference: 'anu@ex.com', payer_email: 'anu@ex.com', auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: 12.9 } });
await lib.syncPreapproval(env, 'PX');
ok(T.subscriptions.find((s) => s.email === 'anu@ex.com').status === 'authorized' && T.subscriptions.find((s) => s.email === 'anu@ex.com').preapproval_id === pa.id, 'aviso atrasado de outra assinatura cancelada não derruba o acesso');
// duas assinaturas autorizadas ao mesmo tempo: avisa o dono
pre.set('PY', { id: 'PY', status: 'authorized', external_reference: 'anu@ex.com', payer_email: 'anu@ex.com', next_payment_date: iso(Date.now() + 30 * D), auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: 12.9 } });
await lib.syncPreapproval(env, 'PY');
ok(T.events.some((e) => e.kind === 'assinatura_trocada' && /anu@ex.com/.test(e.detail)) && pre.get(pa.id).status === 'cancelled', 'duas assinaturas ativas: a anterior é cancelada sozinha (sem cobrança dupla) e o dono é avisado');
ok(new Date(T.subscriptions.find((s) => s.email === 'anu@ex.com').until) >= Date.now() + 367 * D, 'o acesso já pago do anual não encolhe');

// 7. Cancelamento: acesso continua até o fim do período pago
const pm = [...pre.values()].find((p) => p.payer_email === 'men@ex.com'); pm.status = 'authorized'; pm.next_payment_date = iso(Date.now() + 30 * D);
await lib.syncPreapproval(env, pm.id); const until1 = T.subscriptions.find((s) => s.email === 'men@ex.com').until;
pm.status = 'cancelled'; await lib.syncPreapproval(env, pm.id);
const sm = T.subscriptions.find((s) => s.email === 'men@ex.com');
ok(sm.status === 'cancelled' && sm.until === until1 && lib.subActive(sm), 'cancelado: acesso continua até o fim do período pago');

// 8. Webhook: cobranças aprovada (anual), recusada e pendente
const hreq = (q) => new Request('https://site.test/api/mp-webhook?' + q, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({}) });
AP.a1 = { preapproval_id: pa.id, transaction_amount: 99.9, payment: { status: 'approved' } };
let wr = await hook.onRequestPost({ request: hreq('type=subscription_authorized_payment&data.id=a1'), env });
ok(T.events.some((e) => e.kind === 'cobranca_paga' && /99,90 \(plano anual, vale 12 meses\)/.test(e.detail)), 'webhook: pagamento anual aprovado identificado como anual');
AP.a2 = { preapproval_id: pa.id, transaction_amount: 99.9, payment: { status: 'rejected', status_detail: 'cc_rejected_insufficient_amount' } };
await hook.onRequestPost({ request: hreq('type=subscription_authorized_payment&data.id=a2'), env });
ok(T.events.some((e) => e.kind === 'cobranca_recusada' && /plano anual/.test(e.detail)), 'webhook: recusa avisada com o plano');
const nEv = T.events.length;
await hook.onRequestPost({ request: hreq('type=subscription_authorized_payment&data.id=a2'), env });
ok(T.events.length === nEv, 'webhook repetido não avisa duas vezes');
AP.a3 = { preapproval_id: pa.id, transaction_amount: 99.9, payment: { status: 'pending' } };
const r3 = await hook.onRequestPost({ request: hreq('type=subscription_authorized_payment&data.id=a3'), env });
ok(r3.status === 200 && T.subscriptions.find((s) => s.email === 'anu@ex.com').status === 'authorized', 'webhook: pagamento pendente não derruba nem libera nada além do que o Mercado Pago diz');

// 9. Painel: anual conta como pagante por 12 meses; MRR pelo valor mensal equivalente
const now = Date.now();
const pay = (id, email, t, amount) => ({ id, kind: 'assinatura', email, preapproval_id: 'P-' + email, status: 'approved', amount, fee: 0, net: amount, refunded: 0, date_created: iso(t), date_approved: iso(t), date_updated: iso(t) });
const B = N.base({ now, pays: [pay('1', 'fund@x', now - 10 * D, 9.99), pay('2', 'men@x', now - 5 * D, 12.9), pay('3', 'anu@x', now - 200 * D, 99.9)],
  subs: ['fund@x', 'men@x', 'anu@x'].map((e) => ({ email: e, status: 'authorized', until: iso(now + 20 * D) })) });
ok(N.payingAt(B, now).size === 3, 'anual pago há 200 dias continua pagante (33 dias valem só para o mensal)');
ok(Math.abs(N.mrrDe(B, N.payingNow(B)) - 31.21) < 0.011, 'MRR = 9,99 + 12,90 + 99,90 ÷ 12');
const K = N.overview(B, N.period('30', now));
ok(K.mrr.mix && K.mrr.mix.fundador === 1 && K.mrr.mix.mensal === 1 && K.mrr.mix.anual === 1 && Math.abs(K.arr.v - K.mrr.v * 12) < 0.02, 'Visão geral: mistura de planos e ARR = MRR × 12');
const fl = N.flow(B, now - 30 * D, now + 1);
ok(fl.assMes === 2 && fl.cobrancas === 2, 'ARPU: cada cobrança mensal = 1 assinante-mês (o anual de 200 dias atrás fica fora da janela)');
const B2 = N.base({ now, pays: [pay('9', 'a@y', now - 3 * D, 99.9)], subs: [] });
ok(N.flow(B2, now - 30 * D, now + 1).assMes === 12, 'cobrança anual = 12 assinantes-mês');
ok(N.payingAt(B2, now + 360 * D).size === 1 && N.payingAt(B2, now + 370 * D).size === 0, 'anual cobre 12 meses + 3 dias de folga, e não mais');

// 10. Telas e textos: o que aparece é o que se cobra
const H = fs.readFileSync(P + '/index.html', 'utf8'), A = fs.readFileSync(P + '/app.js', 'utf8'), TM = fs.readFileSync(P + '/termos.html', 'utf8');
ok(/value="anual" checked/.test(H) && H.indexOf('value="anual"') < H.indexOf('value="mensal"') && /an\.checked = true; mostraPlano\(\)/.test(A) && /<b>R\$ 12,90<\/b>\/mês/.test(H) && /<b>8,33<\/b>\/mês/.test(H) && /total R\$(&nbsp;| )99,90\/ano/.test(H) && /à vista, 1 vez por ano/.test(H) && /Economize 35%/.test(H) && H.indexOf('class="curnote curtop"') < H.indexOf('id="apoioT"'), 'janela de assinatura: anual primeiro e marcado ao abrir, mensal 12,90/mês, anual em destaque R$ 8,33/mês com R$ 99,90 por ano à vista (10/12/2026), economia de 35% e aviso da curadoria no topo');
ok(!/R\$ 9,99|fundador/i.test(H) && !/R\$ 9,99/.test(A.replace(/fundador: \{ nota:[^\n]*/, '').replace(/^const FUND_HTML = [^\n]*/m, '')), 'preço antigo só aparece no plano de fundador (escondido, só para fundadores na migração)');
ok(/R\$ 99,90 cobrados de uma vez agora e renovados a cada 12 meses · não é parcelado/.test(A) && /body\.plano = planoEscolhido\(\)/.test(A), 'anual explica que é cobrado de uma vez (não parcelado) e o plano escolhido vai ao servidor');
ok(/R\$ 12,90 cobrados todo mês/.test(TM) && /R\$ 99,90 cobrados de uma vez/.test(TM) && /não é parcelado/.test(TM) && !/Assinantes fundadores/.test(TM) && !/Indicações compradas antes/.test(TM), 'Termos: dois planos e anual de uma vez (sem os itens de fundadores e de indicações compradas antes, a pedido do André)');
ok(/R\$ 12,90 por mês/.test(FDC_TEXT) && /R\$ 99,90 por ano, cobrado DE UMA VEZ/.test(FDC_TEXT) && /R\$ 8,33 por mês/.test(FDC_TEXT) && /R\$ 54,90/.test(FDC_TEXT) && !/9,99/.test(FDC_TEXT) && /Não fale de planos, preços ou ofertas de fundador/.test(FDC_TEXT), 'chat explica os dois planos oficiais e não fala de fundador (11/12/2026)');

ok(/<div class="subwho" id="subMp" hidden>/.test(H) && /id="mpOutro"[^>]*>💡 Sua conta do Mercado Pago usa outro e-mail\? Informe aqui/.test(H) && /\$\('mpOutro'\)\.addEventListener\('click'/.test(A), 'e-mail do Mercado Pago recolhido atrás de "usa outro e-mail?"');
ok(!/Renovação automática mensal/.test(H) && /todo mês no plano Mensal; a cada 12 meses no Anual/.test(H), 'texto legal da janela vale para os dois planos');
ok(/<p class="apbt">O que você desbloqueia<\/p>/.test(H) && /class="aptrust"/.test(H) && /7 dias para<br>desistir/.test(H) && /class="shine"/.test(H) && /prefers-reduced-motion:reduce\)\{\.apoio \.aph::after,\.apoio #subBtn \.shine\{animation:none\}/.test(H), 'janela redesenhada: benefícios, garantias abaixo do botão e animações desligadas para quem pede menos movimento');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
