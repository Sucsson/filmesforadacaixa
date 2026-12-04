import { json, getUser, isAdmin, db } from '../_lib.js';
// Favoritos do dono: qualquer um lê, só o dono grava.
export const onRequestGet = async ({ env }) => {
  const rows = await db(env, 'site_config?key=eq.owner_favs&select=value');
  return json(rows && rows[0] ? rows[0].value : []);
};
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const list = await request.json();
  if (!Array.isArray(list)) return json({ error: 'formato' }, 400);
  await db(env, 'site_config?on_conflict=key', {
    method: 'POST',
    body: [{ key: 'owner_favs', value: list.filter((t) => typeof t === 'string').slice(0, 2000) }],
    prefer: 'resolution=merge-duplicates',
  });
  return json({ ok: true });
};
