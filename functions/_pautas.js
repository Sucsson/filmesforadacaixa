// Etapa 7 (documento-mestre, seção 35): fluxo editorial do Instagram. Regras puras (sem rede).
// Vídeos sobre premissas incomuns dos filmes DO CATÁLOGO, sem necessariamente revelar o título:
// gancho → premissa → curiosidade → suspense → encerramento/chamada. Nunca spoilers, reviravoltas ou desfechos.
import CATALOG from './_catalog.js';
import CUR from './_curadoria.js';
import FICHAS from './_fichas.js';
import BAST from './_bastidores.js';
import FEIJAO from './_feijao.js';

export const STATUS = [['ideia', '💡 Ideia'], ['roteiro', '✍️ Roteiro pronto'], ['gravado', '🎬 Gravado'], ['publicado', '📣 Publicado']];
export const PARTES = [['gancho', '1. Gancho'], ['premissa', '2. Apresentação da premissa'], ['curiosidade', '3. Curiosidade'], ['suspense', '4. Desenvolvimento de suspense'], ['encerramento', '5. Encerramento ou chamada para ação']];
export const METRICAS = [['views', 'Visualizações'], ['retencao', 'Retenção (%)'], ['compart', 'Compartilhamentos'], ['salvos', 'Salvamentos'], ['coment', 'Comentários'], ['perfil', 'Visitas ao perfil'], ['bio', 'Cliques na bio']];
export const LINK_BIO = 'https://pipocacomfeijao.com.br/?utm_source=instagram&utm_medium=bio';

const IDX = new Map(CATALOG.map((d, i) => [d[0], i]));
const cut = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
export const noCatalogo = (t) => IDX.has(t);

// O que o dono vê do filme ao montar a pauta.
export function filmeInfo(t) {
  const d = CATALOG[IDX.get(t)]; if (!d) return null;
  const c = CUR[t] || [], g = FEIJAO[t] || [0, 0];
  return { t, ano: d[4], pais: d[5], generos: d[8], sinopse: d[7], tag: c[2] || '', ese: c[3] || '', porque: c[4] || '', curiosidade: BAST[t] || '', grau: g[1] || 0 };
}

// Sugestões de pauta: filmes do catálogo ainda sem pauta, com premissa forte. Ordem: Grau de Feijão publicado,
// ter a pergunta "E se…?" e curiosidade de bastidores (dão gancho e o passo 3 do roteiro).
export function sugestoes(usados, n = 12) {
  const u = new Set(usados);
  return CATALOG.map((d) => d[0]).filter((t) => !u.has(t)).map(filmeInfo)
    .map((f) => ({ ...f, score: f.grau * 10 + (f.ese ? 8 : 0) + (f.curiosidade ? 5 : 0) + (f.tag ? 2 : 0) }))
    .sort((a, b) => b.score - a.score || a.t.localeCompare(b.t)).slice(0, n)
    .map(({ score, ...f }) => f);
}

export const INSTR = `Você escreve roteiros de vídeos curtos (Reels, 30 a 60 segundos) para o Instagram do Pipoca com Feijão (@pipocacomfeijao1), um catálogo brasileiro de filmes com premissas fora do óbvio. O tom é de quem conta uma curiosidade incrível a um amigo: "Você sabia que fizeram um filme sobre…?". Inspiração de ritmo: perfis de curiosidades, com gancho forte nos 2 primeiros segundos, frases curtas e suspense crescente.
Regras:
- NÃO diga o título do filme no roteiro nem na legenda (a graça é a pessoa ficar curiosa e ir ao perfil). Pode citar país, ano ou gênero.
- NUNCA conte spoilers: nada de reviravoltas, finais, revelações do meio para a frente nem segredos da trama. Fique na premissa e no clima. O que estiver em "NÃO REVELAR" é só para você saber o que evitar.
- Use SÓ as informações dadas. A curiosidade (passo 3) deve vir dos bastidores ou da sacada da curadoria; se não houver, use um detalhe da premissa. Nunca invente fatos sobre o filme ou a produção.
- Não precisa dizer que o filme está no site; o encerramento pode ser uma pergunta para os comentários ou um convite discreto ("o nome está no link da bio").
- Português do Brasil, frases curtas, sem hashtags no roteiro.
Responda SÓ com JSON válido:
{"gancho":"a 1ª frase do vídeo (até 15 palavras)","roteiro":{"gancho":"…","premissa":"…","curiosidade":"…","suspense":"…","encerramento":"…"},"spoilers":["o que NÃO pode ser dito, em frases curtas"],"legenda":"legenda do post, até 300 caracteres, sem o título, com 3 a 5 hashtags no fim"}`;

