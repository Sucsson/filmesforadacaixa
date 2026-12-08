import { json, getUser, isAdmin } from '../../_lib.js';
import CATALOG from '../../_catalog.js';
import FEIJAO from '../../_feijao.js';
import { commitGitHub } from '../../_sugestoes.js';
import { aplicarRevisoes } from '../../_grau.js';
// Painel > Grau de Feijão. A IA propôs uma nota para cada filme; o dono revisa e publica.
// GET: lista do acervo com proposta e nota publicada.
// POST { itens: [{ t, n }] } -> n = 1..10 publica, 0 tira do site. Um commit no GitHub (functions/_feijao.js); o site publica em 1–2 min.

export const onRequestGet = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  const items = CATALOG.map((d) => { const g = FEIJAO[d[0]] || [0, 0]; return { t: d[0], g: d[8] || '', s: d[7] || '', p: g[0], n: g[1] }; });
  return json({ items, github: !!env.GITHUB_TOKEN });
};

export const onRequestPost = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  if (!env.GITHUB_TOKEN) return json({ error: 'github' }, 503);
  let b = {}; try { b = await request.json(); } catch (e) {}
  const itens = Array.isArray(b.itens) ? b.itens.slice(0, 2000) : [];
  if (!itens.length) return json({ error: 'vazio' }, 400);
  const validos = new Set(CATALOG.map((d) => d[0]));
  let n = 0;
  try {
    const res = await commitGitHub(env, (files) => { const r = aplicarRevisoes(files.feijao, itens, validos); n = r.n; return { out: { feijao: r.text } }; }, `Grau de Feijão: ${itens.length} revisão(ões) pelo Painel`, fetch, ['feijao']);
    return json({ ok: true, n, sha: res.sha });
  } catch (e) { return json({ error: String(e.message || e).slice(0, 220) }, 502); }
};
