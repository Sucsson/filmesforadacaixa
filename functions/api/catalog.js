import CATALOG from '../_catalog.js';
import CUR from '../_curadoria.js';
import INCL from '../_inclusao.js';
import ADAPT from '../_adaptacoes.js';
import BAST from '../_bastidores.js';
import TEC from '../_tecnica.js';
// Cada filme ganha, no fim, a curadoria (veja _curadoria.js): 12 experiências, 13 premissas, 14 "por que está no FDC", 15 "E se…?", 16 premissa.
// Etapa 4: 17 data de inclusão ('' = acervo inicial, nunca é novidade) · 18 adaptação literária confirmada ([tipo, obra, autor] ou '')
// · 19 bastidores (curiosidade curta, '' se não houver) · 20 ficha técnica ({di, ro, el, ps, pr, ba, cu, cf} ou '').
const tec = (t) => { const f = TEC[t]; if (!f) return ''; const o = {}; for (const k of ['di', 'ro', 'el', 'ps', 'pr', 'ba', 'cu', 'cf']) if (f[k]) o[k] = f[k]; return o; };
const WITH_MOODS = CATALOG.map((d) => [...d, ...(CUR[d[0]] || ['', 'E', '', '', '']), INCL[d[0]] || '', ADAPT[d[0]] || '', BAST[d[0]] || '', tec(d[0])]);
import { json, getUser, canSeeCatalog } from '../_lib.js';
import { vodPublic } from '../_vod.js';
// 21: plataformas com confirmação em dia no Brasil (só nomes, veja _vod.js). Calculado a cada pedido, porque a confirmação vence.
// Acervo completo: só para assinantes ativos e para o dono.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  if (!(await canSeeCatalog(user, env))) return json({ error: 'assinatura' }, 403);
  const now = Date.now();
  return json(WITH_MOODS.map((d) => [...d, vodPublic(d[0], now).p]));
};
