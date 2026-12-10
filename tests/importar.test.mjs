// Importar a pesquisa do ChatGPT/Gemini (08/12/2026): blocos PCF-IMPORT v1 (filmes novos) e PCF-IMPORT v1 ONDE (conferência).
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const I = await import(ROOT + '/functions/_importar.js');
const { vodStatus } = await import(ROOT + '/functions/_vod.js');
const ONDE = fs.readFileSync(ROOT + '/functions/_onde.js', 'utf8');
const TXT = `Claro! Aqui está:
\`\`\`
PCF-IMPORT v1
TÍTULO NO BRASIL | TÍTULO ORIGINAL | ANO | PAÍS(ES) | GÊNERO(S) | DURAÇÃO | POR QUE FOGE DO ÓBVIO | ONDE ASSISTIR | DATA | PÁGINA
Triângulo do Medo | Triangle | 2009 | Reino Unido | Terror | 99 | Loop num navio | Netflix | 2026-12-08 | —
Filme Inventado Novo | Made Up | 2020 | Japão | Drama | 90 | E se o tempo andasse de lado? | Amazon Prime Video (aluguel); Max | 2026-12-08 | https://x
Outro Sem Ano | ? | ? | ? | ? | ? | ? | ? | ? | ?
Filme Inventado Novo | Made Up | 2020 | Japão | Drama | 90 | repetido | não encontrado | 2026-12-08 | —
Filme Na Fila | Queue | 2015 | Chile | Comédia | 95 | x | não encontrado | 2026-12-08 | —
FIM
\`\`\`
PCF-IMPORT v1 ONDE
Perfect Blue (1997) | MUBI; Looke (aluguel); Plataforma Desconhecida | 2026-12-07 | https://mubi.com/x
Pi (1998) | não encontrado | 2026-12-08 | —
Filme Que Não Existe (1999) | Netflix | 2026-12-08 | —
FIM
Espero ter ajudado!`;
const P = I.previa(TXT, { sugeridos: [{ title: 'Filme na fila', year: 2015 }], fonte: 'Gemini', hoje: '2026-12-08' });
ok(P.blocos === 2 && P.filmes.length === 5 && P.onde.length === 3, 'lê os dois blocos mesmo com texto antes/depois e crases');
ok(P.filmes[0].st === 'acervo' && P.filmes[1].st === 'novo' && P.filmes[2].st === 'erro' && P.filmes[3].st === 'repetido' && P.filmes[4].st === 'repetido', 'filmes: novo, já no acervo, sem ano, repetido na colagem e já na fila');
ok(JSON.stringify(P.filmes[1].plataformas) === JSON.stringify([{ s: 'Prime Video', t: 'aluguel' }, { s: 'HBO Max', t: 'assinatura' }]), 'nomes das plataformas padronizados (Amazon Prime Video → Prime Video, Max → HBO Max) e tipo entre parênteses');
ok(P.onde[0].st === 'ok' && P.onde[0].film === 'Perfect Blue (1997)' && P.onde[0].desconhecidas[0] === 'Plataforma Desconhecida' && P.onde[1].st === 'ok' && !P.onde[1].plataformas.length && P.onde[2].st === 'fora', 'onde: acha o filme no acervo, ignora plataforma desconhecida, "não encontrado" e filme fora do acervo');
const S = I.linhaSugestao(P.filmes[1], 'Gemini', 'dono@x.com');
ok(S.title === 'Filme Inventado Novo' && S.year === 2020 && /Prime Video \(aluguel\), HBO Max/.test(S.onde) && /^\[Gemini\] E se o tempo/.test(S.motivo) && /original: Made Up/.test(S.motivo), 'sugestão leva fonte, premissa, dados extras e plataformas');
const A = I.aplicarOnde(ONDE, P.onde, 'Gemini', '2026-12-08');
const obj = JSON.parse(A.text.slice(A.text.indexOf('export default ') + 15).replace(/;\s*$/, ''));
const old = JSON.parse(ONDE.slice(ONDE.indexOf('export default ') + 15).replace(/;\s*$/, ''));
ok(A.n === 2 && obj['Perfect Blue (1997)'].at === '2026-12-07' && obj['Perfect Blue (1997)'].br.length === 2 && /Gemini/.test(obj['Perfect Blue (1997)'].br[0].src) && obj['Pi (1998)'].br.length === 0 && obj['Pi (1998)'].at === '2026-12-08', 'atualiza _onde.js (plataformas com fonte; "não encontrado" = conferido sem plataforma)');
ok(Object.keys(obj).length >= Object.keys(old).length && A.text.startsWith(ONDE.slice(0, ONDE.indexOf('export default '))) && JSON.stringify(obj['Quero Ser John Malkovich (1999)']) === JSON.stringify(old['Quero Ser John Malkovich (1999)']), 'mantém o cabeçalho e os outros filmes intactos');
ok(I.aplicarOnde(ONDE, [], 'Gemini', '2026-12-08').text === ONDE, 'sem mudanças, o arquivo fica idêntico');
ok(vodStatus('Perfect Blue (1997)', Date.parse('2026-12-08T12:00:00-03:00'), obj).st === 'confirmado' && vodStatus('Pi (1998)', Date.parse('2026-12-08T12:00:00-03:00'), obj).st === 'nao_confirmado', 'o site passa a mostrar o filme confirmado (e o "não encontrado" como sem confirmação)');
ok(['Sem streaming no Brasil', 'Não disponível no Brasil', 'Indisponível', 'Nenhuma plataforma', 'não encontrado', 'N/A'].every((t) => I.lerPlataformas(t).nenhuma) && !I.lerPlataformas('Netflix').nenhuma, 'entende os jeitos de dizer "nenhuma plataforma" (ex.: Sem streaming no Brasil)');
ok(I.previa('PCF-IMPORT v1 ONDE\nPi (1998) | MUBI | 2026-12-08 | —\nFim dos Tempos (2008) | Netflix | 2026-12-08 | —\nRubber (2010) | não encontrado | 2026-12-08 | —\nFIM').onde.length === 3, 'título que começa com "Fim" não encerra o bloco (só a linha FIM sozinha)');
ok(I.previa('sem bloco nenhum').blocos === 0, 'texto sem bloco: nada');
ok(I.lerPlataformas('Apple TV+ (compra); Globo Play; YouTube Filmes (grátis)').ok.map((p) => p.s + ':' + p.t).join() === 'Apple TV:compra,Globoplay:assinatura,YouTube Movies:gratis', 'mais apelidos de plataformas');


