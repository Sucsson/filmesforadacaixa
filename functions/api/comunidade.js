import CATALOG from '../_catalog.js';
import { aceitouRegras } from '../_nome.js';
import { rewardDiscussions } from '../_creditos.js';
import CUR from '../_curadoria.js';
import { json, getUser, db, rpc, canSeeCatalog, isAdmin, filmCard, notify } from '../_lib.js';
import { CONVERSA, CFG, RULES, validNick, validBody, validTitle, normText, topFilms, commented, relevant, workRank, RANK_KINDS, mesInicio } from '../_comunidade.js';

// Comunidade PCF: só para assinantes (e o dono). A conta grátis vê apenas a vitrine bloqueada do site;
// aqui o servidor recusa qualquer leitura ou escrita de quem não assina.
// GET                -> página inicial da comunidade (resenhas recentes, destaques e rankings com dados reais)
// GET ?film=título   -> página do filme (resenhas, respostas e discussão); também o painel aberto embaixo do card do catálogo
// GET ?counts=1      -> { counts: { título: { r: resenhas, d: discussões } } } para o selo dos cards
// GET ?autor=apelido -> resenhas de uma pessoa
// GET ?forum=1[&film=título] -> "Discussões e pontos de vista": tópicos do fórum, os mais movimentados primeiro
// GET ?topic=id      -> um tópico com as respostas
// POST { action: 'nick' | 'post' | 'edit' | 'delete' | 'hype' | 'report', ... }
//   post: kind 'review' (resenha de um filme), 'topic' (abre discussão: título, texto, filme opcional)
//         ou 'comment' (resposta a uma resenha ou a um tópico, com parent)
// O e-mail de ninguém sai daqui: os outros só veem o apelido.

const TITLES = new Set(CATALOG.map((d) => d[0]));
const cur = (t) => CUR[t] || ['', 'E', '', '', ''];
const filmOf = (t) => { const d = CATALOG.find((x) => x[0] === t); return d ? filmCard(d, cur(t)) : null; };
const enc = encodeURIComponent;
const COLS = 'id,email,film,kind,parent_id,title,body,spoiler,status,hypes,created_at,edited_at';

// Tópicos do fórum com o número de respostas e a última movimentação (os mais movimentados primeiro).
function topicList(topics, all, me, hyped, nicks) {
  const last = {}, count = {};
  for (const p of all) if (p.parent_id) { count[p.parent_id] = (count[p.parent_id] || 0) + 1; if (!last[p.parent_id] || p.created_at > last[p.parent_id]) last[p.parent_id] = p.created_at; }
  return topics.filter((t) => t.kind === 'topic')
    .map((t) => ({ ...pub(t, me, hyped, nicks, count[t.id] || 0), body: t.body.slice(0, 220), last: last[t.id] || t.created_at }))
    .sort((a, b) => (b.last > a.last ? 1 : b.last < a.last ? -1 : 0));
}

async function guard(request, env) {
  const user = await getUser(request, env);
  if (!user) return { err: json({ error: 'login' }, 401) };
  if (!(await canSeeCatalog(user, env))) return { err: json({ error: 'assinatura' }, 403) };
  return { user };
}
async function profiles(env) {
  const rows = (await db(env, 'profiles?select=email,nick,banned,rules_at')) || [];
  return { nicks: Object.fromEntries(rows.map((r) => [r.email, r.nick])), banned: new Set(rows.filter((r) => r.banned).map((r) => r.email)), regras: new Set(rows.filter((r) => aceitouRegras(r.rules_at)).map((r) => r.email)) };
}
// Publicação no formato público (sem e-mail).
const pub = (p, me, hyped, nicks, replies = 0) => ({
  id: p.id, nick: nicks[p.email] || 'Membro', film: p.film || null, title: p.title || null, kind: p.kind, parent: p.parent_id || null,
  body: p.body, spoiler: !!p.spoiler, hypes: p.hypes || 0, at: p.created_at, edited: !!p.edited_at,
  mine: p.email === me, hyped: hyped.has(p.id), replies,
});

