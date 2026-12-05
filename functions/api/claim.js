import { json, db, syncPreapproval, getSub, subActive, loginCode, sha256Hex, sendWelcome } from '../_lib.js';
// Volta do Mercado Pago para um visitante que assinou sem login.
// Recebe o código guardado no navegador, confere no Mercado Pago se a assinatura foi aprovada e:
//  - conta nova (nunca usada): devolve um código de entrada de uso único; o navegador entra na hora;
//  - conta que já existia: não entra automaticamente (proteção contra quem digita o e-mail de outra
//    pessoa); o link de acesso vai por e-mail.
// Respostas: {status:'pendente'} enquanto o MP não aprova; {status:'ok', email, token_hash, type} ou
// {status:'email', email}.
export const onRequestPost = async ({ request, env }) => {
  const { claim } = await request.json().catch(() => ({}));
  if (!claim || String(claim).length < 20) return json({ error: 'claim' }, 400);
  const hash = await sha256Hex(String(claim));
  const rows = await db(env, `sub_claims?token_hash=eq.${hash}&select=*`).catch(() => null);
  const c = rows && rows[0];
  if (!c) return json({ error: 'claim' }, 404);
  if (c.used_at) return json({ status: 'usado', email: c.email });
  if (Date.now() - new Date(c.created_at).getTime() > 7 * 864e5) return json({ status: 'expirado', email: c.email });
  let sub = await getSub(env, c.email);
  if (!subActive(sub)) {
    const p = await syncPreapproval(env, c.preapproval_id).catch(() => null);
    if (!p || p.status !== 'authorized') return json({ status: 'pendente' });
    sub = await getSub(env, c.email);
    if (!subActive(sub)) return json({ status: 'pendente' });
  }
  const meta = c.marketing ? { marketing: true, marketing_at: c.created_at } : { marketing: false };
  const code = await loginCode(env, c.email, meta);
  await db(env, `sub_claims?token_hash=eq.${hash}`, { method: 'PATCH', body: { used_at: new Date().toISOString() } });
  // Conta antiga: o código gerado acima invalidou links anteriores, então mandamos um link novo por e-mail.
  if (!code.fresh) { await sendWelcome(env, c.email).catch(() => {}); return json({ status: 'email', email: c.email }); }
  return json({ status: 'ok', email: c.email, token_hash: code.token_hash, type: code.type });
};
