import { json, getUser, isAdmin, db } from '../../_lib.js';
// Painel do dono: uso do chat com IA (sem o texto das conversas), para acompanhar o custo.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  try {
    const rows = (await db(env, 'chat_usage?select=email,in_tokens,cache_read,cache_write,out_tokens,created_at&order=created_at.desc&limit=5000')) || [];
    return json({ on: !!env.ANTHROPIC_API_KEY, rows });
  } catch (e) {
    return json({ on: !!env.ANTHROPIC_API_KEY, rows: [], missing: true });
  }
};
