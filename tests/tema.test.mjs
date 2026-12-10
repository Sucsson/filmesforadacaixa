// Botão de modo claro/escuro (10/12/2026).
import fs from 'fs';
const P = new URL('../public', import.meta.url).pathname;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('✓', m); } else { fail++; console.log('✗', m); } };
const H = fs.readFileSync(P + '/index.html', 'utf8'), A = fs.readFileSync(P + '/app.js', 'utf8');
ok(H.indexOf('pcf:tema') > -1 && H.indexOf('pcf:tema') < H.indexOf('<body'), 'tema escolhido aplicado no <head>, antes do primeiro desenho (sem piscar)');
ok(/<button type="button" class="ent tema" id="tema"[^>]*>☀️<\/button><button type="button" class="ent" id="entrar">/.test(H), 'botão ☀️/🌙 no topo, ao lado de Entrar/Sair (visitante e logado)');
ok(/:root\[data-theme=light\]\{color-scheme:light\}:root\[data-theme=dark\]\{color-scheme:dark\}/.test(H), 'o CSS troca as cores pelo data-theme');
ok(/localStorage\.setItem\('pcf:tema', novo\)/.test(A) && /b\.textContent = escuro \? '☀️' : '🌙'/.test(A), 'a escolha fica guardada no aparelho e o ícone mostra o modo para onde vai');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
