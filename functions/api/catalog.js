import CATALOG from '../_catalog.js';
import CUR from '../_curadoria.js';
// Cada filme ganha, no fim, a curadoria (veja _curadoria.js): 12 experiências, 13 premissas, 14 "por que está no FDC", 15 "E se…?", 16 premissa.
const WITH_MOODS = CATALOG.map((d) => [...d, ...(CUR[d[0]] || ['', 'E', '', '', ''])]);
import { json, getUser, canSeeCatalog } from '../_lib.js';
// Acervo completo: só para assinantes ativos e para o dono.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  if (!(await canSeeCatalog(user, env))) return json({ error: 'assinatura' }, 403);
  return json(WITH_MOODS);
};
