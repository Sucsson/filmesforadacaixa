import { json } from '../_lib.js';
import { vodPublic } from '../_vod.js';
// Onde assistir um filme no Brasil (?t=título do catálogo). Público: devolve só os nomes das plataformas
// com confirmação em dia ({ p: ['Netflix', ...] }). Sem links, preços, tipo de acesso ou outros países.
export const onRequestGet = ({ request }) => {
  const t = new URL(request.url).searchParams.get('t') || '';
  return json(vodPublic(t), 200, { 'cache-control': 'public, max-age=3600' });
};
