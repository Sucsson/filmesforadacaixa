// Funções compartilhadas pelas rotas /api/*.
// Variáveis de ambiente (configuradas no Cloudflare Pages):
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY
//   MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET
//   ADMIN_EMAIL, SITE_URL (ex.: https://filmesforadacaixa.com.br)

export const PRICE = 9.99;
export const GIRO_PRICE = 2.99; // giro avulso, pago no Pix
export const GIRO_MAX = 10;     // máximo de giros por compra
// Chat de indicação: pacotes de perguntas vendidos no Pix e presente para assinantes.
export const CHAT_PACKS = { 5: 1.99, 50: 12.90 };
export const CHAT_GIFT = 10;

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

export const isAdmin = (user, env) => !!user && lower(env.ADMIN_EMAIL) !== '' && user.email === lower(env.ADMIN_EMAIL);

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

export async function upsertSub(env, row) {
  row.updated_at = new Date().toISOString();
  return db(env, 'subscriptions?on_conflict=email', {
    method: 'POST',
    body: [row],
    prefer: 'resolution=merge-duplicates,return=representation',
  });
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

export async function mp(env, path, { method = 'GET', body, headers = {} } = {}) {
  const r = await fetch(`https://api.mercadopago.com${path}`, {
    method,
    headers: { authorization: `Bearer ${env.MP_ACCESS_TOKEN}`, 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) throw new Error(`mp ${method} ${path}: ${r.status} ${text}`);
  return data;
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

// ---------- giros avulsos (Pix) ----------
export async function rpc(env, fn, args) {
  return db(env, `rpc/${fn}`, { method: 'POST', body: args });
}

export async function getCredits(env, email) {
  const rows = await db(env, `credits?email=eq.${encodeURIComponent(email)}&select=balance`);
  return rows && rows[0] ? rows[0].balance : 0;
}

// Credita os giros de um pagamento Pix aprovado. Seguro contra repetição:
// só quem consegue marcar o pedido como "credited" soma os giros.
export async function creditPixPayment(env, pay) {
  if (!pay || pay.status !== 'approved') return false;
  const ref = String(pay.external_reference || '');
  const isChat = ref.startsWith('chat:');
  if (!ref.startsWith('giros:') && !isChat) return false;
  const rows = await db(env, `pix_orders?id=eq.${encodeURIComponent(String(pay.id))}&credited=eq.false`, {
    method: 'PATCH',
    body: { credited: true, status: 'approved', paid_at: new Date().toISOString() },
    prefer: 'return=representation',
  });
  if (!rows || !rows.length) return false;
  if (isChat) await rpc(env, 'add_chat_credits', { p_email: rows[0].email, p_qty: rows[0].qty });
  else await rpc(env, 'add_credits', { p_email: rows[0].email, p_qty: rows[0].qty });
  const o = rows[0], brl = 'R$ ' + Number(o.amount).toFixed(2).replace('.', ',');
  await notify(env, 'pix_pago', `Compra no Pix: ${brl}`, [`${o.email} comprou ${o.qty} ${isChat ? 'créditos do chat' : o.qty === 1 ? 'indicação' : 'indicações'} por ${brl}.`]);
  return true;
}

// Saldo de perguntas ao chat. Assinante ativo ganha o presente de boas-vindas uma única vez.
export async function chatStatus(env, user) {
  let gift = false;
  try {
    if (await canSeeCatalog(user, env)) gift = !!(await rpc(env, 'give_chat_gift', { p_email: user.email, p_qty: CHAT_GIFT }));
    const rows = await db(env, `chat_credits?email=eq.${encodeURIComponent(user.email)}&select=balance`);
    return { chat: rows && rows[0] ? rows[0].balance : 0, gift, ready: true };
  } catch (e) {
    return { chat: 0, gift: false, ready: false }; // tabelas do chat ainda não criadas no Supabase
  }
}

// Mês atual no horário de Brasília (AAAA-MM). Define o giro grátis do mês.
export function monthKey(now = Date.now()) {
  return new Date(now - 3 * 3600e3).toISOString().slice(0, 7);
}

// Indicações grátis: 3 de boas-vindas (valem 1 mês) e, a partir do mês seguinte ao cadastro,
// mais 1 grátis por mês (vale só no próprio mês). As duas podem existir juntas.
const monthlyOk = (row, createdAt) => {
  const now = monthKey();
  if (createdAt && monthKey(new Date(createdAt).getTime()) === now) return false; // mês do cadastro: só as de boas-vindas
  if (!row) return !!createdAt; // ainda não usou nada: ganha a do mês se o cadastro foi em mês anterior
  return row.last_free_week !== now;
};

// As 3 de boas-vindas valem por 1 mês a partir do cadastro.
export const welcomeUntil = (createdAt) => {
  if (!createdAt) return null;
  const d = new Date(createdAt); d.setMonth(d.getMonth() + 1); return d.toISOString();
};
const welcomeExpired = (createdAt) => { const u = welcomeUntil(createdAt); return !!u && Date.now() > new Date(u).getTime(); };

// Saldo de indicações de quem está logado.
export async function spinStatus(env, email, createdAt = null) {
  const [rows, credits] = await Promise.all([
    db(env, `free_spins?email=eq.${encodeURIComponent(email)}&select=welcome_left,last_free_week`),
    getCredits(env, email),
  ]);
  const r = rows && rows[0];
  const expired = welcomeExpired(createdAt);
  const welcome = expired ? 0 : r ? r.welcome_left : 3;
  const monthly = monthlyOk(r, createdAt);
  return { welcome, welcome_until: welcome ? welcomeUntil(createdAt) : null, monthly, credits };
}

// Gasta 1 indicação. Primeiro a do mês (porque expira), depois boas-vindas, depois comprada.
export async function useSpin(env, user) {
  const e = user.email, now = monthKey();
  const rows = await db(env, `free_spins?email=eq.${encodeURIComponent(e)}&select=welcome_left,last_free_week`);
  if (monthlyOk(rows && rows[0], user.created_at)) {
    if (!rows || !rows[0]) await db(env, 'free_spins?on_conflict=email', { method: 'POST', body: { email: e }, prefer: 'resolution=ignore-duplicates' });
    const got = await db(env, `free_spins?email=eq.${encodeURIComponent(e)}&or=(last_free_week.is.null,last_free_week.neq.${now})`, {
      method: 'PATCH', body: { last_free_week: now, updated_at: new Date().toISOString() }, prefer: 'return=representation',
    });
    if (got && got.length) return { ok: true, source: 'monthly' };
  }
  // Boas-vindas vencidas: zera antes de gastar, para cair na comprada.
  if (welcomeExpired(user.created_at) && (!rows || !rows[0] || rows[0].welcome_left > 0)) {
    if (!rows || !rows[0]) await db(env, 'free_spins?on_conflict=email', { method: 'POST', body: { email: e, welcome_left: 0 }, prefer: 'resolution=ignore-duplicates' });
    else await db(env, `free_spins?email=eq.${encodeURIComponent(e)}`, { method: 'PATCH', body: { welcome_left: 0, updated_at: new Date().toISOString() } });
  }
  return rpc(env, 'use_spin', { p_email: e, p_week: now });
}

// ---------- e-mail de boas-vindas ao assinante ----------
// Precisa do segredo RESEND_API_KEY no Cloudflare. MAIL_FROM é opcional.
async function magicLink(env, email, site) {
  try {
    const r = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/generate_link`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_SERVICE_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'magiclink', email, redirect_to: site + '/' }),
    });
    if (!r.ok) { console.log('generate_link', r.status, (await r.text()).slice(0, 200)); return null; }
    const j = await r.json();
    return j.action_link || (j.properties && j.properties.action_link) || null;
  } catch (e) { console.log('generate_link erro', String(e)); return null; }
}

export async function sendWelcome(env, email, opts = {}) {
  if (!env.RESEND_API_KEY || !email || !email.includes('@')) return false;
  const site = (env.SITE_URL || 'https://filmesforadacaixa.com.br').replace(/\/$/, '');
  // opts.verify: assinatura feita sem login. O botão confirma que o e-mail é seu (sem link mágico,
  // para não invalidar a entrada automática que acabou de acontecer no navegador de quem pagou).
  const link = opts.verify ? `${site}/?v=${encodeURIComponent(opts.verify)}` : (await magicLink(env, email, site)) || site + '/';
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><style>:root{color-scheme:light only;supported-color-schemes:light only}</style></head><body style="margin:0;background:#17070b;font-family:Arial,Helvetica,sans-serif;color:#2a1216">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#17070b" style="background:#17070b;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fff6e6" style="max-width:520px;background:#fff6e6;border-radius:18px;overflow:hidden">
<tr><td bgcolor="#b3122e" style="background:#b3122e;background-image:linear-gradient(180deg,#d01f3a,#8e0b22);padding:28px 28px 22px;color:#ffffff">
<div style="font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#ffd76a;font-weight:bold">Filmes Fora da Caixa</div>
<div style="font-size:28px;font-weight:bold;line-height:1.2;margin-top:8px;color:#ffffff">Bem-vindo ao acervo completo! 🍿</div></td></tr>
<tr><td style="padding:26px 28px 8px;font-size:16px;line-height:1.55;color:#2a1216"><p style="margin:0 0 14px">Sua assinatura está ativa. A partir de agora você tem:</p>
<p style="margin:0 0 6px">🎲 <b>Indicações ilimitadas</b> para sortear filmes</p>
<p style="margin:0 0 6px">🎬 Mais de 500 filmes inusitados de mais de 40 países</p>
<p style="margin:0 0 6px">🎞️ Curiosidades de bastidores dos filmes</p>
<p style="margin:0 0 6px">🔎 Busca personalizada e filtros exclusivos</p>
<p style="margin:0 0 18px">🆕 Novos títulos e curiosidades toda semana</p>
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
        from: env.MAIL_FROM || 'Filmes Fora da Caixa <contato@filmesforadacaixa.com.br>',
        reply_to: env.MAIL_REPLY_TO || 'contato@filmesforadacaixa.com.br',
        to: [email],
        subject: 'Sua assinatura está ativa · Filmes Fora da Caixa',
        html,
        // Versão em texto simples: provedores de e-mail confiam mais em mensagens que trazem as duas versões.
        text: `Bem-vindo ao acervo completo do Filmes Fora da Caixa!\n\nSua assinatura está ativa. A partir de agora você tem:\n- Indicações ilimitadas para sortear filmes\n- Mais de 500 filmes inusitados de mais de 40 países\n- Curiosidades de bastidores dos filmes\n- Busca personalizada e filtros exclusivos\n- Novos títulos e curiosidades toda semana\n\nEntrar no acervo: ${link}\n\nO link já entra na sua conta e vale por 1 hora. Depois, é só abrir ${site} e entrar com este e-mail (${email}).\n\nVocê pode cancelar quando quiser pelo Mercado Pago. Dúvidas? É só responder este e-mail.`,
      }),
    });
    if (!r.ok) console.log('resend', r.status, (await r.text()).slice(0, 200));
    return r.ok;
  } catch (e) { console.log('resend erro', String(e)); return false; }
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
    const site = (env.SITE_URL || 'https://filmesforadacaixa.com.br').replace(/\/$/, '');
    const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#2a1216;max-width:520px">
<p style="font-size:18px;font-weight:bold;margin:0 0 10px">${esc(subject)}</p>
${lines.map((l) => `<p style="margin:0 0 6px">${esc(l)}</p>`).join('')}
<p style="margin:16px 0 0"><a href="${site}/admin.html" style="color:#b3122e">Abrir o Painel</a></p></div>`;
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM || 'Filmes Fora da Caixa <contato@filmesforadacaixa.com.br>', to: [env.ADMIN_EMAIL], reply_to: env.MAIL_REPLY_TO || 'contato@filmesforadacaixa.com.br', subject: `${level === 'erro' ? '[Alerta]' : '[Painel]'} ${subject}`, html, text: [subject, '', ...lines, '', `Abrir o Painel: ${site}/admin.html`].join('\n') }),
    });
  } catch (e) { console.log('notify', String(e)); }
}

