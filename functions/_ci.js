// Classificação indicativa (pedido do André, 08/12/2026): só a BRASILEIRA (Ministério da Justiça / ClassInd).
// Dados em functions/_classind.js. Quem pesquisa são as IAs (ChatGPT, Gemini, Grok) pelo pedido padrão (bloco
// "PCF-IMPORT v1 CLASSIFICACAO", colado em Painel › Importar pesquisa); quem desempata é o dono, no Painel › Classificação.
// Estados: confirmado (2 IAs concordam, ou o dono marcou) · conferir (só 1 IA respondeu ou as IAs discordam) · sem dado.
// Só a confirmada aparece no site. 'NC' = não classificado no Brasil: conta como conferido, mas não mostra selo.
// Decisão do André (08/12/2026): o site mostra SÓ o selo 18 (e o filtro de 18). As outras faixas ficam guardadas para o chat
// responder quem perguntar; o dono só precisa desempatar os casos em que alguma IA disse 18 (ciPendente18).
import CLASSIND from './_classind.js';

// Decisão do André (10/12/2026): o Pipoca com Feijão NÃO mostra nem confere classificação indicativa (muda de país para país
// e seria muito difícil conferir filme a filme). Com CI_ATIVA = false, o site não mostra selo/filtro e o chat não recebe
// a classificação gravada; ele responde com cautela pelo que sabe (veja o texto em functions/api/chat.js).
// Os dados e as ferramentas do Painel continuam guardados, caso um dia a decisão mude.
export const CI_ATIVA = false;
export const CI_VALORES = ['L', '10', '12', '14', '16', '18'];
export const CI_TODOS = [...CI_VALORES, 'NC'];
// 'N18' = o dono conferiu que NÃO é 18 (faixa exata não informada): conta como conferido, sem selo. 'n18' = resposta de uma IA "não é +18".
export const CI_DONO = [...CI_TODOS, 'N18'];
export const CI_NOME = { L: 'Livre', 10: '10 anos', 12: '12 anos', 14: '14 anos', 16: '16 anos', 18: '18 anos', NC: 'Não classificado no Brasil', N18: 'não é 18', n18: 'não é +18' };
export const ciTexto = (c) => (c === 'L' ? 'Livre para todos os públicos' : CI_VALORES.includes(c) ? `Não recomendado para menores de ${c} anos` : '');
export const ciRank = (c) => CI_VALORES.indexOf(c); // L = 0 … 18 = 5; -1 = sem classificação

const sa = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
// Texto da IA -> 'L' | '10' … '18' | 'NC' | '' (incerto: não grava nada)
export function ciNorm(v) {
  const s = sa(v);
  if (!s || /^[?—–-]+$/.test(s)) return '';
  if (/nao (?:encontrad|confirmad|sei|localizad|consegui|foi possivel)|incert|desconhec|sem informac|indeterminad|a confirmar/.test(s)) return '';
  if (/nao (?:foi |esta |e )?classificad|sem classificacao|nao (?:tem|possui|ha) classificacao|nunca (?:foi )?classificad|^n\/?c$|^nc\b/.test(s)) return 'NC';
  const idades = [...new Set([...s.matchAll(/(?:^|[^0-9])(10|12|14|16|18)(?![0-9])/g)].map((m) => m[1]))];
  if (idades.length > 1) return ''; // "14 ou 16": a própria IA não sabe
  if (idades.length === 1) return /\blivre\b/.test(s) ? '' : idades[0];
  if (/\blivre\b|^l$|^al$|^er$|todos os publicos/.test(s)) return 'L';
  return ''; // "R", "PG-13" (classificação de outro país) e qualquer outra coisa: não vale
}

