import { json, getUser, db, isAdmin, adminEmails } from '../_lib.js';
import { cleanEvent } from '../_metricas.js';
// Métricas de uso (Etapa 5B). POST { sid, k, s, src }. Sempre responde 204: métrica nunca atrapalha o site.
// O evento "ativo" só vale com login (o e-mail vem do servidor, nunca do navegador).
const BOT = /bot|crawl|spider|slurp|headless|preview|lighthouse/i;
export const onRequestPost = async ({ request, env }) => {
  const none = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  try {
    if (BOT.test(request.headers.get('user-agent') || '')) return none();
    const text = await request.text();
    if (text.length > 400) return none();
    const row = cleanEvent(JSON.parse(text || '{}'));
    if (!row) return none();
    if (row.kind === 'ativo') {
      const user = await getUser(request, env);
      if (!user) return none();
      // o dono é gravado sempre com o 1º e-mail de ADMIN_EMAIL, para as métricas o deixarem de fora
      row.email = isAdmin(user, env) ? adminEmails(env)[0] : user.email;
    }
    await db(env, 'metrics?on_conflict=sid,kind,step,day', { method: 'POST', body: [row], prefer: 'resolution=ignore-duplicates,return=minimal' }).catch(() => {});
  } catch (e) {}
  return none();
};
export const onRequestGet = () => json({ error: 'use POST' }, 405);
