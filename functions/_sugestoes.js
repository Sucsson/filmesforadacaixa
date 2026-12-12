// "Sugerir um filme": quem está logado sugere (nome, ano e, se souber, onde assistir).
// O dono vê as sugestões no Painel, gera o card com a IA (identifica o filme e escreve premissa e sentimento),
// revisa e, com um botão, o filme entra no catálogo: o servidor grava um commit no GitHub e o Cloudflare publica sozinho.
import CATALOG from './_catalog.js';
import { PLATAFORMAS, TIPOS } from './_vod.js';
import { incluirProposta, grauDe } from './_grau.js';

export const SUG = {
  LIMITE_DIA: 5,            // sugestões por pessoa a cada 24 h
  REPO: 'Sucsson/pipocacomfeijao', // renomeado em 08/12/2026 (antes Sucsson/filmesforadacaixa; o GitHub redireciona o nome antigo)
  BRANCH: 'main',
  CUR_FILE: 'curadoria/cur_sugestoes.py', // lote de curadoria das sugestões (curadoria/build.py lê todos os cur*.py)
};
export const PREM = { E: 'E se…?', T: 'Tempo fora de ordem', R: 'Realidades alternativas', A: 'Amores incomuns', I: 'Jogos de identidade', X: 'O impossível acontece', S: 'Experimentos psicológicos', D: 'Destinos improváveis', M: 'Mundos imaginários' };
export const EXP = { r: 'dar boas risadas', a: 'se apaixonar', i: 'sair inspirado', p: 'pensar na vida', n: 'dar um nó na cabeça', s: 'viver reviravoltas insanas', g: 'roer as unhas', d: 'não dormir à noite', e: 'se emocionar', v: 'viajar sem sair do lugar', b: 'ficar de boca aberta', c: 'ver abraçado' };
export const GENEROS = ['Comédia', 'Drama', 'Ficção científica', 'Terror', 'Suspense', 'Fantasia', 'Animação', 'Romance', 'Ação', 'Mistério', 'Musical', 'Policial', 'Aventura', 'Experimental', 'Documentário', 'Faroeste', 'Curta', 'Série'];

const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const nrm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const baseT = (t) => String(t || '').replace(/\s*\([^)]*\)\s*$/, '');

// Pedido de quem sugere: nome (obrigatório), ano (obrigatório) e onde assistir (opcional).
// opt.publico (sugestão de usuário, 08/12/2026): ano opcional e "por que sugere" obrigatório. Sem opt (Painel do dono): ano obrigatório.
export function validarSugestao(b, now = Date.now(), opt = {}) {
  const title = clean(b && b.title, 120), onde = clean(b && b.onde, 160);
  const ys = String(b && b.year != null ? b.year : '').trim(), year = ys ? Number(ys) : null;
  const max = new Date(now).getUTCFullYear() + 1;
  if (title.length < 2) return { error: 'titulo' };
  if (year === null ? !opt.publico : (!Number.isInteger(year) || year < 1888 || year > max)) return { error: 'ano' };
  // Por que sugere (obrigatório para o usuário) e o Grau de feijão que a pessoa daria (opcional; fica só no Painel).
  const motivo = clean(b && b.motivo, 400), g = Number(b && b.grau);
  if (opt.publico && motivo.length < 3) return { error: 'motivo' };
  // 10/12/2026 (André): quem sugere precisa dizer onde encontrou o filme
  if (opt.publico && onde.length < 2) return { error: 'onde' };
  const grau = Number.isInteger(g) && g >= 1 && g <= 10 ? g : null;
  return { title, year, onde, motivo, grau };
}

// O filme já está no acervo? Compara o nome (em português ou original) e o ano (aceita 1 ano de diferença).
export function noCatalogo(title, year, cat = CATALOG) {
  const k = nrm(title); if (!k) return null;
  for (const d of cat) {
    const names = [baseT(d[0]), d[10] || ''].map(nrm).filter(Boolean);
    if (names.includes(k) && (!year || !d[4] || Math.abs(Number(d[4]) - Number(year)) <= 1)) return d[0];
  }
  return null;
}

