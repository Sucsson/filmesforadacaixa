// Testes da Fase 4 do painel de inteligência (08/12/2026): uso e produto.
// Cálculos em functions/_uso.js; Supabase simulado. O SQL (supabase/etapa10.sql) foi testado num Postgres 16 real.
// Precisa do jsdom: npm i --no-save jsdom
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const F = ROOT + '/functions', P = ROOT + '/public';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const N = await import(F + '/_negocio.js'), X = await import(F + '/_uso.js');
const now = Date.parse('2026-12-08T12:00:00-03:00'), D = 864e5, iso = (t) => new Date(t).toISOString();
const pay = (id, email, t) => ({ id: String(id), kind: 'assinatura', email, preapproval_id: 'P-' + email, status: 'approved', amount: 9.99, fee: 0.5, net: 9.49, date_created: iso(t), date_approved: iso(t) });
const users = [['a', 40], ['b', 20], ['h', 15], ['k', 10], ['z', 9]].map(([x, d]) => ({ email: x + '@x.com', created_at: iso(now - d * D) }));
const picks = [['h', 14, 'trilha'], ['h', 13, 'chat'], ['h', 12, 'chat'], ['k', 9, 'trilha'], ['z', 8, 'trilha'], ['z', 7, 'chat'], ['z', 6, 'chat']].map(([e, d, s]) => ({ email: e + '@x.com', source: s, created_at: iso(now - d * D) }));
const B = N.base({ now, users, picks, pays: [pay(1, 'a@x.com', now - 30 * D), pay(2, 'z@x.com', now - 3 * D)],
  subs: [{ email: 'a@x.com', status: 'authorized', until: iso(now + 5 * D) }, { email: 'z@x.com', status: 'authorized', until: iso(now + 27 * D) }],
  courts: [{ email: 'c1@x.com', granted_at: iso(now - 20 * D), granted_by: 'dono', reason: 'Sorteio ou promoção · dez', until: iso(now - 5 * D) }, { email: 'z@x.com', granted_at: iso(now - 10 * D), granted_by: 'dono', reason: 'Parceria ou divulgação', until: iso(now + 3 * D) }, { email: 'c3@x.com', granted_at: iso(now - 2 * D), reason: null, until: iso(now + 20 * D) }],
  active: { 'a@x.com': ['2026-12-01', '2026-12-07', '2026-12-08'], 'h@x.com': ['2026-12-08'], 'z@x.com': ['2026-12-05'], 'c1@x.com': ['2026-11-25'] } });
const per = N.period('7', now);
const U = {
  dias: [{ d: '2026-12-07', contas: 1, nav: 5 }, { d: '2026-12-08', contas: 2, nav: 9 }], diasPorConta: { 'a@x.com': 2, 'h@x.com': 1, 'z@x.com': 1 },
  eventos: [{ k: 'sorteio', s: 1, nav: 2, navDias: 4, reg: 4 }, { k: 'sorteio', s: 0, nav: 3, navDias: 3, reg: 3 }, { k: 'bastidores', s: 0, nav: 4, navDias: 5, reg: 9 }, { k: 'onde', s: 0, nav: 2, navDias: 2, reg: 3 }, { k: 'visita', s: 0, nav: 20, navDias: 25, reg: 25 }, { k: 'comunidade', s: 1, nav: 2, navDias: 5, reg: 5 }, { k: 'comunidade', s: 0, nav: 3, navDias: 3, reg: 3 }, { k: 'avaliar', s: 1, nav: 2, navDias: 2, reg: 2 }],
  top: { sorteado: [{ ref: 'Coherence (2013)', n: 2, s: 0 }], bastidores: [{ ref: 'Vivarium (2019)', n: 3, s: 0 }], busca: [{ ref: 'loop temporal', n: 2, s: 0 }], filtro: [{ ref: 'gen=Comédia', n: 3, s: 0 }, { ref: 'prem=T', n: 2, s: 0 }, { ref: 'sent=r', n: 1, s: 0 }, { ref: 'dur=121', n: 1, s: 0 }], avaliar: [{ ref: 'Coherence (2013)', n: 2, s: 1 }, { ref: 'X', n: 1, s: 2 }], onde: [{ ref: 'Vivarium (2019)', n: 2, s: 0 }] },
  sorteio: [{ sid: 's1', dias: 3, assinante: true, email: 'a@x.com' }, { sid: 's2', dias: 1, assinante: false, email: 'z@x.com' }, { sid: 's3', dias: 1, assinante: false, email: null }, { sid: 's4', dias: 2, assinante: false, email: 'h@x.com' }],
  leitoresContas: ['a@x.com'],
};

