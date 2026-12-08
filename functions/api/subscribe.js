import { json, getUser, mp, db, upsertSub, getSub, subActive, lower, randomToken, sha256Hex, PRICE, isAdminEmail } from '../_lib.js';
import { bindReferral } from '../_creditos.js';
import { linkOrigin, serverEvent } from '../_analitica.js';
import { cleanAttr, validSid } from '../_metricas.js';
// Cria a assinatura no Mercado Pago e devolve o link do checkout.
// Funciona com ou sem login:
//  - logado: usa o e-mail da conta (como antes);
//  - visitante: usa o e-mail digitado na janela de assinatura. A conta é criada depois que o
//    pagamento é aprovado (/api/claim e webhook). Para ligar a compra a este navegador, devolvemos
//    um código de uso único (claim) que fica só no navegador; no banco guardamos apenas o hash dele.
export const onRequestPost = async (ctx) => {
  try { return await handle(ctx); }
  catch (e) { console.log('subscribe crash', String(e && e.stack || e)); return json({ error: 'crash', msg: 'falha interna: ' + String(e && e.message || e).slice(0, 160) }); }
};
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
const handle = async ({ request, env }) => {
  const user = await getUser(request, env);
  const body = await request.json().catch(() => ({}));
  const email = user ? user.email : lower(body.email);
  if (!user && !EMAIL_RE.test(email)) return json({ error: 'email', msg: 'Digite um e-mail válido.' }, 400);
  const prev = await getSub(env, email);
  // Visitante digitando um e-mail que já tem assinatura ativa: não mexe na assinatura dessa pessoa.
  if (!user && prev && subActive(prev)) return json({ error: 'ativa', msg: 'Este e-mail já tem uma assinatura ativa. Entre com ele para acessar o acervo.' }, 409);
  if (!user) { // no máximo 5 checkouts por e-mail por hora, sem login
    const since = new Date(Date.now() - 3600e3).toISOString();
    const n = await db(env, `sub_claims?email=eq.${encodeURIComponent(email)}&created_at=gt.${since}&select=token_hash`).catch(() => []);
    if (n && n.length >= 5) return json({ error: 'limite', msg: 'Muitas tentativas com este e-mail. Tente de novo daqui a pouco.' }, 429);
  }
  // O Mercado Pago só deixa pagar se a pessoa estiver logada lá com o mesmo e-mail do payer_email.
  // Por isso aceitamos o e-mail da conta do MP à parte; o acesso ao acervo continua no `email`
  // (a ligação é feita pelo id da assinatura no banco, não pelo e-mail do pagador).
  const mpRaw = lower(body.mp_email || '');
  if (mpRaw && !EMAIL_RE.test(mpRaw)) return json({ error: 'email', msg: 'Confira o e-mail da sua conta do Mercado Pago.' }, 400);
  const payerEmail = mpRaw || email;
  const site = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
  try {
    // O Mercado Pago às vezes recusa o pedido com "invalid or disallowed content".
    // Tentamos variações seguras (endereço de retorno) até uma passar.
    // Referência opaca (sem e-mail): o Mercado Pago costuma recusar e-mail nesse campo com
    // "invalid or disallowed content". O webhook acha o e-mail pelo id da assinatura no banco.
    const ref = user ? user.id : crypto.randomUUID();
    const base = (back, ext = ref) => ({
      reason: 'Acervo Completo - Pipoca com Feijão',
      external_reference: ext,
      payer_email: payerEmail,
      back_url: back,
      status: 'pending',
      auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: PRICE, currency_id: 'BRL' },
    });
    const alt = env.PAGES_URL || 'https://filmesforadacaixa.pages.dev';
    const tries = [base(`${site}/?assinatura=ok`), base(`${site}/`), base(`${alt}/?assinatura=ok`)];
    let p = null, lastErr = null;
    for (let i = 0; i < tries.length && !p; i++) {
      try { p = await mp(env, '/preapproval', { method: 'POST', body: tries[i] }); }
      catch (e) { lastErr = e; console.log('preapproval tentativa', i + 1, String(e.message || e).slice(0, 300)); if (!/disallowed content/i.test(String(e.message))) break; }
    }
    if (!p) throw lastErr;
    await upsertSub(env, {
      email,
      user_id: user ? user.id : prev ? prev.user_id : null,
      preapproval_id: p.id,
      status: prev && prev.status === 'authorized' ? prev.status : 'pending',
      until: prev ? prev.until : null,
    }, { prev, source: 'checkout', reason: 'checkout aberto no Mercado Pago' });
    // Fase 2 do painel: "checkout iniciado" (gravado aqui, no servidor, só quando o Mercado Pago abriu de verdade)
    // e a origem da 1ª visita ligada a este e-mail (vale também para quem assina sem conta).
    if (validSid(body.sid)) {
      const attr = cleanAttr(body.a, body.sid, body.src);
      await Promise.all([
        serverEvent(env, { sid: body.sid, kind: 'checkout', step: user ? 1 : 0, src: body.src, dev: attr && attr.dev }),
        isAdminEmail(email, env) ? null : linkOrigin(env, email, body.sid, attr, 'assinatura'),
      ]);
    }
    // Veio pelo link de um amigo (?ref=): registra a indicação (só vale para quem nunca assinou).
    if (body.ref && !(prev && (prev.until || prev.status === 'authorized'))) await bindReferral(env, email, String(body.ref).toLowerCase(), user ? user.created_at : null).catch(() => {});
    let claim = null;
    if (!user) {
      claim = randomToken();
      await db(env, 'sub_claims', { method: 'POST', body: [{ token_hash: await sha256Hex(claim), email, preapproval_id: p.id, marketing: body.marketing === true }] });
    }
    return json({ url: p.init_point, ...(claim ? { claim } : {}) });
  } catch (e) {
    const detail = String(e.message || e);
    let msg = ''; try { const j = JSON.parse(detail.slice(detail.indexOf('{'))); msg = j.message || j.error || ''; } catch (_) {}
    if (!msg) msg = detail.slice(0, 160);
    console.log('subscribe error', detail);
    return json({ error: 'mp', msg });
  }
};
