import { json, db, adminEmails } from '../_lib.js';
// Saúde do site, usada pela conferência diária automática. Pública, mas sem dados pessoais:
// só contagens, tipos de erro e mensagens com e-mails apagados.
const mask = (t) => String(t || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[e-mail]').slice(0, 300);
export const onRequestGet = async ({ env }) => {
  const out = {
    at: new Date().toISOString(),
    config: { supabase: !!env.SUPABASE_URL, mercadopago: !!env.MP_ACCESS_TOKEN, resend: !!env.RESEND_API_KEY, chat: !!env.ANTHROPIC_API_KEY, rodarSql: !!env.SUPABASE_ACCESS_TOKEN,
      // e-mails de dono configurados (mascarados: só a 1ª letra e o domínio), para conferir sem expor
      admins: adminEmails(env).map((e) => e[0] + '***' + e.slice(e.indexOf('@')) + (e.split('@')[0].includes('.') ? ' (com ponto)' : ' (sem ponto)')) },
    db: false, errors24h: [], events24h: {},
  };
  try {
    const since = new Date(Date.now() - 864e5).toISOString();
    const rows = (await db(env, `events?created_at=gte.${since}&select=kind,level,detail,created_at&order=created_at.desc&limit=500`)) || [];
    out.db = true;
    for (const r of rows) {
      out.events24h[r.kind] = (out.events24h[r.kind] || 0) + 1;
      if (r.level === 'erro') {
        let e = out.errors24h.find((x) => x.kind === r.kind);
        if (!e) out.errors24h.push((e = { kind: r.kind, count: 0, last: r.created_at, sample: mask(r.detail) }));
        e.count++;
      }
    }
  } catch (e) { out.dbError = mask(e.message || e); }
  // Tabelas que o código precisa (só diz se existem).
  out.tables = {};
  for (const t of ['sub_claims', 'chat_messages', 'chat_feedback']) out.tables[t] = await db(env, `${t}?select=created_at&limit=0`).then(() => true, () => false);
  out.ok = out.db && !out.errors24h.length;
  return json(out);
};
