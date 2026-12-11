// Testes da Fase 3 do painel de inteligência (08/12/2026): visão geral, financeiro, assinantes, funil e CAC.
// Cálculos em functions/_negocio.js; Supabase e Auth simulados. O SQL (supabase/etapa9.sql) foi testado num Postgres 16 real.
// Precisa do jsdom: npm i --no-save jsdom
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const F = ROOT + '/functions', P = ROOT + '/public';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const N = await import(F + '/_negocio.js');
const now = Date.parse('2026-12-08T12:00:00-03:00'), D = 864e5, iso = (t) => new Date(t).toISOString();

// ---------- períodos ----------
const p30 = N.period('30', now);
ok(p30.from === '2026-11-09' && p30.to === '2026-12-08' && p30.days === 30 && p30.prev.from === '2026-10-10' && p30.prev.to === '2026-11-08', 'últimos 30 dias e o período anterior do mesmo tamanho');
ok(N.period('hoje', now).from === '2026-12-08' && N.period('mes', now).from === '2026-12-01' && N.period('ano', now).from === '2026-01-01', 'hoje, mês atual e ano atual');
const pa = N.period('mes_ant', now);
ok(pa.from === '2026-11-01' && pa.to === '2026-11-30' && pa.prev.days === 30, 'mês anterior (novembro inteiro)');
const pc = N.period('custom', now, '2026-12-20', '2026-11-01');
ok(pc.from === '2026-11-01' && pc.to === '2026-12-08', 'personalizado: datas trocadas são corrigidas e o fim não passa de hoje');
ok(N.period('7', now).days === 7 && N.period('90', now).days === 90, '7 e 90 dias');

// ---------- dados de exemplo ----------
const pay = (id, email, t, status = 'approved', extra = {}) => ({ id: String(id), kind: 'assinatura', email, preapproval_id: 'P-' + email, status, amount: 9.99, fee: 0.5, net: 9.49, refunded: 0, date_created: iso(t), date_approved: status === 'rejected' ? null : iso(t), date_updated: iso(t), ...extra });
const pays = [
  pay(1, 'a@x.com', now - 70 * D), pay(2, 'a@x.com', now - 40 * D), pay(3, 'a@x.com', now - 10 * D),
  pay(4, 'b@x.com', now - 50 * D), pay(5, 'b@x.com', now - 20 * D, 'refunded', { refunded: 9.99 }),
  pay(6, 'pagador@mp.com', now - 5 * D, 'approved', { preapproval_id: 'P-c@x.com' }), pay(7, 'd@x.com', now - 3 * D, 'rejected'),
  { id: '8', kind: 'pix', email: 'e@x.com', status: 'approved', amount: 2.99, fee: 0.03, date_created: iso(now - 2 * D), date_approved: iso(now - 2 * D) },
];
const subs = [{ email: 'a@x.com', status: 'authorized', until: iso(now + 20 * D), preapproval_id: 'P-a@x.com' }, { email: 'b@x.com', status: 'cancelled', until: iso(now - 20 * D), preapproval_id: 'P-b@x.com' },
  { email: 'c@x.com', status: 'authorized', until: iso(now + 28 * D), preapproval_id: 'P-c@x.com' }, { email: 'd@x.com', status: 'authorized', until: iso(now + 5 * D), preapproval_id: 'P-d@x.com' }, { email: 'g@x.com', status: 'manual', until: iso(now + 9 * D) }];
const hist = [{ email: 'b@x.com', status_to: 'cancelled', source: 'reembolso', created_at: iso(now - 20 * D) }, { email: 'c@x.com', status_to: 'pending', source: 'checkout', created_at: iso(now - 6 * D) }, { email: 'c@x.com', status_to: 'authorized', source: 'mercadopago', created_at: iso(now - 5 * D) },
  { email: 'a@x.com', status_to: 'authorized', source: 'registro_inicial', created_at: iso(now - 1 * D) }];
