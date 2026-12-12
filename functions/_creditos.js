// Carteira unificada de créditos (Etapa 3B). Regras e valores definidos pelo André em 06/12/2026.
// Para mudar um valor, mude aqui: o site, a carteira, o chat e o Painel passam a usar o valor novo.
// Créditos só são CONCEDIDOS a assinantes ativos. Saldos antigos (comprados ou ganhos) nunca são apagados.
// Venda de pacotes de créditos no Pix: religada em 09/12/2026 (decisão do André), só para assinantes, como ATALHO
// (o caminho principal continua sendo ganhar participando). Para pausar: CREDITOS_VENDA_DESLIGADA=1 no Cloudflare.
import { db, rpc, getSub, subActive, lower, CHAT_MENSAL } from './_lib.js';
import { CONVERSA } from './_comunidade.js';

export const PACOTES = {
  c5: { id: 'c5', qty: 5, valor: 9.90 },    // 12/12/2026 (André): 5 créditos por R$ 9,90
  c10: { id: 'c10', qty: 10, valor: 12.90 }, // 12/12/2026 (André): 10 créditos por R$ 12,90; só no cartão
};
export const vendaAtiva = (env) => String(env.CREDITOS_VENDA_DESLIGADA || '') !== '1';
// Meio de pagamento dos pacotes. 09/12/2026: CARTÃO (Checkout do Mercado Pago) enquanto a conta do CNPJ não consegue
// cadastrar chave Pix (restrição do próprio Mercado Pago). Quando o Pix liberar: CREDITOS_MEIO=pix no Cloudflare.
// 10/12/2026: o André cadastrou a chave Pix da conta do CNPJ (pelo Mercado Livre); o Pix volta a ser o padrão.
// 10/12/2026 (tarde): no Pix do MEI aparece o nome pessoal do André ("70.524.107 ANDRE SIMANTOB RUBINSZTAJN");
// a pedido dele, o CARTÃO volta a ser o padrão e o Pix fica desligado. Para religar o Pix: CREDITOS_MEIO=pix no Cloudflare.
// 11/12/2026 (André): sem Pix enquanto MEI. O site não tem mais a tela do Pix; NÃO configurar CREDITOS_MEIO=pix no Cloudflare.
export const meioCreditos = (env) => (String(env.CREDITOS_MEIO || '').toLowerCase() === 'pix' ? 'pix' : 'cartao');

export const REWARDS = {
  GIFT: 0,            // 12/12/2026 (André): não há presente ao assinar, só o bônus do Anual (era 10, depois 5)
  FIRST_REVIEW: 2,    // 12/12/2026 (André): bônus da 1ª resenha com no mínimo FIRST_REVIEW_LINHAS linhas (era 3), além do REVIEW
  FIRST_REVIEW_LINHAS: 7,
  REFERRAL: 10,       // amigo indicado que assina, com o 1º pagamento confirmado (era 15; André, 09/12/2026)
  HYPE_MILESTONE: 3,  // SIGILOSO: resenha que alcança HYPE_AT HYPAR. Nunca divulgar; só avisar a quem ganhou.
  HYPE_AT: 10,
  REVIEW_HOLD_H: 24,
  REFERRAL_MAX_MONTH: 20, // teto de recompensas por indicação por pessoa por mês (acima disso, o dono revisa)
  DISCUSSION: 5,      // discussão aberta pela pessoa que recebe comentários de DISCUSSION_PEOPLE pessoas diferentes (vale para cada discussão; André, 09/12/2026)
  DISCUSSION_PEOPLE: 3,
  REVIEW: 0,          // 12/12/2026 (André): só a 1ª resenha (FIRST_REVIEW) rende créditos; antes 1 e depois 2. Cada resenha publicada (uma por filme), confirmada depois de REVIEW_HOLD_H horas no ar (André, 09/12/2026)
  REVIEW_DESAFIO: 0,  // 12/12/2026 (André): o Desafio do mês não tem nada a ver com resenha; só a 1ª resenha (de qualquer filme do catálogo) rende
  QUIZ_HIT: 1, QUIZ_MISS: 1, // quiz do Desafio do mês: +1 por acerto, -1 por erro (saldo nunca negativo)
  ANUAL: 5,           // escolheu o plano ANUAL: +5 de bônus além do presente de assinante (uma vez por pessoa; 12/12/2026, André: era 10)
  MENSAL: CHAT_MENSAL, // todo mês de assinatura ativa (chave 'mensal:AAAA-MM'; André, 11/12/2026). Concedido em chatStatus (_lib.js).
  DIA1: 0,            // 12/12/2026 (André): desligado; o bônus de +5 é o do plano Anual (era +5 para quem assinava até DIA1_H horas depois da trilha)
  DIA1_H: 24,
};

