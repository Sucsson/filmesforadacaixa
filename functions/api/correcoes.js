import { json, getUser, db, notify } from '../_lib.js';
import { validarCorrecao, CORR } from '../_correcoes.js';
// "Sugerir correção" (quem está logado). POST { film, kind: 'grau'|'classind'|'onde', value, tipo?, note? }
// Guarda na tabela corrections (supabase/etapa13.sql) para o dono conferir no Painel. Nada muda no site sozinho.
const enc = encodeURIComponent;
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  let b = {}; try { b = await request.json(); } catch (e) {}
  const v = validarCorrecao(b);
  if (v.error) return json({ error: v.error }, 400);
  try {
    const since = new Date(Date.now() - 864e5).toISOString();
    const mine = (await db(env, `corrections?email=eq.${enc(user.email)}&created_at=gte.${since}&select=film,kind,value`)) || [];
    if (mine.some((r) => r.film === v.film && r.kind === v.kind && String(r.value).toLowerCase() === v.value.toLowerCase())) return json({ ok: true, repetida: true });
    if (mine.length >= CORR.LIMITE_DIA) return json({ error: 'limite', limite: CORR.LIMITE_DIA }, 429);
    await db(env, 'corrections', { method: 'POST', body: [{ email: user.email, ...v }] });
  } catch (e) { return json({ error: 'indisponivel' }, 503); }
  const L = { grau: 'Grau de feijão sugerido: ' + v.value + '/10', classind: 'Classificação sugerida: ' + (v.value === 'NC' ? 'não classificado no Brasil' : v.value), onde: 'Disponível em: ' + v.value + ' (' + v.tipo + ')' };
  await notify(env, 'correcao', 'Nova sugestão de correção', [v.film, L[v.kind], ...(v.note ? ['Comentário: ' + v.note] : [])]).catch(() => {});
  return json({ ok: true });
};
