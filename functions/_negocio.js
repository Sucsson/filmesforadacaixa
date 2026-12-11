// Inteligência comercial e financeira (painel, Fase 3 — 08/12/2026).
// Funções puras: recebem as linhas já lidas do banco e devolvem os indicadores. Nada aqui acessa a rede.
// Definições (valem para o Painel inteiro; documentadas em docs/auditoria-painel.md, seção 8):
//  - Pagamento "cobrado": assinatura com status approved, refunded ou charged_back (o dinheiro entrou, mesmo que depois tenha voltado).
//  - Pagante numa data t: tem pagamento de assinatura APROVADO (não devolvido) que cobre t: 33 dias para a cobrança mensal
//    (mensal + 3 dias de folga, a mesma regra do acesso) e 368 dias para a anual (12 meses + 3 dias).
//  - Planos (dez/2026): mensal R$ 12,90, anual R$ 99,90 (cobrado de uma vez) e fundadores R$ 9,99/mês. O plano de cada cobrança
//    sai do valor (≥ R$ 50 = anual). MRR/ARR somam o valor MENSAL EQUIVALENTE de cada pagante (anual ÷ 12).
//  - Pagantes AGORA (estoque): assinatura authorized com acesso válido (tabela subscriptions), como na auditoria da Fase 1.
//  - Novo assinante: e-mail cujo PRIMEIRO pagamento de assinatura cobrado caiu no período.
//  - Cancelamento: mudança para "cancelled" no histórico (sub_history) dentro do período (uma por pessoa).
//  - Tudo em horário de Brasília. Contas do dono ficam fora antes de chegar aqui.
import { PLANOS, planoDoValor } from './_lib.js';
export const PRICE = PLANOS.mensal.valor; // preço mensal vigente (só para quem ainda não tem cobrança registrada)
export const ANUAL_DIAS = 368;
export const DAY = 864e5;
export const GRACE_DAYS = 33;
const SP = -3 * 3600e3;
export const spDate = (t) => new Date(t + SP).toISOString().slice(0, 10);
export const dayStart = (d) => Date.parse(d + 'T00:00:00-03:00');
const monthKey = (t) => spDate(t).slice(0, 7);
const addMonths = (ym, k) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + k, 1)); return d.toISOString().slice(0, 7); };
const lower = (s) => String(s || '').trim().toLowerCase();
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
const ts = (v) => (v ? new Date(v).getTime() : NaN);
const COBRADO = new Set(['approved', 'refunded', 'charged_back']);

// ---------- períodos ----------
// p: hoje | 7 | 30 | 90 | mes | mes_ant | ano | custom (from/to AAAA-MM-DD). Devolve { from, to, t0, t1, days, label } e o período anterior de mesmo tamanho.
export function period(p, now = Date.now(), from, to) {
  const today = spDate(now); let a, b = today, label;
  const ym = today.slice(0, 7);
  if (p === 'hoje') { a = today; label = 'Hoje'; }
  else if (p === '7' || p === '30' || p === '90') { a = spDate(dayStart(today) - (Number(p) - 1) * DAY); label = `Últimos ${p} dias`; }
  else if (p === 'mes') { a = ym + '-01'; label = 'Mês atual'; }
  else if (p === 'mes_ant') { const pm = addMonths(ym, -1); a = pm + '-01'; b = spDate(dayStart(ym + '-01') - DAY); label = 'Mês anterior'; }
  else if (p === 'ano') { a = today.slice(0, 4) + '-01-01'; label = 'Ano atual'; }
  else {
    const ok = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !isNaN(dayStart(d));
    a = ok(from) ? from : spDate(dayStart(today) - 29 * DAY); b = ok(to) ? to : today;
    if (a > b) [a, b] = [b, a]; if (b > today) b = today; if (a > b) a = b;
    if (dayStart(b) - dayStart(a) > 730 * DAY) a = spDate(dayStart(b) - 730 * DAY);
    label = 'Personalizado';
  }
  const t0 = dayStart(a), t1 = dayStart(b) + DAY, days = Math.round((t1 - t0) / DAY);
  const prev = { from: spDate(t0 - days * DAY), to: spDate(t0 - DAY), t0: t0 - days * DAY, t1: t0, days };
  return { key: p, from: a, to: b, t0, t1, days, label, prev };
}

