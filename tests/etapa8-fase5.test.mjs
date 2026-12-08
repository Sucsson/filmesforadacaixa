// Testes da Fase 5 do painel de inteligência (08/12/2026): alertas com histórico, comparativos, IA sobre os dados, menu nos 10 módulos.
// Supabase, Mercado Pago e Anthropic simulados. O SQL (supabase/etapa11.sql) foi testado num Postgres 16 real.
// Precisa do jsdom: npm i --no-save jsdom
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const F = ROOT + '/functions', P = ROOT + '/public';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const N = await import(F + '/_negocio.js'), AL = await import(F + '/_alertas.js');
const now = Date.parse('2026-12-08T12:00:00-03:00'), D = 864e5, iso = (t) => new Date(t).toISOString();
const pay = (id, email, t, status = 'approved', extra = {}) => ({ id: String(id), kind: 'assinatura', email, preapproval_id: 'P-' + email, status, amount: 9.99, fee: 0.5, net: 9.49, refunded: 0, date_created: iso(t), date_approved: status === 'approved' ? iso(t) : null, date_updated: iso(t), ...extra });
const mk = (n, from, to, pre) => Array.from({ length: n }, (_, i) => ({ email: `${pre}${i}@x.com`, created_at: iso(now - (from + ((to - from) * i) / Math.max(1, n)) * D) }));
const users = [...mk(2, 0.5, 6, 'n'), ...mk(8, 7.5, 13, 'v')];
const pays = [pay(1, 'a@x.com', now - 2 * D, 'rejected', { status_detail: 'cc_rejected_insufficient_amount' }), pay(2, 'b@x.com', now - 5 * D, 'pending'), pay(3, 'c@x.com', now - 3 * D, 'charged_back'), pay(4, 'd@x.com', now - 4 * D, 'refunded', { refunded: 9.99 }), pay(5, 'e@x.com', now - 1 * D, 'rejected'), pay(6, 'e@x.com', now - 40 * D)];
const subs = [{ email: 'f@x.com', status: 'authorized', until: iso(now - 2 * D) }, { email: 'g@x.com', status: 'authorized', until: iso(now + 9 * D) }];
const hist = ['h1', 'h2', 'h3'].map((e, i) => ({ email: e + '@x.com', status_to: 'cancelled', source: 'mercadopago', created_at: iso(now - (i + 1) * D) }));
const B = N.base({ now, users, subs, hist, pays, active: Object.fromEntries(Array.from({ length: 6 }, (_, i) => ['u' + i + '@x.com', ['2026-11-28']])) });
const ev = [{ kind: 'erro_webhook', detail: 'mp 500', created_at: iso(now - 1 * D) }, { kind: 'erro_webhook', detail: 'mp 502', created_at: iso(now - 1 * D + 3600e3) }, { kind: 'erro_email', detail: 'HTTP 422', created_at: iso(now - 2 * D) }, { kind: 'erro_catalogo', detail: 'x', created_at: iso(now) }, { kind: 'chat_fdc', detail: '', created_at: iso(now) }];
const C = AL.candidatos(B, ev, { atual: { eventos: [{ k: 'sorteio', navDias: 3 }] }, anterior: { eventos: [{ k: 'sorteio', navDias: 12 }, { k: 'visita', navDias: 99 }] } }, now);
const by = (k) => C.filter((a) => a.kind === k);
ok(by('pagamento_recusado').length === 2 && by('pagamento_recusado')[0].tipo === 'financeiro' && /insufficient/.test(by('pagamento_recusado')[0].descricao), 'pagamento recusado (um alerta por cobrança)');
ok(by('cobranca_pendente').length === 1 && by('estorno').length === 1 && by('estorno')[0].gravidade === 'alta' && by('reembolso').length === 1, 'cobrança pendente, estorno e reembolso');
ok(by('falha_renovacao').length === 1 && /f@x.com/.test(by('falha_renovacao')[0].titulo), 'falha de renovação: acesso venceu sem pagamento novo');
ok(by('inadimplencia').length === 1, 'aumento de inadimplência (2+ pessoas na semana, mais que a anterior)');
ok(by('queda_cadastros').length === 1 && /2 cadastros/.test(by('queda_cadastros')[0].descricao), 'redução de cadastros (7 dias × 7 anteriores)');
ok(by('aumento_cancelamentos').length === 1 && by('queda_ativos').length === 1 && by('queda_uso').length === 1, 'aumento de cancelamentos, queda de ativos e de uso do produto');
ok(by('erro_webhook').length === 1 && /2 ocorrências/.test(by('erro_webhook')[0].descricao) && by('erro_catalogo')[0].gravidade === 'critica' && by('erro_email').length === 1 && !by('chat_fdc').length, 'técnicos agrupados por dia, com gravidade (catálogo = crítica)');
ok(new Set(C.map((a) => a.key)).size === C.length, 'cada acontecimento tem uma chave única');
const C2 = AL.candidatos(N.base({ now, users: mk(1, 0.5, 1, 'n').concat(mk(2, 8, 9, 'v')) }), [], {}, now);
ok(!C2.some((a) => a.tipo === 'comercial'), 'sem volume mínimo, nenhum alerta comercial (evita alarme com 1 ou 2 pessoas)');
const B3 = N.base({ now, users: [...mk(9, 0.5, 6, 'n'), ...mk(4, 8, 13, 'v')] });
ok(AL.candidatos(B3, [], {}, now).some((a) => a.kind === 'alta_cadastros' && a.gravidade === 'baixa'), 'altas também viram alerta (alta de cadastros)');

