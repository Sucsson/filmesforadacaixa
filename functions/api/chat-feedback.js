import { json, getUser, db } from '../_lib.js';
// Avaliação de uma indicação do chat: { title, vote: 'bom' | 'ruim' | '' } ('' apaga).
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const { title, vote } = await request.json().catch(() => ({}));
  const t = String(title || '').slice(0, 300);
  if (!t) return json({ error: 'título' }, 400);
  if (vote === 'bom' || vote === 'ruim') {
    await db(env, 'chat_feedback?on_conflict=email,title', { method: 'POST', body: [{ email: user.email, title: t, vote, created_at: new Date().toISOString() }], prefer: 'resolution=merge-duplicates' });
  } else {
    await db(env, `chat_feedback?email=eq.${encodeURIComponent(user.email)}&title=eq.${encodeURIComponent(t)}`, { method: 'DELETE' });
  }
  return json({ ok: true });
};
