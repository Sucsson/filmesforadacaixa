// 12/12/2026 (André): topo de quem está logado
import fs from 'fs';
let ok = 0, bad = 0; const t = (c, m) => { c ? ok++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const A = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), I = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
t(/<\/div>\n  <div class="sgrtop" id="sgrTop" hidden><button type="button" class="sgr" data-sugerir>/.test(I) && /\$\('sgrTop'\)\.hidden = !SESSION/.test(A) && /body:not\(\.visitor\) \.rolls \.sgr\{display:none\}/.test(I), '"Sugira um filme" logo abaixo do painel do usuário, no canto direito');
t(!/class="av"/.test(A), 'sem a bolinha ao lado do nome');
t(/\.pick\.gosto,\.pick\.gosto\.g-jao\{--gc:#f0c43c;border:3px solid #f0c43c/.test(I) && /✨ Sorteio personalizado<\/p>/.test(A), 'sorteio pelo gosto: borda dourada e selo "Sorteio personalizado"');
t(/body:not\(\.visitor\) \.capa\{width:clamp\(70px,5\.4vw,98px\)\}/.test(I), 'feijão do título menor para quem está logado');
console.log(`\n${ok} ok, ${bad} falharam`); if (bad) process.exit(1);
