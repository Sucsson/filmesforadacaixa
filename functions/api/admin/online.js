import { json, getUser, isAdmin, db } from '../../_lib.js';
import { contarOnline } from '../../_presenca.js';
// Painel: membros online agora (sinal nos últimos 2 minutos). Também apaga sinais com mais de 1 dia.
export const onRequestGet = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  try {
    const desde = new Date(Date.now() - 10 * 60e3).toISOString();
    const rows = await db(env, `presence?last_seen=gte.${encodeURIComponent(desde)}&select=kind,page,last_seen&limit=5000`);
    db(env, `presence?last_seen=lt.${encodeURIComponent(new Date(Date.now() - 864e5).toISOString())}`, { method: 'DELETE', prefer: 'return=minimal' }).catch(() => {});
    return json({ ready: true, ...contarOnline(rows || []) }, 200, { 'cache-control': 'no-store' });
  } catch (e) { return json({ ready: false }); }
};
