// 12/12/2026: a linha de controle "ESCLARECER: ..." nunca aparece para a pessoa, com qualquer valor
import fs from 'fs';
let ok = 0, bad = 0; const t = (c, m) => { c ? ok++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const src = fs.readFileSync(new URL('../functions/api/chat.js', import.meta.url), 'utf8');
const m = src.match(/reply = reply\.replace\((\/.*?\/gi), ''\)\.trim\(\); \/\/ 12\/12/); t(!!m, 'regra de limpeza presente');
const re = eval(m[1]);
for (const v of ['sim', 'não', 'nao', 'Não.']) t(!/ESCLARECER/i.test(`Os dois são ótimos.\n\nESCLARECER: ${v}`.replace(re, '').trim()), `some "ESCLARECER: ${v}"`);
t('Texto.\n**ESCLARECER:** não'.replace(re, '').trim() === 'Texto.', 'some também com negrito');
t(fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8').includes(".trim())); (m.films || []).forEach(chFilm);"), 'histórico continua mostrando os filmes');
console.log(`\n${ok} ok, ${bad} falharam`); if (bad) process.exit(1);
