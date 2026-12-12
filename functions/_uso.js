// Inteligência de uso e produto (painel, Fase 4 — 08/12/2026). Funções puras, sem rede.
// Entradas: a base de negócio (functions/_negocio.js: B), o período e o resultado de fdc_uso (supabase/etapa10.sql).
// Critério de ATIVIDADE (definição do Painel): a conta esteve logada no site no dia (evento "ativo").
// Abrir uma página sem login não conta como uso: isso aparece à parte, como "navegadores".
import { spDate, dayStart, DAY } from './_negocio.js';

const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
const ts = (v) => (v ? new Date(v).getTime() : NaN);
const days = (a, b) => { const out = []; for (let t = dayStart(a); t <= dayStart(b); t += DAY) out.push(spDate(t)); return out; };
const lower = (s) => String(s || '').trim().toLowerCase();
const med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export const FUNC = { // nome de cada recurso no Painel (eventos de metrics)
  visita: 'Abrir o site', cta: 'Tocar em "Começar minha trilha"', trilha_inicio: 'Começar a trilha', trilha_q: 'Responder a trilha', trilha_email: 'Pedir acesso',
  sorteio: 'Sorteio', sorteado: 'Ver filme sorteado', comunidade: 'Comunidade', assinar: 'Abrir a assinatura', checkout: 'Abrir o checkout', paywall: 'Ver o paywall', limite: 'Atingir o limite grátis',
  bastidores: 'Bastidores', onde: 'Onde assistir', busca: 'Busca', filtro: 'Filtros', avaliar: 'Avaliar (👍/👎)', salvar: 'Salvar na lista',
};
export const FILTROS = { prem: 'Premissa', sent: 'Sentimento', gen: 'Gênero', pais: 'País', ano: 'Ano/década', cont: 'Continente', onde: 'Onde assistir', dur: 'Duração', nota: 'Nota IMDb', vis: 'Avaliação/lista', orig: 'Origem da história', grp: 'Agrupar' };
const PREM = { E: 'E se…?', T: 'Tempo fora de ordem', R: 'Realidades alternativas', A: 'Amores incomuns', I: 'Jogos de identidade', X: 'O impossível acontece', S: 'Experimentos psicológicos', D: 'Destinos improváveis', M: 'Mundos imaginários' };
const SENT = { r: 'Para dar boas risadas', a: 'Para se apaixonar', i: 'Para sair inspirado', p: 'Para pensar na vida', n: 'Para dar um nó na cabeça', s: 'Para viver reviravoltas insanas', g: 'Para roer as unhas', d: 'Para não dormir à noite', e: 'Para se emocionar', v: 'Para viajar sem sair do lugar', b: 'Para ficar de boca aberta', c: 'Para ver abraçado' };
const VALOR = { dur: { c: 'Curtas (até 40 min)', 90: 'Até 1h30', 120: 'De 1h30 a 2h', 121: 'Mais de 2h', s: 'Séries' }, nota: { 8: 'IMDb 8+', 7: 'IMDb 7+', 6: 'IMDb 6+', '-6': 'IMDb abaixo de 6', none: 'Sem nota' }, vis: { bom: 'Bons', ruim: 'Ruins', nao: 'Ainda não avaliei', fav: 'Favoritos do Público', novo: 'Recém-adicionados' }, orig: { lit: 'Adaptações literárias' }, onde: { '*': 'Em alguma plataforma' } };
export function filtroNome(ref) {
  const i = String(ref).indexOf('='); const id = i < 0 ? ref : ref.slice(0, i), v = i < 0 ? '' : ref.slice(i + 1);
  const val = id === 'prem' ? PREM[v] || v : id === 'sent' ? SENT[v] || v : (VALOR[id] || {})[v] || v;
  return { grupo: FILTROS[id] || id, valor: val };
}

