// 10/12/2026: o André manteve só o feijão como identidade visual. Acabou a escolha "modo pipoca / modo feijão":
// o chat usa um critério único (o pedido e o gosto da pessoa primeiro; entre os que combinam, mais feijão) e escrita neutra.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const C = await import(ROOT + 'functions/api/chat.js');
ok(C.modoDe('jao') === 'feijao' && C.modoDe('poca') === 'feijao' && C.modoDe(undefined) === 'feijao', 'qualquer modo antigo vira o critério único');
ok(/PRIMEIRO o pedido e o gosto/.test(C.MODO_UNICO) && /PERFIL DE GOSTO/.test(C.MODO_UNICO) && /Grau de Feijão mais alto/.test(C.MODO_UNICO) && /subordinada à pertinência/.test(C.MODO_UNICO), 'critério único: pedido e gosto primeiro, depois mais feijão (ousadia subordinada à pertinência)');
const src = fs.readFileSync(ROOT + 'functions/api/chat.js', 'utf8');
ok(/MODOS\[modoDe\(body\.modo\)\] \+ ' ' \+ MODO_NEUTRO/.test(src) && /tom neutro, sem personagem/.test(src), 'o critério vai em toda resposta, com escrita neutra');
ok(/'feijão ' \+ grauPublico\(d\[0\]\) \+ '\/10'/.test(src), 'catálogo da IA traz o Grau de Feijão publicado de cada filme');
ok(!/Poca|Jão/.test(C.MODO_UNICO), 'a IA não recebe nomes de personagem');
const html = fs.readFileSync(ROOT + 'public/index.html', 'utf8'), app = fs.readFileSync(ROOT + 'public/app.js', 'utf8');
ok(!/id="chModo"/.test(html) && !/MODO_TX|setModo|drawModo/.test(app), 'sem o seletor de modo no chat');
ok(/function FAB_IMG\(\) \{ return '\/cena\/fab-jao\.webp(\?v=\d+)?'; \}/.test(app) && /#chatFab img, #chatShow img/.test(app), 'a bolinha do chat é sempre o feijão');
ok(!fs.existsSync(ROOT + 'public/cena/fab-poca.webp') && !fs.existsSync(ROOT + 'public/cena/pipoca.webp') && fs.existsSync(ROOT + 'public/cena/fab-jao.webp') && fs.existsSync(ROOT + 'public/cena/feijao-solo.webp'), 'desenhos da pipoca removidos; o feijão fica');
ok(!/fab-poca|pipoca\.webp|class="cpp"|cpPoca/.test(html + app), 'nenhuma referência ao desenho da pipoca no site');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
