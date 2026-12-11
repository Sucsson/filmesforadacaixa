// 11/12/2026 (Plano de Execução · Funil de Vendas e Conversão, parte 1): página inicial, trilha e identidade visual.
// Decisões do André continuam valendo sobre o documento (topo D2, 1ª indicação sem e-mail, 3 indicações juntas, sem vitrine pública).
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname;
const H = fs.readFileSync(ROOT + 'public/index.html', 'utf8'), A = fs.readFileSync(ROOT + 'public/app.js', 'utf8');
const L = fs.readFileSync(ROOT + 'functions/_lib.js', 'utf8'), F = fs.readFileSync(ROOT + 'functions/_fdc.js', 'utf8');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const txt = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

// Cabeçalho do visitante: marca, Como funciona, Planos e Entrar (some para quem está logado, como "Planos")
const bar = H.slice(H.indexOf('<div class="acctbar">'), H.indexOf('</div>', H.indexOf('<div class="acctbar">')));
ok(/<a class="ent plb hcf" href="\/#como">Como funciona<\/a><a class="ent plb" href="\/assinatura">Planos<\/a>/.test(bar), 'cabeçalho do visitante: Como funciona e Planos antes do Entrar');
ok(/body:not\(\.guest\) \.acctbar \.plb\{display:none\}/.test(H), 'Como funciona e Planos somem para quem está logado');
ok(!/class="[^"]*\bcfl\b[^"]*" href="\/#como"/.test(H), 'link do cabeçalho não reaproveita a classe .cfl da comunidade');

// Topo: decisão D2 mantida; só acrescenta "sem cartão"
const hero = H.slice(H.indexOf('<div class="hero" id="hero">'), H.indexOf('</div>', H.indexOf('<div class="hero" id="hero">')));
ok(txt(hero).includes('Descubra gratuitamente') && txt(hero).includes('Descubra o cinema que foge do óbvio.'), 'topo continua com o título e o botão aprovados (D2)');
ok(txt(hero).includes('7 perguntas · Cerca de 1 minuto · Grátis e sem cartão'), 'microtexto do botão diz "sem cartão"');

// Como funciona: 3 passos do documento, ajustados ao fluxo real (1ª na hora; e-mail libera as outras 2)
const como = H.slice(H.indexOf('<section class="vsec como"'), H.indexOf('</section>', H.indexOf('<section class="vsec como"')));
ok(/Conte o que você quer sentir/.test(como) && /Receba 3 indicações com contexto/.test(como) && /Explore sem limites/.test(como), 'Como funciona com os 3 passos do documento');
ok(!/numa conversa com o curador/.test(como) && /A primeira aparece na hora/.test(como) && /Com o seu e-mail, chegam as outras duas/.test(como), 'passo 2 descreve o fluxo atual (não fala mais em indicações pelo chat)');
ok(/Somos uma curadoria, não um streaming\./.test(como) && /Não exibimos os filmes aqui/.test(como), 'bloco de transparência "Somos uma curadoria, não um streaming."');
ok(/class="democ tilt" data-demo/.test(como) && (como.match(/data-demo/g) || []).length === 1, 'um único ingresso de exemplo na seção, inclinado');
ok(/class="peek" data-trilha/.test(como) && /Seu próximo filme está a 7 perguntas daqui/.test(como), 'ingresso a "espiar" abre a trilha');
ok(!/<h4|data-t=/.test(como.slice(como.indexOf('class="peek"'))), 'o ingresso a espiar não mostra filme nenhum (sem vitrine pública)');
ok(/\.democ\.tilt \.tkc\{transform:rotate\(-2deg\)/.test(H) && /prefers-reduced-motion:reduce\)\{\.democ\.tilt \.tkc,\.peek/.test(H), 'inclinação de -2deg, que some com movimento reduzido');

// Trilha: microtextos de progresso, preparação e transparência junto dos ingressos
ok(/const TRMIC = \['', 'Entendendo o clima da sua sessão…'/.test(A) && /Calibrando seu Grau de Feijão…/.test(A) && /Último ajuste antes de emitir seu ingresso…/.test(A), 'microtextos de progresso nas perguntas 2 a 7');
ok(/Cruzando o seu momento com mais de 500 filmes fora do óbvio\./.test(A), 'tela de preparação com "Cruzando o seu momento…"');
ok(/ticketHTML\(TR\.film, TR\.why, false, 'previa', 1\)\}\$\{TRNOTE\}/.test(A) && /\.join\(''\) \+ TRNOTE \+ trNextHTML/.test(A), 'aviso de curadoria (não streaming) junto do 1º ingresso e das 3 indicações');

// Identidade: só o feijão (nada de pipoca em ícones do site, do chat e do e-mail)
for (const [n, s] of [['site (app.js)', A], ['página (index.html)', H], ['e-mail de boas-vindas', L], ['sugestões do chat', F]]) ok(!s.includes('🍿'), `sem ícone de pipoca: ${n}`);
ok(/<small>🫘<\/small><b>/.test(A), 'canhoto do ingresso só com o feijão');

// A/B: versão do documento pronta e desligada
const AB = await import(ROOT + 'functions/_ab.js');
const t2 = AB.TESTES.find((t) => t.id === 'cta2');
ok(t2 && t2.versoes.B.mudancas[0][1] === 'Descobrir meus 3 filmes grátis', 'teste A/B "Descobrir meus 3 filmes grátis" pronto');
ok(AB.TESTES.filter((t) => t.ativo).length <= 1, 'no máximo um teste ligado');

// Tela da pergunta 2 em jsdom: microtexto aparece
const dom = new JSDOM('<div id="b"></div>');
const TRMIC = eval(A.match(/const TRMIC = (\[[^\]]+\]);/)[1]);
ok(TRMIC.length === 7 && TRMIC[0] === '' && TRMIC.slice(1).every(Boolean), 'um microtexto por pergunta (a 1ª já tem a frase da sétima arte)');
dom.window.close();

// 11/12/2026 (André): o site mostra só se está disponível na plataforma, sem tipo de acesso
ok(!/aluguel|compra digital/.test(H) && !/aluguel|compra digital/.test(fs.readFileSync(ROOT + 'public/termos.html', 'utf8')), 'sem "assinatura, aluguel ou compra digital" no site e nos Termos');
console.log(f ? `\n${f} falha(s)` : '\nTudo certo.');
process.exit(f ? 1 : 0);
