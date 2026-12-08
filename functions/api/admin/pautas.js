import { json, getUser, isAdmin, db } from '../../_lib.js';
import CATALOG from '../../_catalog.js';
import { STATUS, PARTES, METRICAS, LINK_BIO, INSTR, filmeInfo, sugestoes, promptFilme, limparRoteiro, limparPauta, desempenho, noCatalogo } from '../../_pautas.js';
// Painel > 📸 Instagram (documento-mestre, seção 35): fluxo editorial de vídeos sobre premissas do catálogo.
// GET: pautas (com os dados do filme), sugestões de filmes ainda sem pauta e o resumo do desempenho.
// POST { action: 'criar', film } · { action: 'salvar', id, ...campos } · { action: 'gerar', id } (roteiro com a IA) · { action: 'apagar', id }
// Precisa do supabase/etapa7.sql (tabela pautas). Até rodar, responde { ready: false }.
const enc = encodeURIComponent;
const list = (env) => db(env, 'pautas?select=*&order=updated_at.desc&limit=500');

export const onRequestGet = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  let P; try { P = (await list(env)) || []; } catch (e) { return json({ ready: false, sugestoes: sugestoes([]), status: STATUS, partes: PARTES, metricas: METRICAS, link: LINK_BIO }); }
  return json({ ready: true, ia: !!env.ANTHROPIC_API_KEY, pautas: P.map((p) => ({ ...p, info: filmeInfo(p.film) })), sugestoes: sugestoes(P.map((p) => p.film)),
    resumo: desempenho(P), titulos: CATALOG.map((d) => d[0]), status: STATUS, partes: PARTES, metricas: METRICAS, link: LINK_BIO });
};

export const onRequestPost = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  const b = await request.json().catch(() => ({}));
  const id = Number(b.id);
  try {
    if (b.action === 'criar') {
      if (!noCatalogo(b.film)) return json({ error: 'filme' }, 400);
      const r = await db(env, 'pautas', { method: 'POST', body: [{ film: b.film }], prefer: 'return=representation' });
      return json({ ok: true, pauta: r && r[0] });
    }
    if (!Number.isInteger(id) || id <= 0) return json({ error: 'id' }, 400);
    if (b.action === 'apagar') { await db(env, `pautas?id=eq.${id}`, { method: 'DELETE' }); return json({ ok: true }); }
    if (b.action === 'salvar') {
      const o = limparPauta(b); if (!o) return json({ error: 'dados' }, 400);
      await db(env, `pautas?id=eq.${id}`, { method: 'PATCH', body: { ...o, updated_at: new Date().toISOString() } });
      return json({ ok: true });
    }
    if (b.action === 'gerar') {
      if (!env.ANTHROPIC_API_KEY) return json({ error: 'ia' }, 503);
      const row = ((await db(env, `pautas?id=eq.${id}&select=film,status`)) || [])[0];
      if (!row) return json({ error: 'id' }, 404);
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: env.CHAT_MODEL || 'claude-haiku-5-5', max_tokens: 1500, thinking: { type: 'disabled' }, output_config: { effort: 'low' }, system: INSTR, messages: [{ role: 'user', content: promptFilme(row.film) }] }),
      });
      const j = await r.json().catch(() => ({}));
      const out = r.ok ? limparRoteiro((j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n'), row.film) : null;
      if (!out) return json({ error: 'ia_falhou' }, 502);
      const u = j.usage || {};
      db(env, 'events', { method: 'POST', body: [{ kind: 'pauta_ia', level: 'info', detail: JSON.stringify({ i: u.input_tokens || 0, o: u.output_tokens || 0 }) }] }).catch(() => {});
      await db(env, `pautas?id=eq.${id}`, { method: 'PATCH', body: { ...out, status: row.status === 'ideia' ? 'roteiro' : row.status, updated_at: new Date().toISOString() } });
      return json({ ok: true, ...out });
    }
    return json({ error: 'acao' }, 400);
  } catch (e) { return json({ error: 'banco', msg: String(e.message || e).slice(0, 160) }, 503); }
};
