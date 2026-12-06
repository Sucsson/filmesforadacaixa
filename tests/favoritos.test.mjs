// Favoritos do Público: só títulos do catálogo, com votos suficientes e maioria de 👍; ordem por confiança (Wilson).
const R = new URL('../functions', import.meta.url).pathname;
const CATALOG = (await import(R + '/_catalog.js')).default;
const { publicFavs } = await import(R + '/api/favs.js');
const [A, B, C, E] = CATALOG.slice(0, 4).map((d) => d[0]);
const st = (n, marks) => Array.from({ length: n }, () => ({ marks }));
let pass = 0, fail = 0; const ok = (c, name) => { if (c) { pass++; console.log('✅', name); } else { fail++; console.log('❌', name); } };

let L = publicFavs([...st(2, { [A]: 'bom' })]);
ok(L.length === 0, 'com menos de 3 votos não entra (nada inventado)');
L = publicFavs([...st(3, { [A]: 'bom' }), ...st(9, { [B]: 'bom' }), { marks: { [B]: 'ruim' } }]);
ok(L.map((x) => x.t).join() === [B, A].join(), '9 de 10 positivos fica à frente de 3 de 3');
L = publicFavs([...st(3, { [C]: 'bom' }), ...st(3, { [C]: 'ruim' })]);
ok(!L.some((x) => x.t === C), 'título dividido (50%) não entra');
L = publicFavs([...st(5, { 'Filme Que Não Existe': 'bom' }), ...st(4, { [E]: 'bom' }), { marks: null }, {}]);
ok(L.length === 1 && L[0].t === E, 'ignora títulos fora do catálogo e marcas vazias');
console.log(`\n${pass} ok, ${fail} falharam`);
if (fail) process.exit(1);
