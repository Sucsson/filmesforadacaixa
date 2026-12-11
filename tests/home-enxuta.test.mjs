// 11/12/2026 (André): home pública enxuta. Visitante vê só: topo (logo, Como funciona, Planos, Entrar), herói com 1 CTA,
// 1 ingresso de exemplo, Como funciona (3 passos), transparência, planos + resenhas reais, FAQ (5) e CTA final.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
const H = fs.readFileSync(ROOT + 'public/index.html', 'utf8'), A = fs.readFileSync(ROOT + 'public/app.js', 'utf8');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const txt = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const hero = H.slice(H.indexOf('<div class="hero" id="hero">'), H.indexOf('</div>', H.indexOf('<div class="hero" id="hero">')));
ok((hero.match(/<button/g) || []).length === 1 && /Descobrir meus 3 filmes grátis/.test(hero) && /Grátis · Sem cartão · Resultado na hora/.test(hero), 'herói com um único botão e o microtexto');
ok(/Responda 7 perguntas rápidas \(cerca de 1 minuto\) e receba 3 indicações personalizadas, com o motivo de cada escolha, o Grau de Feijão e onde assistir\./.test(txt(hero)), 'subtítulo do herói');
ok(/body\.visitor \.gx2,body\.visitor header>\.follow,body\.visitor #comu\{display:none!important\}/.test(H), 'visitante não vê "Assinar acervo completo", "Siga @…" nem a Comunidade no topo da página');
ok(!/id="alem"/.test(H), 'saiu "O que existe além da experiência gratuita"');
ok((H.match(/data-demo/g) || []).length === 1 && H.indexOf('vsec hdemo') < H.indexOf('id="como"'), 'um único ingresso de exemplo, logo abaixo do topo');
const ordem = ['vsec hdemo', 'id="como"', 'class="transp"', 'id="planos"', 'id="provas"', 'id="faqT"', '<div class="vcta vis-only">'].map((k) => H.indexOf(k));
ok(ordem.every((p) => p > 0) && ordem.every((p, i) => !i || p > ordem[i - 1]), 'ordem: ingresso → Como funciona → transparência → planos → resenhas → FAQ → CTA final');
const faq = H.slice(H.indexOf('id="faqT"'), H.indexOf('</div>', H.indexOf('id="faqT"')));
ok((faq.match(/<details>/g) || []).length === 5, 'FAQ da página inicial com 5 perguntas');
ok(/<ul class="incl hp-only"/.test(H) && (H.match(/<ul class="incl[\s\S]*?<\/ul>/)[0].match(/<li>/g) || []).length === 4, 'o que a assinatura inclui em 4 cartões curtos');
ok(/@pipocacomfeijao1/.test(H.slice(H.indexOf('<footer class="site">'))) && /Critério na curadoria e caos na combinação/.test(H.slice(H.indexOf('<footer class="site">'))), 'Instagram e a frase da marca no rodapé');
ok(!/gCode|gCopy|gImg|QR Code do Pix|Pix copia e cola/.test(H) && !/gCopy|gCode/.test(A), 'sem tela de Pix (MEI)');
ok(!/<label class="pl pl-fund"/.test(H), 'sem card de fundador na página');
ok(/body\.salespage \.vsec\.hdemo/.test(H), 'em /assinatura o ingresso do topo não aparece');
console.log(f ? `\n${f} falha(s)` : '\nTudo certo.');
process.exit(f ? 1 : 0);
