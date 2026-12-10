// Painel: números clicáveis (09/12/2026). Todo quadradinho .tot/.dtot vira botão e abre detalhes logo abaixo.
// Precisa do jsdom: npm i --no-save jsdom
import fs from 'fs';
import { JSDOM } from 'jsdom';
const P = new URL('../public', import.meta.url).pathname;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('✓', m); } else { fail++; console.log('✗', m); } };
const adm = fs.readFileSync(P + '/admin.html', 'utf8');
const code = adm.slice(adm.indexOf('// Números clicáveis (09/12/2026'), adm.indexOf('// Guias temáticas (08/12/2026)'));
ok(code.length > 1000, 'módulo dos números clicáveis no Painel');

const dom = new JSDOM(`<!doctype html><body>
<section class="sec" id="planos"><div class="card"><div class="tot"><div><b>2</b><span>no Mensal (R$ 12,90)</span></div><div><b>1</b><span>no Anual (R$ 99,90)</span></div><div><b>R$ 34,13</b><span>MRR (anual ÷ 12)</span></div></div></div></section>
<section class="sec" id="uso"><div class="card"><h2>Uso geral</h2><div class="tot"><div><b>3</b><span>WAU (7 dias)</span></div><div><b>5</b><span>coisa sem explicação</span></div></div><table class="dt"><tr><td>x</td></tr></table></div></section>
<section class="sec" id="leads"><div class="card" id="leadsCard"><div class="tot"><div><b>9</b><span>assinantes ativos</span></div></div><div class="seg sk lf"><button data-f="sub">Assinantes</button></div></div></section>
<section class="sec" id="x"><div class="card"><div class="tot"><div><b>7</b><span>total solto</span></div></div></div></section>
</body>`, { url: 'https://site.test/admin.html' });
const w = dom.window;
w.globalThis.PD = { planos: { hoje: { total: 3, n: { mensal: 2, anual: 1, fundador: 0 }, mrrTotal: 34.13, arr: 409.56, lista: [
  { email: 'a@x', plano: 'mensal', valor: 12.9, mensalEquiv: 12.9, desde: '2026-11-01', proxima: '2027-01-01' },
  { email: 'b@x', plano: 'mensal', valor: 12.9, mensalEquiv: 12.9, desde: '2026-11-02', proxima: '2027-01-02', agendada: { plano: 'anual', valor: 99.9, quando: '2027-01-04' } },
  { email: 'c@x', plano: 'anual', valor: 99.9, mensalEquiv: 8.33, desde: '2026-10-01', proxima: '2027-10-01' }] } } };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');
const nf = (v) => (v == null ? '—' : String(v));
const dd = (v) => (v ? String(v).slice(0, 10) : '—');
let clicouSub = false;
w.document.querySelector('[data-f="sub"]').addEventListener('click', () => { clicouSub = true; });
new w.Function('document', 'esc', 'brl', 'nf', 'dd', 'mkey', 'GRAV', 'AL_D', 'PLN', 'Node', 'MutationObserver', 'window', code)(
  w.document, esc, brl, nf, dd, (x) => String(x).slice(0, 7), {}, null, { mensal: 'Mensal', anual: 'Anual', fundador: 'Fundador' }, w.Node, w.MutationObserver, w);
const doc = w.document, tiles = [...doc.querySelectorAll('.tot > div')];
ok(tiles.every((d) => d.classList.contains('tk') && d.getAttribute('role') === 'button' && d.tabIndex === 0), 'todos os quadradinhos viram botões acessíveis (role, foco pelo teclado)');
const tile = (t) => tiles.find((d) => d.textContent.includes(t));
const det = (t) => { const r = tile(t).parentElement.nextElementSibling; return r && r.classList.contains('totdet') ? r : null; };

tile('no Mensal').click();
ok(det('no Mensal') && /a@x/.test(det('no Mensal').textContent) && /b@x/.test(det('no Mensal').textContent) && !/c@x/.test(det('no Mensal').textContent), 'Mensal: lista só quem está no Mensal');
ok(/🔄 Anual a partir de 2027-01-04/.test(det('no Mensal').textContent) && /última cobrança aprovada/.test(det('no Mensal').textContent), 'mostra renovação agendada e a explicação do número');
ok(tile('no Mensal').getAttribute('aria-expanded') === 'true' && tile('no Mensal').classList.contains('on'), 'número tocado fica destacado');
tile('no Anual').click();
ok(doc.querySelectorAll('#planos .totdet').length === 1 && /c@x/.test(det('no Anual').textContent) && !tile('no Mensal').classList.contains('on'), 'tocar em outro troca o quadro (um aberto por vez)');
tile('no Anual').click();
ok(!det('no Anual'), 'tocar de novo fecha');
tile('MRR').click();
ok(/8,33/.test(det('MRR').textContent) && /Soma: R\$ 34,13/.test(det('MRR').textContent), 'MRR: valor por pessoa e soma');
det('MRR').querySelector('.tdx').click();
ok(!det('MRR'), 'botão ✕ fecha');

tile('WAU').click();
ok(/últimos 7 dias/.test(det('WAU').textContent) && det('WAU').querySelector('.tdgo'), 'número sem lista própria: explicação + "ver a lista deste quadro"');
{ let rolou = null; w.scrollTo = (o) => { rolou = o; }; det('WAU').querySelector('.tdgo').click();
  ok(rolou && typeof rolou.top === 'number' && doc.querySelector('#uso table.dt').classList.contains('tdflash'), '"Ver a lista deste quadro" rola até a lista e a destaca'); }
tile('coisa sem explicação').click();
ok(det('coisa sem explicação').querySelector('.tdgo'), 'sem explicação, ainda leva à lista do quadro');
tile('assinantes ativos').click();
ok(clicouSub && /só assinantes/.test(det('assinantes ativos').textContent), 'Leads: aplica o filtro da lista');
tile('total solto').click();
ok(/não há lista item a item/.test(det('total solto').textContent), 'total sem lista e sem explicação avisa');

const ev = new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
tile('no Mensal').dispatchEvent(ev);
ok(det('no Mensal'), 'Enter no teclado também abre');

// novos quadradinhos desenhados depois também viram botões
doc.querySelector('#x .card').insertAdjacentHTML('beforeend', '<div class="tot"><div><b>1</b><span>novo</span></div></div>');
await new Promise((r) => setTimeout(r, 20));
ok(doc.querySelector('#x .tot:last-child > div').classList.contains('tk'), 'números desenhados depois também ficam clicáveis');

// os draw* guardam os dados para os detalhes
ok(['pix', 'cobr', 'leads', 'cred', 'uso', 'planos'].every((k) => adm.includes(`(globalThis.PD ||= {}).${k} = `)), 'cada quadro guarda os dados que os detalhes usam');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
