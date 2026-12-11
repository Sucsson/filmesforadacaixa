// Ciclo 3 (11/12/2026): funil por conta com "Tela da assinatura aberta" e "Primeiro uso como assinante".
// "uso" (assinante usou um recurso) e "assinar" guardam o e-mail conferido pelo servidor; nada vem do navegador.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const F = ROOT + '/functions';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ADMIN_EMAIL: 'dono@site.test' };
const tokens = { tSub: 'sub@ex.com', tDono: 'dono@site.test' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
let ROWS = [], LINKS = 0;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.pathname === '/auth/v1/user') { const e = tokens[((init.headers || {}).authorization || '').slice(7)]; return e ? J({ id: 'id-' + e, email: e }) : J({}, 401); }
  if (u.pathname === '/rest/v1/metrics') { ROWS.push(JSON.parse(init.body)[0]); return new Response(null, { status: 201 }); }
  if (u.pathname === '/rest/v1/user_origin' || u.pathname === '/rest/v1/visitors') { LINKS++; return J([]); }
  return J([]);
};
const SID = 'abcdefghij0123456789';
const tr = await import(F + '/api/track.js');
const post = (b, tok) => tr.onRequestPost({ request: new Request('https://site.test/api/track', { method: 'POST', body: JSON.stringify(b), headers: { 'user-agent': 'Mozilla/5.0', ...(tok ? { authorization: 'Bearer ' + tok } : {}) } }), env });
await post({ sid: SID, k: 'uso' }); ok(ROWS.length === 0, 'uso sem login não é gravado');
await post({ sid: SID, k: 'uso' }, 'tSub'); ok(ROWS.at(-1).kind === 'uso' && ROWS.at(-1).email === 'sub@ex.com', 'uso com login guarda o e-mail do servidor');
await post({ sid: SID, k: 'uso', email: 'outro@x.com' }); ok(ROWS.length === 1, 'navegador não consegue mandar e-mail no uso');
await post({ sid: SID, k: 'assinar' }); ok(ROWS.at(-1).kind === 'assinar' && !ROWS.at(-1).email, 'tela da assinatura sem login continua contando (sem e-mail)');
LINKS = 0; await post({ sid: SID, k: 'assinar' }, 'tSub'); ok(ROWS.at(-1).email === 'sub@ex.com' && LINKS === 0, 'tela da assinatura com login guarda o e-mail (sem religar a origem)');
await post({ sid: SID, k: 'uso' }, 'tDono'); ok(ROWS.at(-1).email === 'dono@site.test', 'dono gravado com o e-mail de dono (fica de fora das métricas)');

// ---------- funil ----------
const N = await import(F + '/_negocio.js');
const now = Date.parse('2026-12-20T12:00:00-03:00'), D = 864e5, iso = (t) => new Date(t).toISOString();
const users = ['a', 'b', 'c'].map((x) => ({ email: x + '@x.com', created_at: iso(now - 10 * D) }));
const picks = ['a', 'b'].flatMap((x) => [1, 2, 3].map((i) => ({ email: x + '@x.com', source: 'trilha', created_at: iso(now - (10 - i) * D) })));
// a: indicações → tela → checkout → pagou → usou · b: indicações → tela e parou · c: só se cadastrou
const pays = [{ id: '1', kind: 'assinatura', email: 'a@x.com', status: 'approved', amount: 12.9, fee: 0.6, date_created: iso(now - 5 * D), date_approved: iso(now - 5 * D), preapproval_id: 'P-a' }];
const subs = [{ email: 'a@x.com', status: 'authorized', until: iso(now + 25 * D), preapproval_id: 'P-a' }];
const hist = [{ email: 'a@x.com', status_to: 'pending', source: 'checkout', created_at: iso(now - 5.5 * D) }, { email: 'a@x.com', status_to: 'authorized', source: 'mp', created_at: iso(now - 5 * D) }];
const marcas = [{ email: 'a@x.com', kind: 'assinar', created_at: iso(now - 6 * D) }, { email: 'b@x.com', kind: 'assinar', created_at: iso(now - 6 * D) },
  { email: 'a@x.com', kind: 'uso', created_at: iso(now - 9 * D) }, { email: 'a@x.com', kind: 'uso', created_at: iso(now - 4 * D) }];
const B = N.base({ now, users, subs, hist, pays, picks, marcas });
const FN = N.funil(B, N.period('30', now), [{ k: 'assinar', s: 0, n: 5 }], []);
ok(FN.etapas.length === 12 && FN.etapas[7] === 'Tela da assinatura aberta' && FN.etapas[11] === 'Primeiro uso como assinante', '12 etapas, com tela da assinatura e 1º uso');
ok(FN.contas.join() === '3,2,2,2,2,2,1,1,1,1', 'contas em cada etapa (cadastro → 1º uso)');
ok(FN.analises.telaAssinatura === 2 && FN.analises.usaram === 1 && FN.analises.semUso === 0, 'análises: abriram a tela, usaram como assinantes');
ok(FN.navegadores.assinar === 5, 'tela da assinatura também por navegador');
const M = N.marcos(B, 'a@x.com', users[0] ? Date.parse(users[0].created_at) : 0);
ok(M[9] === now - 4 * D, '1º uso conta só depois da ativação (o uso de antes, como conta grátis, não vale)');
// assinou sem ter aberto a tela com login (ex.: antes de 11/12): a tela é preenchida pelo checkout
const B2 = N.base({ now, users, subs, hist, pays, picks, marcas: [] });
const M2 = N.marcos(B2, 'a@x.com', now - 10 * D);
ok(M2[5] != null && M2[5] === M2[6] && M2[9] == null, 'sem registro da tela, o checkout preenche a etapa; sem uso, o 1º uso fica vazio');
// dados: a leitura inclui os eventos com e-mail
const src = fs.readFileSync(F + '/_negocio_dados.js', 'utf8');
ok(/metrics\?select=email,kind,created_at&kind=in\.\(assinar,uso\)&email=not\.is\.null/.test(src) && /marcas: marcas\.filter\(ok\)/.test(src), 'painel lê tela da assinatura e uso por conta (sem o dono)');
const A = fs.readFileSync(ROOT + '/public/app.js', 'utf8');
ok(/const TRACK_AUTH = new Set\(\['ativo', 'uso', 'assinar'\]\)/.test(A) && /if \(USO_K\.has\(k\) && !\(k === 'sorteio' && s !== 1\) && SESSION && FULL\(\)\) track\('uso'\); \} catch/.test(A) && /if \(FULL\(\)\) track\('uso'\);\n    const r = await api\('\/api\/chat'/.test(A), 'site manda uso nas ações de assinante e no chat');
console.log(`\n${pass} ok, ${fail} falharam`); process.exit(fail ? 1 : 0);
