// Proteção de custo da IA (08/12/2026): teto diário, limite total da conta grátis e Meu Perfil grátis 1x por dia.
import fs from 'fs';
import { test } from 'node:test'; import assert from 'node:assert';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, ''), F = ROOT + '/functions';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const T = await import(F + '/_teto_ia.js');
const n0 = Date.parse('2026-12-08T02:30:00Z'); // 23:30 do dia 07 em Brasília
ok(new Date(T.inicioDiaBR(n0)).toISOString() === '2026-12-07T03:00:00.000Z' && new Date(T.inicioDiaBR(Date.parse('2026-12-08T03:10:00Z'))).toISOString() === '2026-12-08T03:00:00.000Z', 'dia contado em Brasília (vira à meia-noite)');
ok(T.TETO.PADRAO_USD === 1 && T.TETO.GRATIS_TOTAL === 20 && T.TETO.PERFIL_GRATIS_DIA === 1, 'valores combinados: US$ 1/dia, 20 mensagens grátis, 1 perfil grátis por dia');
// banco simulado
let USAGE = [], EVENTS = [], CFG = null;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  const J = (b) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
  if (u.pathname.endsWith('/site_config')) { if (m === 'POST') { CFG = JSON.parse(init.body)[0].value; return J([]); } return J(CFG ? [{ value: CFG }] : []); }
  if (u.pathname.endsWith('/chat_usage')) return J(USAGE);
  if (u.pathname.endsWith('/events')) { if (m === 'POST') { EVENTS.push(...JSON.parse(init.body)); return J([]); } return J(u.searchParams.get('kind') === 'eq.teto_ia' ? EVENTS.filter((e) => e.kind === 'teto_ia') : []); }
  return J([]);
};
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'k' };
USAGE = [{ in_tokens: 1000, cache_read: 0, cache_write: 60000, out_tokens: 300 }]; // ~US$ 0,008
let v = await T.tetoDoDia(env, Date.now());
ok(!v.atingido && v.teto === 1 && v.gasto > 0.007 && v.gasto < 0.009, 'abaixo do teto: tudo normal');
USAGE = Array(20).fill(USAGE[0]); await T.salvarTeto(env, 0.1);
v = await T.tetoDoDia(env, Date.now());
ok(v.atingido && v.teto === 0.1 && EVENTS.filter((e) => e.kind === 'teto_ia').length === 1, 'passou do teto: pausa e avisa o dono');
await T.salvarTeto(env, 0.1); await T.tetoDoDia(env, Date.now());
ok(EVENTS.filter((e) => e.kind === 'teto_ia').length === 1, 'aviso só 1 vez por dia');
let erro = ''; try { await T.salvarTeto(env, 0); } catch (e) { erro = e.message; }
ok(erro === 'valor', 'teto precisa ser entre US$ 0,10 e 1000... (zero recusado)');
const P = await import(F + '/_perfil.js');
const now = Date.parse('2026-12-08T15:00:00Z'), row = { perfil: { itens: [] }, base: { m: 2 }, updated_at: new Date(now - 3 * 3600e3).toISOString(), gen_day: '2026-12-08', gen_n: 1 };
ok(!P.deveGerar(row, { m: 9 }, { now, force: true, maxDia: 1 }).gerar && P.deveGerar(row, { m: 9 }, { now, force: true }).gerar, 'Meu Perfil: conta grátis 1 vez por dia; assinante segue com o limite normal');
const chat = fs.readFileSync(F + '/api/chat.js', 'utf8'), perfil = fs.readFileSync(F + '/api/perfil.js', 'utf8'), app = fs.readFileSync(ROOT + '/public/app.js', 'utf8'), adm = fs.readFileSync(ROOT + '/public/admin.html', 'utf8');
ok(/error: 'limite_total'/.test(chat) && /error: 'teto'/.test(chat) && chat.indexOf("error: 'teto'") < chat.indexOf("use_chat_credit"), 'chat da conta grátis: limite total e teto conferidos antes de chamar a IA');
ok(/maxDia: TETO\.PERFIL_GRATIS_DIA/.test(perfil) && /tetoDoDia/.test(perfil), 'Meu Perfil grátis respeita o teto e 1 por dia');
ok(/limite_total: 'Você usou todas as mensagens/.test(app) && /teto: 'O chat da conta grátis fez uma pausa/.test(app), 'site explica o limite e a pausa (sem falar de custo)');
ok(/id="aiT"/.test(adm) && /🛡️ Proteção de custo/.test(adm), 'Painel: teto editável em Chat com IA');
const AV = await import(F + '/_avisos.js');
ok(AV.montarAvisos({ env: {}, tetoIA: { atingido: true, teto: 1, gasto: 1.2 } }).some((a) => a.id === 'teto_ia' && a.onde === '#chat'), '🔔 aviso quando o teto é atingido');
console.log(`\n${pass} ok, ${fail} falha(s)`);
test('teto da IA', () => assert.strictEqual(fail, 0));