// ---------- assinatura (compartilhado entre o webhook e o /api/claim) ----------
// Lê a assinatura no Mercado Pago e grava no banco. Devolve a assinatura do MP.
export async function syncPreapproval(env, id) {
  const p = await mp(env, `/preapproval/${id}`);
  let email = lower(p.external_reference || '');
  if (!email.includes('@')) { // referência pode ser o id do usuário: acha pelo id da assinatura
    const rows = await db(env, `subscriptions?preapproval_id=eq.${encodeURIComponent(p.id)}&select=email`).catch(() => null);
    email = rows && rows[0] ? rows[0].email : lower(p.payer_email || '');
  }
  if (!email) return p;
  const prev = await getSub(env, email);
  await upsertSub(env, {
    email,
    user_id: prev ? prev.user_id : null,
    preapproval_id: p.id,
    status: p.status,
    until: untilFromPreapproval(p, prev ? prev.until : null),
  });
  // Primeira vez que a assinatura fica ativa: manda o e-mail de boas-vindas com o link de acesso.
  if (p.status === 'authorized' && (!prev || prev.status !== 'authorized')) {
    await sendWelcome(env, email);
    await notify(env, 'assinatura_nova', `Nova assinatura: ${email}`, [`${email} assinou o acervo completo no cartão.`]);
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
