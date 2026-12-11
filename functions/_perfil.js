// Etapa 6D: Meu Perfil Cinematográfico. Regras puras (sem rede): o que vai para a IA, como a resposta é conferida,
// como as respostas da pessoa (confirmar, corrigir, rejeitar, nuances) entram no perfil e quando vale atualizar.
// O perfil é uma hipótese em evolução, privada, e nunca gasta créditos (veja functions/api/perfil.js).

export const PERFIL = {
  MIN_FALAS: 2,          // mensagens da pessoa no chat (ou avaliações/resenhas) antes de existir perfil
  NOVAS_PARA_ATUALIZAR: 3, // pontos de histórico novo para atualizar sozinho (mensagem = 1; avaliação, lista, resenha, 👍/👎 = 1)
  INTERVALO_MIN: 30,     // minutos entre atualizações automáticas
  MAX_DIA: 6,            // gerações por pessoa por dia
  MAX_ITENS: 18,
  NOTA_CHARS: 300,
};
export const CATS = [
  ['emocao', '🎭 Experiências que você procura'],
  ['premissa', '💡 Premissas e ideias que te fisgam'],
  ['estilo', '🎞️ Narrativa e estética'],
  ['gosta', '👍 Afinidades'],
  ['evita', '🚫 O que você prefere evitar'],
];
export const TIPO = { busca: 'você procura', apreciou: 'você curtiu em filmes', conversou: 'apareceu nas conversas' };

export const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const itemId = (cat, t) => (cat + '-' + norm(t)).replace(/ /g, '-').slice(0, 60);
const cut = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const baseTitle = (t) => String(t || '').replace(/\s*\(\d{4}\)\s*$/, '');

// Tamanho do histórico (para saber se há coisa nova desde a última geração).
export function baseOf(ev) {
  return { t: ev.trilha ? 1 : 0, m: (ev.rows || []).filter((r) => r.role === 'user').length, f: Object.keys(ev.feedback || {}).length, k: Object.keys(ev.marks || {}).length, l: (ev.lista || []).length, r: (ev.reviews || []).length };
}
export const novidade = (a = {}, b = {}) => ['t', 'm', 'f', 'k', 'l', 'r'].reduce((s, k) => s + Math.abs((b[k] || 0) - (a[k] || 0)), 0);
// 11/12/2026 (Ciclo 2): quanto falta para o perfil existir (para a tela mostrar o caminho em vez de ficar vazia).
export const falta = (b) => ({ m: b.m || 0, msgs: PERFIL.MIN_FALAS, av: (b.k || 0) + (b.r || 0) + (b.f || 0), avs: 3 });
export const temBase = (b) => !!b.t || (b.m || 0) >= PERFIL.MIN_FALAS || (b.k || 0) + (b.r || 0) + (b.f || 0) >= 3; // 11/12: as respostas da trilha já bastam para um primeiro perfil

// Deve gerar agora? auto: ao abrir o perfil; force: botão "Atualizar agora" ou depois de uma resposta da pessoa.
export function deveGerar(row, base, { force = false, now = Date.now(), notasMudaram = false, maxDia = PERFIL.MAX_DIA } = {}) {
  if (!temBase(base)) return { gerar: false, motivo: 'pouco' };
  const hoje = new Date(now - 3 * 3600e3).toISOString().slice(0, 10); // dia de Brasília
  const usados = row && row.gen_day === hoje ? row.gen_n || 0 : 0;
  if (usados >= maxDia) return { gerar: false, motivo: 'limite' };
  if (!row || !row.perfil) return { gerar: true };
  const nov = novidade(row.base, base);
  if (force) return nov > 0 || notasMudaram ? { gerar: true } : { gerar: false, motivo: 'igual' };
  const dt = (now - Date.parse(row.updated_at || 0)) / 60000;
  return nov >= PERFIL.NOVAS_PARA_ATUALIZAR && dt >= PERFIL.INTERVALO_MIN ? { gerar: true } : { gerar: false, motivo: 'recente' };
}

