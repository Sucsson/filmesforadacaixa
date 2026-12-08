// Grau de Feijão (1 a 10): o quanto o filme se afasta do cinema convencional. Não é nota de qualidade.
// Dados em functions/_feijao.js: "Título (ano)": [proposta, publicada]. Só a publicada (revisada pelo dono) aparece no site.
import FEIJAO from './_feijao.js';

export const GRAU = { MIN: 1, MAX: 10 };
export const grauValido = (n) => Number.isInteger(n) && n >= GRAU.MIN && n <= GRAU.MAX;
// Converte qualquer valor para 1..10 (0 = sem nota). A IA do card usa 0 a 10: 0 vira 1.
export const grauDe = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(GRAU.MAX, Math.max(GRAU.MIN, n)) : 0; };
// Nota publicada de um filme (0 = ainda não revisada).
export const grauPublico = (t, dados = FEIJAO) => { const g = dados[t]; return g && grauValido(g[1]) ? g[1] : 0; };

// ---------- arquivo _feijao.js (lido e gravado pelo Painel, via commit no GitHub) ----------
const CAB = '// Grau de Feijão de cada filme (1 a 10): o quanto ele se afasta do cinema convencional. NÃO é nota de qualidade.\n'
  + '// Formato: "Título (ano)": [proposta, publicada]. proposta = sugestão da IA (ou de quem sugeriu o filme);\n'
  + '// publicada = nota revisada pelo dono no Painel (0 = ainda não revisada: não aparece no site).\n'
  + '// Gravado pelo Painel de Controle (seção Grau de Feijão); veja functions/_grau.js.\n';
export function lerFeijao(text) {
  const s = String(text || ''), a = s.indexOf('export default {');
  if (a < 0) throw new Error('formato inesperado em _feijao.js');
  const b = s.lastIndexOf('}');
  return JSON.parse(s.slice(s.indexOf('{', a), b + 1));
}
export function escreverFeijao(obj) {
  return CAB + 'export default {\n' + Object.entries(obj).map(([t, v]) => '  ' + JSON.stringify(t) + ': ' + JSON.stringify([grauDe(v[0]), grauDe(v[1])])).join(',\n') + '\n};\n';
}
// Aplica as revisões do dono: [{ t, n }] (n = 1..10 publica; 0 tira do site). Só mexe em filmes que existem no arquivo.
// Filme do acervo que ainda não está no arquivo (ex.: incluído por outro caminho) entra se estiver em `validos`.
export function aplicarRevisoes(text, itens, validos = null) {
  const obj = lerFeijao(text); let n = 0;
  for (const it of itens || []) {
    const t = String(it && it.t || ''), g = Number(it && it.n);
    if (!(g === 0 || grauValido(g))) continue;
    if (!obj[t]) { if (!validos || !validos.has(t)) continue; obj[t] = [g || 5, 0]; }
    if (obj[t][1] !== g) { obj[t][1] = g; n++; }
  }
  return { text: escreverFeijao(obj), n };
}
// Filme novo no acervo (Painel > Sugestões > Adicionar): o dono confere o grau no próprio card, então ele já sai publicado.
// Sem grau conferido, entra só a proposta e o filme aparece para revisão na seção Grau de Feijão.
export function incluirProposta(text, t, proposta, publicada = 0) {
  const obj = lerFeijao(text);
  if (!obj[t]) obj[t] = [grauDe(proposta) || grauDe(publicada) || 5, grauDe(publicada)];
  return escreverFeijao(obj);
}
