// Ranking da comunidade (09/12/2026): só créditos ganhos com atividades; comprados/presentes não contam.
import fs from 'fs';
const C = await import(new URL('../functions/_comunidade.js', import.meta.url).pathname);
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const N = { a: 'Ana', b: 'Bia', c: 'Caio', d: 'Duda', x: 'Xan' };
const L = (email, kind, delta, at = '2026-12-05') => ({ email, kind, delta, created_at: at });
const led = [L('a', 'cartao', 40), L('a', 'pix', 10), L('a', 'presente', 10), L('a', 'anual', 10), L('a', 'resenha', 3), L('a', 'dono', 50), L('a', 'estorno', 1),
  L('b', 'indicacao', 10), L('b', 'discussao', 5), L('c', 'discussao', 5), L('c', 'resenha', 3), L('d', 'resenha', 3, '2026-12-01'), L('x', 'indicacao', 10), L('z', 'indicacao', 10)];
let R = C.workRank(led, N, new Set(['x']));
ok(R[0].nick === 'Bia' && R[0].credits === 15, 'quem mais ganhou créditos participando fica em 1º');
ok(R.find((r) => r.nick === 'Ana').credits === 3, 'créditos comprados (cartão/Pix), presente, bônus Anual, cortesia e devolução não contam');
ok(R[1].nick === 'Caio' && R.findIndex((r) => r.nick === 'Duda') < R.findIndex((r) => r.nick === 'Ana'), 'empate: mais atividades, depois quem chegou antes');
ok(!R.some((r) => r.nick === 'Xan') && R.length === 4, 'banidos e pessoas sem apelido ficam de fora');
ok(C.workRank([L('a', 'resenha', 3), L('b', 'resenha', 3), L('c', 'cartao', 40)], N) === null, 'menos de 3 pessoas participando no mês: ranking não aparece');
ok(C.mesInicio(Date.parse('2026-12-09T12:00:00Z')) === '2026-12-01T03:00:00.000Z' && C.mesInicio(Date.parse('2027-01-01T01:00:00Z')) === '2026-12-01T03:00:00.000Z', 'mês contado no horário de Brasília');
const api = fs.readFileSync(new URL('../functions/api/comunidade.js', import.meta.url), 'utf8'), A = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), F = fs.readFileSync(new URL('../functions/_fdc.js', import.meta.url), 'utf8');
ok(/credit_ledger\?created_at=gte\.\$\{mesInicio\(\)\}&kind=in\.\(\$\{RANK_KINDS/.test(api) && /ranking: workRank\(led, nicks, banned\)/.test(api), 'comunidade busca só os créditos de atividades do mês');
ok(/Ranking da comunidade · este mês/.test(A) && /Créditos comprados e presentes de assinatura não entram/.test(A) && !/Ranking de escritores/.test(A), 'tela mostra o ranking do mês e avisa que compra não conta');
ok(/Créditos comprados, o presente de assinante e o bônus do plano Anual não contam/.test(F), 'chat explica a regra do ranking');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
