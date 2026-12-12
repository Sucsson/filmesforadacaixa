// Funções compartilhadas pelas rotas /api/*.
// Variáveis de ambiente (configuradas no Cloudflare Pages):
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY
//   MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET (conta do CNPJ); durante a migração: MP_ACCESS_TOKEN_ANTIGO, MP_WEBHOOK_SECRET_ANTIGO (conta do CPF)
//   ADMIN_EMAIL, SITE_URL (ex.: https://pipocacomfeijao.com.br)

import ADAPT from './_adaptacoes.js';
import BAST from './_bastidores.js';

// Planos da assinatura "Acervo Completo" (decisão do André, dez/2026 — estudo de viabilidade).
// Cada plano vira um /preapproval do Mercado Pago com cobrança recorrente: o anual é cobrado INTEIRO
// a cada 12 meses (nunca 12 × R$ 8,33; o equivalente mensal é só comparação na tela).
// Fundadores: as 4 primeiras assinaturas foram feitas a R$ 9,99/mês. O valor de uma assinatura já criada
// fica gravado no próprio /preapproval do Mercado Pago e o site NUNCA o altera, então elas seguem em R$ 9,99.
export const PLANOS = {
  mensal: { id: 'mensal', nome: 'Mensal', valor: 12.90, meses: 1 },
  anual: { id: 'anual', nome: 'Anual', valor: 99.90, meses: 12 },
  // Só para os fundadores (quem já pagou R$ 9,99), na migração para a conta do CNPJ: mantém o preço de sempre.
  fundador: { id: 'fundador', nome: 'Mensal de fundador', valor: 9.99, meses: 1, restrito: true },
};
export const PRECO_FUNDADOR = 9.99;
export const PRICE = PLANOS.mensal.valor; // preço mensal vigente para assinaturas novas
export const planoValido = (id) => (Object.prototype.hasOwnProperty.call(PLANOS, id) ? PLANOS[id] : null);
// Classifica uma cobrança (ou assinatura) pelo valor: anual (≥ R$ 50, cobre 12 meses), fundador (R$ 9,99) ou mensal.
export function planoDoValor(v) {
  const n = Number(v) || 0;
  if (n >= 50) return { plano: 'anual', meses: 12, mensal: n / 12 };
  return { plano: Math.abs(n - PRECO_FUNDADOR) < 0.005 ? 'fundador' : 'mensal', meses: 1, mensal: n };
}
// Plano de um /preapproval do Mercado Pago (frequência e valor gravados nele).
export function planoDoPreapproval(p) {
  const ar = (p && p.auto_recurring) || {};
  const meses = ar.frequency_type === 'months' ? Number(ar.frequency) || 1 : ar.frequency_type === 'days' ? Math.max(1, Math.round((Number(ar.frequency) || 30) / 30)) : 1;
  const valor = Number(ar.transaction_amount) || 0;
  const plano = meses >= 12 ? 'anual' : Math.abs(valor - PRECO_FUNDADOR) < 0.005 ? 'fundador' : 'mensal';
  return { plano, meses, valor };
}
export const NOME_PLANO = { mensal: 'mensal', anual: 'anual', fundador: 'fundador (R$ 9,99)' };
// Fundador = quem já teve cobrança de assinatura aprovada de R$ 9,99 (cópia local dos pagamentos) ou está na lista FUNDADORES
// (variável opcional no Cloudflare, e-mails separados por vírgula, para garantir).
export async function isFundador(env, email) {
  const e = lower(email); if (!e) return false;
  if (String(env.FUNDADORES || '').split(/[,;\s]+/).map(lower).filter(Boolean).includes(e)) return true;
  const rows = await db(env, `payments?email=eq.${encodeURIComponent(e)}&kind=eq.assinatura&status=in.(approved,refunded)&amount=eq.9.99&select=id&limit=1`).catch(() => null);
  if (rows && rows.length) return true;
  const sub = await getSub(env, e).catch(() => null);
  if (sub && sub.preapproval_id) { const pay = await db(env, `payments?preapproval_id=eq.${encodeURIComponent(sub.preapproval_id)}&status=eq.approved&amount=eq.9.99&select=id&limit=1`).catch(() => null); if (pay && pay.length) return true; }
  return false;
}
// Presente de créditos do chat para assinantes. A venda de pacotes de créditos foi encerrada na Etapa 3B
// (os saldos e o histórico continuam; valores de recompensa em functions/_creditos.js).
export const CHAT_GIFT = 0; // 12/12/2026 (André): sem presente ao assinar, só o bônus do Anual (era 10, depois 5)
// 11/12/2026 (André): cota mensal do assinante: +CHAT_MENSAL créditos do chat a cada mês de assinatura ativa (chave 'mensal:AAAA-MM',
// uma vez por mês, no horário de Brasília). Concedida na primeira vez que a pessoa abre o chat ou a carteira no mês.
export const CHAT_MENSAL = 3; // 12/12/2026 (André): era 10
export const mesSP = (t = Date.now()) => new Date(t - 3 * 3600e3).toISOString().slice(0, 7);

