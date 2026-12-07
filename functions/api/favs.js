import CATALOG from '../_catalog.js';
import { json, db } from '../_lib.js';
// Favoritos do Público: os títulos mais bem avaliados pelos usuários (o 👍 e o 👎 que cada pessoa marca nos filmes).
// Só entram títulos com votos suficientes de pessoas diferentes e maioria de 👍. A ordem usa o limite inferior de Wilson:
// 9 de 10 positivos fica à frente de 3 de 3, porque tem mais gente confirmando.
// Antes era a lista "Favoritos do Pipoca com Feijão", marcada à mão pelo dono (site_config.owner_favs), que deixou de existir.
export const FAV_CFG = { MIN_VOTES: 3, MIN_RATIO: 0.7, MAX: 30 };
const TITLES = new Set(CATALOG.map((d) => d[0]));

export function publicFavs(states, cfg = FAV_CFG) {
  const V = {};
  for (const s of states) {
    const m = s && s.marks; if (!m || typeof m !== 'object') continue;
    for (const [t, v] of Object.entries(m)) {
      if (!TITLES.has(t) || (v !== 'bom' && v !== 'ruim')) continue;
      const x = V[t] || (V[t] = { bom: 0, ruim: 0 }); x[v]++;
    }
  }
  const z = 1.64; // ~90% de confiança
  const wilson = (p, n) => (p / n + z * z / (2 * n) - z * Math.sqrt((p / n) * (1 - p / n) / n + z * z / (4 * n * n))) / (1 + z * z / n);
  return Object.entries(V)
    .map(([t, x]) => ({ t, n: x.bom + x.ruim, bom: x.bom }))
    .filter((x) => x.n >= cfg.MIN_VOTES && x.bom / x.n >= cfg.MIN_RATIO)
    .map((x) => ({ ...x, s: wilson(x.bom, x.n) }))
    .sort((a, b) => b.s - a.s || b.n - a.n)
    .slice(0, cfg.MAX);
}

export const onRequestGet = async ({ env }) => {
  let rows = [];
  try { rows = (await db(env, 'user_state?select=marks&limit=100000')) || []; } catch (e) { console.log('favs', String(e).slice(0, 200)); }
  return new Response(JSON.stringify(publicFavs(rows).map((x) => x.t)), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=600' }, // recalcula a cada 10 min
  });
};
