import { json, getUser, mp, db, upsertSub, getSub, subActive, lower, randomToken, sha256Hex, planoValido, isAdminEmail, isFundador, naContaAntiga, renovacaoAutorizada } from '../_lib.js';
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
  // Plano escolhido na tela: 'mensal' (R$ 12,90 por mês) ou 'anual' (R$ 99,90 por ano, cobrado inteiro). Sem plano = mensal.
  const plano = planoValido(body.plano || 'mensal');
  if (!plano) return json({ error: 'plano', msg: 'Escolha o plano mensal ou o anual.' }, 400);
  // Plano de fundador (R$ 9,99): só para quem já pagou esse valor, logado.
  if (plano.restrito && !(user && await isFundador(env, email))) return json({ error: 'plano', msg: 'Este plano é exclusivo dos assinantes fundadores.' }, 403);
  const prev = await getSub(env, email);
  // Quem já tem assinatura no cartão ativa não abre outra (evita cobrança duplicada). Exceção: migração para a conta do CNPJ
  // (a assinatura atual ainda está na conta antiga). A nova só começa a cobrar quando venceria a antiga, que é cancelada sozinha.
  let migra = false;
  if (user && prev && prev.status === 'authorized' && subActive(prev)) {
    migra = await naContaAntiga(env, prev.preapproval_id).catch(() => false);
    if (!migra) return json({ error: 'assinante', msg: 'Você já tem uma assinatura ativa. Para trocar de plano, cancele a atual no Mercado Pago e assine de novo quando ela terminar.' }, 409);
    // Já renovou na conta do CNPJ (aguardando a 1ª cobrança): não abre outra renovação, que cancelaria a que já está feita.
    if (migra && await renovacaoAutorizada(env, email).catch(() => null)) return json({ error: 'renovado', msg: 'Você já renovou sua assinatura na conta nova. A primeira cobrança cai na data em que a antiga renovaria.' }, 409);
  }
  if (plano.restrito && !migra) return json({ error: 'plano', msg: 'O plano de fundador vale para renovar a sua assinatura atual.' }, 403);
  // 1ª cobrança da assinatura nova na migração: no dia em que a antiga cobraria (acesso pago até prev.until, com 3 dias de folga).
  const inicio = migra && prev.until ? new Date(Math.max(Date.now() + 10 * 60e3, new Date(prev.until).getTime() - 3 * 864e5)).toISOString() : null;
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
      reason: plano.id === 'anual' ? 'Acervo Completo Anual - Pipoca com Feijão' : plano.id === 'fundador' ? 'Acervo Completo Fundador - Pipoca com Feijão' : 'Acervo Completo Mensal - Pipoca com Feijão',
      external_reference: ext,
      payer_email: payerEmail,
      back_url: back,
      status: 'pending',
      // mensal: 12,90 a cada 1 mês · anual: 99,90 a cada 12 meses (cobrado de uma vez, renova todo ano)
      auto_recurring: { frequency: plano.meses, frequency_type: 'months', transaction_amount: plano.valor, currency_id: 'BRL', ...(inicio ? { start_date: inicio } : {}) },
    });
    const alt = env.PAGES_URL || 'https://filmesforadacaixa.pages.dev';
    const tries = [base(`${site}/?assinatura=ok`), base(`${site}/`), base(`${alt}/?assinatura=ok`)];
    let p = null, lastErr = null;
    for (let i = 0; i < tries.length && !p; i++) {
      try { p = await mp(env, '/preapproval', { method: 'POST', body: tries[i] }); }
      catch (e) { lastErr = e; console.log('preapproval tentativa', i + 1, String(e.message || e).slice(0, 300)); if (!/disallowed content/i.test(String(e.message))) break; }
    }
    if (!p) throw lastErr;
    // Conferência: o Mercado Pago tem de ter gravado exatamente o valor e a frequência do plano (o que aparece é o que se cobra).
    const ar = p.auto_recurring || {};
    if (ar.transaction_amount != null && (Math.abs(Number(ar.transaction_amount) - plano.valor) > 0.001 || Number(ar.frequency || plano.meses) !== plano.meses)) {
      await mp(env, `/preapproval/${p.id}`, { method: 'PUT', body: { status: 'cancelled' } }).catch(() => {});
      console.log('preapproval divergente', JSON.stringify(ar).slice(0, 200));
      return json({ error: 'mp', msg: 'O Mercado Pago não confirmou o valor do plano. Nada foi cobrado; tente de novo.' });
    }
    // Checkout anterior desta pessoa que ficou aberto (não pago): cancela, para ela não acabar pagando dois.
    if (prev && prev.preapproval_id && prev.preapproval_id !== p.id && prev.status === 'pending') {
      await mp(env, `/preapproval/${prev.preapproval_id}`, { method: 'PUT', body: { status: 'cancelled' } }).catch((e) => console.log('cancelar checkout antigo', String(e.message || e).slice(0, 160)));
    }
    if (migra) {
      // Migração: a assinatura registrada continua sendo a atual (conta antiga) até a nova ser paga. Só garantimos o user_id
      // (a nova assinatura é ligada à pessoa por ele) e guardamos o id do checkout para cancelar os anteriores não pagos.
      await db(env, `subscriptions?email=eq.${encodeURIComponent(email)}`, { method: 'PATCH', body: { user_id: user.id } }).catch(() => {});
      const ant = await db(env, `events?kind=eq.checkout_migracao&detail=like.${encodeURIComponent(email + '|*')}&select=detail`).catch(() => []);
      for (const e of ant || []) { const id = String(e.detail).split('|')[1]; if (!id || id === p.id) continue; const q = await mp(env, `/preapproval/${encodeURIComponent(id)}`).catch(() => null); if (q && q.status === 'pending') await mp(env, `/preapproval/${encodeURIComponent(id)}`, { method: 'PUT', body: { status: 'cancelled' } }).catch(() => {}); }
      await db(env, 'events', { method: 'POST', body: [{ kind: 'checkout_migracao', level: 'info', detail: email + '|' + p.id + '|' + plano.id }] }).catch(() => {});
    } else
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
    return json({ url: p.init_point, id: p.id, plano: plano.id, valor: plano.valor, ...(inicio ? { inicio } : {}), ...(claim ? { claim } : {}) });
  } catch (e) {
    const detail = String(e.message || e);
    let msg = ''; try { const j = JSON.parse(detail.slice(detail.indexOf('{'))); msg = j.message || j.error || ''; } catch (_) {}
    if (!msg) msg = detail.slice(0, 160);
    console.log('subscribe error', detail);
    return json({ error: 'mp', msg });
  }
};
