import { json, getUser, isAdmin, rpc } from '../../_lib.js';
import { period, overview, months, projecoes, assinantes, funil, cacCanais, flow, spDate } from '../../_negocio.js';
import { SOURCE_LABEL } from '../../_metricas.js';
import { canais } from '../../_alertas.js';
import { loadBase } from '../../_negocio_dados.js';
// Painel do dono (Fase 3): visão geral, financeiro, assinantes, funil e CAC num período.
// GET ?p=hoje|7|30|90|mes|mes_ant|ano|custom&from=AAAA-MM-DD&to=AAAA-MM-DD
// Lê tudo do banco (cópia local dos pagamentos, histórico de assinatura, origem, custos) e calcula em functions/_negocio.js.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const q = new URL(request.url).searchParams;
  const now = Date.now();
  const per = period(q.get('p') || '30', now, q.get('from'), q.get('to'));
  try {
    const { B, missing, skip, costs } = await loadBase(env, now);
    const [nav, navPrev] = await Promise.all([per, per.prev].map((x) => rpc(env, 'fdc_funil', { p_from: x.from || spDate(x.t0), p_to: x.to || spDate(x.t1 - 1), p_skip: skip }).catch(() => { if (!missing.includes('fdc_funil')) missing.push('fdc_funil'); return []; })));
    return json({
      periodo: { key: per.key, label: per.label, from: per.from, to: per.to, days: per.days, prev: { from: per.prev.from, to: per.prev.to } },
      missing, amostra: { contas: B.U.length, jaPagaram: Object.keys(B.first).length, pagamentos: B.P.length },
      kpis: overview(B, per), meses: months(B, 12), projecoes: projecoes(B), assinantes: assinantes(B, per),
      funil: funil(B, per, nav || [], navPrev || []), cac: cacCanais(B, per),
      receita: (({ novos, canc, pausas, renovEmails, recusEmails, ...r }) => r)(flow(B, per.t0, per.t1)),
      canais: canais(B), navPorOrigem: (() => { const o = {}; for (const r of nav || []) if (r.k === 'visita' || r.k === 'trilha_email') { o[r.src] ||= { visitantes: 0, iniciaram: 0 }; o[r.src][r.k === 'visita' ? 'visitantes' : 'iniciaram'] += r.n; } return o; })(),
      custos: costs.slice(0, 60), labels: { ...SOURCE_LABEL, 'sem registro': 'Sem registro' },
    });
  } catch (e) {
    return json({ error: 'falha', msg: String(e.message || e).slice(0, 200) }, 500);
  }
};
