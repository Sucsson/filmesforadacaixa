// Saldo dos créditos da IA (Anthropic) estimado pelo site e avisos de saldo baixo (pedido do André, 08/12/2026):
// avisar quando o saldo chegar a US$ 20 e de novo a US$ 5 (no 🔔 do Painel e por e-mail, uma vez cada a cada recarga).
// O crédito colocado na Anthropic fica em site_config.ia_credito = { usd, at } (o dono atualiza no Painel ao recarregar).
import { db, notify } from './_lib.js';
export const NIVEIS_SALDO = [[20, 'saldo_ia_20', 'atencao'], [5, 'saldo_ia_5', 'acao']];
// US$ por milhão de tokens: [entrada, leitura de cache, gravação de cache, saída]. Estimativa; busca na web: US$ 0,01.
export const PRECOS = { haiku: [0.10, 0.01, 0.125, 0.50], sonnet: [3, 0.30, 3.75, 15], opus: [5, 0.50, 6.25, 25] };
const preco = (m) => (/sonnet/.test(m || '') ? PRECOS.sonnet : /opus/.test(m || '') ? PRECOS.opus : PRECOS.haiku);
export const usdChat = (r) => ((r.in_tokens || 0) * 0.10 + (r.cache_read || 0) * 0.01 + (r.cache_write || 0) * 0.125 + (r.out_tokens || 0) * 0.50) / 1e6;
export function usdEvento(detail) {
  let d = {}; try { d = typeof detail === 'string' ? JSON.parse(detail || '{}') : detail || {}; } catch (e) {}
  const p = preco(d.m); return ((d.i || 0) * p[0] + (d.cr || 0) * p[1] + (d.cw || 0) * p[2] + (d.o || 0) * p[3]) / 1e6 + (d.ws || 0) * 0.01;
}
export async function lerCredito(env) {
  const r = await db(env, 'site_config?key=eq.ia_credito&select=value').catch(() => null);
  const v = r && r[0] && r[0].value;
  if (!v) return null;
  if (Number(v.mensal) > 0) return { mensal: Number(v.mensal), dia: Number(v.dia) || 1, comprado: Number(v.comprado) || 0, ref: v.ref || v.at, at: v.at || v.ref, usd: null };
  return Number(v.usd) > 0 ? { usd: Number(v.usd), at: v.at || null } : null;
}
// Antigo (um valor só): { usd }. Novo (renovação automática, pedido do André 08/12/2026):
// { mensal: crédito do plano por mês, dia: dia da renovação, comprado: créditos comprados que restam HOJE }.
export async function salvarCredito(env, x) {
  const at = new Date().toISOString();
  const v = typeof x === 'object' && x && Number(x.mensal) > 0
    ? { mensal: Math.round(Number(x.mensal) * 100) / 100, dia: Math.min(28, Math.max(1, Math.round(Number(x.dia) || 1))), comprado: Math.max(0, Math.round(Number(x.comprado || 0) * 100) / 100), ref: at, at }
    : { usd: Math.round(Number(x && x.usd != null ? x.usd : x) * 100) / 100, at };
  await db(env, 'site_config?on_conflict=key', { method: 'POST', body: [{ key: 'ia_credito', value: v }], prefer: 'resolution=merge-duplicates,return=minimal' });
  return v;
}
// Início do ciclo do crédito mensal que contém t: dia `dia`, 03:00 de Brasília (06:00 UTC), como no console da Anthropic.
export function inicioCiclo(t, dia) {
  const d = new Date(t); let y = d.getUTCFullYear(), m = d.getUTCMonth();
  const at = (yy, mm) => Date.UTC(yy, mm, Math.min(dia, new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate()), 6);
  let c = at(y, m); if (c > t) { m--; if (m < 0) { m = 11; y--; } c = at(y, m); }
  return c;
}
export const proximoCiclo = (c, dia) => { const d = new Date(c); return inicioCiclo(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 28, 12), dia) > c ? inicioCiclo(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 28, 12), dia) : c + 31 * 864e5; };
// Saldo com renovação: o crédito do mês é usado primeiro (vence no fim do ciclo); o que passar dele sai dos comprados.
export function calcularSaldo(cred, gastos, now = Date.now()) {
  // gastos: [{ t, usd }]
  if (!cred) return { saldo: null };
  const total = gastos.reduce((a, g) => a + g.usd, 0);
  if (!cred.mensal) return { saldo: Math.round((cred.usd - total) * 100) / 100, gasto: total };
  const ref = Date.parse(cred.ref) || now, M = cred.mensal;
  let compradoUsado = 0, c = inicioCiclo(ref, cred.dia), gastoCiclo = 0, ini = c;
  while (c <= now) {
    const fim = proximoCiclo(c, cred.dia);
    const noCiclo = gastos.filter((g) => g.t >= c && g.t < fim), antes = noCiclo.filter((g) => g.t < ref);
    const sT = noCiclo.reduce((a, g) => a + g.usd, 0), sA = antes.reduce((a, g) => a + g.usd, 0);
    compradoUsado += Math.max(0, sT - M) - Math.max(0, sA - M);
    if (fim > now) { gastoCiclo = sT; ini = c; }
    c = fim;
  }
  const mensalRestante = Math.max(0, M - gastoCiclo), compradoRestante = Math.max(0, cred.comprado - compradoUsado);
  return { saldo: Math.round((mensalRestante + compradoRestante) * 100) / 100, gasto: total, mensalRestante: Math.round(mensalRestante * 100) / 100,
    compradoRestante: Math.round(compradoRestante * 100) / 100, cicloInicio: new Date(ini).toISOString(), renovaEm: new Date(proximoCiclo(ini, cred.dia)).toISOString(), gastoCiclo: Math.round(gastoCiclo * 10000) / 10000 };
}
// { credito, gasto, saldo, ... } em US$. credito null = o dono ainda não informou quanto colocou.
export async function saldoIA(env, reserva = null, now = Date.now()) {
  const [lido, chat, ev] = await Promise.all([
    lerCredito(env),
    db(env, 'chat_usage?select=in_tokens,cache_read,cache_write,out_tokens,created_at&limit=200000').catch(() => []),
    db(env, 'events?kind=in.(sugestao_ia,perfil_ia,pauta_ia,painel_ia)&select=detail,created_at&limit=200000').catch(() => []),
  ]);
  const credito = lido || (Number(reserva) > 0 ? { usd: Number(reserva), at: null } : null); // reserva: valor que estava só no navegador
  const gastos = [...(chat || []).map((r) => ({ t: Date.parse(r.created_at) || 0, usd: usdChat(r) })), ...(ev || []).map((e) => ({ t: Date.parse(e.created_at) || 0, usd: usdEvento(e.detail) }))];
  const c = calcularSaldo(credito, gastos, now);
  return { credito, ...c, gasto: Math.round(gastos.reduce((a, g) => a + g.usd, 0) * 10000) / 10000 };
}
// Manda o e-mail de cada nível uma vez por recarga (depois da data em que o crédito foi atualizado no Painel).
export async function checarSaldoIA(env, reserva = null) {
  try {
    const s = await saldoIA(env, reserva);
    if (s.saldo == null) return s;
    for (const [lim, kind] of NIVEIS_SALDO) {
      if (s.saldo >= lim) continue;
      const tam = s.credito.mensal ? s.credito.mensal + s.credito.comprado : s.credito.usd;
      if (lim === 20 && tam < lim) continue; // crédito menor que US$ 20: só o aviso de US$ 5 faz sentido
      // rearma a cada recarga informada e, no crédito mensal, a cada renovação
      const desde = [s.credito.at, s.cicloInicio].filter(Boolean).sort().pop() || '1970-01-01T00:00:00Z';
      const ja = await db(env, `events?kind=eq.${kind}&created_at=gte.${encodeURIComponent(desde)}&select=id&limit=1`).catch(() => []);
      if (ja && ja.length) continue;
      await notify(env, kind, `Saldo da IA abaixo de US$ ${lim}`, [`Saldo estimado na Anthropic: US$ ${Math.max(0, s.saldo).toFixed(2).replace('.', ',')}${s.renovaEm ? ' (o crédito do plano renova em ' + new Date(s.renovaEm).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) + ')' : ''}.`, 'Sem saldo, o chat dos usuários e as outras funções de IA param. Recarregue em platform.claude.com/settings/billing e atualize o valor no Painel > Chat com IA.']);
    }
    return s;
  } catch (e) { return null; }
}
