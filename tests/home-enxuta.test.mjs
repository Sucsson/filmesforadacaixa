// 11/12/2026 (André): home pública enxuta. Visitante vê só: topo (logo, Como funciona, Planos, Entrar), herói com 1 CTA,
// 1 ingresso de exemplo, Como funciona (3 passos), transparência, planos + resenhas reais, FAQ (5) e CTA final.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
const H = fs.readFileSync(ROOT + 'public/index.html', 'utf8'), A = fs.readFileSync(ROOT + 'public/app.js', 'utf8');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const txt = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const hero = H.slice(H.indexOf('<div class="hero" id="hero">'), H.indexOf('</div>', H.indexOf('<div class="hero" id="hero">')));
ok((hero.match(/<button/g) || []).length === 1 && /Resgatar meu primeiro ingresso/.test(hero) && /Grátis · Sem cartão · Resultado na hora/.test(hero), 'herói com um único botão e o microtexto');
ok(!/class="hrs"/.test(hero) && !/class="hkick"/.test(hero), 'topo sem subtítulo nem selo (só título, botão e microtexto)');
ok(/body\.visitor \.gx2,body\.visitor header>\.follow,body\.visitor #comu\{display:none!important\}/.test(H), 'visitante não vê "Assinar acervo completo", "Siga @…" nem a Comunidade no topo da página');
ok(!/id="alem"/.test(H), 'saiu "O que existe além da experiência gratuita"');
ok((H.match(/data-demo/g) || []).length === 1 && H.indexOf('id="como"') < H.indexOf('vsec hdemo'), 'um único ingresso de exemplo, logo depois de Como funciona (André, 11/12/2026: Como funciona é a 1ª seção abaixo do botão)');
const ordem = ['id="como"', 'vsec hdemo', 'class="transp"', 'id="planos"', 'id="faqT"', 'class="vfim vis-only"', '<div class="vcta vis-only">'].map((k) => H.indexOf(k));
ok(ordem.every((p) => p > 0) && ordem.every((p, i) => !i || p > ordem[i - 1]), 'ordem: Como funciona → ingresso → transparência → planos → FAQ → fechamento');
const faq = H.slice(H.indexOf('id="faqT"'), H.indexOf('</div>', H.indexOf('id="faqT"')));
ok((faq.match(/<details>/g) || []).length === 5, 'FAQ da página inicial com 5 perguntas');
ok((H.match(/<button[^>]*data-trilha>[\s\S]{0,80}Resgatar meu primeiro ingresso<\/button>/g) || []).length === 3 && !/Descubra gratuitamente<\/button>/.test(H), 'o mesmo CTA só 3 vezes: topo, depois do ingresso e no fim');
ok(!/data-provas/.test(H), 'resenhas fora da página por enquanto (André, 11/12/2026)');
ok(!/Mariana R\.|Lucas T\.|Camila S\.|Rafael M\./.test(H), 'nenhum depoimento inventado');
ok(!/Já tem conta\?/.test(H) && /class="hent vis-only" data-entrar>Entrar</.test(H) && /body\.visitor:not\(\.salespage\) footer\.site \.fig,body\.visitor:not\(\.salespage\) footer\.site \.fass\{display:none/.test(H) && /href="\/termos\.html">Termos de Uso e Privacidade/.test(H.slice(H.indexOf('<footer class="site">'))), 'rodapé do visitante só com Termos e contato; Entrar fica no topo (André, 11/12/2026)');
ok(!/gCode|gCopy|gImg|QR Code do Pix|Pix copia e cola/.test(H) && !/gCopy|gCode/.test(A), 'sem tela de Pix (MEI)');
ok(!/<label class="pl pl-fund"/.test(H), 'sem card de fundador na página');
ok(/body\.salespage \.vsec\.hdemo/.test(H), 'em /assinatura o ingresso do topo não aparece');
// 11/12/2026 (André): pelo Instagram, 1ª página só com o título, o botão e "7 perguntas · 1 minuto · Grátis"
ok(/Instagram\|FBAN\|FBAV/.test(H) && /B\.classList\.add\("entrada"\);if\(ig\)B\.classList\.add\("igmode"\)/.test(H) && /<p class="hrn hrn-ig">7 perguntas · 1 minuto · Grátis<\/p>/.test(H), 'Instagram: página objetiva com o botão e "7 perguntas · 1 minuto · Grátis"');
ok(/body\.entrada\.visitor>section,body\.entrada\.visitor>main/.test(H) && /\(ig\|\|!ja\)/.test(H) && /localStorage\.getItem\("pcf:resgatou"\)/.test(H), '1ª visita (ou Instagram): só a página de resgatar; o resto aparece depois do 1º ingresso');
ok(/\[\?&\]\(trilha\|ref\|creditos\|renovar\|v\)=/.test(H), 'links com trilha, indicação de amigo, compra ou renovação abrem a página normal');
console.log(f ? `\n${f} falha(s)` : '\nTudo certo.');
process.exit(f ? 1 : 0);
