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
  const v = r && r[0] && r[0].value; return v && Number(v.usd) > 0 ? { usd: Number(v.usd), at: v.at || null } : null;
}
export async function salvarCredito(env, usd) {
  const v = { usd: Math.round(Number(usd) * 100) / 100, at: new Date().toISOString() };
  await db(env, 'site_config?on_conflict=key', { method: 'POST', body: [{ key: 'ia_credito', value: v }], prefer: 'resolution=merge-duplicates,return=minimal' });
  return v;
}
// { credito, gasto, saldo } em US$. credito null = o dono ainda não informou quanto colocou.
export async function saldoIA(env, reserva = null) {
  const [lido, chat, ev] = await Promise.all([
    lerCredito(env),
    db(env, 'chat_usage?select=in_tokens,cache_read,cache_write,out_tokens&limit=200000').catch(() => []),
    db(env, 'events?kind=in.(sugestao_ia,perfil_ia,pauta_ia,painel_ia)&select=detail&limit=200000').catch(() => []),
  ]);
  const credito = lido || (Number(reserva) > 0 ? { usd: Number(reserva), at: null } : null); // reserva: valor que estava só no navegador
  const gasto = (chat || []).reduce((a, r) => a + usdChat(r), 0) + (ev || []).reduce((a, e) => a + usdEvento(e.detail), 0);
  return { credito, gasto: Math.round(gasto * 10000) / 10000, saldo: credito ? Math.round((credito.usd - gasto) * 100) / 100 : null };
}
// Manda o e-mail de cada nível uma vez por recarga (depois da data em que o crédito foi atualizado no Painel).
export async function checarSaldoIA(env, reserva = null) {
  try {
    const s = await saldoIA(env, reserva);
    if (s.saldo == null) return s;
    for (const [lim, kind] of NIVEIS_SALDO) {
      if (s.saldo >= lim) continue;
      if (lim === 20 && s.credito.usd < lim) continue; // recarga menor que US$ 20: só o aviso de US$ 5 faz sentido
      const desde = s.credito.at || '1970-01-01T00:00:00Z';
      const ja = await db(env, `events?kind=eq.${kind}&created_at=gte.${encodeURIComponent(desde)}&select=id&limit=1`).catch(() => []);
      if (ja && ja.length) continue;
      await notify(env, kind, `Saldo da IA abaixo de US$ ${lim}`, [`Saldo estimado na Anthropic: US$ ${Math.max(0, s.saldo).toFixed(2).replace('.', ',')} (crédito informado: US$ ${s.credito.usd.toFixed(2).replace('.', ',')}).`, 'Sem saldo, o chat dos usuários e as outras funções de IA param. Recarregue em platform.claude.com/settings/billing e atualize o valor no Painel > Chat com IA.']);
    }
    return s;
  } catch (e) { return null; }
}