export function promptFilme(t) {
  const f = filmeInfo(t); if (!f) return '';
  const fc = FICHAS[t] || {};
  const L = [`FILME (não diga o título): ${t} · ${f.pais} · ${f.ano} · ${f.generos}`, `Sinopse: ${f.sinopse}`];
  if (f.tag) L.push(`Premissa em uma linha: ${f.tag}`);
  if (f.ese) L.push(`Pergunta "E se…?": ${f.ese}`);
  if (f.porque) L.push(`Por que está no catálogo: ${f.porque}`);
  if (f.curiosidade) L.push(`Bastidores (curiosidade confirmada): ${f.curiosidade}`);
  if (fc.cl) L.push(`Clima: ${fc.cl}`);
  const sig = [fc.fi && 'Sobre o final: ' + fc.fi, fc.av && 'Avisos de conteúdo: ' + fc.av].filter(Boolean);
  if (sig.length) L.push('NÃO REVELAR (só para você evitar): ' + sig.join(' · '));
  return L.join('\n');
}

// Confere a resposta da IA: campos certos, tamanhos e o título fora do texto público.
export function limparRoteiro(raw, t) {
  let j = raw;
  if (typeof raw === 'string') { const m = raw.match(/\{[\s\S]*\}/); try { j = JSON.parse(m ? m[0] : raw); } catch (e) { return null; } }
  if (!j || typeof j !== 'object' || !j.roteiro) return null;
  const base = String(t).replace(/\s*\([^)]*\)\s*$/, '').trim();
  const semTitulo = (s) => (base.length >= 3 ? String(s || '').split(base).join('[o filme]') : String(s || ''));
  const roteiro = Object.fromEntries(PARTES.map(([k]) => [k, cut(semTitulo(j.roteiro[k]), 600)]));
  if (!roteiro.gancho && !roteiro.premissa) return null;
  return { gancho: cut(semTitulo(j.gancho || roteiro.gancho), 200), roteiro,
    spoilers: (Array.isArray(j.spoilers) ? j.spoilers : [j.spoilers]).filter(Boolean).map((x) => '• ' + cut(x, 200)).join('\n').slice(0, 1500),
    legenda: cut(semTitulo(j.legenda), 600) };
}

// O que pode ser gravado numa pauta pelo Painel.
export function limparPauta(b = {}) {
  const o = {};
  if ('gancho' in b) o.gancho = cut(b.gancho, 200);
  if ('roteiro' in b && b.roteiro && typeof b.roteiro === 'object') o.roteiro = Object.fromEntries(PARTES.map(([k]) => [k, String(b.roteiro[k] || '').slice(0, 1200)]));
  if ('spoilers' in b) o.spoilers = String(b.spoilers || '').slice(0, 1500);
  if ('legenda' in b) o.legenda = String(b.legenda || '').slice(0, 2200);
  if ('status' in b) { if (!STATUS.some(([k]) => k === b.status)) return null; o.status = b.status; }
  if ('post_url' in b) { const u = String(b.post_url || '').trim(); if (u && !/^https:\/\/(www\.)?instagram\.com\//.test(u)) return null; o.post_url = u || null; }
  if ('publicado_em' in b) { const d = String(b.publicado_em || ''); if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null; o.publicado_em = d || null; }
  if ('metricas' in b && b.metricas && typeof b.metricas === 'object') o.metricas = Object.fromEntries(METRICAS.map(([k]) => [k, b.metricas[k]]).filter(([, v]) => v !== '' && v != null && Number.isFinite(+v) && +v >= 0).map(([k, v]) => [k, +v]));
  return o;
}

// Resumo do desempenho das pautas publicadas (médias por vídeo).
export function desempenho(pautas = []) {
  const pub = pautas.filter((p) => p.status === 'publicado');
  const soma = Object.fromEntries(METRICAS.map(([k]) => [k, 0])), n = Object.fromEntries(METRICAS.map(([k]) => [k, 0]));
  for (const p of pub) for (const [k] of METRICAS) if (Number.isFinite(+(p.metricas || {})[k])) { soma[k] += +p.metricas[k]; n[k]++; }
  return { publicados: pub.length, media: Object.fromEntries(METRICAS.map(([k]) => [k, n[k] ? Math.round(soma[k] / n[k] * 10) / 10 : null])),
    melhor: pub.filter((p) => Number.isFinite(+(p.metricas || {}).views)).sort((a, b) => b.metricas.views - a.metricas.views)[0] || null };
}
