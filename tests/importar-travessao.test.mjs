// 10/12/2026: Copilot responde "Título (ano) - plataformas", sem barras e às vezes sem FIM
import assert from 'node:assert';
const I = await import('../functions/_importar.js');
const atual = { 'Eega (2012)': { br: [] }, 'Forgotten (2017)': { br: [] } };
const txt = 'PCF-IMPORT v1 ONDE\nEega (2012) - Prime Video\nForgotten (2017) – Netflix\nFilme Inexistente (1999) - MUBI\n';
let ok = 0, falhas = 0;
const t = (n, f) => { try { f(); ok++; console.log('✅', n); } catch (e) { falhas++; console.log('❌', n, e.message); } };
const P = I.previa(txt, { fonte: 'Copilot', atual });
t('lê linhas com travessão em vez de barra, sem FIM', () => { assert.strictEqual(P.onde.length, 3); });
t('Eega vai para Prime Video', () => { const l = P.onde.find((x) => x.titulo === 'Eega (2012)'); assert.strictEqual(l.st, 'ok'); assert.strictEqual(l.plataformas[0].s, 'Prime Video'); });
t('travessão longo também funciona', () => { const l = P.onde.find((x) => x.titulo === 'Forgotten (2017)'); assert.strictEqual(l.plataformas[0].s, 'Netflix'); });
t('título fora do acervo é ignorado', () => { const l = P.onde.find((x) => x.titulo.startsWith('Filme Inexistente')); assert.strictEqual(l.st, 'fora'); });
t('sem cabeçalho também lê', () => { const Q = I.previa('Eega (2012) - Netflix\n', { fonte: 'Copilot', atual }); assert.strictEqual(Q.onde.length, 1); });
// 10/12/2026: acha pelo título original e sem o ano
t('acha pelo título original, sem ano e com "Título / Original (ano)"', () => {
  assert.strictEqual(I.acharNoAcervo('La Casa Lobo (2018)'), 'A Casa Lobo (2018)');
  assert.strictEqual(I.acharNoAcervo('A Casa Lobo'), 'A Casa Lobo (2018)');
  assert.strictEqual(I.acharNoAcervo('Predestination (2014)'), 'O Predestinado (2014)');
  assert.strictEqual(I.acharNoAcervo('Sede de Sangue / Thirst (2009)'), 'Sede de Sangue (2009)');
  assert.strictEqual(I.acharNoAcervo('Fingers (1978)'), null); // ano diferente: não é o mesmo filme
});
console.log(falhas ? 'FALHOU' : 'OK', ok, falhas); if (falhas) process.exit(1);