// ---------- canais e limite grátis ----------
const B4 = N.base({ now, users: [{ email: 'a@x.com', created_at: iso(now - 9 * D) }, { email: 'b@x.com', created_at: iso(now - 9 * D) }, { email: 'c@x.com', created_at: iso(now - 9 * D) }],
  origins: [{ email: 'a@x.com', src: 'instagram' }, { email: 'b@x.com', src: 'instagram' }], pays: [pay(9, 'a@x.com', now - 3 * D)], subs: [{ email: 'a@x.com', status: 'authorized', until: iso(now + 20 * D) }],
  picks: [{ email: 'b@x.com', source: 'trilha', created_at: iso(now) }, { email: 'b@x.com', source: 'chat', created_at: iso(now) }, { email: 'c@x.com', source: 'trilha', created_at: iso(now) }] });
const ca = AL.canais(B4);
ok(ca[0].canal === 'instagram' && ca[0].cadastros === 2 && ca[0].assinaram === 1 && ca[0].conversao === 50 && ca[0].retencao === 100 && ca.some((c) => c.canal === 'sem registro'), 'canais: cadastros, assinaturas, conversão e retenção por origem');
ok(AL.quaseNoLimite(B4).faltaUma === 1 && AL.quaseNoLimite(B4).usaramUma === 1, 'quantos estão a 1 indicação do limite grátis');

