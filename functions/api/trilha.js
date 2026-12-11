import CATALOG from '../_catalog.js';
import CUR from '../_curadoria.js';
import { json, getUser, db, rpc, canSeeCatalog, pickStatus, usePick, filmCard } from '../_lib.js';
import { validAnswers, choose, choose3, score } from '../_trilha.js';
import { grauPublico } from '../_grau.js';
import TEC from '../_tecnica.js';
import { PESADO } from '../_pesado.js';
import FICHAS from '../_fichas.js';

// Trilha de 7 perguntas -> 1ª indicação grátis (ingresso).
// POST { answers: '7 letras' }: guarda as respostas, escolhe o filme e registra a indicação (uma única vez por pessoa).
// GET: devolve o ingresso já revelado (para mostrar de novo em outro aparelho).
const cur = (t) => CUR[t] || ['', 'E', '', '', ''];
const byTitle = (t) => CATALOG.find((d) => d[0] === t);

async function savedAnswers(env, email) {
  const rows = await db(env, `trail_answers?email=eq.${encodeURIComponent(email)}&select=answers`).catch(() => null);
  return rows && rows[0] ? validAnswers(rows[0].answers) : null;
}
// 10/12/2026 (André): o ingresso mostra também o selo do Grau de Feijão publicado (fe; 0 = ainda sem revisão, não aparece).
// 11/12/2026 (briefing do funil): direção (di, da ficha técnica) e a justificativa editorial da curadoria (cu). Nada inventado:
// sem ficha, sem direção; o texto editorial é o que já está escrito em _curadoria.js.
const direcao = (t) => ((TEC[t] || {}).di || '').trim();
// Justificativa: o texto editorial da curadoria quando existe; senão, a ficha do filme (clima + para quem é), escrita pela curadoria.
const cap = (t) => t ? t[0].toUpperCase() + t.slice(1) : '';
export function porQue(t) {
  const c = cur(t); if (c[4]) return c[4];
  const f = FICHAS[t] || {}; const cl = (f.cl || '').trim(), pq = (f.pq || '').trim();
  return [cl && cap(cl) + '.', pq && `Indicado para ${pq.replace(/^(quem|fãs)/i, (m) => m.toLowerCase())}.`].filter(Boolean).join(' ') || c[3] || '';
}
const card = (d) => { const c = cur(d[0]); return { ...filmCard(d, c), fe: grauPublico(d[0]), di: direcao(d[0]), cu: porQue(d[0]) }; };
const ticket = (d, why, picks, extra = {}) => json({ film: card(d), why, picks, ...extra });
// Vários ingressos (as 3 indicações da trilha). film/why continuam com o 1º, para telas antigas abertas.
const tickets = (list, picks, extra = {}) => json({ film: card(list[0].d), why: list[0].why, films: list.map((x) => ({ ...card(x.d), why: x.why })), picks, ...extra });
const OPTS = { pesado: PESADO, direcao };
// Títulos da trilha já gravados (o 1º é 'trilha'; os outros, conv_id 'trilha:2' e 'trilha:3').
async function trilhaTitles(env, email) {
  const rows = await db(env, `free_picks?email=eq.${encodeURIComponent(email)}&select=title,source,conv_id`).catch(() => null) || [];
  const t = rows.filter((r) => r.source === 'trilha').map((r) => r.title);
  return t.concat(rows.filter((r) => String(r.conv_id || '').startsWith('trilha:')).sort((a, b) => String(a.conv_id).localeCompare(String(b.conv_id))).map((r) => r.title));
}
const withWhy = (titles, ans) => titles.map(byTitle).filter(Boolean).map((d) => ({ d, why: ans ? score(d, ans).why : [] }));

export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const picks = await pickStatus(env, user.email);
  const d = picks.trilha_title && byTitle(picks.trilha_title);
  if (!d) return json({ film: null, picks });
  const ans = await savedAnswers(env, user.email);
  const list = withWhy(await trilhaTitles(env, user.email), ans);
  return list.length ? tickets(list, picks) : ticket(d, ans ? score(d, ans).why : [], picks);
};

export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const ans = validAnswers(body.answers);
  if (!ans) return json({ error: 'respostas' }, 400);

  // As respostas ficam guardadas (perfil de gostos), mesmo que a pessoa refaça a trilha depois.
  await db(env, 'trail_answers?on_conflict=email', {
    method: 'POST', body: [{ email: user.email, answers: ans, updated_at: new Date().toISOString() }], prefer: 'resolution=merge-duplicates',
  }).catch((e) => console.log('trail_answers', String(e).slice(0, 200)));

  // Assinante e dono: a trilha só indica, não mexe em contagem nenhuma.
  if (await canSeeCatalog(user, env)) return tickets(choose3(ans, Math.random, OPTS), await pickStatus(env, user.email), { full: true });

  let picks = await pickStatus(env, user.email);
  if (!picks.ready) return json({ error: 'indisponivel' }, 503);
  if (picks.trilha_done) { // já revelou: devolve os mesmos ingressos, sem gastar nada
    const list = withWhy(await trilhaTitles(env, user.email), ans);
    if (list.length) return tickets(list, picks, { again: true });
  }
  if (!picks.trilha_left) return json({ error: 'sem indicações', picks }, 402);

  // 11/12/2026: as 3 juntas (supabase/etapa18.sql). Até o SQL rodar, segue o jeito antigo (1 ingresso + 2 pelo chat).
  const tres = choose3(ans, Math.random, OPTS);
  let r3 = null;
  try { r3 = await rpc(env, 'use_trilha_picks', { p_email: user.email, p_titles: tres.map((x) => x.d[0]) }); }
  catch (e) { console.log('use_trilha_picks', String(e).slice(0, 200)); }
  if (r3 && r3.ok) {
    const list = r3.again ? withWhy(r3.titles || [], ans) : tres.slice(0, (r3.titles || []).length || 1);
    picks = await pickStatus(env, user.email);
    if (!r3.again) await db(env, 'events', { method: 'POST', body: [{ kind: 'trilha_indicacao', level: 'info', detail: user.email }] }).catch(() => {});
    return tickets(list, picks, r3.again ? { again: true } : {});
  }
  if (r3 && r3.ok === false) return json({ error: 'sem indicações', picks: await pickStatus(env, user.email) }, 402);

  const c = tres[0];
  let r;
  try { r = await usePick(env, user.email, 'trilha', c.d[0]); } catch (e) {
    console.log('use_free_pick', String(e).slice(0, 200)); return json({ error: 'indisponivel' }, 503); // nada foi gasto
  }
  if (!r || !r.ok) return json({ error: 'sem indicações', picks: await pickStatus(env, user.email) }, 402);
  const d = (r.again && byTitle(r.title)) || c.d;
  picks = await pickStatus(env, user.email);
  // Registro para as métricas do funil (sem e-mail para o dono, para não lotar a caixa de entrada).
  if (!r.again) await db(env, 'events', { method: 'POST', body: [{ kind: 'trilha_indicacao', level: 'info', detail: user.email }] }).catch(() => {});
  return ticket(d, d === c.d ? c.why : score(d, ans).why, picks, r.again ? { again: true } : {});
};
