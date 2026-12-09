import { json, getUser, isAdmin, isAdminEmail, db, mp, lower, syncPreapproval, planoDoPreapproval, NOME_PLANO } from '../../_lib.js';
// Painel (09/12/2026): assinaturas criadas no Mercado Pago (conta do CNPJ e, na migração, a antiga), direto da fonte.
// Mostra também as que o aviso automático (webhook) não trouxe para o banco e as acerta na hora: assim nenhuma
// assinatura nova fica "invisível" no Painel. Só acerta quando é seguro (nunca troca uma assinatura ativa por outra).
const conta = (env) => (env.MP_ACCESS_TOKEN_ANTIGO ? [undefined, 'antiga'] : [undefined]);
async function buscar(env, c) {
  const out = [];
  for (let offset = 0; offset < 300; offset += 100) {
    const r = await mp(env, `/preapproval/search?limit=100&offset=${offset}`, { conta: c });
    const res = (r && r.results) || []; out.push(...res.map((p) => ({ ...p, _conta: c === 'antiga' ? 'antiga' : 'cnpj' })));
    if (res.length < 100) break;
  }
  return out;
}
export const onRequestGet = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  const errors = [], todas = [];
  await Promise.all(conta(env).map((c) => buscar(env, c).then((l) => todas.push(...l)).catch((e) => errors.push((c ? 'conta antiga' : 'conta CNPJ') + ': ' + String(e.message || e).slice(0, 160)))));
  const subs = (await db(env, 'subscriptions?select=email,preapproval_id,status,until').catch(() => [])) || [];
  const porEmail = Object.fromEntries(subs.map((s) => [s.email, s])), porPre = Object.fromEntries(subs.filter((s) => s.preapproval_id).map((s) => [s.preapproval_id, s]));
  const desde = Date.now() - 120 * 864e5;
  const lista = todas.filter((p) => Date.parse(p.date_created || 0) >= desde && !['pending'].includes(p.status) || p.status === 'authorized')
    .sort((a, b) => Date.parse(b.date_created || 0) - Date.parse(a.date_created || 0)).slice(0, 60);
  const acertadas = [];
  for (const p of lista) {
    const ref = lower(p.external_reference || ''), email = ref.includes('@') ? ref : (porPre[p.id] && porPre[p.id].email) || lower(p.payer_email || '');
    p._email = email; const s = porPre[p.id] || (email && porEmail[email]) || null;
    // No banco igual ao Mercado Pago: nada a fazer. Diferente e seguro: acerta (o que o webhook deveria ter feito).
    const igual = s && s.preapproval_id === p.id && s.status === p.status;
    const seguro = !s || s.preapproval_id === p.id || s.status !== 'authorized' || (p.status === 'authorized' && Date.parse(p.date_created || 0) > Date.parse((todas.find((x) => x.id === s.preapproval_id) || {}).date_created || 0));
    if (!igual && p.status === 'authorized' && seguro && !isAdminEmail(email, env)) {
      try { await syncPreapproval(env, p.id); acertadas.push(p.id); p._acertada = true; } catch (e) { errors.push('acertar ' + p.id + ': ' + String(e.message || e).slice(0, 120)); }
    }
    p._banco = igual || p._acertada ? 'ok' : s ? (s.preapproval_id === p.id ? 'status ' + s.status : 'outra assinatura no banco') : 'fora do banco';
  }
  if (acertadas.length) db(env, 'events', { method: 'POST', body: [{ kind: 'mp_sync_painel', level: 'warn', detail: acertadas.length + ' assinatura(s) acertada(s) pelo Painel (o aviso automático não chegou)' }] }).catch(() => {});
  return json({ acertadas: acertadas.length, errors, lista: lista.map((p) => { const pl = planoDoPreapproval(p);
    return { id: p.id, email: p._email, conta: p._conta, status: p.status, plano: NOME_PLANO[pl.plano], valor: pl.valor, criada: p.date_created, proxima: p.next_payment_date, banco: p._banco, acertada: !!p._acertada, dono: isAdminEmail(p._email, env) }; }) }, 200, { 'cache-control': 'no-store' });
};
