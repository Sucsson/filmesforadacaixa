// Classificação indicativa brasileira (08/12/2026): leitura das respostas das IAs, comparação entre duas IAs,
// decisões do dono, arquivo _classind.js, campo 23 do catálogo, chat, completude, aviso e tela (selo + filtro "Até X anos").
// Parte de tela precisa do jsdom: npm i --no-save jsdom
import fs from 'fs';
import { test } from 'node:test'; import assert from 'node:assert';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const F = ROOT + '/functions';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };

const C = await import(F + '/_ci.js');
const I = await import(F + '/_importar.js');
const CATALOG = (await import(F + '/_catalog.js')).default;
const [A, B, Cc, Dd] = CATALOG.filter((d) => /\(\d{4}\)$/.test(d[0])).slice(0, 4).map((d) => d[0]);

// ---------- leitura das respostas ----------
const N = { 'L': 'L', 'Livre': 'L', 'livre para todos os públicos': 'L', 'AL': 'L', '14': '14', '14 anos': '14', 'Não recomendado para menores de 16 anos': '16', 'A12': '12', '+18': '18', '16 (Netflix Brasil)': '16',
  'não classificado': 'NC', 'Não classificado no Brasil': 'NC', 'sem classificação no Brasil': 'NC', 'não confirmado': '', '?': '', 'R': '', 'PG-13': '', '14 ou 16': '', 'não encontrado': '', '': '' };
ok(Object.entries(N).every(([t, v]) => C.ciNorm(t) === v), 'lê L, idades, "não classificado"; ignora "não confirmado", classificação de outro país (R, PG-13) e dúvida (14 ou 16)');

// ---------- comparação ----------
const txt1 = `Aqui está:\nPCF-IMPORT v1 CLASSIFICACAO\nTÍTULO (ANO) | CLASSIFICAÇÃO | FONTE | DATA\n${A} | 14 | ClassInd | 2026-12-08\n${B} | 14 | Netflix Brasil | 2026-12-08\n${Cc} | L | ClassInd | 2026-12-08\n${Dd} | não confirmado | — | 2026-12-08\nFilme Que Não Existe (1999) | 12 | x | 2026-12-08\nFIM`;
const txt2 = `PCF-IMPORT v1 CLASSIFICAÇÃO\n${A} | 14 anos | DOU | 2026-12-08\n${B} | 16 | ClassInd | 2026-12-08\nFIM`;
ok(I.lerBlocos(txt1)[0].tipo === 'classe' && I.lerBlocos(txt2)[0].tipo === 'classe' && I.lerBlocos('PCF-IMPORT v1 ONDE\nx (2000) | Netflix\nFIM')[0].tipo === 'onde', 'bloco "PCF-IMPORT v1 CLASSIFICACAO" (com ou sem acento) é reconhecido e não vira filme novo');
const P = I.previa(txt1, { texto2: txt2, fonte: 'ChatGPT', fonte2: 'Gemini', atualCi: {} });
const st = (t) => P.classe.find((l) => l.acervo === t);
ok(P.filmes.length === 0 && P.onde.length === 0 && P.classe.length === 5, 'prévia separa a classificação (nada vira sugestão nem "onde assistir")');
ok(st(A).st === 'ok' && st(A).c === '14', 'duas IAs iguais = confirmada');
ok(st(B).st === 'conferir' && /ChatGPT: 14 anos · Gemini: 16 anos/.test(st(B).div), 'duas IAs diferentes = divergente (dono confere)');
ok(st(Cc).st === 'conferir' && st(Cc).uma, 'só uma IA = dono confere');
ok(st(Dd).st === 'incerto' && P.classe.some((l) => l.st === 'fora'), '"não confirmado" não grava; título fora do acervo é ignorado');

