import { getUser, db, isAdmin } from '../_lib.js';
import { limparSinal } from '../_presenca.js';
// Sinal de "estou no site" (1 por minuto por aba visível). POST { sid, k, p }. Sempre 204: nunca atrapalha o site.
// O dono não conta (o navegador dele nem manda; e, se mandar com login, o servidor ignora).
const BOT = /bot|crawl|spider|slurp|headless|preview|lighthouse/i;
export const onRequestPost = async ({ request, env }) => {
  const none = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  try {
    if (BOT.test(request.headers.get('user-agent') || '')) return none();
    const text = await request.text(); if (text.length > 400) return none();
    const row = limparSinal(JSON.parse(text || '{}')); if (!row) return none();
    if (request.headers.get('authorization')) { const u = await getUser(request, env); if (u && isAdmin(u, env)) return none(); if (!u) row.kind = 'visitante'; }
    else row.kind = 'visitante';
    await db(env, 'presence?on_conflict=sid', { method: 'POST', body: [{ ...row, last_seen: new Date().toISOString() }], prefer: 'resolution=merge-duplicates,return=minimal' }).catch(() => {});
  } catch (e) {}
  return none();
};
