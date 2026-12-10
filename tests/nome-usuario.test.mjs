// Nome de usuário (10/12/2026): escolhido por cada conta, único, usado em todo o site.
// Supabase simulado. Precisa do jsdom para a parte de tela: npm i --no-save jsdom
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname, F = ROOT + 'functions';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('✓', m); } else { fail++; console.log('✗', m); } };
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_KEY: 's' };
let T = { profiles: [] };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
  const t = u.pathname.replace('/rest/v1/', ''), eq = [...u.searchParams].filter(([k, v]) => /^eq\./.test(v)).map(([k, v]) => [k, decodeURIComponent(v.slice(3))]);
  const match = (r) => eq.every(([k, v]) => String(r[k]) === v);
  if (m === 'GET') return J(T[t].filter(match));
  if (m === 'POST') { for (const r of body) T[t].push({ ...r }); return J(body, 201); }
  if (m === 'PATCH') { const rows = T[t].filter(match); rows.forEach((r) => Object.assign(r, body)); return J(rows); }
  return J({});
};
const N = await import(F + '/_nome.js');

// 1. Escolher o nome
let r = await N.salvarNome(env, 'Ana@X.com', 'Cinéfila Ana');
ok(r.ok && T.profiles.length === 1 && T.profiles[0].email === 'ana@x.com' && T.profiles[0].nick === 'Cinéfila Ana', 'cria o perfil com o nome escolhido');
ok(T.profiles[0].rules_at === N.SEM_REGRAS && !N.aceitouRegras(T.profiles[0].rules_at), 'escolher o nome não aceita as regras da comunidade');
r = await N.salvarNome(env, 'bia@x.com', 'cinéfila ana');
ok(r.error && /em uso/.test(r.msg), 'nome único (sem diferenciar maiúsculas)');
r = await N.salvarNome(env, 'bia@x.com', 'ab');
ok(r.error && /nome de usuário/.test(r.msg) && !/apelido/.test(r.msg), 'valida tamanho e fala em "nome de usuário"');
r = await N.salvarNome(env, 'bia@x.com', 'admin');
ok(r.error, 'nomes reservados bloqueados');
T.profiles.push({ email: 'caio@x.com', nick: 'caio', rules_at: '2026-12-01T00:00:00Z', banned: false, updated_at: '2026-12-01T00:00:00Z' });
r = await N.salvarNome(env, 'caio@x.com', 'Caio Cine');
ok(r.ok && T.profiles.find((p) => p.email === 'caio@x.com').nick === 'Caio Cine' && T.profiles.find((p) => p.email === 'caio@x.com').rules_at === '2026-12-01T00:00:00Z', 'trocar o nome mantém o aceite das regras de quem já participava');
ok((await N.nomeDaConta(env, 'caio@x.com')).regras === true && (await N.nomeDaConta(env, 'ana@x.com')).regras === false && (await N.nomeDaConta(env, 'zeca@x.com')).nick === null, '/api/me recebe nome e se aceitou as regras; sem perfil = sem nome');

// 2. Nome definido pelo dono para a Thaty
ok(N.NOMES_INICIAIS['thatymlira@gmail.com'] === 'PipocaCuriosa', 'thatymlira@gmail.com = PipocaCuriosa');
let x = await N.nomeDaConta(env, 'ThatyMLira@gmail.com');
ok(x.nick === 'PipocaCuriosa' && x.regras === false, 'sem perfil: já entra como PipocaCuriosa');
T.profiles = [{ email: 'thatymlira@gmail.com', nick: 'thaty', rules_at: '2026-12-05T00:00:00Z', updated_at: '2026-12-05T00:00:00Z' }];
x = await N.nomeDaConta(env, 'thatymlira@gmail.com');
ok(x.nick === 'PipocaCuriosa' && x.regras === true, 'apelido antigo vira PipocaCuriosa (e mantém o aceite das regras)');
T.profiles[0].nick = 'Outro Nome'; T.profiles[0].updated_at = '2026-12-11T00:00:00Z';
ok((await N.nomeDaConta(env, 'thatymlira@gmail.com')).nick === 'Outro Nome', 'se ela trocar depois, o nome dela é respeitado');

