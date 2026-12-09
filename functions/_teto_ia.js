// Proteção de custo da IA enquanto não há receita (recomendações aceitas pelo André, 08/12/2026):
//   1. teto diário de gasto com IA (soma de todo mundo, dia de Brasília). Passou: o chat da conta grátis e o
//      Meu Perfil da conta grátis pausam até a meia-noite (assinantes e o dono continuam). Valor no Painel (Chat com IA).
//   2. conta grátis: no máximo GRATIS_TOTAL mensagens no chat em toda a vida da conta.
//   3. Meu Perfil na conta grátis: no máximo PERFIL_GRATIS_DIA geração por dia.
import { db, notify } from './_lib.js';
import { usdChat, usdEvento } from './_saldo_ia.js';

export const TETO = { PADRAO_USD: 1, MIN_USD: 0.1, MAX_USD: 1000, GRATIS_TOTAL: 20, PERFIL_GRATIS_DIA: 1, CACHE_MS: 60e3 };
// Meia-noite de Brasília (UTC-3) do dia de `now`
export const inicioDiaBR = (now = Date.now()) => { const d = new Date(now - 3 * 3600e3); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + 3 * 3600e3; };

export async function lerTeto(env) {
  const r = await db(env, 'site_config?key=eq.ia_teto_dia&select=value').catch(() => null);
  const v = r && r[0] && r[0].value && Number(r[0].value.usd);
  return v > 0 ? v : TETO.PADRAO_USD;
}
export async function salvarTeto(env, usd) {
  const v = Math.round(Number(usd) * 100) / 100;
  if (!(v >= TETO.MIN_USD && v <= TETO.MAX_USD)) throw new Error('valor');
  await db(env, 'site_config?on_conflict=key', { method: 'POST', body: [{ key: 'ia_teto_dia', value: { usd: v, at: new Date().toISOString() } }], prefer: 'resolution=merge-duplicates,return=minimal' });
  CACHE.t = 0; return v;
}
// Gasto de hoje (US$): chat + todos os outros usos da IA registrados
export async function gastoHoje(env, now = Date.now()) {
  const desde = encodeURIComponent(new Date(inicioDiaBR(now)).toISOString());
  const [chat, ev] = await Promise.all([
    db(env, `chat_usage?created_at=gte.${desde}&select=in_tokens,cache_read,cache_write,out_tokens&limit=100000`).catch(() => []),
    db(env, `events?kind=in.(sugestao_ia,perfil_ia,pauta_ia,painel_ia)&created_at=gte.${desde}&select=detail&limit=100000`).catch(() => []),
  ]);
  return (chat || []).reduce((a, r) => a + usdChat(r), 0) + (ev || []).reduce((a, e) => a + usdEvento(e.detail), 0);
}
const CACHE = { t: 0, v: null };
// { atingido, gasto, teto } — guardado por 1 minuto para não consultar o banco a cada mensagem. Avisa o dono 1 vez por dia.
export async function tetoDoDia(env, now = Date.now()) {
  if (CACHE.v && now - CACHE.t < TETO.CACHE_MS && inicioDiaBR(CACHE.t) === inicioDiaBR(now)) return CACHE.v;
  const [teto, gasto] = await Promise.all([lerTeto(env), gastoHoje(env, now)]);
  const v = { atingido: gasto >= teto, gasto: Math.round(gasto * 10000) / 10000, teto };
  CACHE.t = now; CACHE.v = v;
  if (v.atingido) {
    const desde = encodeURIComponent(new Date(inicioDiaBR(now)).toISOString());
    const ja = await db(env, `events?kind=eq.teto_ia&created_at=gte.${desde}&select=id&limit=1`).catch(() => [1]);
    if (!(ja && ja.length)) await notify(env, 'teto_ia', `IA: teto diário de US$ ${teto} atingido`, [`Gasto de hoje: US$ ${v.gasto.toFixed(3)}.`, 'O chat e o Meu Perfil da conta grátis pausaram até a meia-noite. Assinantes continuam normais.', 'Para mudar o teto: Painel › Chat com IA.']).catch(() => {});
  }
  return v;
}