// ---------- uso geral ----------
export function usoGeral(B, per, U) {
  const ds = days(per.from, per.to);
  const ativosDia = (d) => Object.values(B.A).filter((x) => x.includes(d)).length;
  const serie = ds.map((d) => ({ d, contas: ativosDia(d), nav: ((U.dias || []).find((x) => x.d === d) || {}).nav || 0 }));
  const dau = serie.length ? r1(serie.reduce((a, x) => a + x.contas, 0) / serie.length) : 0;
  const distinto = (a, b) => Object.values(B.A).filter((x) => x.some((d) => d >= a && d <= b)).length;
  const wau = distinto(spDate(dayStart(per.to) - 6 * DAY), per.to), mau = distinto(spDate(dayStart(per.to) - 29 * DAY), per.to);
  const dpc = Object.values(U.diasPorConta || {});
  const faixa = (a, b) => dpc.filter((n) => n >= a && n <= b).length;
  const ev = U.eventos || [];
  const porRecurso = {}; for (const e of ev) { const k = e.k; porRecurso[k] ||= { k, nome: FUNC[k] || k, nav: 0, navDias: 0 }; porRecurso[k].nav = Math.max(porRecurso[k].nav, e.nav); porRecurso[k].navDias += e.navDias; }
  const recursos = Object.values(porRecurso).filter((r) => !['visita', 'limite', 'trilha_q', 'cta', 'trilha_inicio'].includes(r.k)).sort((a, b) => b.nav - a.nav);
  return {
    dau, wau, mau, aderencia: pct(dau, mau), // aderência = DAU/MAU
    contasAtivas: dpc.length, diasPorConta: dpc.length ? r1(dpc.reduce((a, b) => a + b, 0) / dpc.length) : null,
    retorno: pct(faixa(2, 1e9), dpc.length), faixas: { um: faixa(1, 1), doisATres: faixa(2, 3), quatroASete: faixa(4, 7), oitoMais: faixa(8, 1e9) },
    serie, recursos,
    sessao: 'O site não mede sessões nem tempo de tela (só um registro por navegador, por ação, por dia). Os "dias de uso" fazem o papel de frequência.',
  };
}

// ---------- sorteador ----------
export function sorteador(B, U) {
  const S = U.sorteio || [], ev = (U.eventos || []).filter((e) => e.k === 'sorteio');
  const navDias = ev.reduce((a, e) => a + e.navDias, 0);
  const ligados = S.filter((x) => x.email);
  const pagou = (e) => e && e in B.first;
  const gratis = S.filter((x) => !x.assinante), gratisLig = gratis.filter((x) => x.email);
  return {
    usos: navDias, pessoas: S.length, assinantes: S.filter((x) => x.assinante).length, gratis: gratis.length,
    usosPorPessoa: S.length ? r1(navDias / S.length) : null, voltaram: pct(S.filter((x) => x.dias >= 2).length, S.length),
    maisSorteados: ((U.top || {}).sorteado || []).slice(0, 15).map((x) => ({ filme: x.ref, n: x.n })),
    ligados: ligados.length, conversao: pct(ligados.filter((x) => pagou(x.email)).length, ligados.length),
    conversaoGratis: pct(gratisLig.filter((x) => pagou(x.email)).length, gratisLig.length), gratisLigados: gratisLig.length,
    nota: 'O sorteio é contado uma vez por navegador por dia: "usos" = dias de uso (o número real de sorteios é igual ou maior). A conversão só considera navegadores em que a pessoa já entrou na conta.',
  };
}

