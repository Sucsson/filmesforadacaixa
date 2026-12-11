// Trilha "Sétima Arte": 7 perguntas que escolhem a 1ª indicação grátis.
// As respostas chegam como 7 letras, uma por pergunta, na ordem abaixo. Os textos das perguntas ficam em public/app.js.
// A escolha é feita só aqui no servidor (o navegador não decide o filme) e não usa IA (sem custo).
import CATALOG from './_catalog.js';
import CUR from './_curadoria.js';
import FICHAS from './_fichas.js';
import { PESADO } from './_pesado.js';
import { grauPublico } from './_grau.js';
import { vodPublic } from './_vod.js';

export const Q = [
  'rebpag',     // 1. sensação (até 2): r rir · e se emocionar · b boca aberta · p pensar na vida · a se apaixonar · g ficar intrigado
  'ETRMIXS*',   // 2. tipo de ideia (premissas do catálogo) · * me surpreenda
  'cex',        // 3. quanto feijão (convencional × experimental, pelo Grau de Feijão): c pouco · e na medida · x muito
  'tvlhon',     // 4. o que evitar (várias): t sustos e terror · v violência pesada · l ritmo lento · h animação · o antes de 1970 · n topo tudo
  'cmnx',       // 5. época: c antes de 2000 · m 2000–2015 · n 2016 em diante · x tanto faz
  'buox',       // 6. de onde: b Brasil e América Latina · u EUA · o outros países · x tanto faz
  'cml',        // 7. tempo: c até 1h30 · m até 2h · l sem pressa
];
// 11/12/2026 (briefing do funil): a pergunta 4 era "com quem vai assistir" (s sozinho · d a dois · a amigos · f família).
// Respostas antigas (7 letras, 4ª em sdaf) continuam valendo: "em família" vira evitar sustos e violência; as outras, "topo tudo".
// A pergunta 3 era "Quanta tensão você topa hoje?" (l leve · m um pouco · f pode pegar pesado): vira "na medida";
// "leve" passa a evitar sustos e terror (a tensão agora fica na pergunta 4).
export const MULTI = { 0: 2, 3: 5 }; // perguntas com mais de uma resposta: posição -> máximo
const LEGADO4 = { s: 'n', d: 'n', a: 'n', f: 'tv' };
function legado3(parts) {
  if (!'lmf'.includes(parts[2])) return parts;
  const leve = parts[2] === 'l'; parts[2] = 'e';
  if (leve && !parts[3].includes('t')) parts[3] = parts[3] === 'n' ? 't' : parts[3] + 't';
  return parts;
}
// Aceita "re-T-l-tv-c-x-m" (uma parte por pergunta) ou as 7 letras antigas. Devolve 7 partes (letras em ordem fixa) ou null.
export function validAnswers(a) {
  const s = String(a || '');
  let parts;
  if (s.includes('-')) parts = s.split('-');
  else if (s.length === 7) parts = [...s].map((ch, i) => (i === 3 && LEGADO4[ch] ? LEGADO4[ch] : ch));
  else return null;
  if (parts.length !== 7) return null;
  if (parts[3] && parts[2]) legado3(parts);
  for (let i = 0; i < 7; i++) {
    const p = parts[i], max = MULTI[i] || 1;
    if (!p || p.length > max || new Set(p).size !== p.length || ![...p].every((ch) => Q[i].includes(ch))) return null;
    if (i === 3 && p.includes('n') && p.length > 1) return null; // "topo tudo" não combina com outras
    parts[i] = [...p].sort((x, y) => Q[i].indexOf(x) - Q[i].indexOf(y)).join('');
  }
  return parts;
}
export const answersText = (parts) => parts.join('-');
const norm = (ans) => (Array.isArray(ans) ? ans : validAnswers(ans) || ['e', '*', 'e', 'n', 'x', 'x', 'm']);

