import { json, getUser, isAdmin, isAdminEmail, db } from '../../_lib.js';
import { vodReport, PLATAFORMAS, TIPOS } from '../../_vod.js';
import { commitGitHub } from '../../_sugestoes.js';
import { conferirOnde } from '../../_importar.js';
import CATALOG from '../../_catalog.js';
import { ciParaConferir, ciStatus } from '../../_ci.js';
// Painel do dono: relatório de cobertura do mapa "Onde assistir" (VOD).
// A fila de conferência põe na frente os filmes que o Pipoca com Feijão mais indicou (trilha e chat) e que as pessoas mais salvaram.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const demand = {}, add = (t, k) => { if (!t) return; (demand[t] = demand[t] || { rec: 0, sav: 0 })[k]++; };
  let partial = false;
  const [picks, states] = await Promise.all([
    db(env, 'free_picks?select=email,title,conv_id&limit=20000').catch(() => { partial = true; return []; }),
    db(env, 'user_state?select=lista&limit=20000').catch(() => { partial = true; return []; }),
  ]);
  for (const r of picks || []) if (!isAdminEmail(r.email, env) && !/:p$/.test(String(r.conv_id || ''))) add(r.title, 'rec'); // Plano V5: ingresso ainda guardado não conta
  for (const r of states || []) for (const t of Array.isArray(r.lista) ? r.lista : []) add(typeof t === 'string' ? t : t && t.t, 'sav');
  // + classificação (+18) a conferir: alguma IA disse +18 sem confirmação (aparece junto, marcada como "classificação")
  // + filmes já marcados como +18 (para o dono rever e corrigir no Painel, 09/12/2026)
  const ci18 = CATALOG.map((d) => d[0]).map((t) => ({ t, s: ciStatus(t) })).filter((x) => x.s.c === '18').map((x) => ({ t: x.t, f: x.s.f || '', at: x.s.at || '' }));
  return json({ ...vodReport(Date.now(), undefined, demand), partial, ci: ciParaConferir(CATALOG.map((d) => d[0])), ci18 });
};

// O dono grava a própria conferência de um filme. POST { titulo, plataformas: [{ s, t }] } (lista vazia = não encontrou em nenhuma)
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const b = await request.json().catch(() => ({}));
  const titulo = String(b.titulo || '');
  if (!CATALOG.some((d) => d[0] === titulo)) return json({ error: 'titulo', msg: 'Filme não está no acervo.' }, 400);
  const pl = (Array.isArray(b.plataformas) ? b.plataformas : []).slice(0, 20).map((p) => ({ s: String(p && p.s || ''), t: TIPOS.includes(p && p.t) ? p.t : 'assinatura' }));
  if (pl.some((p) => !PLATAFORMAS.includes(p.s))) return json({ error: 'plataforma', msg: 'Plataforma que o site não conhece.' }, 400);
  // 11/12/2026 (André): vários países, e várias plataformas por país separadas por vírgula ("Tubi, Netflix")
  const fora = (Array.isArray(b.fora) ? b.fora : []).slice(0, 10).flatMap((f) => { const pais = String(f && f.pais || '').trim(), u = /^https?:\/\//.test(String(f && f.u || '')) ? String(f.u) : ''; const ss = String(f && f.s || '').split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean); return (ss.length ? ss : ['']).slice(0, 6).map((s) => ({ pais, s, u })); }).filter((f, i, a) => (f.pais || f.s) || a.length === 1).map((f) => ({ ...f, pais: f.pais || 'Fora do Brasil', s: f.s || 'plataforma não informada' })); // 09/12/2026: país e plataforma são opcionais
  if (!env.GITHUB_TOKEN) return json({ error: 'github', msg: 'Falta o segredo GITHUB_TOKEN no Cloudflare.' }, 500);
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  try {
    // 11/12/2026 (André): nome no Brasil (opcional), para filmes guardados com o título original
    const temNome = typeof b.nomeBr === 'string', nomeBr = temNome ? b.nomeBr.replace(/[<>"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    const r = await commitGitHub(env, (files) => {
      const out = { onde: conferirOnde(files.onde, titulo, pl, hoje, fora) };
      if (temNome) { let nb = {}; try { nb = JSON.parse(files.nomes || '{}'); } catch (e) {} const antes = nb[titulo] || ''; if (nomeBr) nb[titulo] = nomeBr; else delete nb[titulo]; if (antes !== nomeBr) out.nomes = JSON.stringify(nb, null, 2) + '\n'; }
      return { out };
    }, `Onde assistir: ${titulo} conferido pelo dono no Painel (${pl.length ? pl.map((p) => p.s).join(', ') : 'nenhuma plataforma no Brasil'}${fora.length ? '; fora: ' + fora.map((f) => f.pais + ' ' + f.s).join(', ') : ''}${nomeBr ? '; nome no Brasil: ' + nomeBr : ''})`, fetch, temNome ? ['onde', 'nomes'] : ['onde']);
    return json({ ok: true, sha: r.sha });
  } catch (e) { return json({ error: 'github', msg: String(e.message || e).slice(0, 200) }, 502); }
};
