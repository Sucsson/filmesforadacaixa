import { json, getUser, db, isAdmin, adminEmails } from '../_lib.js';
import { cleanEvent, cleanAttr, EMAIL_KINDS, LOGIN_KINDS } from '../_metricas.js';
import { linkOrigin } from '../_analitica.js';
import { rodarRecuperacao } from '../_recupera.js';
// Métricas de uso (Etapa 5B + Fase 2 do painel). POST { sid, k, s, src, r?, dev?, a? }. Sempre responde 204: métrica nunca atrapalha o site.
//   r   = objeto do evento (filme, busca, filtro) · dev = celular/tablet/computador
//   a   = origem da 1ª visita (UTM completo, domínio de onde veio, página de entrada, aparelho, dia): vai para visitors
// O evento "ativo" só vale com login (o e-mail vem do servidor, nunca do navegador) e liga a origem do navegador à conta.
// 11/12/2026 (Ciclo 3): "uso" (assinante usou um recurso) também só com login; "assinar" guarda o e-mail quando há login.
const BOT = /bot|crawl|spider|slurp|headless|preview|lighthouse/i;
export const onRequestPost = async ({ request, env, waitUntil }) => {
  const none = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  try {
    if (BOT.test(request.headers.get('user-agent') || '')) return none();
    const text = await request.text();
    if (text.length > 1500) return none();
    const body = JSON.parse(text || '{}');
    const row = cleanEvent(body);
    if (!row) return none();
    let user = null;
    if (EMAIL_KINDS.includes(row.kind)) {
      user = (request.headers.get('authorization') ? await getUser(request, env) : null);
      if (!user && LOGIN_KINDS.includes(row.kind)) return none();
    }
    if (user) {
      // o dono é gravado sempre com o 1º e-mail de ADMIN_EMAIL, para as métricas o deixarem de fora
      row.email = isAdmin(user, env) ? adminEmails(env)[0] : user.email;
    }
    const tasks = [save(env, row)];
    const attr = cleanAttr(body.a, row.sid, row.src);
    if (row.kind === 'visita' && attr) tasks.push(db(env, 'visitors?on_conflict=sid', { method: 'POST', body: [attr], prefer: 'resolution=ignore-duplicates,return=minimal' }).catch(() => {}));
    if (user && row.kind === 'ativo' && !isAdmin(user, env)) tasks.push(linkOrigin(env, user.email, row.sid, attr, 'login'));
    await Promise.all(tasks);
    // 11/12/2026: as visitas puxam a sequência de e-mails para quem fez a trilha e não assinou (no máximo 1 rodada a cada 20 min)
    if (row.kind === 'visita' && typeof waitUntil === 'function') waitUntil(rodarRecuperacao(env).catch(() => {}));
  } catch (e) {}
  return none();
};
// Com o etapa8.sql rodado, a regra de "1 por dia" inclui o objeto (ref). Antes dele, grava no formato antigo (sem ref/dev).
async function save(env, row) {
  try {
    await db(env, 'metrics?on_conflict=sid,kind,step,day,ref', { method: 'POST', body: [{ ref: '', ...row }], prefer: 'resolution=ignore-duplicates,return=minimal' });
  } catch (e) {
    if (row.ref) return; // evento novo que precisa do objeto: só depois do SQL
    const { ref, dev, ...old } = row;
    await db(env, 'metrics?on_conflict=sid,kind,step,day', { method: 'POST', body: [old], prefer: 'resolution=ignore-duplicates,return=minimal' }).catch(() => {});
  }
}
export const onRequestGet = () => json({ error: 'use POST' }, 405);