export const INSTR = `Você analisa o gosto cinematográfico de UMA pessoa a partir do histórico dela no Pipoca com Feijão (conversas com o curador "Pergunte ao PCF", filmes indicados e as reações, avaliações, lista e resenhas). O resultado é o "Meu Perfil Cinematográfico": um retrato em evolução, apresentado como HIPÓTESE, nunca como verdade.
Regras:
- Só afirme o que tem evidência no histórico. Nada de suposições genéricas. Pouca evidência = poucos itens (pode ser 2 ou 3). Duas pessoas podem gostar do mesmo filme por motivos diferentes: procure o motivo DESTA pessoa no que ela escreveu.
- Categorias: "emocao" (experiências emocionais: desconforto, inquietação, surpresa, perplexidade, tensão psicológica, melancolia, contemplação, ambiguidade, mistério, absurdo, provocação intelectual, estranheza, imprevisibilidade… a lista é aberta); "premissa" (ideias e situações narrativas que a fisgam); "estilo" (ritmo, construção narrativa, atmosfera, personagens, humor, surrealismo, desfechos, direção e visual); "gosta" (afinidades gerais); "evita" (o que ela prefere evitar ou rejeitou).
- Em "emocao", diga o tipo: "busca" (ela procura isso de propósito), "apreciou" (gostou disso em filmes específicos) ou "conversou" (só apareceu na conversa, sem mostrar que busca).
- "filmes" e "referencias": use SÓ títulos que aparecem no histórico (mencionados, indicados, avaliados, salvos ou resenhados), escritos como lá. Nunca invente filmes.
- Respeite o que a pessoa disse sobre o perfil anterior: mantenha o que ela CONFIRMOU; nunca repita (nem com outras palavras) o que ela REJEITOU; aplique as CORREÇÕES e as NUANCES que ela acrescentou.
- "resumo": 2 ou 3 frases em português do Brasil, em segunda pessoa, tom de hipótese ("Estamos percebendo que você…", "Você parece…"), específicas desta pessoa, sem spoilers.
- Cada "d": uma frase curta com a evidência (ex.: "Você contou que o que te pegou em Borgman foi o intruso que ninguém questiona.").
Responda SÓ com JSON válido, sem texto antes ou depois, neste formato:
{"resumo":"…","itens":[{"cat":"emocao","t":"rótulo curto (até 5 palavras)","d":"…","tipo":"busca","filmes":["…"],"forca":2}],"referencias":[{"t":"título","por":"meia frase: o que esse filme mostra do seu gosto"}]}
"forca" vai de 1 (sinal fraco) a 3 (sinal forte). No máximo ${PERFIL.MAX_ITENS} itens e 6 referências.`;

