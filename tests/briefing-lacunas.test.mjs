// Lacunas do briefing do funil (11/12/2026): pergunta "Quanto feijão você quer hoje?" (convencional × experimental),
// preferência por filmes com plataforma confirmada, respostas da trilha no Meu Perfil e no chat, e receita por visitante.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const T = await import(ROOT + '/functions/_trilha.js');
const { grauPublico } = await import(ROOT + '/functions/_grau.js');
const { vodPublic } = await import(ROOT + '/functions/_vod.js');
const CATALOG = (await import(ROOT + '/functions/_catalog.js')).default;

// 1. Quanto feijão
ok(T.Q[2] === 'cex', 'pergunta 3 = quanto feijão (pouco · na medida · muito)');
const media = (fe) => { let s = 0, n = 0; for (let i = 0; i < 120; i++) for (const x of T.choose3(['e', '*', fe, 'n', 'x', 'x', 'm'].join('-'))) { const g = grauPublico(x.d[0]); if (g) { s += g; n++; } } return s / n; };
const mc = media('c'), mx = media('x');
ok(mx - mc >= 2, `"Muito feijão" traz filmes bem mais fora do comum que "Pouco feijão" (grau médio ${mx.toFixed(1)} × ${mc.toFixed(1)})`);
ok(T.choose3('r-*-x-n-x-x-m').some((x) => x.why.includes('Grau de feijão alto')), 'ingresso diz "Grau de feijão alto" quando é o caso');
ok(T.validAnswers('eTlsxoc')[2] === 'e' && T.validAnswers('eTlsxoc')[3] === 't' && T.validAnswers('r-T-f-n-c-x-m')[2] === 'e', 'respostas antigas de tensão continuam valendo');
const APP = fs.readFileSync(ROOT + '/public/app.js', 'utf8');
ok(/q: 'Qual Grau de feijão você quer hoje\?'/.test(APP) && !/q: 'Quanta tensão você topa hoje\?'/.test(APP), 'tela com a pergunta nova');

// 2. Plataforma confirmada
const comP = (d) => (vodPublic(d[0]).p || []).length > 0;
const base = CATALOG.filter(comP).length / CATALOG.length;
let tot = 0, cp = 0; const S = 'rebpag', I = 'ETRMIXS*', FE = 'cex', E = 'cmnx', O = 'buox', TP = 'cml', pk = (s) => s[Math.floor(Math.random() * s.length)];
for (let i = 0; i < 200; i++) for (const x of T.choose3([pk(S), pk(I), pk(FE), 'n', pk(E), pk(O), pk(TP)].join('-'))) { tot++; if (comP(x.d)) cp++; }
ok(cp / tot > base + 0.1, `indicações preferem filmes com plataforma confirmada (${Math.round(100 * cp / tot)}% × ${Math.round(100 * base)}% do acervo)`);

// 3. Trilha no Meu Perfil e no chat
const txt = T.trilhaTexto('er-E-x-th-c-o-c');
ok(/dar boas risadas e se emocionar/.test(txt) && /muito/.test(txt) && /sustos e terror, animação/.test(txt) && /outros países/.test(txt), 'respostas viram texto: ' + txt);
const P = await import(ROOT + '/functions/_perfil.js');
ok(/RESPOSTAS DA TRILHA DE 7 PERGUNTAS/.test(P.evidencia({ trilha: txt })) && P.temBase(P.baseOf({ trilha: txt })), 'Meu Perfil recebe as respostas da trilha (e já pode nascer delas)');
const G = await import(ROOT + '/functions/_gosto.js');
ok(/Respostas dela na trilha de 7 perguntas/.test(G.tasteText({ trilha: txt })), 'chat (Pergunte ao PCF) recebe as respostas da trilha no perfil de gosto');
const CH = fs.readFileSync(ROOT + '/functions/api/chat.js', 'utf8'), PF = fs.readFileSync(ROOT + '/functions/api/perfil.js', 'utf8');
ok(/trail_answers\?email=eq/.test(CH) && /trilhaTexto\(ta\[0\]\.answers\)/.test(CH) && /trail_answers\?email=eq/.test(PF), 'chat e Meu Perfil leem as respostas guardadas da própria pessoa');

// 4. Receita por visitante
const N = await import(ROOT + '/functions/api/admin/negocio.js');
const K = N.comRpv({ liquido: { v: 120, prev: 50 } }, [{ k: 'visita', n: 300 }, { k: 'visita', n: 100 }, { k: 'trilha_email', n: 40 }], [{ k: 'visita', n: 250 }]);
ok(K.rpv.v === 0.3 && K.rpv.prev === 0.2 && K.rpv.visitantes === 400, 'receita por visitante = líquido ÷ visitantes do período (R$ 0,30), com o período anterior');
ok(N.comRpv({ liquido: { v: 10, prev: 0 } }, [], []).rpv.v === null, 'sem visitantes contados: mostra "—" em vez de dividir por zero');
const ADM = fs.readFileSync(ROOT + '/public/admin.html', 'utf8');
ok(/'Receita por visitante'/.test(ADM) && /rpv: \['Receita por visitante', 'brl'\]/.test(ADM), 'Painel › Visão geral e Comparativos mostram a receita por visitante');
console.log(f ? `${f} falharam` : 'todos ok'); process.exit(f ? 1 : 0);