// ---------- catálogo: uso ----------
export function catalogoUso(U, posts = []) {
  const T = U.top || {}, top = (k, s) => (T[k] || []).filter((x) => s == null || x.s === s).slice(0, 15).map((x) => ({ filme: x.ref, n: x.n }));
  const filtros = {}; for (const x of T.filtro || []) { const { grupo, valor } = filtroNome(x.ref); (filtros[grupo] ||= []).push({ valor, n: x.n }); }
  const res = {}; for (const p of posts) if (p.film && p.kind === 'review' && p.status !== 'removed' && p.status !== 'deleted') res[p.film] = (res[p.film] || 0) + 1;
  const ev = (k) => (U.eventos || []).filter((e) => e.k === k).reduce((a, e) => a + e.nav, 0);
  return {
    visualizados: top('bastidores'), sorteados: top('sorteado'), salvos: top('salvar'), bons: top('avaliar', 1), ruins: top('avaliar', 2),
    pesquisas: (T.busca || []).slice(0, 20).map((x) => ({ termo: x.ref, n: x.n })), filtros,
    disponibilidade: { navegadores: ev('onde'), filmes: top('onde') },
    resenhados: Object.entries(res).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 15).map(([filme, n]) => ({ filme, n })),
    avaliados: (() => { const m = {}; for (const x of T.avaliar || []) m[x.ref] = (m[x.ref] || 0) + x.n; return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([filme, n]) => ({ filme, n })); })(),
    nota: '"Visualizados" = bastidores abertos (o card do filme aparece na lista sem ser aberto). Navegadores únicos por filme no período. Os nomes dos filmes só chegam de assinantes (a conta grátis vê prévias sem título).',
  };
}

// ---------- experiência gratuita ----------
export function gratuita(B, per) {
  const inP = (t) => t >= per.t0 && t < per.t1;
  let consumidas = 0; const porFonte = { trilha: 0, chat: 0 };
  for (const [e, ts0] of Object.entries(B.FP)) for (const t of ts0) if (inP(t)) consumidas++;
  for (const f of B.FPraw || []) if (inP(ts(f.created_at)) && porFonte[f.source] != null) porFonte[f.source]++;
  const limite = Object.entries(B.FP).filter(([, l]) => l.length >= 3);
  const limiteNoPeriodo = limite.filter(([, l]) => inP(l[2]));
  const voltou = limite.filter(([e, l]) => (B.A[e] || []).some((d) => d > spDate(l[2])));
  const pagouDepois = limite.filter(([e, l]) => B.first[e] != null && B.first[e] >= l[2]);
  const U = Object.fromEntries(B.U.map((u) => [u.email, u.t]));
  const tempo = Object.entries(B.first).filter(([e, t]) => U[e] != null && t >= U[e]).map(([e, t]) => (t - U[e]) / DAY);
  return {
    consumidas, porFonte, atingiramLimite: limite.length, atingiramNoPeriodo: limiteNoPeriodo.length,
    voltaramDepois: pct(voltou.length, limite.length), voltaramN: voltou.length,
    conversaoPosPaywall: pct(pagouDepois.length, limite.length), pagaramN: pagouDepois.length,
    diasAteAssinar: { media: tempo.length ? r1(tempo.reduce((a, b) => a + b, 0) / tempo.length) : null, mediana: tempo.length ? r1(med(tempo)) : null, pessoas: tempo.length },
    nota: '"Voltaram" = entraram no site em algum dia depois do dia da 3ª indicação (contagem de dias logados desde a Etapa 5). Tempo até assinar = do cadastro ao 1º pagamento.',
  };
}

