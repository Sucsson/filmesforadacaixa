// Custo de todos os usos da IA no Painel (08/12/2026): cards de sugestão (Sonnet + busca), Meu Perfil, Instagram e perguntas ao Painel.
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const S = await import(ROOT + '/functions/_sugestoes.js');
let n = 0;
const fake = async () => { n++; return new Response(JSON.stringify(n === 1
  ? { stop_reason: 'pause_turn', content: [{ type: 'text', text: '' }], usage: { input_tokens: 1000, output_tokens: 100, server_tool_use: { web_search_requests: 2 } } }
  : { stop_reason: 'end_turn', content: [{ type: 'text', text: '{"encontrado": false, "duvida": "não achei"}' }], usage: { input_tokens: 2000, output_tokens: 50, cache_read_input_tokens: 10, server_tool_use: { web_search_requests: 1 } } }), { status: 200 }); };
const r = await S.gerarCard({ ANTHROPIC_API_KEY: 'k' }, { title: 'X', year: 2000 }, fake);
ok(r.naoAchou && r.uso && r.uso.i === 3000 && r.uso.o === 150 && r.uso.cr === 10 && r.uso.ws === 3 && /sonnet/.test(r.uso.m), 'card de sugestão soma tokens e buscas de todas as rodadas');
ok(/logUso\(env, r\)/.test(fs.readFileSync(ROOT + '/functions/api/admin/sugestoes.js', 'utf8')) && /sugestao_ia/.test(fs.readFileSync(ROOT + '/functions/api/admin/sugestoes.js', 'utf8')), 'cada card gerado vira um evento de custo (sugestao_ia)');
ok(/kind=in\.\(sugestao_ia,perfil_ia,pauta_ia,painel_ia\)/.test(fs.readFileSync(ROOT + '/functions/api/admin/chat.js', 'utf8')), 'Painel lê todos os usos da IA');
const adm = fs.readFileSync(ROOT + '/public/admin.html', 'utf8');
const dom = new JSDOM('<!doctype html><body><div id="aiCard"></div></body>');
const w = dom.window;
const a = adm.indexOf('const USD = 5.30'), b = adm.indexOf('\n', adm.indexOf('const aiCost'));
const d0 = adm.indexOf('function drawAI'), d1 = adm.indexOf('// Custos em % e por usuário');
const code = adm.slice(a, b) + '\n' + adm.slice(d0, d1) + '; const MENS = 9.99; function aiShare(){ return ""; }';
const now = new Date().toISOString();
const ch = { rows: [{ email: 'u@x.com', in_tokens: 1e6, created_at: now }], outros: [{ kind: 'sugestao_ia', m: 'claude-sonnet-5-5', i: 1e5, o: 1e4, cr: 0, cw: 0, ws: 4, created_at: now }, { kind: 'painel_ia', m: '', i: 1e5, o: 0, created_at: now }] };
new w.Function('document', 'localStorage', 's', 'brl', 'mkey', 'esc', code + '; drawAI(arguments[6], []);')(w.document, { getItem: () => '5', setItem() {} }, { user: { email: 'dono@x.com' } }, (v) => 'R$ ' + v.toFixed(2), (iso) => iso.slice(0, 7), (x) => x, ch);
const t = w.document.getElementById('aiCard').textContent;
// chat: 1M × 0,10 = 0,10 · card: 0,1M×3 + 0,01M×15 + 4×0,01 = 0,30+0,15+0,04 = 0,49 · painel: 0,1M×0,10 = 0,01 → total 0,60
ok(/US\$ 0,600/.test(t) && /US\$ 4,40/.test(t), 'gasto desde o início e sobra incluem os outros usos (card mais caro, com busca)');
ok(/Cards de sugestão/.test(t) && /Perguntas ao Painel/.test(t) && /US\$ 0,490/.test(t), 'tabela "Outros usos da IA" com o custo de cada um');
ok(/Média por mensagem: US\$ 0,100/.test(t), 'média por mensagem continua só com o chat');