// ---------- base: normaliza as linhas ----------
export function base({ users = [], subs = [], hist = [], pays = [], courts = [], origins = [], picks = [], costs = [], active = {}, marcas = [], now = Date.now() }) {
  const pre = {}; // preapproval -> e-mail da assinatura (o pagador do MP pode ter outro e-mail)
  for (const s of subs) if (s.preapproval_id) pre[s.preapproval_id] = lower(s.email);
  for (const h of hist) if (h.preapproval_id && !pre[h.preapproval_id]) pre[h.preapproval_id] = lower(h.email);
  const P = pays.filter((p) => p.kind === 'assinatura').map((p) => ({ ...p, email: pre[p.preapproval_id] || lower(p.email), t: ts(p.date_approved || p.date_created), tu: ts(p.date_updated || p.date_approved || p.date_created), amount: Number(p.amount) || 0, fee: Number(p.fee) || 0, net: p.net == null ? null : Number(p.net), refunded: Number(p.refunded) || 0 }))
    .filter((p) => p.email && !isNaN(p.t)).sort((a, b) => a.t - b.t);
  const X = pays.filter((p) => p.kind !== 'assinatura').map((p) => ({ ...p, t: ts(p.date_approved || p.date_created), amount: Number(p.amount) || 0, fee: Number(p.fee) || 0 }));
  const H = hist.map((h) => ({ ...h, email: lower(h.email), t: ts(h.created_at) })).filter((h) => !isNaN(h.t)).sort((a, b) => a.t - b.t);
  const U = users.map((u) => ({ email: lower(u.email), t: ts(u.created_at), last: ts(u.last_sign_in_at) })).filter((u) => u.email && !isNaN(u.t));
  const first = {}; // 1º pagamento cobrado por e-mail
  for (const p of P) if (COBRADO.has(p.status) && !(p.email in first)) first[p.email] = p.t;
  for (const p of P) { const pl = planoDoValor(p.amount); p.plano = pl.plano; p.meses = pl.meses; p.mensal = pl.mensal; p.dias = pl.meses >= 12 ? ANUAL_DIAS : GRACE_DAYS; }
  const approvedBy = {}; for (const p of P) if (p.status === 'approved') (approvedBy[p.email] ||= []).push(p.t);
  const covers = {}; for (const p of P) if (p.status === 'approved') (covers[p.email] ||= []).push({ t: p.t, fim: p.t + p.dias * DAY, mensal: p.mensal, plano: p.plano });
  const lastAny = {}; for (const p of P) if (p.amount > 0) lastAny[p.email] = p; // última cobrança (qualquer status), para saber o plano de quem ainda não pagou
  const cancels = H.filter((h) => h.status_to === 'cancelled' && h.source !== 'registro_inicial');
  const O = Object.fromEntries(origins.map((o) => [lower(o.email), o]));
  const FP = {}; for (const f of picks) if (f.source === 'trilha' || f.source === 'chat') (FP[lower(f.email)] ||= []).push(ts(f.created_at));
  for (const k in FP) FP[k].sort((a, b) => a - b);
  const A = {}; for (const [e, ds] of Object.entries(active || {})) A[lower(e)] = (ds || []).map(String);
  // 11/12/2026 (Ciclo 3): 1ª vez que a conta abriu a tela da assinatura (AS) e momentos de uso como assinante (US)
  const AS = {}, US = {};
  for (const m of marcas) { const e = lower(m.email), t = ts(m.created_at); if (!e || isNaN(t)) continue; if (m.kind === 'assinar') { if (!(e in AS) || t < AS[e]) AS[e] = t; } else if (m.kind === 'uso') (US[e] ||= []).push(t); }
  for (const k in US) US[k].sort((a, b) => a - b);
  return { now, P, X, H, U, first, approvedBy, covers, lastAny, cancels, O, FP, A, AS, US, subs: subs.map((s) => ({ ...s, email: lower(s.email) })), courts, costs, pre, FPraw: picks };
}

