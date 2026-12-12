import { json, getUser, db, isAdmin, canSeeCatalog, chatStatus, mensalResta, mesSP } from '../_lib.js';
import { desafioAtivo } from '../_desafio.js';
import { codigoFilme } from '../_filme_link.js';
import { REWARDS, PUBLIC_RULES, DESAFIO_RULES, checkRewards, refCode, bindReferral, wallet, maskEmail, PACOTES, vendaAtiva, meioCreditos } from '../_creditos.js';
// Carteira de créditos (Etapa 3B). Só mostra dados da própria pessoa.
// GET: saldo, ganhos, consumidos, histórico, avisos novos (marcados como vistos), link e amigos indicados.
// POST { action: 'ref', code }: liga a conta recém-criada a quem indicou (link ?ref=).
const E = encodeURIComponent;

export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const sub = isAdmin(user, env) || await canSeeCatalog(user, env);
  // 11/12/2026 (Ciclo 3): ?so=ref devolve só o link de indicação, a recompensa e quantos amigos já assinaram (usado no "Compartilhar" e no Perfil), sem marcar avisos nem checar recompensas.
  if (new URL(request.url).searchParams.get('so') === 'ref') {
    if (!sub) return json({ ref: null });
    // 11/12/2026: &t=<título> devolve também o link da página do filme compartilhado (/f/<código>?ref=<indicação>).
    const site = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
    const t = new URL(request.url).searchParams.get('t'), cod = t ? await codigoFilme(env, t) : null;
    try {
      const code = await refCode(env, user.email);
      const fr = (await db(env, `referrals?referrer_email=eq.${E(user.email)}&status=eq.recompensada&select=status&limit=200`).catch(() => [])) || [];
      return json({ ref: { link: `${site}/?ref=${code}`, reward: REWARDS.REFERRAL, amigos: fr.length }, ...(cod ? { filme: `${site}/f/${cod}?ref=${code}` } : {}) });
    } catch (e) { return json({ ref: null, ...(cod ? { filme: `${site}/f/${cod}` } : {}) }); }
  }
  try {
    if (sub && !isAdmin(user, env)) { await chatStatus(env, user); await checkRewards(env, user.email); } // chatStatus: presente e créditos do mês
    const w = await wallet(env, user.email);
    if (w.notices.length) await db(env, `credit_ledger?email=eq.${E(user.email)}&seen=eq.false`, { method: 'PATCH', body: { seen: true } }).catch(() => {});
    let ref = null;
    if (sub) {
      const site = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
      const code = await refCode(env, user.email);
      const fr = (await db(env, `referrals?referrer_email=eq.${E(user.email)}&select=friend_email,status,created_at,done_at&order=created_at.desc&limit=50`).catch(() => [])) || [];
      ref = { code, link: `${site}/?ref=${code}`, reward: REWARDS.REFERRAL, friends: fr.map((f) => ({ who: maskEmail(f.friend_email), status: f.status, at: f.done_at || f.created_at })) };
    }
    const packs = (sub || isAdmin(user, env)) && vendaAtiva(env) ? Object.values(PACOTES) : []; // 12/12/2026: o dono também vê os pacotes (a compra dele é recusada: chat sem limite)
    // 12/12/2026: quantos créditos do mês ainda restam (expiram no último dia do mês)
    const doMes = sub && !isAdmin(user, env) ? await mensalResta(env, user.email, w.balance).catch(() => 0) : 0;
    return json({ ready: true, sub, ...w, doMes, mes: mesSP(), rules: (await desafioAtivo(env).catch(() => null)) ? [...PUBLIC_RULES, ...DESAFIO_RULES] : PUBLIC_RULES, ref, packs, meio: meioCreditos(env) });
  } catch (e) {
    console.log('carteira', String(e).slice(0, 200));
    return json({ ready: false, sub, error: 'indisponivel' }, 503); // etapa3.sql ainda não rodado
  }
};

export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const body = await request.json().catch(() => ({}));
  if (body.action !== 'ref') return json({ error: 'acao' }, 400);
  const r = await bindReferral(env, user.email, String(body.code || '').toLowerCase(), user.created_at).catch(() => ({ ok: false, error: 'indisponivel' }));
  return json(r, r.ok ? 200 : 409);
};