// ---------- card gerado pela IA ----------
export const CARD_PROMPT = `Você é o curador do Pipoca com Feijão, um acervo de filmes que fogem do óbvio.
O nome é a piada: pipoca com sal todo mundo conhece; o "feijão" é o ingrediente inesperado. Um filme "tem feijão" quando a PREMISSA é inusitada:
uma ideia extraordinária, uma história improvável, uma regra de mundo estranha, algo que desperta a curiosidade ("E se…?").
Não basta ser bom, cult, premiado, independente ou estrangeiro. Drama realista comum, biografia convencional, comédia romântica padrão,
ação genérica ou terror de fórmula NÃO têm feijão, por melhores que sejam.

Um assinante sugeriu um filme. Pesquise na web para identificar exatamente qual é (nome, ano, país, duração, título no Brasil) e escreva o card.
Se houver mais de um filme possível, escolha o que bate com o ano e explique a dúvida em "duvida". Se não achar, "encontrado": false.
Nunca invente dados: o que não confirmar, deixe null. Sinopse e textos sem spoiler, em português do Brasil, frases curtas e diretas.

Responda SÓ com um objeto JSON, sem texto antes ou depois:
{
 "encontrado": true,
 "duvida": "" ,
 "titulo_br": "título usado no Brasil (se não houver, o original)",
 "original": "título original",
 "ano": 2013,
 "pais": "Países de produção separados por vírgula, em português, escritos como no acervo: EUA (nunca 'Estados Unidos'), Reino Unido, Coreia do Sul, Holanda, Tchéquia… (ex.: Holanda, Bélgica)",
 "duracao": 113,
 "generos": "1 a 3 destes, separados por vírgula: ${GENEROS.join(', ')}",
 "imdb": 6.8,
 "sinopse": "1 frase de até 200 caracteres que apresenta a premissa, no estilo: 'Pais mantêm os três filhos adultos presos em casa, ensinando palavras com significados trocados e mentiras sobre o mundo lá fora.'",
 "premissas": "1 ou 2 letras, a principal primeiro, escolhidas pelo CONTEXTO do filme (do que ele trata de verdade), nunca por uma palavra solta da sinopse; só use E (e se…?) quando o filme inteiro nasce de uma hipótese improvável; segunda letra só se for tão central quanto a primeira: ${Object.entries(PREM).map(([k, v]) => k + ' ' + v).join(' · ')}",
 "experiencias": "1 a 3 letras, a mais forte primeiro, o estado em que a pessoa quer ficar ao ver o filme (c ver abraçado só para filme bom de ver a dois, aconchegante): ${Object.entries(EXP).map(([k, v]) => k + ' ' + v).join(' · ')}",
 "etiqueta": "Por que leva feijão, em 2 a 5 palavras (ex.: 'Proibido ficar solteiro', 'Portal para outra cabeça')",
 "pergunta": "Um dilema 'E se…?' para quem lê, 1 frase (ex.: 'Você escolheria alguém só para não ser punido por estar sozinho?')",
 "premissa": "A sacada do filme em 1 ou 2 frases, sem spoiler (ex.: 'Pega as regras não ditas dos aplicativos e da pressão para casar e transforma tudo em lei, com a cara mais séria do mundo.')",
 "feijao": { "tem": true, "nota": 8, "motivo": "1 ou 2 frases: por que tem (ou não tem) feijão" }
}
"duracao": minutos (null para série). "imdb": nota do IMDb com 1 casa decimal, ou null se não confirmar. "feijao.nota": 0 a 10, o quanto a premissa foge do óbvio.`;

