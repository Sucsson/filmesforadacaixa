// Regras da Comunidade PCF: limites, validações e rankings.
// Os rankings só aparecem com participação real suficiente (nada de resultados inventados);
// abaixo do mínimo a função devolve null e o site mostra "ainda reunindo participação".

// 10/12/2026 (decisão do André): por enquanto, NENHUMA função de conversa entre usuários. Saem as Discussões (fórum)
// e as respostas/comentários nas resenhas. Os dados antigos continuam no banco (nada apagado), só não aparecem nem recebem novos.
// Para religar: CONVERSA = true (e voltar os textos do site, Termos e base do chat).
// globalThis.__PCF_CONVERSA só existe nos testes que conferem a função adormecida (no site é sempre false).
export const CONVERSA = globalThis.__PCF_CONVERSA === true;

export const CFG = {
  REVIEW_MIN: 80, REVIEW_MAX: 4000,     // caracteres de uma resenha
  COMMENT_MIN: 2, COMMENT_MAX: 1500,    // caracteres de um comentário ou resposta
  TOPIC_MIN: 10, TOPIC_MAX: 3000,       // caracteres do texto que abre uma discussão
  TITLE_MIN: 5, TITLE_MAX: 100,         // título de uma discussão
  PER_HOUR: 8,                           // publicações por pessoa por hora
  GAP_SECONDS: 20,                       // intervalo mínimo entre duas publicações
  REPORT_LIMIT: 3,                       // denúncias de pessoas diferentes que ocultam uma publicação até o dono revisar
  TOP_MIN_FILMS: 3,                      // Top 10 filmes só aparece com pelo menos 3 filmes com 2+ participantes
  WRITERS_MIN: 3,
  RANK_MIN: 3,                           // ranking da comunidade só aparece com 3+ pessoas que ganharam créditos participando no mês                        // ranking de escritores só aparece com 3+ autores reconhecidos por outras pessoas
  COMMENTED_MIN: 3,                      // "mais comentados" só aparece com 3+ filmes com conversa de 2+ pessoas
};

export const RULES = [
  'Fale de filmes e respeite as pessoas, inclusive quem interpretou a obra de outro jeito.',
  'Marque "contém spoiler" sempre que contar reviravoltas, finais ou segredos da trama.',
  'Nada de ofensas, preconceito, assédio, ameaças ou conteúdo sexual explícito.',
  'Nada de propaganda, links, spam ou textos copiados de outros lugares.',
  'Não publique dados pessoais seus ou de outras pessoas.',
  'Um HYPAR por resenha. Combinar apoios ou usar contas falsas não vale.',
  'Publicações podem ser ocultadas ou removidas, e contas podem ser suspensas, se quebrarem estas regras.',
];

const BAD_NICK = /^(admin|administrador|moderador|moderacao|fdc|filmes ?fora ?da ?caixa|suporte|oficial)$/i;
export function validNick(n) {
  const s = String(n || '').replace(/\s+/g, ' ').trim();
  if (!/^[\p{L}\p{N}_. ]{3,24}$/u.test(s)) return { error: 'O apelido precisa ter de 3 a 24 letras, números, ponto, espaço ou _.' };
  if (BAD_NICK.test(s.replace(/[_.]/g, ' ').trim())) return { error: 'Esse apelido é reservado. Escolha outro.' };
  return { nick: s };
}

const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|br|io|ly|me|app|site|xyz)(\/|\b))/i;
export function validTitle(raw) {
  const t = String(raw || '').replace(/\s+/g, ' ').trim();
  if (t.length < CFG.TITLE_MIN) return { error: 'Dê um título para a discussão.' };
  if (t.length > CFG.TITLE_MAX) return { error: `O título passou do limite de ${CFG.TITLE_MAX} caracteres.` };
  if (LINK.test(t)) return { error: 'Links não são permitidos na comunidade.' };
  return { title: t };
}