// O que a plataforma divulga (a recompensa por HYPAR fica de fora de propósito).
export const PUBLIC_RULES = [
  ...(REWARDS.GIFT > 0 ? [{ k: 'presente', i: '🎁', v: REWARDS.GIFT, s: 'Ao assinar', t: `🎁 Presente de assinante: +${REWARDS.GIFT} créditos ao assinar` }] : []),
  { k: 'mensal', i: '📆', v: REWARDS.MENSAL, s: 'Todo mês (valem até o fim do mês)', t: `📆 Todo mês de assinatura ativa: +${REWARDS.MENSAL} créditos, que valem até o fim do mês (não acumulam)` },
  ...(REWARDS.DIA1 > 0 ? [{ k: 'dia1', i: '⚡', v: REWARDS.DIA1, s: `Assinou até ${REWARDS.DIA1_H} h depois da trilha`, t: `⚡ Assinou até ${REWARDS.DIA1_H} horas depois de fazer a trilha: +${REWARDS.DIA1} créditos extras (uma vez)` }] : []),
  { k: 'anual', i: '📅', v: REWARDS.ANUAL, s: 'Bônus ao assinar o Anual', t: `📅 Plano Anual: +${REWARDS.ANUAL} créditos de bônus ao assinar (uma vez)` },
  ...(REWARDS.FIRST_REVIEW > 0 ? [{ k: 'resenha', i: '✍️', v: REWARDS.FIRST_REVIEW, s: `Sua 1ª resenha (mín. ${REWARDS.FIRST_REVIEW_LINHAS} linhas)`, t: `✍️ Sua primeira resenha na comunidade, com no mínimo ${REWARDS.FIRST_REVIEW_LINHAS} linhas: +${REWARDS.FIRST_REVIEW} créditos` }] : []),
  ...(REWARDS.REVIEW > 0 ? [{ k: 'resenhas', i: '📝', v: REWARDS.REVIEW, s: 'Cada resenha publicada', t: `📝 Cada resenha publicada (uma por filme): +${REWARDS.REVIEW} créditos` }] : []),
  ...(CONVERSA ? [{ k: 'discussao', i: '💬', v: REWARDS.DISCUSSION, s: `Discussão sua com ${REWARDS.DISCUSSION_PEOPLE} pessoas comentando`, t: `💬 Cada discussão sua que receber comentários de ${REWARDS.DISCUSSION_PEOPLE} pessoas diferentes: +${REWARDS.DISCUSSION} créditos` }] : []), // 10/12/2026: sem discussões por enquanto (CONVERSA em _comunidade.js)
  { k: 'indicacao', i: '🤝', v: REWARDS.REFERRAL, s: 'Amigo que assinar pelo seu link', t: `🤝 Cada amigo que assinar pelo seu link: +${REWARDS.REFERRAL} créditos, quando o 1º pagamento dele for confirmado` },
].sort((a, b) => b.v - a.v); // 12/12/2026 (André): na carteira, de quem dá mais créditos para quem dá menos
// Só aparecem na carteira enquanto houver Desafio do mês no ar.
export const DESAFIO_RULES = [
  { k: 'quiz', i: '🎬', v: REWARDS.QUIZ_HIT, s: 'Cada acerto no quiz do Desafio (erro tira 1)', t: `🎬 Quiz do Desafio do mês: +${REWARDS.QUIZ_HIT} por acerto e −${REWARDS.QUIZ_MISS} por erro (o saldo nunca fica negativo)` },
  ...(REWARDS.REVIEW_DESAFIO > 0 ? [{ k: 'resenha_desafio', i: '🎄', v: REWARDS.REVIEW_DESAFIO, s: 'Resenha de filme do Desafio', t: `🎬 Resenha de filme do Desafio do mês: +${REWARDS.REVIEW_DESAFIO} créditos` }] : []),
];

