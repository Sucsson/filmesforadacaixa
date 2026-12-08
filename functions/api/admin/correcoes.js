import { json, getUser, isAdmin, db } from '../../_lib.js';
import CATALOG from '../../_catalog.js';
import FEIJAO from '../../_feijao.js';
import { commitGitHub } from '../../_sugestoes.js';
import { aplicarRevisoes } from '../../_grau.js';
import { ciStatus, aplicarRevisaoCi, CI_TODOS } from '../../_ci.js';
import { vodPublic, PLATAFORMAS, TIPOS } from '../../_vod.js';
import { adicionarOnde } from '../../_correcoes.js';
// Painel > Catálogo > Correções: avisos dos usuários (Grau de Feijão, classificação indicativa, onde assistir).
// GET: as novas (e as últimas resolvidas), com o valor atual de cada filme. POST { id, acao: 'aplicar'|'recusar', valor?, tipo? }
// Aplicar grava no arquivo certo por commit no GitHub (o dono pode ajustar o valor antes) e marca a correção como aplicada.
const enc = encodeURIComponent;
const atual = (t) => { const g = FEIJAO[t] || [0, 0], c = ciStatus(t); return { grau: g[1] || 0, grauIA: g[0] || 0, ci: c.st === 'confirmado' ? c.c : '', onde: vodPublic(t, Date.now()).p }; };

export const onRequestGet = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  try {
    const novas = (await db(env, 'corrections?status=eq.nova&select=*&order=created_at.asc&limit=500')) || [];
    const feitas = (await db(env, 'corrections?status=neq.nova&select=*&order=resolved_at.desc&limit=30')) || [];
    const comAtual = (r) => ({ ...r, atual: atual(r.film) });
    return json({ ready: true, novas: novas.map(comAtual), feitas, plataformas: PLATAFORMAS, tipos: TIPOS, github: !!env.GITHUB_TOKEN });
  } catch (e) { return json({ ready: false }); }
};

export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const b = await request.json().catch(() => ({}));
  const id = Number(b.id); if (!Number.isInteger(id)) return json({ error: 'id' }, 400);
  const row = ((await db(env, `corrections?id=eq.${id}&select=*`).catch(() => [])) || [])[0];
  if (!row) return json({ error: 'nao_encontrada' }, 404);
  const fim = async (status) => { await db(env, `corrections?id=eq.${id}`, { method: 'PATCH', body: { status, resolved_at: new Date().toISOString(), resolved_by: user.email } }); };
  if (b.acao === 'recusar') { await fim('recusada'); return json({ ok: true }); }
  if (b.acao !== 'aplicar') return json({ error: 'acao' }, 400);
  if (!CATALOG.some((d) => d[0] === row.film)) return json({ error: 'filme', msg: 'O filme não está mais no acervo.' }, 400);
  if (!env.GITHUB_TOKEN) return json({ error: 'github', msg: 'Falta o segredo GITHUB_TOKEN no Cloudflare.' }, 503);
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), t = row.film;
  let mut, msg;
  if (row.kind === 'grau') {
    const n = Math.round(Number(b.valor ?? row.value)); if (!(n >= 1 && n <= 10)) return json({ error: 'valor' }, 400);
    mut = (files) => ({ out: { feijao: aplicarRevisoes(files.feijao, [{ t, n }], new Set([t])).text } }); msg = `Grau de Feijão de ${t}: ${n}/10 (correção de usuário aplicada no Painel)`;
  } else if (row.kind === 'classind') {
    const c = String(b.valor ?? row.value); if (!CI_TODOS.includes(c)) return json({ error: 'valor' }, 400);
    mut = (files) => ({ out: { classind: aplicarRevisaoCi(files.classind, [{ t, c }], new Set([t]), hoje).text } }); msg = `Classificação de ${t}: ${c} (correção de usuário aplicada no Painel)`;
  } else {
    const s = String(b.valor || ''), tp = TIPOS.includes(b.tipo) ? b.tipo : (TIPOS.includes(row.tipo) ? row.tipo : 'assinatura');
    if (!PLATAFORMAS.includes(s)) return json({ error: 'plataforma', msg: 'Escolha uma plataforma da lista do site.' }, 400);
    mut = (files) => ({ out: { onde: adicionarOnde(files.onde, t, { s, t: tp }, hoje) } }); msg = `Onde assistir: ${t} em ${s} (${tp}), aviso de usuário conferido no Painel`;
  }
  try { await commitGitHub(env, mut, msg, fetch, [row.kind === 'grau' ? 'feijao' : row.kind === 'classind' ? 'classind' : 'onde']); }
  catch (e) { return json({ error: 'github', msg: String(e.message || e).slice(0, 200) }, 502); }
  await fim('aplicada');
  return json({ ok: true });
};
