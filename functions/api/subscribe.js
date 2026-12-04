import { json, getUser, mp, upsertSub, getSub, PRICE } from '../_lib.js';
// Cria a assinatura no Mercado Pago ligada ao e-mail de quem está logado
// e devolve o link do checkout.
export const onRequestPost = async (ctx) => {
  try { return await handle(ctx); }
  catch (e) { console.log('subscribe crash', String(e && e.stack || e)); return json({ error: 'crash', msg: 'falha interna: ' + String(e && e.message || e).slice(0, 160) }); }
};
const handle = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const site = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
  try {
    // O Mercado Pago às vezes recusa o pedido com "invalid or disallowed content".
    // Tentamos variações seguras (endereço de retorno e referência) até uma passar.
    const base = (back, ext) => ({
      reason: 'Acervo completo - Filmes Fora da Caixa',
      external_reference: ext,
      payer_email: user.email,
      back_url: back,
      status: 'pending',
      auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: PRICE, currency_id: 'BRL' },
    });
    const alt = env.PAGES_URL || 'https://filmesforadacaixa.pages.dev';
    const tries = [
      base(`${site}/?assinatura=ok`, user.email),
      base(`${site}/`, user.email),
      base(`${site}/`, user.id),
      base(`${alt}/?assinatura=ok`, user.id),
    ];
    let p = null, lastErr = null;
    for (let i = 0; i < tries.length && !p; i++) {
      try { p = await mp(env, '/preapproval', { method: 'POST', body: tries[i] }); console.log('preapproval ok na tentativa', i + 1); }
      catch (e) { lastErr = e; console.log('preapproval tentativa', i + 1, String(e.message || e).slice(0, 300)); if (!/disallowed content/i.test(String(e.message))) break; }
    }
    if (!p) throw lastErr;
    const prev = await getSub(env, user.email);
    await upsertSub(env, {
      email: user.email,
      user_id: user.id,
      preapproval_id: p.id,
      status: prev && prev.status === 'authorized' ? prev.status : 'pending',
      until: prev ? prev.until : null,
    });
    return json({ url: p.init_point });
  } catch (e) {
    const detail = String(e.message || e);
    let msg = ''; try { const j = JSON.parse(detail.slice(detail.indexOf('{'))); msg = j.message || j.error || ''; } catch (_) {}
    if (!msg) msg = detail.slice(0, 160);
    msg = (detail.indexOf('{') > 0 ? detail.slice(0, detail.indexOf('{')).trim() : detail.split(':')[0]) + ' | ' + msg;
    console.log('subscribe error', detail);
    return json({ error: 'mp', msg });
  }
};
