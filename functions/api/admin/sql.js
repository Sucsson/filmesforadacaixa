import { json, getUser, isAdmin, db } from '../../_lib.js';
import { SQLS, sqlStatus, LINKS } from '../../_avisos.js';
import { SUG } from '../../_sugestoes.js';
// Painel > 🗄️ Supabase: os arquivos SQL que o dono precisa rodar no Supabase (copiar do GitHub e colar no SQL Editor).
// GET: lista com a situação de cada um (pendente / rodado / depende de outro) e o link do SQL Editor do projeto.
// GET ?f=chave: o texto do arquivo, lido do GitHub (com GITHUB_TOKEN; sem ele, tenta o endereço público).
// POST { f: chave }: roda o arquivo no Supabase com um toque (precisa do segredo SUPABASE_ACCESS_TOKEN no Cloudflare).
const ref = (env) => (String(env.SUPABASE_URL || '').match(/https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1] || '';
// Texto do arquivo, lido do GitHub (com GITHUB_TOKEN; sem ele, o endereço público).
async function lerSql(env, it) {
  const repo = env.GITHUB_REPO || SUG.REPO, br = env.GITHUB_BRANCH || SUG.BRANCH;
  const r = env.GITHUB_TOKEN
    ? await fetch(`https://api.github.com/repos/${repo}/contents/${it[1]}?ref=${br}`, { headers: { authorization: 'Bearer ' + env.GITHUB_TOKEN, accept: 'application/vnd.github.raw+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'pipoca-com-feijao-painel' } })
    : await fetch(`https://raw.githubusercontent.com/${repo}/${br}/${it[1]}`);
  if (!r.ok) throw new Error('github ' + r.status);
  return r.text();
}
const status = (env) => sqlStatus((p) => db(env, p).then((x) => x || []).catch(() => null));

export const onRequestGet = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  const repo = env.GITHUB_REPO || SUG.REPO, br = env.GITHUB_BRANCH || SUG.BRANCH;
  const f = new URL(request.url).searchParams.get('f');
  if (f) {
    const it = SQLS.find(([k]) => k === f);
    if (!it) return json({ error: 'arquivo' }, 404);
    try { return json({ file: it[1], sql: await lerSql(env, it) }); } catch (e) { return json({ error: 'github' }, 502); }
  }
  const sql = await status(env), pr = ref(env);
  return json({
    editor: pr ? `https://supabase.com/dashboard/project/${pr}/sql/new` : 'https://supabase.com/dashboard',
    github: `https://github.com/${repo}/blob/${br}/`,
    links: LINKS,
    rodar: !!env.SUPABASE_ACCESS_TOKEN, // botão "Rodar no Supabase" ligado
    files: SQLS.map(([k, arq, parte]) => ({ k, arq, parte, st: sql[k] === true ? 'ok' : sql[k] === false ? 'pendente' : 'depende' })),
  });
};

// POST { f }: roda o arquivo direto no Supabase (Management API), com o token pessoal SUPABASE_ACCESS_TOKEN.
// Só arquivos da lista, lidos do repositório (nunca texto vindo do navegador). Depois confere se a tabela apareceu.
export const onRequestPost = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  if (!env.SUPABASE_ACCESS_TOKEN) return json({ error: 'token' }, 503);
  const b = await request.json().catch(() => ({}));
  const it = SQLS.find(([k]) => k === b.f);
  if (!it) return json({ error: 'arquivo' }, 404);
  const pr = ref(env); if (!pr) return json({ error: 'projeto' }, 503);
  let query; try { query = await lerSql(env, it); } catch (e) { return json({ error: 'github' }, 502); }
  let r, txt = '';
  try {
    r = await fetch(`https://api.supabase.com/v1/projects/${pr}/database/query`, { method: 'POST', headers: { authorization: 'Bearer ' + env.SUPABASE_ACCESS_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify({ query }) });
    txt = await r.text();
  } catch (e) { return json({ error: 'supabase', msg: 'sem resposta' }, 502); }
  if (!r.ok) return json({ error: 'supabase', status: r.status, msg: txt.slice(0, 300) }, r.status === 401 || r.status === 403 ? 401 : 502);
  const st = (await status(env))[it[0]];
  db(env, 'events', { method: 'POST', body: [{ kind: 'sql_rodado', level: 'info', detail: it[1] }] }).catch(() => {});
  return json({ ok: true, file: it[1], conferido: st === true });
};