// Texto com o histórico da pessoa (só dela) e as respostas dela ao perfil anterior.
export function evidencia(ev, notas = {}) {
  const L = [];
  // 11/12/2026 (briefing, seção 12): o que ela respondeu na trilha de 7 perguntas. Ponto de partida, declarado por ela; conversas e avaliações valem mais.
  if (ev.trilha) L.push('RESPOSTAS DA TRILHA DE 7 PERGUNTAS (declarado por ela; ponto de partida, vale menos que conversas e avaliações): ' + ev.trilha);
  const rows = [...(ev.rows || [])].reverse().slice(-160); // mais antigas primeiro
  const conv = rows.map((r) => r.role === 'user' ? 'PESSOA: ' + cut(r.content, 300) : 'CURADOR: ' + cut(r.content, 180) + (r.films && r.films.length ? ` [indicou: ${r.films.join('; ')}]` : '')).join('\n');
  if (conv) L.push('CONVERSAS COM O CURADOR (mais antigas primeiro):\n' + conv);
  const fb = Object.entries(ev.feedback || {}); if (fb.length) L.push('REAÇÕES ÀS INDICAÇÕES: ' + fb.map(([t, v]) => `${t} ${v === 'bom' ? '👍' : '👎'}`).join('; '));
  const mk = Object.entries(ev.marks || {}).filter(([, v]) => v === 'bom' || v === 'ruim'); if (mk.length) L.push('AVALIOU NO CATÁLOGO: ' + mk.slice(0, 80).map(([t, v]) => `${t} ${v === 'bom' ? '👍' : '👎'}`).join('; '));
  if ((ev.lista || []).length) L.push('NA LISTA PARA VER: ' + ev.lista.slice(0, 40).join('; '));
  if ((ev.reviews || []).length) L.push('RESENHAS QUE ESCREVEU:\n' + ev.reviews.slice(0, 15).map((p) => `${p.film}: ${cut(p.body, 300)}`).join('\n'));
  const N = Object.values(notas.itens || {});
  const ok = N.filter((n) => n.s === 'ok'), no = N.filter((n) => n.s === 'no'), fx = N.filter((n) => n.s === 'fix');
  if (ok.length) L.push('ELA CONFIRMOU: ' + ok.map((n) => n.t).join('; '));
  if (no.length) L.push('ELA REJEITOU (não repita): ' + no.map((n) => n.t).join('; '));
  if (fx.length) L.push('CORREÇÕES DELA: ' + fx.map((n) => `${n.t} → "${n.txt}"`).join('; '));
  if ((notas.nuances || []).length) L.push('NUANCES QUE ELA ACRESCENTOU: ' + notas.nuances.map((x) => '"' + x.txt + '"').join('; '));
  return L.join('\n\n');
}

// Confere e limpa a resposta da IA: categorias válidas, ids estáveis, filmes que existem no histórico, itens rejeitados fora.
export function limpar(raw, ev, notas = {}) {
  let j = raw;
  if (typeof raw === 'string') { const m = raw.match(/\{[\s\S]*\}/); try { j = JSON.parse(m ? m[0] : raw); } catch (e) { return null; } }
  if (!j || typeof j !== 'object') return null;
  const corpus = ' ' + norm([
    ...(ev.rows || []).map((r) => r.content + ' ' + (r.films || []).join(' ')), ...Object.keys(ev.feedback || {}), ...Object.keys(ev.marks || {}), ...(ev.lista || []), ...(ev.reviews || []).map((p) => p.film + ' ' + p.body),
  ].join(' ')) + ' ';
  const real = (t) => { const k = norm(baseTitle(t)); return k.length >= 2 && corpus.includes(' ' + k + ' '); };
  const notI = notas.itens || {}, rej = new Set(Object.values(notI).filter((n) => n.s === 'no').map((n) => norm(n.t)));
  const cats = new Set(CATS.map(([c]) => c)), seen = new Set();
  const itens = (Array.isArray(j.itens) ? j.itens : []).map((x) => {
    const cat = String(x && x.cat || ''), t = cut(x && x.t, 60);
    if (!cats.has(cat) || !t) return null;
    const id = itemId(cat, t); if (seen.has(id) || rej.has(norm(t)) || (notI[id] && notI[id].s === 'no')) return null; seen.add(id);
    return { id, cat, t, d: cut(x.d, 240), ...(cat === 'emocao' && TIPO[x.tipo] ? { tipo: x.tipo } : {}),
      filmes: [...new Set((Array.isArray(x.filmes) ? x.filmes : []).map((f) => cut(f, 90)).filter(real))].slice(0, 4), forca: Math.min(3, Math.max(1, Math.round(+x.forca || 1))) };
  }).filter(Boolean).slice(0, PERFIL.MAX_ITENS);
  // O que a pessoa confirmou continua no perfil mesmo se a IA deixar de citar.
  for (const [id, n] of Object.entries(notI)) if (n.s === 'ok' && n.item && !itens.some((i) => i.id === id || norm(i.t) === norm(n.t))) itens.push({ ...n.item, id });
  const referencias = (Array.isArray(j.referencias) ? j.referencias : []).filter((r) => r && real(r.t)).map((r) => ({ t: cut(r.t, 90), por: cut(r.por, 160) })).slice(0, 6);
  const resumo = cut(j.resumo, 600);
  if (!resumo && !itens.length) return null;
  return { resumo, itens, referencias };
}

