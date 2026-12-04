import { json, getUser, isAdmin, db } from '../../_lib.js';
// Painel do dono: lista as compras de indicações avulsas (Pix), mais recentes primeiro.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const rows = await db(env, 'pix_orders?select=id,email,qty,amount,status,credited,created_at,paid_at&order=created_at.desc&limit=500');
  return json(rows || []);
};
