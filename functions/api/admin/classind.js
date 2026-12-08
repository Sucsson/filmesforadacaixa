import { json, getUser, isAdmin } from '../../_lib.js';
import CATALOG from '../../_catalog.js';
import CLASSIND from '../../_classind.js';
import { commitGitHub } from '../../_sugestoes.js';
import { ciStatus, ciResumo, aplicarRevisaoCi, tituloPedido, pedidoClasse, acharLista } from '../../_ci.js';
// Painel > Catálogo > Classificação indicativa (pedido do André, 08/12/2026).
// GET: situação de cada filme + resumo + títulos sem dado (para montar o pedido às IAs).
// POST { itens: [{ t, c }] }: decisão do dono (c = L, 10…18, NC; '' tira a confirmação). Um commit em functions/_classind.js.

export const onRequestGet = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  const items = CATALOG.map((d) => { const s = ciStatus(d[0]); return { t: d[0], q: tituloPedido(d), g: d[8] || '', st: s.st, p18: s.st === 'conferir' && Object.values(s.p).includes('18'), c: s.c, p: s.p, div: !!s.div, f: s.f || '', at: s.at || '', u: s.u || '' }; });
  return json({ items, resumo: ciResumo(CATALOG.map((d) => d[0])), pedido: pedidoClasse(['{{LISTA}}']), github: !!env.GITHUB_TOKEN });
};

export const onRequestPost = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  let b = {}; try { b = await request.json(); } catch (e) {}
  if (!(typeof b.lista18 === 'string' && b.previa) && !env.GITHUB_TOKEN) return json({ error: 'github' }, 503);
  // Lista simples de filmes 18+ colada pelo dono: { lista18: texto, previa: true|false } -> marca cada filme achado como 18
  if (typeof b.lista18 === 'string') {
    const L = acharLista(b.lista18.slice(0, 100000), CATALOG);
    if (b.previa || !L.ok.length) return json({ ok: true, previa: true, ...L });
    b.itens = L.ok.map((x) => ({ t: x.t, c: '18' }));
  }
  const itens = Array.isArray(b.itens) ? b.itens.slice(0, 2000) : [];
  if (!itens.length) return json({ error: 'vazio' }, 400);
  const validos = new Set(CATALOG.map((d) => d[0])), hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  let n = 0;
  try {
    const res = await commitGitHub(env, (files) => { const r = aplicarRevisaoCi(files.classind, itens, validos, hoje); n = r.n; return { out: { classind: r.text } }; }, `Classificação indicativa: ${itens.length} decisão(ões) do dono pelo Painel`, fetch, ['classind']);
    return json({ ok: true, n, sha: res.sha });
  } catch (e) { return json({ error: String(e.message || e).slice(0, 220) }, 502); }
};
