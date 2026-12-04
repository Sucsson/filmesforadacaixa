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
    const p = await mp(env, '/preapproval', {
      method: 'POST',
      body: {
        reason: 'Acervo completo - Filmes fora da caixa',
        external_reference: user.email,
        payer_email: user.email,
        back_url: `${site}/?assinatura=ok`,
        status: 'pending',
        auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: PRICE, currency_id: 'BRL' },
      },
    });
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
    msg = detail.split(':')[0] + ' | ' + msg;
    console.log('subscribe error', detail);
    return json({ error: 'mp', msg });
  }
};
