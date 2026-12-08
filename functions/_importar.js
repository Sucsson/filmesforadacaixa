// Importar a pesquisa feita no ChatGPT ou no Gemini (pedido do André, 08/12/2026).
// Os pedidos padrão (docs/pedidos-pesquisa.md) fazem as IAs responderem em blocos:
//   PCF-IMPORT v1        -> filmes novos (viram sugestões na fila do Painel; nada entra no catálogo sem o dono aprovar)
//   PCF-IMPORT v1 ONDE   -> conferência de "onde assistir" de filmes do acervo (atualiza functions/_onde.js por commit)
// Cada bloco termina em "FIM". Uma linha por filme, campos separados por "|". "?" = dado incerto.
import CATALOG from './_catalog.js';
import { PLATAFORMAS, TIPOS } from './_vod.js';
import { noCatalogo, nrm } from './_sugestoes.js';

export const FONTES = ['ChatGPT', 'Gemini', 'Outra'];
// Nomes que as IAs costumam escrever -> nome padrão do site
const ALIAS = {
  'amazon prime video': 'Prime Video', 'amazon prime': 'Prime Video', 'prime': 'Prime Video', 'amazon': 'Prime Video', 'prime video channels': 'Prime Video',
  'max': 'HBO Max', 'hbo': 'HBO Max', 'hbomax': 'HBO Max', 'apple tv+': 'Apple TV', 'apple tv plus': 'Apple TV', 'itunes': 'Apple TV',
  'disney plus': 'Disney+', 'paramount plus': 'Paramount+', 'globo play': 'Globoplay', 'claro tv+': 'Claro tv+', 'claro tv': 'Claro tv+', 'claro video': 'Claro tv+',
  'google play filmes': 'Google Play', 'google tv': 'Google Play', 'youtube filmes': 'YouTube', 'youtube movies': 'YouTube', 'mubi': 'MUBI',
  'telecine play': 'Telecine', 'pluto': 'Pluto TV', 'belas artes a la carte': 'Belas Artes à La Carte', 'itau cultural play': 'Itaú Cultural Play', 'spcine': 'Spcine Play',
  'mgm': 'MGM+', 'mgm plus': 'MGM+', 'lionsgate plus': 'Lionsgate+', 'universal plus': 'Universal+', 'mercado livre': 'Mercado Play', 'vivo play': 'Vivo Play',
};
const PLAT = Object.fromEntries(PLATAFORMAS.map((p) => [nrm(p), p]));
const TIPO = { aluguel: 'aluguel', alugar: 'aluguel', rent: 'aluguel', compra: 'compra', comprar: 'compra', buy: 'compra', gratis: 'gratis', gratuito: 'gratis', free: 'gratis', anuncios: 'anuncios', 'com anuncios': 'anuncios', ads: 'anuncios', assinatura: 'assinatura', streaming: 'assinatura' };
const vazio = (v) => { const t = String(v ?? '').trim(); return !t || t === '?' || t === '—' || t === '-' ? '' : t; };
// Respostas que querem dizer "nenhuma plataforma" (as IAs escrevem de vários jeitos, ex.: "Sem streaming no Brasil")
const NAO = /^(?:n\/a|nada|nenhum[ao]?\b.*|.*\bn[aã]o encontrad[oa]s?\b.*|.*\bsem (?:streaming|plataformas?|disponibilidade)\b.*|.*\bindispon[ií]ve(?:l|is)\b.*|.*\bn[aã]o (?:est[aá] |h[aá] )?(?:dispon[ií]vel|em (?:nenhuma|streaming))\b.*)$/i;