export function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });
}

export const lower = (s) => String(s || '').trim().toLowerCase();

// Confere o token de login do Supabase e devolve {id, email} ou null.
export async function getUser(request, env) {
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return null;
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}` },
  });
  if (!r.ok) return null;
  const u = await r.json();
  if (!u || !u.id || !u.email) return null;
  return { id: u.id, email: lower(u.email), created_at: u.created_at || null };
}

// ADMIN_EMAIL aceita mais de um e-mail, separados por vírgula (ex.: o do link por e-mail e o da conta Google).
// O primeiro é o que recebe os avisos.
export const adminEmails = (env) => String(env.ADMIN_EMAIL || '').split(/[,;\s]+/).map(lower).filter(Boolean);
// No Gmail, pontos e "+algo" no nome não mudam a conta (andre.de09@ = andrede09@): o dono é reconhecido das duas formas.
const gmailKey = (e) => { e = lower(e); const [u, d] = e.split('@'); return d === 'gmail.com' || d === 'googlemail.com' ? u.split('+')[0].replace(/\./g, '') + '@gmail.com' : e; };
export const isAdminEmail = (email, env) => { const k = gmailKey(email); return !!lower(email) && adminEmails(env).some((a) => gmailKey(a) === k); };
export const isAdmin = (user, env) => !!user && isAdminEmail(user.email, env);

// Acesso ao banco com a chave de serviço (só no servidor).
export async function db(env, path, { method = 'GET', body, prefer } = {}) {
  const headers = {
    apikey: env.SUPABASE_SERVICE_KEY,
    'content-type': 'application/json',
  };
  if (prefer) headers.prefer = prefer;
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`db ${method} ${path}: ${r.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

export async function getSub(env, email) {
  const rows = await db(env, `subscriptions?email=eq.${encodeURIComponent(email)}&select=*`);
  return rows && rows[0] ? rows[0] : null;
}

// ctx (Fase 2 do painel): { prev, source, reason, actor }. Com ctx, cada mudança de status ou de data de acesso
// vira uma linha em sub_history (supabase/etapa8.sql). Sem a tabela, o histórico é pulado e nada mais muda.
export async function upsertSub(env, row, ctx) {
  row.updated_at = new Date().toISOString();
  const out = await db(env, 'subscriptions?on_conflict=email', {
    method: 'POST',
    body: [row],
    prefer: 'resolution=merge-duplicates,return=representation',
  });
  if (ctx) await logSubChange(env, ctx.prev || null, row, ctx);
  return out;
}
// Mudou o status ou a data de acesso (mais de 1 minuto)? Então registra. Repetir o mesmo aviso não gera linha nova.
export function subChanged(prev, row) {
  if (!prev) return true;
  if ((prev.status || null) !== (row.status || null)) return true;
  const a = prev.until ? new Date(prev.until).getTime() : 0, b = row.until ? new Date(row.until).getTime() : 0;
  return Math.abs(a - b) > 60e3;
}
export async function logSubChange(env, prev, row, { source = 'sistema', reason = null, actor = null } = {}) {
  if (!subChanged(prev, row)) return false;
  try {
    await db(env, 'sub_history', { method: 'POST', prefer: 'return=minimal', body: [{
      email: lower(row.email), status_from: prev ? prev.status || null : null, status_to: row.status || null,
      until_from: prev ? prev.until || null : null, until_to: row.until || null,
      preapproval_id: row.preapproval_id || (prev && prev.preapproval_id) || null, source, reason, actor,
    }] });
    return true;
  } catch (e) { console.log('sub_history', String(e.message || e).slice(0, 160)); return false; }
}

// Uma assinatura dá acesso enquanto o período pago não acabou.
export function subActive(sub) {
  if (!sub || !sub.until) return false;
  return new Date(sub.until).getTime() > Date.now();
}

export async function canSeeCatalog(user, env) {
  if (!user) return false;
  if (isAdmin(user, env)) return true;
  return subActive(await getSub(env, user.email));
}

// Migração para a conta do CNPJ (dez/2026): MP_ACCESS_TOKEN = conta NOVA (CNPJ); MP_ACCESS_TOKEN_ANTIGO = conta antiga (CPF),
// enquanto ainda houver assinaturas lá. Consultas e alterações de UMA assinatura/pagamento que não existem na conta nova
// (404) são refeitas na conta antiga. Criar assinaturas e buscas usam a conta nova (ou conta: 'antiga' para forçar).
// O MP responde 404, e às vezes 400/401/403, quando o recurso é de OUTRA conta: em todos esses casos tenta a antiga.
const NAO_E_DESTA_CONTA = [400, 401, 403, 404];
const MP_RECURSO = /^\/(preapproval|v1\/payments|authorized_payments)\/[^/?]+$/;
async function mpCall(token, path, method, body, headers) {
  const r = await fetch(`https://api.mercadopago.com${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  return { r, text };
}
export const migracaoMP = (env) => !!env.MP_ACCESS_TOKEN_ANTIGO;
export async function mp(env, path, { method = 'GET', body, headers = {}, conta } = {}) {
  const tok = conta === 'antiga' ? env.MP_ACCESS_TOKEN_ANTIGO : env.MP_ACCESS_TOKEN;
  let { r, text } = await mpCall(tok, path, method, body, headers);
  if (NAO_E_DESTA_CONTA.includes(r.status) && (method === 'GET' || r.status !== 400) && conta !== 'antiga' && env.MP_ACCESS_TOKEN_ANTIGO && MP_RECURSO.test(path.split('?')[0])) {
    ({ r, text } = await mpCall(env.MP_ACCESS_TOKEN_ANTIGO, path, method, body, headers));
  }
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) throw new Error(`mp ${method} ${path}: ${r.status} ${text}`);
  return data;
}
// A assinatura está na conta antiga (CPF)? Só faz sentido durante a migração.
export async function naContaAntiga(env, id) { return (await contaDaAssinatura(env, id)).conta === 'antiga'; }
// Renovação já concluída na conta do CNPJ (checkout do botão "Renove", autorizado, ainda sem a 1ª cobrança): devolve a assinatura do MP.
// Serve para o site não mostrar o botão de novo e não cancelar essa renovação se a pessoa abrir outro checkout.
export async function renovacaoAutorizada(env, email) {
  const e = lower(email); if (!e) return null;
  const evs = (await db(env, `events?kind=eq.checkout_migracao&detail=like.${encodeURIComponent(e + '|*')}&select=detail`).catch(() => [])) || [];
  for (const ev of evs) {
    const id = String(ev.detail || '').split('|')[1]; if (!id) continue;
    const p = await mp(env, `/preapproval/${encodeURIComponent(id)}`).catch(() => null);
    if (p && p.status === 'authorized') return p;
  }
  return null;
}
// Diagnóstico (09/12/2026): em qual conta do MP a assinatura está. { conta: 'nova'|'antiga'|'nenhuma'|'erro', nova, antiga, status }
export async function contaDaAssinatura(env, id) {
  if (!migracaoMP(env)) return { conta: 'nova', motivo: 'migração desligada (sem MP_ACCESS_TOKEN_ANTIGO)' };
  if (!id) return { conta: 'nenhuma', motivo: 'assinatura sem preapproval_id no banco' };
  const p = `/preapproval/${encodeURIComponent(id)}`;
  const nova = await mpCall(env.MP_ACCESS_TOKEN, p, 'GET').catch(() => null);
  if (nova && nova.r.ok) return { conta: 'nova', nova: 200 };
  if (nova && !NAO_E_DESTA_CONTA.includes(nova.r.status)) return { conta: 'erro', nova: nova.r.status, motivo: 'Mercado Pago (conta nova) respondeu erro ' + nova.r.status };
  const antiga = await mpCall(env.MP_ACCESS_TOKEN_ANTIGO, p, 'GET').catch(() => null);
  if (antiga && antiga.r.ok) { let st = null; try { st = JSON.parse(antiga.text).status; } catch (e) {} return { conta: 'antiga', nova: nova ? nova.r.status : 0, antiga: 200, status: st }; }
  return { conta: antiga && NAO_E_DESTA_CONTA.includes(antiga.r.status) ? 'nenhuma' : 'erro', nova: nova ? nova.r.status : 0, antiga: antiga ? antiga.r.status : 0, motivo: 'não achei a assinatura em nenhuma das duas contas' };
}

// Data em que o acesso acaba, a partir da assinatura do Mercado Pago.
// Damos 3 dias de folga depois da próxima cobrança, para a cobrança ter tempo de cair.
export function untilFromPreapproval(p, previousUntil) {
  const prev = previousUntil ? new Date(previousUntil).getTime() : 0;
  if (p.status === 'authorized' && p.next_payment_date) {
    const t = new Date(p.next_payment_date).getTime() + 3 * 864e5;
    return new Date(Math.max(t, prev)).toISOString();
  }
  // Cancelada ou pausada: mantém o acesso até o fim do período que já foi pago.
  return prev ? new Date(prev).toISOString() : null;
}

export async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- banco: funções (RPC) ----------
export async function rpc(env, fn, args) {
  return db(env, `rpc/${fn}`, { method: 'POST', body: args });
}

// Soma créditos registrando a origem no histórico (etapa3.sql). Se o SQL novo ainda não rodou, usa a função antiga.
export async function addChatCredits(env, email, qty, kind, note = null) {
  try { return await rpc(env, 'add_chat_credits', { p_email: email, p_qty: qty, p_kind: kind, p_note: note }); }
  catch (e) { return rpc(env, 'add_chat_credits', { p_email: email, p_qty: qty }); }
}

export async function getCredits(env, email) {
  const rows = await db(env, `credits?email=eq.${encodeURIComponent(email)}&select=balance`);
  return rows && rows[0] ? rows[0].balance : 0;
}

// A compra de indicações no Pix foi encerrada (Etapa 1). Pix já gerados e pagos ainda são creditados abaixo.
// Credita os giros de um pagamento Pix aprovado. Seguro contra repetição:
// só quem consegue marcar o pedido como "credited" soma os giros.
export async function creditPixPayment(env, pay) {
  if (!pay || pay.status !== 'approved') return false;
  const ref = String(pay.external_reference || '');
  const isChat = ref.startsWith('chat:');
  if (!ref.startsWith('giros:') && !isChat) return false;
  // Pedido: no Pix, o id é o do pagamento; no cartão (Checkout), o id do pedido vai no fim do external_reference (c-<uuid>)
  const oid = (ref.match(/:(c-[0-9a-f-]{36})$/) || [])[1];
  const idPed = oid || String(pay.id), cartao = !!oid;
  // Confere o valor pago com o pedido (o pedido é criado pelo próprio site; isto é só uma trava a mais)
  const ped = ((await db(env, `pix_orders?id=eq.${encodeURIComponent(idPed)}&select=amount,credited`).catch(() => [])) || [])[0];
  if (!ped || ped.credited) return false;
  if (Math.abs(Number(pay.transaction_amount) - Number(ped.amount)) > 0.009) {
    await notify(env, 'pix_valor', 'Pagamento com valor diferente do pedido', [`Pagamento ${pay.id}: pago R$ ${pay.transaction_amount}, pedido R$ ${ped.amount}. Créditos não liberados; confira no Mercado Pago.`], 'erro').catch(() => {});
    return false;
  }
  const rows = await db(env, `pix_orders?id=eq.${encodeURIComponent(idPed)}&credited=eq.false`, {
    method: 'PATCH',
    body: { credited: true, status: 'approved', paid_at: new Date().toISOString() },
    prefer: 'return=representation',
  });
  if (!rows || !rows.length) return false;
  if (isChat) await addChatCredits(env, rows[0].email, rows[0].qty, cartao ? 'cartao' : 'pix', `Pacote de ${rows[0].qty} créditos`);
  else await rpc(env, 'add_credits', { p_email: rows[0].email, p_qty: rows[0].qty });
  const o = rows[0], brl = 'R$ ' + Number(o.amount).toFixed(2).replace('.', ',');
  await notify(env, 'pix_pago', `Compra ${cartao ? 'no cartão' : 'no Pix'}: ${brl}`, [`${o.email} comprou ${o.qty} ${isChat ? 'créditos do chat' : o.qty === 1 ? 'indicação' : 'indicações'} por ${brl}, ${cartao ? 'no cartão' : 'no Pix'}.`]);
  return true;
}

// 12/12/2026 (André): os CHAT_MENSAL créditos do mês expiram no fim do mês (não acumulam); os outros são permanentes.
// Os do mês são gastos primeiro. Na virada, o que sobrou do mês anterior sai da carteira (lançamento 'expirou',
// chave única 'expira:AAAA-MM', então nunca sai duas vezes). Sem mudar o banco: o saldo é baixado com
// "compare e troca" (só grava se o saldo ainda for o lido), para não atropelar um gasto feito ao mesmo tempo.
const fimDoMes = (k) => { const [y, m] = k.split('-').map(Number); return new Date(Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1, 3)).toISOString(); }; // meia-noite de Brasília
export async function mensalInfo(env, email, mes = mesSP()) {
  const e = encodeURIComponent(lower(email));
  const g = (await db(env, `credit_ledger?email=eq.${e}&kind=eq.mensal&select=key,delta,created_at&order=created_at.desc&limit=3`)) || [];
  const usados = async (r) => { const fim = fimDoMes(r.key.slice(7)); const L = (await db(env, `credit_ledger?email=eq.${e}&kind=eq.chat&created_at=gte.${encodeURIComponent(r.created_at)}&created_at=lt.${encodeURIComponent(fim)}&select=delta&limit=5000`)) || []; return -L.reduce((a, x) => a + (x.delta || 0), 0); };
  return { g, usados };
}
export async function expirarMensal(env, email, mes = mesSP()) {
  const e = encodeURIComponent(lower(email));
  const { g, usados } = await mensalInfo(env, email, mes);
  const prev = g.find((r) => r.key && r.key !== 'mensal:' + mes); if (!prev) return 0;
  const key = 'expira:' + prev.key.slice(7);
  const ja = await db(env, `credit_ledger?email=eq.${e}&key=eq.${encodeURIComponent(key)}&select=id&limit=1`);
  if (ja && ja.length) return 0;
  const bal = ((await db(env, `chat_credits?email=eq.${e}&select=balance`)) || [])[0];
  const n = Math.max(0, Math.min(prev.delta - (await usados(prev)), bal ? bal.balance : 0));
  const ins = await db(env, 'credit_ledger?on_conflict=email,key', { method: 'POST', prefer: 'resolution=ignore-duplicates,return=representation', body: [{ email: lower(email), delta: -n, kind: 'expirou', key, note: `Créditos do mês ${prev.key.slice(7)} não usados (expiram no fim do mês)`, seen: true }] });
  if (!ins || !ins.length || !n) return 0;
  for (let i = 0; i < 5; i++) {
    const b = ((await db(env, `chat_credits?email=eq.${e}&select=balance`)) || [])[0]; if (!b) return 0;
    const novo = Math.max(0, b.balance - n);
    const up = await db(env, `chat_credits?email=eq.${e}&balance=eq.${b.balance}`, { method: 'PATCH', prefer: 'return=representation', body: { balance: novo, updated_at: new Date().toISOString() } });
    if (up && up.length) return n;
  }
  return 0;
}
// Quantos créditos do mês ainda restam (para avisar "expiram no fim do mês").
export async function mensalResta(env, email, saldo, mes = mesSP()) {
  const { g, usados } = await mensalInfo(env, email, mes);
  const cur = g.find((r) => r.key === 'mensal:' + mes); if (!cur) return 0;
  return Math.max(0, Math.min(cur.delta - (await usados(cur)), saldo));
}

// Saldo de perguntas ao chat. Assinante ativo ganha o presente de boas-vindas uma única vez.
export async function chatStatus(env, user) {
  let gift = false;
  try {
    if (!isAdmin(user, env)) await expirarMensal(env, user.email).catch((e) => console.log('expira', String(e).slice(0, 200)));
    if (await canSeeCatalog(user, env)) {
      if (CHAT_GIFT > 0) gift = !!(await rpc(env, 'give_chat_gift', { p_email: user.email, p_qty: CHAT_GIFT }));
      if (!isAdmin(user, env)) await rpc(env, 'grant_credits', { p_email: user.email, p_qty: CHAT_MENSAL, p_kind: 'mensal', p_key: 'mensal:' + mesSP(), p_note: `Créditos do mês (${mesSP()})`, p_seen: false }).catch(() => -1);
    }
    const rows = await db(env, `chat_credits?email=eq.${encodeURIComponent(user.email)}&select=balance`);
    return { chat: rows && rows[0] ? rows[0].balance : 0, gift, ready: true };
  } catch (e) {
    return { chat: 0, gift: false, ready: false }; // tabelas do chat ainda não criadas no Supabase
  }
}

// ---------- as 3 indicações grátis (contagem central, veja supabase/etapa1.sql) ----------
// 11/12/2026: as 3 saem juntas no fim da trilha (supabase/etapa18.sql); contas antigas seguem com as do chat.
// Indicações e créditos do chat comprados antes continuam valendo.
export const FREE_PICKS = 3;
const NO_PICKS = { used: 0, left: 0, trilha_done: false, trilha_title: null, trilha_left: 0, chat_left: 0, paid: 0, chat_credits: 0, ready: false };
export async function pickStatus(env, email) {
  try {
    const st = { ...(await rpc(env, 'free_pick_status', { p_email: email })), ready: true };
    // Plano V5 (11/12/2026): ingressos da trilha reservados e ainda não resgatados (conv_id 'trilha:N:p').
    if (st.trilha_done) st.pend = ((await db(env, `free_picks?email=eq.${encodeURIComponent(email)}&conv_id=like.trilha*:p&select=conv_id`).catch(() => null)) || []).length;
    return st;
  }
  catch (e) { console.log('free_pick_status', String(e).slice(0, 200)); return NO_PICKS; } // etapa1.sql ainda não rodado
}
// Gasta 1 indicação. source: 'trilha' ou 'chat' (conv = id da conversa). Repetir a mesma trilha/conversa não gasta de novo.
export async function usePick(env, email, source, title, conv = null) {
  return rpc(env, 'use_free_pick', { p_email: email, p_source: source, p_title: title, p_conv: conv });
}
// Quantas indicações a pessoa ainda pode receber pelo chat (grátis + compradas antes).
export const chatPicksLeft = (st) => (st.chat_left || 0) + (st.paid || 0) + (st.chat_credits || 0);

// Formato curto de um filme que vai para o navegador (ingresso da trilha e cards do chat).
export function filmCard(d, cur) {
  return { t: d[0], o: d[10] || '', y: d[4], c: d[5], g: d[8], m: d[11] || null, r: d[9], s: d[7], p: cur[1], l: cur[2], a: ADAPT[d[0]] || null, b: BAST[d[0]] || null };
}

// ---------- e-mail de boas-vindas ao assinante ----------
// Precisa do segredo RESEND_API_KEY no Cloudflare. MAIL_FROM é opcional.
// Remetente: domínio novo, verificado no Resend em 07/12/2026.
export const MAIL_FROM_PADRAO = 'Pipoca com Feijão <contato@pipocacomfeijao.com.br>';
export async function magicLink(env, email, site, path = '/') {
  try {
    const r = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/generate_link`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_SERVICE_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'magiclink', email, redirect_to: site + path }),
    });
    if (!r.ok) { console.log('generate_link', r.status, (await r.text()).slice(0, 200)); return null; }
    const j = await r.json();
    return j.action_link || (j.properties && j.properties.action_link) || null;
  } catch (e) { console.log('generate_link erro', String(e)); return null; }
}

