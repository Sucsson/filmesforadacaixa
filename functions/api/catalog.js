import CATALOG from '../_catalog.js';
import MOODS from '../_moods.js';
// Cada filme ganha, no fim, as letras dos sentimentos (veja _moods.js).
const WITH_MOODS = CATALOG.map((d) => [...d, MOODS[d[0]] || '']);
import { json, getUser, canSeeCatalog } from '../_lib.js';
// Acervo completo: só para assinantes ativos e para o dono.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  if (!(await canSeeCatalog(user, env))) return json({ error: 'assinatura' }, 403);
  return json(WITH_MOODS);
};
