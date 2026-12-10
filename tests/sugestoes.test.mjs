// Testes de "Sugerir um filme": pedido do usuário, card da IA e inclusão no catálogo pelo Painel (commit no GitHub).
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const F = ROOT + '/functions', P = ROOT + '/public';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const S = await import(F + '/_sugestoes.js');
const CATALOG = (await import(F + '/_catalog.js')).default;
const now = Date.parse('2026-12-07T15:00:00-03:00');

// ---------- pedido ----------
ok(S.validarSugestao({ title: '  Borgman ', year: '2013', onde: 'Claro tv+' }, now).title === 'Borgman', 'nome limpo, ano aceito como texto');
ok(S.validarSugestao({ title: 'X', year: 2013 }, now).error === 'titulo', 'nome curto demais é recusado');
ok(S.validarSugestao({ title: 'Filme', year: '' }, now).error === 'ano' && S.validarSugestao({ title: 'Filme', year: 2031 }, now).error === 'ano' && S.validarSugestao({ title: 'Filme', year: 1700 }, now).error === 'ano', 'Painel do dono: ano obrigatório e plausível');
ok(S.validarSugestao({ title: 'Filme', year: 2027 }, now).year === 2027, 'aceita lançamento do ano que vem');
ok(S.validarSugestao({ title: 'a'.repeat(300), year: 2000, onde: 'b'.repeat(300) }, now).title.length === 120, 'textos longos são cortados');
ok(S.noCatalogo('borgman', 2013) === 'Borgman (2013)', 'reconhece filme que já está no acervo (sem acento/maiúscula)');
ok(S.noCatalogo('Being John Malkovich', 1999) === 'Quero Ser John Malkovich (1999)' && S.noCatalogo('Being John Malkovich', 2000), 'reconhece pelo título original (ano com 1 de folga)');
ok(!S.noCatalogo('Being John Malkovich', 2010) && !S.noCatalogo('Um filme que não existe', 2020), 'ano muito diferente ou filme novo: não está no acervo');

// ---------- card ----------
const RAW = { encontrado: true, titulo_br: 'Jantar de Cometas', original: 'Jantar de Cometas', ano: 2013, pais: 'EUA', duracao: 89, generos: 'Ficção Científica, suspense, Western', imdb: '7,2', sinopse: 'Num jantar entre amigos, a passagem de um cometa faz a noite se dividir em versões diferentes da mesma casa.', premissas: 'RZXT', experiencias: 'ggbsq', etiqueta: 'Um jantar em várias realidades', pergunta: 'Você reconheceria a versão errada dos seus amigos?', premissa: 'Faz ficção científica com uma mesa de jantar e muita paranoia.', feijao: { tem: true, nota: 9.4, motivo: 'Premissa de realidades paralelas num cenário mínimo.' } };
const { card } = S.normalizarCard(RAW, now);
ok(card.premissas === 'RX' && card.experiencias === 'gbs', 'letras de premissa e sentimento filtradas (sem repetição, até 2 e 3)');
ok(card.generos === 'Ficção científica, Suspense' && card.imdb === 7.2 && card.feijao.nota === 9, 'gêneros só do vocabulário do acervo; nota com vírgula; feijão 0–10');
ok(S.normalizarCard({ ...RAW, sinopse: '' }, now).error === 'sinopse' && S.normalizarCard({ ...RAW, ano: 'x' }, now).error === 'ano', 'card sem sinopse ou ano não passa');
ok(S.normalizarCard({ ...RAW, duracao: '', imdb: '' }, now).card.duracao === null && S.normalizarCard({ ...RAW, imdb: null }, now).card.imdb === null, 'duração e nota podem ficar vazias');
ok(S.lerJSON('Aqui está:\n```json\n{"a":1}\n```') .a === 1 && S.lerJSON('nada') === null, 'lê o JSON da resposta da IA');
ok(/feijão/.test(S.CARD_PROMPT) && /Nunca invente/.test(S.CARD_PROMPT) && /spoiler/.test(S.CARD_PROMPT), 'instruções da IA: feijão, sem inventar, sem spoiler');

