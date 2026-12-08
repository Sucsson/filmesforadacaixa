import { json, getUser, isAdmin, db } from '../../_lib.js';
import { period } from '../../_negocio.js';
import { resumo, REGRAS, LIMITE_DIA } from '../../_painel_ia.js';
// Painel do dono (Fase 5): perguntas à IA sobre os dados do Painel. POST { pergunta, p, from, to }
// A IA recebe SÓ o resumo calculado pelo Painel (sem e-mails), não consulta o banco e não executa nenhuma ação.
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'ia', msg: 'Falta o segredo ANTHROPIC_API_KEY no Cloudflare.' }, 503);
  const b = await request.json().catch(() => ({}));
  const q = String(b.pergunta || '').trim().slice(0, 600);
  if (q.length < 4) return json({ error: 'pergunta', msg: 'Escreva a pergunta.' }, 400);
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const usadas = await db(env, `events?kind=eq.painel_ia&created_at=gte.${hoje}T03:00:00Z&select=id`).catch(() => []);
  if ((usadas || []).length >= LIMITE_DIA) return json({ error: 'limite', msg: `Limite de ${LIMITE_DIA} perguntas por dia atingido.` }, 429);
  const per = period(b.p || '30', Date.now(), b.from, b.to);
  let dados;
  try { dados = await resumo(env, per); } catch (e) { return json({ error: 'dados', msg: 'Não consegui reunir os dados: ' + String(e.message || e).slice(0, 120) }, 500); }
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: env.CHAT_MODEL || 'claude-haiku-5-5', max_tokens: 1400, thinking: { type: 'disabled' }, output_config: { effort: 'low' }, system: REGRAS,
      messages: [{ role: 'user', content: `dados = ${JSON.stringify(dados)}\n\nPergunta do dono: ${q}` }] }),
  }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  const txt = r && r.ok ? (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim() : '';
  if (!txt) return json({ error: 'ia_falhou', msg: 'A IA não respondeu agora. Tente de novo.' }, 502);
  const u = j.usage || {};
  db(env, 'events', { method: 'POST', body: [{ kind: 'painel_ia', level: 'info', detail: JSON.stringify({ i: u.input_tokens || 0, o: u.output_tokens || 0 }) }] }).catch(() => {});
  return json({ resposta: txt, periodo: dados.periodo });
};
