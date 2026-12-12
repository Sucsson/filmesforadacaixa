// Testes da Etapa 3B: carteira unificada com histórico, recompensas (presente, primeira resenha, amigo que assina,
// marco sigiloso de HYPAR), indicação de amigos, fim da compra de créditos e controles do dono.
// Supabase, Mercado Pago e Anthropic simulados. As funções SQL (supabase/etapa3.sql) são imitadas aqui;
// o SQL em si foi testado num Postgres de verdade (saldo = soma do histórico, recompensa não repete).
const R = new URL('../functions', import.meta.url).pathname;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ANTHROPIC_API_KEY: 'ak', MP_ACCESS_TOKEN: 'mp', ADMIN_EMAIL: 'dono@site.test', SITE_URL: 'https://site.test' };
const T = { subscriptions: [], chat_credits: [], credit_ledger: [], ref_codes: [], referrals: [], posts: [], events: [], chat_messages: [], chat_usage: [], chat_feedback: [], profiles: [], sub_claims: [] };
const MENSAL = []; const NOW = Date.now(), DAY = 864e5, iso = (ms) => new Date(ms).toISOString();
const users = { tS: { email: 'sub@ex.com', created_at: iso(NOW - 90 * DAY) }, tF: { email: 'free@ex.com', created_at: iso(NOW - 3600e3) }, tO: { email: 'velho@ex.com', created_at: iso(NOW - 60 * DAY) }, tD: { email: 'dono@site.test', created_at: iso(NOW - 400 * DAY) }, tN: { email: 'novo@ex.com', created_at: iso(NOW - 600e3) } };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'on_conflict', 'order', 'limit'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const cmp = (a, b) => (typeof a === 'number' ? a - Number(b) : String(a) < b ? -1 : String(a) > b ? 1 : 0);
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : op === 'gte' ? cmp(row[k], v) >= 0 : op === 'lte' ? cmp(row[k], v) <= 0 : op === 'gt' ? cmp(row[k], v) > 0 : true);
let nid = 1;
const bal = (e) => (T.chat_credits.find((r) => r.email === e) || {}).balance || 0;
const addBal = (e, q) => { let c = T.chat_credits.find((r) => r.email === e); if (!c) T.chat_credits.push(c = { email: e, balance: 0, gift_given: false }); c.balance += q; return c.balance; };
const ledger = (e, delta, kind, key = null, note = null, seen = true) => T.credit_ledger.push({ id: nid++, email: e, delta, kind, key, note, seen, created_at: new Date().toISOString() });
const MPP = {}; // pagamentos de assinatura simulados
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/user') { const x = users[(init.headers.authorization || '').slice(7)]; return x ? J({ id: 'id-' + x.email, ...x }) : J({}, 401); }
  if (u.host === 'sb.test' && u.pathname.startsWith('/rest/v1/rpc/')) {
    const fn = u.pathname.split('/').pop(), e = body.p_email;
    if (fn === 'grant_credits' && body.p_kind === 'mensal') { MENSAL.push(body); return J(-1); } // créditos do mês: conferidos à parte (teste em plano-funil-p6)
    if (fn === 'grant_credits') { if (T.credit_ledger.some((r) => r.email === e && r.key === body.p_key)) return J(-1); ledger(e, body.p_qty, body.p_kind, body.p_key, body.p_note, body.p_seen); return J(addBal(e, body.p_qty)); }
    if (fn === 'add_chat_credits') { ledger(e, body.p_qty, body.p_kind || 'estorno', null, body.p_note || null); return J(addBal(e, body.p_qty)); }
    if (fn === 'use_chat_credit') { if (bal(e) <= 0) return J(-1); ledger(e, -1, 'chat'); return J(addBal(e, -1)); }
    if (fn === 'give_chat_gift') { const c = T.chat_credits.find((r) => r.email === e); if (c && c.gift_given) return J(false); addBal(e, body.p_qty); T.chat_credits.find((r) => r.email === e).gift_given = true; ledger(e, body.p_qty, 'presente', 'presente_assinante'); return J(true); }
  }
  if (u.host === 'sb.test' && u.pathname.startsWith('/rest/v1/')) {
    const t = u.pathname.slice(9); const f = parse(u.search.slice(1)); T[t] ||= [];
    if (m === 'GET') { let rows = T[t].filter((r) => match(r, f)); if (u.searchParams.get('limit')) rows = rows.slice(0, +u.searchParams.get('limit')); return J(rows); }
    if (m === 'POST') { const rows = Array.isArray(body) ? body : [body];
      for (const r of rows) {
        const k = u.searchParams.get('on_conflict'); const ex = k && T[t].find((x) => x[k] === r[k]);
        if (t === 'referrals' && T[t].some((x) => x.friend_email === r.friend_email)) return J({ message: 'duplicate key' }, 409);
        if (t === 'ref_codes' && T[t].some((x) => x.email === r.email || x.code === r.code)) return J({ message: 'duplicate key' }, 409);
        if (ex) Object.assign(ex, r); else T[t].push({ id: nid++, created_at: new Date().toISOString(), ...(t === 'referrals' ? { status: 'pendente' } : {}), ...r });
      } return J(rows); }
    if (m === 'PATCH') { const rows = T[t].filter((r) => match(r, f)); rows.forEach((r) => Object.assign(r, body)); return J(rows); }
    if (m === 'DELETE') { T[t] = T[t].filter((r) => !match(r, f)); return J([]); }
  }
  if (u.host === 'api.mercadopago.com') {
    if (u.pathname.startsWith('/authorized_payments/')) return J(MPP[u.pathname.split('/').pop()]);
    if (u.pathname.startsWith('/preapproval/')) { const id = u.pathname.split('/').pop(); return J({ id, status: 'authorized', next_payment_date: iso(NOW + 30 * DAY), external_reference: (T.subscriptions.find((s) => s.preapproval_id === id) || {}).email || '' }); }
    if (u.pathname === '/preapproval' && m === 'POST') return J({ id: 'pre-' + nid++, init_point: 'https://mp.test/checkout' });
  }
  if (u.host === 'api.anthropic.com') return J({ content: [{ type: 'text', text: 'Ok.\nTIPO: fdc\nFILMES: nenhum' }], usage: {} });
  if (u.host === 'api.resend.com') return J({ id: 'm' });
  throw new Error('fetch não simulado: ' + m + ' ' + url);
};
const carteira = await import(R + '/api/carteira.js'), webhook = await import(R + '/api/mp-webhook.js'), giros = await import(R + '/api/giros.js');
const subscribe = await import(R + '/api/subscribe.js'), admin = await import(R + '/api/admin/creditos.js'), config = await import(R + '/api/config.js'), chat = await import(R + '/api/chat.js');
const { REWARDS, PUBLIC_RULES, bindReferral } = await import(R + '/_creditos.js');
const { FDC_TEXT } = await import(R + '/_fdc.js');
const req = (body, tok, m = 'POST', url = 'https://site.test/x') => new Request(url, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, ...(m !== 'GET' ? { body: JSON.stringify(body) } : {}) });
const call = async (mod, body, tok, m = 'POST', url) => { const r = await mod['onRequest' + (m === 'POST' ? 'Post' : 'Get')]({ request: req(body, tok, m, url), env }); return { s: r.status, j: await r.json() }; };
let pass = 0, fail = 0; const ok = (c, name) => { if (c) { pass++; console.log('✅', name); } else { fail++; console.log('❌', name); } };
const sumLedger = (e) => T.credit_ledger.filter((r) => r.email === e).reduce((a, r) => a + r.delta, 0);
const active = (email, pre) => T.subscriptions.push({ email, status: 'authorized', until: iso(NOW + 20 * DAY), preapproval_id: pre || 'pre-' + email });