// "Prime Video (aluguel); Netflix" -> { ok: [{ s, t }], desconhecidas: ['...'], nenhuma: bool }
export function lerPlataformas(txt) {
  const t = vazio(txt);
  if (!t || NAO.test(t)) return { ok: [], desconhecidas: [], nenhuma: !!t && NAO.test(t) };
  const ok = [], desc = [];
  for (const parte of t.split(/[;,\n]+/).map((x) => x.trim()).filter(Boolean)) {
    const m = /^(.*?)\s*(?:\(([^)]*)\))?\s*$/.exec(parte);
    const nome = m[1].trim(), k = nrm(nome);
    const s = PLAT[k] || ALIAS[k] || ALIAS[k.replace(/ brasil$/, '')] || null;
    const tk = nrm(m[2] || '');
    const tipo = TIPO[tk] || (tk.includes('alug') ? 'aluguel' : tk.includes('compr') ? 'compra' : tk.includes('grat') ? 'gratis' : 'assinatura');
    if (s && TIPOS.includes(tipo)) { if (!ok.some((o) => o.s === s && o.t === tipo)) ok.push({ s, t: tipo }); } else desc.push(nome);
  }
  return { ok, desconhecidas: desc, nenhuma: false };
}
const linhaHeader = (cols) => /^t[ií]tulo/i.test(cols[0]) && cols.length >= 2 && cols.slice(1).some((c) => /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ ()"";/-]{4,}$/.test(c));
const dataOk = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : '');
// Separa os blocos do texto colado (aceita texto antes/depois, crases de código, marcadores de lista).
export function lerBlocos(texto) {
  const linhas = String(texto || '').replace(/\r/g, '').split('\n');
  const blocos = []; let cur = null;
  for (let raw of linhas) {
    const l = raw.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').replace(/^`+|`+$/g, '').trim();
    const h = /^PCF-IMPORT\s+v1(\s+ONDE)?\b/i.exec(l);
    if (h) { cur = { tipo: h[1] ? 'onde' : 'filmes', linhas: [] }; blocos.push(cur); continue; }
    if (!cur) continue;
    if (/^FIM\.?$/i.test(l)) { cur = null; continue; } // só a palavra sozinha: "Fim dos Tempos (2008)" é um filme
    if (!l.includes('|')) continue;
    const cols = l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    if (linhaHeader(cols) || cols.every((c) => /^:?-{2,}:?$/.test(c) || !c)) continue;
    cur.linhas.push(cols);
  }
  return blocos;
}
// Filmes do acervo pelo título exato ("Título (ano)") ou, sem ano no catálogo, "Título (ano)" montado como no pedido.
const porTitulo = (() => { const m = new Map(); for (const d of CATALOG) { m.set(nrm(d[0]), d[0]); if (!/\(\d{4}\)\s*$/.test(d[0]) && d[4]) m.set(nrm(`${d[0]} (${d[4]})`), d[0]); } return m; })();
export const acharNoAcervo = (t) => porTitulo.get(nrm(t)) || null;

// Prévia: o que cada linha vai virar. sugeridos = [{ title, year }] já na fila.
export function previa(texto, { sugeridos = [] } = {}) {
  const blocos = lerBlocos(texto);
  const filmes = [], onde = [];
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
    } else {
      const [titulo, ondeT, data, pagina] = [...c, '', '', ''].slice(0, 4).map(vazio);
      const film = acharNoAcervo(titulo);
      const pl = lerPlataformas(ondeT);
      let st = film ? 'ok' : 'fora';
      if (film && !pl.ok.length && !pl.nenhuma) st = pl.desconhecidas.length ? 'so_desconhecidas' : 'vazio';
      onde.push({ st, titulo, film, plataformas: pl.ok, desconhecidas: pl.desconhecidas, nenhuma: pl.nenhuma, data: dataOk(data), pagina: /^https?:\/\//.test(pagina) ? pagina.slice(0, 300) : '' });
    }
  }
  return { blocos: blocos.length, filmes, onde };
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
  for (const l of linhas) {
    if (l.st !== 'ok' || !l.film) continue;
    const at = l.data && l.data <= hoje ? l.data : hoje;
    const src = `${fonte} (importado pelo Painel em ${hoje.split('-').reverse().join('/')})`;
    const prev = obj[l.film] || {};
    const e = { at, br: l.plataformas.map((p) => ({ s: p.s, t: p.t, ...(l.pagina && l.plataformas.length === 1 ? { u: l.pagina } : {}), src })) };
    if (prev.ex) e.ex = prev.ex; if (prev.nota) e.nota = prev.nota;
    obj[l.film] = e; n++;
  }
  const body = Object.entries(obj).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
  return { text: `${head}export default {\n${body}\n};\n`, n };
}