export const onRequestGet = async ({ request, env }) => {
  const g = await guard(request, env); if (g.err) return g.err;
  const me = g.user.email, q = new URL(request.url).searchParams;
  try {
    const { nicks, banned, regras } = await profiles(env);
    const hyped = new Set(((await db(env, `hypes?email=eq.${enc(me)}&select=post_id`)) || []).map((h) => h.post_id));
    const meInfo = { nick: nicks[me] || null, regras: regras.has(me), banned: banned.has(me), admin: isAdmin(g.user, env) };

    // Números de cada filme para os cards do catálogo: resenhas e discussões publicadas.
    if (q.get('counts')) {
      const rows = ((await db(env, `posts?status=eq.ok&kind=in.(${CONVERSA ? 'review,topic' : 'review'})&film=not.is.null&select=film,kind,email&limit=20000`)) || []).filter((p) => !banned.has(p.email));
      const counts = {};
      for (const p of rows) { const c = counts[p.film] || (counts[p.film] = { r: 0, d: 0 }); if (p.kind === 'review') c.r++; else if (CONVERSA && p.kind === 'topic') c.d++; }
      return json({ counts });
    }

    const film = q.get('film');
    if (film) {
      if (!TITLES.has(film)) return json({ error: 'filme' }, 404);
      const rows = ((await db(env, `posts?film=eq.${enc(film)}&status=eq.ok&select=${COLS}&order=created_at.asc&limit=1000`)) || []).filter((p) => !banned.has(p.email));
      const reviews = rows.filter((p) => p.kind === 'review').sort((a, b) => b.hypes - a.hypes || new Date(b.created_at) - new Date(a.created_at));
      const kids = (id) => CONVERSA ? rows.filter((p) => p.kind === 'comment' && p.parent_id === id) : [];
      return json({
        me: meInfo, rules: RULES, cfg: CFG, film: filmOf(film),
        reviews: reviews.map((r) => ({ ...pub(r, me, hyped, nicks, kids(r.id).length), answers: kids(r.id).map((c) => pub(c, me, hyped, nicks)) })),
        topics: CONVERSA ? topicList(rows, rows, me, hyped, nicks) : [],
        myReview: (reviews.find((r) => r.email === me) || {}).id || null,
      });
    }

    if (!CONVERSA && (q.get('forum') || q.get('topic'))) return json({ error: 'desligado', msg: 'As discussões não estão disponíveis.' }, 410);
    if (q.get('forum')) {
      const f = q.get('film');
      if (f && !TITLES.has(f)) return json({ error: 'filme' }, 404);
      const all = ((await db(env, `posts?status=eq.ok&select=${COLS}&order=created_at.desc&limit=3000`)) || []).filter((p) => !banned.has(p.email));
      const topics = all.filter((p) => p.kind === 'topic' && (!f || p.film === f));
      return json({ me: meInfo, rules: RULES, cfg: CFG, film: f || null, topics: topicList(topics, all, me, hyped, nicks).slice(0, 100) });
    }

    const topic = Number(q.get('topic'));
    if (topic) {
      const t = ((await db(env, `posts?id=eq.${topic}&kind=eq.topic&status=eq.ok&select=${COLS}`)) || [])[0];
      if (!t || banned.has(t.email)) return json({ error: 'topico' }, 404);
      const reps = ((await db(env, `posts?parent_id=eq.${topic}&status=eq.ok&select=${COLS}&order=created_at.asc&limit=1000`)) || []).filter((p) => !banned.has(p.email));
      return json({ me: meInfo, rules: RULES, cfg: CFG, topic: pub(t, me, hyped, nicks, reps.length), answers: reps.map((c) => pub(c, me, hyped, nicks)) });
    }

    const autor = q.get('autor');
    if (autor) {
      const email = Object.keys(nicks).find((e) => nicks[e].toLowerCase() === autor.trim().toLowerCase());
      if (!email || banned.has(email)) return json({ error: 'autor' }, 404);
      const rows = (await db(env, `posts?email=eq.${enc(email)}&kind=eq.review&status=eq.ok&select=${COLS}&order=created_at.desc&limit=200`)) || [];
      return json({ me: meInfo, nick: nicks[email], reviews: rows.map((r) => pub(r, me, hyped, nicks)), stats: { reviews: rows.length, hypes: rows.reduce((a, r) => a + (r.hypes || 0), 0), films: new Set(rows.map((r) => r.film)).size } });
    }

    // Página inicial: últimos 6 meses de participação.
    const since = new Date(Date.now() - 180 * 864e5).toISOString();
    const [all, hy, led] = await Promise.all([
      db(env, `posts?status=eq.ok&created_at=gte.${since}&select=${COLS}&order=created_at.desc&limit=3000`),
      db(env, `hypes?created_at=gte.${since}&select=post_id,email,created_at&limit=10000`),
      db(env, `credit_ledger?created_at=gte.${mesInicio()}&kind=in.(${RANK_KINDS.join(',')})&select=email,delta,kind,created_at&limit=20000`).catch(() => []),
    ]);
    const posts = (all || []).filter((p) => !banned.has(p.email) && (CONVERSA || p.kind === 'review'));
    const ids = new Set(posts.map((p) => p.id));
    const reps = {}; if (CONVERSA) for (const p of posts) if (p.parent_id) reps[p.parent_id] = (reps[p.parent_id] || 0) + 1;
    const mine = posts.filter((p) => p.email === me && p.kind === 'review');
    const P = (p) => pub(p, me, hyped, nicks, reps[p.id] || 0);
    const withFilm = (list) => list && list.map((x) => ({ ...x, info: filmOf(x.film) }));
    return json({
      me: { ...meInfo, reviews: mine.length, hypes: mine.reduce((a, p) => a + (p.hypes || 0), 0) },
      rules: RULES, cfg: CFG,
      recent: posts.filter((p) => p.kind === 'review').slice(0, 12).map(P),
      topics: CONVERSA ? topicList(posts.filter((p) => p.kind === 'topic'), posts, me, hyped, nicks).slice(0, 6) : [],
      relevant: (relevant(posts) || []).map(P),
      top: withFilm(topFilms(posts, (hy || []).filter((h) => ids.has(h.post_id)))),
      commented: withFilm(commented(posts)),
      ranking: workRank(led, nicks, banned),
      totals: { reviews: posts.filter((p) => p.kind === 'review').length, people: new Set(posts.map((p) => p.email)).size },
    });
  } catch (e) {
    console.log('comunidade', String(e).slice(0, 300));
    return json({ error: 'indisponivel' }, 503); // etapa2.sql ainda não rodado ou falha no banco
  }
};

