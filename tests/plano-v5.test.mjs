// Plano de Execução V5 (11/12/2026): resgate progressivo dos 3 ingressos (1º pela trilha, 2º na conversa com o curador,
// 3º com contraste), consolidado da maratona com textos montados pelos dados reais, gancho do tempo livre e planos;
// bloco Premissa · Emoção · Feijão nos ingressos; eixos acendendo no quiz; e-mails da recuperação.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const R = ROOT + '/functions';
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const { chooseNext, lerTexto, ajustar, eixos, FAIXA, choose3 } = await import(R + '/_trilha.js');
const { estadoTrilha } = await import(R + '/api/trilha.js');
const { textoRecup } = await import(R + '/_recupera.js');
const { grauPublico } = await import(R + '/_grau.js');
const { KINDS } = await import(R + '/_metricas.js');
const { PESADO } = await import(R + '/_pesado.js');

// 1. Regras da escolha (servidor, sem IA)
ok(FAIXA(2) === 'Grau de feijão baixo' && FAIXA(5) === 'Grau de feijão médio' && FAIXA(7) === 'Grau de feijão alto' && FAIXA(9) === 'Grau de feijão extremo' && FAIXA(0) === '', 'faixas do Grau de feijão: 1–3 · 4–6 · 7–8 · 9–10');
const r1 = lerTexto('quero algo bem estranho pra dar risada, sem terror e curtinho');
ok(r1.aj.s === 'r' && r1.aj.f === '+' && r1.aj.ev === 't' && r1.aj.tm === 'c' && r1.entendi.length === 4, 'texto livre: entende emoção, feijão, o que evitar e tempo');
ok(lerTexto('pouco tempo hoje').aj.p === undefined, '"pouco tempo" não vira premissa de tempo');
ok(lerTexto('blá blá').entendi.length === 0, 'sem pistas: nada inventado');
ok(ajustar('re-T-x-n-x-x-m', { k: 'feijao', d: '+' }).A[2] === 'x' && ajustar('re-T-e-n-x-x-m', { k: 'feijao', d: '-' }).A[2] === 'c', 'ajuste de feijão sobe ou desce a faixa pedida');
let semRep = true, menos = 0, mais = 0, tot = 0, pesado = 0, contraste = 0;
for (let i = 0; i < 60; i++) {
  const a = ['re-T-e-n-x-x-m', 'g-S-x-t-c-o-l', 'b-*-e-tv-n-x-c', 'p-R-c-n-m-b-m'][i % 4];
  const c = choose3(a, Math.random, { pesado: PESADO })[0].d[0], g1 = grauPublico(c);
  const up = chooseNext(a, [c], { k: 'feijao', d: '+' }), dn = chooseNext(a, [c], { k: 'feijao', d: '-' });
  if (up.d[0] === c || dn.d[0] === c) semRep = false;
  if (g1 && grauPublico(up.d[0])) { tot++; if (grauPublico(up.d[0]) > g1 || g1 >= 9) mais++; if (grauPublico(dn.d[0]) < g1 || g1 <= 2) menos++; }
  if (a.split('-')[3].includes('v') && PESADO[up.d[0]]) pesado++;
  const s3 = chooseNext(a, [c, up.d[0]], { k: 'contraste' });
  if (s3 && ![c, up.d[0]].includes(s3.d[0])) contraste++;
}
ok(semRep, 'o próximo ingresso nunca repete o anterior');
ok(tot > 20 && mais / tot >= 0.85 && menos / tot >= 0.85, `"mais feijão" e "menos feijão" respeitam o 1º ingresso (${mais}/${tot} · ${menos}/${tot})`);
ok(pesado === 0, 'quem pediu para evitar violência não recebe filme pesado no ajuste');
ok(contraste === 60, 'o 3º (contraste) sempre traz um filme novo');
const e = eixos('O Anjo Exterminador (1962)', 'b-S-x-n-x-x-m');
ok(e.ex === 'b' && e.pm === 'E', 'eixos do ingresso: a emoção pedida e a premissa da categoria do filme (a mesma da faixa)');
ok(JSON.stringify(estadoTrilha([{ source: 'trilha', title: 'A' }, { source: 'chat', conv_id: 'trilha:3:p', title: 'C' }, { source: 'chat', conv_id: 'trilha:2', title: 'B' }])) === JSON.stringify({ titles: ['A', 'B'], pend: [3] }), 'estado: resgatados em ordem e os guardados à parte');
ok(KINDS.trilha_resgate === 3 && KINDS.trilha_passo >= 3, 'métricas trilha_resgate e trilha_passo 3 aceitas');

// 2. E-mails
const site = 'https://s.test';
const e1 = textoRecup(1, { titulos: ['Filme A (2001)'], pend: 2, grau: 7, site, sair: '#' });
ok(/2 ingressos grátis para resgatar/.test(e1.paras.join(' ')) && e1.cta[0] === 'Resgatar meus ingressos', 'e-mail 1 lembra dos ingressos ainda guardados');
const e1b = textoRecup(1, { titulos: ['A', 'B', 'C'], pend: 0, grau: 7, site, sair: '#' });
ok(!/para resgatar/.test(e1b.paras.join(' ')) && e1b.cta[0] === 'Ver minhas indicações', 'sem ingressos guardados, o e-mail 1 continua como antes');
const e3 = textoRecup(3, { titulos: [], site, sair: '#' });
ok(/tempo livre da semana é curto, errar a escolha de um filme pode custar seu único momento de lazer/.test(e3.paras[0]) && /atendimento personalizado com o curador/.test(e3.paras.join(' ')), 'e-mail 3 abre com o gancho do tempo livre');
const RC = fs.readFileSync(R + '/_recupera.js', 'utf8'), VOD = fs.readFileSync(R + '/api/admin/vod.js', 'utf8');
ok(/:p\$\/\.test/.test(RC) && /:p\$\/\.test/.test(VOD), 'ingresso ainda guardado não entra no e-mail nem na demanda do "onde assistir"');

// 3. Tela: substituída pelo funil da Maratona (12/12/2026): o 2º sai pelo Chat em 2 seções e o 3º pelos Filtros. Ver tests/funil-maratona.test.mjs.
console.log(f ? `${f} falharam` : 'todos ok'); process.exit(f ? 1 : 0);
