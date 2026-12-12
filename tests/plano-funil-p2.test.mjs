// 11/12/2026 (Plano de Execução · Funil de Vendas e Conversão, parte 2): planos, créditos como bônus e checkout.
// Nenhuma regra de cobrança mudou: preços lidos de PLANOS, cartão pelo Mercado Pago, fundador fora da página pública.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
const H = fs.readFileSync(ROOT + 'public/index.html', 'utf8');
const { PLANOS } = await import(ROOT + 'functions/_lib.js');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const brl = (v) => v.toFixed(2).replace('.', ',');
const as = H.slice(H.indexOf('<section class="vsec assin"'), H.indexOf('</section>', H.indexOf('<section class="vsec assin"')));
const mes = brl(Math.ceil((PLANOS.anual.valor / 12) * 100) / 100);

ok(as.includes(`<b>R$ ${mes}</b>/mês`) && as.includes(`Cobrado <b>R$ ${brl(PLANOS.anual.valor)}</b> uma vez por ano`), `Anual com R$ ${mes}/mês em destaque e o total à vista logo abaixo`);
ok(/Melhor custo-benefício · Economize 35%/.test(as) && !/Mais escolhido/.test(as), 'selo do Anual sem afirmar "mais escolhido" (não há dado para isso)');
ok(as.includes(`Assinar o Anual · R$ ${brl(PLANOS.anual.valor)}/ano`) && as.includes(`Assinar o Mensal · R$ ${brl(PLANOS.mensal.valor)}/mês`), 'botões dizem o plano e o valor cobrado');
ok(/3 créditos de atendimento personalizado com o curador todo mês \+ 5 de bônus ao assinar/.test(as) && /3 créditos de atendimento personalizado com o curador todo mês</.test(as), 'créditos como atendimento com o curador: 3 por mês, +5 de bônus no Anual (12/12/2026)');
ok(/<b>3 créditos todo mês<\/b> de assinatura e, no Anual, <b>5 de bônus<\/b>/.test(as) && /ganha créditos de graça ao publicar resenhas e indicar amigos/.test(as) && /Cada filme indicado pelo curador usa 1 crédito/.test(as), 'créditos como bônus, sem esconder a regra de 1 por filme indicado');
ok(/<ul class="seals">/.test(as) && /7 dias para desistir/.test(as) && /Cancele quando quiser/.test(as) && /assim que o pagamento é confirmado/.test(as), 'selos de confiança abaixo dos planos (sem prometer o que não acontece)');
ok(!/incondicional|1 clique/.test(H), 'sem "garantia incondicional" nem "cancele com 1 clique" (o cancelamento é pelo Mercado Pago)');
ok(!/9,99/.test(as), 'preço de fundador fora da página pública');
const dlg = H.slice(H.indexOf('<dialog class="md apoio"'), H.indexOf('</dialog>', H.indexOf('<dialog class="md apoio"')));
ok((dlg.match(/<li><i aria-hidden="true">/g) || []).length >= 4 && /Cancele quando<br>quiser/.test(dlg) && /repeat\(4,1fr\)/.test(H), 'janela de assinatura com os 4 selos (seguro, na hora, 7 dias, cancele quando quiser)');
ok(/Dica rápida:<\/b> use o mesmo e-mail da sua conta do Mercado Pago/.test(dlg) && /💡 Sua conta do Mercado Pago usa outro e-mail\? Informe aqui/.test(dlg), 'dica do e-mail do Mercado Pago em tom amigável');

ok(!/ingresso de cinema por mês/.test(as), 'sem a comparação com o ingresso de cinema (André, 11/12/2026)');
console.log(f ? `\n${f} falha(s)` : '\nTudo certo.');
process.exit(f ? 1 : 0);