// Pagantes numa data (reconstruído pelos pagamentos aprovados).
export function payingAt(B, t) {
  const out = new Set();
  for (const [e, list] of Object.entries(B.covers)) if (list.some((c) => c.t <= t && c.fim > t)) out.add(e);
  return out;
}
// Valor mensal equivalente de um pagante: a cobrança aprovada que cobre t (a mais recente); sem ela, a última cobrança; sem nada, o preço mensal.
export function valorMensal(B, e, t = B.now) {
  const c = (B.covers[e] || []).filter((x) => x.t <= t && x.fim > t).pop() || (B.covers[e] || []).filter((x) => x.t <= t).pop();
  if (c) return c.mensal;
  const l = B.lastAny[e]; return l ? l.mensal : PRICE;
}
export const mrrDe = (B, emails, t = B.now) => r2([...emails].reduce((a, e) => a + valorMensal(B, e, t), 0));
// Quantos pagantes estão em cada plano (mensal, anual, fundador).
export function mixPlanos(B, emails, t = B.now) {
  const out = { mensal: 0, anual: 0, fundador: 0 };
  for (const e of emails) { const c = (B.covers[e] || []).filter((x) => x.t <= t).pop(); const pl = c ? c.plano : B.lastAny[e] ? B.lastAny[e].plano : 'mensal'; out[pl] = (out[pl] || 0) + 1; }
  return out;
}
export const payingNow = (B) => B.subs.filter((s) => s.status === 'authorized' && s.until && ts(s.until) > B.now).map((s) => s.email);
const inP = (t, a, b) => t >= a && t < b;

// ---------- fluxo de um período ----------
export function flow(B, t0, t1) {
  const novos = Object.entries(B.first).filter(([, t]) => inP(t, t0, t1)).map(([e]) => e);
  const canc = [...new Set(B.cancels.filter((h) => inP(h.t, t0, t1)).map((h) => h.email))];
  const pausas = [...new Set(B.H.filter((h) => h.status_to === 'paused' && h.source !== 'registro_inicial' && inP(h.t, t0, t1)).map((h) => h.email))];
  const inPer = B.P.filter((p) => inP(p.t, t0, t1));
  const cobr = inPer.filter((p) => COBRADO.has(p.status));
  const renov = cobr.filter((p) => B.first[p.email] !== p.t);
  const bruto = cobr.reduce((a, p) => a + p.amount, 0), taxas = cobr.reduce((a, p) => a + p.fee, 0);
  const refundRows = B.P.filter((p) => p.refunded > 0 && p.status !== 'charged_back' && inP(p.tu, t0, t1));
  const reembolsos = refundRows.reduce((a, p) => a + p.refunded, 0);
  const estornos = B.P.filter((p) => p.status === 'charged_back' && inP(p.tu, t0, t1)).reduce((a, p) => a + p.amount, 0);
  const recusados = inPer.filter((p) => p.status === 'rejected');
  // inadimplência: recusa sem pagamento aprovado da mesma pessoa até 30 dias depois
  const inad = recusados.filter((p) => !B.P.some((q) => q.email === p.email && q.status === 'approved' && q.t > p.t && q.t <= p.t + 30 * DAY));
  const pendentes = inPer.filter((p) => ['pending', 'in_process', 'authorized'].includes(p.status));
  const extra = B.X.filter((p) => p.status === 'approved' && inP(p.t, t0, t1));
  const ini = payingAt(B, t0 - 1);
  const cancIni = canc.filter((e) => ini.has(e));
  const mrrIni = mrrDe(B, ini, t0 - 1);
  const assMes = cobr.reduce((a, p) => a + (p.meses || 1), 0); // anual = 12 assinantes-mês
  return {
    novos, canc, pausas, renovEmails: [...new Set(renov.map((p) => p.email))], recusEmails: [...new Set(recusados.map((p) => p.email))], renovados: renov.length, renovPessoas: new Set(renov.map((p) => p.email)).size,
    bruto: r2(bruto), taxas: r2(taxas), reembolsos: r2(reembolsos), estornos: r2(estornos), liquido: r2(bruto - taxas - reembolsos - estornos),
    cobrancas: cobr.length, assMes, ticket: cobr.length ? r2(bruto / cobr.length) : null,
    recusados: recusados.length, inadimplencia: r2(inad.reduce((a, p) => a + p.amount, 0)), inadPessoas: new Set(inad.map((p) => p.email)).size,
    pendentes: r2(pendentes.reduce((a, p) => a + p.amount, 0)),
    extraordinarias: r2(extra.reduce((a, p) => a + p.amount, 0)), extraN: extra.length,
    iniPagantes: ini.size, churn: pct(cancIni.length, ini.size), churnN: cancIni.length,
    mrrIni, churnReceita: pct(mrrDe(B, cancIni, t0 - 1), mrrIni),
  };
}

// Ativos (logados) entre duas datas (AAAA-MM-DD, inclusive).
export function ativos(B, a, b) { let n = 0; for (const ds of Object.values(B.A)) if (ds.some((d) => d >= a && d <= b)) n++; return n; }

