import { json, getUser, isAdmin, isAdminEmail, db } from '../../_lib.js';
import { vodReport } from '../../_vod.js';
// Painel do dono: relatório de cobertura do mapa "Onde assistir" (VOD).
// A fila de conferência põe na frente os filmes que o Pipoca com Feijão mais indicou (trilha e chat) e que as pessoas mais salvaram.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const demand = {}, add = (t, k) => { if (!t) return; (demand[t] = demand[t] || { rec: 0, sav: 0 })[k]++; };
  let partial = false;
  const [picks, states] = await Promise.all([
    db(env, 'free_picks?select=email,title&limit=20000').catch(() => { partial = true; return []; }),
    db(env, 'user_state?select=lista&limit=20000').catch(() => { partial = true; return []; }),
  ]);
  for (const r of picks || []) if (!isAdminEmail(r.email, env)) add(r.title, 'rec');
  for (const r of states || []) for (const t of Array.isArray(r.lista) ? r.lista : []) add(typeof t === 'string' ? t : t && t.t, 'sav');
  return json({ ...vodReport(Date.now(), undefined, demand), partial });
};
