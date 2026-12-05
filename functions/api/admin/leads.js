import { json, getUser, isAdmin, db, lower } from '../../_lib.js';
// Painel do dono: todos os e-mails cadastrados no site (leads), com a situação de cada um.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const users = [];
  for (let page = 1; page <= 20; page++) {
    const r = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers: { apikey: env.SUPABASE_SERVICE_KEY } });
    if (!r.ok) return json({ error: 'auth', status: r.status }, 502);
    const j = await r.json();
    const list = j.users || [];
    users.push(...list);
    if (list.length < 1000) break;
  }
  const safe = (p) => db(env, p).catch(() => []);
  const [subs, spins, credits, chat, pix] = await Promise.all([
    safe('subscriptions?select=email,status,until'),
    safe('free_spins?select=email,welcome_left,last_free_week'),
    safe('credits?select=email,balance'),
    safe('chat_credits?select=email,balance'),
    safe('pix_orders?select=email,amount,credited,status'),
  ]);
  const by = (rows) => Object.fromEntries((rows || []).map((r) => [lower(r.email), r]));
  const S = by(subs), F = by(spins), C = by(credits), H = by(chat), P = {};
  for (const o of pix || []) if (o.credited || o.status === 'approved') { const e = lower(o.email); (P[e] = P[e] || { n: 0, total: 0 }); P[e].n++; P[e].total += Number(o.amount || 0); }
  const now = Date.now();
  const dev = lower(env.ADMIN_EMAIL); // a conta do dono/desenvolvedor não entra na lista
  const out = users.filter((u) => u.email && lower(u.email) !== dev).map((u) => {
    const e = lower(u.email), s = S[e];
    return {
      email: e,
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at || null,
      confirmed: !!(u.email_confirmed_at || u.confirmed_at),
      sub: s ? { status: s.status, active: !!(s.until && new Date(s.until) > now), until: s.until } : null,
      used: F[e] ? 3 - F[e].welcome_left : 0,
      credits: C[e] ? C[e].balance : 0,
      chat: H[e] ? H[e].balance : 0,
      pix: P[e] || { n: 0, total: 0 },
    };
  }).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return json(out);
};
