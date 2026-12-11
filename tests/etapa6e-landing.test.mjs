// Etapa 6E: página de entrada (Comunidade PCF com os 6 benefícios na ordem, sem a seção de sugestões no fim)
// e card de assinatura moderno com o botão "ASSINAR ACERVO COMPLETO".
import fs from 'fs';
const IDX = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const APP = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const comu = IDX.slice(IDX.indexOf('<section class="comu" id="comu"'), IDX.indexOf('<div class="bar" id="bar">'));
ok(/<h2 id="comuT">Comunidade PCF<\/h2>/.test(comu), 'título "Comunidade PCF"');
const tit = [...comu.matchAll(/<div class="cmt[^"]*">[\s\S]*?<b>([^<]+)<\/b>/g)].map((m) => m[1]);
ok(JSON.stringify(tit) === JSON.stringify(['Reconhecimento dos membros', 'Resenha dos usuários', 'Top 10 Filmes da comunidade', 'Ranking da comunidade']) /* 08/12/2026: Reconhecimento virou o 2º (o 1º é o Meu Perfil, um botão); 10/12/2026: saíram Discussões e Melhores escritores */, 'os 4 benefícios, exatamente nesta ordem: ' + tit.join(' · '));
ok(/Participar também rende créditos para conversar com o curador\./.test(comu) && /HYPAR/.test(comu) && !/cmcr/.test(comu), 'reconhecimento: HYPAR e créditos por participar, sem a lista de valores (10/12/2026: vitrine enxuta; valores em /assinatura)');
ok(!/class="sugb"/.test(IDX) && /data-sugerir/.test(IDX), 'seção de sugestões do fim da página removida (o botão Sugerir continua para quem entra)');
ok(/body\.visitor header:has\(>\.acctbar:not\(\.on\)\)\{grid-template-rows:[^}]*28px auto;/.test(IDX), 'celular: vão entre a trilha e a Comunidade PCF diminuído');
ok(/<b>ASSINAR ACERVO COMPLETO<\/b>/.test(IDX) && /id="apoiar">⭐ ASSINAR ACERVO COMPLETO/.test(IDX) && !/ASSINAR AGORA/.test(IDX), 'botões com o texto ASSINAR ACERVO COMPLETO');
ok(/class="md apoio" id="dApoio"/.test(IDX) && /<ul class="ben bgrid">/.test(IDX) && ((IDX.match(/<ul class="ben bgrid">[\s\S]*?<\/ul>/) || [''])[0].match(/<li[^>]*><i aria-hidden="true">/g) || []).length === 10 && /<h3>Acervo Completo<\/h3>/.test(IDX), 'card de assinatura moderno: cabeçalho com preço e 10 benefícios em cartões');
ok(!/\$\('apoioT'\)\.hidden/.test(APP), 'o preço aparece também no paywall');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
