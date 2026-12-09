// Painel (Fase 5): resumo dos dados para a IA e geração dos alertas. Usado por /api/admin/ia e /api/admin/alertas.
import { db, rpc } from './_lib.js';
import { period, overview, months, projecoes, assinantes, funil, cacCanais, flow, spDate, DAY } from './_negocio.js';
import { loadBase, ownerSkip } from './_negocio_dados.js';
import { usoGeral, sorteador, gratuita, comunidade, cortesias } from './_uso.js';
import { candidatos, canais, quaseNoLimite } from './_alertas.js';
export async function gerarAlertas(env, now = Date.now()) {
  const { B } = await loadBase(env, now);
  const skip = ownerSkip(env);
  const since = new Date(now - 30 * DAY).toISOString();
  const [ev, atual, anterior] = await Promise.all([
    db(env, `events?created_at=gte.${since}&kind=like.erro_*&select=kind,detail,created_at&order=created_at.desc&limit=500`).catch(() => []),
    rpc(env, 'fdc_uso', { p_from: spDate(now - 6 * DAY), p_to: spDate(now), p_skip: skip }).catch(() => null),
    rpc(env, 'fdc_uso', { p_from: spDate(now - 13 * DAY), p_to: spDate(now - 7 * DAY), p_skip: skip }).catch(() => null),
  ]);
  const C = candidatos(B, ev || [], { atual, anterior }, now);
  if (C.length) await db(env, 'alerts?on_conflict=key', { method: 'POST', body: C, prefer: 'resolution=ignore-duplicates,return=minimal' });
  return C.length;
}
export const LIMITE_DIA = 40;
export const REGRAS = `Você é o analista de dados do Pipoca com Feijão (catálogo de filmes com assinatura mensal de R$ 12,90 ou anual de R$ 99,90 cobrada de uma vez; os 4 assinantes fundadores seguem em R$ 9,99/mês). Responda em português do Brasil, a quem é dono do negócio, em linguagem simples.
Regras obrigatórias:
1. Use SOMENTE os números do JSON "dados". Se a informação não estiver lá, diga que o Painel ainda não tem esse dado (e qual coleta faltaria). Nunca invente números, nomes ou datas.
2. Comece dizendo o período analisado (de/até) e, quando comparar, o período de comparação.
3. Diga de onde vem cada indicador (ex.: "pagamentos do Mercado Pago", "contas logadas", "eventos do site por navegador").
4. Compare com o período anterior quando houver (campos prev/delta).
5. Avise sobre amostra pequena (campo amostra; menos de 30 pagantes = baixa confiança) e sobre estimativas (LTV, projeções).
6. Separe claramente FATOS (o que os números mostram) de HIPÓTESES (possíveis explicações). Use os títulos "Fatos", "Hipóteses" e, se fizer sentido, "Sugestões".
7. Nunca afirme causa sem evidência: associação não é causa.
8. Pode sugerir ações, mas deixe claro que é só sugestão: você não muda preços, cortesias, assinaturas nem nada no sistema.
9. Seja direto: no máximo uns 12 parágrafos curtos ou listas. Valores em reais com vírgula.`;
// tira listas de pessoas e qualquer e-mail que sobrar em textos (ex.: títulos de alertas)
const strip = (o) => JSON.parse(JSON.stringify(o, (k, v) => (['lista', 'serie', 'email', 'sid', 'emails'].includes(k) ? undefined : v)).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[pessoa]'));
export async function resumo(env, per, now = Date.now()) {
  const { B, missing } = await loadBase(env, now);
  const skip = ownerSkip(env);
  const [U, nav, navPrev, posts, hypes, profiles, alertas] = await Promise.all([
    rpc(env, 'fdc_uso', { p_from: per.from, p_to: per.to, p_skip: skip }).catch(() => ({})),
    rpc(env, 'fdc_funil', { p_from: per.from, p_to: per.to, p_skip: skip }).catch(() => []),
    rpc(env, 'fdc_funil', { p_from: per.prev.from, p_to: per.prev.to, p_skip: skip }).catch(() => []),
    db(env, 'posts?select=email,film,kind,status,created_at&limit=5000').catch(() => []),
    db(env, 'hypes?select=email,created_at&limit=5000').catch(() => []),
    db(env, 'profiles?select=email,nick,banned&limit=5000').catch(() => []),
    db(env, 'alerts?status=in.(aberto,em_andamento)&select=tipo,gravidade,titulo&limit=50').catch(() => []),
  ]);
  const own = (e) => skip.includes(String(e || '').toLowerCase());
  const fl = flow(B, per.t0, per.t1); delete fl.novos; delete fl.canc; delete fl.pausas;
  const F = funil(B, per, nav || [], navPrev || []); delete F.grupos;
  const S = assinantes(B, per);
  const M = comunidade(B, per, U || {}, { posts: (posts || []).filter((p) => !own(p.email)), hypes: (hypes || []).filter((h) => !own(h.email)), profiles: (profiles || []).filter((p) => !own(p.email)) });
  delete M.maisAtivos;
  const K = cortesias(B);
  return strip({
    periodo: { de: per.from, ate: per.to, comparadoCom: { de: per.prev.from, ate: per.prev.to }, nome: per.label },
    amostra: { contas: B.U.length, jaPagaram: Object.keys(B.first).length, pagamentos: B.P.length }, dadosFaltando: missing,
    indicadores: overview(B, per), receitaDoPeriodo: fl, meses: months(B, 6), projecoes: projecoes(B),
    assinantes: { ...S, coortes: S.coortes }, funil: F, cac: cacCanais(B, per), canais: canais(B), limiteGratis: quaseNoLimite(B),
    uso: usoGeral(B, per, U || {}), sorteador: sorteador(B, U || {}), experienciaGratis: gratuita(B, per), comunidade: M,
    cortesias: { ...K, lista: undefined }, alertasAbertos: alertas || [],
    fontes: { pagamentos: 'cópia dos pagamentos do Mercado Pago', assinaturas: 'histórico de assinaturas do site', uso: 'eventos do site por navegador (1 por ação por dia) e dias logados por conta', origem: 'origem da 1ª visita (desde 08/12/2026)' },
  });
}
