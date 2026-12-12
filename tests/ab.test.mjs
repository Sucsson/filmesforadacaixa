// Testes A/B (briefing do funil, seção 14; 11/12/2026): versão fixa por navegador, um teste por vez,
// resultado no Painel com assinantes que ficam como métrica principal e aviso de amostra pequena.
import fs from 'fs';
import { JSDOM } from 'jsdom';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const AB = await import(ROOT + '/functions/_ab.js');
const APP = fs.readFileSync(ROOT + '/public/app.js', 'utf8');

// 1. Versão
const sid = (i) => ('s' + i).padEnd(20, 'x');
ok(AB.versao('cta1', sid(1)) === AB.versao('cta1', sid(1)), 'mesmo navegador cai sempre na mesma versão');
let nb = 0; for (let i = 0; i < 4000; i++) if (AB.versao('cta1', sid(i)) === 'B') nb++;
ok(nb > 1800 && nb < 2200, `divisão equilibrada (${nb} de 4000 em B)`);
const abVersao = new Function(APP.match(/function abVersao\(id, sid\) \{[^\n]*\}/)[0] + '; return abVersao;')();
let igual = true; for (let i = 0; i < 500; i++) if (abVersao('cta1', sid(i)) !== AB.versao('cta1', sid(i))) igual = false;
ok(igual, 'site e Painel calculam a mesma versão');
ok(AB.TESTES.filter((t) => t.ativo).length <= 1, 'no máximo um teste ligado por vez');
ok(AB.TESTES.some((t) => t.id === 'cta1' && /Descubra gratuitamente/.test(t.versoes.A.nome) && /Descubra seu próximo filme/.test(t.versoes.B.nome)), 'primeiro teste preparado: texto do botão principal');
ok(AB.configPublica() === null || AB.testeAtivo(), 'sem teste ligado, o site não recebe nada');

// 2. Estatística e resultado
const z = AB.zTeste(50, 1000, 80, 1000);
ok(z.p < 0.01 && z.z > 0, 'diferença grande aparece como confiável');
ok(AB.zTeste(5, 100, 6, 100).p > 0.5, 'diferença pequena com pouca gente não é confiável');
const T = AB.TESTES[0], rows = [];
for (let i = 0; i < 600; i++) {
  const s = sid(i), v = AB.versao('cta1', s); rows.push({ sid: s, kind: 'ab', ref: 'cta1:' + v, step: 0 });
  if (i % (v === 'B' ? 2 : 4) === 0) rows.push({ sid: s, kind: 'trilha_inicio', step: 0 });
  if (i % 10 === 0) rows.push({ sid: s, kind: 'ativo', email: `u${i}@ex.com`, step: 0 });
}
rows.push({ sid: sid(0), kind: 'ativo', email: 'dono@ex.com', step: 0 });
const pagos = ['u0@ex.com', 'u10@ex.com', 'u20@ex.com', 'dono@ex.com'], canc = ['u10@ex.com'];
const R = AB.resultado(T, rows, pagos, canc, ['dono@ex.com']);
const tot = R.versoes.A.visitantes + R.versoes.B.visitantes;
ok(tot === 600 && R.versoes.A.contas + R.versoes.B.contas === 60, 'visitantes e contas contados por versão (dono fora)');
ok(R.versoes.A.assinaram + R.versoes.B.assinaram === 3 && R.versoes.A.ficaram + R.versoes.B.ficaram === 2, 'assinaram e continuam (cancelados descontados)');
ok(R.pValor.trilha < 0.05 && /leva mais gente à trilha, mas ainda não há diferença confiável em assinaturas/.test(R.veredito), 'mais cliques sem mais assinaturas não vira vitória');
const pouco = AB.resultado(T, rows.slice(0, 100));
ok(pouco.pouco && /Ainda inconclusivo/.test(pouco.veredito), 'amostra pequena: "ainda inconclusivo"');

// 3. Site: aplica a versão e registra qual o navegador viu
for (const want of ['A', 'B']) {
  const html = fs.readFileSync(ROOT + '/public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
  const app = APP.replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
  const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document, TR = [];
  let s = ''; for (let i = 0; ; i++) { s = ('t' + i).padEnd(20, 'y'); if (AB.versao('cta1', s) === want) break; }
  w.localStorage.setItem('fdc:sid', JSON.stringify(s));
  w.__sb = { auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => {} } };
  const RR = (b) => ({ ok: true, status: 200, json: async () => b, text: async () => JSON.stringify(b) });
  const cfgAb = { id: 'cta1', versoes: { A: [], B: [['.hrb[data-trilha]', 'Descubra seu próximo filme']] } };
  w.fetch = async (u, init = {}) => { const p = String(u); if (p.startsWith('/api/config')) return RR({ ab: cfgAb }); if (p.startsWith('/api/track')) { TR.push(JSON.parse(init.body || '{}')); return RR({}); } if (p.startsWith('/api/me')) return RR({ loggedIn: false }); return RR({}); };
  w.navigator.sendBeacon = (u, b) => { try { TR.push(JSON.parse(b)); } catch (e) {} return true; };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.scrollTo = () => {}; w.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  try { w.eval(app); } catch (e) { console.log('erro ao carregar:', e.message); }
  await new Promise((r) => setTimeout(r, 500));
  const btn = d.querySelector('#hero .hrb[data-trilha]');
  ok(btn && btn.textContent.includes(want === 'B' ? 'Descubra seu próximo filme' : 'Resgatar meu primeiro ingresso') && btn.querySelector('.hr7') && btn.querySelector('.hr7').textContent === '1', `versão ${want}: botão com o texto certo e o "1" (funil da Maratona, 12/12/2026)`);
  ok(TR.some((e) => e.k === 'ab' && e.r === 'cta1:' + want), `versão ${want}: o navegador registra a versão que viu`);
}

// 4. Painel
const M = await import(ROOT + '/functions/_metricas.js');
ok(M.KINDS.ab === 0 && M.REF_KINDS.includes('ab'), 'métrica "ab" aceita pelo servidor');
const ADM = fs.readFileSync(ROOT + '/public/admin.html', 'utf8');
ok(/href="#abtest"/.test(ADM) && /id="abCard"/.test(ADM) && /drawAB\(\)/.test(ADM), 'Painel › Funil › 🧪 Testes A/B');
ok(/Ainda não começou/.test(ADM) && /Uma taxa de cliques maior não basta/.test(ADM), 'Painel explica teste desligado e a métrica principal');
console.log(f ? `${f} falharam` : 'todos ok'); process.exit(f ? 1 : 0);