// ---------- catálogo: acervo e completude ----------
// cat: linhas de _catalog.js · extra: { cur, tec, bast, grau(t)->n, vod(t)->{st,p}, ci(t)->bool (classificação conferida) }
export const CRITERIOS = [
  ['sinopse', 'Sinopse', (d) => !!String(d[7] || '').trim()],
  ['genero', 'Gênero', (d) => !!d[8] && d[8] !== 'Indefinido'],
  ['pais', 'País', (d) => !!d[5] && d[5] !== 'Não identificado'],
  ['ano', 'Ano', (d) => Number.isInteger(d[4]) && d[4] > 1880],
  ['original', 'Título original', (d) => !!String(d[10] || '').trim()],
  ['nota', 'Nota IMDb', (d) => d[9] != null],
  ['curadoria', 'Curadoria (premissa, experiências)', (d, x) => !!x.cur[d[0]]],
  ['ficha', 'Ficha técnica', (d, x) => !!x.tec[d[0]]],
  ['bastidores', 'Bastidores', (d, x) => !!x.bast[d[0]]],
  ['grau', 'Grau de feijão publicado', (d, x) => x.grau(d[0]) > 0],
  ['onde', 'Onde assistir confirmado em dia', (d, x) => x.vod(d[0]).st === 'confirmado'],
  ['classind', 'Classificação indicativa conferida', (d, x) => !!(x.ci && x.ci(d[0]))],
];
export function acervo(cat, x) {
  const by = (f) => { const m = {}; for (const d of cat) for (const k of f(d)) m[k] = (m[k] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'pt')).map(([k, n]) => ({ k, n })); };
  const split = (s) => String(s || '').split(',').map((t) => t.trim()).filter(Boolean);
  const vst = {}; const plat = {};
  for (const d of cat) { const v = x.vod(d[0]); vst[v.st] = (vst[v.st] || 0) + 1; if (v.st === 'confirmado') for (const p of v.p) plat[p] = (plat[p] || 0) + 1; }
  const faixaNota = (n) => (n == null ? 'Sem nota' : n >= 8 ? '8 ou mais' : n >= 7 ? '7 a 7,9' : n >= 6 ? '6 a 6,9' : 'abaixo de 6');
  // completude: % dos critérios cumpridos, por filme e no acervo
  const fichas = cat.map((d) => { const ok = CRITERIOS.map(([k, , f]) => !!f(d, x)); return { t: d[0], ok, score: Math.round((ok.filter(Boolean).length / CRITERIOS.length) * 1000) / 10 }; });
  const porCriterio = CRITERIOS.map(([k, nome], i) => ({ k, nome, ok: fichas.filter((f) => f.ok[i]).length, falta: fichas.filter((f) => !f.ok[i]).length }));
  const norm = (t) => lower(String(t).replace(/\s*\(\d{4}\)\s*$/, '')).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const grupos = {}; for (const d of cat) (grupos[norm(d[0]) + '|' + d[4]] ||= []).push(d[0]);
  const orig = {}; for (const d of cat) if (d[10]) (orig[lower(d[10]) + '|' + d[4]] ||= []).push(d[0]);
  // mesmo título (ou mesmo título original) no mesmo ano; título repetido aparece como "Título ×2"
  const dup = [...Object.values(grupos), ...Object.values(orig)].filter((l) => l.length > 1)
    .map((l) => { const c = {}; for (const t of l) c[t] = (c[t] || 0) + 1; return Object.entries(c).map(([t, n]) => (n > 1 ? `${t} ×${n}` : t)); });
  const dupU = [...new Map(dup.map((l) => [l.slice().sort().join('|'), l])).values()];
  return {
    total: cat.length,
    generos: by((d) => split(d[8]).filter((g) => g !== 'Indefinido')), paises: by((d) => split(d[5]).filter((p) => p !== 'Não identificado')),
    decadas: by((d) => (Number.isInteger(d[4]) ? [Math.floor(d[4] / 10) * 10 + 's'] : [])).sort((a, b) => a.k.localeCompare(b.k)),
    anos: by((d) => (Number.isInteger(d[4]) ? [String(d[4])] : [])).sort((a, b) => b.k.localeCompare(a.k)),
    notas: by((d) => [faixaNota(d[9])]),
    formatos: by((d) => [d[11] == null ? 'Série' : d[11] <= 40 ? 'Curta' : 'Longa']),
    disponibilidade: { estados: vst, plataformas: Object.entries(plat).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, n })) },
    completude: { media: fichas.length ? r1(fichas.reduce((a, f) => a + f.score, 0) / fichas.length) : 0, completos: fichas.filter((f) => f.score === 100).length, porCriterio,
      piores: fichas.slice().sort((a, b) => a.score - b.score || a.t.localeCompare(b.t)).slice(0, 25).map((f) => ({ t: f.t, score: f.score, faltam: CRITERIOS.filter((c, i) => !f.ok[i]).map((c) => c[1]) })),
      criterios: CRITERIOS.map(([k, nome]) => nome) },
    duplicados: dupU, desatualizados: (vst.vencido || 0) + (vst.divergente || 0),
    semImagem: 'Não se aplica: a arte de cada filme é gerada pelo site a partir do tipo de premissa (não há imagem cadastrada).',
    classificacao: x.ci ? `Classificação indicativa brasileira conferida em ${cat.filter((d) => x.ci(d[0])).length} de ${cat.length} filmes (inclui os não classificados no Brasil); detalhes e pendências em Catálogo › Classificação.` : 'A classificação indicativa ainda não foi informada.',
  };
}

