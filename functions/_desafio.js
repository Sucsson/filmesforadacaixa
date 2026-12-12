// Desafio do mês (09/12/2026): 3 filmes, quiz de 5 perguntas por filme, só assinantes. Tabelas em supabase/etapa17.sql.
// +1 crédito por acerto e -1 por erro (o saldo nunca fica negativo). (12/12/2026: resenha não tem mais relação com o desafio.)
import { db } from './_lib.js';
export const DESAFIO = { PERGUNTAS: 5, OPCOES: 4, DIAS: 30, HIT: 1, MISS: 1 };
const E = encodeURIComponent;
// Desafio no ar agora (status ativo e dentro da janela). null se não houver (ou se o etapa17.sql ainda não rodou).
export async function desafioAtivo(env, now = Date.now()) {
  const rows = await db(env, `desafios?status=eq.ativo&select=*&order=inicio.desc&limit=3`).catch(() => null);
  return (rows || []).find((d) => d.inicio && d.fim && Date.parse(d.inicio) <= now && Date.parse(d.fim) > now) || null;
}
// Versão pública: sem o gabarito.
export const semGabarito = (d) => d && ({ id: d.id, titulo: d.titulo, filmes: d.filmes || [], inicio: d.inicio, fim: d.fim,
  perguntas: Object.fromEntries((d.filmes || []).map((f) => [f, ((d.perguntas || {})[f] || []).map((p) => ({ q: p.q, o: p.o }))])) });
// Corrige as respostas de um filme: respostas = índices escolhidos (null = não respondeu, conta como erro).
export function corrigir(perguntas, respostas) {
  const P = perguntas || [], R = Array.isArray(respostas) ? respostas : [];
  let acertos = 0; const gabarito = P.map((p, i) => { const ok = Number.isInteger(R[i]) && R[i] === p.c; if (ok) acertos++; return { c: p.c, ok }; });
  return { acertos, erros: P.length - acertos, gabarito };
}
// Perguntas válidas para salvar: texto, 4 opções preenchidas e a certa marcada.
export function validarPerguntas(lista) {
  const L = (Array.isArray(lista) ? lista : []).map((p) => ({ q: String(p && p.q || '').trim().slice(0, 300), o: (Array.isArray(p && p.o) ? p.o : []).map((x) => String(x || '').trim().slice(0, 160)), c: Number(p && p.c) }));
  const ok = L.length === DESAFIO.PERGUNTAS && L.every((p) => p.q && p.o.length === DESAFIO.OPCOES && p.o.every(Boolean) && Number.isInteger(p.c) && p.c >= 0 && p.c < DESAFIO.OPCOES);
  return ok ? L : null;
}
// Placar do desafio: soma de (acertos - erros) de cada pessoa. Desempate: mais acertos, depois quem terminou antes.
export function placar(resps, nicks = {}) {
  const A = new Map();
  for (const r of resps || []) { const a = A.get(r.email) || { email: r.email, nick: nicks[r.email] || null, pontos: 0, acertos: 0, filmes: 0, last: '' };
    a.pontos += r.acertos - r.erros; a.acertos += r.acertos; a.filmes++; if (String(r.created_at) > a.last) a.last = String(r.created_at); A.set(r.email, a); }
  return [...A.values()].sort((x, y) => y.pontos - x.pontos || y.acertos - x.acertos || (x.last < y.last ? -1 : 1));
}
// Filme do desafio ativo nesta data? (resenha vale o dobro)
export async function filmeDoDesafio(env, film, quando = Date.now()) {
  const d = await desafioAtivo(env, quando).catch(() => null);
  return !!(d && (d.filmes || []).includes(film));
}
export const respostasDe = (env, id, email) => db(env, `desafio_resp?desafio_id=eq.${E(id)}${email ? '&email=eq.' + E(email) : ''}&select=email,film,acertos,erros,creditos,created_at&limit=5000`);