// 12/12/2026 (André): "mínimo 7 linhas" = linhas como aparecem no celular (cerca de 55 caracteres por linha; cada parágrafo começa numa linha nova).
export const LINHA_CHARS = 55;
export const linhasResenha = (t) => String(t || '').split(/\n/).map((x) => x.trim()).filter(Boolean).reduce((n, x) => n + Math.ceil(x.length / LINHA_CHARS), 0);
export const LABELS = {
  saldo_anterior: 'Saldo que você já tinha', presente: 'Presente de assinante', mensal: 'Créditos do mês', dia1: 'Bônus do 1º dia', resenha: 'Primeira resenha', hypar: 'Reconhecimento da comunidade',
  indicacao: 'Amigo indicado assinou', anual: 'Bônus do plano Anual', discussao: 'Discussão movimentada', quiz: 'Quiz do Desafio do mês', dono: 'Cortesia do Pipoca com Feijão', pix: 'Compra no Pix', expirou: 'Créditos do mês que expiraram', cartao: 'Compra no cartão', chat: 'Conversa no chat', estorno: 'Devolução de crédito',
};

const E = encodeURIComponent;
export const maskEmail = (e) => { const [u, d] = String(e).split('@'); return (u.length <= 2 ? u[0] + '*' : u.slice(0, 2) + '***') + '@' + (d || ''); };

// Confere e concede as recompensas que dependem de validação (chamado quando a pessoa abre a carteira ou o chat).
// Seguro contra repetição: cada recompensa tem uma chave única no histórico.
export async function checkRewards(env, email) {
  const sub = await getSub(env, email).catch(() => null);
  if (!subActive(sub)) return [];
  const got = [];
  const hold = new Date(Date.now() - REWARDS.REVIEW_HOLD_H * 3600e3).toISOString();
  const [first, big] = await Promise.all([
    db(env, `posts?email=eq.${E(email)}&kind=eq.review&status=eq.ok&created_at=lte.${hold}&select=id,film,body&order=created_at.asc&limit=50`).then((rows) => (rows || []).filter((p) => linhasResenha(p.body) >= REWARDS.FIRST_REVIEW_LINHAS).slice(0, 1)).catch(() => []),
    db(env, `posts?email=eq.${E(email)}&kind=eq.review&status=eq.ok&hypes=gte.${REWARDS.HYPE_AT}&select=id,film`).catch(() => []),
  ]);
  if (REWARDS.FIRST_REVIEW > 0 && first && first[0]) {
    const b = await rpc(env, 'grant_credits', { p_email: email, p_qty: REWARDS.FIRST_REVIEW, p_kind: 'resenha', p_key: 'primeira_resenha', p_note: `Sua primeira resenha: ${first[0].film}`, p_seen: false }).catch(() => -1);
    if (b >= 0) got.push('resenha');
  }
  for (const t of await rewardReviews(env, email, hold).catch(() => [])) got.push(t);
  if (CONVERSA) for (const t of await rewardDiscussions(env, email).catch(() => [])) got.push(t);
  for (const p of big || []) {
    const b = await rpc(env, 'grant_credits', { p_email: email, p_qty: REWARDS.HYPE_MILESTONE, p_kind: 'hypar', p_key: 'hypar10:' + p.id, p_note: `Sua resenha de ${p.film} alcançou ${REWARDS.HYPE_AT} HYPAR`, p_seen: false }).catch(() => -1);
    if (b >= 0) got.push('hypar');
  }
  return got;
}

