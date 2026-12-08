// 08/12/2026: modos de atendimento do chat — Poca (mais personalizado) e Jão (mais feijão). Escrita neutra nos dois.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const C = await import(ROOT + 'functions/api/chat.js');
ok(C.modoDe('jao') === 'jao' && C.modoDe('poca') === 'poca' && C.modoDe(undefined) === 'poca' && C.modoDe('x') === 'poca', 'modo: só "poca" ou "jao" (padrão Poca)');
ok(/PERSONALIZADA/.test(C.MODOS.poca) && /Grau de Feijão ALTO/.test(C.MODOS.jao), 'Poca prioriza o gosto da pessoa; Jão prioriza Grau de Feijão alto');
const src = fs.readFileSync(ROOT + 'functions/api/chat.js', 'utf8');
ok(/MODOS\[modoDe\(body\.modo\)\] \+ ' ' \+ MODO_NEUTRO/.test(src) && /tom neutro, sem personagem/.test(src), 'instrução do modo vai em toda resposta, com escrita neutra');
ok(/'feijão ' \+ grauPublico\(d\[0\]\) \+ '\/10'/.test(src), 'catálogo da IA traz o Grau de Feijão publicado de cada filme');
const html = fs.readFileSync(ROOT + 'public/index.html', 'utf8'), app = fs.readFileSync(ROOT + 'public/app.js', 'utf8');
ok(/id="chModo"[\s\S]{0,200}data-modo="poca"[\s\S]{0,200}Modo Poca[\s\S]{0,200}data-modo="jao"[\s\S]{0,200}Modo Jão/.test(html), 'chat: seletor Modo Poca / Modo Jão');
ok(/modo: getModo\(\)/.test(app) && /pcf:modo/.test(app), 'o modo escolhido fica no aparelho e vai junto de cada mensagem');
ok(/fab-jao\.webp/.test(app) && /#chatFab img, #chatShow img/.test(app), 'no Modo Jão a bolinha do chat mostra o feijão');
ok(fs.existsSync(ROOT + 'public/cena/fab-poca.webp') && fs.existsSync(ROOT + 'public/cena/fab-jao.webp'), 'desenhos da pipoca e do feijão (da capa) para a bolinha');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