// 3. Servidor
const me = fs.readFileSync(F + '/api/me.js', 'utf8'), cm = fs.readFileSync(F + '/api/comunidade.js', 'utf8'), api = fs.readFileSync(F + '/api/nome.js', 'utf8');
ok(/nomeDaConta\(env, user\.email\)/.test(me), '/api/me devolve o nome de usuário');
ok(/onRequestPost/.test(api) && /getUser/.test(api) && /salvarNome/.test(api), 'POST /api/nome (só logado)');
ok(/if \(!aceitouRegras\(prof\.rules_at\)\) return json\(\{ error: 'regras'/.test(cm) && /regras: regras\.has\(me\)/.test(cm), 'comunidade: para publicar ainda é preciso aceitar as regras');

// 4. Tela
let JSDOM = null; try { ({ JSDOM } = await import('jsdom')); } catch (e) {}
if (JSDOM) {
  const html = fs.readFileSync(ROOT + 'public/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
  const app = fs.readFileSync(ROOT + 'public/app.js', 'utf8').replace(/^const SB_LIB = .*$/m, 'const SB_LIB = async () => () => window.__sb;');
  const dom = new JSDOM(html, { url: 'https://pipocacomfeijao.com.br/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, sleep = (ms) => new Promise((rr) => setTimeout(rr, ms));
  w.__sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1', email: 'novo@ex.com' } } } }), onAuthStateChange() {}, signOut: async () => {} }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }), upsert: async () => ({}) }) };
  const Rr = (b, s = 200) => ({ ok: s < 400, status: s, json: async () => b, text: async () => JSON.stringify(b) });
  const POSTS = [];
  w.fetch = async (url, o = {}) => { const p = String(url);
    if (p.startsWith('/api/config')) return Rr({ supabaseUrl: 'x', supabaseAnonKey: 'y' });
    if (p.startsWith('/api/me')) return Rr({ loggedIn: true, active: false, email: 'novo@ex.com', nick: null, regras: false, picks: {} });
    if (p.startsWith('/api/nome')) { const b = JSON.parse(o.body); POSTS.push(b); return b.nick === 'Usado' ? Rr({ error: 'nome', msg: 'Esse nome de usuário já está em uso. Escolha outro.' }, 409) : Rr({ ok: true, nick: b.nick }); }
    return Rr({}); };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} }); w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.requestAnimationFrame = (f) => setTimeout(f, 0);
  try { w.eval(app); } catch (e) { console.log('erro ao carregar:', e.message); }
  await sleep(600);
  const d = w.document, dn = d.getElementById('dNome');
  ok(dn && dn.open && /Escolha seu nome de usuário/.test(d.getElementById('nmTit').textContent) && /servir|aparecer em tudo/.test(dn.textContent) && dn.querySelector('.mdx').hidden, 'conta sem nome: abre "Escolha seu nome de usuário", com a explicação e sem botão de fechar');
  const ev = new w.Event('cancel', { cancelable: true }); dn.dispatchEvent(ev);
  ok(ev.defaultPrevented, 'na primeira vez, Esc não fecha');
  ok(!d.getElementById('nmDepois').hidden, '1ª vez: tem o botão "Escolher depois" (10/12/2026)');
  d.getElementById('nmIn').value = 'Usado'; d.getElementById('nmForm').dispatchEvent(new w.Event('submit', { cancelable: true })); await sleep(50);
  ok(dn.open && /em uso/.test(d.getElementById('nmMsg').textContent), 'nome em uso: avisa e continua aberta');
  d.getElementById('nmIn').value = 'Cine Novo'; d.getElementById('nmForm').dispatchEvent(new w.Event('submit', { cancelable: true })); await sleep(50);
  ok(!dn.open && POSTS.at(-1).nick === 'Cine Novo', 'salva o nome e fecha');
  ok(/Cine Novo/.test(d.getElementById('acct').textContent) && !/novo@ex\.com/.test(d.getElementById('acct').textContent) && d.querySelector('#acct [data-trocar-nome]'), 'topo mostra o nome (não o e-mail), com o ✏️ para trocar');
  d.querySelector('#acct [data-trocar-nome]').click(); await sleep(20);
  ok(dn.open && /Trocar nome de usuário/.test(d.getElementById('nmTit').textContent) && d.getElementById('nmIn').value === 'Cine Novo' && !dn.querySelector('.mdx').hidden, '✏️ abre a troca de nome, já preenchida e com botão de fechar');
} else console.log('(jsdom ausente: parte de tela pulada)');
// 10/12/2026: "Escolher depois" e pedido de novo ao escrever na comunidade
{
  const APP = fs.readFileSync(ROOT + 'public/app.js', 'utf8');
  ok(/LS\.get\('pcf:nomeDepois', false\)\) pedirNome\(true\)/.test(APP) && /LS\.set\('pcf:nomeDepois', true\)/.test(APP), 'Escolher depois: não pede de novo ao abrir o site');
  ok(/data-escolher-nome>Escolher meu nome/.test(APP) && /pedirNome\('escrever'\)/.test(APP), 'na comunidade, sem nome: botão que reabre a janela do nome');
}
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
