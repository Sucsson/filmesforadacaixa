// 11/12/2026 (Plano do funil, seção 8: "prova social real"): trechos REAIS de resenhas da Comunidade PCF na página pública
// e na janela de assinatura. Nada inventado: sem resenhas suficientes, a seção não aparece.
// Regras: só resenhas no ar, sem spoiler, de quem tem nome de usuário e não está suspenso (dono fora); uma por pessoa;
// as com mais HYPAR primeiro; o nome do filme é trocado por "o filme" (sem vitrine pública de títulos, decisão D1).
export const PROVAS = { min: 3, max: 6, minChars: 60, trecho: 170 };
const base = (t) => String(t || '').replace(/\s*\(\d{4}\)\s*$/, '');
const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function trecho(body, film, n = PROVAS.trecho) {
  let t = String(body || '').replace(/\s+/g, ' ').trim();
  const b = base(film);
  if (b.length >= 2) t = t.replace(new RegExp(rx(b) + '(\\s*\\(\\d{4}\\))?', 'gi'), 'o filme');
  t = t.charAt(0).toUpperCase() + t.slice(1);
  if (t.length <= n) return t;
  const cut = t.slice(0, n), p = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return (p > n * 0.5 ? cut.slice(0, p + 1) : cut.replace(/\s+\S*$/, '') + '…');
}
export function escolherProvas(posts, perfis, { fora = [] } = {}) {
  const nick = {}, ban = new Set();
  for (const p of perfis || []) { if (p.nick) nick[String(p.email).toLowerCase()] = p.nick; if (p.banned) ban.add(String(p.email).toLowerCase()); }
  const out = [], vistos = new Set(), dono = new Set(fora.map((x) => String(x).toLowerCase()));
  const ok = (posts || []).filter((p) => p.kind === 'review' && p.status === 'ok' && !p.spoiler && String(p.body || '').trim().length >= PROVAS.minChars)
    .sort((a, b) => (b.hypes || 0) - (a.hypes || 0) || String(b.created_at).localeCompare(String(a.created_at)));
  for (const p of ok) {
    const e = String(p.email).toLowerCase();
    if (vistos.has(e) || ban.has(e) || dono.has(e) || !nick[e]) continue;
    vistos.add(e); out.push({ nick: nick[e], texto: trecho(p.body, p.film), hypes: p.hypes || 0 });
    if (out.length >= PROVAS.max) break;
  }
  return out.length >= PROVAS.min ? out : [];
}
