import { json, getUser, isAdmin, db } from '../../_lib.js';
import { SQLS, sqlStatus } from '../../_avisos.js';
import { SUG } from '../../_sugestoes.js';
// Painel > 🗄️ Supabase: os arquivos SQL que o dono precisa rodar no Supabase (copiar do GitHub e colar no SQL Editor).
// GET: lista com a situação de cada um (pendente / rodado / depende de outro) e o link do SQL Editor do projeto.
// GET ?f=chave: o texto do arquivo, lido do GitHub (com GITHUB_TOKEN; sem ele, tenta o endereço público).
export const onRequestGet = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  const repo = env.GITHUB_REPO || SUG.REPO, br = env.GITHUB_BRANCH || SUG.BRANCH;
  const f = new URL(request.url).searchParams.get('f');
  if (f) {
    const it = SQLS.find(([k]) => k === f);
    if (!it) return json({ error: 'arquivo' }, 404);
    try {
      const r = env.GITHUB_TOKEN
        ? await fetch(`https://api.github.com/repos/${repo}/contents/${it[1]}?ref=${br}`, { headers: { authorization: 'Bearer ' + env.GITHUB_TOKEN, accept: 'application/vnd.github.raw+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'pipoca-com-feijao-painel' } })
        : await fetch(`https://raw.githubusercontent.com/${repo}/${br}/${it[1]}`);
      if (!r.ok) return json({ error: 'github', status: r.status }, 502);
      return json({ file: it[1], sql: await r.text() });
    } catch (e) { return json({ error: 'github' }, 502); }
  }
  const sql = await sqlStatus((p) => db(env, p).then((x) => x || []).catch(() => null));
  const ref = (String(env.SUPABASE_URL || '').match(/https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1] || '';
  return json({
    editor: ref ? `https://supabase.com/dashboard/project/${ref}/sql/new` : 'https://supabase.com/dashboard',
    github: `https://github.com/${repo}/blob/${br}/`,
    files: SQLS.map(([k, arq, parte]) => ({ k, arq, parte, st: sql[k] === true ? 'ok' : sql[k] === false ? 'pendente' : 'depende' })),
  });
};
