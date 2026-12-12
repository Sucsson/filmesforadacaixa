// 11/12/2026 (André): filme sem plataforma: frase sobre plataformas oficiais (sem "no Brasil") + "Avise a gente"
import fs from 'fs';
let ok = 0, bad = 0; const t = (c, m) => { c ? ok++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const A = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
t(/Ainda não encontramos este filme em plataformas oficiais\./.test(A), 'frase nova para filme sem plataforma');
t(!/Ainda não temos uma plataforma confirmada/.test(A), 'frase antiga saiu');
t(/'Achou em algum lugar oficial\?'/.test(A) && /data-ck="onde">Avise a gente/.test(A), '"Achou em algum lugar oficial? Avise a gente" abre o Sugerir correção');
t(!/procure no YouTube|youtube\.com\/results/i.test(A), 'nenhuma indicação para procurar no YouTube');
t(/plataformas oficiais\. Isso não quer dizer que ele não esteja disponível/.test(A), 'aviso: não encontrado não quer dizer indisponível');
t(/Array\.isArray\(j\.fora\) && j\.fora\.length \? '' \/\/ 12\/12/.test(A), 'com "Disponível em outros países", o aviso de não encontrado não aparece');
console.log(`\n${ok} ok, ${bad} falharam`); if (bad) process.exit(1);
