// Etapa 7 (documento-mestre, seção 35): fluxo editorial do Instagram no Painel (pautas, roteiro com a IA, desempenho).
import fs from 'fs';
const F = new URL('../functions', import.meta.url).pathname;
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const P = await import(F + '/_pautas.js');
const CAT = (await import(F + '/_catalog.js')).default;
const L = 'O Lagosta (2015)';

// 1. Regras
const s0 = P.sugestoes([]), s1 = P.sugestoes([s0[0].t]);
ok(s0.length === 12 && s0.every((f) => f.ese || f.curiosidade || f.tag) && !s1.some((f) => f.t === s0[0].t), 'sugestões: 12 filmes do catálogo com premissa/curiosidade, sem os que já têm pauta');
const pr = P.promptFilme(L);
ok(/FILME \(não diga o título\): O Lagosta \(2015\)/.test(pr) && /Proibido ficar solteiro/.test(pr) && /NÃO diga o título/.test(P.INSTR) && /NUNCA conte spoilers/.test(P.INSTR), 'a IA recebe a premissa do catálogo e as regras (sem título, sem spoiler)');
const out = P.limparRoteiro('lixo {"gancho":"Você sabia que fizeram um filme sobre isso?","roteiro":{"gancho":"G","premissa":"Em O Lagosta, solteiros viram bichos.","curiosidade":"C","suspense":"S","encerramento":"E"},"spoilers":["o final no restaurante"],"legenda":"Assista O Lagosta #cinema"} fim', L);
ok(out && out.roteiro.premissa === 'Em [o filme], solteiros viram bichos.' && !/O Lagosta/.test(out.legenda) && out.spoilers === '• o final no restaurante', 'resposta da IA conferida: título trocado por [o filme] e spoilers listados');
ok(P.limparRoteiro('{"gancho":"x"}', L) === null && P.limparRoteiro('não é json', L) === null, 'resposta sem roteiro é recusada');
ok(P.limparPauta({ status: 'xyz' }) === null && P.limparPauta({ post_url: 'https://site-falso.com/x' }) === null && P.limparPauta({ publicado_em: '08/12' }) === null, 'pauta: status, link (só instagram.com) e data conferidos');
const lp = P.limparPauta({ status: 'publicado', post_url: 'https://www.instagram.com/reel/abc/', metricas: { views: '1200', salvos: '', bio: '-3', perfil: 'x', coment: 4 } });
ok(lp.status === 'publicado' && JSON.stringify(lp.metricas) === '{"views":1200,"coment":4}', 'métricas: só números válidos (vazio, negativo e texto ficam de fora)');
const d = P.desempenho([{ film: 'A', status: 'publicado', metricas: { views: 100, salvos: 4 } }, { film: 'B', status: 'publicado', metricas: { views: 300 } }, { film: 'C', status: 'roteiro', metricas: { views: 9999 } }]);
ok(d.publicados === 2 && d.media.views === 200 && d.media.salvos === 4 && d.melhor.film === 'B', 'desempenho: médias por vídeo publicado e o mais visto');

