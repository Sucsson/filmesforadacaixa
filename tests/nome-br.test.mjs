// 11/12/2026 (André): nome no Brasil (public/nomes-br.json) gravado pelo Painel junto com a conferência; vários países fora do Brasil;
// Bandplay na lista de plataformas; Iron Sky (2012) = "Deu a Louca nos Nazis", no Bandplay.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const { PLATAFORMAS, vodPublic } = await import(ROOT + '/functions/_vod.js');
ok(PLATAFORMAS.includes('Bandplay'), 'Bandplay na lista de plataformas do site');
const NB = JSON.parse(fs.readFileSync(ROOT + '/public/nomes-br.json', 'utf8'));
ok(NB['Iron Sky (2012)'] === 'Deu a Louca nos Nazis', 'Iron Sky (2012) aparece como "Deu a Louca nos Nazis"');
ok(vodPublic('Iron Sky (2012)', Date.parse('2026-12-12T12:00:00-03:00')).p.join() === 'Bandplay', 'Iron Sky: onde assistir = Bandplay');
const APP = fs.readFileSync(ROOT + '/public/app.js', 'utf8');
ok(/const base = \(t\) => \(NB\[t\] \|\|/.test(APP) && /fetch\('\/nomes-br\.json'\)/.test(APP) && /\(NB\[d\[0\]\] \|\| ''\)/.test(APP), 'site: mostra o nome no Brasil e acha na busca por ele (a chave do filme não muda)');
// API do Painel: grava o nome e os países (GitHub simulado)
const env = { SUPABASE_URL: 'https://sb', SUPABASE_ANON_KEY: 'k', GITHUB_TOKEN: 'g', ADMIN_EMAIL: 'dono@ex.com' };
let tree = null;
const files = { 'functions/_onde.js': fs.readFileSync(ROOT + '/functions/_onde.js', 'utf8'), 'public/nomes-br.json': '{}\n' };
globalThis.fetch = async (u, init = {}) => { const url = String(u), J = (b) => new Response(JSON.stringify(b), { status: 200 });
  if (url.includes('/auth/v1/user')) return J({ id: 'u', email: 'dono@ex.com' });
  if (url.includes('/git/ref/heads/')) return J({ object: { sha: 'h1' } });
  if (url.includes('/git/commits/h1')) return J({ tree: { sha: 't1' } });
  if (url.includes('/contents/')) { const p = decodeURIComponent(url.split('/contents/')[1].split('?')[0]); return new Response(files[p] ?? '', { status: files[p] == null ? 404 : 200 }); }
  if (url.endsWith('/git/trees')) { tree = JSON.parse(init.body).tree; return J({ sha: 't2' }); }
  if (url.endsWith('/git/commits')) return J({ sha: 'c2' });
  if (url.includes('/git/refs/heads/')) return J({});
  return J([]); };
const V = await import(ROOT + '/functions/api/admin/vod.js');
const post = (b) => V.onRequestPost({ request: new Request('https://s/api/admin/vod', { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify(b) }), env });
let r = await (await post({ titulo: 'Iron Sky (2012)', plataformas: [], fora: [{ pais: 'EUA', s: 'Tubi, Netflix' }, { pais: 'Portugal', s: 'Filmin' }], nomeBr: 'Deu a Louca nos Nazis' })).json();
const onde = tree && tree.find((x) => x.path === 'functions/_onde.js'), nomes = tree && tree.find((x) => x.path === 'public/nomes-br.json');
ok(r.ok && onde && /"Iron Sky \(2012\)": \{"at":"[^"]+","br":\[\],"ex":\{"EUA":\[\{"s":"Tubi"[^\]]*\{"s":"Netflix"[^\]]*\],"Portugal":\[\{"s":"Filmin"/.test(onde.content), 'fora do Brasil: 2 países, plataformas separadas por vírgula viram itens');
ok(nomes && JSON.parse(nomes.content)['Iron Sky (2012)'] === 'Deu a Louca nos Nazis', 'nome no Brasil gravado em public/nomes-br.json no mesmo commit');
tree = null; r = await (await post({ titulo: 'Iron Sky (2012)', plataformas: [{ s: 'Bandplay' }] })).json();
ok(r.ok && tree && !tree.some((x) => x.path === 'public/nomes-br.json'), 'sem mexer no nome, o arquivo de nomes não é tocado');
console.log(f ? `${f} falharam` : 'todos ok'); process.exit(f ? 1 : 0);