// ---------- inclusão nos arquivos (com os arquivos reais) ----------
const read = (p) => fs.readFileSync(ROOT + '/' + p, 'utf8');
const files = Object.fromEntries(Object.entries(S.PATHS).map(([k, p]) => [k, fs.existsSync(ROOT + '/' + p) ? read(p) : null]));
const res = S.incluirNosArquivos(files, card, { date: '2026-12-07', onde: { s: 'MUBI', t: 'assinatura' } });
ok(res.title === 'Jantar de Cometas (2013)' && res.idx === CATALOG.length, 'título "Nome (ano)" e índice = fim do catálogo');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'sug-'));
fs.cpSync(F, TMP + '/functions', { recursive: true }); fs.cpSync(ROOT + '/curadoria', TMP + '/curadoria', { recursive: true });
for (const [k, txt] of Object.entries(res.out)) fs.writeFileSync(TMP + '/' + S.PATHS[k], txt);
const imp = async (f) => (await import(TMP + '/functions/' + f + '?' + Math.random())).default;
const C2 = await imp('_catalog.js'), CUR2 = await imp('_curadoria.js'), INC2 = await imp('_inclusao.js'), ON2 = await imp('_onde.js');
const last = C2[C2.length - 1];
ok(C2.length === CATALOG.length + 1 && last[0] === 'Jantar de Cometas (2013)' && last[4] === 2013 && last[10] === 'Jantar de Cometas' && last[11] === 89 && last[9] === 7.2 && last[8] === 'Ficção científica, Suspense', 'catálogo: linha nova no formato do acervo');
ok(JSON.stringify(C2.slice(0, -1)) === JSON.stringify(CATALOG), 'catálogo: o resto não muda');
ok(JSON.stringify(CUR2['Jantar de Cometas (2013)']) === JSON.stringify(['gbs', 'RX', 'Um jantar em várias realidades', 'Você reconheceria a versão errada dos seus amigos?', 'Faz ficção científica com uma mesa de jantar e muita paranoia.']), 'curadoria: premissa, sentimento, etiqueta, E se…? e sacada');
ok(INC2['Jantar de Cometas (2013)'] === '2026-12-07', 'data de inclusão (aparece em Recém-adicionados)');
ok(ON2['Jantar de Cometas (2013)'].br[0].s === 'MUBI' && ON2['Jantar de Cometas (2013)'].at === '2026-12-07' && Object.keys(ON2).length === Object.keys((await import(F + '/_onde.js')).default).length + 1, 'onde assistir conferido pelo dono entra no mapa');
ok(!S.incluirNosArquivos(files, card, { date: '2026-12-07' }).out.onde, 'sem conferência: o mapa não muda (fica pendente)');
{ const rm = S.incluirNosArquivos(files, card, { date: '2026-12-07', onde: [{ s: 'HBO Max', t: 'assinatura' }, { s: 'Prime Video', t: 'aluguel' }, { s: 'HBO Max', t: 'assinatura' }] });
  fs.writeFileSync(TMP + '/functions/_onde2.js', rm.out.onde); const O2 = (await import(TMP + '/functions/_onde2.js')).default['Jantar de Cometas (2013)'];
  ok(O2.br.length === 2 && O2.br[0].s === 'HBO Max' && O2.br[1].s === 'Prime Video' && O2.br[1].t === 'aluguel', 'várias plataformas (HBO Max + Prime Video), sem repetir'); }
