import { json, getUser, isAdmin, db, lower } from '../../_lib.js';
import { authUsers } from '../../_negocio_dados.js';
import { PRICE } from '../../_negocio.js';
import { planoDoValor, NOME_PLANO } from '../../_lib.js';
// Painel do dono: ficha administrativa de um assinante (Fase 3). GET ?email=
// Só dados que o site já tem e que servem à gestão da assinatura (LGPD: nada de conversas do chat, só contagens).
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const e = lower(new URL(request.url).searchParams.get('email'));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return json({ error: 'email' }, 400);
  const q = encodeURIComponent(e);
  const safe = (p) => db(env, p).catch(() => null);
  const since = new Date(Date.now() - 30 * 864e5).toISOString(), since30d = since.slice(0, 10);
  const [users, sub, hist, courts, origin, picks, act, chat, posts] = await Promise.all([
    authUsers(env).catch(() => []), safe(`subscriptions?email=eq.${q}&select=*`), safe(`sub_history?email=eq.${q}&select=*&order=created_at.asc`),
    safe(`courtesies?email=eq.${q}&select=*&order=granted_at.asc`), safe(`user_origin?email=eq.${q}&select=*`),
    safe(`free_picks?email=eq.${q}&select=source,film,created_at&order=created_at.asc`),
    safe(`metrics?kind=eq.ativo&email=eq.${q}&select=day&order=day.desc&limit=400`),
    safe(`chat_usage?email=eq.${q}&created_at=gte.${since}&select=created_at`),
    safe(`posts?email=eq.${q}&select=kind,created_at,status`),
  ]);
  const s = sub && sub[0];
  const pre = [...new Set([s && s.preapproval_id, ...(hist || []).map((h) => h.preapproval_id)].filter(Boolean))];
  const byPre = pre.length ? await safe(`payments?preapproval_id=in.(${pre.map(encodeURIComponent).join(',')})&select=*`) : [];
  const byMail = await safe(`payments?email=eq.${q}&select=*`);
  const pays = Object.values(Object.fromEntries([...(byPre || []), ...(byMail || [])].map((p) => [p.id, p]))).sort((a, b) => String(a.date_created).localeCompare(String(b.date_created)));
  const u = users.find((x) => lower(x.email) === e);
  const dias = [...new Set((act || []).map((a) => a.day))];
  const cobr = pays.filter((p) => p.kind === 'assinatura' && ['approved', 'refunded', 'charged_back'].includes(p.status));
  // Plano pelo valor da última cobrança de assinatura (anual ≥ R$ 50; fundador R$ 9,99); sem cobrança ainda, o mensal vigente.
  const ult = pays.filter((p) => p.kind === 'assinatura' && Number(p.amount) > 0).pop();
  const pl = ult ? planoDoValor(ult.amount) : { plano: 'mensal', meses: 1 };
  return json({
    email: e, cadastro: u ? u.created_at : null, ultimoLogin: u ? u.last_sign_in_at : null, ultimoDiaAtivo: dias[0] || null,
    plano: 'Acervo Completo (' + NOME_PLANO[pl.plano] + ')', valor: ult ? Number(ult.amount) : PRICE, meses: pl.meses,
    assinatura: s ? { status: s.status, until: s.until, note: s.note, desde: s.updated_at } : null,
    primeiraAssinatura: cobr[0] ? cobr[0].date_approved || cobr[0].date_created : null,
    pagamentos: pays.map((p) => ({ id: p.id, kind: p.kind, status: p.status, detalhe: p.status_detail, valor: p.amount, taxa: p.fee, liquido: p.net, devolvido: p.refunded, data: p.date_approved || p.date_created })),
    historico: (hist || []).map((h) => ({ data: h.created_at, de: h.status_from, para: h.status_to, ate: h.until_to, origem: h.source, motivo: h.reason, por: h.actor })),
    cortesias: (courts || []).map((c) => ({ data: c.granted_at, por: c.granted_by, motivo: c.reason, ate: c.until })),
    origem: origin && origin[0] ? origin[0] : null,
    atividade: { dias30: dias.filter((d) => d >= since30d).length, diasTotal: dias.length, chat30: (chat || []).length, indicacoesGratis: (picks || []).length,
      resenhas: (posts || []).filter((p) => p.kind === 'review' && p.status !== 'removed').length, discussoes: (posts || []).filter((p) => p.kind !== 'review' && p.status !== 'removed').length },
  });
};