// ---------- uso geral ----------
const G = X.usoGeral(B, per, U);
ok(G.wau === 3 && G.mau === 4 && G.dau === 0.6, 'DAU (média do período), WAU e MAU pelos dias logados');
ok(G.aderencia === 15 && G.diasPorConta === 1.3 && G.retorno === 33.3 && G.faixas.um === 2, 'aderência, dias por conta e frequência de retorno');
ok(G.recursos[0].k === 'bastidores' && !G.recursos.some((r) => r.k === 'visita') && G.recursos.find((r) => r.k === 'sorteio').navDias === 7, 'recursos mais usados (sem contar abrir o site)');
ok(/não mede sessões/.test(G.sessao) && G.serie.length === 7, 'sessão/tempo de tela declarados como não mensuráveis; série por dia do período');

// ---------- sorteador ----------
const S = X.sorteador(B, U);
ok(S.usos === 7 && S.pessoas === 4 && S.assinantes === 1 && S.gratis === 3 && S.usosPorPessoa === 1.8, 'sorteador: dias de uso, pessoas, assinantes × grátis, uso por pessoa');
ok(S.voltaram === 50 && S.maisSorteados[0].filme === 'Coherence (2013)', 'retorno depois do 1º sorteio e filmes mais sorteados');
ok(S.ligados === 3 && S.conversao === 66.7 && S.conversaoGratis === 50, 'conversão em assinante de quem usou o sorteio (geral e na conta grátis)');

// ---------- catálogo (uso) ----------
const C = X.catalogoUso(U, [{ film: 'Vivarium (2019)', kind: 'review', status: 'ok' }, { film: 'Vivarium (2019)', kind: 'review', status: 'removed' }]);
ok(C.visualizados[0].filme === 'Vivarium (2019)' && C.pesquisas[0].termo === 'loop temporal' && C.disponibilidade.navegadores === 2 && C.resenhados[0].n === 1, 'catálogo: visualizados, pesquisados, onde assistir e resenhados (sem removidas)');
ok(C.filtros['Gênero'][0].valor === 'Comédia' && C.filtros['Premissa'][0].valor === 'Tempo fora de ordem' && C.filtros['Sentimento'][0].valor === 'Para dar boas risadas' && C.filtros['Duração'][0].valor === 'Mais de 2h', 'filtros traduzidos para gênero, premissa, sentimento e duração');
ok(C.bons[0].filme === 'Coherence (2013)' && C.ruins[0].filme === 'X' && C.avaliados.length === 2, 'avaliações 👍 e 👎 separadas');

// ---------- experiência gratuita ----------
const Gr = X.gratuita(B, per);
ok(Gr.consumidas === 1 && Gr.porFonte.trilha === 0 && Gr.porFonte.chat === 1, 'indicações grátis consumidas no período, por origem');
ok(Gr.atingiramLimite === 2 && Gr.atingiramNoPeriodo === 1 && Gr.voltaramDepois === 100 && Gr.conversaoPosPaywall === 50, 'limite atingido, retorno depois do limite e conversão após o paywall');
ok(Gr.diasAteAssinar.pessoas === 2 && Gr.diasAteAssinar.mediana === 8, 'tempo do cadastro à assinatura');

// ---------- acervo ----------
const cat = [['Filme A (2001)', 'o', 0, '', 2001, 'Brasil', '', 'Sinopse', 'Drama, Comédia', 7.1, 'Film A', 100], ['Filme A (2001)', 'o', 0, '', 2001, 'Brasil', '', 'Sinopse', 'Drama', 7.1, 'Film A', 100],
  ['Outro (1995)', 'o', 0, '', 1995, 'Não identificado', '', '', 'Indefinido', null, '', null]];
