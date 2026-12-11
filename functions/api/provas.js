// 11/12/2026: trechos reais de resenhas (sem e-mail, sem spoiler, sem o nome do filme) para a página pública. Ver functions/_provas.js.
import { db, json, adminEmails } from '../_lib.js';
import { escolherProvas } from '../_provas.js';
export const onRequestGet = async ({ env }) => {
  try {
    const [posts, perfis] = await Promise.all([
      db(env, 'posts?kind=eq.review&status=eq.ok&spoiler=eq.false&select=email,film,body,hypes,created_at,kind,status,spoiler&order=hypes.desc,created_at.desc&limit=300'),
      db(env, 'profiles?select=email,nick,banned'),
    ]);
    return json({ provas: escolherProvas(posts, perfis, { fora: adminEmails(env) }) }, 200, { 'cache-control': 'public, max-age=600' });
  } catch (e) { return json({ provas: [] }, 200, { 'cache-control': 'public, max-age=120' }); }
};
