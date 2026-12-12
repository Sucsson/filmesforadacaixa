const R = '/home/claude/pipocacomfeijao/functions';
const T = await import(R + '/_trilha.js');
const CATALOG = (await import(R + '/_catalog.js')).default;
const CUR = (await import(R + '/_curadoria.js')).default;
const TEC = (await import(R + '/_tecnica.js')).default;
const { filmCard } = await import(R + '/_lib.js');
const { grauPublico } = await import(R + '/_grau.js');
const { porQue } = await import(R + '/api/trilha.js');
const { PESADO } = await import(R + '/_pesado.js');
const byT = (t) => CATALOG.find((d) => d[0] === t);
const FILMS = {};
const card = (d, ans) => { const c = CUR[d[0]] || ['', 'E', '', '', '']; const o = { ...filmCard(d, c), fe: grauPublico(d[0]), di: ((TEC[d[0]] || {}).di || '').trim(), cu: porQue(d[0]), ...T.eixos(d[0], ans) }; FILMS[d[0]] = o; return d[0]; };
const QUIZ = {}, CHAT = {}, LER = {}, FIL = {};
const AT = ['Algo para dar boas risadas', 'Um filme que me faça pensar na vida', 'Um suspense de roer as unhas', 'Algo bem estranho, fora do comum', 'Um romance diferente'];
for (const x of AT) { const r = T.lerTexto(x); LER[x] = { entendi: r.entendi, feijao: !!r.aj.f }; }
for (const s of 'rebpag') {
  const ans = `${s}-*-e-n-x-x-m`; const c = T.choose3(ans, () => 0, { pesado: PESADO })[0];
  const t = card(c.d, ans); QUIZ[s] = { t, why: c.why };
  CHAT[t] = {};
  for (const x of [...AT, '']) for (const v of ['f=', 'f-', 'f+', 'tc', 'tm', 'tl']) {
    const aj = x ? { k: 'chat', txt: x, ...(v[0] === 'f' ? { d: v[1] } : { tm: v[1] }) } : { k: 'manter' };
    const n = T.chooseNext(ans, [t], aj, () => 0, { pesado: PESADO }); if (!n) continue;
    CHAT[t][x + '|' + v] = { t: card(n.d, n.A), entendi: n.entendi || [], why: T.score(n.d, n.A).why };
  }
}
for (const p of 'ETRAIXSDM') for (const e of T.EMO12) for (const g of 'bmax') {
  const c = T.candidatosFiltro({ p, e, g }, [], 'r-*-e-n-x-x-m', { pesado: PESADO }).slice(0, 6);
  FIL[p + e + g] = c.map((x) => ({ t: card(x.d, 'r-*-e-n-x-x-m'), n: x.n, mp: x.mp, why: T.porqueFiltro(x, { p, e, g }) }));
}
process.stdout.write(JSON.stringify({ FILMS, QUIZ, CHAT, LER, FIL }));
