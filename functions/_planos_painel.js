// Painel › Assinantes › 📅 Mensal × Anual (pedido do André, 09/12/2026).
// Quem está em cada plano agora, a próxima cobrança de cada um e a projeção de caixa dos próximos 12 meses POR PLANO.
// Funções puras (sem rede): recebem a base de functions/_negocio.js (base()) e, opcionalmente, as renovações já agendadas
// na conta do CNPJ (lista de /api/admin/migracao), que trocam o plano da pessoa a partir da data da 1ª cobrança nova.
// Regras:
//  - Pagante agora = payingNow (assinatura authorized com acesso válido). Plano = o da cobrança aprovada mais recente
//    (valor ≥ R$ 50 = anual; R$ 9,99 = fundador; o resto = mensal); sem cobrança, a última cobrança; sem nada, mensal.
//  - Próxima cobrança: mensal/fundador = 1 mês depois da última cobrança aprovada; anual = 12 meses depois.
//    Se a data já passou (cobrança atrasada), conta a partir de hoje. Renovação agendada no CNPJ: a data dela.
//  - Projeção: churn mensal dos últimos 90 dias (churnMensal). Mensal e fundador: a chance de continuar cai (1 − churn)
//    a cada cobrança. Anual: só pode sair na renovação, com chance (1 − churn)^12 de ficar (mesma permanência de 12 meses).
//  - Novos assinantes por mês = média dos últimos 90 dias, divididos pela mistura de planos dos novos desses 90 dias
//    (fundador não existe para quem chega: vai para o mensal). Sem novos no período, a mistura é 100% mensal.
//  - Caixa = valor bruto cobrado no mês (anual entra inteiro no mês da cobrança), sem taxas do Mercado Pago.
import { PLANOS, PRECO_FUNDADOR, planoDoValor } from './_lib.js';
import { payingNow, churnMensal, spDate, DAY } from './_negocio.js';

const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;
const ts = (v) => (v ? new Date(v).getTime() : NaN);
const lower = (s) => String(s || '').trim().toLowerCase();
export const VALOR = { mensal: PLANOS.mensal.valor, anual: PLANOS.anual.valor, fundador: PRECO_FUNDADOR };
export const MESES = { mensal: 1, anual: 12, fundador: 1 };
const KEYS = ['mensal', 'anual', 'fundador'];
const zero = () => ({ mensal: 0, anual: 0, fundador: 0 });
// soma k meses de calendário (no horário de Brasília), mantendo o dia (31/01 + 1 mês = 28 ou 29/02)
export function addMeses(t, k) {
  const SP = 3 * 3600e3, d = new Date(t - SP), dia = d.getUTCDate();
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1, d.getUTCHours(), d.getUTCMinutes()));
  const ult = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(dia, ult));
  return x.getTime() + SP;
}
const mesDe = (t) => spDate(t).slice(0, 7);