// Junta o perfil com as respostas da pessoa para mostrar na tela (sem gastar IA).
export function paraTela(perfil, notas = {}) {
  if (!perfil) return null;
  const N = notas.itens || {};
  const itens = (perfil.itens || []).filter((i) => !(N[i.id] && N[i.id].s === 'no')).map((i) => ({ ...i, ...(N[i.id] ? { s: N[i.id].s, ...(N[i.id].txt ? { txt: N[i.id].txt } : {}) } : {}) }));
  const rejeitados = Object.entries(N).filter(([, n]) => n.s === 'no').map(([id, n]) => ({ id, t: n.t }));
  return { resumo: perfil.resumo, itens, referencias: perfil.referencias || [], rejeitados, nuances: notas.nuances || [] };
}

// Resposta da pessoa a um item: ok (confirmar), fix (corrigir, com texto), no (rejeitar), '' (desfazer).
export function anotar(notas = {}, perfil, { id, s, txt } = {}) {
  const N = { ...(notas.itens || {}) };
  const item = ((perfil && perfil.itens) || []).find((i) => i.id === id) || (N[id] && N[id].item);
  if (!item && !N[id]) return null;
  if (!s) delete N[id];
  else if (s === 'ok' || s === 'no') N[id] = { s, t: item ? item.t : N[id].t, ...(s === 'ok' && item ? { item } : {}), at: new Date().toISOString() };
  else if (s === 'fix') { const t2 = cut(txt, PERFIL.NOTA_CHARS); if (t2.length < 3) return null; N[id] = { s, t: item ? item.t : N[id].t, txt: t2, at: new Date().toISOString() }; }
  else return null;
  return { ...notas, itens: N };
}
export function nuance(notas = {}, txt) {
  const t = cut(txt, PERFIL.NOTA_CHARS); if (t.length < 3) return null;
  return { ...notas, nuances: [...(notas.nuances || []), { txt: t, at: new Date().toISOString() }].slice(-20) };
}

// O que o chat recebe do perfil (para indicar melhor): confirmações, rejeições, correções, nuances e as hipóteses mais fortes.
export function perfilParaChat(row) {
  if (!row) return '';
  const notas = row.notas || {}, N = Object.values(notas.itens || {}), L = [];
  const ok = N.filter((n) => n.s === 'ok').map((n) => n.t), no = N.filter((n) => n.s === 'no').map((n) => n.t), fx = N.filter((n) => n.s === 'fix').map((n) => `${n.t}: "${n.txt}"`);
  const fortes = ((row.perfil && row.perfil.itens) || []).filter((i) => !no.includes(i.t)).sort((a, b) => b.forca - a.forca).slice(0, 8).map((i) => `${i.cat === 'evita' ? 'evita ' : ''}${i.t}`);
  if (fortes.length) L.push('Hipóteses do Meu Perfil Cinematográfico dela: ' + fortes.join('; '));
  if (ok.length) L.push('Ela CONFIRMOU no perfil: ' + ok.join('; '));
  if (no.length) L.push('Ela REJEITOU estas leituras (não use): ' + no.join('; '));
  if (fx.length) L.push('Correções dela: ' + fx.join('; '));
  if ((notas.nuances || []).length) L.push('Nuances que ela escreveu: ' + notas.nuances.slice(-5).map((x) => '"' + x.txt + '"').join('; '));
  return L.join('\n');
}
