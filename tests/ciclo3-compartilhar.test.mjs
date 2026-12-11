// Ciclo 3 (11/12/2026): "Compartilhar" no card do assinante gera uma imagem para stories (arte da premissa, sem cartaz)
// e leva o link de indicação da pessoa. Conta grátis não tem o botão. ?so=ref na carteira só devolve o link.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
const A = fs.readFileSync(ROOT + 'public/app.js', 'utf8');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
ok(/\$\{FULL\(\) \? `<button type="button" class="shb" data-share=/.test(A), 'botão 📤 só no card de assinante');
ok(/data-share="\$\{esc\(d\[0\]\)\}">📤 Compartilhar/.test(A), 'botão também no filme sorteado');
ok(/if \(!d \|\| !FULL\(\)\) return;/.test(A), 'compartilhar recusa conta sem assinatura');
const sh = A.slice(A.indexOf('async function shImage'), A.indexOf('function shAviso'));
ok(!/<img|poster|tmdb|image\.tmdb/i.test(sh), 'imagem sem cartaz real do filme');
ok(/SIGA @PIPOCACOMFEIJAO1/.test(sh) && /pipocacomfeijao\.com\.br/.test(sh) && !/'Critério na curadoria e caos na combinação'/.test(sh), 'imagem leva o Instagram e o endereço, sem a frase (11/12, André)');
ok(/api\('\/api\/carteira\?so=ref'\)/.test(A), 'texto usa o link de indicação');
ok(!/[Mm]odo (Pipoca|Feijão)/.test(sh), 'sem modo Pipoca/Feijão');
const { KINDS, REF_KINDS } = await import(ROOT + 'functions/_metricas.js');
ok(KINDS.compartilhar === 3 && REF_KINDS.includes('compartilhar'), 'métrica compartilhar registrada');
// carteira ?so=ref
const C = fs.readFileSync(ROOT + 'functions/api/carteira.js', 'utf8');
const so = C.slice(C.indexOf("get('so') === 'ref'"), C.indexOf('  try {\n    if (sub && !isAdmin'));
ok(/if \(!sub\) return json\(\{ ref: null \}\)/.test(so) && !/PATCH|checkRewards/.test(so), '?so=ref: só assinante, sem marcar avisos nem checar recompensas');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
