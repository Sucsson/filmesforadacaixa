import { ciResumo } from '../../_ci.js';
import { tetoDoDia } from '../../_teto_ia.js';
import { json, getUser, isAdmin, isAdminEmail, db } from '../../_lib.js';
import CATALOG from '../../_catalog.js';
import FEIJAO from '../../_feijao.js';
import { vodReport } from '../../_vod.js';
import { PREFIXO_CHARS } from '../chat.js';
import { montarAvisos, custoMedio, sqlStatus } from '../../_avisos.js';
import { checarSaldoIA, lerCredito, salvarCredito } from '../../_saldo_ia.js';
import { rodarRecuperacao } from '../../_recupera.js';
// Painel > 🔔 Avisos: o que precisa da ação do dono e as novidades desde a última visita.
// GET ?since=ISO (última visita, guardada no navegador do dono) &put=US$ colocados na Anthropic (campo de Chat com IA).
// Cada consulta falha sozinha: se uma tabela não existe, vira aviso de "rode o SQL", nunca derruba a lista.
const enc = encodeURIComponent;
export const onRequestGet = async ({ request, env, waitUntil }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  const u = new URL(request.url), now = Date.now();
  const sinceRaw = Date.parse(u.searchParams.get('since') || '');
  const since = new Date(Number.isFinite(sinceRaw) ? sinceRaw : now - 864e5).toISOString(); // 1ª visita: últimas 24 h
  const put = Number(u.searchParams.get('put'));
  const q = (p) => db(env, p).then((r) => r || []).catch(() => null); // null = falhou
  const sql = await sqlStatus(q);
  const semana = new Date(now - 7 * 864e5).toISOString();
  const [sug, corr, posts, reports, refs, subs, usage, novosPosts, novasSug, users, evs, uso7] = await Promise.all([
    sql.sugestoes ? q('suggestions?status=eq.nova&select=id') : null,
    sql.etapa13 ? q('corrections?status=eq.nova&select=id') : null,
    sql.etapa2 ? q('posts?status=eq.hidden&select=id') : null,
    sql.etapa2 ? q('posts?reports=gt.0&status=eq.ok&select=id') : null,
    sql.etapa3 ? q('referrals?status=eq.pendente&select=friend_email') : null,
    q('subscriptions?select=email,status,until,updated_at,note'),
    null, // custo total da IA: agora em _saldo_ia.js (inclui cards, perfil, Instagram e perguntas ao Painel)
    sql.etapa2 ? q(`posts?created_at=gt.${enc(since)}&status=eq.ok&select=kind,email`) : null,
    sql.sugestoes ? q(`suggestions?created_at=gt.${enc(since)}&select=email`) : null,
    fetch(`${env.SUPABASE_URL}/auth/v1/admin/users?page=1&per_page=1000`, { headers: { apikey: env.SUPABASE_SERVICE_KEY } }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    // alertas que o site já registra (os mesmos que vão por e-mail): 7 dias para os problemas, desde a última visita para as novidades
    q(`events?created_at=gt.${enc(since < semana ? since : semana)}&kind=in.(assinatura_nova,assinatura_cancelled,assinatura_paused,cobranca_paga,cobranca_recusada,reembolso,chat_bloqueio,erro_chat,erro_webhook,erro_reembolso)&select=kind,detail,created_at&order=created_at.desc&limit=2000`),
    q(`chat_usage?created_at=gt.${enc(semana)}&select=in_tokens,cache_read,cache_write,out_tokens&limit=100000`), // custo médio por mensagem (7 dias)
  ]);
  // Saldo da IA: o crédito informado fica no banco (site_config). Primeira vez: usa o valor que estava só no navegador.
  if (Number.isFinite(put) && put > 0 && !(await lerCredito(env).catch(() => null))) await salvarCredito(env, put).catch(() => {});
  const saldo = await checarSaldoIA(env, Number.isFinite(put) && put > 0 ? put : null); // também manda o e-mail de US$ 20 / US$ 5, uma vez por recarga
  if (typeof waitUntil === 'function') waitUntil(rodarRecuperacao(env).catch(() => {})); // 11/12/2026: e-mails da trilha (no máximo 1 rodada a cada 20 min)
    const E = evs || [], ev = (k, desde) => E.filter((e) => (Array.isArray(k) ? k.includes(e.kind) : e.kind === k) && e.created_at > desde);
  const notMe = (r) => !isAdminEmail(r.email, env);
  const S = (subs || []).filter(notMe);
  const ativo = (s) => s.until && Date.parse(s.until) > now;
  const grau = CATALOG.map((d) => FEIJAO[d[0]]);
  const P = (novosPosts || []).filter(notMe);
  const avisos = montarAvisos({
    env: Object.fromEntries(['MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET', 'RESEND_API_KEY', 'ANTHROPIC_API_KEY', 'GITHUB_TOKEN'].map((k) => [k, !!env[k]])),
    sql,
    sugNovas: (sug || []).length,
    correcoes: (corr || []).length,
    tetoIA: await tetoDoDia(env).catch(() => null),
    grauPendentes: grau.filter((g) => !(g && g[1] > 0)).length,
    grauPublicados: grau.filter((g) => g && g[1] > 0).length,
    ciConferir: ciResumo(CATALOG.map((d) => d[0])).conferir18, // só as dúvidas que envolvem o selo 18
    moderacao: (posts || []).length + (reports || []).length,
    indicacoes: (refs || []).length,
    saldoIA: saldo && saldo.saldo != null ? saldo.saldo : null,
    vod: vodReport(now),
    vencendo: S.filter((s) => ativo(s) && Date.parse(s.until) - now < 5 * 864e5 && s.status !== 'authorized').length,
    prefixoChars: PREFIXO_CHARS,
    custoMsg: uso7 ? custoMedio(uso7) : null,
    recusadas: ev('cobranca_recusada', semana).length,
    bloqueios: ev('chat_bloqueio', semana).length,
    erros: ev(['erro_chat', 'erro_webhook', 'erro_reembolso'], semana).map((e) => ({ kind: e.kind, at: e.created_at, detail: String(e.detail || '').slice(0, 200) })),
    novidades: {
      assinaturas: ev('assinatura_nova', since).length,
      cancelamentos: ev(['assinatura_cancelled', 'assinatura_paused'], since).length,
      renovacoes: ev('cobranca_paga', since).length,
      reembolsos: ev('reembolso', since).length,
      resenhas: P.filter((p) => p.kind === 'review').length,
      discussoes: P.filter((p) => p.kind !== 'review').length,
      sugestoes: (novasSug || []).filter(notMe).length,
      cadastros: ((users && users.users) || []).filter((x) => notMe(x) && x.created_at > since).length,
    },
  });
  return json({ avisos, since, at: new Date(now).toISOString() });
};
