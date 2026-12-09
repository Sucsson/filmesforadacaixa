import CATALOG from '../../_catalog.js';
import { json, getUser, isAdmin, db } from '../../_lib.js';
import { DESAFIO, validarPerguntas, placar, respostasDe } from '../../_desafio.js';
// Painel › Desafio do mês. GET: todos os desafios (com gabarito), participantes e placar.
// POST { acao: 'salvar', id, titulo, filmes[3], perguntas{film:[5]} } | { acao: 'lancar', id } (30 dias a partir de agora)
//      | { acao: 'encerrar', id } | { acao: 'gerar', film } (a IA sugere 5 perguntas para o dono revisar).
const E = encodeURIComponent, TITLES = new Set(CATALOG.map((c) => c[0]));
const slug = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
export const onRequestGet = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  const rows = await db(env, 'desafios?select=*&order=created_at.desc&limit=24').catch(() => null);
  if (!rows) return json({ ready: false });
  const prof = Object.fromEntries(((await db(env, 'profiles?select=email,nick').catch(() => [])) || []).map((r) => [r.email, r.nick]));
  const out = await Promise.all(rows.map(async (d) => {
    const [part, resps] = await Promise.all([db(env, `desafio_part?desafio_id=eq.${E(d.id)}&select=email`).catch(() => []), respostasDe(env, d.id).catch(() => [])]);
    return { ...d, participantes: (part || []).length, quizzes: (resps || []).length, placar: placar(resps, prof).slice(0, 20) };
  }));
  return json({ ready: true, desafios: out, titulos: CATALOG.map((c) => c[0]) });
};
export const onRequestPost = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  const b = await request.json().catch(() => ({}));
  if (b.acao === 'salvar') {
    const titulo = String(b.titulo || '').trim().slice(0, 80), filmes = (Array.isArray(b.filmes) ? b.filmes : []).map(String).filter((t) => TITLES.has(t));
    if (!titulo) return json({ error: 'titulo', msg: 'Dê um nome ao desafio.' }, 400);
    const id = String(b.id || '').trim() || slug(titulo) + '-' + Date.now().toString(36);
    const atual = ((await db(env, `desafios?id=eq.${E(id)}&select=status`).catch(() => [])) || [])[0];
    if (atual && atual.status !== 'rascunho') { // no ar: só dá para corrigir o texto, não trocar filmes (quem já respondeu foi corrigido pelo gabarito antigo)
      await db(env, `desafios?id=eq.${E(id)}`, { method: 'PATCH', body: { titulo }, prefer: 'return=minimal' });
      return json({ ok: true, id, aviso: 'Desafio já lançado: só o nome foi atualizado.' });
    }
    if (filmes.length !== 3 || new Set(filmes).size !== 3) return json({ error: 'filmes', msg: 'Escolha 3 filmes diferentes do catálogo.' }, 400);
    const perguntas = {};
    for (const f of filmes) { const v = validarPerguntas((b.perguntas || {})[f]); if (!v) return json({ error: 'perguntas', msg: `${f}: preencha as 5 perguntas, as 4 opções de cada uma e marque a certa.` }, 400); perguntas[f] = v; }
    await db(env, 'desafios?on_conflict=id', { method: 'POST', body: [{ id, titulo, filmes, perguntas, status: 'rascunho' }], prefer: 'resolution=merge-duplicates,return=minimal' });
    return json({ ok: true, id });
  }
  if (b.acao === 'lancar' || b.acao === 'encerrar') {
    const d = ((await db(env, `desafios?id=eq.${E(b.id)}&select=*`).catch(() => [])) || [])[0]; if (!d) return json({ error: 'desafio' }, 404);
    if (b.acao === 'encerrar') { await db(env, `desafios?id=eq.${E(d.id)}`, { method: 'PATCH', body: { status: 'encerrado', fim: new Date().toISOString() }, prefer: 'return=minimal' }); return json({ ok: true }); }
    if ((d.filmes || []).length !== 3 || d.filmes.some((f) => !validarPerguntas((d.perguntas || {})[f]))) return json({ error: 'incompleto', msg: 'Complete os 3 filmes e as 15 perguntas antes de lançar.' }, 400);
    await db(env, 'desafios?status=eq.ativo', { method: 'PATCH', body: { status: 'encerrado' }, prefer: 'return=minimal' }); // um desafio por vez
    const inicio = new Date(), fim = new Date(inicio.getTime() + DESAFIO.DIAS * 864e5);
    await db(env, `desafios?id=eq.${E(d.id)}`, { method: 'PATCH', body: { status: 'ativo', inicio: inicio.toISOString(), fim: fim.toISOString() }, prefer: 'return=minimal' });
    db(env, 'events', { method: 'POST', body: [{ kind: 'desafio_lancado', level: 'info', detail: d.id }] }).catch(() => {});
    return json({ ok: true, inicio, fim });
  }
  if (b.acao === 'gerar') {
    const f = CATALOG.find((c) => c[0] === b.film); if (!f) return json({ error: 'filme' }, 400);
    if (!env.ANTHROPIC_API_KEY) return json({ error: 'ia', msg: 'Falta ANTHROPIC_API_KEY.' }, 503);
    const info = JSON.stringify(f).slice(0, 3000);
    const prompt = `Crie 5 perguntas de múltipla escolha, em português do Brasil, sobre o filme ${f[0]}, para um quiz de quem ASSISTIU ao filme.
Regras: só fatos da trama e dos personagens que você conhece com certeza (nada de bastidores, elenco, prêmios ou datas); cada pergunta com 4 opções curtas, só 1 correta e as outras plausíveis; misture a posição da correta; sem pegadinhas; não entregue a resposta no enunciado.
Dados do catálogo (ajudam a confirmar a trama): ${info}
Responda SÓ com JSON: [{"q":"pergunta","o":["a","b","c","d"],"c":índice_da_correta}]`;
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: env.QUIZ_MODEL || 'claude-sonnet-5-5', max_tokens: 1500, messages: [{ role: 'user', content: prompt }] }) }).catch(() => null);
    const j = r && (await r.json().catch(() => null));
    const txt = j && Array.isArray(j.content) ? j.content.filter((c) => c.type === 'text').map((c) => c.text).join('') : '';
    let L = null; try { L = validarPerguntas(JSON.parse((txt.match(/\[[\s\S]*\]/) || [''])[0])); } catch (e) {}
    if (!L) return json({ error: 'ia', msg: 'A IA não devolveu perguntas válidas. Tente de novo ou escreva à mão.' }, 502);
    return json({ ok: true, perguntas: L });
  }
  return json({ error: 'acao' }, 400);
};
