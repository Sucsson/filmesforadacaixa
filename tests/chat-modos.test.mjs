// 08/12/2026: modos de atendimento do chat — Poca (mais personalizado) e Jão (mais feijão). Escrita neutra nos dois.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const C = await import(ROOT + 'functions/api/chat.js');
ok(C.modoDe('jao') === 'jao' && C.modoDe('poca') === 'poca' && C.modoDe(undefined) === 'poca' && C.modoDe('x') === 'poca', 'modo: só "poca" ou "jao" (padrão Poca)');
ok(/PERSONALIZADA/.test(C.MODOS.poca) && /PRIMEIRO o pedido/.test(C.MODOS.jao) && /subordinada à pertinência/.test(C.MODOS.jao) && /Grau de Feijão mais alto/.test(C.MODOS.jao), 'Poca prioriza o gosto da pessoa; Jão: o pedido primeiro, depois o grau mais alto (ousadia subordinada à pertinência)');
const src = fs.readFileSync(ROOT + 'functions/api/chat.js', 'utf8');
ok(/MODOS\[modoDe\(body\.modo\)\] \+ ' ' \+ MODO_NEUTRO/.test(src) && /tom neutro, sem personagem/.test(src), 'instrução do modo vai em toda resposta, com escrita neutra');
ok(/'feijão ' \+ grauPublico\(d\[0\]\) \+ '\/10'/.test(src), 'catálogo da IA traz o Grau de Feijão publicado de cada filme');
const html = fs.readFileSync(ROOT + 'public/index.html', 'utf8'), app = fs.readFileSync(ROOT + 'public/app.js', 'utf8');
ok(/id="chModo"[\s\S]{0,300}data-modo="poca"[\s\S]{0,200}>Modo<img src="\/cena\/fab-poca\.webp"[\s\S]{0,300}data-modo="jao"[\s\S]{0,200}>Modo<img src="\/cena\/fab-jao\.webp"/.test(html), 'chat: seletor "Modo" + desenho da pipoca / "Modo" + desenho do feijão');
{ const vis = (html.match(/id="chModo"[\s\S]*?<\/div>/) || [''])[0] + app.match(/const MODO_TX = [^\n]+/)[0]; ok(!/Poca|Jão/.test(vis), 'sem os nomes Poca e Jão no que aparece para a pessoa'); }
ok(!/Poca|Jão/.test(src.match(/export const MODOS = \{[\s\S]*?\};/)[0]), 'a IA também não recebe os nomes dos personagens');
ok(/modo: getModo\(\)/.test(app) && /pcf:modo/.test(app), 'o modo escolhido fica no aparelho e vai junto de cada mensagem');
ok(/fab-jao\.webp/.test(app) && /#chatFab img, #chatShow img/.test(app), 'no modo feijão a bolinha do chat mostra o feijão');
ok(fs.existsSync(ROOT + 'public/cena/fab-poca.webp') && fs.existsSync(ROOT + 'public/cena/fab-jao.webp'), 'desenhos da pipoca e do feijão (da capa) para a bolinha');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