// ---------- comunidade ----------
export function comunidade(B, per, U, { posts = [], hypes = [], profiles = [] }) {
  const end = Math.min(per.t1, B.now), inW = (t, n) => t > end - n * DAY && t <= end;
  const P = posts.filter((p) => p.status !== 'deleted').map((p) => ({ ...p, email: lower(p.email), t: ts(p.created_at) }));
  const Hh = hypes.map((h) => ({ ...h, email: lower(h.email), t: ts(h.created_at) }));
  const membros = profiles.filter((p) => !p.banned);
  const nick = Object.fromEntries(profiles.map((p) => [lower(p.email), p.nick]));
  const part = (n) => new Set([...P.filter((p) => inW(p.t, n)).map((p) => p.email), ...Hh.filter((h) => inW(h.t, n)).map((h) => h.email)]);
  const leitores = new Set((U.leitoresContas || []).map(lower));
  const inP = (t) => t >= per.t0 && t < per.t1;
  const Pp = P.filter((p) => inP(p.t));
  const filmes = {}; for (const p of Pp) if (p.film) { filmes[p.film] ||= { filme: p.film, resenhas: 0, outros: 0, pessoas: new Set() }; filmes[p.film][p.kind === 'review' ? 'resenhas' : 'outros']++; filmes[p.film].pessoas.add(p.email); }
  const ativ = {}; for (const p of Pp) ativ[p.email] = (ativ[p.email] || 0) + 2; for (const h of Hh.filter((h) => inP(h.t))) ativ[h.email] = (ativ[h.email] || 0) + 1;
  // participação × retenção (associação observada, não causa): entre quem já pagou
  const pagantes = new Set(B.subs.filter((s) => s.status === 'authorized' && s.until && ts(s.until) > B.now).map((s) => s.email));
  const participou = new Set([...P.filter((p) => p.t <= end).map((p) => p.email), ...Hh.filter((h) => h.t <= end).map((h) => h.email)]);
  const quemPagou = Object.keys(B.first);
  const grupo = (list) => {
    const a = spDate(end - 29 * DAY), b = spDate(end);
    const dias = list.map((e) => (B.A[e] || []).filter((d) => d >= a && d <= b).length);
    return { pessoas: list.length, aindaPagam: pct(list.filter((e) => pagantes.has(e)).length, list.length), diasAtivos30: dias.length ? r1(dias.reduce((x, y) => x + y, 0) / dias.length) : null, ativos30: pct(dias.filter((n) => n > 0).length, list.length) };
  };
  const evC = (U.eventos || []).filter((e) => e.k === 'comunidade' && e.s === 1);
  const nav = evC.reduce((a, e) => a + e.nav, 0), navDias = evC.reduce((a, e) => a + e.navDias, 0);
  const vitrine = (U.eventos || []).filter((e) => e.k === 'comunidade' && e.s === 0).reduce((a, e) => a + e.nav, 0);
  return {
    membros: membros.length, ativos7: part(7).size, ativos30: part(30).size, leitores: leitores.size,
    resenhas: Pp.filter((p) => p.kind === 'review').length, comentarios: Pp.filter((p) => p.kind === 'comment').length, topicos: Pp.filter((p) => p.kind === 'topic').length,
    hypar: Hh.filter((h) => inP(h.t)).length,
    avaliacoes: (U.eventos || []).filter((e) => e.k === 'avaliar').reduce((a, e) => a + e.nav, 0),
    filmes: Object.values(filmes).map((f) => ({ filme: f.filme, resenhas: f.resenhas, outros: f.outros, pessoas: f.pessoas.size })).sort((a, b) => (b.resenhas + b.outros) - (a.resenhas + a.outros) || b.pessoas - a.pessoas).slice(0, 10),
    maisAtivos: Object.entries(ativ).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([e, n]) => ({ apelido: nick[e] || '(sem apelido)', pontos: n, assinante: pagantes.has(e) })),
    participacao: { assinantes: [...participou].filter((e) => pagantes.has(e)).length, gratis: [...participou].filter((e) => !pagantes.has(e)).length,
      nota: 'A comunidade é aberta só a assinantes (a conta grátis vê a vitrine bloqueada), por isso quase toda participação vem de assinantes; "grátis" aqui são ex-assinantes.' },
    vitrineBloqueada: vitrine, frequenciaLeitura: nav ? r1(navDias / nav) : null,
    comparacao: { participam: grupo(quemPagou.filter((e) => participou.has(e))), naoParticipam: grupo(quemPagou.filter((e) => !participou.has(e))),
      nota: 'Associação observada entre quem já pagou: quem participa (publicou ou deu HYPAR) × quem não participa. Não prova que a comunidade cause a permanência. Conversão em assinante não se compara aqui, porque só assinante participa.' },
  };
}

