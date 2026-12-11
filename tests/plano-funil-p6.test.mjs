// 11/12/2026 (André, depois da crítica): cota mensal do assinante (+10 créditos do chat a cada mês de assinatura ativa).
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const L = await import(ROOT + 'functions/_lib.js'), C = await import(ROOT + 'functions/_creditos.js');
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 's', ADMIN_EMAIL: 'dono@ex.com' };
let calls = [], ativo = true;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), b = init.body ? JSON.parse(init.body) : null;
  const J = (x) => new Response(JSON.stringify(x), { status: 200 });
  if (u.pathname.startsWith('/rest/v1/rpc/')) { calls.push([u.pathname.split('/').pop(), b]); return J(u.pathname.endsWith('grant_credits') ? 20 : false); }
  if (u.pathname.endsWith('/subscriptions')) return J(ativo ? [{ email: 'a@ex.com', until: '2099-01-01T00:00:00Z', status: 'authorized' }] : []);
  if (u.pathname.endsWith('/chat_credits')) return J([{ balance: 20 }]);
  return J([]);
};
ok(L.CHAT_MENSAL === 10 && C.REWARDS.MENSAL === 10, '+10 créditos por mês de assinatura');
ok(L.mesSP(Date.parse('2027-01-01T02:00:00Z')) === '2026-12' && L.mesSP(Date.parse('2027-01-01T04:00:00Z')) === '2027-01', 'mês contado no horário de Brasília');
await L.chatStatus(env, { email: 'a@ex.com' });
const g = calls.find(([fn, b]) => fn === 'grant_credits' && b.p_kind === 'mensal');
ok(g && g[1].p_key === 'mensal:' + L.mesSP() && g[1].p_qty === 10, 'assinante: crédito do mês com chave única por mês (não repete no mesmo mês)');
calls = []; await L.chatStatus(env, { email: 'dono@ex.com' });
ok(!calls.some(([fn, b]) => fn === 'grant_credits' && b.p_kind === 'mensal'), 'o dono não recebe (chat sem limite)');
calls = []; ativo = false; await L.chatStatus(env, { email: 'b@ex.com' });
ok(!calls.some(([fn]) => fn === 'grant_credits'), 'quem não assina não recebe');
ok(C.PUBLIC_RULES.some((r) => r.k === 'mensal' && r.v === 10), 'regra pública na carteira');
ok(/chatStatus\(env, user\); await checkRewards/.test(fs.readFileSync(ROOT + 'functions/api/carteira.js', 'utf8')), 'também entra ao abrir a carteira');
const H = fs.readFileSync(ROOT + 'public/index.html', 'utf8'), T = fs.readFileSync(ROOT + 'public/termos.html', 'utf8'), F = fs.readFileSync(ROOT + 'functions/_fdc.js', 'utf8');
ok(/\+ 10 todo mês para conversar com o curador/.test(H) && /10 a cada mês de assinatura ativa/.test(T) && /Créditos do mês: \+\$\{REWARDS\.MENSAL\}/.test(F), 'planos, Termos e chat explicam a cota mensal');
ok(!/pagamento é no Pix/.test(F) && /no cartão de crédito, pelo Mercado Pago \(não há Pix\)/.test(F), 'o chat não diz mais que a compra de créditos é no Pix');
console.log(f ? `\n${f} falha(s)` : '\nTudo certo.');
process.exit(f ? 1 : 0);
