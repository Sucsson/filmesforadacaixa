// 12/12/2026 (André): reclassificação dos 510 filmes pelo contexto, emoções com nomes humanos e faixa dividida para 2 premissas
import fs from 'fs';
let ok = 0, bad = 0; const t = (c, m) => { c ? ok++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const CAT = (await import('../functions/_catalog.js')).default, C = (await import('../functions/_curadoria.js')).default;
const rows = CAT.map((d) => C[d[0]]);
t(rows.every((v) => v && /^[ETRAIXSDM]{1,2}$/.test(v[1]) && new Set(v[1]).size === v[1].length), 'todo filme tem 1 ou 2 premissas válidas');
t(rows.every((v) => /^[raipnsgdevbc]{1,3}$/.test(v[0]) && new Set(v[0]).size === v[0].length), 'todo filme tem de 1 a 3 emoções válidas (novas letras incluídas)');
const E = rows.filter((v) => v[1][0] === 'E').length; t(E < CAT.length * 0.2, `"E se…?" não é mais o padrão (${E} filmes, menos de 20%)`);
const em = Object.fromEntries([...'raipnsgdevbc'].map((k) => [k, rows.filter((v) => v[0].includes(k)).length])); t(Object.values(em).every((n) => n >= 10), 'todas as 12 emoções têm filmes: ' + JSON.stringify(em));
t(C['Palm Springs (2020)'][1] === 'TA' && C['Palm Springs (2020)'][0].includes('c') && C['O Lagosta (2015)'][1][0] === 'S' && C['Feitiço do Tempo (1993)'][1] === 'T', 'exemplos: Palm Springs = tempo + amor (ver abraçado), O Lagosta = experimento psicológico');
const A = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), H = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
t(/S: \['#4f7a3a', 'Experimentos psicológicos'\]/.test(A) && !/Experimentos sociais/.test(A + H), '"Experimentos psicológicos" no site');
t(/c: 'Para ver abraçado'/.test(A) && /n: 'Para dar um nó na cabeça'/.test(A) && /s: 'Para viver reviravoltas insanas'/.test(A) && /g: 'Para roer as unhas'/.test(A) && /d: 'Para não dormir à noite'/.test(A) && /b: 'Para ficar de boca aberta'/.test(A), 'emoções com nomes humanos: ver abraçado, nó na cabeça, reviravoltas, roer as unhas, não dormir, boca aberta');
t(/<option value="c">🛋️ Para ver abraçado<\/option>/.test(H) && /<option value="d">🌙 Para não dormir à noite<\/option>/.test(H), 'filtro "Emoção" com as 12');
t(/class="fa dupla/.test(A) && /class="felo"/.test(A) && /\.fa\.dupla\{--s:46px/.test(H), 'filme com 2 premissas: faixa dividida com os dois símbolos unidos pelo elo');
console.log(`\n${ok} ok, ${bad} falharam`); if (bad) process.exit(1);
