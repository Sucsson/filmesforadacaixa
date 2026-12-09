// Uso e produto (09/12/2026): Comunidade e Cortesias logo depois de Uso geral; no computador, quadros em colunas sem buracos.
import fs from 'fs';
const H = fs.readFileSync(new URL('../public/admin.html', import.meta.url), 'utf8');
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const i = (t) => H.indexOf(t);
ok(i('<h2>Uso geral</h2>') < i('<h2>💬 Comunidade: participação</h2>') && i('<h2>💬 Comunidade: participação</h2>') < i('<h2>🎁 Eficiência das cortesias</h2>') && i('<h2>🎁 Eficiência das cortesias</h2>') < i('<h2>🎲 Sorteador</h2>'), 'ordem: Uso geral, Comunidade, Cortesias, depois o resto');
ok(/function empilhar\(g\)/.test(H) && /empilhar\(el\.querySelector\('\.mgrid'\)\)/.test(H) && /\.mgrid\.mcols\{display:flex/.test(H), 'no computador os quadros vão para a coluna mais curta');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
