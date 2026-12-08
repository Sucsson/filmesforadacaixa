import { json, getUser, isAdmin, db } from '../../_lib.js';
import { DAY } from '../../_negocio.js';
import { STATUS } from '../../_alertas.js';
import { gerarAlertas } from '../../_painel_ia.js';
// Painel do dono (Fase 5): central de alertas com histórico (supabase/etapa11.sql).
// GET: confere os dados, grava os alertas novos (a mesma chave nunca duplica nem perde o status) e devolve os últimos 180 dias.
// POST { id, status, resolucao }: o dono muda o status e escreve a resolução; o responsável fica registrado.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  try { await db(env, 'alerts?select=id&limit=1'); } catch (e) { return json({ missing: true }); }
  let erro = null;
  try { await gerarAlertas(env); } catch (e) { erro = String(e.message || e).slice(0, 160); }
  const since = new Date(Date.now() - 180 * DAY).toISOString();
  const rows = await db(env, `alerts?ocorreu_em=gte.${since}&select=*&order=ocorreu_em.desc&limit=1000`).catch(() => []);
  return json({ alertas: rows || [], erro });
};
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const b = await request.json().catch(() => ({}));
  if (!/^\d+$/.test(String(b.id || '')) || !STATUS.includes(b.status)) return json({ error: 'dados' }, 400);
  const now = new Date().toISOString();
  await db(env, `alerts?id=eq.${b.id}`, { method: 'PATCH', body: { status: b.status, resolucao: String(b.resolucao || '').trim().slice(0, 500) || null, responsavel: user.email, updated_at: now, resolved_at: b.status === 'resolvido' ? now : null } });
  return json({ ok: true });
};
