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
ok(txt(hero).includes('Resgatar meu primeiro ingresso') && txt(hero).includes('Descubra sua próxima maratona'), 'topo com o título e o botão "Resgatar meu primeiro ingresso" (André, 11/12/2026)');
ok(txt(hero).includes('Grátis · Sem cartão · Resultado na hora'), 'microtexto do botão: Grátis · Sem cartão · Resultado na hora');

// Como funciona: 3 passos do documento, ajustados ao fluxo real (1ª na hora; e-mail libera as outras 2)
const como = H.slice(H.indexOf('<section class="vsec como"'), H.indexOf('</section>', H.indexOf('<section class="vsec como"')));
ok(/Conte o que você quer sentir/.test(como) && /Receba 3 indicações feitas para você/.test(como) && /Descubra muito além das indicações/.test(como), 'Como funciona com os 3 passos (texto do André, 11/12/2026)');
ok(/A primeira aparece na hora; as outras duas chegam pelo Chat e pelos Filtros/.test(como), 'passo 2 descreve o fluxo atual (2º pelo Chat e 3º pelos Filtros, funil da Maratona)');
ok(/Somos uma curadoria, não um streaming\./.test(H) && /Não exibimos os filmes aqui/.test(H), 'bloco de transparência "Somos uma curadoria, não um streaming."');
ok(/class="democ tilt" data-demo/.test(H) && (H.match(/data-demo/g) || []).length === 1 && !/class="peek"/.test(H) && /\.democ\.tilt \.tkc\{transform:rotate\(-2deg\)/.test(H) && /prefers-reduced-motion:reduce\)\{\.democ\.tilt \.tkc,\.peek/.test(H), 'inclinação de -2deg, que some com movimento reduzido');

// Trilha: microtextos de progresso, preparação e transparência junto dos ingressos
ok(/const TRMIC = \['', 'Mapeando a emoção que você quer sentir agora…'/.test(A) && /Calibrando seu Grau de feijão, do baixo ao extremo…/.test(A) && /Convergindo Premissa, Emoção e Grau de feijão/.test(A), 'microtextos de progresso nas perguntas 2 a 7');
ok(/Cruzando Premissa, Emoção e Grau de feijão no acervo para encontrar o encaixe mais próximo do seu momento…/.test(A), 'tela de preparação com a convergência (Plano V5)');
ok(/Não exibimos os filmes aqui\.<\/span>/.test(A) && /\.join\(''\) \+ TRNOTE \+ trNextHTML/.test(A), 'aviso de curadoria (não streaming) na página da plataforma e junto das 3 indicações');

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