// Discussão movimentada: para cada discussão (tópico) aberta pela pessoa que recebeu comentários de
// REWARDS.DISCUSSION_PEOPLE pessoas diferentes (ela mesma não conta; só comentários publicados), +REWARDS.DISCUSSION créditos.
// Uma vez por discussão (chave 'discussao:<id>'). Só para assinante ativo (a comunidade já é só de assinantes).
// topicId: confere só essa discussão (chamado quando alguém comenta); sem topicId, confere todas da pessoa.
export async function rewardDiscussions(env, email, topicId = null) {
  const sub = await getSub(env, email).catch(() => null);
  if (!subActive(sub)) return [];
  const topics = (await db(env, `posts?email=eq.${E(email)}&kind=eq.topic&status=eq.ok${topicId ? `&id=eq.${Number(topicId)}` : ''}&select=id,film,title&limit=500`).catch(() => [])) || [];
  if (!topics.length) return [];
  const ids = topics.map((t) => t.id);
  const coms = (await db(env, `posts?parent_id=in.(${ids.join(',')})&kind=eq.comment&status=eq.ok&select=parent_id,email&limit=10000`).catch(() => [])) || [];
  const got = [];
  for (const t of topics) {
    const people = new Set(coms.filter((c) => c.parent_id === t.id && lower(c.email) !== lower(email)).map((c) => lower(c.email)));
    if (people.size < REWARDS.DISCUSSION_PEOPLE) continue;
    const nome = t.title || t.film || 'sua discussão';
    const b = await rpc(env, 'grant_credits', { p_email: email, p_qty: REWARDS.DISCUSSION, p_kind: 'discussao', p_key: 'discussao:' + t.id, p_note: `${REWARDS.DISCUSSION_PEOPLE} pessoas comentaram sua discussão "${String(nome).slice(0, 60)}"`, p_seen: false }).catch(() => -1);
    if (b >= 0) got.push('discussao');
  }
  return got;
}

// Código do link de indicação (só assinante).
export async function refCode(env, email) {
  const rows = await db(env, `ref_codes?email=eq.${E(email)}&select=code`);
  if (rows && rows[0]) return rows[0].code;
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  for (let i = 0; i < 5; i++) {
    const code = [...crypto.getRandomValues(new Uint8Array(8))].map((x) => abc[x % abc.length]).join('');
    try { await db(env, 'ref_codes', { method: 'POST', body: [{ email, code }] }); return code; } catch (e) {
      const again = await db(env, `ref_codes?email=eq.${E(email)}&select=code`).catch(() => []);
      if (again && again[0]) return again[0].code;
    }
  }
  throw new Error('ref_code');
}

// Liga um amigo a quem indicou. Só vale para quem nunca assinou e ainda não foi indicado; nunca a própria pessoa.
// accountCreated: data de criação da conta do amigo (contas antigas não podem ser "indicadas" depois).
export async function bindReferral(env, friendEmail, code, accountCreated = null) {
  const friend = lower(friendEmail);
  if (!/^[a-z0-9]{6,12}$/.test(String(code || ''))) return { ok: false, error: 'codigo' };
  const owner = await db(env, `ref_codes?code=eq.${E(code)}&select=email`).catch(() => []);
  const referrer = owner && owner[0] && owner[0].email;
  if (!referrer) return { ok: false, error: 'codigo' };
  if (referrer === friend) return { ok: false, error: 'proprio' };
  if (accountCreated && Date.now() - new Date(accountCreated).getTime() > 7 * 864e5) return { ok: false, error: 'conta_antiga' };
  const sub = await getSub(env, friend).catch(() => null);
  if (sub && (sub.until || sub.status === 'authorized')) return { ok: false, error: 'ja_assinou' };
  try { await db(env, 'referrals', { method: 'POST', body: [{ friend_email: friend, referrer_email: referrer }] }); }
  catch (e) { return { ok: false, error: 'ja_indicado' }; }
  return { ok: true };
}

