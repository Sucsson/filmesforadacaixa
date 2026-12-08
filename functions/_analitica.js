// Estrutura analítica (painel de inteligência, Fase 2 — 08/12/2026). Tabelas em supabase/etapa8.sql.
// Tudo aqui é "melhor esforço": se a tabela ainda não existe (SQL não rodado) ou o banco falha,
// a coleta é pulada em silêncio e o site segue funcionando igual.
import { db } from './_lib.js';
import { spDay, validSid, SOURCES, DEVICES } from './_metricas.js';

const quiet = (p) => Promise.resolve(p).catch((e) => { console.log('analitica', String(e && e.message || e).slice(0, 200)); return null; });

// ---------- origem da conta ----------
// Liga a origem da 1ª visita do navegador (tabela visitors) à conta. A primeira ligação vale para sempre.
// attr: a origem mandada pelo navegador (já limpa por cleanAttr), usada se o navegador ainda não tem linha em visitors.
export async function linkOrigin(env, email, sid, attr, via) {
  if (!email || !validSid(sid)) return false;
  let v = null;
  const rows = await quiet(db(env, `visitors?sid=eq.${encodeURIComponent(sid)}&select=*`));
  if (rows && rows[0]) v = rows[0];
  else if (attr) { v = attr; await quiet(db(env, 'visitors?on_conflict=sid', { method: 'POST', body: [attr], prefer: 'resolution=ignore-duplicates,return=minimal' })); }
  if (!v) return false;
  const row = { email: String(email).toLowerCase(), sid, via, linked_at: new Date().toISOString() };
  for (const k of ['src', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'referrer', 'landing', 'dev', 'first_day']) row[k] = v[k] ?? null;
  return (await quiet(db(env, 'user_origin?on_conflict=email', { method: 'POST', body: [row], prefer: 'resolution=ignore-duplicates,return=minimal' }))) !== null;
}

// Evento de uso gravado pelo servidor (ex.: checkout aberto). Mesma tabela e mesma regra de 1 por navegador por dia.
export async function serverEvent(env, { sid, kind, step = 0, src, dev, ref = '' }) {
  if (!validSid(sid)) return false;
  const row = { sid, kind, step, day: spDay(), src: SOURCES.includes(src) ? src : 'direto', ref, ...(DEVICES.includes(dev) ? { dev } : {}) };
  return (await quiet(db(env, 'metrics?on_conflict=sid,kind,step,day,ref', { method: 'POST', body: [row], prefer: 'resolution=ignore-duplicates,return=minimal' }))) !== null;
}

// ---------- cortesias ----------
export async function logCourtesy(env, { email, actor, reason, until, prev }) {
  return (await quiet(db(env, 'courtesies', { method: 'POST', body: [{
    email: String(email).toLowerCase(), granted_by: actor || null, reason: reason || null,
    until: until || null, prev_status: prev ? prev.status || null : null,
  }], prefer: 'return=minimal' }))) !== null;
}

// ---------- pagamentos (cópia local do Mercado Pago) ----------
export const subIdOf = (p) => (p.metadata && (p.metadata.preapproval_id || p.metadata.preapprovalId))
  || p.preapproval_id
  || (p.point_of_interaction && p.point_of_interaction.transaction_data && p.point_of_interaction.transaction_data.subscription_id)
  || null;
export const netOf = (p) => {
  const td = p.transaction_details || {};
  if (td.net_received_amount != null) return Number(td.net_received_amount);
  if (Array.isArray(p.fee_details)) return Number(p.transaction_amount || 0) - p.fee_details.reduce((x, f) => x + Number(f.amount || 0), 0);
  return null;
};
const feeOf = (p) => Array.isArray(p.fee_details) && p.fee_details.length ? p.fee_details.reduce((x, f) => x + Number(f.amount || 0), 0) : null;
const r2 = (v) => (v == null || isNaN(v) ? null : Math.round(Number(v) * 100) / 100);
// Pagamento do Mercado Pago (/v1/payments) -> linha da tabela payments.
export function paymentRow(p, { email, kind, isSub } = {}) {
  const pre = subIdOf(p);
  const k = kind || (p.payment_method_id === 'pix' ? 'pix' : (isSub ? isSub(p) : !!pre) ? 'assinatura' : 'outro');
  return {
    id: String(p.id), kind: k,
    email: (() => { const e = email || (p.payer && p.payer.email); return e ? String(e).toLowerCase() : null; })(),
    preapproval_id: pre, status: p.status || null, status_detail: p.status_detail || null, method: p.payment_method_id || null,
    amount: r2(p.transaction_amount) || 0, fee: r2(feeOf(p)), net: r2(netOf(p)), refunded: r2(p.transaction_amount_refunded) || 0,
    date_created: p.date_created || null, date_approved: p.date_approved || null, date_updated: p.date_last_updated || null,
    synced_at: new Date().toISOString(),
  };
}
// Grava (ou atualiza) pelo id do pagamento: repetir o mesmo pagamento nunca duplica.
export async function savePayments(env, rows) {
  const ok = (rows || []).filter((r) => r && r.id);
  if (!ok.length) return 0;
  let n = 0;
  for (let i = 0; i < ok.length; i += 200) {
    const part = ok.slice(i, i + 200);
    if ((await quiet(db(env, 'payments?on_conflict=id', { method: 'POST', body: part, prefer: 'resolution=merge-duplicates,return=minimal' }))) !== null) n += part.length;
  }
  return n;
}