// Falha no envio de e-mail vira um evento (central de alertas, Fase 5 do painel). Sem o endereço da pessoa.
async function mailError(env, msg) {
  await db(env, 'events', { method: 'POST', body: [{ kind: 'erro_email', level: 'erro', detail: String(msg).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[e-mail]').slice(0, 300) }] }).catch(() => {});
}
export async function sendWelcome(env, email, opts = {}) {
  if (!env.RESEND_API_KEY || !email || !email.includes('@')) return false;
  const site = (env.SITE_URL || 'https://pipocacomfeijao.com.br').replace(/\/$/, '');
  // opts.verify: assinatura feita sem login. O botão confirma que o e-mail é seu (sem link mágico,
  // para não invalidar a entrada automática que acabou de acontecer no navegador de quem pagou).
  const link = opts.verify ? `${site}/?v=${encodeURIComponent(opts.verify)}` : (await magicLink(env, email, site)) || site + '/';
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><style>:root{color-scheme:light only;supported-color-schemes:light only}</style></head><body style="margin:0;background:#17070b;font-family:Arial,Helvetica,sans-serif;color:#2a1216">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#17070b" style="background:#17070b;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fff6e6" style="max-width:520px;background:#fff6e6;border-radius:18px;overflow:hidden">
<tr><td bgcolor="#b3122e" style="background:#b3122e;background-image:linear-gradient(180deg,#d01f3a,#8e0b22);padding:28px 28px 22px;color:#ffffff">
<div style="font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#ffd76a;font-weight:bold">Pipoca com Feijão</div>
<div style="font-size:28px;font-weight:bold;line-height:1.2;margin-top:8px;color:#ffffff">Bem-vindo ao acervo completo! 🫘</div></td></tr>
<tr><td style="padding:26px 28px 8px;font-size:16px;line-height:1.55;color:#2a1216"><p style="margin:0 0 14px">Sua assinatura está ativa. A partir de agora você tem:</p>
<p style="margin:0 0 6px">🎲 <b>Indicações ilimitadas</b> para sortear filmes</p>
<p style="margin:0 0 6px">🎬 Mais de 500 filmes inusitados de mais de 40 países</p>
<p style="margin:0 0 6px">🎞️ Curiosidades de bastidores dos filmes</p>
<p style="margin:0 0 6px">🔎 Busca personalizada e filtros exclusivos</p>
<p style="margin:0 0 6px">💬 Curador no chat: ${CHAT_MENSAL} créditos todo mês para pedir indicações</p>
<p style="margin:0 0 6px">✍️ Comunidade com resenhas e HYPAR</p>
<p style="margin:0 0 18px">🆕 Um acervo em constante descoberta</p>
</td></tr>
<tr><td align="center" style="padding:4px 28px 10px">
<a href="${link}" style="display:inline-block;background:#f2b41f;background-image:linear-gradient(180deg,#ffd76a,#e0a526);color:#3b1a05;text-decoration:none;font-weight:bold;font-size:17px;padding:15px 30px;border-radius:999px">Entrar no acervo</a></td></tr>
<tr><td style="padding:8px 28px 26px;font-size:13px;line-height:1.5;color:#6b4a46">${opts.verify ? 'O botão confirma que este e-mail é seu e protege a sua conta.' : 'O botão já entra na sua conta e vale por 1 hora.'} Depois, é só abrir <a href="${site}" style="color:#b3122e">${site.replace(/^https?:\/\//, '')}</a> e entrar com este e-mail (${email}).<br><br>
Você pode cancelar quando quiser pelo Mercado Pago. Dúvidas? É só responder este e-mail.</td></tr>
</table></td></tr></table></body></html>`;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.MAIL_FROM || MAIL_FROM_PADRAO,
        reply_to: env.MAIL_REPLY_TO || 'contato@pipocacomfeijao.com.br',
        to: [email],
        subject: 'Sua assinatura está ativa · Pipoca com Feijão',
        html,
        // Versão em texto simples: provedores de e-mail confiam mais em mensagens que trazem as duas versões.
        text: `Bem-vindo ao acervo completo do Pipoca com Feijão!\n\nSua assinatura está ativa. A partir de agora você tem:\n- Indicações ilimitadas para sortear filmes\n- Mais de 500 filmes inusitados de mais de 40 países\n- Curiosidades de bastidores dos filmes\n- Busca personalizada e filtros exclusivos\n- Curador no chat, com créditos de presente para conversar\n- Comunidade com resenhas e HYPAR\n- Um acervo em constante descoberta\n\nEntrar no acervo: ${link}\n\nO link já entra na sua conta e vale por 1 hora. Depois, é só abrir ${site} e entrar com este e-mail (${email}).\n\nVocê pode cancelar quando quiser pelo Mercado Pago. Dúvidas? É só responder este e-mail.`,
      }),
    });
    if (!r.ok) { const t = (await r.text()).slice(0, 200); console.log('resend', r.status, t); await mailError(env, 'HTTP ' + r.status + ': ' + t); }
    return r.ok;
  } catch (e) { console.log('resend erro', String(e)); await mailError(env, String(e.message || e)); return false; }
}

// ---------- avisos para o dono ----------
// Registra um acontecimento e manda e-mail para ADMIN_EMAIL. Erros do mesmo tipo
// só geram um e-mail por hora, para não lotar a caixa de entrada.
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export async function notify(env, kind, subject, lines = [], level = 'info') {
  try {
    let recent = [];
    if (level === 'erro') {
      const since = new Date(Date.now() - 3600e3).toISOString();
      recent = (await db(env, `events?kind=eq.${encodeURIComponent(kind)}&created_at=gte.${since}&select=id&limit=1`).catch(() => [])) || [];
    }
    await db(env, 'events', { method: 'POST', body: [{ kind, level, detail: lines.join(' | ').slice(0, 1000) }] }).catch(() => {});
    if (recent.length || !env.RESEND_API_KEY || !env.ADMIN_EMAIL) return;
    const site = (env.SITE_URL || 'https://pipocacomfeijao.com.br').replace(/\/$/, '');
    const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#2a1216;max-width:520px">
<p style="font-size:18px;font-weight:bold;margin:0 0 10px">${esc(subject)}</p>
${lines.map((l) => `<p style="margin:0 0 6px">${esc(l)}</p>`).join('')}
<p style="margin:16px 0 0"><a href="${site}/admin.html" style="color:#b3122e">Abrir o Painel de Controle</a></p></div>`;
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM || MAIL_FROM_PADRAO, to: [adminEmails(env)[0]], reply_to: env.MAIL_REPLY_TO || 'contato@pipocacomfeijao.com.br', subject: `${level === 'erro' ? '[Alerta]' : '[Painel de Controle]'} ${subject}`, html, text: [subject, '', ...lines, '', `Abrir o Painel de Controle: ${site}/admin.html`].join('\n') }),
    });
  } catch (e) { console.log('notify', String(e)); }
}

// ---------- assinatura (compartilhado entre o webhook e o /api/claim) ----------
// Lê a assinatura no Mercado Pago e grava no banco. Devolve a assinatura do MP.
export async function syncPreapproval(env, id) {
  const p = await mp(env, `/preapproval/${id}`);
  let email = lower(p.external_reference || '');
  if (!email.includes('@')) { // referência pode ser o id do usuário: acha pelo id da assinatura, depois pelo id do usuário
    const rows = await db(env, `subscriptions?preapproval_id=eq.${encodeURIComponent(p.id)}&select=email`).catch(() => null);
    const byUser = !(rows && rows[0]) && p.external_reference ? await db(env, `subscriptions?user_id=eq.${encodeURIComponent(p.external_reference)}&select=email`).catch(() => null) : null;
    email = rows && rows[0] ? rows[0].email : byUser && byUser[0] ? byUser[0].email : lower(p.payer_email || '');
  }
  if (!email) return p;
  const prev = await getSub(env, email);
  // Aviso atrasado de OUTRA assinatura desta pessoa (ex.: um checkout antigo cancelado depois que ela assinou de novo):
  // não pode derrubar nem trocar a assinatura atual. Só uma assinatura nova autorizada pode substituir a registrada.
  if (prev && prev.preapproval_id && prev.preapproval_id !== p.id && p.status !== 'authorized') return p;
  const pl = planoDoPreapproval(p);
  // Plano Anual autorizado: bônus de créditos (REWARDS.ANUAL), uma vez por pessoa. Import dinâmico: _creditos.js importa este arquivo.
  const bonusAnual = p.status === 'authorized' && pl.plano === 'anual' ? await import('./_creditos.js').then((m) => m.rewardAnnual(env, email)).catch(() => -1) : -1;
  // 11/12/2026 (Plano do funil, 7.3): assinou até 24 h depois da trilha: +5, uma vez por pessoa (vale nos dois planos)
  if (p.status === 'authorized' && (!prev || prev.status !== 'authorized')) await import('./_creditos.js').then((m) => m.rewardDia1(env, email)).catch(() => -1);
  // Assinatura nova autorizada enquanto a anterior continuava ativa (ex.: migração para a conta do CNPJ, troca de plano):
  // o site CANCELA a anterior sozinho, para não cobrar duas vezes. O acesso já pago continua (a data nunca encolhe).
  if (p.status === 'authorized' && prev && prev.preapproval_id && prev.preapproval_id !== p.id && prev.status === 'authorized') {
    const v = `R$ ${pl.valor.toFixed(2).replace('.', ',')}`;
    try {
      await mp(env, `/preapproval/${encodeURIComponent(prev.preapproval_id)}`, { method: 'PUT', body: { status: 'cancelled' } });
      await notify(env, 'assinatura_trocada', `Assinatura trocada: ${email}`, [`${email} ativou uma assinatura nova (plano ${NOME_PLANO[pl.plano]}, ${v}). A anterior (${prev.preapproval_id}) foi cancelada automaticamente para não cobrar duas vezes.`, ...(bonusAnual >= 0 ? ['Ganhou os 10 créditos do plano Anual.'] : [])]).catch(() => {});
    } catch (e) {
      await notify(env, 'cobranca_duplicada', `Atenção: ${email} tem duas assinaturas ativas`, [`${email} ativou uma assinatura nova (plano ${NOME_PLANO[pl.plano]}, ${v}), mas o site não conseguiu cancelar a anterior (${prev.preapproval_id}). Cancele-a no Mercado Pago para não cobrar duas vezes.`, String(e.message || e).slice(0, 160)], 'erro').catch(() => {});
    }
  }
  await upsertSub(env, {
    email,
    user_id: prev ? prev.user_id : null,
    preapproval_id: p.id,
    status: p.status,
    until: untilFromPreapproval(p, prev ? prev.until : null),
  }, { prev, source: 'mercadopago', reason: prev && prev.status === p.status ? 'renovação ou ajuste da data' : null });
  // Primeira vez que a assinatura fica ativa: manda o e-mail de boas-vindas com o link de acesso.
  if (p.status === 'authorized' && (!prev || prev.status !== 'authorized')) {
    await sendWelcome(env, email);
    await notify(env, 'assinatura_nova', `Nova assinatura: ${email}`, [`${email} assinou o acervo completo no cartão: plano ${NOME_PLANO[pl.plano]}, R$ ${pl.valor.toFixed(2).replace('.', ',')}${pl.meses >= 12 ? ' por ano' : ' por mês'}.`, ...(bonusAnual >= 0 ? ['Ganhou os 10 créditos do plano Anual.'] : [])]);
  } else if (prev && prev.status !== p.status && ['cancelled', 'paused'].includes(p.status)) {
    await notify(env, 'assinatura_' + p.status, `Assinatura ${p.status === 'cancelled' ? 'cancelada' : 'pausada'}: ${email}`,
      [`A assinatura de ${email} foi ${p.status === 'cancelled' ? 'cancelada' : 'pausada'}. O acesso continua até ${prev.until ? new Date(prev.until).toLocaleDateString('pt-BR') : 'o fim do período pago'}.`]);
  }
  return p;
}

// ---------- assinatura sem login ----------
export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function randomToken(bytes = 32) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const authAdmin = (env, path, init = {}) => fetch(`${env.SUPABASE_URL}/auth/v1/admin/${path}`, {
  ...init, headers: { apikey: env.SUPABASE_SERVICE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`, 'content-type': 'application/json', ...(init.headers || {}) },
});
// Garante que a conta existe (cria já confirmada, se preciso) e devolve um código de entrada de uso único.
// fresh = a conta nunca foi usada para entrar; só nesse caso o navegador pode entrar sem abrir o e-mail.
export async function loginCode(env, email, meta = {}) {
  const gen = () => authAdmin(env, 'generate_link', { method: 'POST', body: JSON.stringify({ type: 'magiclink', email }) });
  let r = await gen();
  if (!r.ok) { // conta ainda não existe: cria e tenta de novo
    await authAdmin(env, 'users', { method: 'POST', body: JSON.stringify({ email, email_confirm: true, user_metadata: meta }) });
    r = await gen();
  }
  if (!r.ok) throw new Error('generate_link ' + r.status + ' ' + (await r.text()).slice(0, 160));
  const j = await r.json();
  const props = j.properties || j, user = j.user || j;
  return {
    token_hash: props.hashed_token,
    type: (props.verification_type || 'magiclink') === 'signup' ? 'signup' : 'email',
    fresh: !user.last_sign_in_at,
    id: user.id,
  };
}

// Marca/limpa a conta criada pela assinatura sem login (app_metadata só pode ser mudado pelo servidor).
export async function setAppMeta(env, id, meta) {
  const r = await authAdmin(env, 'users/' + id, { method: 'PUT', body: JSON.stringify({ app_metadata: meta }) });
  if (!r.ok) throw new Error('app_metadata ' + r.status);
}
export async function getAuthUser(env, id) {
  const r = await authAdmin(env, 'users/' + id);
  return r.ok ? r.json() : null;
}
