import { json, getUser, isAdmin, db, mp } from '../../_lib.js';
// Painel do dono: cobranças mensais das assinaturas no cartão, com valor bruto e líquido.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const subs = ((await db(env, 'subscriptions?select=email,preapproval_id&preapproval_id=not.is.null')) || []).filter((s) => s.preapproval_id);
  const out = [];
  await Promise.all(subs.map(async (s) => {
    let list = [];
    try {
      const r = await mp(env, `/authorized_payments/search?preapproval_id=${encodeURIComponent(s.preapproval_id)}&limit=100`);
      list = (r && r.results) || [];
    } catch (e) { return; }
    await Promise.all(list.map(async (a) => {
      if (a.status === 'scheduled') return; // cobrança futura, ainda não aconteceu
      const pay = a.payment || {};
      const o = {
        id: pay.id || a.id,
        email: s.email,
        amount: Number(a.transaction_amount || 0),
        status: pay.status || (a.status === 'processed' ? 'approved' : a.status === 'cancelled' ? 'cancelled' : 'pending'),
        date: a.debit_date || a.date_created,
      };
      if (pay.id) {
        try {
          const p = await mp(env, `/v1/payments/${pay.id}`);
          o.status = p.status || o.status;
          o.amount = Number(p.transaction_amount ?? o.amount);
          o.date = p.date_approved || p.date_created || o.date;
          const td = p.transaction_details || {};
          if (td.net_received_amount != null) o.net = td.net_received_amount;
          else if (Array.isArray(p.fee_details)) o.net = o.amount - p.fee_details.reduce((x, f) => x + Number(f.amount || 0), 0);
        } catch (e) {}
      }
      out.push(o);
    }));
  }));
  out.sort((a, b) => new Date(b.date) - new Date(a.date));
  return json(out);
};
