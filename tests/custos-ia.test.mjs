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
console.log(`\n${pass} ok, ${fail} falharam`);
if (fail) process.exit(1);