// pedido de "onde assistir" com a classificação na 5ª coluna
const PO = I.previa(`PCF-IMPORT v1 ONDE\n${A} | MUBI | 2026-12-08 | — | 16\n${B} | não encontrado | 2026-12-08 | — | 18\n${Cc} | Netflix | 2026-12-08 | —\nFIM`, { fonte: 'Gemini', atualCi: {} });
ok(PO.onde.length === 3 && PO.classe.length === 2 && PO.classe.find((l) => l.acervo === A).st === 'nao18' && PO.classe.find((l) => l.acervo === B).st === 'conferir' && PO.classe.find((l) => l.acervo === B).uma && PO.classe.find((l) => l.acervo === B).so18, 'pedido de "onde assistir": 5ª coluna +18 (1 IA = você confere no Mapa); outra coisa = não é +18; resposta com 4 colunas não conta');
ok(/\| \+18 \(só se for 18 no Brasil; senão, em branco\)/.test(fs.readFileSync(ROOT + '/docs/pedidos-pesquisa.md', 'utf8').split('## Pedido 3')[0]), 'pedido 2 (onde assistir) pergunta só se é +18 (em branco quando não é)');
const P18b = I.previa(`PCF-IMPORT v1 ONDE\n${A} | MUBI | 2026-12-08 | — | +18\n${Cc} | Netflix | 2026-12-08 | — | \nFIM`, { fonte: 'Gemini', atualCi: {} });
ok(P18b.classe.length === 2 && P18b.classe.find((l) => l.acervo === A).uma && P18b.classe.find((l) => l.acervo === Cc).st === 'nao18' && P18b.onde.length === 2, '"+18" de uma IA só vai para conferência; em branco = não é +18 (não grava classificação)');
const Pdois = I.previa(`PCF-IMPORT v1 ONDE\n${A} | MUBI | 2026-12-08 | — | +18\n${Cc} | Netflix | 2026-12-08 | — | +18\nFIM`, { fonte: 'Gemini', texto2: `PCF-IMPORT v1 ONDE\n${A} | MUBI | 2026-12-08 | — | +18\n${Cc} | Netflix | 2026-12-08 | — | \nFIM`, fonte2: 'ChatGPT', atualCi: {} });
const xa = Pdois.classe.find((l) => l.acervo === A), xc = Pdois.classe.find((l) => l.acervo === Cc);
ok(xa.st === 'ok' && xa.c === '18' && xc.st === 'conferir' && !xc.uma && /Gemini: \+18/.test(xc.div) && /ChatGPT: não é \+18/.test(xc.div), 'duas IAs com +18 = confirmado (selo); uma diz +18 e a outra não = divergente');
const oDiv = C.lerClassind(C.aplicarClasse(C.escreverClassind({}), Pdois.classe, '2026-12-08').text);
const CF = C.ciParaConferir([A, Cc], oDiv);
ok(C.ciSelo(A, oDiv) === '18' && CF.length === 1 && CF[0].t === Cc && !CF[0].uma && C.ciPendente18(Cc, oDiv), 'Mapa de disponibilidade recebe a divergência de +18 para você conferir');
const oDono = C.lerClassind(C.aplicarRevisaoCi(C.aplicarClasse(C.escreverClassind({}), Pdois.classe, '2026-12-08').text, [{ t: Cc, c: 'N18' }], new Set([Cc]), '2026-12-09').text);
ok(!C.ciPendente18(Cc, oDono) && C.ciSelo(Cc, oDono) === '' && C.ciConferido(Cc, oDono) && /não é 18/.test(C.ciChat(Cc, oDono)), 'dono decide "não é +18": sai da conferência, sem selo');

