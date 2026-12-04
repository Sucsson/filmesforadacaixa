// Funções compartilhadas pelas rotas /api/*.
// Variáveis de ambiente (configuradas no Cloudflare Pages):
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY
//   MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET
//   ADMIN_EMAIL, SITE_URL (ex.: https://filmesforadacaixa.com.br)

export const PRICE = 9.99;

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
    authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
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

export async function mp(env, path, { method = 'GET', body } = {}) {
  const r = await fetch(`https://api.mercadopago.com${path}`, {
    method,
    headers: { authorization: `Bearer ${env.MP_ACCESS_TOKEN}`, 'content-type': 'application/json' },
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
