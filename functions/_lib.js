// Funções compartilhadas pelas rotas /api/*.
// Variáveis de ambiente (configuradas no Cloudflare Pages):
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY
//   MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET
//   ADMIN_EMAIL, SITE_URL (ex.: https://filmesforadacaixa.com.br)

export const PRICE = 9.99;
export const GIRO_PRICE = 2.99; // giro avulso, pago no Pix
export const GIRO_MAX = 10;     // máximo de giros por compra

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
  return { id: u.id, email: lower(u.email) };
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
  if (!String(pay.external_reference || '').startsWith('giros:')) return false;
  const rows = await db(env, `pix_orders?id=eq.${encodeURIComponent(String(pay.id))}&credited=eq.false`, {
    method: 'PATCH',
    body: { credited: true, status: 'approved', paid_at: new Date().toISOString() },
    prefer: 'return=representation',
  });
  if (!rows || !rows.length) return false;
  await rpc(env, 'add_credits', { p_email: rows[0].email, p_qty: rows[0].qty });
  return true;
}

// Segunda-feira da semana atual, no horário de Brasília (AAAA-MM-DD).
export function weekKey(now = Date.now()) {
  const d = new Date(now - 3 * 3600e3);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

// Saldo de giros de quem está logado.
export async function spinStatus(env, email) {
  const [rows, credits] = await Promise.all([
    db(env, `free_spins?email=eq.${encodeURIComponent(email)}&select=welcome_left,last_free_week`),
    getCredits(env, email),
  ]);
  const r = rows && rows[0];
  const welcome = r ? r.welcome_left : 3;
  const weekly = welcome === 0 && (!r || r.last_free_week !== weekKey());
  return { welcome, weekly, credits };
}