const users = ['a', 'b', 'c', 'd', 'f', 'h'].map((x, i) => ({ email: x + '@x.com', created_at: iso(now - (75 - i * 12) * D) }));
users.push({ email: 'c2@x.com', created_at: iso(now - 4 * D) });
const picks = [{ email: 'f@x.com', source: 'trilha', created_at: iso(now - 13 * D) }, { email: 'f@x.com', source: 'chat', created_at: iso(now - 12 * D) }, { email: 'h@x.com', source: 'trilha', created_at: iso(now - 14 * D) }, { email: 'h@x.com', source: 'chat', created_at: iso(now - 14 * D) }, { email: 'h@x.com', source: 'chat', created_at: iso(now - 13 * D) }];
const fx = { now, users, subs, hist, pays, picks, origins: [{ email: 'c@x.com', src: 'instagram', dev: 'celular', utm_campaign: 'dez' }, { email: 'h@x.com', src: 'instagram', dev: 'celular' }], costs: [{ month: '2026-12-01', channel: 'instagram', amount: 31 }], active: { 'a@x.com': ['2026-12-07', '2026-11-20'], 'c@x.com': ['2026-12-08'], 'h@x.com': ['2026-10-01'] } };
const B = N.base(fx);

// ---------- fluxo / receitas ----------
const f = N.flow(B, p30.t0, p30.t1);
ok(f.novos.join() === 'c@x.com', 'novo assinante = 1º pagamento no período (o pagamento com e-mail do MP diferente é ligado pela assinatura)');
ok(f.canc.join() === 'b@x.com' && f.churn === 50 && f.iniPagantes === 2, 'churn = cancelados entre os pagantes do início ÷ pagantes do início');
ok(f.bruto === 29.97 && f.taxas === 1.5 && f.reembolsos === 9.99 && f.liquido === 18.48, 'receita: bruto, taxas, reembolsos e líquido separados');
ok(f.inadimplencia === 9.99 && f.inadPessoas === 1 && f.recusados === 1, 'inadimplência = recusa sem pagamento depois');
ok(f.extraordinarias === 2.99 && f.extraN === 1, 'Pix avulso entra como receita extraordinária, fora da recorrente');
ok(f.renovados === 2 && f.ticket === 9.99, 'renovações e ticket médio');
ok(f.churnReceita === 50 && f.mrrIni === 19.98, 'churn de receita sobre o MRR inicial');

// ---------- visão geral ----------
const K = N.overview(B, p30);
ok(K.mrr.v === 29.97 && K.mrr.tipo === 'estoque' && K.arr.v === 359.64 && K.pagantes.v === 3, 'MRR e ARR do estoque atual (assinaturas ativas)');
ok(K.mrr.prev === 19.98 && K.mrr.delta === 9.99 && K.mrr.deltaPct === 50, 'variação em relação ao período anterior');
ok(K.novos.tipo === 'fluxo' && K.cancelamentos.v === 1 && K.cadastros.v === 3, 'fluxos do período marcados como fluxo');
ok(K.ltv.tipo === 'estimativa' && K.ltv.confianca === 'baixa' && K.ltv.amostra === 3, 'LTV sempre como estimativa; baixa confiança com amostra pequena');
ok(K.cac.custo === 8 && K.cac.v === 8 && K.cac.novos === 1, 'CAC: custo do mês proporcional aos dias do período (8 de 31 dias de dezembro) ÷ novos');
ok(K.arpu.v === 6.16 && K.arpu.prev === 9.49, 'ARPU mensal = líquido ÷ cobranças (assinante-mês), sem inflar quando a base cresce');
ok(K.ativos7.v === 2 && K.ativos30.v === 2, 'ativos 7 e 30 dias contados pelos dias logados');
ok(K.conversao.tipo === 'coorte' && K.conversao.v === 0, 'conversão = cadastros do período que já pagaram');

// ---------- séries, projeções ----------
const M = N.months(B);
ok(M[0].mes === '2026-09' && M[M.length - 1].mes === '2026-12' && M[M.length - 1].parcial === true, 'meses desde o 1º dado até o mês atual (parcial)');
ok(M.find((m) => m.mes === '2026-11').bruto === 19.98 && M.find((m) => m.mes === '2026-11').previsto === 19.98, 'recebido e previsto por mês');
const Pj = N.projecoes(B);
ok(Pj.out.map((o) => o.meses).join() === '3,6,12' && Pj.premissas.length === 4 && Pj.confianca === 'baixa' && /estimativa/.test(Pj.premissas[3]), 'projeções 3/6/12 meses com premissas e aviso de estimativa');

