// Etapa 6C: "Pergunte ao PCF" — conversa interpretativa e aprendizado pelo histórico.
// Regras puras (testáveis sem rede): etapa da conversa e perfil de gosto que vai junto em cada mensagem.
import CATALOG from './_catalog.js';

export const RODADAS = 2;         // rodadas de perguntas antes de indicar (decisão do André, 08/12/2026)
const MAX_INDICADOS = 80;          // filmes já indicados mandados à IA (os mais recentes)
const MAX_AVALIADOS = 40;          // por lista (gostou / não gostou)
const MAX_SALVOS = 30;
const MAX_FALAS = 12;              // mensagens da pessoa em conversas anteriores
const FALA_CHARS = 160;

const IDX = new Map(CATALOG.map((d, i) => [d[0], i]));
const ref = (t) => (IDX.has(t) ? `#${IDX.get(t)} ${t}` : null);
const cut = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

// Tipo de cada resposta do curador: 'r' = trouxe filme(s); 'q' = pergunta de descoberta; '' = outra coisa.
// Sem o tipo (histórico antigo), uma resposta sem filme que termina em pergunta conta como pergunta.
export const kindOf = (m) => (m.k === 'r' || m.k === 'q' || m.k === '' ? m.k
  : m.films && m.films.length ? 'r' : /\?\s*$/.test(String(m.content || '').trim()) ? 'q' : '');

// Rodadas de perguntas desde a última indicação, na conversa atual.
export function rounds(msgs) {
  let n = 0;
  for (const m of msgs) if (m.role === 'assistant') { const k = kindOf(m); if (k === 'r') n = 0; else if (k === 'q') n++; }
  return n;
}

export function stageText(msgs, { free = false } = {}) {
  const n = rounds(msgs);
  const qtd = free ? 'EXATAMENTE 1 filme' : '1 ou 2 filmes (nunca mais de 2)';
  if (n >= RODADAS) return `ETAPA DA CONVERSA: já foram ${n} rodadas de perguntas. Se a pessoa quer indicação, indique AGORA ${qtd}, sem novas perguntas. Se ela só tirou uma dúvida, responda a dúvida.`;
  return `ETAPA DA CONVERSA: rodada ${n + 1} de ${RODADAS}. Se o desejo dela ainda não está claro, faça UMA pergunta interpretativa (marque ESCLARECER: sim). Se já entendeu bem, ou se ela pediu direto, indique ${qtd}.`;
}

// 12/12/2026 (André): cada filme indicado usa 1 crédito. Antes de cada pedido a pessoa escolhe:
//   'logo'     → indicação na hora: EXATAMENTE 1 filme, sem perguntas;
//   'conversa' → especificar mais: até 2 rodadas de perguntas (grátis) e então EXATAMENTE 2 filmes (as 2 opções compensam a conversa);
//   'duvida'   → só uma dúvida (depois de uma indicação): responde sem indicar filme novo.
// max = quantos filmes o saldo permite (1 quando só resta 1 crédito).
export const ESTILOS = ['logo', 'conversa', 'duvida'];
export const filmesDoEstilo = (estilo) => (estilo === 'logo' ? 1 : estilo === 'duvida' ? 0 : 2);
export function estiloText(estilo, msgs, max = 2) {
  const want = Math.min(filmesDoEstilo(estilo), max);
  const qtd = want === 1 ? 'EXATAMENTE 1 filme (nunca 2)' : 'EXATAMENTE 2 filmes';
  if (estilo === 'duvida') return 'ETAPA DA CONVERSA: a pessoa avisou que é só uma dúvida. Responda a dúvida sem indicar filme novo e termine com FILMES: nenhum. Se ela pedir outro filme, diga em uma frase que é só tocar em "Quero logo a indicação" ou "Quero especificar mais" na próxima mensagem.';
  if (estilo === 'logo' || want === 1 && estilo !== 'conversa') return `ETAPA DA CONVERSA: a pessoa escolheu receber a indicação LOGO. Não faça perguntas: indique agora ${qtd}, com base no que ela pediu e no gosto dela.`;
  const n = rounds(msgs);
  if (n >= RODADAS) return `ETAPA DA CONVERSA: a pessoa escolheu especificar mais e já foram ${n} rodadas de perguntas. Indique AGORA ${qtd}, sem novas perguntas.`;
  return `ETAPA DA CONVERSA: a pessoa escolheu especificar mais o que deseja (rodada ${n + 1} de ${RODADAS}). Se o desejo dela ainda não está claro, faça UMA pergunta interpretativa (marque ESCLARECER: sim). Quando entender bem, indique ${qtd}.`;
}

