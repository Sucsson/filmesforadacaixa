// Leitura dos dados do Painel de negócio (Fase 3): usado por /api/admin/negocio e /api/admin/assinante.
import { isAdminEmail, adminEmails, db, rpc, lower } from './_lib.js';
import { base, spDate, DAY } from './_negocio.js';
const all = async (env, path) => { // pagina de 1.000 em 1.000 (limite do Supabase)
  const out = [];
  for (let off = 0; off < 50000; off += 1000) {
    const rows = await db(env, `${path}${path.includes('?') ? '&' : '?'}limit=1000&offset=${off}`);
    out.push(...(rows || [])); if (!rows || rows.length < 1000) break;
  }
  return out;
};
export async function authUsers(env) {
  const users = [];
  for (let page = 1; page <= 20; page++) {
    const r = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers: { apikey: env.SUPABASE_SERVICE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}` } });
    if (!r.ok) throw new Error('auth ' + r.status);
    const list = (await r.json()).users || []; users.push(...list); if (list.length < 1000) break;
  }
  return users;
}
export const ownerSkip = (env) => [...new Set(adminEmails(env).flatMap((e) => [e, e.replace(/^([^@+]*)(\+[^@]*)?@(gmail|googlemail)\.com$/, (m, u) => u.replace(/\./g, '') + '@gmail.com')]))];
// Lê tudo o que os cálculos precisam. missing = tabelas que ainda não existem (SQL não rodado).
export async function loadBase(env, now = Date.now()) {
  const missing = [];
  const safe = (k, p) => p.catch(() => { missing.push(k); return []; });
  const skip = ownerSkip(env);
  const own = (e) => isAdminEmail(e, env) || skip.includes(lower(e));
  const since = spDate(now - 400 * DAY);
  const [users, subs, hist, pays, courts, origins, picks, costs, active, marcas] = await Promise.all([
    authUsers(env).catch(() => { missing.push('auth'); return []; }),
    safe('subscriptions', all(env, 'subscriptions?select=email,status,until,preapproval_id,note,updated_at')),
    safe('sub_history', all(env, 'sub_history?select=email,status_from,status_to,until_to,preapproval_id,source,reason,actor,created_at&order=created_at.asc')),
    safe('payments', all(env, 'payments?select=*&order=date_created.asc')),
    safe('courtesies', all(env, 'courtesies?select=*&order=granted_at.asc')),
    safe('user_origin', all(env, 'user_origin?select=*')),
    safe('free_picks', all(env, 'free_picks?select=email,source,created_at')),
    safe('mkt_costs', all(env, 'mkt_costs?select=*&order=month.desc')),
    rpc(env, 'fdc_ativos', { p_since: since, p_skip: skip }).catch(() => { missing.push('fdc_ativos'); return {}; }),
    // 11/12/2026 (Ciclo 3): tela da assinatura aberta e uso de assinante, por conta (eventos com e-mail)
    all(env, `metrics?select=email,kind,created_at&kind=in.(assinar,uso)&email=not.is.null&day=gte.${since}&order=created_at.asc`).catch(() => []),
  ]);
  const ok = (r) => !own(r.email);
  const B = base({ now, users: users.filter((u) => u.email && ok(u)), subs: subs.filter(ok), hist: hist.filter(ok),
    pays: pays.filter((p) => !p.email || ok(p)), courts: courts.filter(ok), origins: origins.filter(ok), picks: picks.filter(ok), costs, active, marcas: marcas.filter(ok) });
  // pagamento cujo e-mail é do dono (pela assinatura) fica de fora
  B.P = B.P.filter((p) => !own(p.email));
  for (const e of Object.keys(B.first)) if (own(e)) delete B.first[e];
  return { B, missing, skip, costs };
}
