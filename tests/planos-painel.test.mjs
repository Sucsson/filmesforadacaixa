// Painel › Assinantes › 📅 Mensal × Anual (09/12/2026): quem está em cada plano e projeção por plano.
import fs from 'fs';
const R = new URL('../functions', import.meta.url).pathname;
const P = new URL('../public', import.meta.url).pathname;
const N = await import(R + '/_negocio.js');
const L = await import(R + '/_planos_painel.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('✓', m); } else { fail++; console.log('✗', m); } };
const D = 864e5, iso = (t) => new Date(t).toISOString();
const now = Date.parse('2026-12-09T22:00:00-03:00');
const pay = (id, email, t, amount) => ({ id, kind: 'assinatura', email, preapproval_id: 'P-' + email, status: 'approved', amount, fee: 0, net: amount, refunded: 0, date_created: iso(t), date_approved: iso(t), date_updated: iso(t) });
const subs = (es) => es.map((e) => ({ email: e, status: 'authorized', until: iso(now + 20 * D), preapproval_id: 'P-' + e }));
const mk = (pays, es, extra = {}) => N.base({ now, pays, subs: subs(es), ...extra });

// 1. Carteira: um em cada plano
// (1º pagamento de todos há mais de 90 dias: sem "novos" na projeção)
const B = mk([pay('0', 'fund@x', now - 130 * D, 9.99), pay('1', 'fund@x', now - 10 * D, 9.99), pay('0b', 'men@x', now - 125 * D, 12.9), pay('2', 'men@x', now - 5 * D, 12.9), pay('3', 'anu@x', now - 200 * D, 99.9)], ['fund@x', 'men@x', 'anu@x']);
const C = L.carteira(B);
ok(C.total === 3 && C.n.mensal === 1 && C.n.anual === 1 && C.n.fundador === 1, 'conta 1 pagante em cada plano');
ok(Math.abs(C.mrrTotal - 31.21) < 0.011 && Math.abs(C.mrr.anual - 8.33) < 0.011, 'MRR por plano: anual entra como ÷ 12');
ok(C.pctAnual === 33.3, '% da base no Anual');
const anu = C.lista.find((x) => x.email === 'anu@x'), men = C.lista.find((x) => x.email === 'men@x');
ok(anu.valor === 99.9 && Math.abs(Date.parse(anu.proxima) - L.addMeses(now - 200 * D, 12)) < 1000, 'Anual: próxima cobrança 12 meses depois da última');
ok(Math.abs(Date.parse(men.proxima) - L.addMeses(now - 5 * D, 1)) < 1000, 'Mensal: próxima cobrança 1 mês depois da última');
ok(C.lista[0].plano === 'mensal' && C.lista[1].plano === 'anual' && C.lista[2].plano === 'fundador', 'lista agrupada por plano');
ok(L.addMeses(Date.parse('2027-01-31T12:00:00-03:00'), 1) === Date.parse('2027-02-28T12:00:00-03:00'), 'soma de meses respeita o fim do mês');

// 2. Projeção sem churn e sem novos: caixa previsível
const J = L.projecaoPlanos(B);
const a12 = J.acumulado.find((a) => a.meses === 12);
ok(J.meses.length === 12 && J.meses[0].mes === '2026-12' && J.meses[0].parcial, '12 meses a partir do mês atual');
ok(a12.anual === 99.9 && J.renovacoesAnuais.length === 1 && J.renovacoesAnuais[0].chance === 100, 'Anual: uma renovação de R$ 99,90 em 12 meses (sem churn = 100%)');
ok(Math.abs(a12.mensal - 11 * 12.9) < 0.02 && Math.abs(a12.fundador - 12 * 9.99) < 0.02, 'Mensal (já cobrado em 04/12): 11 cobranças até nov/27; fundador (vence 29/12): 12');
ok(J.meses[0].pagantes.total === 3 && J.meses[11].pagantes.total === 3, 'pagantes esperados: 3 do começo ao fim, sem churn');
ok(J.meses.every((m) => Math.abs(m.caixa.total - (m.caixa.mensal + m.caixa.anual + m.caixa.fundador)) < 0.011), 'total do mês = soma dos planos');

// 3. Renovação agendada no CNPJ: fundador que escolheu o Anual
const ag = [{ email: 'fund@x', situacao: 'renovou', renovacao: { plano: 'anual', valor: 99.9, primeira: iso(now + 20 * D), proxima: iso(now + 20 * D) } }];
const J2 = L.projecaoPlanos(B, ag);
const b12 = J2.acumulado.find((a) => a.meses === 12);
ok(J2.hoje.agendadas === 1 && J2.hoje.lista.find((x) => x.email === 'fund@x').agendada.plano === 'anual', 'renovação agendada aparece na lista');
ok(b12.fundador === 0 && Math.abs(b12.anual - 2 * 99.9) < 0.02, 'a partir da renovação, o fundador sai do R$ 9,99 e paga o Anual');
ok(J2.meses[11].pagantes.anual === 2 && J2.meses[11].pagantes.fundador === 0, 'pagantes: fundador passa a contar no Anual');
ok(L.projecaoPlanos(B, [{ email: 'fund@x', situacao: 'checkout_aberto', renovacao: { plano: 'anual', valor: 99.9 } }]).hoje.agendadas === 0, 'checkout só aberto (não concluído) não conta como agendado');

// 4. Churn e novos assinantes
const B3 = mk([pay('1', 'a@x', now - 40 * D, 12.9), pay('2', 'a@x', now - 10 * D, 12.9), pay('3', 'b@x', now - 30 * D, 99.9), pay('4', 'c@x', now - 20 * D, 12.9), pay('5', 'd@x', now - 60 * D, 12.9)], ['a@x', 'b@x', 'c@x'],
  { hist: [{ email: 'd@x', status_from: 'authorized', status_to: 'cancelled', source: 'webhook', created_at: iso(now - 15 * D) }] });
const NV = L.mixNovos(B3);
ok(NV.n === 4 && Math.abs(NV.pct.anual - 0.25) < 1e-9, 'mistura dos novos: 1 de 4 no Anual nos últimos 90 dias');
const J3 = L.projecaoPlanos(B3);
ok(/Churn mensal: [1-9]/.test(J3.premissas[0]) && J3.meses[11].pagantes.mensal > 0, 'com cancelamento, churn entra nas premissas');
ok(J3.meses[1].caixa.anual > 0, 'novos no Anual geram caixa já no mês seguinte');
const semNovos = L.projecaoPlanos(mk([pay('1', 'a@x', now - 200 * D, 12.9)], []));
ok(semNovos.hoje.total === 0 && semNovos.acumulado[2].total === 0, 'sem pagantes e sem novos: tudo zero');

// 5. Painel e endpoint
const A = fs.readFileSync(P + '/admin.html', 'utf8');
ok(/<a href="#planos"><i>📅<\/i>Mensal × Anual<\/a>/.test(A) && /<section class="sec" id="planos">/.test(A) && /id="plnCard"/.test(A), 'sub-guia e seção no módulo Assinantes');
ok(/fetch\('\/api\/admin\/planos'/.test(A) && /drawMig\(\); drawPlanos\(\);/.test(A), 'o Painel carrega o quadro');
const E = fs.readFileSync(R + '/api/admin/planos.js', 'utf8');
ok(/isAdmin\(user, env\)/.test(E) && /403/.test(E), 'endpoint só para o dono');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
