import { json, getUser, isAdmin, db } from '../../_lib.js';
// Moderação da comunidade (só o dono).
// GET: publicações denunciadas ou ocultadas, contas suspensas e números gerais.
// POST { action: 'hide' | 'restore' | 'remove', id } ou { action: 'ban' | 'unban', nick }.
const enc = encodeURIComponent;

export const onRequestGet = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  try {
    const [flag, hidden, reps, profs, all] = await Promise.all([
      db(env, 'posts?reports=gt.0&status=eq.ok&select=*&order=created_at.desc&limit=200'),
      db(env, 'posts?status=eq.hidden&select=*&order=created_at.desc&limit=200'),
      db(env, 'reports?resolved=eq.false&select=post_id,reason,created_at&limit=2000'),
      db(env, 'profiles?select=email,nick,banned,created_at'),
      db(env, 'posts?select=kind,status,email,hypes&limit=20000'),
    ]);
    const nick = Object.fromEntries((profs || []).map((p) => [p.email, p.nick]));
    const why = {}; for (const r of reps || []) (why[r.post_id] = why[r.post_id] || []).push(r.reason);
    const map = (p) => ({ id: p.id, email: p.email, nick: nick[p.email] || '?', film: p.film || '', title: p.title || '', kind: p.kind, body: p.body, spoiler: p.spoiler, status: p.status, reports: p.reports, reasons: why[p.id] || [], at: p.created_at });
    const ok = (all || []).filter((p) => p.status === 'ok');
    return json({
      queue: [...(hidden || []), ...(flag || [])].map(map),
      banned: (profs || []).filter((p) => p.banned).map((p) => ({ nick: p.nick, email: p.email })),
      totals: { members: (profs || []).length, reviews: ok.filter((p) => p.kind === 'review').length, comments: ok.filter((p) => p.kind === 'comment').length, topics: ok.filter((p) => p.kind === 'topic').length, authors: new Set(ok.map((p) => p.email)).size, hypes: ok.reduce((a, p) => a + (p.hypes || 0), 0) },
    });
  } catch (e) { return json({ missing: true, error: String(e.message || e).slice(0, 200) }, 200); }
};

export const onRequestPost = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  let b = {}; try { b = await request.json(); } catch (e) {}
  const id = Number(b.id);
  if (['hide', 'restore', 'remove'].includes(b.action)) {
    if (!Number.isInteger(id) || id <= 0) return json({ error: 'id' }, 400);
    const status = b.action === 'hide' ? 'hidden' : b.action === 'restore' ? 'ok' : 'removed';
    // Restaurar ou remover encerra as denúncias (zera a contagem para não ocultar de novo na próxima).
    await db(env, `posts?id=eq.${id}`, { method: 'PATCH', body: { status, ...(b.action === 'hide' ? {} : { reports: 0 }) } });
    if (b.action !== 'hide') await db(env, `reports?post_id=eq.${id}`, { method: 'PATCH', body: { resolved: true } });
    return json({ ok: true });
  }
  if (b.action === 'ban' || b.action === 'unban') {
    const rows = ((await db(env, 'profiles?select=email,nick')) || []).filter((p) => p.nick.toLowerCase() === String(b.nick || '').trim().toLowerCase());
    if (!rows.length) return json({ error: 'apelido' }, 404);
    await db(env, `profiles?email=eq.${enc(rows[0].email)}`, { method: 'PATCH', body: { banned: b.action === 'ban', updated_at: new Date().toISOString() } });
    return json({ ok: true });
  }
  return json({ error: 'acao' }, 400);
};
