// Ciclo 1 (10/12/2026, D1/D5 do André): card de demonstração = ingresso de um filme que a trilha já entrega
// (O Anjo Exterminador), sem botões nem avaliação; e o selo do Grau de feijão no ingresso real da trilha.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
const H = fs.readFileSync(ROOT + 'public/index.html', 'utf8'), A = fs.readFileSync(ROOT + 'public/app.js', 'utf8');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const DEMO = JSON.parse(A.match(/const DEMO = \{ f: (\{.*?\}), why:/)[1]);
const CAT = (await import(ROOT + 'functions/_catalog.js')).default;
const { grauPublico } = await import(ROOT + 'functions/_grau.js');
const { Q, choose } = await import(ROOT + 'functions/_trilha.js');
const d = CAT.find((x) => x[0] === DEMO.t);
ok(!!d && d[4] === DEMO.y && d[5] === DEMO.c && d[7] === DEMO.s && d[8] === DEMO.g, 'dados do card de demonstração iguais ao acervo (título, ano, país, gênero, sinopse)');
ok(grauPublico(DEMO.t) === DEMO.fe, 'Grau de feijão do card igual ao publicado');
let entrega = false; const go = (i, a) => { if (entrega) return; if (i === 7) { if (choose(a, () => 0).d[0] === DEMO.t) entrega = true; return; } for (const c of Q[i]) go(i + 1, a + c); }; go(0, '');
ok(entrega, 'o filme do card é um que a trilha de fato entrega (não é indicação grátis extra)');
ok((H.match(/data-demo/g) || []).length === 1 && /<section class="vsec hdemo"[^>]*><p class="vkick">Você resgatou seu ingresso!<\/p><div class="hdx"><div class="democ tilt" data-demo>/.test(H), 'um único ingresso de exemplo, logo abaixo do topo (11/12/2026, home enxuta)');
ok(/\$\{demo( \|\| pre)? \? '' : `<div class="row" data-t=/.test(A) && /demo \? 'Exemplo de ingresso'/.test(A), 'card de demonstração sem botões nem avaliação, com o rótulo "Exemplo de ingresso" e "Você resgatou seu ingresso!" acima dele (André, 11/12/2026)');
ok(/gd\[22\] = f\.fe; return grauHTML\(gd\)/.test(A), 'ingresso mostra o selo do Grau de feijão');
const T = fs.readFileSync(ROOT + 'functions/api/trilha.js', 'utf8');
ok(/fe: grauPublico\(d\[0\]\)/.test(T), 'servidor da trilha manda o Grau de feijão publicado no ingresso');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