// Custos de marketing atribuídos a um período: cada lançamento é de um mês e vale proporcionalmente aos dias do mês dentro do período.
export function custos(B, t0, t1) {
  const by = {}; let total = 0;
  for (const c of B.costs) {
    const m0 = dayStart(String(c.month).slice(0, 7) + '-01'), m1 = dayStart(addMonths(String(c.month).slice(0, 7), 1) + '-01');
    const ov = Math.max(0, Math.min(t1, m1) - Math.max(t0, m0)); if (!ov) continue;
    const v = (Number(c.amount) || 0) * ov / (m1 - m0); total += v; by[c.channel || 'outro'] = (by[c.channel || 'outro'] || 0) + v;
  }
  for (const k in by) by[k] = r2(by[k]);
  return { total: r2(total), by };
}

// ---------- visão geral ----------
export function overview(B, per) {
  const f = flow(B, per.t0, per.t1), fp = flow(B, per.prev.t0, per.prev.t1);
  const end = Math.min(per.t1, B.now) - 1, endPrev = per.prev.t1 - 1;
  const pagNow = payingNow(B).length;
  const pagEnd = per.t1 >= B.now ? pagNow : payingAt(B, end).size, pagEndPrev = payingAt(B, endPrev).size;
  const mrrEnd = per.t1 >= B.now ? mrrDe(B, payingNow(B)) : mrrDe(B, payingAt(B, end), end), mrrEndPrev = mrrDe(B, payingAt(B, endPrev), endPrev);
  // ARPU (mensal): receita recorrente líquida dos 30 dias até o fim do período ÷ assinantes-mês cobrados nesses dias.
  // Plano mensal: cada cobrança = 1 assinante por 1 mês. Dividir pela média de pagantes inflaria o valor enquanto a base cresce
  // (quem assina no fim da janela paga o mês inteiro mas quase não entra na média).
  // Plano anual: 1 cobrança = 12 assinantes-mês (senão o ARPU mensal ficaria inflado pelos R$ 99,90).
  const arpuAt = (tEnd) => { const fl = flow(B, tEnd - 30 * DAY, tEnd); return fl.assMes ? r2((fl.bruto - fl.taxas - fl.reembolsos - fl.estornos) / fl.assMes) : null; };
  const arpu = arpuAt(end + 1), arpuPrev = arpuAt(endPrev + 1);
  // churn mensal (90 dias) para o LTV e as projeções
  const c90 = churnMensal(B, end + 1);
  const netPorCobranca = (() => { const ok = B.P.filter((p) => p.status === 'approved'); return ok.length ? r2(ok.reduce((a, p) => a + (p.net != null ? p.net : p.amount - p.fee), 0) / ok.length) : null; })();
  const everPaid = Object.keys(B.first).length;
  const ltv = netPorCobranca == null ? null : c90.taxa > 0 ? r2(netPorCobranca / c90.taxa) : null;
  const permanencia = tempoMedio(B);
  const cu = custos(B, per.t0, per.t1), cup = custos(B, per.prev.t0, per.prev.t1);
  const dEnd = spDate(end), dPrev = spDate(endPrev);
  const at = (d, n) => spDate(dayStart(d) - (n - 1) * DAY);
  const cad = B.U.filter((u) => inP(u.t, per.t0, per.t1)), cadP = B.U.filter((u) => inP(u.t, per.prev.t0, per.prev.t1));
  const conv = (list) => pct(list.filter((u) => u.email in B.first).length, list.length);
  const kpi = (v, prev, extra = {}) => ({ v, prev, delta: v == null || prev == null ? null : r2(v - prev), deltaPct: v == null || !prev ? null : Math.round(((v - prev) / Math.abs(prev)) * 1000) / 10, ...extra });
  return {
    mrr: kpi(mrrEnd, mrrEndPrev, { tipo: 'estoque', ref: per.t1 >= B.now ? 'agora' : 'no fim do período', mix: mixPlanos(B, per.t1 >= B.now ? payingNow(B) : payingAt(B, end), end) }),
    arr: kpi(r2(mrrEnd * 12), r2(mrrEndPrev * 12), { tipo: 'estoque' }),
    pagantes: kpi(pagEnd, pagEndPrev, { tipo: 'estoque' }),
    churn: kpi(f.churn, fp.churn, { tipo: 'fluxo', n: f.churnN, base: f.iniPagantes }),
    retencao: kpi(f.churn == null ? null : r2(100 - f.churn), fp.churn == null ? null : r2(100 - fp.churn), { tipo: 'fluxo', base: f.iniPagantes }),
    ltv: { v: ltv, tipo: 'estimativa', confianca: everPaid >= 30 ? 'media' : 'baixa', amostra: everPaid, netPorCobranca, churnMensal: c90.taxa, minimo: netPorCobranca != null && permanencia.meses != null ? r2(netPorCobranca * permanencia.meses) : null },
    cac: kpi(cu.total && f.novos.length ? r2(cu.total / f.novos.length) : null, cup.total && fp.novos.length ? r2(cup.total / fp.novos.length) : null, { tipo: 'fluxo', custo: cu.total, novos: f.novos.length }),
    arpu: kpi(arpu, arpuPrev, { tipo: 'fluxo', ref: '30 dias até o fim do período' }),
    ativos7: kpi(ativos(B, at(dEnd, 7), dEnd), ativos(B, at(dPrev, 7), dPrev), { tipo: 'estoque' }),
    ativos30: kpi(ativos(B, at(dEnd, 30), dEnd), ativos(B, at(dPrev, 30), dPrev), { tipo: 'estoque' }),
    novos: kpi(f.novos.length, fp.novos.length, { tipo: 'fluxo' }),
    cancelamentos: kpi(f.canc.length, fp.canc.length, { tipo: 'fluxo' }),
    cadastros: kpi(cad.length, cadP.length, { tipo: 'fluxo' }),
    conversao: kpi(conv(cad), conv(cadP), { tipo: 'coorte' }),
    recebido: kpi(f.bruto, fp.bruto, { tipo: 'fluxo' }),
    liquido: kpi(f.liquido, fp.liquido, { tipo: 'fluxo' }),
  };
}

