// Ciclo 3 (11/12/2026): "Indique um amigo" no Perfil do assinante e lembrete depois de compartilhar.
// Mesmas regras e valor da carteira; ?so=ref devolve link, recompensa e quantos amigos já assinaram (só assinante).
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ADMIN_EMAIL: 'dono@site.test', SITE_URL: 'https://site.test' };
const tokens = { tSub: 'sub@ex.com', tFree: 'free@ex.com' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
let PATCHES = 0;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (m === 'PATCH') PATCHES++;
  if (u.pathname === '/auth/v1/user') { const e = tokens[((init.headers || {}).authorization || '').slice(7)]; return e ? J({ id: 'id-' + e, email: e }) : J({}, 401); }
  if (u.pathname === '/rest/v1/subscriptions') return J(u.search.includes('sub%40ex.com') || u.search.includes('sub@ex.com') ? [{ email: 'sub@ex.com', status: 'authorized', until: new Date(Date.now() + 9e8).toISOString() }] : []);
  if (u.pathname === '/rest/v1/ref_codes') return J([{ email: 'sub@ex.com', code: 'abc123' }]);
  if (u.pathname === '/rest/v1/referrals') return J(u.search.includes('status=eq.recompensada') ? [{ status: 'recompensada' }, { status: 'recompensada' }] : []);
  return J([]);
};
const C = await import(ROOT + '/functions/api/carteira.js');
const { REWARDS } = await import(ROOT + '/functions/_creditos.js');
const get = (tok) => C.onRequestGet({ request: new Request('https://site.test/api/carteira?so=ref', { headers: tok ? { authorization: 'Bearer ' + tok } : {} }), env }).then((r) => r.json());
const js = await get('tSub');
ok(js.ref && /\/\?ref=/.test(js.ref.link) && js.ref.reward === REWARDS.REFERRAL && js.ref.amigos === 2, 'assinante recebe link, recompensa (da regra) e amigos que assinaram');
ok(PATCHES === 0, 'não marca avisos como vistos');
ok((await get('tFree')).ref === null, 'conta grátis não recebe link');
const A = fs.readFileSync(ROOT + '/public/app.js', 'utf8');
ok(/const PFIND = \(\) => \(FULL\(\) && !ME\.admin \?/.test(A) && (A.match(/PFIND\(\); pfIndFill\(\);/g) || []).length === 2 && /\+ PFIND\(\); pfIndFill\(\); return;/.test(A), 'quadro no Perfil só para assinante (com e sem perfil montado)');
ok(/Seu link de indicação foi junto\. Se um amigo assinar por ele, você ganha \+\$\{REFI\.reward\} créditos\./.test(A), 'lembrete depois de compartilhar pelo celular');
ok(/o seu link de indicação foi copiado/.test(A), 'lembrete no computador');
ok(!/vagas|últimas|só hoje|corra/i.test(A.slice(A.indexOf('const PFIND'), A.indexOf('const PFIND') + 1200)), 'sem escassez artificial');
console.log(`\n${pass} ok, ${fail} falharam`); process.exit(fail ? 1 : 0);
