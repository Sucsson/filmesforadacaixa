import { json, getUser, db, notify } from '../_lib.js';
import { SUG, validarSugestao, noCatalogo } from '../_sugestoes.js';
// "Sugerir um filme" (quem está logado). POST { title, year, onde?, motivo?, grau? (1-10, só o Painel vê) } · GET: as últimas sugestões da própria pessoa.
const enc = encodeURIComponent;

export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  try {
    const rows = await db(env, `suggestions?email=eq.${enc(user.email)}&select=title,year,status,catalog_title,created_at&order=created_at.desc&limit=10`);
    return json({ items: (rows || []).map((r) => ({ title: r.title, year: r.year, status: r.status, film: r.status === 'adicionada' ? r.catalog_title : '', at: r.created_at })) });
  } catch (e) { return json({ items: [] }); }
};

export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  let b = {}; try { b = await request.json(); } catch (e) {}
  const v = validarSugestao(b, Date.now(), { publico: true });
  if (v.error) return json({ error: v.error }, 400);
  // Já está no acervo: não guarda, só avisa.
  const ja = noCatalogo(v.title, v.year);
  if (ja) return json({ ok: true, ja });
  try {
    const since = new Date(Date.now() - 864e5).toISOString();
    const mine = (await db(env, `suggestions?email=eq.${enc(user.email)}&created_at=gte.${since}&select=title,year`)) || [];
    if (mine.some((r) => r.title.toLowerCase() === v.title.toLowerCase() && r.year === v.year)) return json({ ok: true, repetida: true });
    if (mine.length >= SUG.LIMITE_DIA) return json({ error: 'limite', limite: SUG.LIMITE_DIA }, 429);
    const base = { email: user.email, title: v.title, year: v.year, onde: v.onde };
    // motivo e grau precisam do supabase/etapa6.sql; antes dele, grava só o básico.
    // Sem ano: precisa do supabase/etapa12.sql (ano opcional). Antes dele o banco recusa, e o site pede o ano.
    try { await db(env, 'suggestions', { method: 'POST', body: [{ ...base, motivo: v.motivo || null, grau: v.grau }] }); }
    catch (e) { try { await db(env, 'suggestions', { method: 'POST', body: [base] }); } catch (e2) { if (v.year === null) return json({ error: 'ano_obrigatorio' }, 400); throw e2; } }
  } catch (e) { return json({ error: 'indisponivel' }, 503); }
  await notify(env, 'sugestao', 'Nova sugestão de filme', [`${v.title}${v.year ? ` (${v.year})` : ' (ano não informado)'}`, v.onde ? 'Onde assistir: ' + v.onde : 'Onde assistir: não informado', ...(v.motivo ? ['Por que sugere: ' + v.motivo] : []), ...(v.grau ? [`Grau de Feijão sugerido: ${v.grau}/10`] : []), 'De: ' + user.email]);
  return json({ ok: true });
};