// Churn mensal médio dos 90 dias até t (cancelamentos ÷ média de pagantes ÷ 3).
export function churnMensal(B, t) {
  const a = t - 90 * DAY;
  const canc = new Set(B.cancels.filter((h) => inP(h.t, a, t)).map((h) => h.email)).size;
  const avg = (payingAt(B, a).size + payingAt(B, a + 45 * DAY).size + payingAt(B, t - 1).size) / 3;
  return { taxa: avg ? Math.round((canc / avg / 3) * 10000) / 10000 : 0, cancelamentos: canc, mediaPagantes: r2(avg) };
}
// Tempo médio de permanência (meses) de quem já pagou: do 1º pagamento ao cancelamento (ou até hoje, se ainda paga).
export function tempoMedio(B) {
  const now = B.now, pag = new Set(payingNow(B)); const ms = [];
  for (const [e, t] of Object.entries(B.first)) {
    const c = B.cancels.filter((h) => h.email === e && h.t > t).pop();
    const lastC = (B.covers[e] || []).slice(-1)[0];
    const end = pag.has(e) ? now : c ? c.t : Math.min(now, lastC ? lastC.fim - 3 * DAY : t + 30 * DAY);
    ms.push(Math.max(0, end - t));
  }
  return { meses: ms.length ? r2(ms.reduce((a, b) => a + b, 0) / ms.length / (30 * DAY)) : null, pessoas: ms.length };
}

// ---------- séries mensais ----------
export function months(B, n = 12) {
  const cur = monthKey(B.now);
  let startM = addMonths(cur, -(n - 1));
  const firstData = Math.min(...[...B.U.map((u) => u.t), ...B.P.map((p) => p.t)].filter((x) => !isNaN(x)), B.now);
  const fm = monthKey(firstData); if (fm > startM) startM = fm;
  const out = [];
  for (let m = startM; m <= cur; m = addMonths(m, 1)) {
    const t0 = dayStart(m + '-01'), t1 = Math.min(dayStart(addMonths(m, 1) + '-01'), B.now + 1);
    const f = flow(B, t0, dayStart(addMonths(m, 1) + '-01'));
    const iniSet = payingAt(B, t0 - 1), fimSet = m === cur ? payingNow(B) : payingAt(B, t1 - 1);
    const pagIni = iniSet.size, pagFim = m === cur ? fimSet.length : fimSet.size, mrrFim = mrrDe(B, fimSet, Math.min(t1 - 1, B.now));
    const cad = B.U.filter((u) => inP(u.t, t0, t1));
    const a = m + '-01', b = spDate(t1 - 1);
    out.push({
      mes: m, parcial: m === cur,
      bruto: f.bruto, liquido: f.liquido, taxas: f.taxas, reembolsos: f.reembolsos, estornos: f.estornos, ticket: f.ticket, cobrancas: f.cobrancas,
      previsto: mrrDe(B, iniSet, t0 - 1), // MRR do início do mês (o anual entra como 1/12 por mês)
      pagantes: pagFim, mrr: mrrFim, arr: r2(mrrFim * 12),
      novos: f.novos.length, cancelamentos: f.canc.length,
      cadastros: cad.length, conversao: pct(cad.filter((u) => u.email in B.first).length, cad.length),
      ativos: ativos(B, a, b), extraordinarias: f.extraordinarias,
    });
  }
  return out;
}

