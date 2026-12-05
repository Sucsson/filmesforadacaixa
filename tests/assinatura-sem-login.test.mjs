// Testes de segurança da assinatura sem login, com Supabase, Mercado Pago e Resend simulados.
const R = new URL('../functions', import.meta.url).pathname;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', MP_ACCESS_TOKEN: 'mp', RESEND_API_KEY: 're', SITE_URL: 'https://site.test', ADMIN_EMAIL: 'dono@site.test' };
const T = { subscriptions: [], sub_claims: [], events: [] };
const users = new Map(); // email -> user
const sessions = new Map(); // token -> {uid, sid}
let pre = new Map(), preN = 0, mails = [], uidN = 0, revoked = [];
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'on_conflict', 'order', 'limit'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : op === 'gt' ? String(row[k]) > v : op === 'is' ? (v === 'null' ? row[k] == null : true) : true);
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.host === 'sb.test' && u.pathname.startsWith('/rest/v1/')) {
    const t = u.pathname.slice(9); const f = parse(u.search.slice(1)); T[t] ||= [];
    if (m === 'GET') return J(T[t].filter((r) => match(r, f)));
    if (m === 'POST') { for (const r of body) { if (u.searchParams.get('on_conflict')) { const k = u.searchParams.get('on_conflict'); const ex = T[t].find((x) => x[k] === r[k]); if (ex) { Object.assign(ex, r); continue; } } T[t].push({ created_at: new Date().toISOString(), ...r }); } return J(body); }
    if (m === 'PATCH') { const rows = T[t].filter((r) => match(r, f)); rows.forEach((r) => Object.assign(r, body)); return J(rows); }
    if (m === 'DELETE') { T[t] = T[t].filter((r) => !match(r, f)); return J([]); }
  }
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/user') { const s = sessions.get((init.headers.authorization || '').slice(7)); if (!s) return J({}, 401); const usr = [...users.values()].find((x) => x.id === s.uid); return J({ id: usr.id, email: usr.email, created_at: usr.created_at }); }
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/logout') { const s = sessions.get((init.headers.authorization || '').slice(7)); revoked.push(['others', s.uid, s.sid]); for (const [k, x] of sessions) if (x.uid === s.uid && x.sid !== s.sid) sessions.delete(k); return new Response(null, { status: 204 }); }
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/admin/generate_link') { const usr = users.get(body.email); if (!usr) return J({ msg: 'User not found' }, 404); usr.otp = 'h' + Math.random(); return J({ properties: { hashed_token: usr.otp, verification_type: 'magiclink', action_link: 'https://sb.test/verify?t=' + usr.otp }, user: { id: usr.id, last_sign_in_at: usr.last_sign_in_at || null } }); }
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/admin/users' && m === 'POST') { if (!users.has(body.email)) users.set(body.email, { id: 'u' + (++uidN), email: body.email, app_metadata: {}, created_at: new Date().toISOString() }); return J(users.get(body.email)); }
  if (u.host === 'sb.test' && u.pathname.startsWith('/auth/v1/admin/users/')) { const id = u.pathname.split('/').pop(); const usr = [...users.values()].find((x) => x.id === id); if (!usr) return J({}, 404); if (m === 'PUT') { for (const [k, v] of Object.entries(body.app_metadata || {})) { if (v === null) delete usr.app_metadata[k]; else usr.app_metadata[k] = v; } } return J(usr); }
  if (u.host === 'api.mercadopago.com') {
    if (u.pathname === '/preapproval' && m === 'POST') { const id = 'P' + (++preN); pre.set(id, { id, status: 'pending', external_reference: body.external_reference, payer_email: body.payer_email, init_point: 'https://mp.test/' + id, auto_recurring: body.auto_recurring }); return J(pre.get(id)); }
    if (u.pathname.startsWith('/preapproval/')) { const p = pre.get(u.pathname.split('/').pop()); return p ? J(p) : J({}, 404); }
  }
  if (u.host === 'api.resend.com') { mails.push(body); return J({ id: 'm' }); }
  throw new Error('fetch não simulado: ' + m + ' ' + url);
};
// Simula o navegador: verifyOtp consome o código e cria uma sessão
const verifyOtp = (email, hash) => { const usr = users.get(email); if (!usr || usr.otp !== hash) return null; usr.otp = null; usr.last_sign_in_at = new Date().toISOString(); const tok = 't' + Math.random(); sessions.set(tok, { uid: usr.id, sid: 's' + Math.random() }); return tok; };
const emailLogin = (email) => { const usr = users.get(email); usr.last_sign_in_at = new Date().toISOString(); const tok = 't' + Math.random(); sessions.set(tok, { uid: usr.id, sid: 's' + Math.random() }); return tok; };
const lib = await import(R + '/_lib.js');
const sub = await import(R + '/api/subscribe.js'), claim = await import(R + '/api/claim.js'), verify = await import(R + '/api/claim-verify.js');
const req = (body, tok) => new Request('https://site.test/x', { method: 'POST', headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body) });
const call = async (mod, body, tok) => { const r = await mod.onRequestPost({ request: req(body, tok), env }); return { s: r.status, j: await r.json() }; };
const approve = (id) => { const p = pre.get(id); p.status = 'authorized'; p.next_payment_date = new Date(Date.now() + 30 * 864e5).toISOString(); p.date_created = new Date().toISOString(); };
let pass = 0, fail = 0; const ok = (c, name) => { if (c) { pass++; console.log('✅', name); } else { fail++; console.log('❌', name); } };

