// Segunda camada do Painel (passkey + códigos de reserva). WebAuthn simulado com chaves reais (WebCrypto), banco simulado.
import fs from 'fs';
const R = new URL('../functions', import.meta.url).pathname;
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc-secreta', ADMIN_EMAIL: 'dono@site.test', RESEND_API_KEY: 're', SITE_URL: 'https://site.test' };
const T = { admin_passkeys: [], admin_backup_codes: [], events: [] };
const jwt = (sid) => 'h.' + Buffer.from(JSON.stringify({ sub: 'u', session_id: sid })).toString('base64url') + '.s';
const TOK = { D: jwt('sessao-1'), D2: jwt('sessao-2'), X: jwt('sessao-x') };
const USERS = { [TOK.D]: { id: 'ud', email: 'dono@site.test' }, [TOK.D2]: { id: 'ud', email: 'dono@site.test' }, [TOK.X]: { id: 'ux', email: 'outro@ex.com' } };
const parse = (q) => { const f = []; for (const [k, v] of new URLSearchParams(q)) { if (['select', 'on_conflict', 'order', 'limit'].includes(k)) continue; const i = v.indexOf('.'); f.push([k, v.slice(0, i), v.slice(i + 1)]); } return f; };
const match = (row, f) => f.every(([k, op, v]) => op === 'eq' ? String(row[k]) === v : op === 'neq' ? String(row[k]) !== v : op === 'gte' ? String(row[k]) >= v : op === 'gt' ? String(row[k]) > v : op === 'is' ? (v === 'null' ? row[k] == null : true) : true);
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
let SQL_OK = true;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  if (u.host === 'sb.test' && u.pathname.startsWith('/rest/v1/')) {
    const t = u.pathname.slice(9); const f = parse(u.search.slice(1));
    if (!SQL_OK && t.startsWith('admin_')) return J({ message: 'relation does not exist' }, 404);
    T[t] ||= [];
    if (m === 'GET') return J(T[t].filter((r) => match(r, f)));
    if (m === 'POST') { const out = body.map((r) => ({ created_at: new Date().toISOString(), ...r })); T[t].push(...out); return J(out, 201); }
    if (m === 'PATCH') { const rows = T[t].filter((r) => match(r, f)); rows.forEach((r) => Object.assign(r, body)); return J(rows); }
    if (m === 'DELETE') { T[t] = T[t].filter((r) => !match(r, f)); return J([]); }
  }
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/user') { const usr = USERS[(init.headers.authorization || '').slice(7)]; return usr ? J(usr) : J({}, 401); }
  if (u.host === 'api.resend.com') return J({ id: 'm' });
  throw new Error('fetch não simulado: ' + m + ' ' + url);
};
const F = await import(R + '/_painel2fa.js');
const route = await import(R + '/api/painel-2fa.js'), mw = await import(R + '/api/admin/_middleware.js');
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const ORIGIN = 'https://site.test', RP = 'site.test';
const req = (method, body, tok = TOK.D, ficha, url = ORIGIN + '/api/painel-2fa') => new Request(url, { method, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok, ...(ficha ? { 'x-painel': ficha } : {}) }, body: body ? JSON.stringify(body) : undefined });
const post = async (body, ficha, tok) => { const r = await route.onRequestPost({ request: req('POST', body, tok, ficha), env }); return { s: r.status, j: await r.json() }; };
const get = async (ficha, tok) => { const r = await route.onRequestGet({ request: req('GET', null, tok, ficha), env }); return { s: r.status, j: await r.json() }; };
const viaMw = async (ficha, e = env, tok = TOK.D) => { let passou = false; const r = await mw.onRequest({ request: req('GET', null, tok, ficha, ORIGIN + '/api/admin/subs'), env: e, next: async () => { passou = true; return new Response('ok'); } }); return { passou, s: r.status }; };
const enc = new TextEncoder(), b64u = F.b64u;
const sha = async (u8) => new Uint8Array(await crypto.subtle.digest('SHA-256', u8));
const authData = async (flags, count, rp = RP) => { const h = await sha(enc.encode(rp)); const a = new Uint8Array(37); a.set(h, 0); a[32] = flags; a[33] = (count >>> 24) & 255; a[34] = (count >>> 16) & 255; a[35] = (count >>> 8) & 255; a[36] = count & 255; return a; };
const cdj = (type, challenge, origin = ORIGIN) => enc.encode(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
// assinatura ECDSA crua (r||s) → DER, como o navegador entrega
const rawToDer = (raw) => { const int = (b) => { let i = 0; while (i < b.length - 1 && b[i] === 0) i++; let v = b.slice(i); if (v[0] & 0x80) v = Uint8Array.of(0, ...v); return Uint8Array.of(0x02, v.length, ...v); }; const r = int(raw.slice(0, 32)), s = int(raw.slice(32)); return Uint8Array.of(0x30, r.length + s.length, ...r, ...s); };
const ec = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const ecSpki = b64u(new Uint8Array(await crypto.subtle.exportKey('spki', ec.publicKey)));
const CRED = b64u(crypto.getRandomValues(new Uint8Array(16)));
async function assinaEntrada(op, { flags = 0x05, count = 1, origin = ORIGIN, key = ec.privateKey, rsa = false, mexe = false } = {}) {
  const ad = await authData(flags, count); const c = cdj('webauthn.get', op.challenge, origin);
  const data = new Uint8Array([...ad, ...(await sha(c))]);
  let sig = new Uint8Array(await crypto.subtle.sign(rsa ? { name: 'RSASSA-PKCS1-v1_5' } : { name: 'ECDSA', hash: 'SHA-256' }, key, data));
  if (!rsa) sig = rawToDer(sig); if (mexe) sig[sig.length - 1] ^= 1;
  return { authenticatorData: b64u(ad), clientDataJSON: b64u(c), signature: b64u(sig) };
}

// 1. Antes do SQL e antes da 1ª passkey: Painel funciona como antes
SQL_OK = false; let r = await get(); ok(r.j.sql === false && r.j.protegido === false, 'sem o SQL: situação "sql: false" e Painel sem bloqueio');
ok((await viaMw()).passou, 'sem o SQL: rotas do Painel seguem funcionando');
SQL_OK = true; F.limpaCache();
r = await get(); ok(r.j.sql && !r.j.protegido, 'SQL rodado, sem passkey: ainda não protegido');
ok((await viaMw()).passou, 'sem passkey cadastrada: rotas do Painel seguem funcionando (convite no Painel)');
r = await get(null, TOK.X); ok(r.s === 403, 'quem não é dono não vê nada');
r = await post({ acao: 'cadastro-opcoes' }, null, TOK.X); ok(r.s === 403, 'quem não é dono não cadastra passkey');

// 2. Cadastro da 1ª passkey
r = await post({ acao: 'cadastro-opcoes' });
ok(r.j.opcoes && r.j.opcoes.rp.id === RP && r.j.opcoes.authenticatorSelection.userVerification === 'required' && r.j.opcoes.pubKeyCredParams.some((p) => p.alg === -7), 'opções de cadastro: rpId do site, verificação do usuário obrigatória, ES256/RS256');
let op = r.j.opcoes, ficha = r.j.ficha;
r = await post({ acao: 'cadastro', ficha, id: CRED, clientDataJSON: b64u(cdj('webauthn.create', op.challenge, 'https://evil.test')), publicKey: ecSpki, alg: -7 });
ok(r.s === 400 && T.admin_passkeys.length === 0, 'cadastro vindo de outro site (origem diferente): recusado');
r = await post({ acao: 'cadastro', ficha, id: CRED, clientDataJSON: b64u(cdj('webauthn.create', 'outro-desafio')), publicKey: ecSpki, alg: -7 });
ok(r.s === 400, 'cadastro com desafio trocado: recusado');
r = await post({ acao: 'cadastro', ficha, id: CRED, nome: 'Computador', clientDataJSON: b64u(cdj('webauthn.create', op.challenge)), publicKey: ecSpki, alg: -7, authenticatorData: b64u(await authData(0x45, 0)) });
ok(r.j.ok && r.j.ficha && r.j.codigos.length === 8 && T.admin_passkeys.length === 1 && T.admin_backup_codes.length === 8, '1ª passkey cadastrada: ficha do Painel + 8 códigos de reserva');
ok(T.admin_backup_codes.every((c) => !r.j.codigos.some((k) => c.hash.includes(k.replace('-', '')))), 'banco guarda só o hash dos códigos de reserva');
const CODIGOS = r.j.codigos, FICHA1 = r.j.ficha;

// 3. Agora protegido
F.limpaCache();
let m = await viaMw(); ok(!m.passou && m.s === 401, 'com passkey cadastrada: rota do Painel sem a ficha é recusada (401)');
ok((await viaMw(FICHA1)).passou, 'com a ficha do Painel: rota liberada');
ok(!(await viaMw(FICHA1.slice(0, -2) + (FICHA1.slice(-2) === 'aa' ? 'bb' : 'aa'))).passou, 'ficha adulterada: recusada');
ok(!(await viaMw(FICHA1, env, TOK.D2)).passou, 'saiu e entrou de novo (outra sessão de login): a ficha antiga não vale, pede a passkey de novo');
const falsa = b64u(enc.encode(JSON.stringify({ t: 'painel', exp: Date.now() + 9e9 }))) + '.' + '0'.repeat(64);
ok(!(await viaMw(falsa)).passou, 'ficha inventada (sem a chave do servidor): recusada');
ok((await viaMw(null, env, TOK.X)).passou, 'quem não é dono segue para a rota (que responde 403)');
ok((await viaMw(null, { ...env, PAINEL_2FA_DESLIGADO: '1' })).passou, 'último recurso: PAINEL_2FA_DESLIGADO = 1 no Cloudflare libera o Painel');
r = await post({ acao: 'cadastro-opcoes' }); ok(r.s === 401, 'cadastrar outra passkey exige já ter passado pela segunda camada');

// 4. Entrada com passkey
r = await post({ acao: 'entrada-opcoes' }); op = r.j.opcoes; ficha = r.j.ficha;
ok(op.rpId === RP && op.allowCredentials[0].id === CRED && op.userVerification === 'required', 'opções de entrada com a passkey cadastrada');
r = await post({ acao: 'entrada', ficha, id: CRED, ...(await assinaEntrada(op)) });
ok(r.j.ok && r.j.ficha && (await viaMw(r.j.ficha)).passou, 'passkey certa: entra e recebe ficha que libera o Painel');
ok(T.admin_passkeys[0].sign_count === 1 && T.admin_passkeys[0].last_used_at, 'contador e último uso atualizados');
r = await post({ acao: 'entrada-opcoes' }); op = r.j.opcoes; ficha = r.j.ficha;
r = await post({ acao: 'entrada', ficha, id: CRED, ...(await assinaEntrada(op, { count: 1 })) }); ok(r.s === 401, 'contador repetido (passkey clonada): recusado');
r = await post({ acao: 'entrada', ficha, id: CRED, ...(await assinaEntrada(op, { count: 5, mexe: true })) }); ok(r.s === 401, 'assinatura adulterada: recusada');
r = await post({ acao: 'entrada', ficha, id: CRED, ...(await assinaEntrada(op, { count: 6, flags: 0x01 })) }); ok(r.s === 401, 'sem verificação do usuário (digital/PIN): recusado');
r = await post({ acao: 'entrada', ficha, id: CRED, ...(await assinaEntrada(op, { count: 7, origin: 'https://evil.test' })) }); ok(r.s === 401, 'origem de outro site: recusada');
const outra = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
r = await post({ acao: 'entrada', ficha, id: CRED, ...(await assinaEntrada(op, { count: 8, key: outra.privateKey })) }); ok(r.s === 401, 'outra chave (não cadastrada): recusada');

// 5. Bloqueio depois de 5 erros (já houve 5 acima)
r = await post({ acao: 'entrada', ficha, id: CRED, ...(await assinaEntrada(op, { count: 9 })) });
ok(r.s === 429 && r.j.error === 'bloqueado', '5 tentativas erradas: bloqueio de 15 minutos, mesmo com a passkey certa');
ok(T.events.some((e) => e.kind === 'painel_2fa_bloqueio'), 'dono avisado por e-mail do bloqueio');
T.events = T.events.filter((e) => e.kind !== 'painel_2fa_falha'); // passa o tempo

// 6. Códigos de reserva
r = await post({ acao: 'reserva', codigo: CODIGOS[0].toLowerCase() }); ok(r.j.ok && r.j.ficha, 'código de reserva (até em minúsculas) entra');
r = await post({ acao: 'reserva', codigo: CODIGOS[0] }); ok(r.s === 401, 'código de reserva já usado: recusado');
r = await post({ acao: 'reserva', codigo: 'AAAAA-BBBBB' }); ok(r.s === 401, 'código inventado: recusado');
const F2 = (await post({ acao: 'reserva', codigo: CODIGOS[1] })).j.ficha;
r = await get(F2); ok(r.j.protegido && r.j.sessao && r.j.passkeys.length === 1 && r.j.reservas === 6, 'situação com ficha: lista de passkeys e reservas restantes');

// 7. Segunda passkey (RSA, como o Windows Hello) e remoção
const rsa = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const CRED2 = b64u(crypto.getRandomValues(new Uint8Array(16)));
r = await post({ acao: 'cadastro-opcoes' }, F2); op = r.j.opcoes; ficha = r.j.ficha;
ok(op.excludeCredentials.length === 1, 'cadastro da 2ª passkey evita duplicar a do mesmo aparelho');
r = await post({ acao: 'cadastro', ficha, id: CRED2, nome: 'Windows', clientDataJSON: b64u(cdj('webauthn.create', op.challenge)), publicKey: b64u(new Uint8Array(await crypto.subtle.exportKey('spki', rsa.publicKey))), alg: -257 }, F2);
ok(r.j.ok && !r.j.codigos && T.admin_passkeys.length === 2, '2ª passkey (RS256) cadastrada, sem gerar códigos novos');
r = await post({ acao: 'entrada-opcoes' }); op = r.j.opcoes; ficha = r.j.ficha;
r = await post({ acao: 'entrada', ficha, id: CRED2, ...(await assinaEntrada(op, { rsa: true, key: rsa.privateKey, count: 0 })) }); ok(r.j.ok, 'entrada com a passkey RS256');
r = await post({ acao: 'novos-codigos' }, F2); ok(r.j.codigos.length === 8 && T.admin_backup_codes.length === 8 && T.admin_backup_codes.every((c) => !c.used_at), 'gerar novos códigos apaga os antigos');
r = await post({ acao: 'remover', id: CRED2 }, F2); ok(r.j.ok && T.admin_passkeys.length === 1, 'remover uma passkey');
r = await post({ acao: 'remover', id: CRED }, F2); ok(r.s === 400 && T.admin_passkeys.length === 1, 'a última passkey não pode ser removida');
r = await post({ acao: 'remover', id: CRED }); ok(r.s === 401, 'remover sem ficha: recusado');

// 8. Tela
const A = fs.readFileSync(new URL('../public/admin.html', import.meta.url), 'utf8');
ok(/if \(P2ST\.j\.protegido && !P2ST\.j\.sessao\) \{ P2\.clear\(\); await p2trava\(\); \}/.test(A) && A.indexOf('await p2trava()') < A.lastIndexOf('\nload();'), 'Painel pede a passkey antes de carregar os dados');
ok(/'pcf:painel2fa'/.test(fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8')) && /H\['x-painel'\] = t/.test(A) && /j\.error === '2fa'/.test(A) && /id="seguranca"/.test(A) && /Proteger o Painel com passkey/.test(A) && /PAINEL_2FA_DESLIGADO/.test(A), 'ficha em todas as chamadas, volta à trava quando vence, seção 🔐 Segurança com convite e último recurso');
ok(/id="painelSair"[^>]*>🚪 Sair</.test(A) && /'pcf:painel2fa', 'fdc:me'[^\n]*\n\s*try \{ await sb\.auth\.signOut\(\{ scope: 'local' \}\)/.test(A) && /location\.replace\('\/'\)/.test(A), 'botão Sair no Painel: apaga a liberação da passkey, encerra a sessão e volta ao site');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