const x = { cur: { 'Filme A (2001)': [] }, tec: {}, bast: { 'Filme A (2001)': 'x' }, grau: (t) => (t === 'Filme A (2001)' ? 7 : 0), vod: (t) => (t === 'Filme A (2001)' ? { st: 'confirmado', p: ['MUBI'] } : { st: 'vencido', p: [] }) };
const A = X.acervo(cat, x);
ok(A.total === 3 && A.generos[0].k === 'Drama' && A.generos[0].n === 2 && A.paises.length === 1 && A.decadas.map((d) => d.k).join() === '1990s,2000s', 'acervo por gênero, país (sem "Não identificado") e década');
ok(A.disponibilidade.estados.confirmado === 2 && A.disponibilidade.plataformas[0].k === 'MUBI' && A.desatualizados === 1, 'disponibilidade em streaming e desatualizados');
ok(A.completude.criterios.length === 12 && A.completude.piores[0].t === 'Outro (1995)' && A.completude.piores[0].faltam.includes('Sinopse') && A.completude.porCriterio.find((c) => c.k === 'sinopse').falta === 1, 'completude por critérios explícitos, com o que falta em cada filme');
ok(A.duplicados.length === 1 && A.duplicados[0][0] === 'Filme A (2001) ×2', 'possíveis duplicados (título repetido aparece com ×2)');
ok(/Não se aplica/.test(A.semImagem) && /classificação/.test(A.classificacao), 'imagem e classificação explicadas (não existem no acervo)');
const real = X.acervo((await import(F + '/_catalog.js')).default, { cur: (await import(F + '/_curadoria.js')).default, tec: (await import(F + '/_tecnica.js')).default, bast: (await import(F + '/_bastidores.js')).default, grau: (await import(F + '/_grau.js')).grauPublico, vod: (t) => ({ st: 'pendente', p: [] }) });
ok(real.total >= 500 && real.completude.media > 50 && real.completude.media <= 100, 'acervo real: completude calculada para todos os filmes');

// ---------- comunidade ----------
const posts = [{ email: 'a@x.com', film: 'Vivarium (2019)', kind: 'review', status: 'ok', created_at: iso(now - 2 * D) }, { email: 'a@x.com', film: 'Vivarium (2019)', kind: 'comment', status: 'ok', created_at: iso(now - 1 * D) }, { email: 'z@x.com', film: null, kind: 'topic', status: 'ok', created_at: iso(now - 40 * D) }, { email: 'a@x.com', film: 'Y', kind: 'review', status: 'deleted', created_at: iso(now - 1 * D) }];
const Cm = X.comunidade(B, per, U, { posts, hypes: [{ post_id: 1, email: 'z@x.com', created_at: iso(now - 1 * D) }], profiles: [{ email: 'a@x.com', nick: 'Ana', banned: false }, { email: 'z@x.com', nick: 'Zé', banned: false }, { email: 'q@x.com', nick: 'Q', banned: true }] });
ok(Cm.membros === 2 && Cm.ativos7 === 2 && Cm.ativos30 === 2 && Cm.leitores === 1, 'membros e participação em 7/30 dias (publicar ou dar HYPAR) e leitores');
ok(Cm.resenhas === 1 && Cm.comentarios === 1 && Cm.hypar === 1 && Cm.filmes[0].filme === 'Vivarium (2019)', 'resenhas, comentários, HYPAR e filmes mais discutidos (sem apagadas)');
ok(Cm.maisAtivos[0].apelido === 'Ana' && !JSON.stringify(Cm.maisAtivos).includes('@'), 'usuários mais ativos pelo apelido (sem e-mail)');
ok(Cm.comparacao.participam.pessoas === 2 && /não prova/i.test(Cm.comparacao.nota), 'participação × permanência apresentada como associação');
ok(Cm.vitrineBloqueada === 3 && Cm.frequenciaLeitura === 2.5, 'vitrine bloqueada e frequência de leitura');

// ---------- cortesias ----------
const K = X.cortesias(B);
ok(K.total === 3 && K.ativas === 2 && K.expiradas === 1 && K.usadas === 2 && K.naoUsadas === 1, 'cortesias: ativas, expiradas, usadas e não usadas (dias logados durante a cortesia)');
ok(K.converteram === 1 && K.conversao === 33.3 && K.lista.find((c) => c.email === 'z@x.com').converteu, 'conversão de cortesia em assinatura paga');
ok(K.porMotivo.find((m) => m.motivo === 'Sorteio ou promoção').usadas === 1 && K.porMotivo.some((m) => m.motivo === 'sem motivo'), 'eficiência por motivo');
ok(/viraram assinatura/.test(K.leitura) || /virando assinatura/.test(K.leitura), 'leitura em uma frase (aquisição × só acesso grátis)');