// Pagamento de assinatura confirmado: recompensa quem indicou (uma vez por amigo, só se quem indicou é assinante).
export async function rewardReferral(env, friendEmail) {
  const friend = lower(friendEmail);
  const rows = await db(env, `referrals?friend_email=eq.${E(friend)}&status=eq.pendente&select=*`).catch(() => []);
  const r = rows && rows[0];
  if (!r) return null;
  const done = (status, reason) => db(env, `referrals?friend_email=eq.${E(friend)}&status=eq.pendente`, { method: 'PATCH', body: { status, reason, done_at: new Date().toISOString() } }).catch(() => {});
  const sub = await getSub(env, r.referrer_email).catch(() => null);
  if (!subActive(sub)) { await done('recusada', 'quem indicou não era assinante quando o amigo pagou'); return 'recusada'; }
  const month = new Date(Date.now() - 30 * 864e5).toISOString();
  const recent = await db(env, `referrals?referrer_email=eq.${E(r.referrer_email)}&status=eq.recompensada&done_at=gte.${month}&select=friend_email`).catch(() => []);
  if ((recent || []).length >= REWARDS.REFERRAL_MAX_MONTH) return 'pendente'; // fica para o dono revisar no Painel
  const b = await rpc(env, 'grant_credits', { p_email: r.referrer_email, p_qty: REWARDS.REFERRAL, p_kind: 'indicacao', p_key: 'indicacao:' + friend, p_note: `${maskEmail(friend)} assinou pelo seu link`, p_seen: false });
  await done('recompensada', b >= 0 ? null : 'já recompensada antes');
  return 'recompensada';
}

// Resumo da carteira (só da própria pessoa). Consumos do chat são agrupados por dia, para o histórico ficar legível.
export async function wallet(env, email) {
  const [bal, rows] = await Promise.all([
    db(env, `chat_credits?email=eq.${E(email)}&select=balance`),
    db(env, `credit_ledger?email=eq.${E(email)}&select=id,delta,kind,note,seen,created_at&order=created_at.desc&limit=400`),
  ]);
  const L = rows || [];
  const earned = L.filter((r) => r.delta > 0 && r.kind !== 'estorno').reduce((a, r) => a + r.delta, 0);
  const spentGross = -L.filter((r) => r.delta < 0 && r.kind !== 'expirou').reduce((a, r) => a + r.delta, 0); // 12/12/2026: créditos do mês que expiraram não contam como usados
  const back = L.filter((r) => r.kind === 'estorno').reduce((a, r) => a + r.delta, 0);
  const hist = [], day = {};
  for (const r of L) {
    if (r.kind === 'chat' || r.kind === 'estorno') {
      const d = new Date(new Date(r.created_at).getTime() - 3 * 3600e3).toISOString().slice(0, 10);
      if (!day[d]) { day[d] = { at: r.created_at, delta: 0, kind: 'chat', label: 'Conversas no chat', n: 0 }; hist.push(day[d]); }
      day[d].delta += r.delta; if (r.kind === 'chat') day[d].n++;
      continue;
    }
    hist.push({ at: r.created_at, delta: r.delta, kind: r.kind, label: LABELS[r.kind] || r.kind, note: r.note || '' });
  }
  return {
    balance: bal && bal[0] ? bal[0].balance : 0,
    earned, spent: Math.max(0, spentGross - back),
    history: hist.filter((h) => h.delta !== 0 || h.kind !== 'chat').slice(0, 60).map((h) => h.kind === 'chat' ? { ...h, note: `${h.n} ${h.n === 1 ? 'mensagem' : 'mensagens'}` } : h),
    notices: L.filter((r) => !r.seen).map((r) => ({ id: r.id, delta: r.delta, kind: r.kind, note: r.note })),
  };
}