// 1. Fluxo feliz: visitante novo
let r = await call(sub, { email: 'Nova@Ex.com', marketing: true });
ok(r.s === 200 && r.j.url && r.j.claim, 'visitante vai direto ao checkout, sem login');
ok(!T.sub_claims.some((c) => c.token_hash === r.j.claim), 'banco guarda só o hash do código, nunca o código');
const c1 = r.j.claim, p1 = [...pre.keys()].pop();
r = await call(claim, { claim: c1 }); ok(r.j.status === 'pendente', 'antes do pagamento aprovado: pendente, sem conta e sem entrada');
ok(!users.has('nova@ex.com'), 'nenhuma conta é criada antes do pagamento');
approve(p1);
r = await call(claim, { claim: c1 }); ok(r.j.status === 'ok' && r.j.token_hash, 'pagamento aprovado: devolve código de entrada');
const t1 = verifyOtp('nova@ex.com', r.j.token_hash); ok(!!t1, 'navegador entra na conta com o código');
ok(lib.subActive(await lib.getSub(env, 'nova@ex.com')), 'acesso ao acervo liberado na hora');
ok(users.get('nova@ex.com').app_metadata.claim_unverified === true, 'conta marcada como e-mail não confirmado');
ok(mails.some((m) => m.to[0] === 'nova@ex.com' && /\?v=/.test(m.html)), 'e-mail de confirmação enviado com código');
// 2. Replay
r = await call(claim, { claim: c1 }); ok(r.j.status === 'usado' && !r.j.token_hash, 'replay do mesmo código: recusado');
ok(verifyOtp('nova@ex.com', 'h-velho') === null, 'código de entrada antigo não funciona');
// 3. Código inválido/forjado
r = await call(claim, { claim: 'x'.repeat(43) }); ok(r.s === 404, 'código inventado: 404');
r = await call(claim, { claim: 'curto' }); ok(r.s === 400, 'código malformado: 400');
// 4. Corrida: duas abas com o mesmo código ao mesmo tempo
r = await call(sub, { email: 'corrida@ex.com' }); const c2 = r.j.claim; approve([...pre.keys()].pop());
const [a, b] = await Promise.all([call(claim, { claim: c2 }), call(claim, { claim: c2 })]);
ok([a, b].filter((x) => x.j.status === 'ok').length <= 1, 'duas abas ao mesmo tempo: no máximo uma entrada');
// 5. Takeover: conta existente
users.set('antiga@ex.com', { id: 'u' + (++uidN), email: 'antiga@ex.com', app_metadata: {}, last_sign_in_at: '2026-01-01', created_at: '2026-01-01' });
r = await call(sub, { email: 'antiga@ex.com' }); approve([...pre.keys()].pop());
const before = mails.length; r = await call(claim, { claim: r.j.claim });
ok(r.j.status === 'email' && !r.j.token_hash, 'e-mail de conta existente: NÃO entra, manda link por e-mail');
ok(mails.length > before && mails[mails.length - 1].to[0] === 'antiga@ex.com', 'link vai para a dona do e-mail');
// 6. Takeover: e-mail de assinante ativo
r = await call(sub, { email: 'nova@ex.com' }); ok(r.s === 409, 'e-mail com assinatura ativa: visitante não cria outra');
// 7. E-mail do dono
r = await call(sub, { email: 'dono@site.test' }); approve([...pre.keys()].pop()); r = await call(claim, { claim: r.j.claim });
ok(r.j.status === 'email' && !r.j.token_hash, 'e-mail do dono do site nunca entra automaticamente');
// 8. Takeover de e-mail nunca usado: atacante paga, depois a dona entra pelo e-mail
r = await call(sub, { email: 'vitima@ex.com' }); const cv = r.j.claim; approve([...pre.keys()].pop());
r = await call(claim, { claim: cv }); const tAtk = verifyOtp('vitima@ex.com', r.j.token_hash); ok(!!tAtk, '(cenário) atacante entrou numa conta nova com o e-mail de outra pessoa');
const nonce = decodeURIComponent(mails.filter((m) => m.to[0] === 'vitima@ex.com').pop().html.match(/\?v=([^"&]+)/)[1]);
r = await call(verify, { v: 'errado' }, tAtk); ok(r.s === 403, 'atacante não consegue confirmar o e-mail sem o código do e-mail');
ok(users.get('vitima@ex.com').app_metadata.claim_unverified, 'marca continua até a dona confirmar');
const tVit = emailLogin('vitima@ex.com');
r = await call(verify, { v: nonce }, tVit); ok(r.j.ok && !sessions.has(tAtk) && sessions.has(tVit), 'dona confirma pelo e-mail: sessão do atacante derrubada');
ok(!users.get('vitima@ex.com').app_metadata.claim_unverified, 'marca removida após confirmação');
// 9. Exposição de terceiros
r = await call(claim, { claim: c1 }); ok(!JSON.stringify(r.j).includes('@'), 'código usado não revela e-mail');
// 10. Abandono e limite
for (let i = 0; i < 5; i++) await call(sub, { email: 'spam@ex.com' });
r = await call(sub, { email: 'spam@ex.com' }); ok(r.s === 429, 'mais de 5 checkouts por hora para o mesmo e-mail: bloqueado');
ok(!lib.subActive(await lib.getSub(env, 'spam@ex.com')), 'checkouts abandonados não liberam acesso');
// 11. Expiração
r = await call(sub, { email: 'velho@ex.com' }); const cOld = r.j.claim; approve([...pre.keys()].pop());
T.sub_claims.find((c) => c.email === 'velho@ex.com').created_at = new Date(Date.now() - 8 * 864e5).toISOString();
r = await call(claim, { claim: cOld }); ok(r.j.status === 'expirado' && !r.j.token_hash, 'código com mais de 7 dias: expirado');
// 12. Webhook antes do retorno (corrida)
r = await call(sub, { email: 'webhook@ex.com' }); const cw = r.j.claim; const pw = [...pre.keys()].pop(); approve(pw);
await lib.syncPreapproval(env, pw);
const welcomes = mails.filter((m) => m.to[0] === 'webhook@ex.com').length;
r = await call(claim, { claim: cw }); ok(r.j.status === 'ok', 'webhook chegou antes: retorno ainda entra normalmente');
ok(mails.filter((m) => m.to[0] === 'webhook@ex.com').length - welcomes === 1, 'retorno não repete o e-mail de boas-vindas da assinatura, só manda a confirmação');
// 13. Código de outra assinatura
r = await call(sub, { email: 'mista@ex.com' }); const cm = r.j.claim; // pendente
T.subscriptions.find((s) => s.email === 'mista@ex.com').until = new Date(Date.now() + 864e5).toISOString(); T.subscriptions.find((s) => s.email === 'mista@ex.com').preapproval_id = 'OUTRA';
r = await call(claim, { claim: cm }); ok(r.j.status === 'pendente', 'código só vale para a assinatura que ele criou');
console.log(`\n${pass} passaram, ${fail} falharam`);