// Países escritos como no acervo (o filtro de país e de continente depende disso).
const PAIS = { 'estados unidos': 'EUA', 'estados unidos da america': 'EUA', 'usa': 'EUA', 'us': 'EUA', 'eua': 'EUA', 'reino unido': 'Reino Unido', 'inglaterra': 'Reino Unido', 'uk': 'Reino Unido', 'coreia': 'Coreia do Sul', 'coreia do sul': 'Coreia do Sul', 'republica tcheca': 'Tchéquia', 'tchequia': 'Tchéquia', 'paises baixos': 'Holanda', 'holanda': 'Holanda' };
export const paises = (s) => [...new Set(String(s || '').split(/\s*[,/;]\s*|\s+e\s+/).map((x) => x.trim()).filter(Boolean).map((x) => PAIS[nrm(x)] || x))].join(', ');
const letters = (s, ok, max) => [...new Set([...String(s || '')].filter((c) => ok[c]))].slice(0, max).join('');
// Confere e normaliza o card (vem da IA ou da edição do dono no Painel). Devolve { card } ou { error }.
export function normalizarCard(c, now = Date.now()) {
  if (!c || typeof c !== 'object') return { error: 'card' };
  const ano = Number(c.ano), max = new Date(now).getUTCFullYear() + 1;
  const titulo = clean(c.titulo_br || c.original, 120), original = clean(c.original || c.titulo_br, 120);
  if (!titulo) return { error: 'titulo' };
  if (!Number.isInteger(ano) || ano < 1888 || ano > max) return { error: 'ano' };
  const gen = String(c.generos || '').split(/\s*,\s*/).map((g) => GENEROS.find((x) => nrm(x) === nrm(g))).filter(Boolean);
  const dur = c.duracao == null || c.duracao === '' ? null : Math.round(Number(c.duracao));
  const imdb = c.imdb == null || c.imdb === '' ? null : Math.round(Number(String(c.imdb).replace(',', '.')) * 10) / 10;
  const card = {
    titulo_br: titulo, original, ano,
    pais: paises(clean(c.pais, 80)) || 'Não identificado',
    duracao: Number.isFinite(dur) && dur > 0 && dur < 1000 ? dur : null,
    generos: [...new Set(gen)].slice(0, 3).join(', ') || 'Indefinido',
    imdb: Number.isFinite(imdb) && imdb > 0 && imdb <= 10 ? imdb : null,
    sinopse: clean(c.sinopse, 260),
    premissas: letters(c.premissas, PREM, 2) || 'E',
    experiencias: letters(c.experiencias, EXP, 3) || 'b',
    etiqueta: clean(c.etiqueta, 60),
    pergunta: clean(c.pergunta, 220),
    premissa: clean(c.premissa, 400),
    feijao: { tem: !!(c.feijao && c.feijao.tem), nota: Math.max(0, Math.min(10, Math.round(Number(c.feijao && c.feijao.nota) || 0))), motivo: clean(c.feijao && c.feijao.motivo, 300) },
    duvida: clean(c.duvida, 300),
  };
  if (!card.sinopse) return { error: 'sinopse' };
  return { card };
}
// Título como aparece no catálogo: "Título no Brasil (ano)".
export const tituloCatalogo = (card) => `${card.titulo_br} (${card.ano})`;

// Lê o JSON da resposta da IA (pode vir com texto em volta ou em bloco de código).
export function lerJSON(text) {
  const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
}

// Chama a IA (com pesquisa na web) e devolve o card normalizado.
// Devolve também `uso` (tokens e buscas na web somados), para o Painel mostrar o custo dos cards (evento sugestao_ia).
export async function gerarCard(env, sug, fetchFn = fetch) {
  const uso = { m: env.CARD_MODEL || 'claude-sonnet-5-5', i: 0, o: 0, cr: 0, cw: 0, ws: 0 };
  const r = await gerarCard0(env, sug, fetchFn, uso);
  return { ...r, uso };
}
async function gerarCard0(env, sug, fetchFn, uso) {
  const ask = `Sugestão: "${sug.title}"${sug.year ? ` (${sug.year})` : ' (ano não informado)'}.${sug.onde ? ` Quem sugeriu disse que dá para assistir em: ${sug.onde}.` : ''}`;
  let messages = [{ role: 'user', content: ask }], text = '';
  for (let i = 0; i < 3; i++) {
    const r = await fetchFn('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: env.CARD_MODEL || 'claude-sonnet-5-5', max_tokens: 2000, system: CARD_PROMPT, messages,
        tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4 }],
      }),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) throw new Error('ia ' + r.status + ' ' + JSON.stringify(j && j.error || '').slice(0, 160));
    { const u = j.usage || {}; uso.i += u.input_tokens || 0; uso.o += u.output_tokens || 0; uso.cr += u.cache_read_input_tokens || 0; uso.cw += u.cache_creation_input_tokens || 0; uso.ws += (u.server_tool_use && u.server_tool_use.web_search_requests) || 0; }
    text += (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    if (j.stop_reason !== 'pause_turn') break;
    messages = [...messages, { role: 'assistant', content: j.content }];
  }
  const raw = lerJSON(text);
  if (!raw) throw new Error('a IA não devolveu o card');
  if (raw.encontrado === false) return { naoAchou: true, duvida: clean(raw.duvida, 300) };
  return normalizarCard(raw);
}