// Plano Anual: +REWARDS.ANUAL créditos, uma vez por pessoa (chave 'anual'), quando a assinatura anual é autorizada.
// Vale para novos assinantes (somam com o presente de assinante) e para os fundadores que renovam no Anual
// pelo botão da migração (esses já tinham recebido o presente antes: ganham o bônus do Anual).
// 11/12/2026 (Plano do funil, 7.3): bônus de 1º dia. Quem assina até DIA1_H horas depois de fazer a trilha ganha +DIA1,
// uma vez por pessoa (chave 'dia1'). O horário vem do servidor (free_picks da trilha), nunca do navegador.
export const dentroDia1 = (trilhaAt, agora = Date.now()) => !!trilhaAt && agora - new Date(trilhaAt).getTime() >= 0 && agora - new Date(trilhaAt).getTime() <= REWARDS.DIA1_H * 3600e3;
export async function rewardDia1(env, email, agora = Date.now()) {
  if (!(REWARDS.DIA1 > 0)) return -1; // 12/12/2026: desligado
  const r = await db(env, `free_picks?email=eq.${E(email)}&source=eq.trilha&select=created_at&limit=1`).catch(() => null);
  if (!r || !r[0] || !dentroDia1(r[0].created_at, agora)) return -1;
  return rpc(env, 'grant_credits', { p_email: email, p_qty: REWARDS.DIA1, p_kind: 'dia1', p_key: 'dia1', p_note: `Bônus por assinar até ${REWARDS.DIA1_H} h depois da trilha`, p_seen: false }).catch(() => -1);
}
export async function rewardAnnual(env, email) {
  return rpc(env, 'grant_credits', { p_email: email, p_qty: REWARDS.ANUAL, p_kind: 'anual', p_key: 'anual', p_note: 'Bônus por escolher o plano Anual', p_seen: false }).catch(() => -1);
}

// Cada resenha publicada (uma por filme): +REVIEW; se o filme era do Desafio do mês e a resenha foi escrita durante o
// desafio, +REVIEW_DESAFIO. Chave 'resenha_filme:<filme>' (apagar e republicar não paga de novo). Mesmo prazo da 1ª resenha.
export async function rewardReviews(env, email, hold) {
  const [rows, des] = await Promise.all([
    db(env, `posts?email=eq.${E(email)}&kind=eq.review&status=eq.ok&created_at=lte.${hold}&select=film,created_at&limit=500`).catch(() => []),
    db(env, 'desafios?status=in.(ativo,encerrado)&select=filmes,inicio,fim&limit=60').catch(() => []),
  ]);
  const got = [];
  for (const r of rows || []) {
    const t = Date.parse(r.created_at), dobro = (des || []).some((d) => (d.filmes || []).includes(r.film) && d.inicio && Date.parse(d.inicio) <= t && (!d.fim || Date.parse(d.fim) > t));
    if (!((dobro ? REWARDS.REVIEW_DESAFIO : REWARDS.REVIEW) > 0)) continue;
    const b = await rpc(env, 'grant_credits', { p_email: email, p_qty: dobro ? REWARDS.REVIEW_DESAFIO : REWARDS.REVIEW, p_kind: 'resenha', p_key: 'resenha_filme:' + r.film, p_note: `${dobro ? 'Resenha do Desafio do mês' : 'Resenha'}: ${r.film}`, p_seen: false }).catch(() => -1);
    if (b >= 0) got.push('resenha');
  }
  return got;
}
