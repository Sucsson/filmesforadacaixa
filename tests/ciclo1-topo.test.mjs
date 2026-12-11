// Ciclo 1 · parte 1 (10/12/2026, decisões do André D2, D4, D6 e D7): topo do visitante, texto das novidades,
// zoom liberado, sem "Melhores escritores" e sem "Desafio do Mês · Em breve".
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
const H = fs.readFileSync(ROOT + 'public/index.html', 'utf8'), A = fs.readFileSync(ROOT + 'public/app.js', 'utf8');
const T = fs.readFileSync(ROOT + 'public/termos.html', 'utf8'), P = fs.readFileSync(ROOT + 'public/admin.html', 'utf8');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const hero = H.slice(H.indexOf('<div class="hero" id="hero">'), H.indexOf('</div>', H.indexOf('<div class="hero" id="hero">')));
const txt = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const ordem = ['Pra quem já enjoou do feijão com arroz e quer ir além da pipoca com sal 👇', 'Critério na curadoria e caos na combinação.', 'Descubra o cinema que foge do óbvio.', 'Uma curadoria para quem quer sair das mesmas recomendações', 'Descubra gratuitamente'];
const pos = ordem.map((t) => txt(hero).indexOf(t));
ok(pos.every((p) => p >= 0) && pos.every((p, i) => !i || p > pos[i - 1]), 'topo do visitante na ordem: frase principal (com 👇), subtítulo, complemento, apoio, CTA');
ok(/data-trilha/.test(hero), 'CTA "Descubra gratuitamente" abre a trilha');
ok(!/Descubra seu filme fora do óbvio/.test(H), 'saiu o título "Descubra seu filme fora do óbvio"');
ok(/body\.visitor \.hd \.sub\{display:none/.test(H), 'subtítulo do cabeçalho não se repete para o visitante');
ok(!/Novidades toda semana/.test(H) && /Um acervo em constante descoberta/.test(H), 'sem promessa de frequência: "Um acervo em constante descoberta"');
const fdc = await import(ROOT + 'functions/_fdc.js'); const ft = typeof fdc.FDC_TEXT === 'function' ? fdc.FDC_TEXT() : fdc.FDC_TEXT;
ok(!/toda semana/.test(ft), 'chat não promete novidades toda semana');
ok(![H, T, P].some((x) => /user-scalable=no|maximum-scale=1/.test(x)) && !/touch-action:pan-x pan-y/.test(H) && !/gesturestart/.test(A), 'zoom liberado (site, Termos e Painel)');
ok(/overflow-x:clip/.test(H), 'continua cortando a sobra lateral (overflow-x:clip)');
ok(!/Melhores escritores/.test(H), 'sem o quadro "Melhores escritores"');
ok(/dm\.hidden = true;/.test(A) && !/Em breve por aqui\. Fique de olho!/.test(A), 'sem "Desafio do Mês · Em breve" (só aparece com desafio no ar)');
ok(/og:image:alt" content="O feijão/.test(H), 'texto alternativo da imagem de compartilhamento fala do feijão');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
