// 08/12/2026: o item Reconhecimento dos membros (nº 2) da Comunidade ressalta os créditos com os valores públicos reais; a recompensa dos 10 HYPAR (sigilosa) nunca aparece.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const { REWARDS } = await import(ROOT + 'functions/_creditos.js');
const html = fs.readFileSync(ROOT + 'public/index.html', 'utf8');
const m = html.match(/<ul class="cmcr">([\s\S]*?)<\/ul>/);
ok(!!m, 'Reconhecimento dos membros tem a lista de créditos');
const v = m ? [...m[1].matchAll(/class="cmcv">\+(\d+)</g)].map((x) => +x[1]) : [];
// 10/12/2026: sem a recompensa de discussão (as discussões saíram do site)
const esperado = [REWARDS.GIFT, REWARDS.FIRST_REVIEW, REWARDS.REFERRAL, REWARDS.REVIEW].sort((x, y) => y - x);
ok(v.join() === esperado.join(), `valores iguais aos do sistema, do maior para o menor (${esperado.map((n) => '+' + n).join(', ')})`);
const comu = html.slice(html.indexOf('id="comu"'), html.indexOf('</section>', html.indexOf('id="comu"')));
ok(!new RegExp(`${REWARDS.HYPE_AT}\\s*HYPAR|\\+${REWARDS.HYPE_MILESTONE}[^0-9][^<]*HYPAR`).test(comu), 'recompensa sigilosa dos 10 HYPAR não aparece na Comunidade');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
