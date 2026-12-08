// Conferência pessoal do dono no Painel (só 1 IA / divergentes)
import fs from 'fs';
import { JSDOM } from 'jsdom';
import { conferirOnde } from '../functions/_importar.js';
import { vodReport } from '../functions/_vod.js';
let ok = 0, bad = 0; const t = (c, m) => { c ? ok++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const O = { 'A (2000)': { at: '2026-12-08', br: [{ s: 'Netflix', t: 'assinatura' }, { s: 'MUBI', t: 'assinatura' }], div: 'Só 1 IA identificou — ChatGPT: Netflix · Gemini: nenhuma' },
  'B (2001)': { at: '2026-12-08', br: [{ s: 'HBO Max' }, { s: 'Prime Video', t: 'aluguel' }], div: 'ChatGPT: HBO Max · Gemini: Prime Video (aluguel)' }, 'C (2002)': { at: '2026-12-08', br: [] } };
const R = vodReport(Date.parse('2026-12-09T12:00:00Z'), O, { 'B (2001)': { rec: 3, sav: 0 } }, ['A (2000)', 'B (2001)', 'C (2002)']);
t(R.conferir.length === 2 && R.conferir[0].t === 'B (2001)' && R.conferir[1].uma && !R.conferir[0].uma, 'lista para conferir: só 1 IA e divergentes, mais procurados primeiro');
t(R.counts.uma === 1 && R.conferir[0].br[1].t === 'aluguel' && R.lista.includes('Netflix'), 'contagem "só 1 IA" e tipos de cada plataforma');
const file = 'export default {\n' + Object.entries(O).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n};\n';
const load = (txt) => JSON.parse(txt.slice(txt.indexOf('export default ') + 15).replace(/;\s*$/, ''));
let o = load(conferirOnde(file, 'A (2000)', [{ s: 'MUBI', t: 'assinatura' }, { s: 'MUBI', t: 'aluguel' }], '2026-12-09'));
t(!o['A (2000)'].div && o['A (2000)'].br.length === 1 && o['A (2000)'].br[0].s === 'MUBI' && /dono/.test(o['A (2000)'].br[0].src) && o['A (2000)'].at === '2026-12-09' && /^Antes: Só 1 IA/.test(o['A (2000)'].nota), 'gravar: tira a divergência, grava a data e guarda o que as IAs disseram');
o = load(conferirOnde(file, 'B (2001)', [], '2026-12-09'));
t(!o['B (2001)'].div && o['B (2001)'].br.length === 0 && o['C (2002)'].at === '2026-12-08', '"não achei em nenhuma" grava sem plataforma e não mexe nos outros');
// Painel: botões gravam com as plataformas marcadas
const html = fs.readFileSync(new URL('../public/admin.html', import.meta.url), 'utf8');
const code = html.slice(html.indexOf('// Mapa "Onde assistir" (VOD)'), html.indexOf('// Aviso rápido no rodapé'));
const dom = new JSDOM('<!doctype html><body><div id="vodCard"></div></body>'); const w = dom.window; const posts = [];
const fake = async (u, init) => { if (init && init.method === 'POST') { posts.push(JSON.parse(init.body)); return { json: async () => ({ ok: true }) }; } return { json: async () => ({ ...R, partial: false }) }; };
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const X = new w.Function('document', 'fetch', 'H', 'esc', 'toast', 'URL', 'Blob', code + '; return { drawVod };')(w.document, fake, {}, esc, () => {}, w.URL, w.Blob);
await X.drawVod(); await new Promise((r) => setTimeout(r, 20));
const card = w.document.getElementById('vodCard');
const boxes = card.querySelectorAll('#vodMine [data-titulo]');
t(boxes.length === 2 && /só 1 IA/.test(card.textContent) && /Para você conferir \(2\)/.test(card.textContent), 'Painel mostra a seção "Para você conferir" com os 2 filmes');
const bx = boxes[0]; bx.querySelector('input[data-s="Prime Video"]').checked = true;
bx.querySelector('[data-a="salvar"]').click(); await new Promise((r) => setTimeout(r, 20));
t(posts[0] && posts[0].titulo === 'B (2001)' && posts[0].plataformas.length === 1 && posts[0].plataformas[0].s === 'Prime Video' && posts[0].plataformas[0].t === 'aluguel' && /gravado/.test(bx.textContent), 'salvar envia só a plataforma marcada, com o tipo');
const b2 = boxes[1].querySelector('[data-a="nenhuma"]'); b2.click(); t(posts.length === 1, '"não achei" pede confirmação antes'); b2.click(); await new Promise((r) => setTimeout(r, 20));
t(posts[1] && posts[1].titulo === 'A (2000)' && posts[1].plataformas.length === 0, '"não achei em nenhuma" grava lista vazia');
console.log(`${ok} ok, ${bad} falharam`); if (bad) process.exitCode = 1;