// ---------- arquivo ----------
const TXT0 = C.escreverClassind({}); // base vazia (o arquivo real já tem dados do André)
ok(/export default \{/.test(fs.readFileSync(F + '/_classind.js', 'utf8')), '_classind.js real continua legível');
ok(Object.keys(C.lerClassind(TXT0)).length >= 0 && /export default \{/.test(TXT0), '_classind.js lido (pode começar vazio)');
const a1 = C.aplicarClasse(TXT0, P.classe, '2026-12-08'); const o1 = C.lerClassind(a1.text);
ok(a1.n === 3 && o1[A].c === '14' && o1[A].f === 'ChatGPT + Gemini' && !o1[B].c && o1[B].p.Gemini === '16' && o1[Cc].p.ChatGPT === 'L' && !o1[Dd], 'grava confirmadas e respostas para conferir; incerto não entra');
ok(C.ciPublico(A, o1) === '14' && C.ciPublico(B, o1) === '' && C.ciStatus(B, o1).div && C.ciStatus(Cc, o1).st === 'conferir', 'só a confirmada vai para o site');
// Outro dia, a segunda IA responde sobre o filme que só tinha uma resposta: confirma se concordar
const P2 = I.previa(`PCF-IMPORT v1 CLASSIFICACAO\n${Cc} | Livre | ClassInd | 2026-12-09\nFIM`, { fonte: 'Gemini', atualCi: o1 });
ok(P2.classe[0].st === 'ok' && P2.classe[0].junto.includes('ChatGPT'), 'resposta de outra IA em outro dia confirma a anterior quando concorda');
const o2 = C.lerClassind(C.aplicarClasse(a1.text, P2.classe, '2026-12-09').text);
ok(o2[Cc].c === 'L' && o2[Cc].f === 'ChatGPT + Gemini', 'confirmação junta as duas fontes');
const P3 = I.previa(`PCF-IMPORT v1 CLASSIFICACAO\n${A} | 16 | x | 2026-12-10\nFIM`, { fonte: 'Grok', atualCi: o2 });
ok(P3.classe[0].st === 'conferir' && /já registrado/.test(P3.classe[0].div), 'IA que discorda de uma confirmação de IA vira "conferir" (sai do site até o dono decidir)');
// dono decide
const validos = new Set(CATALOG.map((d) => d[0]));
const r1 = C.aplicarRevisaoCi(a1.text, [{ t: B, c: '16' }, { t: Dd, c: 'NC' }, { t: 'Inventado (2000)', c: '12' }, { t: A, c: 'X' }], validos, '2026-12-08'); const o3 = C.lerClassind(r1.text);
ok(r1.n === 2 && o3[B].c === '16' && o3[B].f === 'dono' && o3[Dd].c === 'NC' && C.ciPublico(Dd, o3) === '' && C.ciConferido(Dd, o3), 'dono confirma (inclusive "não classificado", que não mostra selo); ignora valores e títulos inválidos');
const P4 = I.previa(`PCF-IMPORT v1 CLASSIFICACAO\n${B} | 18 | x | 2026-12-10\nFIM`, { fonte: 'Grok', atualCi: o3 });
ok(P4.classe[0].st === 'dono' && C.lerClassind(C.aplicarClasse(r1.text, P4.classe, '2026-12-10').text)[B].c === '16', 'IA nunca muda a decisão do dono');
const r2 = C.aplicarRevisaoCi(r1.text, [{ t: B, c: '' }], validos, '2026-12-11');
ok(C.ciStatus(B, C.lerClassind(r2.text)).st === 'conferir', 'dono pode tirar a confirmação (volta a "conferir")');
ok(C.escreverClassind(C.lerClassind(r1.text)) === r1.text && C.escreverClassind({}) .includes('export default {\n};'), 'arquivo estável (ler e escrever dá o mesmo texto)');
const R = C.ciResumo([A, B, Cc, Dd], o3);
ok(R.confirmados === 3 && R.noSite === 2 && R.nc === 1 && R.conferir === 1 && R.sem === 0, 'resumo: com selo, não classificados, para conferir, sem pesquisa');

// ---------- pedido ----------
const ped = C.pedidoClasse([A, B]);
ok(/PCF-IMPORT v1 CLASSIFICACAO/.test(ped) && /Nunca converta/.test(ped) && ped.includes(A) && /não classificado/.test(ped) && /^FIM$/m.test(ped), 'pedido padrão: só classificação brasileira, nunca converter a de outro país, bloco PCF-IMPORT');
const pv = C.pedidoClasse([]);
ok(!pv.includes(A) && /grupos de 30/.test(pv) && /"continue"/.test(pv) && /PCF-IMPORT v1 CLASSIFICACAO/.test(pv), 'pedido do botão: sem nomes de filmes e pedindo respostas de 30 em 30');
const semAno = CATALOG.find((d) => !/\(\d{4}\)\s*$/.test(d[0]) && d[4]);
ok(!semAno || (C.tituloPedido(semAno) === `${semAno[0]} (${semAno[4]})` && I.acharNoAcervo(C.tituloPedido(semAno)) === semAno[0]), 'título sem ano no acervo vai no pedido com o ano e volta para o filme certo');
const doc = fs.readFileSync(ROOT + '/docs/pedidos-pesquisa.md', 'utf8');
ok(/PCF-IMPORT v1 CLASSIFICACAO/.test(doc), 'pedido registrado em docs/pedidos-pesquisa.md');

// ---------- servidor ----------
const S = await import(F + '/_sugestoes.js');
ok(S.PATHS.classind === 'functions/_classind.js', 'commit do Painel conhece o arquivo da classificação');
const cat = fs.readFileSync(F + '/api/catalog.js', 'utf8'), chat = fs.readFileSync(F + '/api/chat.js', 'utf8');
ok(C.CI_ATIVA === false && /CI_ATIVA \? ciSelo\(d\[0\]\) : ''\]/.test(cat) && C.ciSelo('X', { X: { c: '18', f: 'dono' } }) === '18', 'catálogo do assinante: campo 23 vazio com a classificação desligada (decisão do André, 10/12/2026); a regra do selo continua guardada');
ok(/CI_ATIVA \? \[ciChat\(d\[0\]\)\] : \[\]/.test(chat) && !/classificação indicativa brasileira \(/.test(chat) && /Classificação indicativa \(idade\): o Pipoca com Feijão não mostra nem confere/.test(chat) && /Nunca afirme uma classificação como certa/.test(chat) && /crianças ou adolescentes/.test(chat) && C.ciChat(A, o1) === 'classificação 14', 'chat não recebe mais a classificação gravada: responde com cautela, sugere conferir na plataforma e avisa sobre conteúdo pesado para crianças (10/12/2026)');
ok(!C.ciPendente18(B, o1) && C.ciPendente18('X', { X: { p: { ChatGPT: '18' } } }) && C.ciResumo([A, B, Cc], o1).conferir18 === 0, 'dono só precisaria conferir 18 em dados antigos (o 18 agora entra direto)');
// Decisão do André: se uma IA disser 18, já entra como 18 (selo no site), mesmo sozinha ou discordando da outra
const P18 = I.previa(`PCF-IMPORT v1 CLASSIFICACAO\n${Dd} | 18 | ClassInd | 2026-12-08\n${Cc} | 16 | x | 2026-12-08\nFIM`, { fonte: 'Gemini', texto2: `PCF-IMPORT v1 CLASSIFICACAO\n${Dd} | 18 | x | 2026-12-08\n${Cc} | 18 | x | 2026-12-08\nFIM`, fonte2: 'ChatGPT', atualCi: {} });
const o18 = C.lerClassind(C.aplicarClasse(TXT0, P18.classe, '2026-12-08').text);
ok(P18.classe.find((l) => l.acervo === Dd).st === 'ok' && C.ciSelo(Dd, o18) === '18' && P18.classe.find((l) => l.acervo === Cc).st === 'conferir' && C.ciSelo(Cc, o18) === '', 'bloco só de classificação: 18 das duas IAs confirma; 18 de uma e 16 da outra vai para conferência');
// Lista simples colada no Painel (um filme por linha, com ou sem ano, com marcadores)
const semAnoL = CATALOG.find((d) => d[0] !== A && d[0] !== B && d[10] && d[10] !== d[0].replace(/\s*\(\d{4}\)$/, '') && /\(\d{4}\)$/.test(d[0]));
const Lst = C.acharLista(`1. ${A}\n- **${B.replace(/\s*\(\d{4}\)$/, '')}** — terror pesado\n${semAnoL[10]} (${semAnoL[4]})\nFilme Inventado Que Não Existe (1999)\n${A}`, CATALOG);
ok(Lst.ok.map((x) => x.t).join('|') === [A, B, semAnoL[0]].join('|') && Lst.fora.length === 1, 'lista 18+: acha pelo título (com ou sem ano), pelo título original, ignora marcadores, repetidos e o que não está no catálogo');
const U = await import(F + '/_uso.js');
const Ac = U.acervo([[A, 'o', 0, '', 2000, 'Brasil', '', 's', 'Drama', 7, 'x', 90]], { cur: {}, tec: {}, bast: {}, grau: () => 0, vod: () => ({ st: 'pendente', p: [] }), ci: () => true });
ok(Ac.completude.criterios.includes('Classificação indicativa conferida') && Ac.completude.porCriterio.find((c) => c.k === 'classind').ok === 1 && /1 de 1/.test(Ac.classificacao), 'completude do catálogo conta a classificação');
const AV = await import(F + '/_avisos.js');
const av = AV.montarAvisos({ env: {}, ciConferir: 4 }).find((x) => x.id === 'classind');
ok(av && av.nivel === 'acao' && av.onde === '#sugestoes' && av.n === 4, '🔔 aviso: filmes com classificação para o dono conferir');
const adm = fs.readFileSync(ROOT + '/public/admin.html', 'utf8');
ok(!/id="classind"/.test(adm) && !/id="ciCard"/.test(adm) && /ciTab\(r\.classe\)/.test(adm) && /id="impPed"/.test(adm) && /data-ci18="18"/.test(adm) && /🔞 Classificação/.test(adm) && /▶ Disponibilidade/.test(adm), 'Painel: sem cartão de classificação; importar tem o pedido (onde + +18) e o Mapa de disponibilidade separa disponibilidade e classificação');
const PD = await import(F + '/_pedidos.js');
ok(/PCF-IMPORT v1 ONDE/.test(PD.pedidoOnde()) && !/\+18/.test(PD.pedidoOnde()) && !/CLASSIFICAÇÃO/.test(PD.pedidoOnde()) && /grupos de 30/.test(PD.pedidoOnde()) && !/Quero Ser/.test(PD.pedidoOnde()), 'pedido de onde assistir sem o +18 (10/12/2026), sem filmes e de 30 em 30');
const api = await import(F + '/api/admin/classind.js');
const r403 = await api.onRequestGet({ request: new Request('https://x/api/admin/classind'), env: {} });
ok(r403.status === 403 || r403.status === 401, 'rota do Painel só para o dono');

// ---------- tela (jsdom) ----------
let JSDOM = null; try { ({ JSDOM } = await import('jsdom')); } catch (e) {}
if (JSDOM) {
  const rows = CATALOG.slice(0, 6).map((d, i) => [...d, '', 'E', '', '', '', '', '', '', '', [], 0, ['', '', '18', '', '18', ''][i]]);
  const html = fs.readFileSync(ROOT + '/public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
  const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
  const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  w.__sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1', email: 'sub@ex.com' } } } }), onAuthStateChange() {}, signOut: async () => {} }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }), upsert: async () => ({}) }) };
  const Rr = (b, s = 200) => ({ ok: s < 400, status: s, json: async () => b, text: async () => JSON.stringify(b) });
  w.fetch = async (url) => { const p = String(url); if (p.startsWith('/api/config')) return Rr({ supabaseUrl: 'x', supabaseAnonKey: 'y' }); if (p.startsWith('/api/me')) return Rr({ loggedIn: true, active: true, email: 'sub@ex.com' }); if (p.startsWith('/api/catalog')) return Rr(rows); return Rr({}); };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} }); w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.requestAnimationFrame = (f) => setTimeout(f, 0);
  try { w.eval(app); } catch (e) { console.log('erro ao carregar:', e.message); }
  await sleep(500);
  const d = w.document, chips = () => [...d.querySelectorAll('#list .m .ci')].map((x) => x.textContent);
  ok(chips().join() === '18,18', 'só o selo 18 aparece no card');
  ok(/menores de 18 anos/.test(d.querySelector('#list .ci18').getAttribute('title')) && /Pergunte ao chat/.test(d.querySelector('#list .ci18').getAttribute('title')), 'selo explica e orienta perguntar as outras faixas ao chat');
  const sel = d.getElementById('cind'), n = () => d.querySelectorAll('#list .acts').length;
  ok(sel && !sel.hidden && sel.closest('#fmore'), 'filtro 18+ nos Filtros avançados');
  sel.value = 'sem18'; sel.dispatchEvent(new w.Event('change')); await sleep(50);
  ok(chips().length === 0 && n() === 4, '"Sem filmes 18+" esconde os 18');
  sel.value = '18'; sel.dispatchEvent(new w.Event('change')); await sleep(50);
  ok(chips().join() === '18,18' && n() === 2, '"Só filmes 18+" mostra só os 18');
  d.getElementById('clr').click(); await sleep(50);
  ok(sel.value === '' && n() === 6, '"Limpar filtros" limpa');
} else console.log('(jsdom ausente: parte de tela pulada)');

console.log(`\n${pass} ok, ${fail} falha(s)`);
test('classificação indicativa', () => assert.strictEqual(fail, 0));
