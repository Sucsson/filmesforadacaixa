import ONDE from '../_onde.js';
import { json } from '../_lib.js';
// Onde assistir um filme (?t=título do catálogo). Público: é a mesma informação de uma busca.
export const onRequestGet = ({ request }) => {
  const t = new URL(request.url).searchParams.get('t') || '';
  return json(ONDE[t] || null, 200, { 'cache-control': 'public, max-age=3600' });
};