export const onRequestPost = async ({ request, env }) => {
  const g = await guard(request, env); if (g.err) return g.err;
  const me = g.user.email;
  let b = {}; try { b = await request.json(); } catch (e) {}
  const now = new Date().toISOString();
  try {
    const prof = ((await db(env, `profiles?email=eq.${enc(me)}&select=nick,banned,rules_at`)) || [])[0];

    if (b.action === 'nick') {
      if (b.rules !== true) return json({ error: 'regras', msg: 'Para participar, aceite as regras de convivência.' }, 400);
      const v = validNick(b.nick); if (v.error) return json({ error: 'apelido', msg: v.error }, 400);
      const taken = ((await db(env, 'profiles?select=email,nick')) || []).find((r) => r.nick.toLowerCase() === v.nick.toLowerCase() && r.email !== me);
      if (taken) return json({ error: 'apelido', msg: 'Esse apelido já está em uso. Escolha outro.' }, 409);
      await db(env, 'profiles?on_conflict=email', { method: 'POST', body: [{ email: me, nick: v.nick, rules_at: now, updated_at: now }], prefer: 'resolution=merge-duplicates' });
      return json({ ok: true, nick: v.nick });
    }

    if (!prof) return json({ error: 'perfil', msg: 'Escolha seu nome de usuário antes de participar.' }, 400);
    if (!aceitouRegras(prof.rules_at)) return json({ error: 'regras', msg: 'Para participar, aceite as regras de convivência.' }, 400);
    if (prof.banned && b.action !== 'delete') return json({ error: 'suspenso', msg: 'Sua participação na comunidade está suspensa. Fale com contato@pipocacomfeijao.com.br.' }, 403);
    const id = Number(b.id);
    const getPost = async () => (Number.isInteger(id) && id > 0 ? ((await db(env, `posts?id=eq.${id}&select=${COLS}`)) || [])[0] : null);

    if (b.action === 'hype' || b.action === 'report') {
      const p = await getPost(); if (!p || p.status !== 'ok') return json({ error: 'post' }, 404);
      if (b.action === 'hype') {
        const r = await rpc(env, 'hype_toggle', { p_post: id, p_email: me });
        if (!r.ok) return json({ error: r.error, msg: r.error === 'proprio' ? 'Não dá para dar HYPAR na própria resenha.' : 'Não foi possível agora.' }, 400);
        return json(r);
      }
      const reason = String(b.reason || '').trim().slice(0, 300) || 'sem motivo';
      const r = await rpc(env, 'report_post', { p_post: id, p_email: me, p_reason: reason, p_limit: CFG.REPORT_LIMIT });
      if (!r.ok) return json({ error: r.error }, 400);
      if (r.hidden) await notify(env, 'comunidade_oculta', 'Publicação ocultada por denúncias', [`Uma publicação sobre "${p.film}" recebeu ${r.reports} denúncias e foi ocultada.`, 'Revise na seção Comunidade do Painel de Controle.']);
      return json({ ok: true });
    }

    if (b.action === 'delete') {
      const p = await getPost(); if (!p || p.email !== me || p.status === 'deleted' || p.status === 'removed') return json({ error: 'post' }, 404);
      await db(env, `posts?id=eq.${id}`, { method: 'PATCH', body: { status: 'deleted', body: '', edited_at: now } });
      return json({ ok: true });
    }

    // Publicar e editar: limites contra spam.
    const kind = b.action === 'edit' ? null : ['review', 'topic'].includes(b.kind) ? b.kind : 'comment';
    const recent = (await db(env, `posts?email=eq.${enc(me)}&created_at=gte.${new Date(Date.now() - 30 * 864e5).toISOString()}&select=id,body,created_at&order=created_at.desc&limit=500`)) || [];

    if (b.action === 'edit') {
      const p = await getPost(); if (!p || p.email !== me || p.status !== 'ok') return json({ error: 'post' }, 404);
      const v = validBody(p.kind, b.body); if (v.error) return json({ error: 'texto', msg: v.error }, 400);
      let title = {};
      if (p.kind === 'topic') { const tv = validTitle(b.title); if (tv.error) return json({ error: 'titulo', msg: tv.error }, 400); title = { title: tv.title }; }
      await db(env, `posts?id=eq.${id}`, { method: 'PATCH', body: { body: v.body, spoiler: !!b.spoiler, edited_at: now, ...title } });
      return json({ ok: true });
    }
    if (b.action !== 'post') return json({ error: 'acao' }, 400);
    if (!CONVERSA && kind !== 'review') return json({ error: 'desligado', msg: 'Por enquanto, a comunidade recebe só resenhas.' }, 410);
    // Resenha: sempre de um filme do catálogo. Discussão: filme opcional. Resposta: herda do que está respondendo.
    if (kind === 'review' && !TITLES.has(b.film)) return json({ error: 'filme', msg: 'Escolha um filme do catálogo.' }, 400);
    if (kind === 'topic' && b.film && !TITLES.has(b.film)) return json({ error: 'filme', msg: 'Escolha um filme do catálogo (ou deixe em branco).' }, 400);
    const v = validBody(kind, b.body); if (v.error) return json({ error: 'texto', msg: v.error }, 400);
    let title = null;
    if (kind === 'topic') { const tv = validTitle(b.title); if (tv.error) return json({ error: 'titulo', msg: tv.error }, 400); title = tv.title; }
    const lastHour = recent.filter((p) => Date.now() - new Date(p.created_at).getTime() < 3600e3);
    if (lastHour.length >= CFG.PER_HOUR) return json({ error: 'limite', msg: 'Você publicou bastante na última hora. Volte daqui a pouco.' }, 429);
    if (recent[0] && Date.now() - new Date(recent[0].created_at).getTime() < CFG.GAP_SECONDS * 1000) return json({ error: 'limite', msg: 'Espere alguns segundos antes de publicar de novo.' }, 429);
    if (recent.some((p) => p.body && normText(p.body) === normText(v.body))) return json({ error: 'repetido', msg: 'Você já publicou este mesmo texto.' }, 409);
    let parent = null, parentRow = null, film = kind === 'comment' ? null : b.film || null;
    if (kind === 'comment') { // toda resposta é a uma resenha ou a um tópico do fórum
      const pp = b.parent ? ((await db(env, `posts?id=eq.${Number(b.parent)}&select=${COLS}`)) || [])[0] : null;
      if (!pp || !['review', 'topic'].includes(pp.kind) || pp.status !== 'ok') return json({ error: 'resposta' }, 400);
      parent = pp.id; film = pp.film || null; parentRow = pp;
    }
    if (kind === 'review') {
      const ex = ((await db(env, `posts?email=eq.${enc(me)}&film=eq.${enc(b.film)}&kind=eq.review&select=id,status`)) || []).find((p) => p.status === 'ok' || p.status === 'hidden');
      if (ex) return json({ error: 'ja_resenhou', id: ex.id, msg: 'Você já tem uma resenha deste filme. Edite a sua.' }, 409);
    }
    const row = ((await db(env, 'posts', { method: 'POST', body: [{ email: me, film, kind, parent_id: parent, ...(title ? { title } : {}), body: v.body, spoiler: !!b.spoiler }], prefer: 'return=representation' })) || [])[0];
    // Comentário numa discussão: se ela chegou a 3 pessoas diferentes comentando, quem abriu ganha os créditos (uma vez por discussão)
    if (kind === 'comment' && parentRow && parentRow.kind === 'topic' && parentRow.email !== me) await rewardDiscussions(env, parentRow.email, parentRow.id).catch(() => {});
    return json({ ok: true, id: row && row.id });
  } catch (e) {
    console.log('comunidade post', String(e).slice(0, 300));
    return json({ error: 'indisponivel', msg: 'Não consegui salvar agora. Tente de novo em instantes.' }, 503);
  }
};
