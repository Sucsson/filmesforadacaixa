import CATALOG from '../_catalog.js';
import CUR from '../_curadoria.js';
import { json, getUser, db, canSeeCatalog, pickStatus, usePick, filmCard } from '../_lib.js';
import { validAnswers, choose, score } from '../_trilha.js';
import { grauPublico } from '../_grau.js';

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
const ticket = (d, why, picks, extra = {}) => json({ film: { ...filmCard(d, cur(d[0])), fe: grauPublico(d[0]) }, why, picks, ...extra });

export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const picks = await pickStatus(env, user.email);
  const d = picks.trilha_title && byTitle(picks.trilha_title);
  if (!d) return json({ film: null, picks });
  const ans = await savedAnswers(env, user.email);
  return ticket(d, ans ? score(d, ans).why : [], picks);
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
  if (await canSeeCatalog(user, env)) { const c = choose(ans); return ticket(c.d, c.why, await pickStatus(env, user.email), { full: true }); }

  let picks = await pickStatus(env, user.email);
  if (!picks.ready) return json({ error: 'indisponivel' }, 503);
  if (picks.trilha_done) { // já revelou: devolve o mesmo ingresso, sem gastar nada
    const d = byTitle(picks.trilha_title);
    if (d) return ticket(d, score(d, ans).why, picks, { again: true });
  }
  if (!picks.trilha_left) return json({ error: 'sem indicações', picks }, 402);

  const c = choose(ans);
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
