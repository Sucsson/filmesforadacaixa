import { json, getUser, getSub, subActive, isAdmin, db, rpc } from '../_lib.js';
import { DESAFIO, desafioAtivo, semGabarito, corrigir, placar, respostasDe } from '../_desafio.js';
// Desafio do mês (site). GET: desafio no ar (sem gabarito), se a pessoa participa, quizzes feitos e placar.
// POST { acao: 'participar' } | { acao: 'quiz', film, respostas: [i,i,i,i,i] }. Só assinantes.
const E = encodeURIComponent;
async function quem(request, env) {
  const user = await getUser(request, env); if (!user) return { err: json({ error: 'login' }, 401) };
  const admin = isAdmin(user, env), sub = admin ? null : await getSub(env, user.email).catch(() => null);
  if (!admin && !subActive(sub)) return { err: json({ error: 'assinante', msg: 'O Desafio do mês é para assinantes.' }, 403) };
  return { email: user.email.toLowerCase(), admin };
}
async function nicksDe(env) { // apelidos públicos (quem foi banido não aparece no placar)
  const rows = await db(env, 'profiles?select=email,nick,banned').catch(() => []);
  return Object.fromEntries((rows || []).filter((r) => !r.banned).map((r) => [r.email, r.nick]));
}
export const onRequestGet = async ({ request, env }) => {
  const q = await quem(request, env); if (q.err) return q.err;
  const d = await desafioAtivo(env); if (!d) return json({ desafio: null });
  const [part, resps] = await Promise.all([db(env, `desafio_part?desafio_id=eq.${E(d.id)}&select=email&limit=5000`).catch(() => []), respostasDe(env, d.id).catch(() => [])]);
  const P = placar(resps, await nicksDe(env));
  const eu = P.findIndex((x) => x.email === q.email);
  const feitos = Object.fromEntries((resps || []).filter((r) => r.email === q.email).map((r) => [r.film, { acertos: r.acertos, erros: r.erros, creditos: r.creditos }]));
  return json({ desafio: semGabarito(d), participando: (part || []).some((p) => p.email === q.email), participantes: (part || []).length, feitos,
    placar: P.filter((x) => x.nick).slice(0, 10).map(({ nick, pontos, acertos, filmes }) => ({ nick, pontos, acertos, filmes })),
    meu: eu >= 0 ? { pos: eu + 1, pontos: P[eu].pontos } : null, regras: { hit: DESAFIO.HIT, miss: DESAFIO.MISS } }, 200, { 'cache-control': 'no-store' });
};
export const onRequestPost = async ({ request, env }) => {
  const q = await quem(request, env); if (q.err) return q.err;
  const b = await request.json().catch(() => ({}));
  const d = await desafioAtivo(env); if (!d) return json({ error: 'sem_desafio', msg: 'Nenhum desafio no ar agora.' }, 404);
  if (b.acao === 'participar') {
    await db(env, 'desafio_part?on_conflict=desafio_id,email', { method: 'POST', body: [{ desafio_id: d.id, email: q.email }], prefer: 'resolution=ignore-duplicates,return=minimal' });
    db(env, 'events', { method: 'POST', body: [{ kind: 'desafio_part', level: 'info', detail: d.id }] }).catch(() => {});
    return json({ ok: true });
  }
  if (b.acao === 'quiz') {
    const film = String(b.film || ''); if (!(d.filmes || []).includes(film)) return json({ error: 'filme' }, 400);
    const part = await db(env, `desafio_part?desafio_id=eq.${E(d.id)}&email=eq.${E(q.email)}&select=email`).catch(() => []);
    if (!part || !part.length) return json({ error: 'participar', msg: 'Toque em "Quero participar" antes do quiz.' }, 409);
    const P = (d.perguntas || {})[film] || []; if (P.length !== DESAFIO.PERGUNTAS) return json({ error: 'perguntas' }, 409);
    const R = (Array.isArray(b.respostas) ? b.respostas : []).slice(0, P.length).map((x) => (Number.isInteger(x) && x >= 0 && x < 4 ? x : null));
    const c = corrigir(P, R);
    const r = await rpc(env, 'desafio_quiz', { p_desafio: d.id, p_email: q.email, p_film: film, p_acertos: c.acertos, p_erros: c.erros, p_respostas: R });
    if (r == null) return json({ error: 'feito', msg: 'Você já fez o quiz deste filme.' }, 409);
    return json({ ok: true, ...c, creditos: r.creditos, saldo: r.saldo });
  }
  return json({ error: 'acao' }, 400);
};
