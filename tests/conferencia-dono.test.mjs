// Conferência pessoal do dono no Painel (só 1 IA / divergentes)
import fs from 'fs';
import { JSDOM } from 'jsdom';
import { conferirOnde } from '../functions/_importar.js';
import { vodReport } from '../functions/_vod.js';
let ok = 0, bad = 0; const t = (c, m) => { c ? ok++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const O = { 'A (2000)': { at: '2026-12-08', br: [{ s: 'Netflix', t: 'assinatura' }, { s: 'MUBI', t: 'assinatura' }], div: 'Só 1 IA identificou — ChatGPT: Netflix · Gemini: nenhuma' },
  'B (2001)': { at: '2026-12-08', br: [{ s: 'HBO Max' }, { s: 'Prime Video', t: 'aluguel' }], div: 'ChatGPT: HBO Max · Gemini: Prime Video (aluguel)' }, 'C (2002)': { at: '2026-12-08', br: [], ex: { EUA: [{ s: 'Tubi' }] } }, 'D (2003)': { at: '2026-12-08', br: [] } };
const R = vodReport(Date.parse('2026-12-09T12:00:00Z'), O, { 'B (2001)': { rec: 3, sav: 0 } }, ['A (2000)', 'B (2001)', 'C (2002)', 'D (2003)']);
t(R.conferir.length === 2 && R.conferir[0].t === 'B (2001)' && R.conferir[1].uma && !R.conferir[0].uma, 'lista para conferir: só 1 IA e divergentes, mais procurados primeiro');
t(R.uma === 1 && R.conferir[0].br[1].t === 'aluguel' && R.lista.includes('Netflix'), 'contagem "só 1 IA" e tipos de cada plataforma');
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
t(!card.querySelector('[data-titulo]') && card.querySelectorAll('.vodt button').length === 8 && !card.querySelector('.vodt button[data-f="uma"]') && !card.querySelector('.vodt button[data-f="ci18"]'), 'listas fechadas até tocar num quadro (8 quadros; "apenas 1 IA" e "+18" saíram em 11/12/2026)');
card.querySelector('.vodt button[data-f="div"]').click();
let boxes = [...card.querySelectorAll('#vodList [data-titulo]')].sort((a) => (a.dataset.titulo === 'B (2001)' ? -1 : 1));
t(boxes.length === 2 && /Divergentes \(2\)/.test(card.textContent) && /google\.com\/search\?q=B%202001%20onde%20assistir/.test(boxes[0].innerHTML) && /search\?q=B%202001%20HBO%20Max/.test(boxes[0].innerHTML) && /search\?q=B%202001%20Prime%20Video/.test(boxes[0].innerHTML), 'quadro "divergentes" abre a lista com a pesquisa no Google (nome + ano + onde assistir, e nome + ano + cada plataforma citada)');
const bx = boxes[0]; bx.querySelector('input[data-s="Prime Video"]').checked = true;
bx.querySelector('[data-a="salvar"]').click(); await new Promise((r) => setTimeout(r, 20));
t(posts[0] && posts[0].titulo === 'B (2001)' && posts[0].plataformas.length === 1 && posts[0].plataformas[0].s === 'Prime Video' && posts[0].plataformas[0].t === 'aluguel' && !bx.querySelector('select[data-k="t"]') && /gravado/.test(bx.textContent), 'salvar envia só a plataforma marcada (sem escolher tipo de acesso; mantém o tipo que já estava)');
t(/foi para Com plataforma confirmada/.test(bx.textContent) && card.querySelector('.vodt button[data-f="div"] b').textContent === '1' && card.querySelector('.vodt button[data-f="confirmado"] b').textContent === String(R.counts.confirmado + 1), 'salvar onde achei: o filme sai da lista e já conta em "com plataforma confirmada" (10/12/2026)');
boxes = [...card.querySelectorAll('#vodList [data-titulo]')].filter((x) => x.dataset.titulo === 'A (2000)');
t(boxes.length === 1 && /só 1 IA/.test(boxes[0].textContent), 'os de "só 1 IA" agora aparecem em Divergentes, com a etiqueta');
const b2 = boxes[0].querySelector('[data-a="nenhuma"]'); b2.click(); t(posts.length === 1, '"não achei" pede confirmação antes'); b2.click(); await new Promise((r) => setTimeout(r, 20));
t(posts[1] && posts[1].titulo === 'A (2000)' && posts[1].plataformas.length === 0, '"não achei em nenhuma" grava lista vazia');
card.querySelector('.vodt button[data-f="nao_confirmado"]').click();
t(/D \(2003\)/.test(card.querySelector('#vodList').textContent) && !/C \(2002\)/.test(card.querySelector('#vodList').textContent), 'quadro "não encontrado" lista só quem não foi achado nem fora do Brasil (C, achado nos EUA, fica em "só fora do Brasil")');
{ // 10/12/2026: cada lista do mapa tem o seu CSV com exatamente aqueles filmes
  const bt = card.querySelector('#vodList .vcsv'); let blob = null; const oc = w.URL.createObjectURL; w.URL.createObjectURL = (b) => { blob = b; return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () {}; w.HTMLElement.prototype.scrollIntoView = () => {}; bt.click();
  const txt = blob ? await new Promise((r) => { const fr = new w.FileReader(); fr.onload = () => r(String(fr.result)); fr.readAsText(blob); }) : '';
  t(/Baixar esta lista \(CSV, 1\)/.test(bt.textContent) && !/C \(2002\)/.test(txt) && /D \(2003\)/.test(txt) && !/A \(2000\)/.test(txt) && txt.trim().split('\n').length === 2, 'CSV da lista "não encontrado": só esses filmes'); w.URL.createObjectURL = oc;
  for (const f of ['todos', 'confirmado', 'div', 'fora']) { const b = card.querySelector(`.vodt button[data-f="${f}"]`); if (b.getAttribute('aria-pressed') !== 'true') b.click(); const has = !!card.querySelector('#vodList .vcsv'); t(has || /\(0\)/.test(card.querySelector('#vodList .vlh').textContent), `lista "${f}" tem o botão de CSV`); b.click(); }
  card.querySelector('.vodt button[data-f="nao_confirmado"]').click();
}
card.querySelector('.vodt button[data-f="nao_confirmado"]').click();
t(card.querySelector('#vodList').innerHTML === '', 'tocar de novo fecha a lista');
card.querySelector('.vodt button[data-f="div"]').click();
await X.drawVod(); await new Promise((r) => setTimeout(r, 20));
t(/Divergentes \(\d\)/.test(card.querySelector('#vodList').textContent) && card.querySelector('.vodt button[data-f="div"]').getAttribute('aria-pressed') === 'true', 'lista aberta continua aberta quando o Painel recarrega o mapa');
{
  card.querySelector('.vodt button[data-f="div"]').click(); card.querySelector('.vodt button[data-f="div"]').click();
  const bx2 = card.querySelector('#vodList [data-titulo]'); const n0 = posts.length;
  const inp = bx2.querySelector('input[data-k="add"]'); t(inp && inp.getAttribute('list') === 'vodPlats' && card.querySelectorAll('#vodPlats option').length > 50, '"Outra" é um campo de digitar com sugestões de todas as plataformas');
  inp.value = 'xyz'; bx2.querySelector('[data-a="salvar"]').click(); await new Promise((r) => setTimeout(r, 20));
  t(posts.length === n0, 'plataforma digitada que o site não conhece não grava');
  inp.value = 'mubi'; bx2.querySelector('[data-a="salvar"]').click(); await new Promise((r) => setTimeout(r, 20));
  t(posts[n0] && posts[n0].plataformas.length === 1 && posts[n0].plataformas[0].s === 'MUBI', 'digitar "mubi" grava MUBI (sem diferença de maiúsculas)');
}
{
  card.querySelector('.vodt button[data-f="div"]').click(); card.querySelector('.vodt button[data-f="div"]').click();
  const bx3 = card.querySelector('#vodList [data-titulo]'); const n0 = posts.length;
  bx3.querySelector('[data-a="mais"]').click();
  const ins = bx3.querySelectorAll('input[data-k="add"]'); t(ins.length === 2, '"+ Adicionar outra" cria mais um campo');
  ins[0].value = 'Looke'; ins[1].value = 'netflix'; bx3.querySelector('input[data-s="HBO Max"]').checked = true;
  bx3.querySelector('[data-a="salvar"]').click(); await new Promise((r) => setTimeout(r, 20));
  t(posts[n0] && posts[n0].plataformas.map((p) => p.s).join() === 'HBO Max,Looke,Netflix', 'salva a marcada e todas as digitadas');
}
{
  t(R.fora === 1 && R.all.find((x) => x.t === 'C (2002)').ex === 'EUA: Tubi', 'relatório conta e mostra quem só foi achado fora do Brasil');
  let o2 = load(conferirOnde(file, 'D (2003)', [], '2026-12-09', [{ pais: 'EUA', s: 'Tubi', u: 'https://tubitv.com/x' }]));
  t(o2['D (2003)'].br.length === 0 && o2['D (2003)'].ex.EUA[0].s === 'Tubi' && /^https/.test(o2['D (2003)'].ex.EUA[0].u), 'grava onde achou fora do Brasil (o Brasil continua sem plataforma)');
  card.querySelector('.vodt button[data-f="nao_confirmado"]').click(); if (card.querySelector('.vodt button[data-f="nao_confirmado"]').getAttribute('aria-pressed') !== 'true') card.querySelector('.vodt button[data-f="nao_confirmado"]').click();
  const bxD = card.querySelector('#vodList [data-titulo="D (2003)"]'); const n0 = posts.length;
  t(bxD && bxD.querySelector('[data-a="fora"]') && !card.querySelector('#vodList [data-titulo="C (2002)"]'), 'lista "não encontrado" permite conferir de novo (e não tem quem já foi achado fora do Brasil)');
  bxD.querySelector('input[data-k="pais"]').value = 'EUA'; bxD.querySelector('input[data-k="fs"]').value = 'Tubi';
  bxD.querySelector('[data-a="fora"]').click(); await new Promise((r) => setTimeout(r, 20));
  t(posts[n0] && posts[n0].titulo === 'D (2003)' && posts[n0].plataformas.length === 0 && posts[n0].fora[0].pais === 'EUA' && posts[n0].fora[0].s === 'Tubi', '"Salvar fora do Brasil" envia país e plataforma');
  { const bf = card.querySelector('.vodt button[data-f="fora"]'); if (bf.getAttribute('aria-pressed') !== 'true') bf.click();
    const bxC = card.querySelector('#vodList [data-titulo="C (2002)"]'); t(bxC && bxC.textContent.includes('Fora do Brasil: EUA: Tubi'), 'lista "só fora do Brasil" tem os filmes achados fora, com o país e a plataforma (10/12/2026)'); bf.click(); }
  card.querySelector('.vodt button[data-f="fora"]').click();
  t(card.querySelectorAll('#vodList [data-titulo]').length === 1, 'quadro "só fora do Brasil" lista esses filmes');
}
card.ownerDocument.defaultView.HTMLElement.prototype.scrollIntoView = () => {};
{ // 11/12/2026 (André): 2 países já abertos em "Achei só fora do Brasil" (+ Outro país), várias plataformas por vírgula, e nome no Brasil
  const bf = card.querySelector('.vodt button[data-f="nao_confirmado"]'); if (bf.getAttribute('aria-pressed') !== 'true') bf.click();
  const bx = card.querySelector('#vodList [data-titulo]'); const n0 = posts.length;
  t(bx.querySelectorAll('.vfl').length === 2 && bx.querySelector('input[data-k="nb"]'), 'card com 2 países para "fora do Brasil" e o campo "Nome no Brasil"');
  bx.querySelector('[data-a="maisfora"]').click(); t(bx.querySelectorAll('.vfl').length === 3, '"＋ Outro país" abre mais uma linha');
  const L = bx.querySelectorAll('.vfl');
  L[0].querySelector('input[data-k="pais"]').value = 'EUA'; L[0].querySelector('input[data-k="fs"]').value = 'Tubi, Netflix';
  L[1].querySelector('input[data-k="pais"]').value = 'Portugal'; L[1].querySelector('input[data-k="fs"]').value = 'Filmin';
  bx.querySelector('input[data-k="nb"]').value = 'Deu a Louca nos Nazis';
  bx.querySelector('[data-a="fora"]').click(); await new Promise((r) => setTimeout(r, 20));
  const p = posts[n0];
  t(p && p.fora.length === 2 && p.fora[0].s === 'Tubi, Netflix' && p.fora[1].pais === 'Portugal' && p.nomeBr === 'Deu a Louca nos Nazis', 'envia os 2 países (plataformas por vírgula) e o nome no Brasil');
}
console.log(`${ok} ok, ${bad} falharam`); if (bad) process.exitCode = 1;
