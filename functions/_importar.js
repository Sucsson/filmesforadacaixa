// Importar a pesquisa feita no ChatGPT ou no Gemini (pedido do André, 08/12/2026).
// Os pedidos padrão (docs/pedidos-pesquisa.md) fazem as IAs responderem em blocos:
//   PCF-IMPORT v1        -> filmes novos (viram sugestões na fila do Painel; nada entra no catálogo sem o dono aprovar)
//   PCF-IMPORT v1 ONDE   -> conferência de "onde assistir" de filmes do acervo (atualiza functions/_onde.js por commit);
//                           5ª coluna opcional = classificação indicativa (vai para functions/_classind.js, regras de _ci.js)
//   PCF-IMPORT v1 CLASSIFICACAO -> classificação indicativa brasileira (atualiza functions/_classind.js; regras em _ci.js)
// Cada bloco termina em "FIM". Uma linha por filme, campos separados por "|". "?" = dado incerto.
import CATALOG from './_catalog.js';
import { PLATAFORMAS, TIPOS } from './_vod.js';
import { noCatalogo, nrm } from './_sugestoes.js';
import { combinarClasse, CI_ATIVA } from './_ci.js';
import CLASSIND from './_classind.js';

export const FONTES = ['ChatGPT', 'Gemini', 'Grok', 'Copilot', 'Outra'];
// Nomes que as IAs costumam escrever -> nome padrão do site
const ALIAS = {
  'amazon prime video': 'Prime Video', 'amazon prime': 'Prime Video', 'prime': 'Prime Video', 'amazon': 'Prime Video', 'prime video channels': 'Prime Video', 'amazon video': 'Prime Video',
  'max': 'HBO Max', 'hbo': 'HBO Max', 'hbomax': 'HBO Max', 'apple tv+': 'Apple TV', 'apple tv plus': 'Apple TV', 'itunes': 'Apple TV', 'apple tv store': 'Apple TV', 'apple tv app': 'Apple TV',
  'disney plus': 'Disney+', 'paramount plus': 'Paramount+', 'globo play': 'Globoplay', 'claro tv+': 'Claro tv+', 'claro tv': 'Claro tv+',
  'google play filmes': 'Google Play', 'google tv': 'Google Play', 'youtube filmes': 'YouTube Movies', 'youtube movies': 'YouTube Movies', 'youtube filmes e series': 'YouTube Movies', 'mubi': 'MUBI',
  'telecine play': 'Telecine', 'pluto': 'Pluto TV', 'belas artes a la carte': 'Belas Artes à La Carte', 'itau cultural play': 'Itaú Cultural Play', 'spcine': 'Spcine Play',
  'mgm': 'MGM+', 'mgm plus': 'MGM+', 'lionsgate plus': 'Lionsgate+', 'universal plus': 'Universal+', 'mercado livre': 'Mercado Play', 'vivo play': 'Vivo Play',
  'filmelier+': 'Filmelier Plus', 'filmelier': 'Filmelier Plus', 'reserva imovision amazon': 'Reserva Imovision', 'filmbox': 'FilmBox+', 'filmbox+': 'FilmBox+', 'paramount+ premium': 'Paramount+', 'paramount premium': 'Paramount+', 'justwatch tv beta': 'JustWatch TV',
  'docalliance': 'DocAlliance Films', 'doc alliance films': 'DocAlliance Films', 'curiositystream': 'Curiosity Stream', 'magellantv': 'Magellan TV', 'wow presents': 'WOW Presents Plus', 'broadway hd': 'BroadwayHD', 'gospel play': 'GOSPEL PLAY', 'sun nxt': 'Sun Nxt', 'sunnxt': 'Sun Nxt', 'lente curta': 'Lente Curta+', 'caixaforum': 'CaixaForum+', 'tv brasil': 'TV Brasil Play', 'found tv': 'FOUND TV',
};
// Lojas: sem outra indicação, o tipo é aluguel/compra (não assinatura)
const LOJA = /^(apple tv store|amazon video|google play( filmes)?|claro video|itunes|youtube filmes)$/;
const PLAT = Object.fromEntries(PLATAFORMAS.map((p) => [nrm(p), p]));
const TIPO = { aluguel: 'aluguel', alugar: 'aluguel', rent: 'aluguel', compra: 'compra', comprar: 'compra', buy: 'compra', gratis: 'gratis', gratuito: 'gratis', free: 'gratis', anuncios: 'anuncios', 'com anuncios': 'anuncios', ads: 'anuncios', assinatura: 'assinatura', streaming: 'assinatura' };
// 10/12/2026: 5ª coluna do pedido de "onde assistir" = onde a IA achou o filme FORA do Brasil (só quando não achou no Brasil).
// "EUA: Netflix, Hulu; Reino Unido: MUBI" -> { EUA: [{ s: 'Netflix' }, { s: 'Hulu' }], 'Reino Unido': [{ s: 'MUBI' }] }. Registro interno.
export function lerFora(t) {
  const x = String(t ?? '').trim();
  if (!x || x === '—' || x === '-' || /^(\+?18|n[ãa]o encontrad[oa]|nenhum[a]?|n\/a|sem\b)/i.test(x)) return {};
  const out = {};
  for (const seg of x.split(/\s*[;·]\s*/).filter(Boolean)) {
    const m = /^([^:]{2,40}):\s*(.+)$/.exec(seg); const pais = (m ? m[1] : 'Exterior').trim(), lista = (m ? m[2] : seg);
    const ps = lista.split(/\s*,\s*/).map((s) => s.replace(/\s*\((assinatura|aluguel|compra|gr[aá]tis)\)\s*$/i, '').trim()).filter((s) => s && s.length <= 60 && !/n[ãa]o encontrad/i.test(s));
    if (ps.length) out[pais] = [...(out[pais] || []), ...ps.map((s) => ({ s }))];
  }
  return out;
}
const vazio = (v) => { const t = String(v ?? '').trim(); return !t || t === '?' || t === '—' || t === '-' ? '' : t; };
// Respostas que querem dizer "nenhuma plataforma" (as IAs escrevem de vários jeitos, ex.: "Sem streaming no Brasil")
const NAO = /^(?:n\/a|nada|nenhum[ao]?\b.*|.*\bn[aã]o encontrad[oa]s?\b.*|.*\bsem (?:streaming|plataformas?|disponibilidade)\b.*|.*\bindispon[ií]ve(?:l|is)\b.*|.*\bn[aã]o (?:est[aá] |h[aá] )?(?:dispon[ií]vel|em (?:nenhuma|streaming))\b.*|.*\bsaiu d[oa]\b.*)$/i;
// "Não confirmado": a IA não conseguiu verificar. NÃO é o mesmo que "não encontrado" (não grava nada).
const INCERTO = /^n[aã]o confirmad|outras plataformas n[aã]o confirmadas|^n[aã]o encontrad[oa] em assinatura/i;
const NEGA = /indispon|n[aã]o (?:est[aá] |consta )?dispon|consta indispon|informa indispon|indica indispon|n[aã]o est[aá] mais|saiu d/i;
const RESSALVA = /pendente|indicad[oa]|localizad[oa]|a confirmar|confirmar cat|registro de disponibilidade anterior|aten[cç][aã]o/i;
// A própria IA avisa que achou outra obra (ex.: uma série com o mesmo nome): a plataforma não vale para o filme.
const OUTRA_OBRA = /[ée] de uma s[ée]rie|n[aã]o (?:de )?um filme|outr[ao] (?:t[ií]tulo|obra|filme)/i;
const tipoDe = (txt) => { const k = nrm(txt); return /\balug/.test(k) ? 'aluguel' : /\bcompr/.test(k) ? 'compra' : /an[uú]ncio|anuncio/.test(k) ? 'anuncios' : /gratuit|gratis|\bfree\b/.test(k) ? 'gratis' : /assinatura/.test(k) ? 'assinatura' : null; };
// 10/12/2026 (André): distribuidoras viram a plataforma onde o filme está (Prime Video); Claro video virou Claro tv+
const REDIR = { 'Reserva Imovision': 'Prime Video', 'Diamond Films': 'Prime Video', 'Claro video': 'Claro tv+' };
function nomePlataforma(nome) {
  let n = nome.trim().replace(/^canais?\s+/i, '').replace(/\s+(?:no|na|via)\s+(?:prime video|amazon|apple tv)$/i, '').replace(/\s+(?:amazon|apple tv|prime video)\s+channels?$/i, '').replace(/\s+channels?$/i, '').trim();
  const k = nrm(n);
  const s0 = PLAT[k] || ALIAS[k] || ALIAS[k.replace(/ brasil$/, '')] || null;
  return { s: REDIR[s0] || s0, loja: LOJA.test(n.toLowerCase().trim()), nome: n };
}
// "Prime Video (aluguel); Netflix" ou texto livre ("Apple TV Store — página localizada; Netflix indisponível")
// -> { ok: [{ s, t, ressalva }], desconhecidas, negadas, nenhuma, incerto }
const limpaNome = (n) => n.replace(/\s+(?:indispon[ií]vel.*|n[aã]o dispon[ií]vel.*|consta indispon.*|informa indispon.*)$/i, '').replace(/^p[aá]gina\s+(?:d[oa]\s+)?/i, '').replace(/\s+consultada.*$/i, '').trim();
const nomes0 = (cabeca) => cabeca.split(/,|\s+e\s+(?=[A-Z])|\s+ou\s+/).map((x) => x.trim()).filter(Boolean);
export function lerPlataformas(txt) {
  const t = vazio(txt);
  const out = { ok: [], desconhecidas: [], negadas: [], nenhuma: false, incerto: false };
  if (!t) return out;
  if (INCERTO.test(t) || OUTRA_OBRA.test(t)) { out.incerto = true; return out; } // achou outra obra: nada vale para o filme
  for (const seg of t.split(/;|\n|\s+\/\s+/).map((x) => x.trim()).filter(Boolean)) {
    const TALVEZ = /^(?:[àa]s vezes|talvez|poss[ií]vel(?:mente)?|eventualmente)\s+/i, segTalvez = TALVEZ.test(seg);
    const [cabeca, ...resto] = seg.replace(TALVEZ, '').split(/\s+[—–]\s+|\s+-\s+/);
    const coment = resto.join(' — ');
    const tipoSeg = tipoDe(coment), ressalva = RESSALVA.test(coment);
    // "não encontrado", "sem streaming…" sem citar plataforma: nenhuma ("Netflix indisponível" é tratado abaixo, como negada)
    if (NAO.test(cabeca) && !nomes0(cabeca).some((n) => nomePlataforma(limpaNome(n)).s)) { out.nenhuma = true; continue; }
    const nomes = nomes0(cabeca);
    for (const raw of nomes) {
      const talvez = segTalvez || TALVEZ.test(raw);
      const m = /^(.*?)\s*(?:\(([^)]*)\))?\s*$/.exec(raw.replace(TALVEZ, ''));
      const neg = NEGA.test(m[1]) || NEGA.test(coment);
      const nomeLimpo = limpaNome(m[1]);
      const p = nomePlataforma(nomeLimpo);
      if (!p.s) { if (!neg && !NAO.test(raw)) out.desconhecidas.push(p.nome); continue; }
      if (neg) { out.negadas.push(p.s); continue; }
      const tipo = tipoDe(m[2] || '') || tipoSeg || (p.loja ? 'aluguel' : 'assinatura');
      if (!out.ok.some((o) => o.s === p.s)) out.ok.push({ s: p.s, t: TIPOS.includes(tipo) ? tipo : 'assinatura', ...(ressalva || talvez ? { ressalva: true } : {}) });
    }
  }
  if (!out.ok.length && (out.negadas.length || NAO.test(t))) out.nenhuma = true;
  if (out.ok.length) out.nenhuma = false;
  return out;
}
const linhaHeader = (cols) => /^t[ií]tulo/i.test(cols[0]) && cols.length >= 2 && cols.slice(1).some((c) => /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ ()"";/-]{4,}$/.test(c));
const dataOk = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : '');
// Separa os blocos do texto colado (aceita texto antes/depois, crases de código, marcadores de lista).
// 10/12/2026: respostas com Markdown (Copilot e outras): **negrito**, _itálico_, `código`, barras de tabela diferentes (│ ｜ ∣),
// tabulação no lugar da barra e espaços especiais. Tudo vira texto simples antes de ler.
const TRAV = /^(.{2,200}?\(\d{4}\))\s+[-–—:]\s+(.+)$/; // "Título (ano) - Netflix" ou "Título (ano) — não encontrado"
const limparLinha = (raw) => String(raw || '')
  .replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/[│｜∣¦]/g, '|').replace(/\t+/g, ' | ')
  .replace(/^\s*(?:>\s*)+/, '').replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '')
  .replace(/\*\*|__/g, '').replace(/(^|[\s|])\*(\S)/g, '$1$2').replace(/(\S)\*(?=[\s|]|$)/g, '$1')
  .replace(/`+/g, '').trim();
export function lerBlocos(texto) {
  const linhas = String(texto || '').replace(/\r/g, '').split('\n');
  const blocos = []; let cur = null;
  for (let raw of linhas) {
    const l = limparLinha(raw);
    const h = /^(?:#+\s*)?PCF-IMPORT\s+v1(?:\s+(ONDE|CLASSIFICA[CÇ][AÃ]O|CLASSIND))?\b/i.exec(l);
    if (h) { cur = { tipo: !h[1] ? 'filmes' : /^onde$/i.test(h[1]) ? 'onde' : 'classe', linhas: [] }; blocos.push(cur); continue; }
    if (!cur) continue;
    if (/^(?:#+\s*)?FIM\.?$/i.test(l)) { cur = null; continue; } // só a palavra sozinha: "Fim dos Tempos (2008)" é um filme
    // 10/12/2026 (Copilot): "Título (ano) - plataformas" (travessão no lugar da barra), uma linha por filme, às vezes sem FIM
    if (!l.includes('|')) { const m = TRAV.exec(l); if (m) cur.linhas.push([m[1].trim(), m[2].trim()]); continue; }
    // tabela markdown (| a | b |): tira as barras das pontas; senão, uma barra no fim quer dizer última coluna em branco (ex.: "+18" vazio)
    const cols = (l.startsWith('|') ? l.replace(/^\||\|$/g, '') : l).split('|').map((c) => c.trim());
    if (linhaHeader(cols) || cols.every((c) => /^:?-{2,}:?$/.test(c) || !c)) continue;
    cur.linhas.push(cols);
  }
  // Sem o cabeçalho "PCF-IMPORT" (ex.: o Grok responde numa tabela): linhas "Título (ano) | onde assistir | …" viram um bloco ONDE
  if (!blocos.length) {
    const sem = { tipo: 'onde', linhas: [] };
    for (const raw of linhas) {
      const l = limparLinha(raw);
      if (!l.includes('|')) { const m = TRAV.exec(l); if (m) sem.linhas.push([m[1].trim(), m[2].trim()]); continue; }
      const cols = l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (cols.length >= 2 && /\(\d{4}\)\s*$/.test(cols[0]) && !linhaHeader(cols)) sem.linhas.push(cols);
    }
    if (sem.linhas.length) blocos.push(sem);
  }
  return blocos;
}
// Filmes do acervo pelo título exato ("Título (ano)") ou, sem ano no catálogo, "Título (ano)" montado como no pedido.
const porTitulo = (() => { const m = new Map(); for (const d of CATALOG) { m.set(nrm(d[0]), d[0]); if (!/\(\d{4}\)\s*$/.test(d[0]) && d[4]) m.set(nrm(`${d[0]} (${d[4]})`), d[0]); } return m; })();
// 10/12/2026: também acha pelo título original (ex.: "La casa lobo (2018)", "Predestination (2014)"), sem o ano
// (quando só um filme tem aquele nome) e por "Título / Original (ano)" ou "Título (Original, ano)".
const semAno = (t) => String(t || '').replace(/\s*\((?:[^()]*,\s*)?\d{4}\)\s*$/, '').trim();
const anoDe = (t) => Number((/(\d{4})\)\s*$/.exec(String(t || '')) || [])[1]) || 0;
const porNome = (() => { const m = new Map(); const add = (k, d) => { if (!k) return; const x = nrm(k); m.set(x, [...(m.get(x) || []), d]); };
  for (const d of CATALOG) { add(semAno(d[0]), d); const par = /\(([^(),]+),\s*\d{4}\)\s*$/.exec(d[0]); if (par) add(par[1], d); if (d[10]) add(d[10], d); } return m; })();
export const acharNoAcervo = (t) => {
  const ex = porTitulo.get(nrm(t)); if (ex) return ex;
  const ano = anoDe(t), par = /\(([^(),]+),\s*\d{4}\)\s*$/.exec(String(t || ''));
  const nomes = [...semAno(t).split(/\s+\/\s+/), ...(par ? [par[1]] : [])].map((x) => x.trim()).filter((x) => x.length >= 2);
  for (const n of nomes) {
    const L = porNome.get(nrm(n)) || [];
    const ok = ano ? L.filter((d) => !d[4] || Math.abs(d[4] - ano) <= 1) : L;
    const u = [...new Set(ok.map((d) => d[0]))];
    if (u.length === 1) return u[0];
  }
  return null;
};

// Junta as linhas de "onde assistir" por filme (várias linhas do mesmo filme = várias plataformas) e decide o que gravar.
// Uma fonte: plataformas firmes = confirmado; só com ressalva ("página localizada", "indicada") = a conferir; "não confirmado" = não grava.
//   Se o acervo já tem conferência em dia de OUTRA fonte e as duas discordam -> divergente (sai do site até reconferir).
// Duas fontes (ChatGPT + Gemini): plataformas em comum = confirmado; nenhuma nas duas = conferido sem plataforma; discordam = divergente.
const ehDia = (d, hoje) => (d && d <= hoje ? d : hoje);
export function combinarOnde(linhas, { atual = null, hoje } = {}) {
  const por = new Map();
  for (const l of linhas) {
    const film = acharNoAcervo(l.titulo);
    const k = film || 'fora:' + nrm(l.titulo);
    if (!por.has(k)) por.set(k, { titulo: l.titulo, film, fontes: new Map() });
    const f = por.get(k).fontes; const pl = lerPlataformas(l.ondeT);
    const prev = f.get(l.fonte) || { ok: [], desconhecidas: [], negadas: [], nenhuma: false, incerto: false, data: '', pagina: '' };
    for (const o of pl.ok) if (!prev.ok.some((x) => x.s === o.s)) prev.ok.push({ ...o, ...(l.pagina && /^https?:\/\//.test(l.pagina) ? { u: l.pagina.slice(0, 300) } : {}) });
    prev.desconhecidas.push(...pl.desconhecidas); prev.negadas.push(...pl.negadas);
    prev.nenhuma = prev.nenhuma || pl.nenhuma; prev.incerto = prev.incerto || pl.incerto;
    prev.data = prev.data || dataOk(l.data); prev.pagina = prev.pagina || (/^https?:\/\//.test(l.pagina) ? l.pagina.slice(0, 300) : '');
    f.set(l.fonte, prev);
  }
  const out = [];
  for (const g of por.values()) {
    const F = [...g.fontes.entries()];
    const base = { titulo: g.titulo, film: g.film, fontes: F.map(([n, v]) => ({ fonte: n, plataformas: v.ok, nenhuma: v.nenhuma && !v.ok.length, incerto: v.incerto && !v.ok.length, negadas: v.negadas })),
      desconhecidas: [...new Set(F.flatMap(([, v]) => v.desconhecidas))], data: ehDia(F.map(([, v]) => v.data).filter(Boolean).sort().pop(), hoje), pagina: (F.find(([, v]) => v.pagina) || [, {}])[1].pagina || '' };
    if (!g.film) { out.push({ ...base, st: 'fora', plataformas: [] }); continue; }
    const temP = (v) => v.ok.length > 0;
    let st, plataformas = [], div = '', uma = false;
    const desc = (n, v) => `${n}: ${v.ok.length ? v.ok.map((o) => o.s + (o.t !== 'assinatura' ? ` (${o.t})` : '') + (o.ressalva ? ' [com ressalva]' : '')).join(', ') : v.incerto ? 'não confirmou' : 'nenhuma'}`;
    if (F.length >= 2) {
      const [[n1, a], [n2, b]] = F;
      if (temP(a) && temP(b)) {
        const comum = a.ok.filter((o) => b.ok.some((x) => x.s === o.s)).map((o) => { const x = b.ok.find((y) => y.s === o.s); return { s: o.s, t: o.t !== 'assinatura' ? o.t : x.t, ...(o.u || x.u ? { u: o.u || x.u } : {}) }; });
        if (comum.length) { st = 'ok'; plataformas = comum; } else { st = 'divergente'; div = `${desc(n1, a)} · ${desc(n2, b)}`; plataformas = [...a.ok, ...b.ok]; }
      } else if (!temP(a) && !temP(b)) { st = 'ok'; plataformas = []; }
      else { st = 'divergente'; uma = true; div = `Só 1 IA identificou — ${desc(n1, a)} · ${desc(n2, b)}`; plataformas = [...a.ok, ...b.ok]; }
    } else {
      const [[n1, a]] = F;
      if (temP(a) && a.ok.every((o) => o.ressalva)) { st = 'ressalva'; plataformas = a.ok; }
      else if (temP(a)) { st = 'ok'; plataformas = a.ok.filter((o) => !o.ressalva); }
      else if (a.incerto) st = 'incerto';
      else if (a.nenhuma) { st = 'ok'; plataformas = []; }
      else st = a.desconhecidas.length ? 'so_desconhecidas' : 'vazio';
      // conferência em dia de outra fonte que discorda -> divergente
      const e = atual && atual[g.film];
      if (st === 'ok' && e && e.at && (Date.parse(hoje) - Date.parse(e.at)) / 864e5 <= 30 && !e.div) {
        const fonteAnt = ((e.br || [])[0] || {}).src || '';
        const antes = new Set((e.br || []).map((x) => x.s)), agora = new Set(plataformas.map((x) => x.s));
        const outra = fonteAnt && !fonteAnt.startsWith(n1);
        const concorda = (!antes.size && !agora.size) || [...agora].some((x) => antes.has(x));
        if (outra && !concorda) { st = 'divergente'; uma = !antes.size || !agora.size; div = `${desc(n1, a)} · antes (${fonteAnt.replace(/\s*\(.*$/, '')}): ${antes.size ? [...antes].join(', ') : 'nenhuma'}`; plataformas = [...plataformas, ...(e.br || []).filter((x) => !agora.has(x.s)).map((x) => ({ s: x.s, t: x.t }))]; }
      }
    }
    out.push({ ...base, st, plataformas: plataformas.map(({ ressalva, ...o }) => o), ...(div ? { div } : {}), ...(uma ? { uma: true } : {}) });
  }
  return out;
}

// Prévia: o que cada linha vai virar. sugeridos = [{ title, year }] já na fila.
export function previa(texto, { sugeridos = [], texto2 = '', fonte = 'Outra', fonte2 = 'Outra', atual = null, atualCi = CLASSIND, hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10) } = {}) {
  const blocos = [...lerBlocos(texto).map((b) => ({ ...b, fonte })), ...lerBlocos(texto2).map((b) => ({ ...b, fonte: fonte2 }))];
  const filmes = [], onde = [], linhasOnde = [], linhasClasse = [];
  const jaSug = (t, y) => sugeridos.some((s) => nrm(s.title) === nrm(t) && (!y || !s.year || Math.abs(s.year - y) <= 1));
  for (const b of blocos) for (const c of b.linhas) {
    if (b.tipo === 'filmes') {
      const [titulo, original, ano, pais, generos, dur, porque, ondeT, data, pagina] = [...c, ...Array(10).fill('')].slice(0, 10).map(vazio);
      const year = Number(ano) || Number((/\((\d{4})\)/.exec(titulo) || [])[1]) || null;
      const title = titulo.replace(/\s*\(\d{4}\)\s*$/, '').slice(0, 120);
      const pl = lerPlataformas(ondeT);
      let st = 'novo', obs = '';
      if (!title || title.length < 2) { st = 'erro'; obs = 'sem título'; }
      else if (!year || year < 1888 || year > new Date().getUTCFullYear() + 1) { st = 'erro'; obs = 'sem ano válido'; }
      else { const ja = noCatalogo(title, year) || (original ? noCatalogo(original, year) : null); if (ja) { st = 'acervo'; obs = ja; } else if (jaSug(title, year) || filmes.some((f) => f.st === 'novo' && nrm(f.title) === nrm(title) && f.year === year)) { st = 'repetido'; obs = 'já está na fila de sugestões'; } }
      filmes.push({ st, obs, title, year, original, pais, generos, dur, porque: porque.slice(0, 300), plataformas: pl.ok, desconhecidas: pl.desconhecidas, nenhuma: pl.nenhuma, data: dataOk(data), pagina });
    } else if (b.tipo === 'classe') {
      const [titulo, valorT, ref, data] = [...c, '', '', ''].slice(0, 4).map((x) => String(x ?? '').trim());
      linhasClasse.push({ fonte: b.fonte, titulo, valorT, ref: vazio(ref), data: dataOk(data) });
    } else {
      const [titulo, ondeT, data, pagina, classeT] = [...c, '', '', '', ''].slice(0, 5).map(vazio);
      linhasOnde.push({ fonte: b.fonte, titulo, ondeT, data, pagina, fora: CI_ATIVA ? {} : lerFora(classeT), foraDito: !CI_ATIVA && c.length >= 5 && !!classeT });
      // 08/12/2026: o pedido de "onde assistir" também traz a classificação indicativa (5ª coluna, opcional)
      // 5ª coluna = "+18" ou em branco (em branco = a IA diz que não é 18). Respostas antigas, com 4 colunas, não contam.
      if (CI_ATIVA && b.tipo === 'onde' && c.length >= 5) linhasClasse.push({ fonte: b.fonte, titulo, valorT: classeT, ref: '', data: dataOk(data), so18: true });
    }
  }
  onde.push(...combinarOnde(linhasOnde, { atual, hoje }));
  // fora do Brasil: junta o que as fontes disseram para o mesmo filme (só vale quando no Brasil não achou nada)
  for (const l of onde) {
    const fo = {};
    for (const x of linhasOnde) if (nrm(x.titulo) === nrm(l.titulo) && x.fora) for (const [k, v] of Object.entries(x.fora)) { const ja = new Set((fo[k] || []).map((p) => p.s)); fo[k] = [...(fo[k] || []), ...v.filter((p) => !ja.has(p.s))]; }
    if (Object.keys(fo).length && !(l.plataformas || []).length) l.fora = fo;
    else if (linhasOnde.some((x) => nrm(x.titulo) === nrm(l.titulo) && x.foraDito)) l.foraNada = true; // disse que também não achou fora
  }
  const classe = combinarClasse(linhasClasse, { achar: acharNoAcervo, atual: atualCi });
  return { blocos: blocos.length, filmes, onde, classe };
}

// Sugestão a gravar (tabela suggestions) a partir de uma linha "novo".
export function linhaSugestao(f, fonte, email) {
  const onde = f.plataformas.map((p) => p.s + (p.t !== 'assinatura' ? ` (${p.t})` : '')).join(', ').slice(0, 160);
  const extra = [f.original && `original: ${f.original}`, f.pais && `país: ${f.pais}`, f.generos && `gênero: ${f.generos}`, f.dur && `duração: ${f.dur}`, f.data && `conferido em ${f.data}`].filter(Boolean).join(' · ');
  return { email, title: f.title, year: f.year, onde, motivo: `[${fonte}] ${f.porque}${extra ? ' — ' + extra : ''}`.slice(0, 600) };
}

// Reescreve functions/_onde.js com as conferências importadas. Mantém o que não veio na lista e os campos internos (ex, nota).
export function aplicarOnde(fileText, linhas, fonte, hoje) {
  const i = fileText.indexOf('export default ');
  if (i < 0) throw new Error('formato inesperado em _onde.js');
  const head = fileText.slice(0, i), obj = JSON.parse(fileText.slice(i + 15).replace(/;\s*$/, ''));
  let n = 0;
  const quando = hoje.split('-').reverse().join('/');
  for (const l of linhas) {
    if (!['ok', 'divergente'].includes(l.st) || !l.film) continue;
    const at = l.data && l.data <= hoje ? l.data : hoje;
    const nomes = (l.fontes || []).map((f) => f.fonte).join(' + ') || fonte;
    const src = `${nomes} (importado pelo Painel em ${quando})`;
    const prev = obj[l.film] || {};
    const e = { at, br: l.plataformas.map((p) => ({ s: p.s, t: p.t, ...(p.u ? { u: p.u } : l.pagina && l.plataformas.length === 1 ? { u: l.pagina } : {}), src })) };
    if (l.st === 'divergente') e.div = `Fontes discordam (${quando}): ${l.div || ''}`.slice(0, 400);
    if (l.fora && Object.keys(l.fora).length && !l.plataformas.length) e.ex = l.fora; // achou só fora do Brasil (10/12/2026)
    else if (prev.ex && !(l.foraNada && !l.plataformas.length)) e.ex = prev.ex;
    if (prev.nota) e.nota = prev.nota;
    obj[l.film] = e; n++;
  }
  const body = Object.entries(obj).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
  return { text: `${head}export default {\n${body}\n};\n`, n };
}

// Conferência feita pelo dono no Painel: grava o resultado de UM filme (tira a marca de divergente).
// plataformas = [{ s, t }] (vazio = não encontrou em nenhuma plataforma)
// fora = [{ pais, s, u }]: onde achou fora do Brasil (só registro interno, o site não mostra)
export function conferirOnde(fileText, titulo, plataformas, hoje, fora = []) {
  const i = fileText.indexOf('export default ');
  if (i < 0) throw new Error('formato inesperado em _onde.js');
  const head = fileText.slice(0, i), obj = JSON.parse(fileText.slice(i + 15).replace(/;\s*$/, ''));
  const quando = hoje.split('-').reverse().join('/');
  const prev = obj[titulo] || {};
  const visto = new Set();
  const br = plataformas.filter((p) => p && p.s && !visto.has(p.s) && visto.add(p.s)).map((p) => ({ s: p.s, t: p.t, src: `Conferido pelo dono no Painel (${quando})` }));
  const e = { at: hoje, br };
  const ex = { ...(prev.ex || {}) };
  for (const f of fora) { if (!f || !f.pais || !f.s) continue; const k = String(f.pais).trim().slice(0, 30); ex[k] = [...(ex[k] || []).filter((x) => x.s !== f.s), { s: String(f.s).trim().slice(0, 60), ...(f.u ? { u: String(f.u).slice(0, 300) } : {}), src: `Conferido pelo dono no Painel (${quando})` }]; }
  if (Object.keys(ex).length) e.ex = ex;
  if (prev.div) e.nota = `Antes: ${prev.div}`.slice(0, 400); else if (prev.nota) e.nota = prev.nota;
  obj[titulo] = e;
  const body = Object.entries(obj).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
  return `${head}export default {\n${body}\n};\n`;
}