// ---------- inclusão no catálogo (edição dos arquivos) ----------
const pj = (v) => JSON.stringify(v); // mesmo formato do Python (json.dumps, ensure_ascii=False)
const pyRow = (a) => '[' + a.map(pj).join(', ') + ']';

// Lista de plataformas conferidas pelo dono: aceita { s, t } ou [{ s, t }, …]; tira repetições. Devolve null se alguma for inválida.
export function listaOnde(onde) {
  const L = (Array.isArray(onde) ? onde : onde ? [onde] : []).filter((o) => o && o.s).map((o) => ({ s: String(o.s), t: String(o.t || 'assinatura') }));
  if (L.some((o) => !PLATAFORMAS.includes(o.s) || !TIPOS.includes(o.t))) return null;
  const seen = new Set(); return L.filter((o) => { const k = o.s + '|' + o.t; if (seen.has(k)) return false; seen.add(k); return true; });
}
// 11/12/2026 (André): "Disponível em outros países" da inclusão: [{ s: 'Netflix', pais: 'Portugal' }] -> { Portugal: [{ s, src }] }.
export function listaFora(fora, src = '') {
  const out = {};
  for (const f of (Array.isArray(fora) ? fora : []).slice(0, 12)) {
    const s = String((f && f.s) || '').replace(/[<>"]/g, '').trim().slice(0, 60), pais = String((f && f.pais) || '').replace(/[<>"]/g, '').trim().slice(0, 30);
    if (!s || !pais) continue;
    out[pais] = out[pais] || []; if (!out[pais].some((x) => x.s === s)) out[pais].push({ s, ...(src ? { src } : {}) });
  }
  return out;
}
// Recebe o texto atual de cada arquivo e devolve os novos textos. "onde" (opcional): plataformas conferidas pelo dono ({ s, t } ou lista).
export function incluirNosArquivos(files, card, { date, onde, fora = [], by = 'sugestão de assinante', grau = 0 } = {}) {
  const t = tituloCatalogo(card);
  const m = /^export default (\[[\s\S]*\]);\s*$/.exec(files.catalog || '');
  if (!m) throw new Error('formato inesperado em _catalog.js');
  const cat = JSON.parse(m[1]);
  if (cat.some((d) => d[0] === t)) throw new Error('já existe no catálogo: ' + t);
  const idx = cat.length;
  const row = [t, 'x', 0, by === 'curadoria' ? 'Incluído pela curadoria' : 'Sugestão de assinante', card.ano, card.pais, '', card.sinopse, card.generos, card.imdb, card.original, card.duracao];
  const out = {};
  out.catalog = files.catalog.replace(/\]\s*\]\s*;\s*$/, '], ' + pyRow(row) + '];\n');
  // curadoria: o lote das sugestões (fonte da verdade para curadoria/build.py) e o _curadoria.js já gerado
  const tup = `(${idx},${pj(card.premissas)},${pj(card.experiencias)},${pj(card.etiqueta)},${pj(card.pergunta)},${pj(card.premissa)}),`;
  const cur = files.cur || '# Curadoria dos filmes sugeridos pelos assinantes (gravado pelo Painel de Controle).\n# (índice, premissas, experiências, etiqueta, dilema "E se…?", "a sacada")\nL = [\n]\n';
  if (!/\n\]\s*$/.test(cur)) throw new Error('formato inesperado em ' + SUG.CUR_FILE);
  out.cur = cur.replace(/\n\]\s*$/, '\n' + tup + '\n]\n');
  if (!/\}\s*;\s*$/.test(files.curadoria || '')) throw new Error('formato inesperado em _curadoria.js');
  out.curadoria = files.curadoria.replace(/\}\s*;\s*$/, ', ' + pj(t) + ': ' + pyRow([card.experiencias, card.premissas, card.etiqueta, card.pergunta, card.premissa]) + '};\n');
  if (!/\n\};?\s*$/.test(files.inclusao || '')) throw new Error('formato inesperado em _inclusao.js');
  out.inclusao = files.inclusao.replace(/\n\};?\s*$/, `\n  ${pj(t)}: ${pj(date)},\n};\n`);
  // Grau de feijão: o que o dono conferiu no card sai publicado; a proposta é a nota da IA.
  if (files.feijao != null) out.feijao = incluirProposta(files.feijao, t, card.feijao && card.feijao.nota, grauDe(grau));
  const L = listaOnde(onde);
  if (!L) throw new Error('plataforma ou tipo inválido');
  const src = 'conferido pelo dono (' + (by === 'curadoria' ? 'inclusão pelo Painel' : by) + ')';
  const ex = listaFora(fora, src);
  if (L.length || Object.keys(ex).length) {
    if (!/\n\};?\s*$/.test(files.onde || '')) throw new Error('formato inesperado em _onde.js');
    const e = { at: date, br: L.map((o) => ({ s: o.s, t: o.t, src })), ...(Object.keys(ex).length ? { ex } : {}) };
    out.onde = files.onde.replace(/\s*\n\};?\s*$/, `,\n  ${pj(t)}: ${JSON.stringify(e)}\n};\n`);
  }
  return { out, title: t, idx };
}