// Quem paga agora e em que plano.
export function carteira(B, agendadas = []) {
  const now = B.now, ag = {};
  for (const a of agendadas || []) {
    const r = a && a.renovacao; if (!r || !r.plano || !(a.situacao === 'renovou' || a.situacao === 'renovou_sem_registro')) continue;
    const t = ts(r.proxima || r.primeira);
    ag[lower(a.email)] = { plano: VALOR[r.plano] != null ? r.plano : planoDoValor(r.valor).plano, valor: Number(r.valor) || VALOR[r.plano] || 0, quando: isNaN(t) ? null : t };
  }
  const subs = Object.fromEntries(B.subs.map((s) => [s.email, s]));
  const lista = [...new Set(payingNow(B))].map((e) => {
    const cov = (B.covers[e] || []).filter((c) => c.t <= now).pop();
    const last = B.lastAny[e];
    const plano = cov ? cov.plano : last ? last.plano : 'mensal';
    const valor = cov ? r2(cov.plano === 'anual' ? cov.mensal * 12 : cov.mensal) : last ? last.amount : VALOR[plano];
    let proxima = cov ? addMeses(cov.t, MESES[plano]) : ts((subs[e] || {}).until);
    if (isNaN(proxima)) proxima = addMeses(now, MESES[plano]);
    const atrasada = proxima < now;
    const a = ag[e];
    return {
      email: e, plano, valor: r2(valor), mensalEquiv: r2(plano === 'anual' ? valor / 12 : valor),
      desde: B.first[e] ? new Date(B.first[e]).toISOString() : null,
      ultimaCobranca: cov ? new Date(cov.t).toISOString() : null,
      proxima: new Date(Math.max(proxima, now)).toISOString(), atrasada,
      acessoAte: (subs[e] || {}).until || null,
      agendada: a ? { plano: a.plano, valor: r2(a.valor), quando: a.quando ? new Date(a.quando).toISOString() : null } : null,
    };
  }).sort((x, y) => KEYS.indexOf(x.plano) - KEYS.indexOf(y.plano) || String(x.proxima).localeCompare(String(y.proxima)));
  const n = zero(), mrr = zero();
  for (const x of lista) { n[x.plano]++; mrr[x.plano] += x.mensalEquiv; }
  for (const k of KEYS) mrr[k] = r2(mrr[k]);
  const total = lista.length, mrrTotal = r2(KEYS.reduce((s, k) => s + mrr[k], 0));
  return { lista, n, mrr, total, mrrTotal, arr: r2(mrrTotal * 12), pctAnual: total ? r1((n.anual / total) * 100) : null, agendadas: Object.keys(ag).length };
}

// Mistura de planos de quem chegou nos últimos 90 dias (1º pagamento).
export function mixNovos(B) {
  const t = B.now, m = zero(); let n = 0;
  for (const [e, t1] of Object.entries(B.first)) {
    if (!(t1 > t - 90 * DAY && t1 <= t)) continue;
    const p = (B.P.find((x) => x.email === e && x.t === t1) || {}).plano || 'mensal';
    m[p === 'fundador' ? 'mensal' : p]++; n++;
  }
  return { n, porMes: r2(n / 3), pct: n ? { mensal: m.mensal / n, anual: m.anual / n, fundador: 0 } : { mensal: 1, anual: 0, fundador: 0 } };
}