// ---------- endpoints ----------
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ADMIN_EMAIL: 'dono@site.test', ANTHROPIC_API_KEY: 'k', RESEND_API_KEY: 're' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const tokens = { tDono: 'dono@site.test', tAna: 'ana@ex.com' };
let T = { alerts: [], events: [] }, MISS = new Set(), AI = [], AIFAIL = false, RESEND_FAIL = false;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'api.anthropic.com') { AI.push(JSON.parse(init.body)); return AIFAIL ? J({ error: 'x' }, 500) : J({ content: [{ type: 'text', text: '**Fatos**\n- Período de 09/11 a 08/12.' }], usage: { input_tokens: 100, output_tokens: 20 } }); }
  if (u.host === 'api.resend.com') return RESEND_FAIL ? new Response('bad ana@ex.com', { status: 422 }) : J({ id: 'm' });
  if (u.pathname === '/auth/v1/user') { const e = tokens[((init.headers || {}).authorization || '').slice(7)]; return e ? J({ id: 'x', email: e }) : J({}, 401); }
  if (u.pathname === '/auth/v1/admin/users') return J({ users: [...users, { email: 'dono@site.test', created_at: iso(now) }] });
  if (u.pathname === '/auth/v1/admin/generate_link') return J({ action_link: 'https://x' });
  if (u.pathname.startsWith('/rest/v1/rpc/')) return J(u.pathname.endsWith('fdc_uso') ? { eventos: [] } : u.pathname.endsWith('fdc_ativos') ? {} : []);
  if (u.pathname.startsWith('/rest/v1/')) {
    const t = u.pathname.slice(9); if (MISS.has(t)) return J({ message: 'relation does not exist' }, 404);
    T[t] ||= [];
    if (m === 'POST') { const body = JSON.parse(init.body); const ign = /ignore-duplicates/.test(init.headers.prefer || ''); for (const r of body) { if (u.searchParams.get('on_conflict') === 'key') { if (T[t].some((x) => x.key === r.key)) { if (!ign) Object.assign(T[t].find((x) => x.key === r.key), r); continue; } T[t].push({ id: T[t].length + 1, status: 'aberto', ...r }); } else T[t].push({ ...r, created_at: r.created_at || iso(Date.now()) }); } return J([]); }
    if (m === 'PATCH') { const id = (u.searchParams.get('id') || '').replace('eq.', ''); const r = T[t].find((x) => String(x.id) === id); if (r) Object.assign(r, JSON.parse(init.body)); return J([]); }
    if (Number(u.searchParams.get('offset') || 0) > 0) return J([]);
    if (t === 'payments') return J(pays); if (t === 'subscriptions') return J(subs); if (t === 'events') return J(T.events.filter((e) => !u.searchParams.get('kind') || u.searchParams.get('kind') === 'like.erro_*' ? /^erro_/.test(e.kind) || !u.searchParams.get('kind') : e.kind === u.searchParams.get('kind').slice(3)));
    return J(T[t] || []);
  }
  throw new Error('fetch ' + url);
};
const al = await import(F + '/api/admin/alertas.js');
const get = (mod, path, tok = 'tDono') => mod.onRequestGet({ request: new Request('https://site.test' + path, { headers: { authorization: 'Bearer ' + tok } }), env });
const post = (mod, b, tok = 'tDono') => mod.onRequestPost({ request: new Request('https://site.test/x', { method: 'POST', headers: { authorization: 'Bearer ' + tok }, body: JSON.stringify(b) }), env });
MISS.add('alerts');
ok((await (await get(al, '/api/admin/alertas')).json()).missing === true, 'sem o etapa11.sql a central pede para rodar');
MISS.clear();
T.events.push({ kind: 'erro_webhook', detail: 'mp 500', created_at: iso(Date.now()) });
let AJ = await (await get(al, '/api/admin/alertas')).json();
const n1 = T.alerts.length;
ok(n1 > 0 && AJ.alertas.length === n1 && T.alerts.some((a) => a.kind === 'pagamento_recusado') && T.alerts.some((a) => a.tipo === 'tecnico'), 'abrir o Painel grava os alertas novos e devolve o histórico');
const rec = T.alerts.find((a) => a.kind === 'pagamento_recusado');
let r = await post(al, { id: rec.id, status: 'resolvido', resolucao: 'Pedi para trocar o cartão' });
ok((await r.json()).ok && rec.status === 'resolvido' && rec.resolucao === 'Pedi para trocar o cartão' && rec.responsavel === 'dono@site.test' && rec.resolved_at, 'mudar status, resolução e responsável');
await get(al, '/api/admin/alertas');
ok(T.alerts.length === n1 && T.alerts.find((a) => a.id === rec.id).status === 'resolvido', 'conferir de novo não duplica alertas nem reabre o resolvido');
ok((await post(al, { id: rec.id, status: 'xx' })).status === 400 && (await post(al, { id: 1, status: 'aberto' }, 'tAna')).status === 403 && (await get(al, '/api/admin/alertas', 'tAna')).status === 403, 'alertas: só o dono e status válidos');