// ---------- avisos de saldo: US$ 20 e US$ 5 (pedido do André, 08/12/2026) ----------
{
  const AV = await import(ROOT + '/functions/_avisos.js');
  const ids = (d) => AV.montarAvisos({ env: { MP_ACCESS_TOKEN: 1, MP_WEBHOOK_SECRET: 1, RESEND_API_KEY: 1, ANTHROPIC_API_KEY: 1, GITHUB_TOKEN: 1 }, ...d }).filter((a) => /saldoia/.test(a.id)).map((a) => a.id + ':' + a.nivel);
  ok(ids({ saldoIA: 25 }).length === 0 && ids({ saldoIA: 19.5 }).join() === 'saldoia20:atencao' && ids({ saldoIA: 4.9 }).join() === 'saldoia:acao', '🔔: atenção abaixo de US$ 20 e ação abaixo de US$ 5');
  const SI = await import(ROOT + '/functions/_saldo_ia.js');
  const T = { site_config: [{ key: 'ia_credito', value: { usd: 30, at: '2026-12-08T00:00:00Z' } }], chat_usage: [{ in_tokens: 50e6, out_tokens: 0 }], events: [{ kind: 'sugestao_ia', detail: JSON.stringify({ m: 'claude-sonnet-5-5', i: 1e6, o: 0 }) }] };
  const mails = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url), m = (init.method || 'GET').toUpperCase();
    if (u.host === 'api.resend.com') { mails.push(JSON.parse(init.body).subject); return new Response('{}'); }
    const t = u.pathname.split('/').pop();
    if (m === 'POST') { const b = JSON.parse(init.body); if (t === 'site_config') { T.site_config = b; } else (T[t] ||= []).push(...b.map((x) => ({ ...x, created_at: new Date().toISOString() }))); return new Response('[]'); }
    if (t === 'events') { const k = u.searchParams.get('kind') || ''; return new Response(JSON.stringify(k.startsWith('eq.') ? T.events.filter((e) => e.kind === k.slice(3)) : T.events.filter((e) => /_ia$/.test(e.kind)))); }
    return new Response(JSON.stringify(T[t] || []));
  };
  const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'x', RESEND_API_KEY: 'r', ADMIN_EMAIL: 'dono@x.com' };
  let s = await SI.checarSaldoIA(env); // gasto: 50M×0,10 = 5 + 1M×3 = 3 → 8; saldo 22
  ok(s.saldo === 22 && mails.length === 0, 'saldo estimado soma o chat e os outros usos; acima de US$ 20 não avisa');
  T.chat_usage.push({ in_tokens: 30e6 }); s = await SI.checarSaldoIA(env); // +3 → saldo 19
  ok(s.saldo === 19 && mails.length === 1 && /US\$ 20/.test(mails[0]), 'chegou a US$ 20: um e-mail');
  await SI.checarSaldoIA(env);
  ok(mails.length === 1, 'não repete o aviso de US$ 20');
  T.chat_usage.push({ in_tokens: 150e6 }); await SI.checarSaldoIA(env); await SI.checarSaldoIA(env); // +15 → saldo 4
  ok(mails.length === 2 && /US\$ 5/.test(mails[1]), 'chegou a US$ 5: segundo e-mail, uma vez só');
  await SI.salvarCredito(env, 60); s = await SI.checarSaldoIA(env); // recarga: crédito 60, saldo 34
  ok(s.saldo === 34 && mails.length === 2, 'ao informar a recarga, os avisos se rearmam (sem e-mail enquanto o saldo está alto)');
  T.site_config = [{ key: 'ia_credito', value: { usd: 5.34, at: new Date(Date.now() + 1000).toISOString() } }]; T.chat_usage = []; T.events = []; mails.length = 0;
  s = await SI.checarSaldoIA(env);
  ok(s.saldo === 5.34 && mails.length === 0, 'crédito menor que US$ 20 desde o início: não avisa US$ 20 à toa');
}

// ---------- renovação automática do crédito do plano (pedido do André, 08/12/2026) ----------
{
  const SI = await import(ROOT + '/functions/_saldo_ia.js');
  const D = 864e5, ref = Date.parse('2026-12-08T07:30:00Z'), cred = { mensal: 100, dia: 8, comprado: 4.65, ref: new Date(ref).toISOString() };
  ok(new Date(SI.inicioCiclo(ref, 8)).toISOString() === '2026-12-08T06:00:00.000Z' && new Date(SI.proximoCiclo(SI.inicioCiclo(ref, 8), 8)).toISOString() === '2027-01-08T06:00:00.000Z', 'ciclo do crédito: dia 8, 03:00 de Brasília, até o dia 8 do mês seguinte');
  let r = SI.calcularSaldo(cred, [{ t: ref + D, usd: 30 }], ref + 2 * D);
  ok(r.saldo === 74.65 && r.mensalRestante === 70 && r.compradoRestante === 4.65, 'o crédito do plano é usado primeiro; os comprados ficam intactos');
  r = SI.calcularSaldo(cred, [{ t: ref + D, usd: 102 }], ref + 2 * D);
  ok(r.saldo === 2.65 && r.mensalRestante === 0, 'o que passa do crédito do mês sai dos comprados');
  r = SI.calcularSaldo(cred, [{ t: ref + D, usd: 102 }, { t: ref + 40 * D, usd: 5 }], ref + 41 * D);
  ok(r.saldo === 97.65 && r.mensalRestante === 95 && r.renovaEm.startsWith('2027-02-08'), 'renova sozinho no mês seguinte (o que sobrou do mês anterior vence)');
  r = SI.calcularSaldo(cred, [{ t: ref - 3600e3, usd: 50 }], ref + D);
  ok(r.saldo === 54.65, 'gasto antes de informar os créditos no mesmo ciclo conta no mês, sem descontar duas vezes dos comprados');
  ok(new Date(SI.inicioCiclo(Date.parse('2027-02-10T00:00:00Z'), 31)).toISOString() === '2027-01-31T06:00:00.000Z', 'dia de renovação maior que o mês curto não quebra');
}
console.log(`\n${pass} ok, ${fail} falharam`);
if (fail) process.exit(1);
