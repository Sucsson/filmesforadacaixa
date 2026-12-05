import { json, db, lower, syncPreapproval, getSub, subActive, loginCode, sha256Hex, randomToken, sendWelcome, setAppMeta } from '../_lib.js';
// Volta do Mercado Pago para um visitante que assinou sem login.
// Recebe o código guardado no navegador (claim), confere no Mercado Pago se a assinatura foi aprovada e:
//  - conta nova (nunca usada para entrar): devolve um código de entrada de uso único; o navegador entra na hora.
//    A conta fica marcada como "e-mail não confirmado" (app_metadata.claim_unverified). Enquanto estiver
//    marcada, qualquer entrada pelo link do e-mail derruba as outras sessões (veja /api/claim-verify e app.js),
//    então quem digitou o e-mail de outra pessoa perde o acesso assim que a dona do e-mail entrar.
//  - conta que já existia: não entra automaticamente; manda o link de acesso por e-mail.
// Respostas: {status:'pendente'} enquanto o MP não aprova; {status:'ok', email, token_hash, type};
// {status:'email', email}; {status:'usado'|'expirado'}.
export const onRequestPost = async ({ request, env }) => {
  const { claim } = await request.json().catch(() => ({}));
  if (!claim || String(claim).length < 32 || String(claim).length > 100) return json({ error: 'claim' }, 400);
  const hash = await sha256Hex(String(claim));
  const rows = await db(env, `sub_claims?token_hash=eq.${hash}&select=*`).catch(() => null);
  const c = rows && rows[0];
  if (!c) return json({ error: 'claim' }, 404);
  if (c.used_at) return json({ status: 'usado' });
  if (Date.now() - new Date(c.created_at).getTime() > 7 * 864e5) return json({ status: 'expirado' });
  let sub = await getSub(env, c.email);
  // A assinatura ligada a ESTE código tem de ser a que está ativa (não vale reaproveitar a de outra pessoa).
  if (!subActive(sub) || sub.preapproval_id !== c.preapproval_id) {
    const p = await syncPreapproval(env, c.preapproval_id).catch(() => null);
    if (!p || p.status !== 'authorized') return json({ status: 'pendente' });
    sub = await getSub(env, c.email);
    if (!subActive(sub) || sub.preapproval_id !== c.preapproval_id) return json({ status: 'pendente' });
  }
  // Uso único e atômico: só quem conseguir marcar used_at segue (duas abas ao mesmo tempo não geram duas entradas).
  const won = await db(env, `sub_claims?token_hash=eq.${hash}&used_at=is.null`, { method: 'PATCH', body: { used_at: new Date().toISOString() }, prefer: 'return=representation' });
  if (!won || !won.length) return json({ status: 'usado' });
  // O e-mail do dono do site nunca entra por este caminho.
  if (lower(c.email) === lower(env.ADMIN_EMAIL)) { await sendWelcome(env, c.email).catch(() => {}); return json({ status: 'email' }); }
  const meta = c.marketing ? { marketing: true, marketing_at: c.created_at } : { marketing: false };
  const code = await loginCode(env, c.email, meta);
  // Conta antiga: o código gerado acima invalidou links anteriores, então mandamos um link novo por e-mail.
  if (!code.fresh) { await sendWelcome(env, c.email).catch(() => {}); return json({ status: 'email', email: c.email }); }
  const nonce = randomToken();
  await setAppMeta(env, code.id, { claim_unverified: true, claim_nonce: await sha256Hex(nonce), claim_at: new Date().toISOString() });
  await sendWelcome(env, c.email, { verify: nonce }).catch(() => {});
  return json({ status: 'ok', email: c.email, token_hash: code.token_hash, type: code.type });
};