const ia = await import(F + '/api/admin/ia.js');
r = await post(ia, { pergunta: 'Qual canal trouxe mais assinantes?', p: '30' });
const IJ = await r.json();
ok(r.status === 200 && /Fatos/.test(IJ.resposta) && IJ.periodo.de && IJ.periodo.comparadoCom, 'IA responde com o período analisado');
const sent = AI[AI.length - 1], body = sent.messages[0].content;
ok(/SOMENTE os números/.test(sent.system) && /Hipóteses/.test(sent.system) && /Nunca afirme causa/.test(sent.system) && /não muda preços/.test(sent.system), 'regras da IA: só dados reais, fatos × hipóteses, sem causalidade, sem executar ações');
ok(!/[\w.+-]+@[\w-]+\.[\w.]+/.test(body.replace('dados = ', '')) && /"canais"/.test(body) && /"limiteGratis"/.test(body) && /"funil"/.test(body) && /"fontes"/.test(body) && /"amostra"/.test(body), 'a IA recebe o resumo sem nenhum e-mail, com canais, limite grátis, funil, fontes e amostra');
ok(T.events.some((e) => e.kind === 'painel_ia'), 'custo da IA do Painel registrado');
ok((await post(ia, { pergunta: 'oi' })).status === 400 && (await post(ia, { pergunta: 'Qual o churn?' }, 'tAna')).status === 403, 'IA: pergunta mínima e só o dono');
for (let i = 0; i < 40; i++) T.events.push({ kind: 'painel_ia', created_at: iso(Date.now()) });
ok((await post(ia, { pergunta: 'Qual o churn?' })).status === 429, 'IA: limite de 40 perguntas por dia');
T.events = T.events.filter((e) => e.kind !== 'painel_ia');
AIFAIL = true; ok((await post(ia, { pergunta: 'Qual o churn?' })).status === 502, 'IA fora do ar: avisa sem inventar resposta'); AIFAIL = false;
const env2 = { ...env, ANTHROPIC_API_KEY: '' };
ok((await ia.onRequestPost({ request: new Request('https://site.test/x', { method: 'POST', headers: { authorization: 'Bearer tDono' }, body: '{"pergunta":"Qual o churn?"}' }), env: env2 })).status === 503, 'IA sem chave configurada: avisa');

// ---------- e-mail e catálogo viram eventos técnicos ----------
const lib = await import(F + '/_lib.js');
RESEND_FAIL = true; await lib.sendWelcome(env, 'ana@ex.com'); RESEND_FAIL = false;
const em = T.events.find((e) => e.kind === 'erro_email');
ok(em && /422/.test(em.detail) && !/ana@ex\.com/.test(em.detail), 'falha no envio de e-mail vira evento técnico (sem o endereço)');
ok(/erro_catalogo/.test(fs.readFileSync(F + '/api/catalog.js', 'utf8')), 'falha ao montar o catálogo vira evento técnico');

// ---------- SQL ----------
const sql = fs.readFileSync(ROOT + '/supabase/etapa11.sql', 'utf8');
ok(!/\b(drop\s+table|delete\s+from|truncate)\b/i.test(sql) && /create table if not exists public\.alerts/.test(sql) && /key\s+text not null unique/.test(sql) && /resolucao/.test(sql) && /responsavel/.test(sql), 'etapa11.sql cria a tabela de alertas (tipo, gravidade, status, resolução, responsável)');
const AV = await import(F + '/_avisos.js');
ok(AV.SQLS.some(([k]) => k === 'etapa11'), 'etapa11.sql na aba 🗄️ Supabase');