// Situação de um filme
export function ciStatus(t, dados = CLASSIND) {
  const e = dados[t];
  if (!e) return { st: 'sem', c: '', p: {} };
  const c = CI_DONO.includes(e.c) ? e.c : '';
  const p = e.p && typeof e.p === 'object' ? e.p : {};
  if (c) return { st: 'confirmado', c, p, f: e.f || '', at: e.at || '', u: e.u || '' };
  const vals = [...new Set(Object.values(p).filter((v) => CI_TODOS.includes(v)))];
  if (!vals.length && Object.values(p).includes('n18')) return { st: 'sem', c: '', p };
  if (!vals.length) return { st: 'sem', c: '', p };
  return { st: 'conferir', c: '', p, div: vals.length > 1, at: e.at || '', u: e.u || '' };
}
// O que vai para o site: só a confirmada e com idade (NC não tem selo)
export const ciPublico = (t, dados = CLASSIND) => { const s = ciStatus(t, dados); return CI_VALORES.includes(s.c) ? s.c : ''; };
// Selo do site: só 18 confirmado
export const ciSelo = (t, dados = CLASSIND) => (ciPublico(t, dados) === '18' ? '18' : '');
// Dúvida que o dono precisa resolver (no Mapa de disponibilidade): alguma IA disse 18 e não está confirmado
export const ciPendente18 = (t, dados = CLASSIND) => { const e = dados[t]; if (!e || (e.c && CI_DONO.includes(e.c))) return false; return Object.values(e.p || {}).includes('18'); };
// Lista para o dono conferir: { t, p, uma (só uma IA disse e nenhuma outra respondeu), div (texto) }
export function ciParaConferir(titulos, dados = CLASSIND) {
  return titulos.filter((t) => ciPendente18(t, dados)).map((t) => { const p = dados[t].p || {}, ent = Object.entries(p), nao = ent.filter(([, x]) => x !== '18');
    return { t, p, uma: !nao.length && ent.length === 1, div: ent.map(([f, x]) => `${f}: ${x === '18' ? '+18' : 'não é +18'}`).join(' · ') }; });
}
// Texto para o chat: confirmada, ou "não confirmada" com o que as IAs disseram (o chat avisa a incerteza)
export function ciChat(t, dados = CLASSIND) {
  const s = ciStatus(t, dados);
  if (s.st === 'confirmado') return s.c === 'NC' ? 'classificação: não classificado no Brasil' : s.c === 'N18' ? 'classificação: não é 18 (faixa exata não informada)' : 'classificação ' + s.c;
  if (s.st === 'conferir') { const v = [...new Set(Object.values(s.p))].filter((x) => CI_TODOS.includes(x)).sort((a, b) => ciRank(a) - ciRank(b)); return 'classificação NÃO confirmada (fontes: ' + v.map((x) => (x === 'NC' ? 'não classificado' : x)).join(' ou ') + ')'; }
  return '';
}
// Conferido = tem classificação confirmada (inclusive "não classificado no Brasil")
export const ciConferido = (t, dados = CLASSIND) => ciStatus(t, dados).st === 'confirmado';

export function ciResumo(titulos, dados = CLASSIND) {
  const r = { total: titulos.length, confirmados: 0, noSite: 0, nc: 0, conferir: 0, conferir18: 0, divergentes: 0, sem: 0, porValor: Object.fromEntries(CI_TODOS.map((v) => [v, 0])) };
  for (const t of titulos) {
    const s = ciStatus(t, dados);
    if (s.st === 'confirmado') { r.confirmados++; r.porValor[s.c] = (r.porValor[s.c] || 0) + 1; if (s.c === 'NC' || s.c === 'N18') r.nc++; else r.noSite++; }
    else if (s.st === 'conferir') { r.conferir++; if (s.div) r.divergentes++; if (Object.values(s.p).includes('18')) r.conferir18++; }
    else r.sem++;
  }
  return r;
}

