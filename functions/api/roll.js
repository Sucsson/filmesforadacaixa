import CATALOG from '../_catalog.js';
import { json } from '../_lib.js';
// Sorteio grátis: devolve um filme aleatório. O limite de 3 por semana fica no navegador.
export const onRequestGet = ({ request }) => {
  const skip = new URL(request.url).searchParams.get('skip') || '';
  const pool = CATALOG.filter((d) => d[0] !== skip);
  return json(pool[Math.floor(Math.random() * pool.length)]);
};
