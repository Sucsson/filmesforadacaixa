// Painel > 🗄️ Supabase: lista de SQL a rodar (situação de cada um), texto do arquivo vindo do GitHub e o botão Copiar SQL.
import fs from 'fs';
const F = new URL('../functions', import.meta.url).pathname;
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const env = { SUPABASE_URL: 'https://abcxyz.supabase.co', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_KEY: 's', ADMIN_EMAIL: 'dono@site.test', GITHUB_TOKEN: 'gh' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
let GH = [], SBQ = [], CRIADA = false;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.pathname === '/auth/v1/user') { const t = (init.headers.authorization || '').slice(7); return t === 'dono' ? J({ id: 'd', email: 'dono@site.test' }) : t === 'ana' ? J({ id: 'a', email: 'ana@ex.com' }) : J({}, 401); }
  if (u.host === 'abcxyz.supabase.co') { const tb = u.pathname.split('/').pop(); return (['metrics', 'suggestions'].includes(tb) || (tb === 'cine_profiles' && !CRIADA)) ? J({ message: 'relation does not exist' }, 404) : J([]); }
  if (u.host === 'api.supabase.com') { SBQ.push({ url: String(url), h: init.headers, body: JSON.parse(init.body) }); if (init.headers.authorization === 'Bearer ruim') return new Response('{"message":"Unauthorized"}', { status: 401 }); CRIADA = true; return new Response('[]', { status: 201 }); }
  if (u.host === 'api.github.com') { GH.push({ url: String(url), h: init.headers }); return new Response(u.pathname.endsWith('etapa6d.sql') ? 'create table if not exists public.cine_profiles (...);' : 'x', { status: 200 }); }
  throw new Error('fetch não simulado ' + url);
};
const E = await import(F + '/api/admin/sql.js');
const call = async (tok, qs = '') => { const r = await E.onRequestGet({ request: new Request('https://site.test/api/admin/sql' + qs, { headers: { authorization: 'Bearer ' + tok } }), env }); return { s: r.status, j: await r.json() }; };
ok((await call('ana')).s === 403, 'só o dono');
let r = await call('dono');
const st = Object.fromEntries(r.j.files.map((f) => [f.k, f.st]));
ok(st.etapa6d === 'pendente' && st.etapa5 === 'pendente' && st.etapa1 === 'ok' && st.sugestoes === 'pendente' && st.etapa6 === 'depende', 'situação de cada arquivo: pendente, rodado ou esperando outro');
ok(r.j.editor === 'https://supabase.com/dashboard/project/abcxyz/sql/new' && r.j.github.includes('Sucsson/filmesforadacaixa/blob/main/'), 'link direto do SQL Editor do projeto e do GitHub');
r = await call('dono', '?f=etapa6d');
ok(r.s === 200 && /cine_profiles/.test(r.j.sql) && GH[0].url.includes('/contents/supabase/etapa6d.sql?ref=main') && GH[0].h.authorization === 'Bearer gh', 'Copiar SQL: texto do arquivo vem do GitHub');
ok((await call('dono', '?f=../../segredo')).s === 404, 'só arquivos da lista (nada de caminho solto)');
// ▶️ Rodar no Supabase
const post = async (tok, body, e2 = env) => { const r = await E.onRequestPost({ request: new Request('https://site.test/api/admin/sql', { method: 'POST', headers: { authorization: 'Bearer ' + tok }, body: JSON.stringify(body) }), env: e2 }); return { s: r.status, j: await r.json() }; };
ok((await call('dono')).j.rodar === false && (await post('dono', { f: 'etapa6d' })).s === 503 && !SBQ.length, 'sem o SUPABASE_ACCESS_TOKEN: ▶️ Rodar avisa que falta ligar (nada é enviado)');
const envT = { ...env, SUPABASE_ACCESS_TOKEN: 'sbp_ok' };
ok((await post('ana', { f: 'etapa6d' }, envT)).s === 403 && (await post('dono', { f: '../x' }, envT)).s === 404 && !SBQ.length, 'só o dono e só arquivos da lista');
r = await post('dono', { f: 'etapa6d' }, envT);
ok(r.s === 200 && r.j.conferido && SBQ[0].url === 'https://api.supabase.com/v1/projects/abcxyz/database/query' && SBQ[0].h.authorization === 'Bearer sbp_ok' && /cine_profiles/.test(SBQ[0].body.query), '▶️ Rodar: lê o arquivo no GitHub, roda no projeto certo e confere a tabela');
ok((await post('dono', { f: 'etapa6d' }, { ...env, SUPABASE_ACCESS_TOKEN: 'ruim' })).s === 401, 'token recusado pelo Supabase: avisa para trocar');
const AV = await import(F + '/_avisos.js');
ok((await call('dono')).j.links.CF_SEGREDOS === 'https://dash.cloudflare.com/?to=/:account/pages/view/filmesforadacaixa/settings/environment-variables' && /\$\{esc\(j\.links\.SB_TOKENS\)\}/.test(fs.readFileSync(new URL('../public/admin.html', import.meta.url), 'utf8')), 'passos para ligar o ▶️ Rodar com links diretos (Supabase e Cloudflare)');
const sg = AV.montarAvisos({ env: {} }).find((a) => a.id === 'segredo:GITHUB_TOKEN');
ok(sg.link === AV.LINKS.CF_SEGREDOS && /Abrir no \$\{/.test(fs.readFileSync(new URL('../public/admin.html', import.meta.url), 'utf8')), 'aviso de segredo faltando traz o link direto do Cloudflare');
const { SQLS } = await import(F + '/_avisos.js');
ok(SQLS.every(([, arq]) => fs.existsSync(new URL('../' + arq, import.meta.url))), 'todo arquivo da lista existe no repositório');
const sqlFiles = fs.readdirSync(new URL('../supabase', import.meta.url)).filter((x) => /^(etapa|sugestoes)/.test(x));
ok(sqlFiles.every((x) => SQLS.some(([, arq]) => arq === 'supabase/' + x)), 'todo SQL novo de etapa está na lista (aparece na aba e no 🔔)');
const ADM = fs.readFileSync(new URL('../public/admin.html', import.meta.url), 'utf8');
ok(/href="#supabase"><i>🗄️<\/i>Supabase<b class="sqn" id="sqlN"/.test(ADM) && /id="sqlCard"/.test(ADM) && /drawSql\(\)/.test(ADM) && /▶️ Rodar no Supabase/.test(ADM) && /📋 Colar no Supabase/.test(ADM) && /navigator\.clipboard\.writeText\(r\.sql\)/.test(ADM), 'Painel: aba Supabase no menu com contador, ▶️ Rodar e 📋 Colar no Supabase');
ok(/data-sqc="\$\{esc\(f\.k\)\}"\$\{j\.rodar \? ' hidden' : ''\}/.test(ADM) && /c\.hidden = false; \} \/\/ deu erro/.test(ADM) && /\.sqb button\[hidden\]\{display:none\}/.test(ADM), 'Painel: com o ▶️ Rodar ligado, o 📋 Colar só aparece se o Rodar der erro');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
