import { json, getUser, isAdmin, db } from '../../_lib.js';
import { lerCredito, salvarCredito, checarSaldoIA, saldoIA } from '../../_saldo_ia.js';
import { lerTeto, salvarTeto, tetoDoDia, TETO } from '../../_teto_ia.js';
// Painel do dono: uso do chat com IA (sem o texto das conversas), para acompanhar o custo.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  try {
    const rows = (await db(env, 'chat_usage?select=email,in_tokens,cache_read,cache_write,out_tokens,created_at&order=created_at.desc&limit=5000')) || [];
    // Meu Perfil Cinematográfico (6D): gerações dos últimos 31 dias (custo à parte, não conta como mensagem do chat)
    const pf = ((await db(env, `events?kind=eq.perfil_ia&created_at=gte.${new Date(Date.now() - 31 * 864e5).toISOString()}&select=detail,created_at&limit=20000`).catch(() => [])) || [])
      .map((e) => { let d = {}; try { d = JSON.parse(e.detail || '{}'); } catch (x) {} return { created_at: e.created_at, in_tokens: d.i || 0, cache_read: d.cr || 0, cache_write: d.cw || 0, out_tokens: d.o || 0 }; });
    // Outros usos da IA (custo fora do chat): cards de sugestão, Meu Perfil, roteiros do Instagram e perguntas do Painel.
    const outros = ((await db(env, 'events?kind=in.(sugestao_ia,perfil_ia,pauta_ia,painel_ia)&select=kind,detail,created_at&order=created_at.desc&limit=20000').catch(() => [])) || [])
      .map((e) => { let d = {}; try { d = JSON.parse(e.detail || '{}'); } catch (x) {} return { kind: e.kind, created_at: e.created_at, m: d.m || '', i: d.i || 0, o: d.o || 0, cr: d.cr || 0, cw: d.cw || 0, ws: d.ws || 0 }; });
    return json({ on: !!env.ANTHROPIC_API_KEY, rows, perfil: pf, outros, credito: await lerCredito(env).catch(() => null), saldo: await saldoIA(env).catch(() => null), teto: await tetoDoDia(env).catch(() => null), limites: { gratisTotal: TETO.GRATIS_TOTAL, perfilGratisDia: TETO.PERFIL_GRATIS_DIA } });
  } catch (e) {
    return json({ on: !!env.ANTHROPIC_API_KEY, rows: [], missing: true });
  }
};
// O dono informa o crédito total que já colocou na Anthropic (ao recarregar). POST { usd }. Rearma os avisos de US$ 20 e US$ 5.
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const b = await request.json().catch(() => ({}));
  const n = (v) => Number(String(v ?? '').replace(',', '.'));
  // teto diário de gasto com IA (US$): POST { teto }
  if (b.teto != null) { try { const v = await salvarTeto(env, n(b.teto)); return json({ ok: true, teto: v }); } catch (e) { return json({ error: e.message === 'valor' ? 'valor' : 'banco' }, 400); } }
  let x;
  if (n(b.mensal) > 0) { // crédito do plano que renova todo mês + créditos comprados que restam hoje
    if (!(n(b.mensal) <= 100000) || !(n(b.dia) >= 1 && n(b.dia) <= 31) || !(n(b.comprado) >= 0)) return json({ error: 'valor' }, 400);
    x = { mensal: n(b.mensal), dia: n(b.dia), comprado: n(b.comprado) };
  } else if (b.mensal != null && n(b.mensal) === 0) { // saiu do Max: sem crédito mensal, vale só o comprado (saldo de hoje)
    if (!(n(b.comprado) > 0)) return json({ error: 'valor' }, 400);
    x = { usd: n(b.comprado) };
  } else {
    if (!(n(b.usd) > 0) || n(b.usd) > 100000) return json({ error: 'valor' }, 400);
    x = { usd: n(b.usd) };
  }
  try { const v = await salvarCredito(env, x); const s = await checarSaldoIA(env); return json({ ok: true, credito: v, saldo: s }); }
  catch (e) { return json({ error: 'banco' }, 503); }
};