export const normText = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Limpa e valida o texto de uma publicação. Devolve { body } ou { error }.
export function validBody(kind, raw) {
  const body = String(raw || '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const min = kind === 'review' ? CFG.REVIEW_MIN : kind === 'topic' ? CFG.TOPIC_MIN : CFG.COMMENT_MIN;
  const max = kind === 'review' ? CFG.REVIEW_MAX : kind === 'topic' ? CFG.TOPIC_MAX : CFG.COMMENT_MAX;
  if (body.length < min) return { error: kind === 'review' ? `Uma resenha precisa de pelo menos ${min} caracteres. Conte o que o filme despertou em você.` : kind === 'topic' ? 'Conte um pouco mais para abrir a discussão.' : 'Escreva uma resposta.' };
  if (body.length > max) return { error: `O texto passou do limite de ${max} caracteres.` };
  if (LINK.test(body)) return { error: 'Links não são permitidos na comunidade.' };
  const n = normText(body);
  if (n.length < Math.min(min, 10) || /(.)\1{9,}/.test(n.replace(/ /g, '')) || new Set(n.split(' ')).size < (kind === 'review' ? 8 : 1)) return { error: 'O texto parece vazio ou repetido. Escreva com suas palavras.' };
  return { body };
}

const DAY = 864e5;
const decay = (t, now, half) => Math.pow(0.5, Math.max(0, now - new Date(t).getTime()) / (half * DAY));

// Top 10 filmes da comunidade: engajamento de pessoas diferentes, com peso maior para resenhas e para o que é recente.
// Representa participação da comunidade, não "os melhores filmes".
export function topFilms(posts, hypes, now = Date.now()) {
  posts = posts.filter((p) => p.film);
  const byPost = new Map(posts.map((p) => [p.id, p]));
  const F = new Map();
  const touch = (film, email, w, t) => {
    if (!F.has(film)) F.set(film, { film, users: new Map(), reviews: 0, comments: 0, hypes: 0 });
    const f = F.get(film), v = w * decay(t, now, 30);
    f.users.set(email, Math.max(f.users.get(email) || 0, v));
  };
  for (const p of posts) { touch(p.film, p.email, p.kind === 'review' ? 3 : 1, p.created_at); F.get(p.film)[p.kind === 'review' ? 'reviews' : 'comments']++; }
  for (const h of hypes) { const p = byPost.get(h.post_id); if (!p) continue; touch(p.film, h.email, 1, h.created_at); F.get(p.film).hypes++; }
  const ok = [...F.values()].filter((f) => f.users.size >= 2)
    .map((f) => ({ film: f.film, score: [...f.users.values()].reduce((a, b) => a + b, 0), people: f.users.size, reviews: f.reviews, comments: f.comments, hypes: f.hypes }))
    .sort((a, b) => b.score - a.score || b.people - a.people);
  return ok.length >= CFG.TOP_MIN_FILMS ? ok.slice(0, 10) : null;
}

// Ranking de escritores: reconhecimento recebido (HYPAR de outras pessoas), com mais peso para filmes pouco resenhados,
// mais constância, variedade de filmes e recência. Volume sozinho não sobe ninguém: sem HYPAR de outra pessoa, não entra.
export function writers(posts, nicks, now = Date.now()) {
  const reviews = posts.filter((p) => p.kind === 'review');
  const pop = {}; for (const r of reviews) pop[r.film] = (pop[r.film] || 0) + 1;
  const A = new Map();
  for (const r of reviews) {
    if (!nicks[r.email]) continue;
    const a = A.get(r.email) || { nick: nicks[r.email], reviews: 0, hypes: 0, films: new Set(), q: 0, last: 0 };
    const t = new Date(r.created_at).getTime();
    a.reviews++; a.hypes += r.hypes || 0; a.films.add(r.film); a.last = Math.max(a.last, t);
    a.q += Math.log2(1 + (r.hypes || 0)) / Math.sqrt(pop[r.film]) * (0.5 + 0.5 * decay(t, now, 90));
    A.set(r.email, a);
  }
  const ok = [...A.values()].filter((a) => a.hypes > 0)
    .map((a) => ({ nick: a.nick, reviews: a.reviews, hypes: a.hypes, films: a.films.size,
      score: Math.round((a.q * 10 + 0.3 * Math.min(a.reviews, 10) + 0.4 * Math.min(a.films.size, 10)) * (0.6 + 0.4 * decay(a.last, now, 60)) * 100) / 100 }))
    .sort((x, y) => y.score - x.score || y.hypes - x.hypes);
  return ok.length >= CFG.WRITERS_MIN ? ok.slice(0, 10) : null;
}

// Filmes mais comentados nos últimos 30 dias (resenhas, respostas e discussões ligadas ao filme, de 2+ pessoas).
export function commented(posts, now = Date.now()) {
  posts = posts.filter((p) => p.film);
  const F = new Map();
  for (const p of posts) {
    if (now - new Date(p.created_at).getTime() > 30 * DAY) continue;
    const f = F.get(p.film) || { film: p.film, posts: 0, people: new Set() };
    f.posts++; f.people.add(p.email); F.set(p.film, f);
  }
  const ok = [...F.values()].filter((f) => f.people.size >= 2).map((f) => ({ film: f.film, posts: f.posts, people: f.people.size })).sort((a, b) => b.posts - a.posts || b.people - a.people);
  return ok.length >= CFG.COMMENTED_MIN ? ok.slice(0, 6) : null;
}

// Resenhas em destaque: as que receberam HYPAR, pesando a recência.
export function relevant(posts, now = Date.now()) {
  const ok = posts.filter((p) => p.kind === 'review' && p.hypes > 0).sort((a, b) => b.hypes * decay(b.created_at, now, 30) - a.hypes * decay(a.created_at, now, 30));
  return ok.length ? ok.slice(0, 6) : null;
}

// Ranking da comunidade (09/12/2026): quem mais "trabalha" na comunidade no mês. Conta só créditos ganhos com atividades
// (resenha, discussão movimentada, amigo indicado, reconhecimento). Créditos comprados, presente de assinante, bônus do
// Anual, cortesias e devoluções NÃO entram.
export const RANK_KINDS = ['resenha', 'discussao', 'indicacao', 'hypar', 'quiz']; // quiz conta o saldo (acertos - erros)
// 11/12/2026 (André): "pontos" = créditos ganhos participando (as mesmas atividades do ranking), somados desde sempre. Nunca negativo.
export function pontosDe(ledger) { let n = 0; for (const l of ledger || []) if (RANK_KINDS.includes(l.kind) && (l.delta > 0 || l.kind === 'quiz')) n += Number(l.delta) || 0; return Math.max(0, n); }
export function mesInicio(now = Date.now()) { const d = new Date(now - 3 * 3600e3); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 3)).toISOString(); }
export function workRank(ledger, nicks, banned = new Set()) {
  const A = new Map();
  for (const l of ledger || []) {
    if (!RANK_KINDS.includes(l.kind) || !(l.delta > 0 || l.kind === 'quiz') || banned.has(l.email) || !nicks[l.email]) continue;
    const a = A.get(l.email) || { nick: nicks[l.email], credits: 0, acts: 0, last: '' };
    a.credits += l.delta; if (l.delta > 0) a.acts++; if (String(l.created_at) > a.last) a.last = String(l.created_at);
    A.set(l.email, a);
  }
  const ok = [...A.values()].filter((a) => a.credits > 0).sort((x, y) => y.credits - x.credits || y.acts - x.acts || (x.last < y.last ? -1 : 1))
    .map(({ nick, credits, acts }) => ({ nick, credits, acts }));
  return ok.length >= CFG.RANK_MIN ? ok.slice(0, 10) : null;
}