// ---------- assinantes ----------
const S = N.assinantes(B, p30);
ok(S.ativos === 3 && S.cortesias === 1 && S.inadimplentes === 1 && S.renovarEm7 === 1, 'indicadores de assinantes (ativos, cortesia, inadimplentes, renovam em 7 dias)');
ok(S.lista.find((x) => x.email === 'd@x.com').status === 'inadimplente' && S.lista.find((x) => x.email === 'g@x.com').status === 'cortesia' && S.lista.find((x) => x.email === 'b@x.com').status === 'cancelado', 'situação de cada um na lista');
ok(S.permanencia.pessoas === 3 && S.permanencia.meses > 0, 'tempo médio de permanência');
const co = S.coortes;
ok(co.length === 3 && co[0].coorte === '2026-09' && co[0].ret[0] === 100 && co[0].ret[1] === 100 && co[1].ret[1] === 0, 'coortes: mês 0 = 100% e permanência mês a mês');
B.cancels.push({ email: 'a@x.com', status_to: 'cancelled', t: now - 60 * D });
ok(N.assinantes(B, p30).voltaram === 1, 'assinante que voltou depois de cancelar');
B.cancels.pop();

// ---------- funil ----------
const per90 = N.period('90', now);
const FN = N.funil(B, per90, [{ k: 'visita', s: 0, n: 40 }, { k: 'trilha_email', s: 0, n: 9 }, { k: 'paywall', s: 1, n: 3 }, { k: 'paywall', s: 2, n: 5 }, { k: 'checkout', s: 0, n: 2 }], []);
ok(FN.etapas.length === 12 && FN.etapas[0] === 'Visitante do site' && FN.etapas[7] === 'Tela da assinatura aberta' && FN.etapas[10] === 'Assinatura ativada' && FN.etapas[11] === 'Primeiro uso como assinante', 'funil com as 12 etapas (Ciclo 3: tela da assinatura e 1º uso)');
ok(FN.contas[0] === 7 && FN.contas[1] === 2 && FN.contas[3] === 1, 'contas do período em cada etapa (cadastro, 1ª, 3ª indicação)');
ok(FN.contas[7] === 3 && FN.contas[6] === 4 && FN.contas[5] === 4 && FN.contas[4] === 5, 'quem assinou sem passar pelas indicações conta nas etapas de pagamento (checkout e paywall)');
ok(FN.navegadores.visitantes === 40 && FN.navegadores.paywall === 8 && FN.navegadores.paywall3 === 3 && FN.navegadores.checkout === 2, 'etapas por navegador (visita, paywall por motivo, checkout)');
ok(FN.analises.gargalo && FN.analises.gargalo.tx > 0 && FN.analises.semPrimeira === 5, 'análises: quem não chegou à 1ª indicação e maior gargalo');
ok(FN.grupos.origem.some((g) => g.k === 'instagram') && FN.grupos.mes.length >= 2 && !FN.grupos.dia, 'funil por origem e por mês (por dia só em períodos até 31 dias)');
ok(FN.tempoHoras.length === 9, 'tempo médio até a próxima etapa');
const cc = N.cacCanais(B, p30);
ok(cc.canais[0].canal === 'instagram' && cc.canais[0].cac === 8, 'CAC por canal pela origem de quem assinou');