// ---------- cortesias: eficiência ----------
export function cortesias(B) {
  const now = B.now;
  const L = (B.courts || []).map((c) => {
    const e = lower(c.email), g = ts(c.granted_at), u = ts(c.until);
    const a = spDate(g), b = spDate(Math.min(u, now));
    const dias = (B.A[e] || []).filter((d) => d >= a && d <= b).length;
    const pagou = B.first[e] != null && B.first[e] >= g - DAY;
    const jaPagava = B.first[e] != null && B.first[e] < g - DAY;
    return { email: e, concedida: c.granted_at, por: c.granted_by, motivo: c.reason, ate: c.until, ativa: u > now, diasUso: dias, usada: dias > 0, converteu: pagou, jaPagava };
  });
  const n = L.length, usadas = L.filter((x) => x.usada), conv = L.filter((x) => x.converteu);
  const motivos = {}; for (const x of L) { const m = String(x.motivo || 'sem motivo').split(' · ')[0]; motivos[m] ||= { motivo: m, n: 0, usadas: 0, converteram: 0 }; motivos[m].n++; if (x.usada) motivos[m].usadas++; if (x.converteu) motivos[m].converteram++; }
  return {
    total: n, ativas: L.filter((x) => x.ativa).length, expiradas: L.filter((x) => !x.ativa).length,
    usadas: usadas.length, naoUsadas: n - usadas.length, diasMedios: usadas.length ? r1(usadas.reduce((a, x) => a + x.diasUso, 0) / usadas.length) : null,
    conversao: pct(conv.length, L.filter((x) => !x.jaPagava).length), converteram: conv.length,
    porMotivo: Object.values(motivos).sort((a, b) => b.n - a.n), lista: L.sort((a, b) => String(b.concedida).localeCompare(String(a.concedida))),
    leitura: n ? (conv.length ? 'Há cortesias virando assinatura paga.' : usadas.length ? 'As cortesias estão sendo usadas, mas ainda não viraram assinatura paga.' : 'As cortesias ainda não foram usadas (ninguém entrou no site durante a cortesia).') : 'Nenhuma cortesia registrada desde a Fase 2.',
    nota: '"Usada" = a pessoa entrou no site em pelo menos um dia durante a cortesia. Conversão = 1º pagamento depois da cortesia, entre quem não pagava antes. Cortesias anteriores à Fase 2 entram com a data aproximada.',
  };
}
