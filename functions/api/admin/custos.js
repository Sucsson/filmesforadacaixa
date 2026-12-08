import { json, getUser, isAdmin, db } from '../../_lib.js';
import { SOURCES } from '../../_metricas.js';
// Painel do dono: custos de marketing (para o CAC). POST { month: 'AAAA-MM', channel, amount, note } · DELETE ?id=
// Os canais são as mesmas origens do site (instagram, google…), para o CAC por canal bater com a origem de quem assinou.
const CANAIS = SOURCES.filter((s) => s !== 'direto');
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const b = await request.json().catch(() => ({}));
  const m = String(b.month || '');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) return json({ error: 'mes', msg: 'Escolha o mês.' }, 400);
  const v = Math.round(Number(String(b.amount ?? '').replace(',', '.')) * 100) / 100;
  if (!(v > 0) || v > 1e6) return json({ error: 'valor', msg: 'Digite um valor maior que zero.' }, 400);
  const ch = CANAIS.includes(b.channel) ? b.channel : 'outro';
  try {
    await db(env, 'mkt_costs', { method: 'POST', prefer: 'return=minimal', body: [{ month: m + '-01', channel: ch, amount: v, note: String(b.note || '').trim().slice(0, 140) || null, created_by: user.email }] });
    return json({ ok: true });
  } catch (e) { return json({ error: 'db', msg: 'Rode o etapa9.sql no Supabase para lançar custos.' }, 503); }
};
export const onRequestDelete = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const id = new URL(request.url).searchParams.get('id');
  if (!/^\d+$/.test(id || '')) return json({ error: 'id' }, 400);
  await db(env, `mkt_costs?id=eq.${id}`, { method: 'DELETE', prefer: 'return=minimal' }).catch(() => {});
  return json({ ok: true });
};
