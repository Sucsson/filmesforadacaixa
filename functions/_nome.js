// Nome de usuário (10/12/2026, pedido do André): cada conta escolhe um nome único, usado em TODO o site
// (topo, comunidade, resenhas, discussões, ranking, desafio, chat). É o mesmo "apelido" da tabela profiles (etapa2.sql).
// Escolher o nome NÃO aceita as regras da comunidade: o perfil nasce com rules_at = SEM_REGRAS e, ao entrar na
// comunidade pela 1ª vez, a pessoa só confirma as regras (o nome já vem preenchido).
import { db, lower } from './_lib.js';
import { validNick } from './_comunidade.js';
export const SEM_REGRAS = '1970-01-01T00:00:00.000Z';
export const aceitouRegras = (rulesAt) => !!rulesAt && new Date(rulesAt).getTime() > 0;
// Nomes definidos pelo dono para contas que já existiam (aplicados uma vez, no 1º acesso depois da mudança).
export const NOMES_INICIAIS = { 'thatymlira@gmail.com': 'PipocaCuriosa' };
const DESDE = Date.parse('2026-12-10T04:30:00Z'); // perfis atualizados antes disso recebem o nome inicial
const enc = encodeURIComponent;

export async function perfilDe(env, email) {
  return ((await db(env, `profiles?email=eq.${enc(lower(email))}&select=email,nick,rules_at,banned,updated_at`)) || [])[0] || null;
}
export async function nomeEmUso(env, nick, email) {
  const rows = (await db(env, 'profiles?select=email,nick')) || [];
  return rows.some((r) => lower(r.email) !== lower(email) && String(r.nick || '').toLowerCase() === nick.toLowerCase());
}
// Grava o nome (cria o perfil sem aceitar as regras, ou só troca o nome de quem já tem perfil).
export async function salvarNome(env, email, raw, { forcar = false } = {}) {
  const v = validNick(raw); if (v.error) return { error: 'nome', msg: v.error.replace(/apelido/gi, 'nome de usuário') };
  if (!forcar && await nomeEmUso(env, v.nick, email)) return { error: 'nome', msg: 'Esse nome de usuário já está em uso. Escolha outro.' };
  const now = new Date().toISOString(), e = lower(email), atual = await perfilDe(env, e);
  if (atual) await db(env, `profiles?email=eq.${enc(e)}`, { method: 'PATCH', body: { nick: v.nick, updated_at: now } });
  else await db(env, 'profiles', { method: 'POST', body: [{ email: e, nick: v.nick, rules_at: SEM_REGRAS, updated_at: now }] });
  return { ok: true, nick: v.nick };
}
// Nome da conta para o /api/me (aplica o nome inicial definido pelo dono, se houver).
export async function nomeDaConta(env, email) {
  const e = lower(email); let p = await perfilDe(env, e);
  const ini = NOMES_INICIAIS[e];
  if (ini && (!p || (p.nick !== ini && (!p.updated_at || Date.parse(p.updated_at) < DESDE)))) {
    const r = await salvarNome(env, e, ini, { forcar: true }).catch(() => null);
    if (r && r.ok) p = await perfilDe(env, e);
  }
  return p ? { nick: p.nick, regras: aceitouRegras(p.rules_at) } : { nick: null, regras: false };
}