// ---------- GitHub: um commit com todos os arquivos ----------
export const PATHS = { feijao: 'functions/_feijao.js', catalog: 'functions/_catalog.js', curadoria: 'functions/_curadoria.js', inclusao: 'functions/_inclusao.js', onde: 'functions/_onde.js', nomes: 'public/nomes-br.json', classind: 'functions/_classind.js', cur: SUG.CUR_FILE };
// only = quais arquivos ler (ex.: ['onde']); sem only, lê todos. Leituras em paralelo.
// Se outra gravação publicou no meio (ref mudou), refaz com a versão nova (até 3 vezes).
export async function commitGitHub(env, mutate, message, fetchFn = fetch, only = null) {
  const repo = env.GITHUB_REPO || SUG.REPO, br = env.GITHUB_BRANCH || SUG.BRANCH;
  const gh = async (path, init = {}, raw = false) => {
    const r = await fetchFn(`https://api.github.com/repos/${repo}${path}`, {
      ...init,
      headers: { authorization: 'Bearer ' + env.GITHUB_TOKEN, accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'pipoca-com-feijao-painel', ...(init.body ? { 'content-type': 'application/json' } : {}) },
    });
    if (raw && r.status === 404) return null;
    const txt = await r.text();
    if (!r.ok) throw new Error(`github ${r.status} ${path.split('?')[0]}: ${txt.slice(0, 160)}`);
    return raw ? txt : JSON.parse(txt);
  };
  const keys = only ? Object.keys(PATHS).filter((k) => only.includes(k)) : Object.keys(PATHS);
  for (let tent = 1; ; tent++) {
    const ref = await gh(`/git/ref/heads/${br}`), head = ref.object.sha;
    const [commit, ...conteudos] = await Promise.all([gh(`/git/commits/${head}`), ...keys.map((k) => gh(`/contents/${PATHS[k]}?ref=${head}`, {}, true))]);
    const files = Object.fromEntries(keys.map((k, i) => [k, conteudos[i]]));
    const res = mutate(files);
    const tree = await gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: commit.tree.sha, tree: Object.entries(res.out).map(([k, content]) => ({ path: PATHS[k], mode: '100644', type: 'blob', content })) }) });
    const nc = await gh('/git/commits', { method: 'POST', body: JSON.stringify({ message, tree: tree.sha, parents: [head] }) });
    try { await gh(`/git/refs/heads/${br}`, { method: 'PATCH', body: JSON.stringify({ sha: nc.sha }) }); } // sem "force"
    catch (e) { if (tent < 3 && /github 422/.test(String(e.message))) continue; throw e; }
    return { ...res, sha: nc.sha };
  }
}