// ---------- projeções ----------
export function projecoes(B) {
  const t = B.now, c = churnMensal(B, t);
  const novos90 = Object.values(B.first).filter((x) => x > t - 90 * DAY && x <= t).length;
  const novosMes = r2(novos90 / 3), pagL = payingNow(B), pag = pagL.length;
  // valor mensal médio da base atual (mistura de mensal, anual ÷ 12 e fundadores); sem base, o preço mensal vigente
  const vm = pag ? mrrDe(B, pagL) / pag : PRICE;
  const out = [3, 6, 12].map((k) => {
    let p = pag, acum = 0;
    for (let i = 0; i < k; i++) { p = p * (1 - c.taxa) + novosMes; acum += p * vm; }
    return { meses: k, pagantes: Math.round(p * 10) / 10, mrr: r2(p * vm), receitaAcumulada: r2(acum) };
  });
  return {
    pagantesHoje: pag, out,
    premissas: [`Valor mensal médio por pagante: R$ ${vm.toFixed(2).replace('.', ',')} (mistura atual de planos: mensal R$ 12,90, anual R$ 99,90 ÷ 12 e fundadores R$ 9,99; bruto, sem taxas). Receita acumulada em regime mensal equivalente (o anual entra de uma vez no caixa).`,
      `Novos assinantes por mês: ${String(novosMes).replace('.', ',')} (média dos últimos 90 dias: ${novos90}).`,
      `Churn mensal: ${String(Math.round(c.taxa * 1000) / 10).replace('.', ',')}% (cancelamentos dos últimos 90 dias: ${c.cancelamentos}, sobre a média de ${String(c.mediaPagantes).replace('.', ',')} pagantes).`,
      'Sem reajuste de preço, sem sazonalidade e sem campanhas novas. É uma estimativa, não receita garantida.'],
    confianca: Object.keys(B.first).length >= 30 ? 'media' : 'baixa',
  };
}

// ---------- assinantes ----------
export function assinantes(B, per) {
  const now = B.now, f = flow(B, per.t0, per.t1);
  const pag = new Set(payingNow(B));
  const lastPay = (e) => B.P.filter((p) => p.email === e).slice(-1)[0];
  const inad = B.subs.filter((s) => s.status === 'authorized' && s.until && ts(s.until) > now - 30 * DAY).filter((s) => { const l = lastPay(s.email); return l && l.status === 'rejected' && !(B.approvedBy[s.email] || []).some((x) => x > now - GRACE_DAYS * DAY); });
  const renovar = B.subs.filter((s) => s.status === 'authorized' && s.until && ts(s.until) > now && ts(s.until) - 3 * DAY <= now + 7 * DAY);
  const cortesias = B.subs.filter((s) => s.status === 'manual' && s.until && ts(s.until) > now);
  const voltaram = Object.keys(B.first).filter((e) => { const c = B.cancels.find((h) => h.email === e); return c && B.P.some((p) => p.email === e && COBRADO.has(p.status) && p.t > c.t); });
  const tm = tempoMedio(B);
  // lista: quem já pagou ou tem cortesia
  // quem está por trás de cada número (o Painel filtra a lista ao tocar no número)
  const grupos = { ativos: [...pag], novos: f.novos, renovados: f.renovEmails, cancelados: f.canc, pausados: f.pausas, inadimplentes: inad.map((s) => s.email),
    recusados: f.recusEmails, renovarEm7: renovar.map((s) => s.email), cortesias: cortesias.map((s) => s.email), voltaram };
  const emails = new Set([...Object.keys(B.first), ...B.subs.filter((s) => s.status === 'manual' || s.status === 'authorized').map((s) => s.email), ...Object.values(grupos).flat()]);
  const lista = [...emails].map((e) => {
    const s = B.subs.find((x) => x.email === e) || {}, ps = B.P.filter((p) => p.email === e && COBRADO.has(p.status));
    const status = inad.some((x) => x.email === e) ? 'inadimplente' : pag.has(e) ? 'pagante' : s.status === 'manual' && ts(s.until) > now ? 'cortesia' : s.status === 'cancelled' || s.status === 'paused' ? (ts(s.until) > now ? 'cancelou (acesso até o fim)' : 'cancelado') : ts(s.until) > now ? 'ativo' : 'sem acesso';
    return { email: e, status, primeira: B.first[e] ? new Date(B.first[e]).toISOString() : null, pagamentos: ps.length, total: r2(ps.reduce((a, p) => a + p.amount, 0)), until: s.until || null, origem: (B.O[e] || {}).src || null };
  }).sort((a, b) => String(b.primeira || '').localeCompare(String(a.primeira || '')));
  return {
    ativos: pag.size, novos: f.novos.length, renovados: f.renovPessoas, cancelados: f.canc.length, pausados: f.pausas.length,
    inadimplentes: inad.length, recusados: f.recusados, renovarEm7: renovar.length, cortesias: cortesias.length,
    voltaram: voltaram.length, permanencia: tm, lista, grupos: Object.fromEntries(Object.entries(grupos).map(([k, v]) => [k, [...new Set(v)]])), coortes: coortes(B),
  };
}
// Coortes por mês do 1º pagamento: % que continua pagando k meses depois (null = ainda não chegou lá).
export function coortes(B) {
  const by = {};
  for (const [e, t] of Object.entries(B.first)) (by[monthKey(t)] ||= []).push([e, t]);
  return Object.keys(by).sort().map((m) => {
    const L = by[m]; const cols = [];
    for (let k = 0; k <= 12; k++) {
      if (k === 0) { cols.push(100); continue; }
      const dates = L.map(([, t]) => { const d = new Date(t); d.setUTCMonth(d.getUTCMonth() + k); return d.getTime() + 2 * DAY; });
      if (dates.every((x) => x > B.now)) break;
      const due = L.map(([e], i) => ({ e, d: dates[i] })).filter((x) => x.d <= B.now);
      const kept = due.filter(({ e, d }) => (B.covers[e] || []).some((c) => c.t <= d && c.fim > d));
      cols.push(due.length ? Math.round((kept.length / due.length) * 1000) / 10 : null);
    }
    return { coorte: m, n: L.length, ret: cols };
  });
}

