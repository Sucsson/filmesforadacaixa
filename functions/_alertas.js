// Central de alertas (painel, Fase 5 — 08/12/2026). Funções puras: recebem os dados e devolvem os alertas candidatos.
// Cada alerta tem uma chave (key) que identifica o acontecimento: gravar de novo a mesma chave não duplica nem apaga o status.
// Gravidade: critica > alta > media > baixa. Tipos: financeiro, comercial, tecnico.
import { flow, payingNow, spDate, DAY } from './_negocio.js';

const ts = (v) => (v ? new Date(v).getTime() : NaN);
const brl = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');
const pctTxt = (v) => String(Math.round(v * 10) / 10).replace('.', ',') + '%';
// Limites dos alertas comerciais: só comparam quando a semana anterior tem volume mínimo (evita alarme com 1 ou 2 pessoas).
export const LIMITES = { MIN_BASE: 5, QUEDA: 0.3, ALTA: 0.5, MIN_CANC: 2, MIN_USO: 10, PENDENTE_DIAS: 3 };
const TEC = {
  erro_webhook: ['Falha na comunicação com o serviço de pagamento', 'alta'], erro_reembolso: ['Falha ao devolver cobrança no Mercado Pago', 'alta'],
  erro_chat: ['Erro de processamento no chat com IA', 'media'], erro_email: ['Erro no envio de e-mails', 'media'],
  erro_catalogo: ['Falha ao carregar o catálogo', 'critica'], erro_integracao: ['Falha de integração', 'alta'],
};

// B: base de negócio · ev: eventos operacionais (tabela events, últimos dias) · uso: { atual, anterior } (fdc_uso de 7 dias) · now
export function candidatos(B, ev = [], uso = {}, now = B.now) {
  const A = [];
  const add = (key, tipo, kind, gravidade, titulo, descricao, quando) => A.push({ key, tipo, kind, gravidade, titulo, descricao, ocorreu_em: new Date(quando || now).toISOString() });
  // ---------- financeiros ----------
  for (const p of B.P) {
    if (p.t < now - 45 * DAY) continue;
    if (p.status === 'rejected') add('recusado:' + p.id, 'financeiro', 'pagamento_recusado', 'media', `Pagamento recusado: ${p.email}`, `Cobrança de ${brl(p.amount)} recusada pelo cartão${p.status_detail ? ' (' + p.status_detail + ')' : ''}. O Mercado Pago costuma tentar de novo.`, p.t);
    if (['pending', 'in_process'].includes(p.status) && now - p.t > LIMITES.PENDENTE_DIAS * DAY) add('pendente:' + p.id, 'financeiro', 'cobranca_pendente', 'media', `Cobrança pendente há mais de ${LIMITES.PENDENTE_DIAS} dias: ${p.email}`, `${brl(p.amount)} ainda sem confirmação no Mercado Pago.`, p.t);
    if (p.status === 'charged_back') add('estorno:' + p.id, 'financeiro', 'estorno', 'alta', `Estorno (chargeback): ${p.email}`, `O banco devolveu ${brl(p.amount)} a pedido do titular do cartão. Confira no Mercado Pago se há disputa a responder.`, p.tu);
    else if (p.refunded > 0) add('reembolso:' + p.id, 'financeiro', 'reembolso', 'baixa', `Reembolso: ${p.email}`, `Devolvido ${brl(p.refunded)} da cobrança de ${brl(p.amount)}.`, p.tu);
  }
  // falha de renovação: assinatura ainda "ativa" no cartão, mas o acesso já venceu sem pagamento novo
  for (const s of B.subs) {
    const u = ts(s.until);
    if (s.status === 'authorized' && u < now && u > now - 15 * DAY) add('renovacao:' + s.email + ':' + spDate(u), 'financeiro', 'falha_renovacao', 'alta', `Falha de renovação: ${s.email}`, `O acesso venceu em ${spDate(u).split('-').reverse().join('/')} e nenhum pagamento novo chegou. A assinatura continua ativa no cartão.`, u);
  }
  const sem = spDate(now), t1 = now + 1, t0 = now - 7 * DAY, tp = now - 14 * DAY;
  const f = flow(B, t0, t1), fp = flow(B, tp, t0);
  if (f.inadPessoas >= 2 && f.inadimplencia > fp.inadimplencia) add('inadimplencia:' + sem, 'financeiro', 'inadimplencia', 'alta', 'Aumento de inadimplência', `${f.inadPessoas} pessoas com cobrança recusada sem pagamento depois nos últimos 7 dias (${brl(f.inadimplencia)}), contra ${brl(fp.inadimplencia)} na semana anterior.`);
  // ---------- comerciais (últimos 7 dias × 7 dias anteriores) ----------
  const cad = B.U.filter((u) => u.t >= t0 && u.t < t1), cadP = B.U.filter((u) => u.t >= tp && u.t < t0);
  const conv = (l) => (l.length ? l.filter((u) => u.email in B.first).length / l.length : 0);
  const varia = (a, b) => (b ? (a - b) / b : 0);
  if (cadP.length >= LIMITES.MIN_BASE && varia(cad.length, cadP.length) <= -LIMITES.QUEDA) add('comercial:cadastros:' + sem, 'comercial', 'queda_cadastros', 'media', 'Redução de novos cadastros', `${cad.length} cadastros nos últimos 7 dias, contra ${cadP.length} na semana anterior (${pctTxt(varia(cad.length, cadP.length) * 100)}).`);
  if (cadP.length >= LIMITES.MIN_BASE && cad.length >= LIMITES.MIN_BASE && varia(conv(cad), conv(cadP)) <= -LIMITES.QUEDA && conv(cadP) > 0) add('comercial:conversao:' + sem, 'comercial', 'queda_conversao', 'alta', 'Queda de conversão', `Dos cadastros dos últimos 7 dias, ${pctTxt(conv(cad) * 100)} já pagaram; na semana anterior, ${pctTxt(conv(cadP) * 100)}.`);
  if (f.canc.length >= LIMITES.MIN_CANC && f.canc.length > fp.canc.length * 1.5) add('comercial:cancelamentos:' + sem, 'comercial', 'aumento_cancelamentos', 'alta', 'Aumento de cancelamentos', `${f.canc.length} cancelamentos nos últimos 7 dias, contra ${fp.canc.length} na semana anterior.`);
  const atv = (a, b) => Object.values(B.A).filter((ds) => ds.some((d) => d >= a && d <= b)).length;
  const a7 = atv(spDate(now - 6 * DAY), spDate(now)), a7p = atv(spDate(now - 13 * DAY), spDate(now - 7 * DAY));
  if (a7p >= LIMITES.MIN_BASE && varia(a7, a7p) <= -LIMITES.QUEDA) add('comercial:ativos:' + sem, 'comercial', 'queda_ativos', 'media', 'Queda de usuários ativos', `${a7} contas usaram o site nos últimos 7 dias, contra ${a7p} na semana anterior (${pctTxt(varia(a7, a7p) * 100)}).`);
  const PROD = ['sorteio', 'bastidores', 'onde', 'busca', 'filtro', 'salvar', 'avaliar', 'comunidade'];
  const usoN = (U) => ((U && U.eventos) || []).filter((e) => PROD.includes(e.k)).reduce((x, e) => x + e.navDias, 0);
  const uA = usoN(uso.atual), uP = usoN(uso.anterior);
  if (uso.atual && uP >= LIMITES.MIN_USO && varia(uA, uP) <= -LIMITES.QUEDA) add('comercial:uso:' + sem, 'comercial', 'queda_uso', 'media', 'Redução de utilização do produto', `Uso dos recursos (sorteio, bastidores, busca, filtros, comunidade…) caiu de ${uP} para ${uA} navegador-dias na comparação semanal.`);
  // altas (boas notícias), com o mesmo mínimo de volume
  if (cadP.length >= 3 && varia(cad.length, cadP.length) >= LIMITES.ALTA) add('comercial:alta_cadastros:' + sem, 'comercial', 'alta_cadastros', 'baixa', 'Alta de cadastros', `${cad.length} cadastros nos últimos 7 dias, contra ${cadP.length} na semana anterior (+${pctTxt(varia(cad.length, cadP.length) * 100)}).`);
  if (fp.novos.length >= 2 && f.novos.length >= fp.novos.length * 1.5) add('comercial:alta_assinantes:' + sem, 'comercial', 'alta_assinantes', 'baixa', 'Alta de novos assinantes', `${f.novos.length} assinantes novos nos últimos 7 dias, contra ${fp.novos.length} na semana anterior.`);
  // ---------- técnicos (eventos de erro, agrupados por dia) ----------
  const porDia = {};
  for (const e of ev) {
    if (!TEC[e.kind]) continue; const t = ts(e.created_at); if (isNaN(t)) continue;
    const k = e.kind + ':' + spDate(t); (porDia[k] ||= { kind: e.kind, t, n: 0, last: '' }); porDia[k].n++; porDia[k].last = e.detail || porDia[k].last;
  }
  for (const [k, x] of Object.entries(porDia)) {
    const [titulo, g] = TEC[x.kind];
    add('tecnico:' + k, 'tecnico', x.kind, x.n >= 5 && g === 'media' ? 'alta' : g, titulo, `${x.n} ${x.n === 1 ? 'ocorrência' : 'ocorrências'} no dia. Última: ${String(x.last || 'sem detalhe').slice(0, 220)}`, x.t);
  }
  return A;
}
export const STATUS = ['aberto', 'em_andamento', 'resolvido', 'ignorado'];
export const GRAV = ['critica', 'alta', 'media', 'baixa'];

