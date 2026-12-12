// 11/12/2026 (André): na aprovação de uma sugestão, o "onde" que a pessoa escreveu já vem preenchido
// (Brasil na lista de plataformas; com país, em "Disponível em outros países"), e o servidor grava os dois.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const S = await import(ROOT + '/functions/_sugestoes.js');
const { PLATAFORMAS } = await import(ROOT + '/functions/_vod.js');
// tela do Painel: a função que lê o "onde" de quem sugeriu
const ADM = fs.readFileSync(ROOT + '/public/admin.html', 'utf8');
const ini = ADM.indexOf('  const PAISES = ['), fim = ADM.indexOf('  const foraRow =');
const crNorm = (x) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const sugOnde = new Function('j', 'crNorm', ADM.slice(ini, fim) + '\nreturn sugOnde;')({ plataformas: PLATAFORMAS }, crNorm);
let r = sugOnde('Netflix');
ok(r.br.join() === 'Netflix' && !r.fora.length, '"Netflix" → Onde assistir no Brasil: Netflix');
r = sugOnde('netflix, Prime');
ok(r.br.join() === 'Netflix,Prime Video', 'várias plataformas, nomes da lista do site');
r = sugOnde('Netflix Portugal');
ok(!r.br.length && r.fora.length === 1 && r.fora[0].s === 'Netflix' && r.fora[0].pais === 'Portugal', '"Netflix Portugal" → Disponível em outros países: Netflix - Portugal');
r = sugOnde('MUBI - EUA; Filmin (Espanha)');
ok(r.fora.map((x) => x.s + ' - ' + x.pais).join() === 'MUBI - EUA,Filmin - Espanha', 'com país em qualquer formato; plataforma fora da lista também vale');
r = sugOnde('Globoplay e Netflix no Reino Unido');
ok(r.br.join() === 'Globoplay' && r.fora[0].s === 'Netflix' && r.fora[0].pais === 'Reino Unido', 'mistura de Brasil e fora');
ok(/Disponível em outros países <span class="hint">/.test(ADM) && /data-addf=/.test(ADM) && /body\.fora = /.test(ADM), 'Painel: caixa "Disponível em outros países" com "+ Outro país", enviada ao adicionar');
// servidor
ok(JSON.stringify(S.listaFora([{ s: 'Netflix', pais: 'Portugal' }, { s: 'Netflix', pais: 'Portugal' }, { s: '', pais: 'EUA' }])) === JSON.stringify({ Portugal: [{ s: 'Netflix' }] }), 'listaFora: país + plataforma, sem repetir, ignora vazios');
const files = { catalog: 'export default [["A (2000)", "x", 0, "", 2000, "EUA", "", "", "Drama", 7, "A", 90]];\n', curadoria: 'export default {"A (2000)": ["r", "E", "", "", ""]};\n', inclusao: 'export default {\n};\n', onde: 'export default {\n  "A (2000)": {"at":"2026-12-01","br":[]}\n};\n' };
const RAW = { titulo_br: 'Como Seria Se', original: 'Look Both Ways', ano: 2022, pais: 'EUA', duracao: 110, imdb: 6.3, generos: 'Romance, Comédia', premissas: 'RE', experiencias: 'pea', etiqueta: 'Duas vidas', sinopse: 'Sinopse curta sem spoiler alguma.', pergunta: 'E se?', premissa: 'Duas versões.', feijao: { tem: true, nota: 6, motivo: 'x' } };
const card = S.normalizarCard(RAW).card;
const a = S.incluirNosArquivos(files, card, { date: '2026-12-11', onde: [], fora: [{ s: 'Netflix', pais: 'Portugal' }] });
ok(/"Como Seria Se\.\.\.? \(2022\)"|"Como Seria Se \(2022\)"/.test(a.out.onde) && /"br":\[\],"ex":\{"Portugal":\[\{"s":"Netflix"/.test(a.out.onde), 'só fora do Brasil: grava conferido sem plataforma aqui + Disponível em outros países');
const b = S.incluirNosArquivos(files, card, { date: '2026-12-11', onde: [{ s: 'Netflix', t: 'assinatura' }] });
ok(/"br":\[\{"s":"Netflix","t":"assinatura"/.test(b.out.onde) && !/"ex"/.test(b.out.onde.split('\n').pop() + b.out.onde.slice(-200)), 'no Brasil: grava Netflix');
ok(!S.incluirNosArquivos(files, card, { date: '2026-12-11' }).out.onde, 'sem nada: continua pendente');
const API = fs.readFileSync(ROOT + '/functions/api/admin/sugestoes.js', 'utf8');
ok(/fora: Array\.isArray\(b\.fora\) \? b\.fora : \[\]/.test(API), 'API do Painel repassa "fora"');
console.log(f ? `${f} falharam` : 'todos ok'); process.exit(f ? 1 : 0);