// ---------- endpoints ----------
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ADMIN_EMAIL: 'dono@site.test' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const tokens = { tDono: 'dono@site.test', tAna: 'ana@ex.com' };
const T = { subscriptions: [...subs, { email: 'dono@site.test', status: 'manual', until: iso(now + 99 * D) }], sub_history: hist, payments: [...pays, pay(99, 'dono@site.test', now - 2 * D, 'approved', { preapproval_id: 'P-dono' })], courtesies: [], user_origin: fx.origins, free_picks: picks, mkt_costs: [{ id: 1, month: '2026-12-01', channel: 'instagram', amount: 31 }], chat_usage: [], posts: [], metrics: [{ day: '2026-12-07' }] };
let MISS = new Set(), RPCS = [], posted = [], deleted = [];
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.pathname === '/auth/v1/user') { const e = tokens[((init.headers || {}).authorization || '').slice(7)]; return e ? J({ id: 'id-' + e, email: e }) : J({}, 401); }
  if (u.pathname === '/auth/v1/admin/users') return J({ users: [...users, { email: 'dono@site.test', created_at: iso(now - 5 * D) }] });
  if (u.pathname.startsWith('/rest/v1/rpc/')) { const fn = u.pathname.split('/').pop(); RPCS.push([fn, JSON.parse(init.body)]); if (MISS.has(fn)) return J({ message: 'no function' }, 404); return J(fn === 'fdc_ativos' ? fx.active : [{ k: 'visita', s: 0, src: 'instagram', n: 12 }]); }
  if (u.pathname.startsWith('/rest/v1/')) {
    const t = u.pathname.slice(9); if (MISS.has(t)) return J({ message: 'relation does not exist' }, 404);
    if (m === 'POST') { posted.push([t, JSON.parse(init.body)]); return J([]); }
    if (m === 'DELETE') { deleted.push([t, u.search]); return J([]); }
    if (Number(u.searchParams.get('offset') || 0) > 0) return J([]);
    const eq = [...u.searchParams].filter(([k, v]) => v.startsWith('eq.') && !['select', 'order'].includes(k));
    const ins = [...u.searchParams].filter(([k, v]) => v.startsWith('in.('));
    return J((T[t] || []).filter((r) => eq.every(([k, v]) => String(r[k]).toLowerCase() === decodeURIComponent(v.slice(3)).toLowerCase())
      && ins.every(([k, v]) => v.slice(4, -1).split(',').includes(String(r[k])))));
  }
  throw new Error('fetch não simulado ' + url);
};
const get = (mod, path, tok = 'tDono') => mod.onRequestGet({ request: new Request('https://site.test' + path, { headers: { authorization: 'Bearer ' + tok } }), env });
Date.now = () => now; // os endpoints usam o relógio: fixa no mesmo dia dos dados de teste (o teste quebrava conforme a data passava)
const neg = await import(F + '/api/admin/negocio.js');
let r = await get(neg, '/api/admin/negocio?p=30');
const NJ = await r.json();
ok(r.status === 200 && NJ.periodo.from && NJ.kpis.mrr && NJ.meses.length && NJ.funil.etapas.length === 12 && NJ.assinantes.lista && NJ.projecoes.out.length === 3 && NJ.receita.bruto != null && NJ.labels.instagram === 'Instagram', 'GET /api/admin/negocio devolve visão geral, meses, funil, assinantes, projeções e receitas');
ok(!NJ.assinantes.lista.some((x) => x.email === 'dono@site.test') && NJ.kpis.cadastros.v === 3 && NJ.receita.bruto === 29.97, 'contas e pagamentos do dono ficam de fora');
ok(RPCS.some(([fn, a]) => fn === 'fdc_funil' && a.p_skip.includes('dono@site.test')) && RPCS.filter(([fn]) => fn === 'fdc_funil').length === 2, 'funil por navegador do período e do anterior, sem o dono');
ok((await get(neg, '/api/admin/negocio', 'tAna')).status === 403, 'só o dono vê o negócio');
MISS = new Set(['mkt_costs', 'fdc_ativos', 'fdc_funil']);
const NJ2 = await (await get(neg, '/api/admin/negocio?p=7')).json();
ok(NJ2.kpis && NJ2.missing.includes('mkt_costs') && NJ2.missing.includes('fdc_funil'), 'sem o etapa9.sql o Painel calcula o resto e avisa o que falta');
MISS = new Set();