// ---------- funil de conversão (12 etapas) ----------
// 11/12/2026 (Ciclo 3): entraram "Tela da assinatura aberta" (entre o paywall e o checkout) e "Primeiro uso como assinante" (no fim).
export const FUNIL = ['Visitante do site', 'Cadastro iniciado', 'Cadastro concluído', '1ª indicação recebida', '2ª indicação recebida', '3ª indicação recebida', 'Paywall visualizado', 'Tela da assinatura aberta', 'Checkout iniciado', 'Pagamento aprovado', 'Assinatura ativada', 'Primeiro uso como assinante'];
// Momento em que cada conta chegou a cada etapa (3 a 12); null = não chegou.
export function marcos(B, e, created) {
  const fp = B.FP[e] || [];
  const hp = B.H.find((h) => h.email === e && h.status_to === 'pending');
  const anyPay = B.P.find((p) => p.email === e);
  const sub = B.subs.find((s) => s.email === e);
  const chk = Math.min(hp ? hp.t : Infinity, anyPay ? anyPay.t : Infinity);
  const apr = B.first[e] ?? null;
  const ha = B.H.find((h) => h.email === e && h.status_to === 'authorized');
  const act = ha ? ha.t : apr != null ? apr : sub && ['authorized', 'cancelled', 'paused'].includes(sub.status) && sub.until ? ts(sub.updated_at) || created : null;
  const m = [created, fp[0] ?? null, fp[1] ?? null, fp[2] ?? null];
  m.push(fp[2] ?? (isFinite(chk) ? chk : null)); // paywall: aparece depois da 3ª indicação (ou a pessoa foi direto à assinatura)
  m.push((B.AS || {})[e] ?? null); // tela da assinatura aberta (com login; coleta desde 11/12/2026)
  m.push(isFinite(chk) ? chk : sub && sub.preapproval_id ? (ts(sub.updated_at) || null) : null);
  m.push(apr); m.push(act);
  // 1º uso como assinante: 1º uso no dia da ativação ou depois
  const ini = act != null ? dayStart(spDate(act)) : null; // começo do dia (Brasília) da ativação
  m.push(ini == null ? null : ((B.US || {})[e] || []).find((t) => t >= ini) ?? null);
  // uma etapa posterior implica as anteriores de pagamento (quem assinou sem passar pelas indicações)
  // (o pagamento aprovado preenche checkout, tela da assinatura e paywall; a ativação sozinha não inventa pagamento)
  for (let i = 6; i >= 4; i--) if (m[i] == null && m[i + 1] != null) m[i] = m[i + 1];
  if (m[4] != null && m[5] != null && m[5] < m[4]) m[5] = m[4]; // a tela pode ter sido aberta antes das indicações: conta a partir do paywall
  return m; // índices 0..9 = etapas 3..12
}
export function funil(B, per, browsers = [], prevBrowsers = []) {
  const contas = B.U.filter((u) => inP(u.t, per.t0, per.t1));
  const nav = (rows, k, s) => rows.filter((r) => r.k === k && (s == null || r.s === s)).reduce((a, r) => a + r.n, 0);
  const grupoDe = { origem: (e) => (B.O[e] || {}).src || 'sem registro', aparelho: (e) => (B.O[e] || {}).dev || 'sem registro', campanha: (e) => (B.O[e] || {}).utm_campaign || 'sem campanha',
    mes: (e, t) => spDate(t).slice(0, 7), semana: (e, t) => { const d = new Date(t + SP); const w = (d.getUTCDay() + 6) % 7; return spDate(t - w * DAY); }, dia: (e, t) => spDate(t) };
  const conta = (list) => {
    const M = list.map((u) => marcos(B, u.email, u.t));
    const n = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => M.filter((m) => m[i] != null).length);
    const tempo = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const d = M.filter((m) => m[i] != null && m[i + 1] != null).map((m) => Math.max(0, m[i + 1] - m[i])); return d.length ? Math.round(d.reduce((a, b) => a + b, 0) / d.length / 36e5 * 10) / 10 : null; });
    const final = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => pct(M.filter((m) => m[i] != null && m[8] != null).length, i === 9 ? n[8] : n[i])); // quantos viraram assinantes (na última etapa: quantos assinantes já usaram)
    return { n, tempo, final };
  };
  const all = conta(contas);
  const grupos = {};
  for (const g of Object.keys(grupoDe)) {
    if (g === 'dia' && per.days > 31) continue;
    const by = {}; for (const u of contas) (by[grupoDe[g](u.email, u.t)] ||= []).push(u);
    grupos[g] = Object.entries(by).map(([k, l]) => ({ k, ...conta(l) })).sort((a, b) => (g === 'mes' || g === 'semana' || g === 'dia' ? a.k.localeCompare(b.k) : b.n[0] - a.n[0]));
  }
  const navs = (R) => ({ visitantes: nav(R, 'visita'), iniciado: nav(R, 'trilha_email'), paywall: nav(R, 'paywall'), paywall3: nav(R, 'paywall', 1), paywallBloq: nav(R, 'paywall', 2), checkout: nav(R, 'checkout'), assinar: nav(R, 'assinar') });
  const N = all.n;
  return {
    etapas: FUNIL, contas: N, tempoHoras: all.tempo, conversaoFinal: all.final,
    navegadores: navs(browsers), navegadoresAnt: navs(prevBrowsers),
    analises: {
      semPrimeira: N[0] - N[1], soUma: N[1] - N[2], chegaramTerceira: N[3], paywall: N[4], telaAssinatura: N[5], checkout: N[6], abandonoCheckout: N[6] - N[7], assinaram: N[8], usaram: N[9], semUso: N[8] - N[9],
      gargalo: (() => { let best = null; for (let i = 0; i < 8; i++) { if (!N[i]) continue; const perda = N[i] - N[i + 1]; const tx = perda / N[i]; if (!best || tx > best.tx) best = { de: FUNIL[i + 2], para: FUNIL[i + 3], perda, tx: Math.round(tx * 1000) / 10 }; } return best; })(),
    },
    grupos,
  };
}

// ---------- CAC por canal ----------
export function cacCanais(B, per) {
  const f = flow(B, per.t0, per.t1), cu = custos(B, per.t0, per.t1);
  const novosPor = {}; for (const e of f.novos) { const c = (B.O[e] || {}).src || 'sem registro'; novosPor[c] = (novosPor[c] || 0) + 1; }
  const canais = new Set([...Object.keys(cu.by), ...Object.keys(novosPor)]);
  return { total: cu.total, novos: f.novos.length, cac: cu.total && f.novos.length ? r2(cu.total / f.novos.length) : null,
    canais: [...canais].map((c) => ({ canal: c, custo: cu.by[c] || 0, novos: novosPor[c] || 0, cac: cu.by[c] && novosPor[c] ? r2(cu.by[c] / novosPor[c]) : null })).sort((a, b) => b.custo - a.custo || b.novos - a.novos) };
}
