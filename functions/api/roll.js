import CATALOG from '../_catalog.js';
import { json, getUser, rpc } from '../_lib.js';

const pick = (request) => {
  const skip = new URL(request.url).searchParams.get('skip') || '';
  const pool = CATALOG.filter((d) => d[0] !== skip);
  return pool[Math.floor(Math.random() * pool.length)];
};

// GET: giro grátis. O limite de 2 por semana fica no navegador.
export const onRequestGet = ({ request }) => json(pick(request));

// POST: giro comprado. Gasta 1 giro do saldo de quem está logado.
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const left = await rpc(env, 'use_credit', { p_email: user.email });
  if (typeof left !== 'number' || left < 0) return json({ error: 'sem giros', credits: 0 }, 402);
  return json({ film: pick(request), credits: left });
};
