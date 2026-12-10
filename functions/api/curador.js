import CATALOG from '../_catalog.js';
import { CATALOG_TEXT, INSTRUCTIONS, MODOS, modoDe } from './chat.js';
import { FDC_TEXT } from '../_fdc.js';
import { perfilParaChat } from '../_perfil.js';
import { tasteText, alreadyShown } from '../_gosto.js';
import { json, getUser, rpc, db, chatStatus, isAdmin, canSeeCatalog, addChatCredits } from '../_lib.js';
// Sorteio pelo gosto (09/12/2026, pedido do André): igual ao "Sortear um filme" (aperta e sai a indicação, sem texto),
// mas quem escolhe é a IA, a partir do Meu Perfil Cinematográfico, das conversas, das avaliações e da lista da pessoa.
// Só assinantes. Custa 1 crédito; se a IA falhar, o crédito volta. Usa o mesmo critério do chat (único desde 10/12/2026).
// POST { modo } -> { t: título, chat: saldo }

const SORTEIO = `TAREFA AGORA: SORTEIO PELO GOSTO. Não há conversa: escolha UM filme do CATÁLOGO para esta pessoa assistir hoje, o que mais combina com o PERFIL DE GOSTO e o histórico dela (o que ela curtiu, o que procura, o que evita). Nunca escolha filme que ela já recebeu, avaliou ou salvou, nem os listados como JÁ MOSTRADOS. Varie: não escolha sempre os mesmos tipos. Responda SOMENTE com a linha "FILMES: <número do filme no catálogo>", sem nenhum outro texto.`;

export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const owner = isAdmin(user, env);
  if (!owner && !(await canSeeCatalog(user, env))) return json({ error: 'assinante', msg: 'O sorteio pelo seu gosto é para assinantes.' }, 403);
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'ia', msg: 'Indisponível agora.' }, 503);
  const body = await request.json().catch(() => ({}));
  const modo = modoDe(body.modo);
  if (!owner) await chatStatus(env, user); // garante o presente de assinante antes de cobrar
  const left = owner ? 999 : await rpc(env, 'use_chat_credit', { p_email: user.email }).catch(() => -1);
  if (left < 0) return json({ error: 'sem créditos', msg: 'Seus créditos acabaram.', chat: 0 }, 402);
  const devolve = async () => { if (!owner) await addChatCredits(env, user.email, 1, 'estorno').catch(() => {}); };
  try {
    const e = encodeURIComponent(user.email);
    const [past, fb, st, cp, ant] = await Promise.all([
      db(env, `chat_messages?email=eq.${e}&select=role,content,films,conv&order=created_at.desc&limit=300`).catch(() => []),
      db(env, `chat_feedback?email=eq.${e}&select=title,vote`).catch(() => []),
      user.id ? db(env, `user_state?user_id=eq.${encodeURIComponent(user.id)}&select=marks,lista`).catch(() => []) : [],
      db(env, `cine_profiles?email=eq.${e}&select=perfil,notas`).catch(() => []),
      db(env, `events?kind=eq.sorteio_gosto&detail=like.${encodeURIComponent(user.email + '|*')}&select=detail&order=created_at.desc&limit=200`).catch(() => []),
    ]);
    const me = (st && st[0]) || {};
    const tasteIn = { rows: past || [], feedback: Object.fromEntries((fb || []).map((f) => [f.title, f.vote])), marks: me.marks || {}, lista: me.lista || [] };
    const shown = alreadyShown(tasteIn);
    for (const x of ant || []) shown.add(String(x.detail).split('|').slice(1).join('|'));
    for (const t of me.lista || []) shown.add(typeof t === 'string' ? t : t && t.t);
    const pft = perfilParaChat(cp && cp[0]);
    const taste = [tasteText(tasteIn) || (pft ? 'PERFIL DE GOSTO (só desta pessoa):' : ''), pft].filter(Boolean).join('\n');
    const idx = (t) => CATALOG.findIndex((d) => d[0] === t);
    const ja = [...shown].map(idx).filter((i) => i >= 0);
    const system = [
      { type: 'text', text: INSTRUCTIONS + '\n\nBASE DO PIPOCA COM FEIJÃO (regras públicas vigentes):\n' + FDC_TEXT },
      { type: 'text', text: 'CATÁLOGO:\n' + CATALOG_TEXT, cache_control: { type: 'ephemeral' } },
      ...(taste ? [{ type: 'text', text: taste }] : [{ type: 'text', text: 'Esta pessoa ainda não tem perfil de gosto: escolha um filme marcante e acessível do catálogo.' }]),
      ...(ja.length ? [{ type: 'text', text: 'JÁ MOSTRADOS (não escolha): ' + ja.slice(0, 400).join(', ') }] : []),
      { type: 'text', text: MODOS[modo] + '\n\n' + SORTEIO },
    ];
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: env.CHAT_MODEL || 'claude-haiku-5-5', max_tokens: 40, thinking: { type: 'disabled' }, output_config: { effort: 'low' }, system, messages: [{ role: 'user', content: 'Sorteie meu filme de hoje.' }] }),
    });
    const j = await r.json().catch(() => null);
    const txt = j && Array.isArray(j.content) ? j.content.filter((c) => c.type === 'text').map((c) => c.text).join(' ') : '';
    const nums = (txt.match(/\d+/g) || []).map(Number).filter((i) => CATALOG[i] && !shown.has(CATALOG[i][0]));
    let i = nums[0];
    if (!r.ok || i == null) { // IA falhou ou só trouxe repetido: sorteia entre os que ela ainda não viu, sem cobrar
      await devolve();
      if (!r.ok) return json({ error: 'ia', msg: 'Não consegui sortear agora. Seu crédito foi devolvido.', chat: owner ? 999 : left + 1 }, 502);
      const pool = CATALOG.map((d, k) => k).filter((k) => !shown.has(CATALOG[k][0]));
      i = pool[Math.floor(Math.random() * pool.length)];
      if (i == null) return json({ error: 'acabou', msg: 'Você já viu todo o catálogo!', chat: owner ? 999 : left + 1 }, 409);
    }
    const t = CATALOG[i][0], u = (j && j.usage) || {};
    db(env, 'chat_usage', { method: 'POST', body: [{ email: user.email, in_tokens: u.input_tokens || 0, cache_read: u.cache_read_input_tokens || 0, cache_write: u.cache_creation_input_tokens || 0, out_tokens: u.output_tokens || 0 }] }).catch(() => {});
    db(env, 'events', { method: 'POST', body: [{ kind: 'sorteio_gosto', level: 'info', detail: user.email + '|' + t }] }).catch(() => {});
    return json({ t, modo, chat: owner ? 999 : (nums[0] == null ? left + 1 : left) });
  } catch (err) {
    await devolve();
    return json({ error: 'ia', msg: 'Não consegui sortear agora. Seu crédito foi devolvido.' }, 502);
  }
};
