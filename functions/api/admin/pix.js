import { json, getUser, isAdmin, db, mp } from '../../_lib.js';
// Painel do dono: lista as compras de indicações avulsas (Pix), mais recentes primeiro.
// Para as compras pagas, busca no Mercado Pago o valor líquido (já sem a taxa).
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const rows = (await db(env, 'pix_orders?select=id,email,qty,amount,status,credited,created_at,paid_at&order=created_at.desc&limit=500')) || [];
  const paid = rows.filter((o) => o.credited || o.status === 'approved').slice(0, 150);
  await Promise.all(paid.map(async (o) => {
    try {
      const p = await mp(env, `/v1/payments/${o.id}`);
      const td = p.transaction_details || {};
      if (td.net_received_amount != null) o.net = td.net_received_amount;
      else if (Array.isArray(p.fee_details)) o.net = Number(o.amount) - p.fee_details.reduce((a, f) => a + Number(f.amount || 0), 0);
    } catch (e) { /* sem o líquido, mostra só o bruto */ }
  }));
  return json(rows);
};
