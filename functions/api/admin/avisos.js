import { json, getUser, isAdmin, isAdminEmail, db } from '../../_lib.js';
import CATALOG from '../../_catalog.js';
import FEIJAO from '../../_feijao.js';
import { vodReport } from '../../_vod.js';
import { PREFIXO_CHARS } from '../chat.js';
import { montarAvisos, custoMedio } from '../../_avisos.js';
// Painel > 🔔 Avisos: o que precisa da ação do dono e as novidades desde a última visita.
// GET ?since=ISO (última visita, guardada no navegador do dono) &put=US$ colocados na Anthropic (campo de Chat com IA).
// Cada consulta falha sozinha: se uma tabela não existe, vira aviso de "rode o SQL", nunca derruba a lista.
const enc = encodeURIComponent;
// Tabela (ou coluna) que cada SQL cria: se a consulta falha, o SQL não foi rodado.
const PROVAS = { sugestoes: 'suggestions?select=id&limit=1', etapa1: 'free_picks?select=email&limit=1', etapa2: 'posts?select=id&limit=1', etapa2b: 'posts?select=title&limit=1', etapa3: 'credit_ledger?select=email&limit=1', etapa5: 'metrics?select=id&limit=1', etapa6: 'suggestions?select=motivo,grau&limit=1', etapa6d: 'cine_profiles?select=email&limit=1' };

export const onRequestGet = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  const u = new URL(request.url), now = Date.now();
  const sinceRaw = Date.parse(u.searchParams.get('since') || '');
  const since = new Date(Number.isFinite(sinceRaw) ? sinceRaw : now - 864e5).toISOString(); // 1ª visita: últimas 24 h
  const put = Number(u.searchParams.get('put'));
  const q = (p) => db(env, p).then((r) => r || []).catch(() => null); // null = falhou
  const sql = {};
  await Promise.all(Object.entries(PROVAS).map(async ([k, p]) => { sql[k] = (await q(p)) !== null; }));
  if (!sql.sugestoes) sql.etapa6 = null; // sem a tabela, o aviso é o do sugestoes.sql
  if (!sql.etapa2) sql.etapa2b = null;
  const semana = new Date(now - 7 * 864e5).toISOString();
  const [sug, posts, reports, refs, subs, usage, novosPosts, novasSug, users, evs, uso7] = await Promise.all([
    sql.sugestoes ? q('suggestions?status=eq.nova&select=id') : null,
    sql.etapa2 ? q('posts?status=eq.hidden&select=id') : null,
    sql.etapa2 ? q('posts?reports=gt.0&status=eq.ok&select=id') : null,
    sql.etapa3 ? q('referrals?status=eq.pendente&select=friend_email') : null,
    q('subscriptions?select=email,status,until,updated_at,note'),
    Number.isFinite(put) && put > 0 ? q('chat_usage?select=in_tokens,cache_read,cache_write,out_tokens&limit=100000') : null,
    sql.etapa2 ? q(`posts?created_at=gt.${enc(since)}&status=eq.ok&select=kind,email`) : null,
    sql.sugestoes ? q(`suggestions?created_at=gt.${enc(since)}&select=email`) : null,
    fetch(`${env.SUPABASE_URL}/auth/v1/admin/users?page=1&per_page=1000`, { headers: { apikey: env.SUPABASE_SERVICE_KEY } }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    // alertas que o site já registra (os mesmos que vão por e-mail): 7 dias para os problemas, desde a última visita para as novidades
    q(`events?created_at=gt.${enc(since < semana ? since : semana)}&kind=in.(assinatura_nova,assinatura_cancelled,assinatura_paused,cobranca_paga,cobranca_recusada,reembolso,chat_bloqueio,erro_chat,erro_webhook,erro_reembolso)&select=kind,detail,created_at&order=created_at.desc&limit=2000`),
    q(`chat_usage?created_at=gt.${enc(semana)}&select=in_tokens,cache_read,cache_write,out_tokens&limit=100000`), // custo médio por mensagem (7 dias)
  ]);
  const E = evs || [], ev = (k, desde) => E.filter((e) => (Array.isArray(k) ? k.includes(e.kind) : e.kind === k) && e.created_at > desde);
  const notMe = (r) => !isAdminEmail(r.email, env);
  const S = (subs || []).filter(notMe);
  const ativo = (s) => s.until && Date.parse(s.until) > now;
  const grau = CATALOG.map((d) => FEIJAO[d[0]]);
  // custo da IA com os mesmos preços do Painel (Haiku 5.5, até 100 mil tokens)
  const gasto = usage ? usage.reduce((a, r) => a + ((r.in_tokens || 0) * 0.10 + (r.cache_read || 0) * 0.01 + (r.cache_write || 0) * 0.125 + (r.out_tokens || 0) * 0.50) / 1e6, 0) : null;
  const P = (novosPosts || []).filter(notMe);
  const avisos = montarAvisos({
    env: Object.fromEntries(['MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET', 'RESEND_API_KEY', 'ANTHROPIC_API_KEY', 'GITHUB_TOKEN'].map((k) => [k, !!env[k]])),
    sql,
    sugNovas: (sug || []).length,
    grauPendentes: grau.filter((g) => !(g && g[1] > 0)).length,
    grauPublicados: grau.filter((g) => g && g[1] > 0).length,
    moderacao: (posts || []).length + (reports || []).length,
    indicacoes: (refs || []).length,
    saldoIA: gasto == null ? null : put - gasto,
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