// ---------- endpoint ----------
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ADMIN_EMAIL: 'dono@site.test' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const tokens = { tDono: 'dono@site.test', tAna: 'ana@ex.com' };
let RPC = null, MISS = new Set();
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.pathname === '/auth/v1/user') { const e = tokens[((init.headers || {}).authorization || '').slice(7)]; return e ? J({ id: 'x', email: e }) : J({}, 401); }
  if (u.pathname === '/auth/v1/admin/users') return J({ users });
  if (u.pathname.startsWith('/rest/v1/rpc/')) { const fn = u.pathname.split('/').pop(); if (MISS.has(fn)) return J({}, 404); if (fn === 'fdc_uso') { RPC = JSON.parse(init.body); return J(U); } return J(fn === 'fdc_ativos' ? {} : []); }
  if (u.pathname.startsWith('/rest/v1/')) { const t = u.pathname.slice(9); if (Number(u.searchParams.get('offset') || 0) > 0) return J([]); if (t === 'posts') return J([...posts, { email: 'dono@site.test', film: 'Z', kind: 'review', status: 'ok', created_at: iso(now) }]); if (t === 'profiles') return J([{ email: 'a@x.com', nick: 'Ana', banned: false }, { email: 'dono@site.test', nick: 'Dono', banned: false }]); return J([]); }
  throw new Error('fetch ' + url);
};
const uso = await import(F + '/api/admin/uso.js');
const get = (path, tok = 'tDono') => uso.onRequestGet({ request: new Request('https://site.test' + path, { headers: { authorization: 'Bearer ' + tok } }), env });
let r = await get('/api/admin/uso?p=7');
const UJ = await r.json();
ok(r.status === 200 && UJ.uso && UJ.sorteador && UJ.catalogo && UJ.gratuita && UJ.acervo.total >= 500 && UJ.comunidade && UJ.cortesias, 'GET /api/admin/uso devolve os seis blocos');
ok(RPC.p_skip.includes('dono@site.test') && UJ.comunidade.membros === 1 && !UJ.comunidade.filmes.some((f) => f.filme === 'Z'), 'dono fora da comunidade e do uso');
ok((await get('/api/admin/uso', 'tAna')).status === 403, 'só o dono');
MISS.add('fdc_uso');
const UJ2 = await (await get('/api/admin/uso?p=30')).json();
ok(UJ2.missing.includes('fdc_uso') && UJ2.acervo.total >= 500, 'sem o etapa10.sql: avisa o que falta e o acervo aparece mesmo assim');

// ---------- SQL / Painel ----------
const sql = fs.readFileSync(ROOT + '/supabase/etapa10.sql', 'utf8');
ok(!/\b(drop\s+table|delete\s+from|truncate|alter\s+table|insert\s+into|update\s+public)\b/i.test(sql) && /fdc_uso/.test(sql), 'etapa10.sql só cria a função (não mexe em dados)');
const AV = await import(F + '/_avisos.js');
ok(AV.SQLS.some(([k, , , pr]) => k === 'etapa10' && /rpc\/fdc_uso/.test(pr)), 'etapa10.sql aparece na aba 🗄️ Supabase, conferido pela própria função');
const adm = fs.readFileSync(P + '/admin.html', 'utf8');
ok(/href="#uso"/.test(adm) && /href="#acervo"/.test(adm) && /drawUso\(\)/.test(adm), 'Painel: Uso e produto e Catálogo no menu');
{
  const dom = new JSDOM('<!doctype html><body><div id="usoCard"></div><div id="acvCard"></div></body>');
  const w = dom.window;
  const neg = adm.slice(adm.indexOf('// Negócio (Fase 3 do painel'), adm.indexOf('async function drawBiz()'));
  const code = adm.slice(adm.indexOf('// Uso e produto (Fase 4 do painel)'), adm.indexOf('// Coleta de dados (Fase 2 do painel'));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fn = new w.Function('document', 'fetch', 'H', 'esc', 'brl', neg + code + '; return drawUso;');
  await fn(w.document, async () => ({ json: async () => UJ }), {}, esc, (v) => 'R$ ' + v)();
  const t = (id) => w.document.getElementById(id).textContent;
  ok(/DAU/.test(t('usoCard')) && /Sorteador/.test(t('usoCard')) && /Experiência gratuita/.test(t('usoCard')) && /Uso do catálogo/.test(t('usoCard')) && /Participação × permanência/.test(t('usoCard')) && /Eficiência das cortesias/.test(t('usoCard')), 'Uso e produto desenha os seis cartões');
  ok(/Critério de atividade/.test(t('usoCard')) && /associação, não causa/.test(t('usoCard')), 'critério de atividade e aviso de associação visíveis');
  ok(/Completude do catálogo/.test(t('acvCard')) && /Por gênero/.test(t('acvCard')) && /Por disponibilidade/.test(t('acvCard')), 'Catálogo: completude e números do acervo');
  if (process.env.SNAP) fs.writeFileSync(process.env.SNAP, '<meta charset=utf-8><style>' + adm.slice(adm.indexOf('<style>') + 7, adm.indexOf('</style>')) + '</style><body style="padding:20px">' + w.document.body.innerHTML);
}

console.log(`\n${pass} ok, ${fail} falharam`);
if (fail) process.exit(1);