// ---------- importação (blocos "PCF-IMPORT v1 CLASSIFICACAO") ----------
// linhas: [{ fonte, titulo, valorT, ref, data }] · achar(titulo) -> título do acervo ou null · atual = conteúdo de _classind.js
// Devolve uma linha por filme: { titulo, acervo, st, c, respostas: { fonte: valor }, div?, ref }
//   ok = vai confirmar · conferir = grava as respostas para o dono desempatar · mantido = já confirmado igual
//   dono = o dono já decidiu (a IA não muda) · incerto = nenhuma resposta firme (não grava) · fora = não está no acervo
export function combinarClasse(linhas, { achar, atual = CLASSIND } = {}) {
  const por = new Map(), out = [];
  for (const l of linhas) {
    const t = achar(l.titulo);
    if (!t) { out.push({ titulo: l.titulo, acervo: null, st: 'fora', respostas: {} }); continue; }
    if (!por.has(t)) por.set(t, { titulo: l.titulo, acervo: t, respostas: {}, ref: '' });
    // l.so18: veio da última coluna do pedido de "onde assistir" ("+18" ou em branco). Em branco = essa IA diz que NÃO é 18.
    const g = por.get(t), v0 = ciNorm(l.valorT), v = l.so18 ? (v0 === '18' ? '18' : 'n18') : v0;
    if (v) { g.respostas[l.fonte] = v; if (l.ref && !g.ref) g.ref = String(l.ref).slice(0, 160); }
  }
  for (const g of por.values()) {
    const a = ciStatus(g.acervo, atual), fontes = Object.keys(g.respostas), vals = [...new Set(Object.values(g.respostas))];
    const base = { titulo: g.titulo, acervo: g.acervo, respostas: g.respostas, ref: g.ref };
    if (!fontes.length) { out.push({ ...base, st: 'incerto' }); continue; }
    if (a.st === 'confirmado' && a.f === 'dono') { out.push({ ...base, st: 'dono', c: a.c }); continue; }
    // +18 (André, 08/12/2026): duas IAs dizendo 18 = confirmado (selo). Uma só, ou uma diz 18 e a outra não =
    // vai para o dono conferir no Mapa de disponibilidade (VOD), marcado como "classificação".
    const sim = fontes.filter((f) => g.respostas[f] === '18'), nao = fontes.filter((f) => g.respostas[f] !== '18');
    const anteriores = Object.entries(a.p || {}).filter(([f]) => !fontes.includes(f));
    const simAnt = anteriores.filter(([, x]) => x === '18'), naoAnt = anteriores.filter(([, x]) => x !== '18');
    const nome = (x) => (x === '18' ? '+18' : x === 'n18' ? 'não é +18' : CI_NOME[x] || x);
    if (sim.length) {
      if (a.st === 'confirmado' && a.c === '18') { out.push({ ...base, st: 'mantido', c: '18', so18: true }); continue; }
      if (nao.length || (sim.length === 1 && naoAnt.length && !simAnt.length)) { out.push({ ...base, st: 'conferir', so18: true, div: [...anteriores, ...fontes.map((f) => [f, g.respostas[f]])].map(([f, x]) => `${f}: ${nome(x)}`).join(' · ') }); continue; }
      if (sim.length >= 2 || simAnt.length) { out.push({ ...base, st: 'ok', c: '18', so18: true, junto: simAnt.map(([f]) => f) }); continue; }
      out.push({ ...base, st: 'conferir', so18: true, uma: true }); continue;
    }
    if (a.st === 'confirmado' && a.c === '18' && a.f !== 'dono') { out.push({ ...base, st: 'conferir', so18: true, div: `já registrado: +18 (${a.f}) · agora: ${fontes.map((f) => f + ': ' + nome(g.respostas[f])).join(' · ')}` }); continue; }
    if (!vals.some((x) => x !== 'n18')) { out.push({ ...base, st: 'nao18' }); continue; } // todas dizem "não é +18": nada a gravar
    if (vals.includes('n18')) { out.push({ ...base, st: 'incerto' }); continue; } // mistura de "não é +18" com faixa: sem conclusão
    if (vals.length > 1) { out.push({ ...base, st: 'conferir', div: fontes.map((f) => `${f}: ${CI_NOME[g.respostas[f]]}`).join(' · ') }); continue; }
    const v = vals[0];
    if (a.st === 'confirmado') {
      if (a.c === v) { out.push({ ...base, st: 'mantido', c: v }); continue; }
      out.push({ ...base, st: 'conferir', div: `já registrado: ${CI_NOME[a.c]} (${a.f}) · agora: ${CI_NOME[v]} (${fontes.join(' + ')})` }); continue;
    }
    if (fontes.length >= 2) { out.push({ ...base, st: 'ok', c: v }); continue; }
    // uma fonte só: confirma se uma resposta ANTERIOR de outra fonte disser o mesmo
    const outras = Object.entries(a.p || {}).filter(([f]) => f !== fontes[0]);
    const iguais = outras.filter(([, x]) => x === v), dif = outras.filter(([, x]) => x !== v);
    if (dif.length) { out.push({ ...base, st: 'conferir', div: [...outras, [fontes[0], v]].map(([f, x]) => `${f}: ${CI_NOME[x]}`).join(' · ') }); continue; }
    if (iguais.length) { out.push({ ...base, st: 'ok', c: v, junto: iguais.map(([f]) => f) }); continue; }
    out.push({ ...base, st: 'conferir', uma: true });
  }
  return out;
}

