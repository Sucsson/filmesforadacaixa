// 12/12/2026 (André): valores de créditos e oferta de compra
import fs from 'fs';
let ok = 0, bad = 0; const t = (c, m) => { c ? ok++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const C = await import('../functions/_creditos.js');
const R = C.REWARDS;
t(R.GIFT === 0 && R.ANUAL === 5 && R.MENSAL === 3 && R.REVIEW === 0 && R.FIRST_REVIEW === 2 && R.FIRST_REVIEW_LINHAS === 7 && R.REFERRAL === 10 && R.DIA1 === 0, 'sem presente ao assinar, Anual +5, mês +3, só a 1ª resenha de 7+ linhas +2, amigo +10, sem bônus de 1º dia');
t(Object.values(C.PACOTES).length === 2 && C.PACOTES.c5.qty === 5 && C.PACOTES.c5.valor === 9.9 && C.PACOTES.c10.qty === 10 && C.PACOTES.c10.valor === 12.9, 'pacotes: 5 por R$ 9,90 e 10 por R$ 12,90');
const curta = 'Gostei muito do filme, recomendo.';
const longa = 'Um filme que começa como comédia e vira outra coisa no meio do caminho. '.repeat(6);
t(C.linhasResenha(curta) === 1 && C.linhasResenha(longa) >= 7 && C.linhasResenha('a\nb\nc\nd\ne\nf\ng') === 7, 'linhas contadas como no celular (cerca de 55 caracteres; cada parágrafo começa numa linha)');
const src = fs.readFileSync(new URL('../functions/_creditos.js', import.meta.url), 'utf8');
t(/select=id,film,body&order=created_at\.asc&limit=50`\)\.then\(\(rows\) => \(rows \|\| \[\]\)\.filter\(\(p\) => linhasResenha\(p\.body\) >= REWARDS\.FIRST_REVIEW_LINHAS\)/.test(src), 'bônus vai para a primeira resenha com 7 linhas ou mais');
t(C.PUBLIC_RULES.some((r) => r.k === 'resenha' && r.v === 2 && /mín\. 7 linhas/.test(r.s)) && C.PUBLIC_RULES.some((r) => r.k === 'anual' && r.v === 5) && !C.PUBLIC_RULES.some((r) => r.k === 'dia1'), 'carteira: card da 1ª resenha (mín. 7 linhas) e do Anual; sem o do 1º dia');
t(!C.PUBLIC_RULES.some((r) => r.k === 'resenhas'), 'sem o card "Cada resenha publicada"');
console.log(`\n${ok} ok, ${bad} falharam`); if (bad) process.exit(1);