ok(S.listaOnde([{ s: '' }]).length === 0 && S.listaOnde(null).length === 0 && S.listaOnde([{ s: 'MUBI', t: 'xx' }]) === null, 'lista de plataformas: vazia = pendente; tipo inválido recusado');
let dup = ''; try { S.incluirNosArquivos({ ...files, catalog: res.out.catalog }, card, { date: '2026-12-07' }); } catch (e) { dup = e.message; }
ok(/já existe/.test(dup), 'não inclui duas vezes o mesmo título');
let badP = ''; try { S.incluirNosArquivos(files, card, { date: '2026-12-07', onde: { s: 'Inventada+', t: 'assinatura' } }); } catch (e) { badP = e.message; }
ok(/plataforma/.test(badP), 'plataforma fora da lista é recusada');
// curadoria/build.py regenera _curadoria.js e mantém a curadoria do filme sugerido (vem do lote cur_sugestoes.py)
execFileSync('python3', [TMP + '/curadoria/build.py'], { cwd: TMP, stdio: 'pipe' });
const CUR3 = await imp('_curadoria.js');
ok(JSON.stringify(CUR3['Jantar de Cometas (2013)']) === JSON.stringify(CUR2['Jantar de Cometas (2013)']) && Object.keys(CUR3).length === C2.length, 'build.py mantém a curadoria do filme sugerido');
// um segundo filme entra depois do primeiro (o lote cresce)
const r2 = S.incluirNosArquivos({ ...res.out, onde: files.onde }, S.normalizarCard({ ...RAW, titulo_br: 'Outro Filme', original: 'Other', ano: 2020 }, now).card, { date: '2026-12-08' });
ok(r2.idx === CATALOG.length + 1 && (r2.out.cur.match(/^\(\d+,/gm) || []).length === ((files.cur || '').match(/^\(\d+,/gm) || []).length + 2, 'segundo filme: índice seguinte e o lote ganha outra linha');
ok(S.paises('Estados Unidos, Reino Unido') === 'EUA, Reino Unido' && S.paises('Países Baixos e Bélgica') === 'Holanda, Bélgica' && S.normalizarCard({ ...RAW, pais: 'Estados Unidos' }, now).card.pais === 'EUA', 'país escrito como no acervo (EUA, não "Estados Unidos")');

// ---------- rotas ----------
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'svc', ADMIN_EMAIL: 'dono@site.test', SITE_URL: 'https://site.test', ANTHROPIC_API_KEY: 'k', GITHUB_TOKEN: 'gh' };
const tokens = { tDono: 'dono@site.test', tAna: 'ana@ex.com' };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
let T = [], nid = 1, AI = [], GH = { calls: [], tree: null, moved: false }, DBDOWN = false;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = init.method || 'GET';
  if (u.pathname === '/auth/v1/user') { const e = tokens[((init.headers || {}).authorization || '').slice(7)]; return e ? J({ id: 'id-' + e, email: e }) : J({}, 401); }
  if (u.hostname === 'api.resend.com') return J({});
  if (u.pathname === '/rest/v1/events') return J([]);
  if (u.pathname === '/rest/v1/suggestions') {
    if (DBDOWN) return J({ message: 'relation does not exist' }, 404);
    const q = u.searchParams; let rows = T;
    if (q.get('email')) rows = rows.filter((r) => r.email === q.get('email').slice(3));
    if (q.get('id')) { const v = q.get('id'); rows = v.startsWith('in.') ? rows.filter((r) => v.slice(4, -1).split(',').map(Number).includes(r.id)) : rows.filter((r) => r.id === Number(v.slice(3))); }
    if (q.get('status')) rows = rows.filter((r) => r.status === q.get('status').slice(3));
    if (q.get('created_at')) rows = rows.filter((r) => r.created_at >= q.get('created_at').slice(4));
    if (m === 'POST') { const out = []; for (const r of JSON.parse(init.body)) { const x = { id: nid++, status: 'nova', card: null, catalog_title: null, created_at: new Date().toISOString(), ...r }; T.push(x); out.push(x); } return J(out); }
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach((r) => Object.assign(r, b)); return J([]); }
    return J(rows.slice().reverse());
  }
  if (u.hostname === 'api.anthropic.com') { const b = JSON.parse(init.body); AI.push(b); return J(AI.length === 1 ? { stop_reason: 'pause_turn', content: [{ type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'x' } }] } : { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Pronto:\n' + JSON.stringify(RAW) }] }); }
  if (u.hostname === 'api.github.com') {
    GH.calls.push(m + ' ' + u.pathname); const p = u.pathname.replace('/repos/Sucsson/pipocacomfeijao', '');
    if (p === '/git/ref/heads/main') return J({ object: { sha: 'HEAD1' } });
    if (p === '/git/commits/HEAD1') return J({ tree: { sha: 'TREE1' } });
    if (p.startsWith('/contents/')) { const f = ROOT + '/' + p.slice(10); return fs.existsSync(f) ? new Response(fs.readFileSync(f, 'utf8')) : new Response('{"message":"Not Found"}', { status: 404 }); }
    if (p === '/git/trees') { GH.tree = JSON.parse(init.body); return J({ sha: 'TREE2' }); }
    if (p === '/git/commits') { GH.commit = JSON.parse(init.body); return J({ sha: 'NEW1' }); }
    if (p === '/git/refs/heads/main') { GH.moved = JSON.parse(init.body).sha; return J({}); }
  }
  return J({}, 404);
};
const U = await import(F + '/api/sugestoes.js'), A = await import(F + '/api/admin/sugestoes.js');
const call = async (mod, method, tok, body, e = env) => { if (mod === U && method === 'Post' && body && !('motivo' in body)) body = { ...body, motivo: 'premissa fora do comum' }; if (mod === U && method === 'Post' && body && !('onde' in body)) body = { ...body, onde: 'MUBI' }; // onde encontrou: obrigatório (10/12/2026) // motivo virou obrigatório (08/12/2026)
 const r = await mod['onRequest' + method]({ request: new Request('https://site.test/api/x', { method: method.toUpperCase(), headers: tok ? { authorization: 'Bearer ' + tok } : {}, body: body ? JSON.stringify(body) : undefined }), env: e }); return { s: r.status, j: await r.json() }; };
let r = await call(U, 'Post', null, { title: 'Jantar de Cometas', year: 2013 });
ok(r.s === 401, 'sugerir exige login');
r = await call(U, 'Post', 'tAna', { title: 'Jantar de Cometas', year: 'abc' }); ok(r.s === 400 && r.j.error === 'ano', 'ano inválido volta erro');
r = await call(U, 'Post', 'tAna', { title: 'Borgman', year: 2013 }); ok(r.j.ok && r.j.ja === 'Borgman (2013)' && !T.length, 'filme que já está no acervo: avisa e não guarda');
r = await call(U, 'Post', 'tAna', { title: 'Jantar de Cometas', year: 2013, onde: 'MUBI, acho' }); ok(r.j.ok && T.length === 1 && T[0].email === 'ana@ex.com' && T[0].onde === 'MUBI, acho', 'sugestão guardada com nome, ano e onde assistir');
r = await call(U, 'Post', 'tAna', { title: 'jantar de cometas', year: 2013 }); ok(r.j.repetida && T.length === 1, 'mesma sugestão repetida no dia não duplica');
for (let i = 0; i < 4; i++) await call(U, 'Post', 'tAna', { title: 'Filme ' + i, year: 2001 });
r = await call(U, 'Post', 'tAna', { title: 'Mais um', year: 2001 }); ok(r.s === 429 && r.j.error === 'limite' && T.length === 5, `limite de ${S.SUG.LIMITE_DIA} sugestões por dia`);
r = await call(U, 'Get', 'tAna'); ok(r.j.items.length === 5 && r.j.items.every((x) => x.status === 'nova'), 'a pessoa vê as próprias sugestões e o estado');
T.push({ id: nid++, email: 'bia@ex.com', title: 'Jantar de Cometas', year: 2013, onde: '', status: 'nova', card: null, created_at: new Date().toISOString() });
DBDOWN = true; r = await call(U, 'Post', 'tAna', { title: 'Novo', year: 2001 }); ok(r.s === 503, 'sem a tabela (SQL não rodado): erro claro, sem quebrar'); DBDOWN = false;

// painel
r = await call(A, 'Get', 'tAna'); ok(r.s === 403, 'painel de sugestões só para o dono');
r = await call(A, 'Get', 'tDono'); const coh = r.j.items.find((x) => x.title === 'Jantar de Cometas' && x.email === 'ana@ex.com');
ok(r.j.items.length === 6 && coh.pessoas === 2 && r.j.ia && r.j.github && r.j.plataformas.includes('MUBI'), 'painel: lista, quantas pessoas sugeriram o mesmo filme e o que está configurado');
DBDOWN = true; r = await call(A, 'Get', 'tDono'); ok(r.j.missing, 'painel avisa para rodar o sugestoes.sql'); DBDOWN = false;
r = await call(A, 'Post', 'tDono', { action: 'gerar', id: coh.id });
ok(r.s === 200 && r.j.card.titulo_br === 'Jantar de Cometas' && r.j.card.feijao.tem && AI.length === 2 && AI[0].tools[0].type.startsWith('web_search') && /Jantar de Cometas/.test(AI[0].messages[0].content) && /MUBI, acho/.test(AI[0].messages[0].content), 'gerar card: IA com pesquisa na web, segue depois da pausa e devolve o card');
ok(T.find((x) => x.id === coh.id).card.premissas === 'RX', 'card fica guardado na sugestão');
r = await call(A, 'Post', 'tDono', { action: 'adicionar', id: coh.id, card: { ...r.j.card, sinopse: 'Sinopse revisada pelo dono, sem spoiler.' } }, { ...env, GITHUB_TOKEN: '' }); ok(r.s === 503 && r.j.error === 'github', 'sem GITHUB_TOKEN: avisa, não grava');
r = await call(A, 'Post', 'tDono', { action: 'adicionar', id: coh.id, card: { ...card, titulo_br: 'Borgman', original: 'Borgman', ano: 2013 } }); ok(r.s === 409 && r.j.film === 'Borgman (2013)', 'não adiciona o que já está no acervo');
r = await call(A, 'Post', 'tDono', { action: 'adicionar', id: coh.id, card: { ...card, sinopse: 'Sinopse revisada pelo dono, sem spoiler.' }, onde: [{ s: 'MUBI', t: 'assinatura' }, { s: 'HBO Max', t: 'aluguel' }] });
const paths = (GH.tree && GH.tree.tree || []).map((x) => x.path).sort();
ok(r.s === 200 && r.j.film === 'Jantar de Cometas (2013)' && GH.moved === 'NEW1' && GH.tree.base_tree === 'TREE1' && GH.commit.parents[0] === 'HEAD1', 'adicionar: um commit no GitHub em cima do último (o Cloudflare publica sozinho)');
ok(JSON.stringify(paths) === JSON.stringify(['curadoria/cur_sugestoes.py', 'functions/_catalog.js', 'functions/_curadoria.js', 'functions/_feijao.js', 'functions/_inclusao.js', 'functions/_onde.js']), 'commit leva catálogo, curadoria, lote, data de inclusão, onde assistir e Grau de Feijão');
ok(GH.tree.tree.find((x) => x.path === 'functions/_catalog.js').content.includes('Sinopse revisada pelo dono, sem spoiler.'), 'o que o dono editou é o que entra');
ok(/"Jantar de Cometas \(2013\)": \{"at":"\d{4}-\d\d-\d\d","br":\[\{"s":"MUBI"[^\n]*"s":"HBO Max","t":"aluguel"/.test(GH.tree.tree.find((x) => x.path === 'functions/_onde.js').content), 'painel grava as duas plataformas no mapa');
ok(T.filter((x) => x.title === 'Jantar de Cometas').every((x) => x.status === 'adicionada' && x.catalog_title === 'Jantar de Cometas (2013)') && r.j.outras === 1, 'a sugestão e as outras do mesmo filme ficam "adicionada"');
r = await call(U, 'Get', 'tAna'); ok(r.j.items.some((x) => x.film === 'Jantar de Cometas (2013)' && x.status === 'adicionada'), 'quem sugeriu vê que o filme entrou no acervo');
const f1 = T.find((x) => x.title === 'Filme 1');
r = await call(A, 'Post', 'tDono', { action: 'recusar', id: f1.id }); ok(r.j.ok && f1.status === 'recusada', 'recusar');
r = await call(A, 'Post', 'tDono', { action: 'reabrir', id: f1.id }); ok(r.j.ok && f1.status === 'nova', 'reabrir');
r = await call(A, 'Post', 'tAna', { action: 'recusar', id: f1.id }); ok(r.s === 403 && f1.status === 'nova', 'só o dono trata sugestões');

// Painel > Grau de Feijão: revisão vira um commit só com o _feijao.js
{
  const GA = await import(F + '/api/admin/feijao.js'), t0 = CATALOG[0][0];
  GH = { calls: [], tree: null, moved: false };
  let g = await call(GA, 'Get', 'tAna'); ok(g.s === 403, 'Grau de Feijão: só o dono vê');
  g = await call(GA, 'Get', 'tDono'); ok(g.j.items.length === CATALOG.length && g.j.items[0].p >= 1, 'Grau de Feijão: lista o acervo com a proposta da IA');
  g = await call(GA, 'Post', 'tDono', { itens: [{ t: t0, n: 9 }] });
  const ft = GH.tree && GH.tree.tree;
  ok(g.s === 200 && g.j.ok && ft.length === 1 && ft[0].path === 'functions/_feijao.js' && ft[0].content.includes(JSON.stringify(t0) + ': [9,9]'), 'Grau de Feijão: salvar publica a nota num commit só do _feijao.js');
}
// o próprio dono inclui um filme
AI = []; GH = { calls: [], tree: null, moved: false };
r = await call(A, 'Post', 'tAna', { action: 'criar', title: 'Outro', year: 2010 }); ok(r.s === 403, 'só o dono inclui filme por conta própria');
r = await call(A, 'Post', 'tDono', { action: 'criar', title: 'Borgman', year: 2013 }); ok(r.s === 409 && r.j.film === 'Borgman (2013)', 'dono: filme que já está no acervo é avisado');
r = await call(A, 'Post', 'tDono', { action: 'criar', title: 'Meu Filme', year: 'x' }); ok(r.s === 400 && r.j.error === 'ano', 'dono: ano obrigatório');
const before = T.length;
r = await call(A, 'Post', 'tDono', { action: 'criar', title: 'Jantar de Cometas 2', year: 2013, onde: 'MUBI' });
const mineRow = T.find((x) => x.id === r.j.id);
ok(r.j.ok && T.length === before + 1 && mineRow.email === 'dono@site.test' && mineRow.card && r.j.card.titulo_br === 'Jantar de Cometas' && AI.length === 2, 'dono: escreve nome e ano, a IA já gera o card e ele fica em Novas');
r = await call(A, 'Get', 'tDono'); ok(r.j.items.find((x) => x.id === mineRow.id).dono, 'painel mostra que foi incluído pelo dono');
r = await call(A, 'Post', 'tDono', { action: 'adicionar', id: mineRow.id, card: { ...card, titulo_br: 'Filme do Dono', original: 'Owner Film', ano: 2011 } });
const catNew = GH.tree.tree.find((x) => x.path === 'functions/_catalog.js').content;
ok(r.j.ok && r.j.film === 'Filme do Dono (2011)' && catNew.includes('"Incluído pela curadoria"') && /curadoria, pelo Painel/.test(GH.commit.message), 'dono: entra no catálogo marcado como inclusão da curadoria');
DBDOWN = true; r = await call(A, 'Post', 'tDono', { action: 'criar', title: 'Sem Tabela', year: 2010 }); ok(r.s === 503 && r.j.error === 'tabela', 'dono: sem a tabela, avisa para rodar o SQL'); DBDOWN = false;

// ---------- telas ----------
const IDX = fs.readFileSync(P + '/index.html', 'utf8'), ADM = fs.readFileSync(P + '/admin.html', 'utf8'), APP = fs.readFileSync(P + '/app.js', 'utf8');
ok(/data-sugerir[\s\S]*Sugira um filme/.test(IDX) && /id="dSug"/.test(IDX) && /id="sgT"/.test(IDX) && /id="sgY"/.test(IDX) && !/id="sgY"[^>]*required/.test(IDX) && /id="sgW"[^>]*required/.test(IDX) && /id="sgO"[^>]*required/.test(IDX) && /Onde você encontrou o filme\?/.test(IDX), 'site: botão "Sugerir um filme" e formulário (nome, por que sugere e onde encontrou obrigatórios; ano opcional)');
ok(/Não está no acervo\? Sugira/.test(APP) && /askLogin\('sugerir'\)/.test(APP), 'busca sem resultado oferece sugerir; sem login pede para entrar');
ok(/href="#sugestoes"/.test(ADM) && /id="sugCard"/.test(ADM) && /Gerar card/.test(ADM) && /Adicionar ao catálogo/.test(ADM) && /drawSug\(\)/.test(ADM), 'Painel: seção Sugestões com Gerar card e Adicionar ao catálogo');
ok(!/id="addFilm"/.test(ADM) && /class="nva" data-addfilm><i>➕<\/i>Adicionar filme/.test(ADM) && /id="afT"/.test(ADM) && /id="afY"/.test(ADM) && /action: 'criar'/.test(ADM) && !/id="afO"/.test(ADM), 'Painel: "Adicionar filme" só no menu e formulário (nome e ano) para incluir por conta própria');
ok(/<nav class="nav" id="nav"/.test(ADM) && (ADM.match(/class="ng" role="tab"/g) || []).length === 10 && (ADM.match(/class="subs" data-m=/g) || []).length === 10 && /data-addfilm/.test(ADM) && /function abrir\(id/.test(ADM) && /location\.hash\.slice\(1\)/.test(ADM), 'Painel: 10 guias temáticas no topo, sub-guias por módulo, uma seção por vez e link direto (#secao) (08/12/2026)');
ok(/Card adicionado!/.test(ADM) && /toast\(`✅ Card adicionado/.test(ADM), 'Painel: aviso "Card adicionado" depois de incluir');
ok(/href="\/" id="backSite"[^>]*>← Voltar ao site/.test(ADM), 'Painel: botão "Voltar ao site"');
ok(/data-addo/.test(ADM) && /Outra plataforma/.test(ADM) && /querySelectorAll\('\.orow'\)/.test(ADM), 'Painel: mais de uma plataforma por filme (＋ Outra plataforma)');
ok(fs.existsSync(ROOT + '/supabase/sugestoes.sql') && /enable row level security/.test(fs.readFileSync(ROOT + '/supabase/sugestoes.sql', 'utf8')), 'SQL da tabela, fechada ao público (RLS)');

fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${pass} ok, ${fail} falharam`); process.exit(fail ? 1 : 0);