// 2. Endpoint
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_KEY: 's', ADMIN_EMAIL: 'dono@site.test', ANTHROPIC_API_KEY: 'ak' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
let T = null, AI = [], LASTAI = null;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = init.method || 'GET', body = init.body ? JSON.parse(init.body) : null;
  if (u.pathname === '/auth/v1/user') { const t = (init.headers.authorization || '').slice(7); return t === 'dono' ? J({ id: 'd', email: 'dono@site.test' }) : t === 'ana' ? J({ id: 'a', email: 'ana@ex.com' }) : J({}, 401); }
  if (u.host === 'api.anthropic.com') { LASTAI = body; const a = AI.shift(); return a === 'fail' ? J({}, 529) : J({ content: [{ type: 'text', text: a }], usage: { input_tokens: 900, output_tokens: 400 } }); }
  if (u.pathname === '/rest/v1/events') return J([]);
  if (u.pathname === '/rest/v1/pautas') {
    if (!T) return J({ message: 'relation does not exist' }, 404);
    const id = +(u.searchParams.get('id') || '').replace('eq.', '');
    if (m === 'GET') return J(id ? T.filter((p) => p.id === id) : T);
    if (m === 'POST') { const r = { id: T.length + 1, status: 'ideia', gancho: '', roteiro: {}, spoilers: '', legenda: '', metricas: {}, ...body[0] }; T.push(r); return J([r]); }
    if (m === 'PATCH') { Object.assign(T.find((p) => p.id === id), body); return J([]); }
    if (m === 'DELETE') { T = T.filter((p) => p.id !== id); return J([]); }
  }
  throw new Error('fetch não simulado ' + m + ' ' + url);
};
const E = await import(F + '/api/admin/pautas.js');
const call = async (tok, m, body) => { const r = await E['onRequest' + m]({ request: new Request('https://site.test/api/admin/pautas', { method: m.toUpperCase(), headers: { authorization: 'Bearer ' + tok }, ...(body ? { body: JSON.stringify(body) } : {}) }), env }); return { s: r.status, j: await r.json() }; };
ok((await call('ana', 'Get')).s === 403, 'só o dono');
let r = await call('dono', 'Get');
ok(r.s === 200 && r.j.ready === false && r.j.sugestoes.length, 'sem o etapa7.sql: pede para rodar, sem quebrar');
T = [];
ok((await call('dono', 'Post', { action: 'criar', film: 'Filme Inventado' })).s === 400, 'só filmes do catálogo viram pauta');
r = await call('dono', 'Post', { action: 'criar', film: L });
ok(r.s === 200 && T.length === 1 && T[0].status === 'ideia', 'criar pauta');
AI.push('{"gancho":"Você sabia que fizeram um filme sobre isso?","roteiro":{"gancho":"G","premissa":"P","curiosidade":"C","suspense":"S","encerramento":"E"},"spoilers":["o final"],"legenda":"leg #cinema"}');
r = await call('dono', 'Post', { action: 'gerar', id: 1 });
ok(r.s === 200 && T[0].roteiro.premissa === 'P' && T[0].status === 'roteiro' && /Proibido ficar solteiro/.test(LASTAI.messages[0].content), 'gerar roteiro com a IA: grava as 5 partes e muda para "Roteiro pronto"');
AI.push('fail');
ok((await call('dono', 'Post', { action: 'gerar', id: 1 })).s === 502 && T[0].roteiro.premissa === 'P', 'falha da IA não apaga o roteiro');
ok((await call('dono', 'Post', { action: 'salvar', id: 1, post_url: 'http://golpe.com' })).s === 400, 'link de post fora do Instagram é recusado');
r = await call('dono', 'Post', { action: 'salvar', id: 1, status: 'publicado', publicado_em: '2026-12-08', post_url: 'https://www.instagram.com/reel/xyz/', metricas: { views: 1500, bio: 12 } });
ok(r.s === 200 && T[0].status === 'publicado' && T[0].metricas.views === 1500, 'salvar status, link e desempenho');
r = await call('dono', 'Get');
ok(r.j.ready && r.j.pautas[0].info.tag === 'Proibido ficar solteiro' && r.j.resumo.publicados === 1 && !r.j.sugestoes.some((f) => f.t === L) && r.j.titulos.length === CAT.length, 'lista com dados do filme, resumo e sugestões sem o filme já usado');
await call('dono', 'Post', { action: 'apagar', id: 1 });
ok(T.length === 0, 'apagar pauta');

// 3. Painel e Supabase
const ADM = fs.readFileSync(new URL('../public/admin.html', import.meta.url), 'utf8');
ok(/href="#instagram"><i>📸<\/i>Instagram/.test(ADM) && /id="igCard"/.test(ADM) && /drawIg\(\)/.test(ADM) && /Gerar roteiro com IA/.test(ADM) && /Spoilers a evitar/.test(ADM), 'Painel: seção 📸 Instagram no menu, com roteiro, spoilers e desempenho');
const { SQLS } = await import(F + '/_avisos.js');
ok(SQLS.some(([k, arq]) => k === 'etapa7' && arq === 'supabase/etapa7.sql'), 'etapa7.sql aparece na aba 🗄️ Supabase e no 🔔');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
