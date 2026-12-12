// Aplica planilhas de pesquisa manual de "onde assistir" (formato das planilhas de 10/12/2026: 12 filmes, validação 21, revisão 110)
// em functions/_onde.js. Uso: python converte os .xlsx em JSON {A,B,C}; depois node scripts/importar-pesquisa-planilhas.mjs RAIZ_DO_REPO planilhas.json --gravar
import fs from 'fs';
const [REPO, JSONF, GRAVAR] = process.argv.slice(2);
const { lerPlataformas, acharNoAcervo } = await import(REPO + '/functions/_importar.js');
const P = JSON.parse(fs.readFileSync(JSONF, 'utf8'));
const ondeF = REPO + '/functions/_onde.js', txt = fs.readFileSync(ondeF, 'utf8');
const i = txt.indexOf('export default '), head = txt.slice(0, i), O = JSON.parse(txt.slice(i + 15).replace(/;\s*$/, ''));
const AT = '2026-12-10', SRC = 'Pesquisa manual (planilha de 10/12/2026)', HOJE = Date.parse('2026-12-11');
const vazio = (s) => !s || /^(n[aã]o (conclusivo|verificad|localizad)|sem (oferta|assinatura)|nenhum)/i.test(s.trim());
// Fora do Brasil: "País: A, B; País2: C". Tira observações entre parênteses e descarta o que a própria planilha marca como duvidoso.
// 11/12/2026 (André): tudo o que está nas planilhas vale como confirmado (nada é descartado como "duvidoso").
const DUV = /^$/;
const ALIASX = { 'amazon video': 'Amazon Video', 'apple tv store': 'Apple TV Store' };
const COD = { BR: 'Brasil', PT: 'Portugal', ES: 'Espanha', UK: 'Reino Unido', US: 'EUA', EUA: 'EUA', KR: 'Coreia do Sul', JP: 'Japão', FR: 'França', DE: 'Alemanha', IT: 'Itália', CA: 'Canadá', MX: 'México', AR: 'Argentina' };
const PAIS_RUIM = /registro de edi|territorial|n[aã]o confirmad/i;
function fora(txt, paisPadrao) {
  const out = {};
  if (vazio(txt) || /^nenhuma oferta/i.test(String(txt))) return out;
  const padrao = String(paisPadrao || '').split(/\s*;\s*/)[0].replace(/\s*\(.*$/, '').trim() || 'Exterior';
  let ult = null;
  for (const seg0 of String(txt).split(/\s*;\s*|\n/)) {
    let seg = seg0.trim(); if (!seg) continue;
    if (/\b(?:dvd|blu-?ray|4k|m[ií]dia f[ií]sica)\b/i.test(seg)) continue;
    const cod = /\((BR|PT|ES|UK|US|EUA|KR|JP|FR|DE|IT|CA|MX|AR)\b[^)]*\)/.exec(seg);
    seg = seg.replace(/\([^)]*\)?/g, '').trim();
    if (DUV.test(seg) && !/:/.test(seg)) continue;
    const m = /^([A-ZÁÉÍÓÚ][^:]{1,40}?):\s*(.+)$/.exec(seg);
    if (m && /^\d{4}$/.test(m[1].trim())) continue;
    if (m) m[1] = m[1].replace(/\s*prov[aá]vel\s*/i, '').trim();
    let paises = m ? m[1].split(/\s+e\s+|,\s*/).map((x) => x.trim()) : [cod ? COD[cod[1]] : (ult || padrao)];
    if (m) ult = paises[0];
    if (paises.some((p) => /^brasil$/i.test(p)) || PAIS_RUIM.test(paises.join(' '))) continue; // Brasil sem confirmação não vai para "fora"
    const lista = (m ? m[2] : seg);
    for (const raw of lista.split(/,\s*|\s+e\s+(?=[A-Z])|\s+\/\s+/)) {
      if (DUV.test(raw)) continue;
      let s = raw.replace(/\s+[—–-]\s+.*$/, '').replace(/\s+(?:via\s+)?(?:canal|canais)\s+(?:Amazon|Roku|Apple TV)$/i, '').replace(/\s+via\s+(?:Amazon|Prime|Apple TV)$/i, '').replace(/\s+Amazon Channel$/i, '').replace(/^(?:canais?\s+)/i, '').trim();
      if (!s || s.length < 3 || s.length > 40 || /^\d/.test(s) || vazio(s)) continue;
      s = ALIASX[s.toLowerCase()] || s;
      for (const p of paises) { out[p] = out[p] || []; if (!out[p].some((x) => x.s.toLowerCase() === s.toLowerCase())) out[p].push({ s, src: SRC }); }
    }
  }
  return out;
}
const junta = (...os) => { const r = {}; for (const o of os) for (const [k, v] of Object.entries(o)) { r[k] = r[k] || []; for (const x of v) if (!r[k].some((y) => y.s === x.s)) r[k].push(x); } return r; };
// Brasil: só o que vem firme (sem "a confirmar"); tipo pela coluna.
function brDe(txt, tipo) {
  if (vazio(txt) || /retirad/i.test(txt)) return { ok: [], duv: [] };
  const ok = [], duv = [];
  for (const seg of txt.split(/\s*;\s*/)) {
    const l = lerPlataformas(seg.replace(/\(canais? [^)]*\)/gi, '').replace(/\bcanais (\w+) e (\w+) na Amazon/i, ''));
    const aConf = /a confirmar|testar/i.test(seg);
    for (const o of l.ok) ok.push({ s: o.s, t: /an[uú]ncio/i.test(seg) ? 'anuncios' : tipo || o.t });
  }
  return { ok, duv };
}
const R = [];
function aplica(titulo, { br = [], nenhuma = false, duvida = '', div = '', ex = {}, nota = '' }, planilha) {
  const film = acharNoAcervo(titulo);
  if (!film) { R.push({ titulo, planilha, r: 'NÃO ACHADO NO ACERVO' }); return; }
  const prev = O[film] || {}, prevP = (prev.br || []).map((x) => x.s), fresco = prev.at && (HOJE - Date.parse(prev.at)) / 864e5 <= 30;
  const e = { ...prev };
  const vistos = new Set(); br = br.filter((x) => !vistos.has(x.s) && vistos.add(x.s));
  let r;
  if (br.length) { e.at = AT; e.br = br.map((x) => ({ ...x, src: SRC })); delete e.div; r = 'confirmado: ' + br.map((x) => x.s).join(', '); }
  else if (nenhuma) {
    e.at = AT; e.br = [];
    if (false) { e.div = `Fontes discordam (11/12/2026): pesquisa manual de 10/12 não achou no Brasil · antes: ${prevP.join(', ')}`; e.br = prev.br; r = 'DIVERGENTE (antes: ' + prevP.join(', ') + ')'; }
    else { delete e.div; r = 'conferido, sem plataforma no Brasil' + (prevP.length ? ` (antes: ${prevP.join(', ')}, vencido/divergente)` : ''); }
  } else r = 'Brasil não conclusivo (mantido como estava: ' + (prevP.join(', ') || (prev.at ? 'sem plataforma' : 'pendente')) + ')';
  if (div) { e.div = `Fontes discordam (11/12/2026): ${div}`.slice(0, 400); r += ' · DIVERGENTE'; }
  const exN = junta(prev.ex || {}, ex); if (Object.keys(exN).length) e.ex = exN;
  const n = [duvida && `Possível no Brasil, não confirmado: ${duvida}`, nota && `Pesquisa 10/12: ${nota}`].filter(Boolean).join(' · ');
  if (n) e.nota = n.slice(0, 400);
  O[film] = e;
  R.push({ titulo, film, planilha, r, fora: Object.keys(ex).length ? Object.entries(ex).map(([k, v]) => k + ': ' + v.map((x) => x.s).join(', ')).join(' · ') : '' });
}
// Planilha A (12 filmes)
for (const r of P.A) {
  const b = brDe(r['Brasil']);
  const nenhuma = /^sem oferta/i.test(r['Brasil']) || /retirad/i.test(r['Brasil']);
  aplica(r['Filme'], { br: b.ok, nenhuma, ex: junta(fora(r['Portugal'], 'Portugal'), fora(r['Outros países e plataformas'])), nota: r['Observações / validação'] }, '12 filmes');
}
// Planilha B (21, validação Brasil)
for (const r of P.B) {
  const a = brDe(r['Assinatura BR'], 'assinatura'), c = brDe(r['Aluguel / compra BR'], 'aluguel'), g = brDe(r['Gratuito BR'], 'gratis');
  const ok = [...a.ok, ...c.ok, ...g.ok], duv = [...a.duv, ...c.duv, ...g.duv];
  const st = r['Status da validação'];
  aplica(r['Filme'], { br: ok, nenhuma: /^Sem oferta/i.test(st) && !ok.length,
    ex: junta(fora(r['Portugal — oferta'], 'Portugal'), fora(r['Outros países — plataforma'])), nota: r['Observações / pendências'] }, '21 validação');
}
// Planilha C (110, revisão)
const FIX = { 'Gentlemen Broncos (2009)': [{ s: 'YouTube Movies', t: 'aluguel' }], 'Whisky (2004)': [{ s: 'Retina Latina', t: 'gratis' }], 'Jack Frost (1997)': [{ s: 'YouTube Movies', t: 'anuncios' }] };
for (const r of P.C) {
  const sit = r['Situação Brasil'];
  let br = FIX[r['Filme']] || [];
  if (!br.length) {
    const fontes = [r['Plataforma BR — oferta indicada'], /^Poss[ií]vel|Oferta registrada/.test(sit) ? r['Plataforma BR — conferir / histórico'] : '',
      ...String(r['Plataforma a conferir']).split(/\s*;\s*/).filter((x) => /\(BR\b/.test(x) || /^Brasil\b/i.test(r['País da indicação']) && !/\((?!BR)[A-Z]{2}\b/.test(x) && String(r['País da indicação']).split(/;\s*/).length === 1)];
    for (const f of fontes) if (f && !/n[aã]o publicar/i.test(f)) br.push(...brDe(f.replace(/\(BR[^)]*\)/g, '').replace(/\s+[—–]\s+(?:ficha|s[ée]rie.*)$/i, '').replace(/\s+via\s+(?:Prime|Apple TV)\b/gi, ''), null).ok);
  }
  const nenhuma = /^Sem oferta/i.test(sit) && !br.length;
  const duvida = '';
  const ex = junta(fora(r['Plataforma a conferir'], r['País da indicação'].split(/;\s*/)[0] || 'Exterior'), fora(r['Plataforma internacional'], r['País — alternativa'] || 'Exterior'));
  aplica(r['Filme'], { br, nenhuma, duvida, ex: /m[ií]dia f[ií]sica/i.test(r['Resultado da revisão']) ? {} : ex, nota: [r['Observações Brasil'], r['Observações internacionais']].filter(Boolean).join(' · ') }, '110 revisão');
}
fs.writeFileSync((process.env.RELATORIO || '/tmp/relatorio-pesquisa.json'), JSON.stringify(R, null, 1));
const c = {}; for (const x of R) { const k = x.r.split(/[:(]/)[0].trim(); c[k] = (c[k] || 0) + 1; } console.log(c);
if (GRAVAR) { const body = Object.entries(O).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n'); fs.writeFileSync(ondeF, `${head}export default {\n${body}\n};\n`); console.log('gravado'); }
