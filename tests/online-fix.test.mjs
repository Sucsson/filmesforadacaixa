// Membros online (09/12/2026): o aviso "rode o etapa14.sql" só aparece quando a tabela falta de verdade.
import fs from 'fs';
const F = new URL('../functions', import.meta.url).pathname;
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
let MODO = 'ok', CRIADA = false, RODOU = 0;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.pathname === '/auth/v1/user') return J({ id: 'd', email: 'dono@ex.com' });
  if (u.host === 'api.supabase.com') { RODOU++; if (/notify pgrst, 'reload schema'/.test(JSON.parse(init.body).query)) CRIADA = true; return J([]); }
  if (u.pathname.startsWith('/rest/v1/presence')) {
    if (MODO === 'falta' && !CRIADA) return J({ code: 'PGRST205', message: "Could not find the table 'public.presence' in the schema cache" }, 404);
    if (MODO === 'erro') return J({ message: 'timeout' }, 500);
    return J((init.method || 'GET') === 'GET' ? [{ kind: 'assinante', page: 'chat', last_seen: new Date().toISOString() }] : null);
  }
  if (u.pathname.startsWith('/rest/v1/events')) return J(null, 201);
  throw new Error('fetch ' + url);
};
const adm = await import(F + '/api/admin/online.js');
const base = { SUPABASE_URL: 'https://abcd.supabase.co', SUPABASE_SERVICE_KEY: 's', SUPABASE_ANON_KEY: 'a', ADMIN_EMAIL: 'dono@ex.com' };
const get = async (env) => (await adm.onRequestGet({ request: new Request('https://x/api/admin/online', { headers: { authorization: 'Bearer t' } }), env })).json();
let j = await get(base); ok(j.ready && j.total === 1, 'tabela existe: mostra os membros online');
MODO = 'erro'; j = await get(base); ok(j.ready && j.erro && !j.falta, 'erro passageiro do banco não pede para rodar o SQL');
MODO = 'falta'; j = await get(base); ok(!j.ready && j.falta === 'tabela' && !RODOU, 'tabela falta e não há SUPABASE_ACCESS_TOKEN: aí sim pede o etapa14.sql');
j = await get({ ...base, SUPABASE_ACCESS_TOKEN: 'tok' }); ok(j.ready && j.total === 1 && RODOU === 1 && CRIADA, 'com SUPABASE_ACCESS_TOKEN: o Painel cria a tabela sozinho e já mostra');
ok(adm.faltaTabela('db GET presence: 404 {"code":"PGRST205"}') && !adm.faltaTabela('db GET presence: 500 timeout'), 'só "tabela não existe" conta como falta');
const S = fs.readFileSync(new URL('../supabase/etapa14.sql', import.meta.url), 'utf8'), H = fs.readFileSync(new URL('../public/admin.html', import.meta.url), 'utf8');
ok(/notify pgrst, 'reload schema'/.test(S), 'etapa14.sql avisa a API do Supabase que a tabela existe');
ok(/Membros online: indisponível agora/.test(H), 'Painel: erro passageiro aparece como "indisponível agora"');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