// ---------- Painel ----------
const adm = fs.readFileSync(P + '/admin.html', 'utf8');
const ng = [...adm.matchAll(/class="ng" role="tab"[^>]*title="([^"]+)"/g)].map((x) => x[1]); // guias temáticas (08/12/2026)
// ordem recomendada pelo André (08/12/2026): Visão geral, Alertas, Catálogo, Assinantes, Comunidade, Cortesias, Uso, Funil, Marketing, Financeiro
const ORD = [/^Visão geral/, /^Alertas/, /^Catálogo/, /^Assinantes/, /^Comunidade/, /^Cortesias/, /^Uso/, /^Funil/, /^Marketing/, /^Financeiro/];
ok(ng.length === 10 && ORD.every((r, i) => r.test(ng[i])) && !/Configura|Cupo/.test(ng.join()) && /abrir\('visao', false\)/.test(adm), 'menu nos 10 módulos na ordem do André, abrindo na Visão geral (sem Configurações e sem cupons)');
const hrefs = [...adm.slice(adm.indexOf('<nav class="nav"'), adm.indexOf('</nav>')).matchAll(/href="#([a-z]+)"/g)].map((x) => x[1]);
ok(hrefs.every((h) => adm.includes(`id="${h}"`)) && ['ferramentas', 'sugestoes', 'grau', 'vod', 'instagram', 'chat', 'creditos', 'leads', 'assinaturas', 'comunidade', 'supabase', 'coleta', 'metricas'].every((h) => hrefs.includes(h)), 'todas as seções antigas continuam no menu e todo item leva a uma seção existente');
{
  const dom = new JSDOM('<!doctype html><body><div id="alCard"></div><b id="alN" hidden></b><div id="cmpCard"></div><div id="aqCard"></div><div id="iaCard"></div></body>');
  const w = dom.window;
  const neg = adm.slice(adm.indexOf('// Negócio (Fase 3 do painel'), adm.indexOf('async function drawBiz()'));
  const code = adm.slice(adm.indexOf('// Fase 5 do painel:'), adm.indexOf('// Coleta de dados (Fase 2 do painel'));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');
  const posted = [];
  const fake = async (u, o) => { if (o && o.method === 'POST') { posted.push([u, JSON.parse(o.body)]); return { json: async () => (u.includes('/ia') ? { resposta: '**Fatos**\nTudo certo.' } : { ok: true }) }; } return { json: async () => AJ }; };
  const X = new w.Function('document', 'fetch', 'H', 'esc', 'brl', neg + code + '; return { drawAlertas, drawComparativos, drawAquisicao, drawIA, setBiz: (b) => { BIZ = b; } };')(w.document, fake, {}, esc, brl);
  AJ = { alertas: T.alerts.map((a) => ({ ...a })) };
  await X.drawAlertas();
  const t = (id) => w.document.getElementById(id).textContent;
  ok(/em aberto/.test(t('alCard')) && w.document.querySelectorAll('#alCard [data-alsv]').length > 0 && !/Pagamento recusado: a@x.com/.test(t('alCard').split('Resolvidos')[1] || '') , 'central de alertas lista os abertos com status, resolução e salvar');
  ok(!w.document.getElementById('alN').hidden, 'contador de alertas graves no menu');
  w.document.querySelector('#alCard [data-als="resolvido"]').click();
  ok(/Pedi para trocar o cartão/.test(w.document.querySelector('#alCard').innerHTML) && /Responsável/.test(t('alCard')), 'filtro por status mostra os resolvidos com resolução e responsável');
  w.document.querySelector('#alCard [data-alg="critica"]').click(); w.document.querySelector('#alCard [data-als="todos"]').click();
  ok(w.document.querySelectorAll('#alCard [data-alsv]').length === T.alerts.filter((a) => a.gravidade === 'critica').length, 'filtro por gravidade');
  w.document.querySelector('#alCard [data-alg=""]').click(); w.document.querySelector('#alCard [data-als="abertos"]').click();
  const first = w.document.querySelector('#alCard [data-alsv]'); const id = first.dataset.alsv;
  w.document.querySelector(`#alCard [data-als2="${id}"]`).value = 'em_andamento'; w.document.querySelector(`#alCard [data-alr="${id}"]`).value = 'olhando';
  first.click(); await new Promise((r2) => setTimeout(r2, 10));
  ok(posted.some(([u, b]) => /alertas/.test(u) && String(b.id) === id && b.status === 'em_andamento' && b.resolucao === 'olhando'), 'salvar um alerta manda status e resolução');
  const NJ = { periodo: { label: 'Últimos 30 dias', from: '2026-11-09', to: '2026-12-08', prev: { from: '2026-10-10', to: '2026-11-08' } }, amostra: { jaPagaram: 3 }, labels: { instagram: 'Instagram' },
    kpis: { mrr: { v: 29.97, prev: 19.98, delta: 9.99, deltaPct: 50 }, churn: { v: 50, prev: 0, delta: 50, deltaPct: null }, cadastros: { v: 3, prev: 3, delta: 0, deltaPct: 0 } },
    meses: [{ mes: '2026-10', bruto: 10, liquido: 9, pagantes: 1, novos: 1, cancelamentos: 0, cadastros: 3, conversao: 33, ativos: 2 }, { mes: '2026-11', bruto: 20, liquido: 18, pagantes: 2, novos: 1, cancelamentos: 1, cadastros: 4, conversao: 25, ativos: 3 }, { mes: '2026-12', bruto: 30, liquido: 28, pagantes: 3, novos: 1, cancelamentos: 0, cadastros: 2, conversao: 50, ativos: 4, parcial: true }],
    canais: ca, navPorOrigem: { instagram: { visitantes: 30, iniciaram: 5 } }, cac: { canais: [{ canal: 'instagram', custo: 31, novos: 1, cac: 31 }] } };
  X.drawComparativos(NJ);
  ok(/Pioraram:\s*Churn/.test(t('cmpCard')) && /Melhoraram:\s*MRR/.test(t('cmpCard')) && /Média dos 3 anteriores/.test(t('cmpCard')) && /dez\/26/.test(t('cmpCard')), 'comparativos: período × anterior, piorou/melhorou e mês a mês');
  X.drawAquisicao(NJ);
  ok(/Instagram/.test(t('aqCard')) && /30/.test(t('aqCard')) && /R\$ 31,00/.test(t('aqCard')) && /Sem registro|sem registro/.test(t('aqCard')) && /sem evidência/.test(t('aqCard')), 'aquisição: canais com visitantes, cadastros, conversão, retenção e CAC');
  X.setBiz({ p: '30', from: '', to: '' }); X.drawIA();
  ok(w.document.querySelectorAll('#iaCard [data-iaq]').length === 10, 'IA: as 10 perguntas sugeridas da especificação');
  w.document.querySelector('#iaCard [data-iaq]').click(); await new Promise((r2) => setTimeout(r2, 10));
  if (process.env.SNAP) fs.writeFileSync(process.env.SNAP, '<meta charset=utf-8><style>' + adm.slice(adm.indexOf('<style>') + 7, adm.indexOf('</style>')) + '</style><body style="padding:20px">' + w.document.body.innerHTML);
  ok(/Fatos/.test(t('iaCard')) && posted.some(([u, b]) => /\/api\/admin\/ia/.test(u) && b.p === '30' && /gargalo/.test(b.pergunta)) && /Confira os números/.test(t('iaCard')), 'IA: tocar numa sugestão pergunta com o período da Visão geral e mostra o aviso');
}

console.log(`\n${pass} ok, ${fail} falharam`);
if (fail) process.exit(1);
