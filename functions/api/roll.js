import CATALOG from '../_catalog.js';
import { json, getUser, spinStatus, useSpin } from '../_lib.js';

const pick = (request) => {
  const skip = new URL(request.url).searchParams.get('skip') || '';
  const pool = CATALOG.filter((d) => d[0] !== skip);
  return pool[Math.floor(Math.random() * pool.length)];
};

// Sorteio para quem está logado e não é assinante.
// Gasta, nesta ordem: indicação do mês (expira), boas-vindas e, por fim, comprada.
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const r = await useSpin(env, user);
  const status = await spinStatus(env, user.email, user.created_at);
  if (!r || !r.ok) return json({ error: 'sem giros', ...status }, 402);
  return json({ film: pick(request), source: r.source, ...status });
};

// Sem login não há giro grátis.
export const onRequestGet = () => json({ error: 'login' }, 401);
