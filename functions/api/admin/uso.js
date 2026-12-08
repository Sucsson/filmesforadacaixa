import { ciConferido } from '../../_ci.js';
import { json, getUser, isAdmin, isAdminEmail, db, rpc, lower } from '../../_lib.js';
import { period } from '../../_negocio.js';
import { loadBase, ownerSkip } from '../../_negocio_dados.js';
import { usoGeral, sorteador, catalogoUso, gratuita, acervo, comunidade, cortesias } from '../../_uso.js';
import CATALOG from '../../_catalog.js';
import CUR from '../../_curadoria.js';
import TEC from '../../_tecnica.js';
import BAST from '../../_bastidores.js';
import { grauPublico } from '../../_grau.js';
import { vodStatus } from '../../_vod.js';
// Painel do dono (Fase 4): inteligência de uso, sorteador, catálogo, experiência grátis, comunidade e cortesias.
// GET ?p=hoje|7|30|90|mes|mes_ant|ano|custom&from=&to= (o mesmo filtro da Visão geral).
// O acervo (quantitativos e completude) não depende do período. Cálculos em functions/_uso.js.
const all = async (env, path) => { const out = []; for (let off = 0; off < 50000; off += 1000) { const r = await db(env, `${path}&limit=1000&offset=${off}`); out.push(...(r || [])); if (!r || r.length < 1000) break; } return out; };
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const q = new URL(request.url).searchParams, now = Date.now();
  const per = period(q.get('p') || '30', now, q.get('from'), q.get('to'));
  try {
    const { B, missing } = await loadBase(env, now);
    const skip = ownerSkip(env), own = (e) => isAdminEmail(e, env) || skip.includes(lower(e));
    const safe = (k, p) => p.catch(() => { missing.push(k); return []; });
    const [U, posts, hypes, profiles] = await Promise.all([
      rpc(env, 'fdc_uso', { p_from: per.from, p_to: per.to, p_skip: skip }).catch(() => { missing.push('fdc_uso'); return {}; }),
      safe('posts', all(env, 'posts?select=id,email,film,kind,status,created_at')),
      safe('hypes', all(env, 'hypes?select=post_id,email,created_at')),
      safe('profiles', all(env, 'profiles?select=email,nick,banned,created_at')),
    ]);
    const ok = (r) => !own(r.email);
    const now2 = now;
    const x = { cur: CUR, tec: TEC, bast: BAST, grau: (t) => grauPublico(t), vod: (t) => vodStatus(t, now2), ci: (t) => ciConferido(t) };
    return json({
      periodo: { label: per.label, from: per.from, to: per.to }, missing,
      uso: usoGeral(B, per, U || {}), sorteador: sorteador(B, U || {}), catalogo: catalogoUso(U || {}, posts.filter(ok)),
      gratuita: gratuita(B, per), acervo: acervo(CATALOG, x),
      comunidade: comunidade(B, per, U || {}, { posts: posts.filter(ok), hypes: hypes.filter(ok), profiles: profiles.filter(ok) }),
      cortesias: cortesias(B),
    });
  } catch (e) { return json({ error: 'falha', msg: String(e.message || e).slice(0, 200) }, 500); }
};