const cu = await import(F + '/api/admin/custos.js');
const postC = (b, tok = 'tDono') => cu.onRequestPost({ request: new Request('https://site.test/api/admin/custos', { method: 'POST', headers: { authorization: 'Bearer ' + tok }, body: JSON.stringify(b) }), env });
r = await postC({ month: '2026-12', channel: 'instagram', amount: '50,90', note: 'reels' });
ok((await r.json()).ok && posted.some(([t, b]) => t === 'mkt_costs' && b[0].amount === 50.9 && b[0].month === '2026-12-01' && b[0].created_by === 'dono@site.test'), 'lançar custo de marketing (vírgula aceita)');
ok((await postC({ month: '2026-13', amount: 5 })).status === 400 && (await postC({ month: '2026-12', amount: 0 })).status === 400, 'custo: mês e valor validados');
await postC({ month: '2026-12', channel: 'hack', amount: 1 });
ok(posted[posted.length - 1][1][0].channel === 'outro', 'canal desconhecido vira "outro"');
ok((await postC({ month: '2026-12', amount: 5 }, 'tAna')).status === 403, 'só o dono lança custos');
await cu.onRequestDelete({ request: new Request('https://site.test/api/admin/custos?id=1', { method: 'DELETE', headers: { authorization: 'Bearer tDono' } }), env });
ok(deleted.some(([t, q]) => t === 'mkt_costs' && /id=eq\.1/.test(q)), 'apagar um custo lançado');

const fi = await import(F + '/api/admin/assinante.js');
const FJ = await (await get(fi, '/api/admin/assinante?email=c@x.com')).json();
ok(FJ.email === 'c@x.com' && FJ.plano && FJ.valor === 9.99 && FJ.cadastro && FJ.pagamentos.length === 1 && FJ.historico.length === 2 && FJ.origem.src === 'instagram' && FJ.atividade, 'ficha do assinante: cadastro, plano, pagamentos (pela assinatura), histórico, origem e atividade');
ok((await get(fi, '/api/admin/assinante?email=c@x.com', 'tAna')).status === 403 && (await get(fi, '/api/admin/assinante?email=xx')).status === 400, 'ficha: só o dono e e-mail validado');

// ---------- SQL e aviso ----------
const sql = fs.readFileSync(ROOT + '/supabase/etapa9.sql', 'utf8');
ok(!/\b(drop\s+table|delete\s+from|truncate)\b/i.test(sql) && /mkt_costs/.test(sql) && /fdc_ativos/.test(sql) && /fdc_funil/.test(sql), 'etapa9.sql cria custos e funções sem apagar nada');
const AV = await import(F + '/_avisos.js');
ok(AV.SQLS.some(([k]) => k === 'etapa9') && AV.SQL_DEP.etapa9 === 'etapa8', 'etapa9.sql aparece na aba 🗄️ Supabase (depois do etapa8)');