// 1. Valores aprovados pelo André
ok(REWARDS.GIFT === 0 && REWARDS.ANUAL === 5 && REWARDS.MENSAL === 3 && REWARDS.REVIEW === 0 && REWARDS.REFERRAL === 10 && REWARDS.FIRST_REVIEW === 2 && REWARDS.FIRST_REVIEW_LINHAS === 7 && REWARDS.HYPE_MILESTONE === 3 && REWARDS.HYPE_AT === 10, 'valores (12/12/2026): sem presente, Anual +5, mês 3, só a 1ª resenha de 7+ linhas +2, amigo 10, 10 HYPAR = 3');
const pub = JSON.stringify(PUBLIC_RULES) + FDC_TEXT + JSON.stringify((await call(config, null, null, 'GET')).j);
ok(!/HYPAR[^.]*\+?\s*3 crédit|alcan[çc]ar? 10|hype_milestone|HYPE_AT|hypar10/i.test(pub) && !/"hype/i.test(pub), 'recompensa por HYPAR não aparece em regras públicas, base do chat nem /api/config');
ok(!/R\$ 1,99|50 perguntas/.test(FDC_TEXT) && /5 créditos por R\$ 9,90 ou 10 créditos por R\$ 12,90/.test(FDC_TEXT), "base do chat: só os pacotes atuais (09/12/2026), nada dos pacotes antigos");

// 2. Pacotes antigos (por quantidade) não existem mais: só os pacotes atuais (tests/venda-creditos.test.mjs)
let r = await call(giros, { kind: 'chat', qty: 5 }, 'tS');
ok(r.s === 400 || r.s === 410, 'compra no formato antigo (por quantidade) é recusada');

// 3. Saldo antigo preservado e carteira de quem não é assinante
T.chat_credits.push({ email: 'free@ex.com', balance: 4, gift_given: false }); ledger('free@ex.com', 4, 'saldo_anterior', 'saldo_anterior');
T.posts.push({ id: 900, email: 'free@ex.com', kind: 'review', status: 'ok', hypes: 12, film: 'Pi (1998)', created_at: iso(NOW - 5 * DAY) });
r = await call(carteira, null, 'tF', 'GET');
ok(r.s === 200 && r.j.sub === false && r.j.balance === 4 && r.j.ref === null && r.j.history[0].kind === 'saldo_anterior', 'não assinante: vê saldo antigo, sem link de indicação');
ok(bal('free@ex.com') === 4, 'não assinante não ganha recompensas (resenha e HYPAR ignorados)');

// 4. Assinante: presente, primeira resenha só depois de 24 h, sem repetir
active('sub@ex.com');
await call(chat, null, 'tS', 'GET'); // abre o chat: presente de assinante
ok(!(bal('sub@ex.com') > 0) && !T.credit_ledger.some((x) => x.email === 'sub@ex.com' && x.kind === 'presente'), 'sem presente ao assinar (12/12/2026)');
T.posts.push({ id: 1, email: 'sub@ex.com', kind: 'review', status: 'ok', hypes: 0, film: 'O Lagosta (2015)', created_at: iso(NOW - 2 * 3600e3) });
r = await call(carteira, null, 'tS', 'GET');
ok(!(bal('sub@ex.com') > 0), 'resenha com menos de 24 h ainda não rende crédito');
T.posts[1].created_at = iso(NOW - 25 * 3600e3);
T.posts.push({ id: 2, email: 'sub@ex.com', kind: 'review', status: 'ok', hypes: 0, film: 'Pi (1998)', body: 'Um filme sobre números que vira um pesadelo em preto e branco. '.repeat(7), created_at: iso(NOW - 30 * 3600e3) });
r = await call(carteira, null, 'tS', 'GET');
ok(bal('sub@ex.com') === 2 && r.j.notices.length === 1 && r.j.notices.some((n) => /primeira resenha/i.test(n.note) && /Pi \(1998\)/.test(n.note)), 'só a primeira resenha com 7+ linhas rende +2 (a curta não conta; 12/12/2026)');
r = await call(carteira, null, 'tS', 'GET');
ok(bal('sub@ex.com') === 2 && r.j.notices.length === 0, 'resenha já paga não rende de novo; aviso aparece uma vez só');
T.posts.push({ id: 3, email: 'sub@ex.com', kind: 'review', status: 'hidden', hypes: 0, film: 'X', created_at: iso(NOW - 40 * 3600e3) });

// 5. Marco sigiloso de HYPAR: só quem ganha é avisado
T.posts[1].hypes = 9; await call(carteira, null, 'tS', 'GET');
ok(bal('sub@ex.com') === 2, '9 HYPAR: nada');
T.posts[1].hypes = 10; r = await call(carteira, null, 'tS', 'GET');
ok(bal('sub@ex.com') === 5 && r.j.notices.some((n) => /alcançou 10 HYPAR/.test(n.note)), 'resenha com 10 HYPAR: +3 e aviso só para o autor');
T.posts[1].hypes = 30; await call(carteira, null, 'tS', 'GET');
ok(bal('sub@ex.com') === 5, 'mais HYPAR na mesma resenha não rende de novo');
ok(!JSON.stringify(r.j.rules).includes('HYPAR'), 'carteira não lista a recompensa de HYPAR em "como ganhar"');

// 6. Link de indicação
r = await call(carteira, null, 'tS', 'GET');
const code = r.j.ref.code;
ok(/^[a-z0-9]{8}$/.test(code) && r.j.ref.link === 'https://site.test/?ref=' + code && r.j.ref.reward === 10, 'assinante recebe link individual');
r = await call(carteira, null, 'tS', 'GET');
ok(r.j.ref.code === code && T.ref_codes.length === 1, 'o link é sempre o mesmo');

// 7. Regras da indicação
r = await call(carteira, { action: 'ref', code }, 'tS');
ok(r.s === 409 && r.j.error === 'proprio', 'não dá para indicar a si mesmo');
r = await call(carteira, { action: 'ref', code }, 'tO');
ok(r.s === 409 && r.j.error === 'conta_antiga', 'conta antiga não pode ser indicada depois');
active('jaassinou@ex.com'); ok((await bindReferral(env, 'jaassinou@ex.com', code)).error === 'ja_assinou', 'quem já assinou não conta como indicação');
r = await call(carteira, { action: 'ref', code: 'zzzzzzzz' }, 'tN'); ok(r.s === 409 && r.j.error === 'codigo', 'código inexistente recusado');
r = await call(carteira, { action: 'ref', code }, 'tN');
ok(r.s === 200 && T.referrals.length === 1 && T.referrals[0].referrer_email === 'sub@ex.com', 'conta nova pelo link: indicação registrada como pendente');
r = await call(carteira, { action: 'ref', code }, 'tN'); ok(r.s === 409 && r.j.error === 'ja_indicado', 'mesmo amigo não é indicado duas vezes');
ok(bal('sub@ex.com') === 5, 'só cadastro (ou uso de indicação) não rende crédito');

// 8. Amigo assina sem login pelo link (ref vai junto no /api/subscribe)
r = await call(subscribe, { email: 'visita@ex.com', ref: code }, null);
ok(r.j.url && T.referrals.some((x) => x.friend_email === 'visita@ex.com' && x.status === 'pendente'), 'assinatura sem login pelo link registra a indicação');

// 9. Pagamento confirmado: +10 para quem indicou, uma vez
T.subscriptions.push({ email: 'novo@ex.com', status: 'authorized', until: iso(NOW + 30 * DAY), preapproval_id: 'pre-novo' });
MPP['111'] = { preapproval_id: 'pre-novo', payment: { status: 'rejected' } };
await webhook.onRequestPost({ request: req({ type: 'subscription_authorized_payment', data: { id: '111' } }, null), env });
ok(bal('sub@ex.com') === 5, 'cobrança recusada não rende crédito');
MPP['112'] = { preapproval_id: 'pre-novo', payment: { status: 'approved' }, transaction_amount: 9.99 };
await webhook.onRequestPost({ request: req({ type: 'subscription_authorized_payment', data: { id: '112' } }, null), env });
ok(bal('sub@ex.com') === 15 && T.referrals.find((x) => x.friend_email === 'novo@ex.com').status === 'recompensada', 'pagamento confirmado do amigo: +10 para quem indicou');
MPP['113'] = { preapproval_id: 'pre-novo', payment: { status: 'approved' } };
await webhook.onRequestPost({ request: req({ type: 'subscription_authorized_payment', data: { id: '113' } }, null), env });
await webhook.onRequestPost({ request: req({ type: 'subscription_authorized_payment', data: { id: '112' } }, null), env });
ok(bal('sub@ex.com') === 15, 'renovações e avisos repetidos não pagam de novo');
r = await call(carteira, null, 'tS', 'GET');
ok(r.j.ref.friends.some((f) => f.status === 'recompensada' && f.who === 'no***@ex.com') && !JSON.stringify(r.j).includes('novo@ex.com'), 'carteira mostra o amigo com e-mail mascarado');

// 10. Quem indicou não é mais assinante quando o amigo paga: recusada
T.ref_codes.push({ email: 'ex@ex.com', code: 'excode12' }); T.referrals.push({ friend_email: 'amiga@ex.com', referrer_email: 'ex@ex.com', status: 'pendente', created_at: iso(NOW) });
T.subscriptions.push({ email: 'amiga@ex.com', status: 'authorized', until: iso(NOW + 30 * DAY), preapproval_id: 'pre-amiga' });
MPP['120'] = { preapproval_id: 'pre-amiga', payment: { status: 'approved' } };
await webhook.onRequestPost({ request: req({ type: 'subscription_authorized_payment', data: { id: '120' } }, null), env });
ok(bal('ex@ex.com') === 0 && T.referrals.find((x) => x.friend_email === 'amiga@ex.com').status === 'recusada', 'crédito de indicação só para quem é assinante');

// 11. Consumo, devolução e consistência do histórico
const before = bal('sub@ex.com');
await call(chat, { messages: [{ role: 'user', content: 'Como funciona o HYPAR?' }] }, 'tS'); // dúvida do FDC: desconta e devolve
ok(bal('sub@ex.com') === before, 'dúvida sobre o FDC: crédito devolvido');
r = await call(carteira, null, 'tS', 'GET');
ok(sumLedger('sub@ex.com') === bal('sub@ex.com') && r.j.balance === bal('sub@ex.com'), 'saldo = soma do histórico (auditável)');
ok(r.j.earned === 15 && r.j.spent === 0, 'ganhos e usados corretos (devolução não conta como uso)');
['sub@ex.com', 'sub@ex.com'].forEach(() => ledger('sub@ex.com', -1, 'chat')); T.chat_credits.find((x) => x.email === 'sub@ex.com').balance -= 2;
r = await call(carteira, null, 'tS', 'GET');
const chatRow = r.j.history.find((h) => h.kind === 'chat');
ok(r.j.spent === 2 && chatRow && chatRow.delta === -2 && /mensagens/.test(chatRow.note), 'consumo do chat agrupado por dia no histórico');
ok(r.j.history.every((h) => h.label && h.at), 'cada movimentação tem motivo e data');

// 12. Carteira só da própria pessoa
r = await call(carteira, null, 'tF', 'GET'); ok(r.j.balance === 4 && !JSON.stringify(r.j).includes('sub@ex.com'), 'cada um só vê a própria carteira');
r = await call(carteira, null, null, 'GET'); ok(r.s === 401, 'carteira exige login');

// 13. Painel do dono
r = await call(admin, null, 'tS', 'GET'); ok(r.s === 403, 'métricas de créditos só para o dono');
r = await call(admin, null, 'tD', 'GET');
ok(r.s === 200 && r.j.granted.indicacao === 10 && r.j.granted.resenha === 2 && r.j.granted.hypar === 3 && r.j.spent === 2 && r.j.referrals.length >= 3, 'painel: concedidos por origem, consumidos e indicações');
T.referrals.push({ friend_email: 'p@ex.com', referrer_email: 'sub@ex.com', status: 'pendente', created_at: iso(NOW) });
r = await call(admin, { action: 'aprovar', friend: 'p@ex.com' }, 'tD');
ok(r.j.ok && bal('sub@ex.com') === 13 + 10, 'dono aprova indicação pendente: créditos entram');
r = await call(admin, { action: 'aprovar', friend: 'p@ex.com' }, 'tD'); ok(r.s === 409, 'indicação decidida não é aprovada de novo');

// 14. Chat explica as regras reais e enxerga a carteira da pessoa
let LASTSYS = ''; const of = globalThis.fetch; globalThis.fetch = async (u, i) => { if (String(u).includes('anthropic')) LASTSYS = JSON.parse(i.body).system.map((b) => b.text).join('\n'); return of(u, i); };
await call(chat, { messages: [{ role: 'user', content: 'quantos amigos meus já assinaram?' }] }, 'tS');
ok(LASTSYS.includes('+10 créditos') && LASTSYS.includes('Amigos indicados: ') && /assinaram e renderam créditos/.test(LASTSYS), 'chat recebe as regras e a situação das indicações da pessoa');
globalThis.fetch = of;

console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
