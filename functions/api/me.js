import { nomeDaConta } from '../_nome.js';
import { pontosDe, RANK_KINDS } from '../_comunidade.js';
import { db, json, getUser, getSub, subActive, isAdmin, pickStatus, migracaoMP, naContaAntiga, isFundador, renovacaoAutorizada } from '../_lib.js';
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ loggedIn: false });
  const sub = await getSub(env, user.email);
  return json({
    loggedIn: true,
    email: user.email,
    // Nome de usuário (10/12/2026): usado em todo o site; sem nome, o site pede para escolher. Veja _nome.js.
    ...(await nomeDaConta(env, user.email).catch(() => ({ nick: null, regras: false }))),
    admin: isAdmin(user, env),
    active: isAdmin(user, env) || subActive(sub),
    until: sub ? sub.until : null,
    status: sub ? sub.status : null,
    // Contagem central das 3 indicações grátis (trilha + chat) e saldos comprados antes.
    picks: await pickStatus(env, user.email),
    // 11/12/2026 (André): pontos conquistados participando (resenhas, HYPAR, amigos indicados, Desafio do Mês), ao lado do nome.
    pontos: pontosDe(await db(env, `credit_ledger?email=eq.${encodeURIComponent(user.email.toLowerCase())}&kind=in.(${RANK_KINDS.join(',')})&select=kind,delta&limit=5000`).catch(() => [])),
    // Migração para a conta do CNPJ: assinatura ativa que ainda está na conta antiga → o site pede para renovar (sem cobrar agora).
    ...(migracaoMP(env) && sub && sub.status === 'authorized' && subActive(sub) && !isAdmin(user, env) && await naContaAntiga(env, sub.preapproval_id).catch(() => false)
      && !(await renovacaoAutorizada(env, user.email).catch(() => null))
      ? { migrar: { fundador: await isFundador(env, user.email), ate: sub.until } } : {}),
  });
};