// ---------- Painel (jsdom) ----------
const adm = fs.readFileSync(P + '/admin.html', 'utf8');
ok(/href="#funil"/.test(adm) && /href="#assinantes"/.test(adm) && /id="bizFilt"/.test(adm) && /id="finCard"/.test(adm) && /drawBiz\(\)/.test(adm), 'Painel: Visão geral com filtro, Funil, Assinantes e Financeiro no menu');
{
  const dom = new JSDOM('<!doctype html><body><div id="bizFilt"></div><div id="bizKpis"></div><div id="bizCharts"></div><div id="funCard"></div><div id="assCard"></div><div id="finCard"></div></body>', { url: 'https://site.test/admin.html' });
  const w = dom.window;
  const code = adm.slice(adm.indexOf('// Negócio (Fase 3 do painel'), adm.indexOf('// Coleta de dados (Fase 2 do painel'));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const calls = [];
  const fakeFetch = async (u) => { calls.push(u); return { json: async () => (u.includes('/assinante') ? FJ : NJ) }; };
  const X = new w.Function('document', 'fetch', 'H', 'esc', 'brl', 'CSS', code + '; return { drawBiz };')(w.document, fakeFetch, {}, esc, brl, { escape: (s) => s.replace(/["\\]/g, '\\$&') });
  await X.drawBiz();
  const doc = w.document, t = (id) => doc.getElementById(id).textContent;
  ok(doc.querySelectorAll('#bizFilt [data-bp]').length === 8 && /Últimos 30 dias/.test(t('bizFilt')) && /comparado com/.test(t('bizFilt')), 'filtro com os 8 períodos e o período de comparação');
  ok(/MRR/.test(t('bizKpis')) && /ARR/.test(t('bizKpis')) && /Churn/.test(t('bizKpis')) && /LTV/.test(t('bizKpis')) && /CAC/.test(t('bizKpis')) && /ARPU/.test(t('bizKpis')) && /Ativos 7 dias/.test(t('bizKpis')) && /vs anterior/.test(t('bizKpis')) && doc.querySelectorAll('#bizKpis .kpi').length === 16 && /Receita por visitante/.test(t('bizKpis')), 'indicadores principais com variação e tipo (estoque/fluxo), com receita por visitante (11/12)');
  ok(/amostra pequena/.test(t('bizKpis')) && /estimativa/.test(t('bizKpis')), 'amostra pequena e estimativa sinalizadas');
  ok(doc.querySelectorAll('#bizCharts svg').length === 7 && doc.querySelectorAll('#bizCharts svg rect title').length > 0 && /Previsto/.test(t('bizCharts')), '7 gráficos mensais, com dica por barra e legenda nas comparações');
  ok(/Assinatura ativada/.test(t('funCard')) && /Maior gargalo/.test(t('funCard')) && doc.querySelectorAll('#funCard [data-fg]').length >= 4, 'funil de 10 etapas, gargalo e grupos');
  doc.querySelector('#funCard [data-fg="mes"]').click();
  ok(doc.querySelector('#funCard [data-fg="mes"]').classList.contains('on'), 'funil: troca o agrupamento');
  ok(/Coortes de retenção/.test(t('assCard')) && /Mês 1/.test(t('assCard')) && /inadimplente/.test(t('assCard')), 'assinantes: indicadores, coortes e lista');
  doc.querySelector('#assCard [data-fe="c@x.com"]').click(); await new Promise((r2) => setTimeout(r2, 10));
  ok(/1ª assinatura/.test(doc.querySelector('#assCard [data-fx="c@x.com"]').textContent) && /Instagram/.test(doc.querySelector('#assCard [data-fx="c@x.com"]').textContent), 'ficha abre ao tocar no e-mail');
  { // números de Assinantes clicáveis: filtram a lista (09/12/2026)
    const btns = doc.querySelectorAll('#assCard [data-ag]'), vis = () => [...doc.querySelectorAll('#assCard tr[data-em]')].filter((r) => !r.hidden).map((r) => r.dataset.em);
    const total = vis().length, G = NJ.assinantes.grupos;
    ok(btns.length === 10 && G && Array.isArray(G.ativos), 'Assinantes: os 10 números viram botões (a média de permanência não)');
    const k = Object.keys(G).find((x) => G[x].length && G[x].length < total) || 'ativos';
    doc.querySelector(`#assCard [data-ag="${k}"]`).click();
    ok(vis().length === G[k].length && vis().every((e) => G[k].includes(e)) && /Mostrando/.test(t('assCard')) && doc.querySelector(`#assCard [data-ag="${k}"]`).getAttribute('aria-pressed') === 'true', `tocar em um número mostra só aquelas pessoas (${k})`);
    doc.querySelector(`#assCard [data-ag="${k}"]`).click();
    ok(vis().length === total && !/Mostrando/.test(doc.getElementById('assFlt').textContent), 'tocar de novo mostra todos');
    doc.querySelector(`#assCard [data-ag="${k}"]`).click(); doc.getElementById('assAll').click();
    ok(vis().length === total, '"Mostrar todos" limpa o filtro');
  }
  ok(/Líquido recebido/.test(t('finCard')) && /Estornos/.test(t('finCard')) && /Inadimplência/.test(t('finCard')) && /Premissas/.test(t('finCard')) && /Histórico mensal/.test(t('finCard')) && doc.getElementById('ccGo'), 'financeiro: receitas separadas, histórico mensal, projeções com premissas e custos de marketing');
  doc.querySelector('#bizFilt [data-bp="custom"]').click();
  ok(!doc.getElementById('bizCu').hidden, 'período personalizado mostra as datas');
  if (process.env.SNAP) fs.writeFileSync(process.env.SNAP, '<meta charset=utf-8><style>' + adm.slice(adm.indexOf('<style>') + 7, adm.indexOf('</style>')) + '</style><body style="padding:20px">' + doc.body.innerHTML);
}

console.log(`\n${pass} ok, ${fail} falharam`);
if (fail) process.exit(1);
