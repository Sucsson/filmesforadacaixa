// Central de avisos do Painel de Controle (functions/_avisos.js + /api/admin/avisos).
import fs from 'fs';
import { test } from 'node:test'; import assert from 'node:assert';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const F = ROOT + '/functions';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const { montarAvisos, AVISOS } = await import(F + '/_avisos.js');
const ENV_OK = { MP_ACCESS_TOKEN: 1, MP_WEBHOOK_SECRET: 1, RESEND_API_KEY: 1, ANTHROPIC_API_KEY: 1, GITHUB_TOKEN: 1 };
const ids = (L) => L.map((a) => a.id);

// tudo em ordem
ok(montarAvisos({ env: ENV_OK, sql: {} }).length === 0, 'sem pendências: nenhum aviso');

// ação
let L = montarAvisos({ env: { ...ENV_OK, GITHUB_TOKEN: 0 }, sql: { etapa6: false, etapa3: true, etapa2b: null }, sugNovas: 2, grauPendentes: 508, grauPublicados: 0, moderacao: 1, indicacoes: 3, saldoIA: 0.4, recusadas: 1, erros: [{ kind: 'erro_webhook', detail: 'falhou', at: 'x' }] });
ok(['segredo:GITHUB_TOKEN', 'sql:etapa6', 'sug', 'grau', 'mod', 'ref', 'saldoia', 'recusada', 'erros'].every((k) => ids(L).includes(k)), 'segredo, SQL, sugestões, grau, moderação, indicações, saldo da IA, cobrança recusada e erros pedem ação');
ok(!ids(L).includes('sql:etapa3') && !ids(L).includes('sql:etapa2b'), 'SQL rodado (ou dependente de outro) não vira aviso');
ok(L.filter((a) => a.nivel === 'acao').length === L.length, 'todos são de ação');
ok(L.find((a) => a.id === 'sug').onde === '#sugestoes' && L.find((a) => a.id === 'grau').onde === '#grau' && L.find((a) => a.id === 'sql:etapa6').onde === '#supabase' && L.find((a) => a.id === 'segredo:GITHUB_TOKEN').onde === '', 'cada aviso leva à seção certa (SQL vai para a aba Supabase; segredos ficam fora do Painel)');
ok(/2 sugestões/.test(L.find((a) => a.id === 'sug').titulo) && /1 publicação/.test(L.find((a) => a.id === 'mod').titulo), 'singular e plural');
ok(montarAvisos({ env: ENV_OK, grauPendentes: 3, grauPublicados: 505 })[0].nivel === 'atencao', 'grau: depois da primeira revisão, os novos filmes viram só atenção');

// atenção
L = montarAvisos({ env: ENV_OK, vod: { counts: { divergente: 0, vencido: 12 }, coverage: 61.3 }, vencendo: 2, bloqueios: 1, prefixoChars: AVISOS.TOKENS_ATENCAO * AVISOS.CHARS_POR_TOKEN });
ok(['vod:venc', 'vod:meta', 'venc', 'bloqueio', 'prefixo'].every((k) => ids(L).includes(k)) && L.every((a) => a.nivel === 'atencao'), 'vencidos, meta de cobertura, acessos vencendo, chat pausado e tamanho do chat');
ok(/61,3%/.test(L.find((a) => a.id === 'vod:meta').titulo), 'cobertura com vírgula');
ok(montarAvisos({ env: ENV_OK, prefixoChars: 166791 }).length === 0, 'tamanho atual do chat (~55 mil tokens) não gera aviso');
ok(montarAvisos({ env: ENV_OK, prefixoChars: AVISOS.TOKENS_ACAO * AVISOS.CHARS_POR_TOKEN })[0].nivel === 'acao', 'chat perto dos 100 mil tokens: ação');
ok(montarAvisos({ env: ENV_OK, vod: { counts: {}, coverage: 85 } }).length === 0, 'cobertura acima da meta: sem aviso');

// novidades e ordem
L = montarAvisos({ env: ENV_OK, sugNovas: 1, vencendo: 1, novidades: { assinaturas: 2, cancelamentos: 1, renovacoes: 3, reembolsos: 0, resenhas: 4, discussoes: 0, sugestoes: 1, cadastros: 5 } });
ok(['nv:sub', 'nv:canc', 'nv:ren', 'nv:res', 'nv:sug', 'nv:cad'].every((k) => ids(L).includes(k)) && !ids(L).includes('nv:dis') && !ids(L).includes('nv:reemb'), 'novidades só do que aconteceu');
ok(L[0].nivel === 'acao' && L[1].nivel === 'atencao' && L.slice(2).every((a) => a.nivel === 'novidade'), 'ordem: ação, atenção, novidades');

