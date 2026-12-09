import { json, getUser, isAdmin, db } from '../../_lib.js';
import { contarOnline } from '../../_presenca.js';
// Painel: membros online agora (sinal nos últimos 2 minutos). Também apaga sinais com mais de 1 dia.
// 09/12/2026: só pede "rode o etapa14.sql" quando a tabela falta de verdade. Com SUPABASE_ACCESS_TOKEN, o Painel cria a
// tabela sozinho (mesmo conteúdo do etapa14.sql) e avisa a API do Supabase para enxergá-la. Outros erros não viram esse aviso.
const CRIAR = `create table if not exists public.presence (sid text primary key, last_seen timestamptz not null default now(),
  kind text not null default 'visitante' check (kind in ('visitante', 'gratis', 'assinante')), page text);
create index if not exists presence_last_seen_idx on public.presence (last_seen desc);
alter table public.presence enable row level security;
revoke all on public.presence from anon, authenticated;
notify pgrst, 'reload schema';`;
export const faltaTabela = (msg) => /PGRST205|42P01|schema cache|does not exist|: 404 /i.test(String(msg));
let tentou = 0;
async function criar(env) {
  const pr = (String(env.SUPABASE_URL || '').match(/https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1];
  if (!env.SUPABASE_ACCESS_TOKEN || !pr || Date.now() - tentou < 10 * 60e3) return false;
  tentou = Date.now();
  const r = await fetch(`https://api.supabase.com/v1/projects/${pr}/database/query`, { method: 'POST', headers: { authorization: 'Bearer ' + env.SUPABASE_ACCESS_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify({ query: CRIAR }) }).catch(() => null);
  if (r && r.ok) db(env, 'events', { method: 'POST', body: [{ kind: 'sql_rodado', level: 'info', detail: 'presence (automático, Membros online)' }] }).catch(() => {});
  return !!(r && r.ok);
}
const ler = (env) => db(env, `presence?last_seen=gte.${encodeURIComponent(new Date(Date.now() - 10 * 60e3).toISOString())}&select=kind,page,last_seen&limit=5000`);
export const onRequestGet = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  const ok = (rows) => {
    db(env, `presence?last_seen=lt.${encodeURIComponent(new Date(Date.now() - 864e5).toISOString())}`, { method: 'DELETE', prefer: 'return=minimal' }).catch(() => {});
    return json({ ready: true, ...contarOnline(rows || []) }, 200, { 'cache-control': 'no-store' });
  };
  try { return ok(await ler(env)); } catch (e) {
    const msg = String(e.message || e);
    if (!faltaTabela(msg)) { console.log('online', msg.slice(0, 300)); return json({ ready: true, erro: true, total: 0, tipos: {}, paginas: {}, min: 2 }, 200, { 'cache-control': 'no-store' }); }
    if (await criar(env)) { await new Promise((r) => setTimeout(r, 1500)); try { return ok(await ler(env)); } catch (e2) {} }
    return json({ ready: false, falta: 'tabela' });
  }
};
