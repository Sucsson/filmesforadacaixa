// Etapa 8, Fase 1: correções da auditoria dos indicadores (contas do dono fora, conversão na mesma população, recortes de Leads).
import fs from 'fs';
const F = new URL('../functions', import.meta.url).pathname;
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_KEY: 's', ADMIN_EMAIL: 'dono@site.test' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, init = {}) => { const u = new URL(url);
  if (u.pathname === '/auth/v1/user') return J({ id: 'd', email: 'dono@site.test' });
  if (u.pathname === '/rest/v1/subscriptions') return J([{ email: 'dono@site.test', status: 'authorized', until: '2099-01-01' }, { email: 'ana@ex.com', status: 'authorized', until: '2099-01-01' }]);
  throw new Error(url); };
const E = await import(F + '/api/admin/subs.js');
const r = await (await E.onRequestGet({ request: new Request('https://x/api/admin/subs', { headers: { authorization: 'Bearer t' } }), env })).json();
ok(r.find((x) => x.email === 'dono@site.test').owner === true && !r.find((x) => x.email === 'ana@ex.com').owner, 'assinaturas do dono vêm marcadas (owner) e as dos outros não');
const ADM = fs.readFileSync(new URL('../public/admin.html', import.meta.url), 'utf8');
ok(/new Date\(x\.until\) > now && !x\.owner\)/.test(ADM), 'pagantes, cortesias e MRR sem as contas do dono');
ok(/conv = L\.length \? \(L\.filter\(\(x\) => x\.sub && x\.sub\.active && x\.sub\.status !== 'manual'\)\.length \/ L\.length\)/.test(ADM), 'conversão: cadastros pagantes ÷ cadastros (mesma lista)');
ok(/filtros:<\/span>\$\{segB\('unc', 'Não confirmaram'\)\}/.test(ADM) && /não somam/.test(ADM), 'Leads: "Não confirmaram" aparece como recorte, não como grupo que soma');
ok(fs.existsSync(new URL('../docs/auditoria-painel.md', import.meta.url)) && fs.existsSync(new URL('../docs/painel-inteligencia.md', import.meta.url)), 'relatório da Fase 1 e especificação no repositório');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