// endpoint de verdade, com o Supabase simulado: metade das tabelas ainda não existe
{
  const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ADMIN_EMAIL: 'dono@site.test', MP_ACCESS_TOKEN: 'x', RESEND_API_KEY: 'x', ANTHROPIC_API_KEY: 'x' };
  const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
  const since = '2026-12-07T00:00:00.000Z';
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url);
    if (u.pathname === '/auth/v1/user') { const t = ((init.headers || {}).authorization || '').slice(7); return t === 'tDono' ? J({ id: '1', email: 'dono@site.test' }) : t === 'tAna' ? J({ id: '2', email: 'ana@ex.com' }) : J({}, 401); }
    if (u.pathname === '/auth/v1/admin/users') return J({ users: [{ email: 'novo@ex.com', created_at: '2026-12-07T10:00:00Z' }, { email: 'velho@ex.com', created_at: '2026-01-01T00:00:00Z' }, { email: 'dono@site.test', created_at: '2026-12-07T11:00:00Z' }] });
    const tb = u.pathname.split('/').pop(), q = u.searchParams;
    if (['credit_ledger', 'referrals', 'metrics'].includes(tb)) return J({ message: 'relation does not exist' }, 404);
    if (tb === 'suggestions') { if ((q.get('select') || '').includes('motivo')) return J({ message: 'column does not exist' }, 400); return J(q.get('status') ? [{ id: 1 }, { id: 2 }] : q.get('created_at') ? [{ email: 'ana@ex.com' }] : [{ id: 1 }]); }
    if (tb === 'posts') return J(q.get('status') === 'eq.hidden' ? [{ id: 9 }] : q.get('created_at') ? [{ kind: 'review', email: 'ana@ex.com' }, { kind: 'comment', email: 'dono@site.test' }] : []);
    if (tb === 'events') return J([{ kind: 'assinatura_nova', created_at: '2026-12-07T12:00:00Z' }, { kind: 'cobranca_recusada', created_at: '2026-12-06T12:00:00Z' }, { kind: 'erro_chat', detail: 'status 529', created_at: '2026-12-05T12:00:00Z' }]);
    if (tb === 'chat_usage') return J([{ in_tokens: 1e6, cache_read: 0, cache_write: 0, out_tokens: 1e6 }]); // US$ 0,60
    return J([]);
  };
  const E = await import(F + '/api/admin/avisos.js');
  const call = async (tok, qs) => { const r = await E.onRequestGet({ request: new Request('https://site.test/api/admin/avisos?' + qs, { headers: { authorization: 'Bearer ' + tok } }), env }); return { s: r.status, j: await r.json() }; };
  ok((await call('tAna', '')).s === 403, 'avisos: só o dono');
  const r = await call('tDono', `since=${since}&put=1`), I = ids(r.j.avisos);
  ok(r.s === 200 && ['segredo:MP_WEBHOOK_SECRET', 'segredo:GITHUB_TOKEN', 'sql:etapa3', 'sql:etapa5', 'sql:etapa6', 'sug', 'mod', 'saldoia', 'recusada', 'erros', 'nv:sub', 'nv:res', 'nv:sug', 'nv:cad', 'custo'].every((k) => I.includes(k)), 'avisos: monta a lista com tabelas faltando, sem quebrar');
  ok(!I.includes('sql:sugestoes') && !I.includes('sql:etapa2') && !I.includes('ref') && !I.includes('nv:dis'), 'avisos: não acusa o que existe; o dono não conta como novidade');
  ok(r.j.avisos.find((a) => a.id === 'nv:cad').n === 1 && r.j.avisos.find((a) => a.id === 'sug').n === 2, 'avisos: contagens certas');
}

// custo por mensagem do chat (limite de R$ 0,04, média de 7 dias)
{ const { custoBRL, custoMedio } = await import(F + '/_avisos.js');
  const cara = { in_tokens: 60000, cache_read: 0, cache_write: 0, out_tokens: 300 }, barata = { in_tokens: 3000, cache_read: 55000, cache_write: 0, out_tokens: 300 };
  ok(custoBRL(cara) > 0.03 && custoBRL(barata) < 0.01, 'custo em reais: mensagem sem cache x com cache');
  ok(ids(montarAvisos({ env: ENV_OK, custoMsg: custoMedio([cara, barata, barata]) })).length === 0, 'média abaixo de R$ 0,04: sem aviso (uma mensagem cara sozinha não dispara)');
  const L2 = montarAvisos({ env: ENV_OK, custoMsg: { n: 10, media: 0.0412 } });
  ok(L2[0].id === 'custo' && L2[0].nivel === 'acao' && /R\$ 0,041/.test(L2[0].texto) && /R\$ 0,040/.test(L2[0].titulo), 'média acima de R$ 0,04: aviso de ação com o valor'); }

// endpoint e Painel
const ep = fs.readFileSync(F + '/api/admin/avisos.js', 'utf8'), adm = fs.readFileSync(ROOT + '/public/admin.html', 'utf8');
ok(/isAdmin\(/.test(ep) && /\.catch\(\(\) => null\)/.test(ep), 'só o dono; cada consulta falha sozinha');
ok((await import(F + '/api/chat.js')).PREFIXO_CHARS > 100000, 'chat exporta o tamanho do texto fixo');
ok(/id="avisos"/.test(adm) && /id="bell"/.test(adm) && /drawAvisos\(\)/.test(adm) && /fdc:avOff/.test(adm), 'Painel: seção Avisos no topo, sino com contador e dispensar');

console.log(`\n${pass} ok, ${fail} falha(s)`);
test('avisos do Painel', () => assert.strictEqual(fail, 0));