// ---------- respostas reais (08/12/2026): ChatGPT x Gemini, 295 filmes ----------
{
  const C = fs.readFileSync(ROOT + '/tests/fixtures/onde-chatgpt-2026-12-08.txt', 'utf8'), G = fs.readFileSync(ROOT + '/tests/fixtures/onde-gemini-2026-12-08.txt', 'utf8');
  const lp = (t) => { const r = I.lerPlataformas(t); return r.ok.map((o) => o.s + ':' + o.t + (o.ressalva ? '*' : '')).join(',') + (r.nenhuma ? 'N' : '') + (r.incerto ? 'I' : '') + (r.negadas.length ? '-' + r.negadas.join('/') : ''); };
  ok(lp('Prime Video — assinatura indicada; Netflix indisponível') === 'Prime Video:assinatura*-Netflix', 'texto livre: plataforma com ressalva e plataforma negada');
  ok(lp('Looke; NetMovies — gratuito com anúncios; Apple TV Store e Prime Video — aluguel/compra') === 'Looke:assinatura,NetMovies:anuncios,Apple TV:aluguel,Prime Video:aluguel', 'texto livre: vários nomes e tipos (loja = aluguel)');
  ok(lp('MGM+ Amazon Channel; MGM+ Apple TV Channel') === 'MGM+:assinatura' && lp('Aquarius Amazon Channel') === 'Aquarius:assinatura' && lp('Telecine Amazon Channel — assinatura') === 'Telecine:assinatura', 'canais dentro da Amazon/Apple viram o serviço deles');
  ok(lp('Não confirmado') === 'I' && lp('não confirmado em página oficial') === 'I' && lp('Não disponível na Netflix brasileira; outras plataformas não confirmadas') === 'I', '"não confirmado" = incerto (não grava), diferente de "não encontrado"');
  ok(lp('Não disponível atualmente — saiu do FilmBox+') === 'N' && lp('não encontrado; página do Prime Video informa que não está mais disponível na região') === 'N', 'saiu da plataforma / não está mais = nenhuma');
  ok(lp('MUBI; Paramount+ Amazon Channel — atenção: resultado localizado é de uma série, não de um filme') === 'I', 'IA avisa que achou outra obra (série): nada vale');
  const D = I.previa(C, { texto2: G, fonte: 'ChatGPT', fonte2: 'Gemini', hoje: '2026-12-08' });
  const n = (f) => D.onde.filter(f).length;
  ok(D.onde.length === 295 && n((l) => l.st === 'fora') === 0, 'as duas respostas: 295 filmes, todos achados no acervo (inclusive "Fim dos Tempos")');
  ok(n((l) => l.st === 'ok' && l.plataformas.length) === 19 && n((l) => l.st === 'ok' && !l.plataformas.length) === 221 && n((l) => l.st === 'divergente') === 55, 'comparação: 19 confirmados, 221 sem plataforma, 55 divergentes (igual à conferência manual)');
  const f = (t) => D.onde.find((l) => l.titulo === t);
  ok(f('Bacurau (2019)').plataformas.map((p) => p.s).join() === 'Globoplay' && f('A Origem (2010)').plataformas[0].s === 'HBO Max' && f('A Montanha Sagrada (1973)').plataformas[0].s === 'Aquarius', 'só as plataformas em comum entram (Bacurau: Globoplay)');
  ok(f('Matrix (1999)').st === 'divergente' && /Gemini: HBO Max/.test(f('Matrix (1999)').div) && f('The Curse (2023)').st === 'divergente' && f('Men (2022)').st === 'divergente', 'divergentes com o que cada IA disse (Matrix, The Curse, Men)');
  const A = I.aplicarOnde(ONDE, D.onde, 'ChatGPT', '2026-12-08');
  const o = JSON.parse(A.text.slice(A.text.indexOf('export default ') + 15).replace(/;\s*$/, ''));
  const now = Date.parse('2026-12-08T12:00:00-03:00');
  ok(vodStatus('Matrix (1999)', now, o).st === 'divergente' && vodStatus('Bacurau (2019)', now, o).st === 'confirmado' && vodStatus('Pi (1998)', now, o).st === 'nao_confirmado' && /ChatGPT \+ Gemini/.test(o['Bacurau (2019)'].br[0].src), 'gravado: divergente sai do site, confirmado aparece, sem plataforma fica sem confirmação; fonte "ChatGPT + Gemini"');
  const atual = { 'The Cured (2018)': { at: '2026-12-08', br: [{ s: 'Prime Video', t: 'assinatura', src: 'ChatGPT (importado pelo Painel em 08/12/2026)' }] } };
  const S = I.previa(G, { fonte: 'Gemini', atual, hoje: '2026-12-08' });
  ok(S.onde.find((l) => l.film === 'The Cured (2018)').st === 'divergente', 'uma IA só: se discorda de conferência recente de outra IA, vira divergente (não apaga a outra)');
  const S2 = I.previa('PCF-IMPORT v1 ONDE\nZardoz (1974) | Apple TV Store — página localizada; oferta pendente | 2026-12-08 | —\nPerfect Blue (1997) | Não confirmado | 2026-12-08 | —\nFIM', { fonte: 'ChatGPT', hoje: '2026-12-08' });
  ok(S2.onde[0].st === 'ressalva' && S2.onde[1].st === 'incerto' && I.aplicarOnde(ONDE, S2.onde, 'ChatGPT', '2026-12-08').n === 0, 'uma IA só: plataforma com ressalva e "não confirmado" não são gravados');
}
// ---------- endpoint ----------
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'x', ADMIN_EMAIL: 'dono@x.com', GITHUB_TOKEN: 'g' };
const tokens = { tDono: 'dono@x.com', tAna: 'ana@x.com' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s });
let posted = [], commits = [], files = { 'functions/_onde.js': ONDE };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.pathname === '/auth/v1/user') { const e = tokens[((init.headers || {}).authorization || '').slice(7)]; return e ? J({ id: 'x', email: e }) : J({}, 401); }
  if (u.host === 'api.github.com') {
    if (u.pathname.endsWith('/git/ref/heads/main')) return J({ object: { sha: 'h' } });
    if (u.pathname.includes('/git/commits/')) return J({ tree: { sha: 't' } });
    if (u.pathname.includes('/contents/')) { const p = decodeURIComponent(u.pathname.split('/contents/')[1]); return files[p] != null ? new Response(files[p]) : new Response('', { status: 404 }); }
    if (u.pathname.endsWith('/git/trees')) { commits.push(JSON.parse(init.body)); return J({ sha: 'nt' }); }
    if (u.pathname.endsWith('/git/commits')) return J({ sha: 'nc' });
    if (u.pathname.includes('/git/refs/heads/')) return J({});
  }
  if (u.pathname === '/rest/v1/suggestions' && m === 'GET') return J([{ title: 'Filme na fila', year: 2015 }]);
  if (m === 'POST') { posted.push([u.pathname.split('/').pop(), JSON.parse(init.body)]); return J([]); }
  return J([]);
};
const E = await import(ROOT + '/functions/api/admin/importar.js');
const call = async (b, tok = 'tDono') => { const r = await E.onRequestPost({ request: new Request('https://s/x', { method: 'POST', headers: { authorization: 'Bearer ' + tok }, body: JSON.stringify(b) }), env }); return { s: r.status, j: await r.json() }; };
let r = await call({ acao: 'previa', texto: TXT, fonte: 'Gemini' });
ok(r.s === 200 && r.j.filmes.length === 5 && !posted.length && !commits.length, 'prévia não grava nada');
r = await call({ acao: 'importar', texto: TXT, fonte: 'Gemini' });
const sg = posted.find(([t]) => t === 'suggestions');
ok(r.j.ok && r.j.sugestoes === 1 && sg && sg[1].length === 1 && sg[1][0].email === 'dono@x.com', 'importar: só o filme novo entra na fila de Sugestões');
const tree = commits[0] && commits[0].tree.find((t) => t.path === 'functions/_onde.js');
ok(r.j.atualizados === 2 && tree && /"Perfect Blue \(1997\)": \{"at":"2026-12-07","br":\[\{"s":"MUBI"/.test(tree.content) && commits[0].tree.length === 1, 'importar: um commit só com o _onde.js atualizado');
ok(posted.some(([t, b]) => t === 'events' && b[0].kind === 'importacao'), 'importação registrada');
ok((await call({ acao: 'previa', texto: 'nada' })).s === 400 && (await call({ texto: TXT }, 'tAna')).s === 403, 'sem bloco: erro claro; só o dono');
const env2 = { ...env }; delete env2.GITHUB_TOKEN; commits = [];
const r2 = await E.onRequestPost({ request: new Request('https://s/x', { method: 'POST', headers: { authorization: 'Bearer tDono' }, body: JSON.stringify({ acao: 'importar', texto: TXT }) }), env: env2 }).then((x) => x.json());
ok(!r2.ok && r2.erros.some((e) => /GITHUB_TOKEN/.test(e)) && !commits.length, 'sem o token do GitHub: avisa e não quebra');

// ---------- Painel ----------
const adm = fs.readFileSync(ROOT + '/public/admin.html', 'utf8');
ok(/id="impCard"/.test(adm) && /drawImp\(\)/.test(adm), 'Painel: Importar pesquisa na seção Sugestões');
{
  const dom = new JSDOM('<!doctype html><body><div id="impCard"></div></body>'); const w = dom.window;
  const code = adm.slice(adm.indexOf('// 📥 Importar pesquisa'), adm.indexOf('// Coleta de dados (Fase 2 do painel'));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sent = [];
  const fake = async (u, o) => { const b = JSON.parse(o.body); sent.push(b); return { json: async () => (b.acao === 'importar' ? { ...P, ok: true, sugestoes: 1, atualizados: 2, erros: [] } : { ok: true, ...P }) }; };
  new w.Function('document', 'fetch', 'H', 'esc', 'dd', code + '; drawImp();')(w.document, fake, {}, esc, (v) => v);
  w.document.getElementById('impT').value = TXT; w.document.getElementById('impPv').click(); await new Promise((r3) => setTimeout(r3, 10));
  const t = w.document.getElementById('impCard').textContent, go = w.document.getElementById('impGo');
  ok(/já no acervo/.test(t) && /já na fila/.test(t) && /ignoradas: Plataforma Desconhecida/.test(t) && !go.hidden && /1 filme novo e 2 "onde assistir"/.test(go.textContent), 'prévia mostra a situação de cada linha e o botão Importar com a contagem');
  go.click(); await new Promise((r3) => setTimeout(r3, 10));
  ok(sent[1].acao === 'importar' && sent[1].fonte === 'Gemini' && /1 filme entrou na fila/.test(w.document.getElementById('impCard').textContent), 'importar mostra o resultado');
}
{
  const dom = new JSDOM('<!doctype html><body><div id="impCard"></div></body>'); const w = dom.window;
  const code = adm.slice(adm.indexOf('// 📥 Importar pesquisa'), adm.indexOf('// Coleta de dados (Fase 2 do painel'));
  new w.Function('document', 'fetch', 'H', 'esc', 'dd', code + '; drawImp();')(w.document, async () => ({ json: async () => ({ ok: true, ...P }) }), {}, (x) => String(x), (v) => v);
  w.document.getElementById('impT').value = TXT; w.document.getElementById('impPv').click(); await new Promise((r3) => setTimeout(r3, 10));
  w.document.getElementById('impCl').click();
  ok(w.document.getElementById('impT').value === '' && w.document.getElementById('impOut').innerHTML === '' && w.document.getElementById('impGo').hidden, 'botão Limpar apaga o texto colado, a prévia e esconde o Importar');
}
ok(/PCF-IMPORT v1 ONDE/.test(fs.readFileSync(ROOT + '/docs/pedidos-pesquisa.md', 'utf8')), 'pedidos padrão documentados no repositório');
console.log(`\n${pass} ok, ${fail} falharam`);
if (fail) process.exit(1);

// Só 1 IA identificou: contado à parte dos divergentes de verdade
{
  const { previa: pv } = await import('../functions/_importar.js');
  const fs2 = await import('fs');
  const c = fs2.readFileSync(new URL('./fixtures/onde-chatgpt-2026-12-08.txt', import.meta.url), 'utf8'), g = fs2.readFileSync(new URL('./fixtures/onde-gemini-2026-12-08.txt', import.meta.url), 'utf8');
  const P = pv(c, { texto2: g, fonte: 'ChatGPT', fonte2: 'Gemini', hoje: '2026-12-08' });
  const dv = P.onde.filter((l) => l.st === 'divergente'), uma = dv.filter((l) => l.uma);
  const m = P.onde.find((l) => l.titulo.startsWith('Matrix'));
  console.log((uma.length > 0 && uma.length < dv.length && m.uma && /^Só 1 IA identificou/.test(m.div) && dv.filter((l) => !l.uma).every((l) => !/^Só 1 IA/.test(l.div)) ? 'ok' : 'FALHOU') + ' - só 1 IA identificou separado dos divergentes (' + uma.length + ' de ' + dv.length + ')');
  if (!(uma.length > 0 && uma.length < dv.length && m.uma)) process.exitCode = 1;
}

// Grok como fonte
{
  const { previa: pv, FONTES: F } = await import('../functions/_importar.js');
  const fs3 = await import('fs');
  const g = fs3.readFileSync(new URL('./fixtures/onde-gemini-2026-12-08.txt', import.meta.url), 'utf8');
  const P = pv(g, { texto2: g, fonte: 'Grok', fonte2: 'Gemini', hoje: '2026-12-08' });
  const okk = F.includes('Grok') && P.onde.some((l) => l.fontes.some((f) => f.fonte === 'Grok')) && !P.onde.some((l) => l.st === 'divergente');
  console.log((okk ? 'ok' : 'FALHOU') + ' - Grok é aceito como fonte e comparado com outra IA');
  if (!okk) process.exitCode = 1;
}

// Resposta em tabela sem o cabeçalho PCF-IMPORT (como o Grok respondeu em 08/12/2026)
{
  const { previa: pv } = await import('../functions/_importar.js');
  const T = `Aqui está:\n| Título | Onde assistir | Observação | Link |\n|---|---|---|---|\n| O Chamado (2002) | Amazon Video / Apple TV Store / às vezes Globoplay ou Max | Versão americana |\n| Celular – Um Grito de Socorro (2004) | Amazon Video / Apple TV Store | — |\n| 5,000 Fingers of Dr. T (1953) | Não encontrado | — |\n| Viagens Alucinantes (1980) | Não encontrado em assinatura | possível Oldflix ou aluguel |`;
  const P = pv(T, { fonte: 'Grok', hoje: '2026-12-08' });
  const f = (t) => P.onde.find((l) => l.titulo.startsWith(t));
  const okk = P.blocos === 1 && P.onde.length === 4 && f('O Chamado').plataformas.map((p) => p.s + ':' + p.t).join() === 'Prime Video:aluguel,Apple TV:aluguel'
    && f('5,000').st === 'ok' && !f('5,000').plataformas.length && f('Viagens').st === 'incerto';
  console.log((okk ? 'ok' : 'FALHOU') + ' - tabela sem cabeçalho: lê as linhas, " / " separa plataformas, "às vezes" não confirma, "não encontrado em assinatura" não grava');
  if (!okk) process.exitCode = 1;
}

// 10/12/2026: resposta do Copilot (Markdown com negrito, tabela, barras diferentes e tabulação)
{
  const { previa, FONTES } = await import('../functions/_importar.js');
  const CAT = (await import('../functions/_catalog.js')).default; const [a, b2, c2] = CAT.slice(0, 3).map((d) => d[0]);
  const t1 = `Aqui está:\n\n**PCF-IMPORT v1 ONDE**\n\n| TÍTULO (ANO) | ONDE ASSISTIR NO BRASIL | DATA | PÁGINA | FORA DO BRASIL |\n|---|---|---|---|---|\n| **${a}** | não encontrado | 2026-12-10 | — | EUA: Tubi |\n| ${b2} | *MUBI* | 2026-12-10 | — | |\n| ${c2} │ não encontrado │ 2026-12-10 │ — │ não encontrado |\n\n**FIM**`;
  const P1 = previa(t1, { fonte: 'Copilot', atual: {} });
  const ok1 = P1.blocos === 1 && P1.onde.length === 3 && P1.onde.find((l) => l.film === a).fora.EUA[0].s === 'Tubi' && P1.onde.find((l) => l.film === b2).plataformas[0].s === 'MUBI';
  const P2 = previa('```\nPCF-IMPORT v1 ONDE\n' + a + '\tNetflix\t2026-12-10\t—\n```', { fonte: 'Copilot', atual: {} });
  const ok2 = P2.onde.length === 1 && P2.onde[0].plataformas[0].s === 'Netflix';
  console.log((ok1 && ok2 && FONTES.includes('Copilot') ? 'ok' : 'not ok') + ' - Copilot: negrito, tabela, barras │ e tabulação são lidos; Copilot na lista de IAs');
  if (!(ok1 && ok2 && FONTES.includes('Copilot'))) process.exitCode = 1;
}