// ---------- arquivo _classind.js (lido e gravado pelo Painel, via commit no GitHub) ----------
const CAB = '// Classificação indicativa BRASILEIRA de cada filme (Ministério da Justiça / ClassInd). Regras e estados: functions/_ci.js.\n'
  + "// \"Título (ano)\": { c: 'L'|'10'|'12'|'14'|'16'|'18'|'NC' (confirmada; '' = ainda não), p: { ChatGPT: '14', Gemini: '16' } (respostas das IAs),\n"
  + "//   f: 'ChatGPT + Gemini' | 'dono' (quem confirmou), at: 'AAAA-MM-DD', u: 'fonte citada' }\n"
  + "// Só a confirmada aparece no site ('NC' = não classificado no Brasil: conta como conferido, mas não mostra selo).\n"
  + '// Gravado pelo Painel de Controle (Catálogo › Classificação e Importar pesquisa), por commit no GitHub.\n';
export function lerClassind(text) {
  const s = String(text || ''); if (!s.trim()) return {};
  const a = s.indexOf('export default {'); if (a < 0) throw new Error('formato inesperado em _classind.js');
  const body = s.slice(s.indexOf('{', a), s.lastIndexOf('}') + 1).trim();
  return body.replace(/\s/g, '') === '{}' ? {} : JSON.parse(body);
}
const limpa = (e) => { const o = {}; if (e.c) o.c = e.c; if (e.p && Object.keys(e.p).length) o.p = e.p; for (const k of ['f', 'at', 'u']) if (e[k]) o[k] = e[k]; return o; };
export function escreverClassind(obj) {
  const ents = Object.entries(obj).map(([t, e]) => [t, limpa(e)]).filter(([, e]) => e.c || e.p).sort((x, y) => x[0].localeCompare(y[0], 'pt'));
  return CAB + 'export default {\n' + ents.map(([t, e]) => '  ' + JSON.stringify(t) + ': ' + JSON.stringify(e)).join(',\n') + (ents.length ? '\n' : '') + '};\n';
}
// Grava o resultado da importação (linhas 'ok' e 'conferir' de combinarClasse)
export function aplicarClasse(text, linhas, hoje) {
  const obj = lerClassind(text); let n = 0;
  for (const l of linhas) {
    if (!l.acervo || !['ok', 'conferir', 'nao18'].includes(l.st)) continue;
    const e = obj[l.acervo] || {};
    if (e.f === 'dono' && e.c) continue;
    e.p = { ...(e.p || {}), ...l.respostas };
    if (l.st === 'ok') { e.c = l.c; e.f = [...new Set([...(l.junto || []), ...Object.keys(l.respostas)])].join(' + '); }
    else if (l.st === 'conferir') { delete e.c; delete e.f; }
    // 'nao18': só guarda as respostas (para comparar com outra IA depois); não mexe em classificação já confirmada
    e.at = hoje; if (l.ref) e.u = l.ref;
    obj[l.acervo] = e; n++;
  }
  return { text: escreverClassind(obj), n };
}
// Decisão do dono no Painel: [{ t, c }] (c = 'L'…'18' ou 'NC'; '' = apaga a confirmação e volta a "conferir"/"sem dado")
export function aplicarRevisaoCi(text, itens, validos, hoje) {
  const obj = lerClassind(text); let n = 0;
  for (const it of itens || []) {
    const t = String(it && it.t || ''), c = String(it && it.c || '');
    if (!validos.has(t) || !(c === '' || CI_DONO.includes(c))) continue;
    const e = obj[t] || {};
    if (c) { if (e.c === c && e.f === 'dono') continue; e.c = c; e.f = 'dono'; e.at = hoje; }
    else { if (!e.c) continue; delete e.c; delete e.f; }
    obj[t] = e; n++;
  }
  return { text: escreverClassind(obj), n };
}