// ---------- resumo dos dados para a IA do Painel ----------
// Só números já calculados pelo Painel (nada de e-mails): a IA não consulta o banco nem inventa.
export function canais(B) {
  const by = {};
  for (const u of B.U) {
    const o = B.O[u.email]; const c = o ? o.src || 'direto' : 'sem registro';
    by[c] ||= { canal: c, cadastros: 0, assinaram: 0, aindaPagam: 0 }; by[c].cadastros++;
  }
  const pag = new Set(payingNow(B));
  for (const e of Object.keys(B.first)) { const o = B.O[e]; const c = o ? o.src || 'direto' : 'sem registro'; by[c] ||= { canal: c, cadastros: 0, assinaram: 0, aindaPagam: 0 }; by[c].assinaram++; if (pag.has(e)) by[c].aindaPagam++; }
  return Object.values(by).map((x) => ({ ...x, conversao: x.cadastros ? Math.round((x.assinaram / x.cadastros) * 1000) / 10 : null, retencao: x.assinaram ? Math.round((x.aindaPagam / x.assinaram) * 1000) / 10 : null })).sort((a, b) => b.assinaram - a.assinaram || b.cadastros - a.cadastros);
}
export function quaseNoLimite(B) {
  const n = Object.entries(B.FP).filter(([e, l]) => l.length === 2 && !(e in B.first)).length;
  const um = Object.entries(B.FP).filter(([e, l]) => l.length === 1 && !(e in B.first)).length;
  return { faltaUma: n, usaramUma: um };
}
