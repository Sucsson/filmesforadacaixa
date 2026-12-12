// Mapa de disponibilidade no Brasil (VOD) — Etapa 5A.
// Os dados vêm de functions/_onde.js (conferência manual, com data e a página de origem de cada plataforma).
// O site mostra ao público SÓ o nome da plataforma com ✅, e só quando a confirmação está em dia.
// Nada de links, preços, tipo de acesso ou redirecionamentos (decisão do André, 06/12/2026).
//
// Estados internos (só o dono vê, no Painel de Controle):
//   confirmado      conferido há até VALIDADE_DIAS dias, com pelo menos uma plataforma no Brasil
//   nao_confirmado  conferido há até VALIDADE_DIAS dias, sem nenhuma plataforma encontrada
//                   (NÃO quer dizer que o filme esteja indisponível)
//   pendente        nunca conferido
//   vencido         a última conferência passou de VALIDADE_DIAS dias: precisa conferir de novo
//   divergente      fontes discordam (campo `div` em _onde.js com o motivo): precisa conferir de novo
// Aluguel e compra também contam como disponibilidade (o tipo fica guardado, mas não aparece no site).
import ONDE from './_onde.js';
import CATALOG from './_catalog.js';

export const VOD = {
  VALIDADE_DIAS: 30, // conferência quinzenal + folga
  // Referência de mercado (não é disponibilidade em tempo real): levantamento da ANCINE, ago/2025.
  ANCINE: { plataformas: 106, obras: '138 mil', data: 'agosto de 2025' },
};
// Nomes das plataformas sempre escritos igual (o teste confere). Acrescente aqui quando conferir uma nova.
export const PLATAFORMAS = ['Netflix', 'Prime Video', 'HBO Max', 'Disney+', 'Apple TV', 'Globoplay', 'MUBI', 'Paramount+', 'Telecine',
  'Claro tv+', 'YouTube Movies', 'Google Play', 'Looke', 'Pluto TV', 'Filmicca', 'Belas Artes à La Carte', 'Reserva Imovision',
  'Itaú Cultural Play', 'Sesc Digital', 'Spcine Play', 'Crunchyroll', 'Darkflix', 'Universal+', 'Oldflix', 'Libreflix', 'Vivo Play',
  'Univer Video', 'Supo Mungam Plus', 'Plex', 'Cinema Virtual', 'Box Brazil Play', 'Cinedie', 'Brasilianas',
  'Bloodstream', 'Cultpix', 'Artiflix', 'NetMovies', 'Mercado Play', 'Canal Brasil', 'Lionsgate+', 'Diamond Films', 'Sony One',
  'Filmelier Plus', 'Cindie', 'MGM+', 'Adrenalina Pura', 'Booh', 'Runtime', 'Aquarius', 'FilmBox+',
  // lista de busca do pedido padrão (André, 08/12/2026)
  'Claro video', 'MovieSaints', 'DOCSVILLE', 'DocAlliance Films', 'True Story', 'Eventive', 'Pijama Films', 'Lente Curta+', 'Takflix',
  'Dekkoo', 'Kocowa', 'Hoichoi', 'Sun Nxt', 'Tencent Video', 'Shahid VIP', 'Curiosity Stream', 'Magellan TV', 'Revry', 'WOW Presents Plus',
  'BroadwayHD', 'GOSPEL PLAY', 'KableOne', 'FOUND TV', 'MovieMe', 'Filmzie', 'Artify', 'CaixaForum+', 'TV Brasil Play', 'JustWatch TV',
  'Retina Latina', 'Bandplay'];
export const TIPOS = ['assinatura', 'aluguel', 'compra', 'gratis', 'anuncios'];
export const ESTADOS = {
  confirmado: 'Confirmado', nao_confirmado: 'Não encontrado em nenhuma plataforma', pendente: 'Pendente',
  vencido: 'Vencido', divergente: 'Divergente',
};

// Divergência em que só uma das fontes achou plataforma (a outra: nenhuma / não confirmou)
// Onde foi achado fora do Brasil: "EUA: Prime Video · Itália: Disney+" (só registro interno)
const exDe = (o) => { const e = o && o.ex; if (!e || typeof e !== 'object') return null; const t = Object.entries(e).map(([k, v]) => `${k}: ${[...new Set((v || []).map((x) => x.s))].join(', ')}`).join(' · '); return t || null; };
export const soUma = (div) => /^Só 1 IA/.test(div || '') || /: (?:nenhuma|não confirmou)\b/.test(div || '');
const dayMs = (s) => Date.parse(String(s) + 'T12:00:00-03:00');
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };

// Situação de um filme. O = dados (para os testes).
export function vodStatus(title, now = Date.now(), O = ONDE) {
  const o = O[title];
  if (!o || !o.at || Number.isNaN(dayMs(o.at))) return { st: 'pendente', p: [], at: null, age: null, src: [] };
  const br = Array.isArray(o.br) ? o.br.filter((x) => x && x.s) : [];
  const p = [...new Set(br.map((x) => String(x.s).trim()))];
  const age = Math.max(0, Math.floor((now - dayMs(o.at)) / 864e5));
  const st = o.div ? 'divergente' : age > VOD.VALIDADE_DIAS ? 'vencido' : p.length ? 'confirmado' : 'nao_confirmado';
  // Origem de cada confirmação: a página da plataforma conferida (ou a fonte anotada em `src`).
  const src = br.map((x) => ({ s: x.s, o: x.src || host(x.u) || 'conferência manual' }));
  return { st, p, at: o.at, age, src, div: o.div || null };
}

// O que o público recebe: só os nomes das plataformas confirmadas (sem links, preço ou tipo).
// 10/12/2026 (André): o card mostra "Fora do Brasil (não disponível aqui)" só quando não há plataforma no Brasil.
// Só país e nome da plataforma: sem links e sem nenhuma menção a VPN.
const PAIS = { US: 'EUA', USA: 'EUA', 'Estados Unidos': 'EUA', UK: 'Reino Unido', GB: 'Reino Unido', CA: 'Canadá', FR: 'França', DE: 'Alemanha', ES: 'Espanha', IT: 'Itália', JP: 'Japão', MX: 'México', AR: 'Argentina', PT: 'Portugal', AU: 'Austrália', KR: 'Coreia do Sul', Exterior: 'Outros países' };
export function vodPublic(title, now = Date.now(), O = ONDE) {
  const v = vodStatus(title, now, O);
  // 11/12/2026 (André): com plataforma no Brasil, só os nomes; sem plataforma aqui, "Disponível em outros países" (Plataforma - País).
  if (v.st === 'confirmado') return { p: v.p };
  const e = O[title] && O[title].ex, fora = [];
  if (v.st !== 'divergente' && e && typeof e === 'object') for (const [k, l] of Object.entries(e)) {
    if (/^(?:fora do brasil|exterior)$/i.test(String(k).trim())) continue; // sem país informado
    const ps = [...new Set((l || []).map((x) => x && String(x.s || '').replace(/[\\"']+/g, '').replace(/\s+(?:Amazon|Apple TV|Prime Video)\s+Channels?$/i, '').replace(/^Amazon Prime Video$/i, 'Prime Video').trim()).filter((s) => s && !/n[aã]o informad/i.test(s)))].slice(0, 6);
    const pais = PAIS[k] || String(k).slice(0, 30), j = fora.find((f) => f.pais === pais); // mesmo país com chaves diferentes (US/EUA) vira um só
    const lista = ps.flatMap((x) => x.split(/\s*\/\s*/)).filter(Boolean);
    if (j) j.p = [...new Set([...j.p, ...lista])].slice(0, 6); else if (lista.length) fora.push({ pais, p: [...new Set(lista)].slice(0, 6) });
  }
  return fora.length ? { p: [], fora: fora.slice(0, 8) } : { p: [] };
}

// Relatório de cobertura para o Painel. demand = { título: { rec, sav } } (indicações entregues e listas salvas).
// 10/12/2026 (André): continente de cada filme (pelo 1º país do catálogo), para equilibrar o acervo
export const CONTINENTES = ['América do Norte', 'América do Sul', 'Europa', 'Ásia', 'Oceania', 'África', 'Sem país'];
const CONT_DE = (() => { const m = {}; const add = (c, l) => l.forEach((p) => { m[p] = c; });
  add('América do Norte', ['EUA', 'Canadá', 'México', 'Cuba', 'Guatemala', 'Costa Rica', 'Panamá', 'Porto Rico', 'República Dominicana', 'Jamaica', 'Haiti', 'Honduras', 'Nicarágua', 'El Salvador']);
  add('América do Sul', ['Brasil', 'Argentina', 'Chile', 'Uruguai', 'Paraguai', 'Colômbia', 'Peru', 'Venezuela', 'Bolívia', 'Equador']);
  add('Europa', ['Reino Unido', 'França', 'Espanha', 'Alemanha', 'Irlanda', 'Suécia', 'Noruega', 'Dinamarca', 'Bélgica', 'Itália', 'Grécia', 'Finlândia', 'Tchecoslováquia', 'Tchéquia', 'República Tcheca', 'Hungria', 'Áustria', 'Holanda', 'Países Baixos', 'Polônia', 'Islândia', 'Estônia', 'União Soviética', 'Rússia', 'Letônia', 'Lituânia', 'Portugal', 'Suíça', 'Romênia', 'Sérvia', 'Iugoslávia', 'Croácia', 'Bulgária', 'Ucrânia', 'Eslováquia', 'Eslovênia', 'Bósnia', 'Luxemburgo', 'Geórgia', 'Alemanha Ocidental', 'Alemanha Oriental']);
  add('Ásia', ['Japão', 'Coreia do Sul', 'Índia', 'Hong Kong', 'Irã', 'Israel', 'China', 'Taiwan', 'Tailândia', 'Turquia', 'Filipinas', 'Indonésia', 'Vietnã', 'Malásia', 'Singapura', 'Líbano', 'Palestina', 'Cazaquistão', 'Paquistão', 'Bangladesh', 'Coreia do Norte', 'Jordânia', 'Arábia Saudita', 'Emirados Árabes Unidos', 'Camboja', 'Nepal', 'Mongólia']);
  add('Oceania', ['Austrália', 'Nova Zelândia']);
  add('África', ['África do Sul', 'Nigéria', 'Egito', 'Marrocos', 'Senegal', 'Quênia', 'Tunísia', 'Argélia', 'Gana', 'Etiópia', 'Mali', 'Burkina Faso', 'Camarões', 'Costa do Marfim', 'Angola', 'Moçambique', 'Ruanda']);
  return m; })();
const paisDe = (d) => String((d && d[5]) || '').split(/\s*[\/,;]\s*/)[0].trim();
const contDe = (pais) => (pais ? CONT_DE[pais] || 'Outros' : 'Sem país');
const PAIS_T = new Map(CATALOG.map((d) => [d[0], paisDe(d)]));
export function vodReport(now = Date.now(), O = ONDE, demand = {}, titles = CATALOG.map((d) => d[0])) {
  const by = { confirmado: [], nao_confirmado: [], pendente: [], vencido: [], divergente: [] };
  const plat = {};
  for (const t of titles) {
    const v = vodStatus(t, now, O);
    const dm = demand[t] || {};
    const pais = PAIS_T.get(t) || '';
    by[v.st].push({ pais, cont: contDe(pais), t, st: v.st, at: v.at, age: v.age, p: v.p, src: v.src, div: v.div, rec: dm.rec || 0, sav: dm.sav || 0, ex: exDe(O[t]), ...(O[t] && O[t].nota ? { nota: String(O[t].nota).slice(0, 400) } : {}) });
    if (v.st === 'confirmado') for (const s of v.p) plat[s] = (plat[s] || 0) + 1;
  }
  const total = titles.length, conf = by.confirmado.length;
  // Fila de conferência: primeiro o que o Pipoca com Feijão mais indicou/salvou; depois vencidos e divergentes, depois pendentes.
  const W = { divergente: 3, vencido: 2, pendente: 1, nao_confirmado: 0 };
  // 10/12/2026 (André): a fila (e o CSV "fila de conferência") inclui TODOS os "não encontrado em nenhuma plataforma",
  // não só os conferidos há 14+ dias: são justamente os filmes que ele quer mandar reconferir.
  const queue = [...by.divergente, ...by.vencido, ...by.pendente, ...by.nao_confirmado]
    .sort((a, b) => (b.rec * 2 + b.sav) - (a.rec * 2 + a.sav) || W[b.st] - W[a.st] || a.t.localeCompare(b.t, 'pt'));
  return {
    total,
    counts: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length])),
    uma: by.divergente.filter((x) => soUma(x.div)).length, // parte dos divergentes em que só 1 fonte achou plataforma
    coverage: total ? Math.round((conf / total) * 1000) / 10 : 0,       // % com plataforma confirmada
    checked: total ? Math.round(((conf + by.nao_confirmado.length) / total) * 1000) / 10 : 0, // % conferido e em dia
    platforms: Object.entries(plat).sort((a, b) => b[1] - a[1]).map(([s, n]) => ({ s, n })),
    validity: VOD.VALIDADE_DIAS, ancine: VOD.ANCINE,
    confirmed: by.confirmado.sort((a, b) => a.t.localeCompare(b.t, 'pt')).map((x) => ({ ...x, br: ((O[x.t] || {}).br || []).filter((b) => b && b.s).map((b) => ({ s: b.s, t: b.t || 'assinatura' })) })), // br: para o dono corrigir no Painel
    stale: [...by.vencido, ...by.divergente],
    // Para o dono conferir pessoalmente: só 1 IA identificou ou as fontes divergem (com o que cada uma disse)
    conferir: by.divergente.map((x) => ({ t: x.t, div: x.div, uma: soUma(x.div), br: ((O[x.t] || {}).br || []).filter((b) => b && b.s).map((b) => ({ s: b.s, t: b.t || 'assinatura' })), rec: x.rec, sav: x.sav }))
      .sort((a, b) => (b.rec * 2 + b.sav) - (a.rec * 2 + a.sav) || a.t.localeCompare(b.t, 'pt')),
    lista: PLATAFORMAS, tipos: TIPOS,
    queue,
    // catálogo inteiro (para o CSV completo do Painel), em ordem alfabética
    all: Object.values(by).flat().sort((a, b) => a.t.localeCompare(b.t, 'pt')).map(({ t, st, at, p, rec, sav, div, ex, nota, pais, cont }) => ({ t, st, at, p, rec, sav, div, ex, ...(nota ? { nota } : {}), pais, cont })),
    continentes: [...CONTINENTES, 'Outros'],
    fora: by.nao_confirmado.filter((x) => x.ex).length, // não achado no Brasil, mas achado em outro país (registro interno)
  };
}