const LATAM = /Brasil|Argentina|México|Chile|Colômbia|Uruguai|Peru|Paraguai|Venezuela|Cuba/;
const has = (d, g) => d[8].split(', ').includes(g);
const SENT = { r: 'dar boas risadas', e: 'se emocionar', b: 'ficar de boca aberta', p: 'pensar na vida', a: 'se apaixonar', g: 'ficar intrigado' };
const PREM = { E: 'E se…?', T: 'Tempo fora de ordem', R: 'Realidades alternativas', M: 'Mundos imaginários', I: 'Jogos de identidade', X: 'O impossível acontece', S: 'Experimentos sociais', A: 'Amores incomuns', D: 'Destinos improváveis' };

// Pontua um filme para as respostas. Devolve a nota e os motivos que aparecem no ingresso.
export function score(d, ans) {
  const [sen, ide, feijao, evita, era, orig, tempo] = norm(ans);
  const c = CUR[d[0]] || ['', 'E'];
  const m = d[11], y = d[4], r = d[9], fi = FICHAS[d[0]] || {};
  let s = 0; const why = [];
  if (m == null || has(d, 'Série') || has(d, 'Curta')) return { s: -99, why };
  // Restrições declaradas (pergunta 4): quem pede para evitar não recebe.
  const terror = has(d, 'Terror'), tenso = has(d, 'Suspense') || has(d, 'Mistério') || has(d, 'Policial');
  if (evita.includes('t') && (terror || /alguns sustos|vários sustos|muitos sustos/.test(fi.su || ''))) return { s: -99, why };
  if (evita.includes('v') && PESADO[d[0]]) return { s: -99, why };
  if (evita.includes('h') && has(d, 'Animação')) return { s: -99, why };
  if (evita.includes('o') && y && y < 1970) return { s: -99, why };
  if (evita.includes('l') && /^(muito )?lento|^calmo|contemplativ|arrastad/.test(fi.ri || '')) s -= 8;
  const sens = [...sen].filter((x) => c[0].includes(x));
  if (sens.length) { s += 6 + (sens.length > 1 ? 4 : 0); why.push('para ' + sens.map((x) => SENT[x]).join(' e ')); }
  if (ide !== '*' && c[1].includes(ide)) { s += 5; why.push('premissa ' + PREM[ide]); }
  // Quanto feijão (pergunta 3): pelo Grau de Feijão publicado (1–10; sem grau, neutro).
  const gr = grauPublico(d[0]) || 0;
  if (gr) {
    if (feijao === 'c') { if (gr <= 4) s += 3; else if (gr >= 8) s -= 4; }
    if (feijao === 'e') { if (gr >= 4 && gr <= 7) s += 2; }
    if (feijao === 'x') { if (gr >= 8) { s += 4; why.push('muito feijão'); } else if (gr <= 4) s -= 4; }
  }
  void tenso;
  // Primeira experiência: prefere filmes com plataforma confirmada no Brasil (briefing, seção 6). Não é promessa de disponibilidade.
  if ((vodPublic(d[0]).p || []).length) s += 3;
  if (era !== 'x' && y) {
    const okEra = era === 'c' ? y < 2000 : era === 'm' ? y >= 2000 && y <= 2015 : y > 2015;
    s += okEra ? 2 : -1; if (okEra) why.push(era === 'c' ? 'um clássico' : era === 'n' ? 'um filme recente' : 'dos anos 2000 para cá');
  }
  const us = d[5] === 'EUA';
  if (orig === 'b' && LATAM.test(d[5])) { s += 4; why.push('cinema latino-americano'); }
  if (orig === 'u' && d[5].includes('EUA')) s += 2;
  if (orig === 'o' && !us && d[5] !== 'Não identificado') { s += 2; why.push('produção de ' + d[5].split(', ')[0]); }
  if (tempo === 'c') { if (m <= 95) { s += 2; why.push('cabe em 1h30'); } else if (m > 110) s -= 3; }
  if (tempo === 'm') { if (m <= 125) s += 1; else if (m > 135) s -= 3; }
  if (r != null) s += (r - 6.5) * 0.8;
  return { s, why: why.slice(0, 3) };
}

