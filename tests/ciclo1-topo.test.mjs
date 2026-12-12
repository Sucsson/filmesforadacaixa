// Ciclo 1 · parte 1 (10/12/2026, decisões do André D2, D4, D6 e D7): topo do visitante, texto das novidades,
// zoom liberado, sem "Melhores escritores" e sem "Desafio do Mês · Em breve".
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
const H = fs.readFileSync(ROOT + 'public/index.html', 'utf8'), A = fs.readFileSync(ROOT + 'public/app.js', 'utf8');
const T = fs.readFileSync(ROOT + 'public/termos.html', 'utf8'), P = fs.readFileSync(ROOT + 'public/admin.html', 'utf8');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const hero = H.slice(H.indexOf('<div class="hero" id="hero">'), H.indexOf('</div>', H.indexOf('<div class="hero" id="hero">')));
const txt = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
// 10/12/2026 (revisão da D2): título, texto, CTA, informação e assinatura discreta; a frase do Instagram não vai no site
// 11/12/2026 (André, home enxuta): título, texto das 7 perguntas, CTA "Descobrir meus 3 filmes grátis" e microtexto; a assinatura da marca foi para o rodapé
// 11/12/2026 (André): topo = marca + frase menor logo abaixo → título → "Resgatar meu primeiro ingresso" → "Grátis · Sem cartão · Resultado na hora"
const ordem = ['Descubra sua próxima maratona', 'Três ingressos. Três maneiras', 'Resgatar meu primeiro ingresso', 'Grátis · Sem cartão · Resultado na hora'];
const pos = ordem.map((t) => txt(hero).indexOf(t));
ok(pos.every((p) => p >= 0) && pos.every((p, i) => !i || p > pos[i - 1]), 'topo do visitante: título, CTA e microtexto, nesta ordem');
ok(!/já enjoou/.test(hero), 'frase do Instagram fora do topo do site');
ok(/data-trilha/.test(hero), 'CTA "Descubra gratuitamente" abre a trilha');
ok(!/Descubra seu filme fora do óbvio/.test(H), 'saiu o título "Descubra seu filme fora do óbvio"');
ok(/Você já descobriu três filmes fora do óbvio\. Mas o acervo tem muito mais esperando por você\./.test(A) && /Quero descobrir sem limites/.test(A), 'paywall com o texto da Ordem e o botão "Quero descobrir sem limites"');
ok(/Você nunca mais precisa depender de sorte para encontrar um bom filme/.test(H), 'promessa comercial na assinatura');
ok(/data-tkfb="1"/.test(A) && /track\('trilha_aval'/.test(A), 'ingresso da trilha tem "Essa indicação combina com você?"');
const M = await import(ROOT + 'functions/_metricas.js'); ok(M.cleanEvent({ k: 'trilha_aval', s: 1, r: 'Filme', sid: 'a'.repeat(20) }) && !M.cleanEvent({ k: 'trilha_aval', s: 0, r: 'Filme', sid: 'a'.repeat(20) }), 'evento trilha_aval aceito (1 ou 2, com o título)');
ok(/body\.visitor \.hd \.sub\{display:none/.test(H), 'subtítulo do cabeçalho não se repete para o visitante');
ok(!/Novidades toda semana/.test(H) && /Um acervo em constante descoberta/.test(H), 'sem promessa de frequência: "Um acervo em constante descoberta"');
const fdc = await import(ROOT + 'functions/_fdc.js'); const ft = typeof fdc.FDC_TEXT === 'function' ? fdc.FDC_TEXT() : fdc.FDC_TEXT;
ok(!/toda semana/.test(ft), 'chat não promete novidades toda semana');
ok(![H, T, P].some((x) => /user-scalable=no|maximum-scale=1/.test(x)) && !/touch-action:pan-x pan-y/.test(H) && !/gesturestart/.test(A), 'zoom liberado (site, Termos e Painel)');
ok(/overflow-x:clip/.test(H), 'continua cortando a sobra lateral (overflow-x:clip)');
ok(!/Melhores escritores/.test(H), 'sem o quadro "Melhores escritores"');
ok(/dm\.hidden = true;/.test(A) && !/Em breve por aqui\. Fique de olho!/.test(A), 'sem "Desafio do Mês · Em breve" (só aparece com desafio no ar)');
ok(/og:image:alt" content="O feijão/.test(H), 'texto alternativo da imagem de compartilhamento fala do feijão');
ok(/<p class="sub"><span>Critério na curadoria<\/span> <span>e caos na combinação<\/span><\/p>/.test(H) && /body\.visitor \.hd \.sub\{display:block!important/.test(H) && /body\.visitor header>\.acctbar\{display:none!important\}/.test(H), 'frase da marca menor logo abaixo do logo; sem botões no topo do visitante');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
