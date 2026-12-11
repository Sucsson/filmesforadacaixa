import { json, getUser, db, canSeeCatalog, isAdmin } from '../_lib.js';
import { TETO, tetoDoDia } from '../_teto_ia.js';
import { PERFIL, INSTR, evidencia, limpar, paraTela, anotar, nuance, baseOf, temBase, deveGerar, falta } from '../_perfil.js';
// Etapa 6D: Meu Perfil Cinematográfico (área privada; nunca gasta créditos).
// Decisão do André (08/12/2026): fica disponível na CONTA GRÁTIS também. Não exigir assinatura aqui (teste em tests/etapa6d-perfil.test.mjs).
// GET  (?force=1): devolve o perfil; gera/atualiza com a IA quando há histórico novo (processamento interno, sem cobrança).
// POST { action: 'item', id, s: 'ok'|'fix'|'no'|'', txt } ou { action: 'nuance', txt }: respostas da pessoa ao perfil.
// DELETE: apaga o perfil e as respostas (direito do titular, LGPD).
// Precisa do supabase/etapa6d.sql (tabela cine_profiles). Até rodar, responde { ready: false }.
const enc = encodeURIComponent;
const getRow = async (env, email) => { const r = await db(env, `cine_profiles?email=eq.${enc(email)}&select=*`); return (r && r[0]) || null; }; // lança se a tabela não existe
const save = (env, row) => db(env, 'cine_profiles?on_conflict=email', { method: 'POST', body: [row], prefer: 'resolution=merge-duplicates' });
const notasNovas = (row) => !!row && Object.values((row.notas && row.notas.itens) || {}).concat((row.notas && row.notas.nuances) || []).some((n) => n.at && n.at > (row.updated_at || ''));
import { trilhaTexto } from '../_trilha.js';

async function loadEv(env, user) {
  const e = enc(user.email);
  const [rows, fb, st, rv, ta] = await Promise.all([
    db(env, `chat_messages?email=eq.${e}&select=role,content,films&order=created_at.desc&limit=300`).catch(() => []),
    db(env, `chat_feedback?email=eq.${e}&select=title,vote`).catch(() => []),
    user.id ? db(env, `user_state?user_id=eq.${enc(user.id)}&select=marks,lista`).catch(() => []) : [],
    db(env, `posts?email=eq.${e}&kind=eq.review&status=eq.ok&select=film,body&order=created_at.desc&limit=30`).catch(() => []),
    db(env, `trail_answers?email=eq.${e}&select=answers`).catch(() => []),
  ]);
  const me = (st && st[0]) || {};
  const trilha = ta && ta[0] ? trilhaTexto(ta[0].answers) : '';
  return { trilha, rows: rows || [], feedback: Object.fromEntries((fb || []).map((f) => [f.title, f.vote])), marks: Object.fromEntries(Object.entries(me.marks || {}).filter(([, v]) => v === 'bom' || v === 'ruim')), lista: (me.lista || []).filter((t) => typeof t === 'string'), reviews: rv || [] };
}

async function gerar(env, ev, notas) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: env.CHAT_MODEL || 'claude-haiku-5-5', max_tokens: 2000, thinking: { type: 'disabled' }, output_config: { effort: 'low' },
      system: INSTR, messages: [{ role: 'user', content: 'HISTÓRICO DESTA PESSOA:\n\n' + evidencia(ev, notas) }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('ia ' + r.status);
  const u = j.usage || {};
  // custo do perfil fica registrado à parte (não entra na média por mensagem do chat)
  db(env, 'events', { method: 'POST', body: [{ kind: 'perfil_ia', level: 'info', detail: JSON.stringify({ i: u.input_tokens || 0, cr: u.cache_read_input_tokens || 0, cw: u.cache_creation_input_tokens || 0, o: u.output_tokens || 0 }) }] }).catch(() => {});
  return limpar((j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n'), ev, notas);
}

const out = (row, extra = {}) => json({ ready: true, perfil: row && row.perfil ? paraTela(row.perfil, row.notas || {}) : null, updated_at: row && row.perfil ? row.updated_at : null, pendente: notasNovas(row), ...extra });

export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  let row; try { row = await getRow(env, user.email); } catch (e) { return json({ ready: false }); }
  const ev = await loadEv(env, user), base = baseOf(ev);
  if (!temBase(base)) return out(row, { pouco: true, falta: falta(base) });
  const force = new URL(request.url).searchParams.get('force') === '1';
  // 08/12/2026: conta grátis gera no máximo 1 vez por dia e pausa quando o site passa do teto diário de gasto com IA
  const gratis = !isAdmin(user, env) && !(await canSeeCatalog(user, env).catch(() => false));
  const d = deveGerar(row, base, { force, notasMudaram: notasNovas(row), ...(gratis ? { maxDia: TETO.PERFIL_GRATIS_DIA } : {}) });
  if (!d.gerar || !env.ANTHROPIC_API_KEY) return out(row, { motivo: env.ANTHROPIC_API_KEY ? d.motivo : 'desligado' });
  if (gratis && (await tetoDoDia(env).catch(() => ({ atingido: false }))).atingido) return out(row, { motivo: 'limite' });
  const notas = (row && row.notas) || {};
  let perfil = null; try { perfil = await gerar(env, ev, notas); } catch (e) { console.log('perfil', String(e).slice(0, 200)); }
  if (!perfil) return out(row, { motivo: 'falhou' });
  const now = new Date(), hoje = new Date(now.getTime() - 3 * 3600e3).toISOString().slice(0, 10);
  const nrow = { email: user.email, perfil, notas, base, gen_day: hoje, gen_n: (row && row.gen_day === hoje ? row.gen_n || 0 : 0) + 1, updated_at: now.toISOString() };
  await save(env, nrow).catch((e) => console.log('perfil save', String(e).slice(0, 200)));
  return out(nrow, { gerado: true });
};

export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const b = await request.json().catch(() => ({}));
  let row; try { row = await getRow(env, user.email); } catch (e) { return json({ ready: false }, 503); }
  const notas = (row && row.notas) || {};
  const n2 = b.action === 'item' ? anotar(notas, row && row.perfil, { id: String(b.id || ''), s: b.s || '', txt: b.txt })
    : b.action === 'nuance' ? nuance(notas, b.txt) : null;
  if (!n2) return json({ error: 'dados' }, 400);
  const nrow = row ? { ...row, notas: n2 } : { email: user.email, notas: n2, base: {}, perfil: null };
  await save(env, { email: user.email, notas: n2, ...(row ? {} : { base: {} }) });
  return out(nrow);
};

export const onRequestDelete = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  await db(env, `cine_profiles?email=eq.${enc(user.email)}`, { method: 'DELETE' }).catch(() => {});
  return json({ ok: true });
};
export { PERFIL };
