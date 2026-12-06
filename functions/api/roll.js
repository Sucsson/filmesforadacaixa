import CATALOG from '../_catalog.js';
import CUR from '../_curadoria.js';
import { json } from '../_lib.js';

// Sorteio de prévias da conta grátis: ilimitado e não gasta indicação.
// Só sai daqui a categoria temática (o tipo de premissa principal) e um número de ingresso aleatório:
// nada de título, ano, sinopse, país, gênero, duração, nota ou qualquer índice que identifique o filme.
// Assinantes sorteiam no próprio navegador, com o acervo completo.
function preview() {
  const d = CATALOG[Math.floor(Math.random() * CATALOG.length)];
  const p = ((CUR[d[0]] || ['', 'E'])[1] || 'E')[0];
  return { prev: { p, n: String(Math.floor(Math.random() * 900000) + 100000) } };
}

export const onRequestGet = () => json(preview());
export const onRequestPost = () => json(preview());
