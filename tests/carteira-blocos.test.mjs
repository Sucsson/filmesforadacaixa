// Carteira: formas de ganhar créditos em blocos lado a lado (09/12/2026).
import fs from 'fs';
const { PUBLIC_RULES, REWARDS } = await import(new URL('../functions/_creditos.js', import.meta.url).pathname);
const A = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), H = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
ok(PUBLIC_RULES.every((r) => r.i && r.v > 0 && r.s && r.s.length <= 40 && r.t), 'cada regra tem ícone, valor e texto curto (e o texto completo)');
ok(PUBLIC_RULES.find((r) => r.k === 'indicacao').v === REWARDS.REFERRAL && PUBLIC_RULES.find((r) => r.k === 'anual').v === REWARDS.ANUAL, 'valores vêm das recompensas reais');
ok(/ul class="wrules"/.test(A) && /<b>\+\$\{r\.v\}<\/b>/.test(A), 'carteira mostra os blocos com +valor');
ok(/\.wal ul\.wrules\{display:grid;grid-template-columns:repeat\(auto-fill,minmax\(132px,1fr\)\)/.test(H), 'blocos lado a lado (2 por linha no celular)');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
