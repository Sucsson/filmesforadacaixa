// 08/12/2026: o item Reconhecimento dos membros (nº 2) da Comunidade ressalta os créditos com os valores públicos reais; a recompensa dos 10 HYPAR (sigilosa) nunca aparece.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const { REWARDS } = await import(ROOT + 'functions/_creditos.js');
const html = fs.readFileSync(ROOT + 'public/index.html', 'utf8');
// 10/12/2026 (Ciclo 1, Comunidade enxuta na vitrine): a lista de créditos saiu da página de entrada; os valores ficam na página /assinatura (perguntas frequentes)
ok(!/<ul class="cmcr">/.test(html), 'vitrine da Comunidade sem a lista de créditos');
const as = html.slice(html.indexOf('id="assinatura"'), html.indexOf('</section>', html.indexOf('id="assinatura"')));
ok(as.includes(`ganha ${REWARDS.GIFT} ao assinar (${REWARDS.GIFT + REWARDS.ANUAL} no Anual), mais ${REWARDS.MENSAL} todo mês de assinatura (valem até o fim do mês, não acumulam), ${REWARDS.FIRST_REVIEW} pela primeira resenha publicada (com no mínimo ${REWARDS.FIRST_REVIEW_LINHAS} linhas) e ${REWARDS.REFERRAL} por amigo`), 'valores dos créditos (iguais ao código) nas perguntas frequentes da assinatura');
const comu = html.slice(html.indexOf('id="comu"'), html.indexOf('</section>', html.indexOf('id="comu"')));
ok(!new RegExp(`${REWARDS.HYPE_AT}\\s*HYPAR|\\+${REWARDS.HYPE_MILESTONE}[^0-9][^<]*HYPAR`).test(comu), 'recompensa sigilosa dos 10 HYPAR não aparece na Comunidade');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