// Projeção mês a mês (12 meses a partir do mês atual), separada por plano.
// Cada pessoa (ou leva de novos) vira uma lista de cobranças futuras { t, plano, valor, p }, em que p é a chance de ela
// ainda estar pagando naquela cobrança. Pagantes esperados no mês = p da última cobrança até o fim do mês (antes da 1ª
// cobrança futura: 1 para quem já paga, 0 para quem ainda vai chegar).
export function projecaoPlanos(B, agendadas = [], meses = 12) {
  const now = B.now, C = carteira(B, agendadas), ch = churnMensal(B, now), c = ch.taxa, fica12 = Math.pow(1 - c, 12);
  const NV = mixNovos(B);
  const m0 = mesDe(now), lista = [];
  for (let i = 0; i < meses; i++) lista.push(mesDe(addMeses(Date.parse(m0 + '-15T12:00:00-03:00'), i)));
  const idx = Object.fromEntries(lista.map((m, i) => [m, i]));
  const fimMes = lista.map((m, i) => (i + 1 < lista.length ? Date.parse(lista[i + 1] + '-01T00:00:00-03:00') : addMeses(Date.parse(m + '-01T00:00:00-03:00'), 1)));
  const fim = fimMes[fimMes.length - 1];
  const caixa = lista.map(() => zero()), pag = lista.map(() => zero()), renovAnuais = [];
  const fica = (pl) => (pl === 'anual' ? fica12 : 1 - c);
  // cobranças a partir de t no plano pl, começando com chance p0 (já com a retenção da 1ª cobrança aplicada)
  const cobrancas = (pl, valor, t, p0) => { const out = []; let p = p0; while (t < fim) { out.push({ t, plano: pl, valor, p }); t = addMeses(t, MESES[pl]); p *= fica(pl); } return out; };
  const somar = (cobs, w0, plano0, quem) => {
    for (const k of cobs) { const i = idx[mesDe(k.t)]; if (i == null) continue; caixa[i][k.plano] += k.p * k.valor; if (quem && k.plano === 'anual') renovAnuais.push({ email: quem, data: new Date(k.t).toISOString(), valor: r2(k.valor), chance: r1(k.p * 100) }); }
    for (let j = 0; j < lista.length; j++) {
      const ult = cobs.filter((k) => k.t < fimMes[j]).pop();
      if (ult) pag[j][ult.plano] += ult.p; else if (w0) pag[j][plano0] += w0;
    }
  };
  for (const x of C.lista) {
    const a = x.agendada;
    if (a && a.quando) somar(cobrancas(a.plano, a.valor, Math.max(ts(a.quando), now), 1 - c), 1, x.plano, x.email); // já escolheu: só o churn de um mês
    else somar(cobrancas(x.plano, x.valor, ts(x.proxima), fica(x.plano)), 1, x.plano, x.email);
  }
  // novos assinantes a partir do mês que vem (o mês atual já está em andamento); a 1ª cobrança é certa
  for (let i = 1; i < lista.length; i++) for (const k of ['mensal', 'anual']) {
    const q = NV.porMes * NV.pct[k]; if (!q) continue;
    somar(cobrancas(k, VALOR[k], Date.parse(lista[i] + '-15T12:00:00-03:00'), q), 0, k, null);
  }
  const out = lista.map((m, i) => {
    const cx = Object.fromEntries(KEYS.map((k) => [k, r2(caixa[i][k])])), pg = Object.fromEntries(KEYS.map((k) => [k, r1(pag[i][k])]));
    return { mes: m, parcial: i === 0, caixa: { ...cx, total: r2(cx.mensal + cx.anual + cx.fundador) }, pagantes: { ...pg, total: r1(pag[i].mensal + pag[i].anual + pag[i].fundador) } };
  });
  const soma = (k) => { const s = zero(); for (const o of out.slice(0, k)) for (const p of KEYS) s[p] += o.caixa[p]; for (const p of KEYS) s[p] = r2(s[p]); return { meses: k, ...s, total: r2(s.mensal + s.anual + s.fundador) }; };
  const pct = (v) => String(r1(v * 100)).replace('.', ',');
  return {
    hoje: C, meses: out, acumulado: [3, 6, 12].filter((k) => k <= meses).map(soma),
    renovacoesAnuais: renovAnuais.sort((a, b) => a.data.localeCompare(b.data)),
    premissas: [
      `Churn mensal: ${pct(c)}% (cancelamentos dos últimos 90 dias: ${ch.cancelamentos}). Mensal e fundador: a cada cobrança, ${pct(1 - c)}% de chance de continuar. Anual: só sai na renovação, com ${pct(fica12)}% de chance de renovar.`,
      `Novos assinantes por mês: ${String(NV.porMes).replace('.', ',')} (média dos últimos 90 dias: ${NV.n}), ${pct(NV.pct.mensal)}% no Mensal e ${pct(NV.pct.anual)}% no Anual (como chegaram nesses 90 dias${NV.n ? '' : '; sem novos, conta tudo como Mensal'}). O plano de fundador não é vendido a quem chega.`,
      `Caixa bruto (sem as taxas do Mercado Pago): o Anual entra inteiro (R$ 99,90) no mês da cobrança. ${C.agendadas ? `Inclui ${C.agendadas} ${C.agendadas === 1 ? 'renovação já agendada' : 'renovações já agendadas'} na conta do CNPJ, a partir da data da 1ª cobrança nova.` : 'Nenhuma renovação agendada na conta do CNPJ considerada.'}`,
      'Sem reajuste de preço, sem sazonalidade e sem campanhas novas. É uma estimativa, não receita garantida.',
    ],
    confianca: Object.keys(B.first).length >= 30 ? 'media' : 'baixa',
  };
}
