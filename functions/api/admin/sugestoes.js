import { json, getUser, isAdmin, isAdminEmail, db } from '../../_lib.js';
import { PLATAFORMAS, TIPOS } from '../../_vod.js';
import { nrm, validarSugestao, listaOnde, noCatalogo, gerarCard, normalizarCard, incluirNosArquivos, commitGitHub, tituloCatalogo, PREM, EXP, GENEROS } from '../../_sugestoes.js';
// Painel: sugestões de filmes dos usuários.
// GET: a lista (mais recentes primeiro), quantas pessoas sugeriram o mesmo filme e se ele já está no acervo.
// POST { action: 'gerar', id } -> a IA identifica o filme e escreve o card (premissa, sentimento e se "tem feijão")
//      { action: 'adicionar', id, card, onde?: [{ s, t }, …] } -> commit no GitHub (catálogo, curadoria, data de inclusão e, se conferido, onde assistir)
//      { action: 'recusar' | 'reabrir', id }
//      { action: 'criar', title, year, onde? } -> o próprio dono inclui um filme: vira uma sugestão dele e a IA já gera o card
// Segredos: ANTHROPIC_API_KEY (card) e GITHUB_TOKEN (adicionar; token "fine-grained" com Contents: Read and write só neste repositório).
const hoje = (now = Date.now()) => new Date(now - 3 * 3600e3).toISOString().slice(0, 10); // dia em Brasília
const key = (r) => nrm(r.title) + '|' + r.year;

// custo de cada card gerado (Painel > Chat com IA > Outros usos da IA)
const logUso = (env, r) => { if (r && r.uso) db(env, 'events', { method: 'POST', body: [{ kind: 'sugestao_ia', level: 'info', detail: JSON.stringify(r.uso) }] }).catch(() => {}); };
export const onRequestGet = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  const cfg = { ia: !!env.ANTHROPIC_API_KEY, github: !!env.GITHUB_TOKEN, plataformas: PLATAFORMAS, tipos: TIPOS, prem: PREM, exp: EXP, generos: GENEROS };
  let rows;
  try { rows = (await db(env, 'suggestions?select=*&order=created_at.desc&limit=500')) || []; }
  catch (e) { return json({ missing: true, ...cfg }); }
  const n = {}; for (const r of rows) if (r.status === 'nova') n[key(r)] = (n[key(r)] || 0) + 1;
  const items = rows.map((r) => ({ id: r.id, email: r.email, dono: isAdminEmail(r.email, env), title: r.title, year: r.year, onde: r.onde || '', motivo: r.motivo || '', grau: r.grau || 0, status: r.status, card: r.card || null, film: r.catalog_title || '', at: r.created_at, pessoas: n[key(r)] || 1, ja: r.status === 'nova' ? noCatalogo(r.title, r.year) || '' : '' }));
  return json({ items, ...cfg });
};

export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  let b = {}; try { b = await request.json(); } catch (e) {}
  if (b.action === 'criar') {
    const v = validarSugestao(b);
    if (v.error) return json({ error: v.error }, 400);
    const ja = noCatalogo(v.title, v.year);
    if (ja) return json({ error: 'ja', film: ja }, 409);
    let row;
    try { row = ((await db(env, 'suggestions', { method: 'POST', body: [{ email: user.email, title: v.title, year: v.year, onde: v.onde }], prefer: 'return=representation' })) || [])[0]; }
    catch (e) { return json({ error: 'tabela' }, 503); }
    if (!row) return json({ error: 'tabela' }, 503);
    if (!env.ANTHROPIC_API_KEY) return json({ ok: true, id: row.id, semCard: true });
    try {
      const r = await gerarCard(env, row); logUso(env, r);
      if (r.naoAchou) return json({ ok: true, id: row.id, naoAchou: true, duvida: r.duvida });
      if (r.error) return json({ ok: true, id: row.id, semCard: true });
      await db(env, `suggestions?id=eq.${row.id}`, { method: 'PATCH', body: { card: r.card, updated_at: new Date().toISOString() } });
      return json({ ok: true, id: row.id, card: r.card, ja: noCatalogo(r.card.titulo_br, r.card.ano) || noCatalogo(r.card.original, r.card.ano) || '' });
    } catch (e) { return json({ ok: true, id: row.id, semCard: true, erroIA: String(e.message || e).slice(0, 160) }); }
  }
  const id = Number(b.id);
  if (!Number.isInteger(id) || id <= 0) return json({ error: 'id' }, 400);
  const row = ((await db(env, `suggestions?id=eq.${id}&select=*`).catch(() => [])) || [])[0];
  if (!row) return json({ error: 'sugestao' }, 404);
  const patch = (body) => db(env, `suggestions?id=eq.${id}`, { method: 'PATCH', body: { ...body, updated_at: new Date().toISOString() } });

  if (b.action === 'gerar') {
    if (!env.ANTHROPIC_API_KEY) return json({ error: 'ia' }, 503);
    try {
      const r = await gerarCard(env, row); logUso(env, r);
      if (r.naoAchou) return json({ naoAchou: true, duvida: r.duvida });
      if (r.error) return json({ error: 'card: ' + r.error }, 502);
      await patch({ card: r.card });
      return json({ card: r.card, ja: noCatalogo(r.card.titulo_br, r.card.ano) || noCatalogo(r.card.original, r.card.ano) || '' });
    } catch (e) { return json({ error: String(e.message || e).slice(0, 200) }, 502); }
  }
  if (b.action === 'adicionar') {
    if (!env.GITHUB_TOKEN) return json({ error: 'github' }, 503);
    const { card, error } = normalizarCard(b.card || row.card);
    if (error) return json({ error: 'card: ' + error }, 400);
    const ja = noCatalogo(card.titulo_br, card.ano) || noCatalogo(card.original, card.ano);
    if (ja) return json({ error: 'ja', film: ja }, 409);
    const onde = listaOnde(b.onde); // uma ou mais plataformas (ex.: HBO Max + Prime Video)
    if (!onde) return json({ error: 'plataforma' }, 400);
    let res;
    try {
      res = await commitGitHub(env, (files) => incluirNosArquivos(files, card, { date: hoje(), onde, fora: Array.isArray(b.fora) ? b.fora : [], by: isAdminEmail(row.email, env) ? 'curadoria' : 'sugestão de assinante', grau: b.grau }), `Acervo: inclui "${tituloCatalogo(card)}" (${isAdminEmail(row.email, env) ? 'curadoria' : 'sugestão de assinante'}, pelo Painel)`);
    } catch (e) { return json({ error: String(e.message || e).slice(0, 220) }, 502); }
    // A sugestão e as outras pendentes do mesmo filme passam a "adicionada".
    const k = nrm(row.title) + '|' + row.year;
    const same = ((await db(env, 'suggestions?status=eq.nova&select=id,title,year').catch(() => [])) || []).filter((r) => r.id === id || nrm(r.title) + '|' + r.year === k).map((r) => r.id);
    const ids = [...new Set([id, ...same])];
    await db(env, `suggestions?id=in.(${ids.join(',')})`, { method: 'PATCH', body: { status: 'adicionada', catalog_title: res.title, updated_at: new Date().toISOString() } }).catch(() => {});
    await patch({ card }).catch(() => {});
    return json({ ok: true, film: res.title, sha: res.sha, outras: ids.length - 1 });
  }
  if (b.action === 'recusar' || b.action === 'reabrir') {
    await patch({ status: b.action === 'recusar' ? 'recusada' : 'nova' });
    return json({ ok: true });
  }
  return json({ error: 'acao' }, 400);
};
