// 12/12/2026 (André): o chat não mostra "Pipoca:" (ou outro rótulo de quem fala) no começo da resposta
import fs from 'fs';
let ok = 0, bad = 0; const t = (c, m) => { c ? ok++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const C = await import('../functions/api/chat.js');
t(C.semRotulo('Pipoca: Pelo que você falou de Ela, o que te pegou foi a melancolia.') === 'Pelo que você falou de Ela, o que te pegou foi a melancolia.', 'tira "Pipoca:" do começo');
t(C.semRotulo('Primeiro.\n\nCurador: Segundo.') === 'Primeiro.\n\nSegundo.' && C.semRotulo('**PCF:** Oi') === 'Oi', 'tira também no começo de parágrafo e com negrito');
t(C.semRotulo('O Pipoca com Feijão tem 500 filmes: todos fora da caixa.') === 'O Pipoca com Feijão tem 500 filmes: todos fora da caixa.', 'não mexe no nome no meio da frase');
const src = fs.readFileSync(new URL('../functions/api/chat.js', import.meta.url), 'utf8'), app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
t(/reply = semRotulo\(reply\)/.test(src) && /Nunca comece a resposta \(nem um parágrafo\) com o nome de quem fala/.test(src) && /pipoca com feij\[ãa\]o\|pipoca\|/.test(app), 'servidor limpa, a IA é avisada e o histórico antigo aparece limpo');
console.log(`\n${ok} ok, ${bad} falharam`); if (bad) process.exit(1);
