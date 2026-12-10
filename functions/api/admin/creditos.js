import { json, getUser, isAdmin, isAdminEmail, db, rpc, lower } from '../../_lib.js';
import { REWARDS, LABELS, maskEmail } from '../../_creditos.js';
// Painel do dono: métricas da carteira de créditos e controle das indicações de amigos.
// GET: créditos concedidos por origem, consumidos, saldo somado, pessoas com saldo, custo da IA por crédito, indicações.
// POST { action: 'aprovar' | 'recusar', friend }: decide uma indicação pendente (aprovar concede os créditos).
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  try {
    const [led, bal, refs] = await Promise.all([
      db(env, 'credit_ledger?select=email,delta,kind,created_at&order=created_at.desc&limit=20000'),
      db(env, 'chat_credits?select=email,balance&balance=gt.0'),
      db(env, 'referrals?select=friend_email,referrer_email,status,reason,created_at,done_at&order=created_at.desc&limit=300'),
    ]);
    const L = (led || []).filter((r) => !isAdminEmail(r.email, env));
    const month = new Date(Date.now() - 30 * 864e5).toISOString();
    const by = {}, byM = {};
    for (const r of L) { if (r.delta > 0 && r.kind !== 'estorno') { by[r.kind] = (by[r.kind] || 0) + r.delta; if (r.created_at >= month) byM[r.kind] = (byM[r.kind] || 0) + r.delta; } }
    const spent = (rows) => -rows.filter((r) => r.delta < 0).reduce((a, r) => a + r.delta, 0) - rows.filter((r) => r.kind === 'estorno').reduce((a, r) => a + r.delta, 0);
    const B = (bal || []).filter((r) => !isAdminEmail(r.email, env));
    return json({
      rewards: REWARDS, labels: LABELS,
      granted: by, grantedMonth: byM,
      spent: Math.max(0, spent(L)), spentMonth: Math.max(0, spent(L.filter((r) => r.created_at >= month))),
      balance: B.reduce((a, r) => a + r.balance, 0), holders: B.length,
      // Painel (09/12/2026): por pessoa, para os números clicáveis (quem tem saldo, quem ganhou e quem gastou em 30 dias)
      saldos: B.filter((r) => r.balance > 0).map((r) => ({ email: r.email, saldo: r.balance })).sort((a, b) => b.saldo - a.saldo),
      porPessoa30: (() => { const o = {}; for (const r of L) { if (r.created_at < month) continue; const x = (o[r.email] ||= { email: r.email, ganhou: 0, gastou: 0 }); if (r.delta > 0 && r.kind !== 'estorno') x.ganhou += r.delta; else if (r.delta < 0) x.gastou -= r.delta; else if (r.kind === 'estorno') x.gastou -= r.delta; } return Object.values(o); })(),
      referrals: (refs || []).map((r) => ({ friend: r.friend_email, referrer: r.referrer_email, status: r.status, reason: r.reason, at: r.done_at || r.created_at })),
    });
  } catch (e) {
    return json({ missing: true, error: String(e).slice(0, 160) });
  }
};

export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const { action, friend } = await request.json().catch(() => ({}));
  const f = lower(friend);
  const rows = await db(env, `referrals?friend_email=eq.${encodeURIComponent(f)}&select=*`).catch(() => []);
  const r = rows && rows[0];
  if (!r) return json({ error: 'indicação não encontrada' }, 404);
  if (r.status !== 'pendente') return json({ error: 'essa indicação já foi decidida' }, 409);
  if (action === 'aprovar') {
    const b = await rpc(env, 'grant_credits', { p_email: r.referrer_email, p_qty: REWARDS.REFERRAL, p_kind: 'indicacao', p_key: 'indicacao:' + f, p_note: `${maskEmail(f)} assinou pelo seu link`, p_seen: false });
    await db(env, `referrals?friend_email=eq.${encodeURIComponent(f)}`, { method: 'PATCH', body: { status: 'recompensada', reason: 'aprovada pelo dono', done_at: new Date().toISOString() } });
    return json({ ok: true, balance: b });
  }
  if (action === 'recusar') {
    await db(env, `referrals?friend_email=eq.${encodeURIComponent(f)}`, { method: 'PATCH', body: { status: 'recusada', reason: 'recusada pelo dono', done_at: new Date().toISOString() } });
    return json({ ok: true });
  }
  return json({ error: 'ação' }, 400);
};