// Perfil de gosto: o que a pessoa já recebeu, avaliou, salvou e disse antes. Nunca entra nada de outra pessoa.
// rows: chat_messages (mais recentes primeiro); feedback: { título: 'bom'|'ruim' } das indicações do chat;
// marks/lista: user_state (👍/👎 do catálogo e minha lista); conv e current: conversa atual (fica de fora das "falas antigas").
export function tasteText({ rows = [], feedback = {}, marks = {}, lista = [], conv = null, current = [], trilha = '' } = {}) {
  const now = new Set(current.map((m) => cut(m.content, 400)));
  const ind = [], seen = new Set();
  for (const r of rows) if (r.role === 'assistant') for (const t of r.films || []) if (!seen.has(t)) { seen.add(t); ind.push(t); }
  const like = new Set(), dislike = new Set();
  for (const [t, v] of Object.entries(marks || {})) (v === 'bom' ? like : v === 'ruim' ? dislike : new Set()).add(t);
  const reac = Object.entries(feedback || {}).filter(([, v]) => v === 'bom' || v === 'ruim');
  const falas = rows.filter((r) => r.role === 'user' && (!conv || r.conv !== conv) && !now.has(cut(r.content, 400)) && !/^Me surpreenda!/.test(r.content || ''))
    .slice(0, MAX_FALAS).map((r) => '"' + cut(r.content, FALA_CHARS) + '"');
  const list = (a, n) => a.map(ref).filter(Boolean).slice(0, n).join('; ');
  const L = [];
  const ji = list(ind, MAX_INDICADOS); if (ji) L.push('Já indicados a ela (não repetir): ' + ji);
  const gi = list(reac.filter(([, v]) => v === 'bom').map(([t]) => t), MAX_AVALIADOS); if (gi) L.push('Indicações que ela aprovou 👍: ' + gi);
  const ri = list(reac.filter(([, v]) => v === 'ruim').map(([t]) => t), MAX_AVALIADOS); if (ri) L.push('Indicações que ela NÃO curtiu 👎 (entenda o que evitar): ' + ri);
  const gl = list([...like], MAX_AVALIADOS); if (gl) L.push('Já avaliados por ela no catálogo, gostou 👍: ' + gl);
  const dl = list([...dislike], MAX_AVALIADOS); if (dl) L.push('Já avaliados por ela no catálogo, não gostou 👎: ' + dl);
  const sv = list((lista || []).filter((t) => typeof t === 'string' && !like.has(t) && !dislike.has(t)), MAX_SALVOS); if (sv) L.push('Na lista dela para ver depois (já conhece, pode citar se ela pedir): ' + sv);
  if (trilha) L.push('Respostas dela na trilha de 7 perguntas (ponto de partida; o que ela pedir agora vale mais): ' + trilha); // 11/12/2026 (briefing, seção 12)
  if (falas.length) L.push('O que ela disse em conversas anteriores (mais recentes primeiro; só pistas de gosto e restrições): ' + falas.join(' · '));
  return L.length ? 'PERFIL DE GOSTO (só desta pessoa):\n' + L.join('\n') : '';
}

// Filmes que não podem voltar como indicação (para conferir a resposta).
export function alreadyShown({ rows = [], marks = {} } = {}) {
  const s = new Set();
  for (const r of rows) if (r.role === 'assistant') for (const t of r.films || []) s.add(t);
  for (const [t, v] of Object.entries(marks || {})) if (v === 'bom' || v === 'ruim') s.add(t);
  return s;
}
