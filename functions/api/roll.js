import CATALOG from '../_catalog.js';
import { json, getUser, rpc, spinStatus, weekKey } from '../_lib.js';

const pick = (request) => {
  const skip = new URL(request.url).searchParams.get('skip') || '';
  const pool = CATALOG.filter((d) => d[0] !== skip);
  return pool[Math.floor(Math.random() * pool.length)];
};

// Sorteio para quem está logado e não é assinante.
// Gasta, nesta ordem: giro de boas-vindas (3), giro da semana (1) ou giro comprado.
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const r = await rpc(env, 'use_spin', { p_email: user.email, p_week: weekKey() });
  const status = await spinStatus(env, user.email);
  if (!r || !r.ok) return json({ error: 'sem giros', ...status }, 402);
  return json({ film: pick(request), source: r.source, ...status });
};

// Sem login não há giro grátis.
export const onRequestGet = () => json({ error: 'login' }, 401);