// Escolhe o filme: sorteia entre os 6 mais bem pontuados, para duas pessoas com as mesmas respostas não receberem sempre o mesmo.
export function choose(ans, rnd = Math.random) {
  const ranked = CATALOG.map((d, i) => ({ i, ...score(d, ans) })).filter((x) => x.s > -50).sort((a, b) => b.s - a.s).slice(0, 6);
  const top = ranked[Math.floor(rnd() * ranked.length)];
  return { d: CATALOG[top.i], why: top.why };
}

// 11/12/2026 (André, briefing do funil): as 3 indicações grátis saem juntas no fim da trilha.
// A 1ª é a mesma escolha de sempre (choose); as outras duas vêm dos mais bem pontuados, sem repetir filme,
// variando o tipo de premissa e a direção quando der, para mostrar o alcance da curadoria.
// Restrições declaradas: com "Leve, por favor" ou "Em família", filmes com aviso de conteúdo pesado ficam de fora.
export function choose3(ans, rnd = Math.random, opts = {}) {
  const pes = opts.pesado || {}, dir = opts.direcao || (() => '');
  const A = norm(ans), evita = A[3].includes('v') || A[3].includes('t');
  const ok = (d) => !(evita && pes[d[0]]);
  // opts.first: o filme que o visitante já viu antes de criar a conta (vira a indicação 1 de 3).
  const first = opts.first ? { d: opts.first, why: score(opts.first, ans).why } : choose(ans, rnd);
  const out = [first];
  if (!opts.first && !ok(first.d)) out.length = 0;
  const ranked = CATALOG.map((d, i) => ({ i, ...score(d, ans) })).filter((x) => x.s > -50 && ok(CATALOG[x.i])).sort((a, b) => b.s - a.s).slice(0, 15);
  const prem = (d) => (CUR[d[0]] || ['', 'E'])[1][0];
  for (const pass of [0, 1]) {
    for (const x of ranked) {
      if (out.length >= 3) break;
      const d = CATALOG[x.i];
      if (out.some((o) => o.d[0] === d[0])) continue;
      if (pass === 0 && out.some((o) => prem(o.d) === prem(d) || (dir(d[0]) && dir(o.d[0]) === dir(d[0])))) continue;
      out.push({ d, why: x.why });
    }
  }
  return out.slice(0, 3);
}

// 11/12/2026 (briefing, seção 12): as respostas da trilha em texto, para o Meu Perfil Cinematográfico e o Pergunte ao PCF.
const T_FEIJAO = { c: 'pouco (algo mais perto do que já conhece)', e: 'na medida (um pouco fora do comum)', x: 'muito (o mais estranho possível)' };
const T_EVITA = { t: 'sustos e terror', v: 'violência pesada', l: 'ritmo lento', h: 'animação', o: 'filmes antes de 1970' };
const T_ERA = { c: 'clássicos (antes de 2000)', m: 'dos anos 2000 a 2015', n: 'recentes (de 2016 para cá)' };
const T_ORI = { b: 'Brasil e América Latina', u: 'Estados Unidos', o: 'outros países' };
const T_TEMPO = { c: 'até 1h30', m: 'até 2h', l: 'sem pressa' };
export function trilhaTexto(ans) {
  const a = validAnswers(ans); if (!a) return '';
  const [sen, ide, fe, ev, era, ori, tempo] = a, L = [];
  L.push('quer ' + [...sen].map((x) => SENT[x]).join(' e '));
  if (ide !== '*') L.push('premissa que fisga: ' + PREM[ide]); else L.push('premissa: topa ser surpreendida');
  L.push('quanto feijão: ' + T_FEIJAO[fe]);
  L.push(ev === 'n' ? 'não pediu para evitar nada' : 'prefere evitar: ' + [...ev].map((x) => T_EVITA[x]).join(', '));
  if (T_ERA[era]) L.push('época: ' + T_ERA[era]);
  if (T_ORI[ori]) L.push('origem: ' + T_ORI[ori]);
  L.push('tempo: ' + T_TEMPO[tempo]);
  return L.join(' · ');
}