// ---------- lista simples de filmes 18+ (colada pelo dono no Painel: um filme por linha, com ou sem ano) ----------
const nn = (x) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function acharLista(texto, cat) {
  const base = (t) => String(t).replace(/\s*\(\d{4}\)\s*$/, '');
  const idx = cat.map((d) => ({ t: d[0], b: nn(base(d[0])), o: nn(d[10] || ''), y: d[4] || +((/\((\d{4})\)\s*$/.exec(d[0]) || [])[1]) || null }));
  const ok = [], fora = [], vistos = new Set();
  for (let raw of String(texto || '').replace(/\r/g, '').split('\n')) {
    let l = raw.replace(/^\s*(?:[-*•]|\d+[.)-])\s*/, '').replace(/\*\*/g, '').replace(/`/g, '').trim();
    if (!l || /^(?:pcf-import|fim\.?$|t[ií]tulo)/i.test(l)) continue;
    l = l.split('|')[0].split(/\s+[—–]\s+|\s+-\s+/)[0].trim();
    const ym = /\((\d{4})\)|\b(19\d\d|20\d\d)\b/.exec(l), y = ym ? +(ym[1] || ym[2]) : null;
    const tt = nn(l.replace(/\(.*?\)/g, '').replace(/\b(19\d\d|20\d\d)\b/, ''));
    if (!tt) continue;
    let c = idx.filter((x) => (x.b === tt || x.o === tt) && (!y || !x.y || Math.abs(x.y - y) <= 1));
    if (c.length > 1 && y) c = c.filter((x) => x.y === y);
    if (c.length === 1) { if (!vistos.has(c[0].t)) { vistos.add(c[0].t); ok.push({ linha: raw.trim(), t: c[0].t }); } }
    else fora.push(raw.trim());
  }
  return { ok, fora };
}

// ---------- pedido padrão para as IAs (o Painel monta com os próximos títulos sem classificação) ----------
export const tituloPedido = (d) => (/\(\d{4}\)\s*$/.test(d[0]) || !d[4] ? d[0] : `${d[0]} (${d[4]})`);
export function pedidoClasse(titulos) {
  return `Você é pesquisador do Pipoca com Feijão. Para cada filme da lista abaixo, informe a CLASSIFICAÇÃO INDICATIVA BRASILEIRA (a do Ministério da Justiça, conhecida como ClassInd): L (livre), 10, 12, 14, 16 ou 18.

Regras:
1. Só vale a classificação do Brasil. Nunca converta a de outro país (EUA: G, PG, PG-13, R, NC-17; Reino Unido; etc.) e nunca deduza pelo conteúdo do filme.
2. Fontes aceitas: a consulta pública da Classificação Indicativa do Ministério da Justiça, o Diário Oficial da União, a página do filme numa plataforma brasileira (Netflix, Prime Video, Globoplay, MUBI, Looke…) ou o material da distribuidora no Brasil. Diga qual fonte usou.
3. Se o filme nunca foi classificado no Brasil, escreva "não classificado". Se não conseguir confirmar, escreva "não confirmado". Nunca invente.
4. Se fontes brasileiras discordarem (ex.: cinema 14, plataforma 16), escreva a mais recente e cite as duas na coluna da fonte.
5. Série: a classificação da série (ou da 1ª temporada).
6. Se a lista tiver mais de 30 filmes, responda em grupos de 30: mande só os 30 primeiros num bloco completo (PCF-IMPORT … FIM) e espere eu escrever "continue" para mandar os 30 seguintes, até acabar.

${titulos.length ? `Lista de filmes:
${titulos.join('\n')}` : `A lista de filmes vem no fim deste pedido (ou na minha próxima mensagem), um filme por linha, como "Título (ano)".`}

Responda APENAS com o bloco abaixo, um filme por linha, campos separados por " | ", sem texto antes ou depois. Repita o título exatamente como veio na lista:

PCF-IMPORT v1 CLASSIFICACAO
TÍTULO (ANO) | CLASSIFICAÇÃO (L, 10, 12, 14, 16, 18, "não classificado" ou "não confirmado") | FONTE (ex.: "ClassInd", "Netflix Brasil", "DOU 2019") | DATA DA CONFERÊNCIA (AAAA-MM-DD)
FIM`;
}
