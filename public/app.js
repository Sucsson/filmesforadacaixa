// Biblioteca de login carregada só quando precisa (08/12/2026): antes, o import no topo travava o app.js inteiro até a CDN responder,
// e a página aparecia como visitante por alguns instantes ao atualizar.
const SB_LIB = () => import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm').then((m) => m.createClient);

// ---------- utilidades ----------
if (location.hostname.endsWith('.pages.dev')) location.replace('https://pipocacomfeijao.com.br' + location.pathname + location.search + location.hash);
// 6F: ao atualizar a página, ela começa no topo (o navegador não devolve a rolagem antiga).
try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
if (!location.hash) scrollTo(0, 0);
addEventListener('pageshow', (e) => { if (e.persisted && !location.hash) scrollTo(0, 0); });
// 10/12/2026 (André, D6): zoom liberado por acessibilidade (antes o gesto de pinça era cancelado aqui).
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// 10/12/2026 (André): por enquanto, nenhuma função de conversa entre usuários: sem Discussões e sem respostas em resenhas.
// Mesma chave do servidor (CONVERSA em functions/_comunidade.js). Para religar, true nos dois.
const CONVERSA = false;
let RVC = {}; // resenhas/discussões por filme: selo do 💬 e número no alto do card (declarado cedo: o card sorteado é desenhado antes)
const LS = {
  get(k, def) { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};

// ---------- estado ----------
let D = [];                 // acervo (só chega para assinantes)
let ME = { loggedIn: false, active: false, admin: false };
let SESSION = null;
let RWD = { gift: 0, anual: 5, mensal: 3, review: 0, firstReview: 2, firstLines: 7, discussion: 5, discussionPeople: 3, referral: 10 }; // recompensas públicas (vêm de /api/config)
let MK = LS.get('filmes-marcas', {}) || {};        // avaliações {titulo: 'bom'|'ruim'}
let SV = new Set(LS.get('filmes-lista', []));      // minha lista (títulos)
let SVD = LS.get('filmes-lista-dados', {}) || {};  // dados dos filmes salvos no modo grátis
let FAV = new Set();                               // Favoritos do Público: os mais bem avaliados pelos usuários (servidor)
let tab = 'all';
// 10/12/2026 (Ciclo 2): "Minhas descobertas" = filmes que a plataforma te indicou: curador no chat (vem do histórico do servidor),
// sorteio pelo gosto, sorteios e ingresso da trilha (estes três ficam neste aparelho, em pcf:desc). Mais recentes primeiro.
const DESC_LBL = { curador: '💬 Indicado pelo curador', gosto: '🫘 Sorteado pelo seu gosto', sorteio: '🎲 Sorteado', trilha: '🎟️ Ingresso da trilha' };
const descAdd = (t, o) => { if (!t) return; const m = LS.get('pcf:desc', {}) || {}; m[t] = { o, at: Date.now() }; const k = Object.keys(m); if (k.length > 300) k.sort((a, b) => m[a].at - m[b].at).slice(0, k.length - 300).forEach((x) => delete m[x]); LS.set('pcf:desc', m); };
function descMap() {
  const m = new Map(Object.entries(LS.get('pcf:desc', {}) || {}));
  for (const msg of CHM) if (msg.role !== 'user') for (const fl of msg.films || []) { const t = fl && (fl.t || fl[0]); const at = Date.parse(msg.at || '') || 0; if (t && (!m.has(t) || m.get(t).at < at)) m.set(t, { o: 'curador', at }); }
  return m;
}
let DESC = new Map();
let AVF = ''; // dentro de "avaliados": '' todos, 'bom' 👍, 'ruim' 👎
const KEEP = new Set();
const FULL = () => ME.admin || ME.active;
// Filtro da curadoria por Grau de feijão: faixas 1–3, 4–6, 7–8, 9–10 (só filmes com grau publicado)
const GF_FX = { 1: [1, 3], 4: [4, 6], 7: [7, 8], 9: [9, 10] };
const gfFaixa = (d, v) => { const g = +d[22] || 0, f = GF_FX[v]; return !!f && g >= f[0] && g <= f[1]; };
// Classificação indicativa: o site mostra SÓ o selo 18 (d[23] = '18' quando confirmado no Brasil). As outras faixas, a pessoa pergunta ao chat.
// Classificação desligada (10/12/2026): nada de selo nem filtro 18+, mesmo com catálogo antigo guardado no navegador.
const CI_SITE = false;
const ciOf = (d) => (CI_SITE && d && d[23] === '18' ? '18' : '');
// Aviso de conteúdo pesado (10/12/2026): d[24] = motivos ('' na maioria). Veja functions/_pesado.js.
const avisoHTML = (d) => (d && d[24] ? `<div class="avp" role="note"><span aria-hidden="true">⚠️</span> <b>Conteúdo pesado:</b> ${esc(d[24])}</div>` : '');
const ciOk = (d, v) => (!v ? true : v === 'sem18' ? !ciOf(d) : !!ciOf(d));
const ciHTML = (d) => { if (!ciOf(d)) return ''; const t = 'Classificação indicativa: não recomendado para menores de 18 anos. Dúvida sobre a classificação de outro filme? Pergunte ao chat.';
  return `<span class="ci ci18" title="${t}" aria-label="${t}">18</span>`; };

// ---------- Supabase ----------
let sb = null;
// Entrada pelo link do e-mail (o Supabase lê o token do endereço) e código de confirmação (?v=).
const URL_LOGIN = /access_token=|[?&]code=|token_hash=/.test(location.hash + location.search);
// Navegador embutido de app (Instagram, Facebook, TikTok…): o Google bloqueia o login ali, então o botão do Google não aparece.
const UA = navigator.userAgent || '';
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|FBIOS|Messenger|Threads|TikTok|musical_ly|Bytedance|Snapchat|Pinterest|LinkedInApp|Line\//i.test(UA) || /; wv\)/.test(UA) || (/iPhone|iPad|iPod/.test(UA) && !/Safari\//.test(UA));
const GSVG = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
let GCID = ''; // ID do cliente Google (público). Com ele, o Google volta direto para pipocacomfeijao.com.br
let GOOGLE = false; // login com Google ligado no Supabase e navegador comum (Safari, Chrome…)
{ const t0 = new URLSearchParams(location.search).get('trilha'); if (t0) { if (/^[A-Za-z*]{7}$|^([A-Za-z*]{1,5}-){6}[A-Za-z*]{1,5}$/.test(t0)) { const pv0 = new URLSearchParams(location.search).get('pv'); try { localStorage.setItem('fdc:trilha', JSON.stringify({ a: t0, at: Date.now(), ...(/^[A-Za-z0-9_.-]{20,500}$/.test(pv0 || '') ? { pv: pv0 } : {}) })); } catch (e) {} } const u = new URL(location.href); u.searchParams.delete('trilha'); u.searchParams.delete('pv'); history.replaceState(null, '', u.pathname + u.search + u.hash); } }
{ const v0 = new URLSearchParams(location.search).get('v'); if (v0) { try { localStorage.setItem('fdc:v', JSON.stringify(v0)); } catch (e) {} history.replaceState(null, '', location.pathname + location.hash); } }
// ---------- métricas (Etapa 5B) ----------
// Anônimas: um número aleatório por navegador, sem IP e sem e-mail (o servidor só liga a conta no evento "ativo").
// Cada etapa conta uma vez por dia por navegador. A origem é a da primeira visita (Instagram, indicação…).
// Membros online (08/12/2026): enquanto a aba está visível, um sinal por minuto (anônimo: sid + tipo de conta + área).
// O dono não manda. Painel › "membros online" conta os sinais dos últimos 2 minutos.
function pulso() {
  try {
    if (document.hidden || /bot|headless/i.test(UA) || ME.admin) return;
    const k = SESSION ? (FULL() ? 'assinante' : 'gratis') : 'visitante';
    const dlg = (id) => { const d = document.getElementById(id); return !!(d && d.open); };
    const p = dlg('dChat') ? 'chat' : dlg('dTrilha') ? 'trilha' : document.body.classList.contains('cmode') ? 'comunidade' : 'catalogo';
    fetch('/api/presenca', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', ...(SESSION && SESSION.access_token ? { authorization: 'Bearer ' + SESSION.access_token } : {}) }, body: JSON.stringify({ sid: MSID, k, p }) }).catch(() => {});
  } catch (e) {}
}
if (!/jsdom/i.test(UA)) { setInterval(pulso, 60e3); setTimeout(pulso, 4000); } // (nos testes em jsdom o relógio não roda)
document.addEventListener('visibilitychange', () => { if (!document.hidden) pulso(); });
const MSID = (() => { let s = LS.get('fdc:sid', ''); if (!/^[A-Za-z0-9]{16,40}$/.test(s)) { const a = crypto.getRandomValues(new Uint8Array(16)); s = [...a].map((b) => (b % 36).toString(36)).join('') + Date.now().toString(36); LS.set('fdc:sid', s); } return s; })();
const MSRC = (() => {
  let s = LS.get('fdc:src', ''); if (s) return s;
  const q = new URLSearchParams(location.search), u = (q.get('utm_source') || '').toLowerCase(), r = (document.referrer || '').toLowerCase();
  const ext = r && !r.includes(location.hostname);
  s = /insta|^ig$/.test(u) || /Instagram/i.test(UA) || /instagram\.com/.test(r) ? 'instagram'
    : /tiktok/.test(u) || /TikTok|musical_ly|Bytedance/i.test(UA) || /tiktok\.com/.test(r) ? 'tiktok'
    : /face|^fb$/.test(u) || /FBAN|FBAV|FB_IAB/i.test(UA) || /facebook\.com/.test(r) ? 'facebook'
    : /whats/.test(u) || /WhatsApp/i.test(UA) || /whatsapp/.test(r) ? 'whatsapp'
    : /youtube|^yt$/.test(u) || /youtube\.com|youtu\.be/.test(r) ? 'youtube'
    : q.get('ref') ? 'indicacao' : u === 'google' || /google\./.test(r) ? 'google' : u || ext ? 'outro' : 'direto';
  LS.set('fdc:src', s); return s;
})();
// Fase 2 do painel: aparelho e origem completa da 1ª visita (UTM, domínio de onde veio, página de entrada).
// Guardados no navegador e mandados junto com a visita, o login e a assinatura, para a origem chegar até a conta.
const MDEV = /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1) ? 'tablet'
  : /Mobi|iPhone|iPod|Android|Windows Phone|BlackBerry|Opera Mini/i.test(UA) ? 'celular' : 'computador';
const MATTR = (() => {
  let a = LS.get('fdc:attr', null); if (a && a.d) return a;
  const q = new URLSearchParams(location.search), g = (k) => (q.get(k) || '').slice(0, 80);
  let rf = ''; try { const h = document.referrer ? new URL(document.referrer).hostname : ''; if (h && h !== location.hostname) rf = h; } catch (e) {}
  a = { us: g('utm_source'), um: g('utm_medium'), uc: g('utm_campaign'), ut: g('utm_content'), uk: g('utm_term'), rf, lp: location.pathname, dv: MDEV, d: new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10) };
  LS.set('fdc:attr', a); return a;
})();
// r = objeto do evento (filme, busca, filtro). Cada combinação conta uma vez por dia neste navegador.
// 11/12/2026 (Ciclo 3): ações de assinante que contam como uso (para o funil saber o 1º uso depois de assinar)
const USO_K = new Set(['sorteio', 'sorteio_gosto', 'salvar', 'avaliar', 'onde', 'bastidores', 'compartilhar']);
const TRACK_AUTH = new Set(['ativo', 'uso', 'assinar']);
function track(k, s = 0, r = '') {
  try { if (USO_K.has(k) && !(k === 'sorteio' && s !== 1) && SESSION && FULL()) track('uso'); } catch (e) {}
  try {
    const day = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), key = k + ':' + s + (r ? ':' + r : '');
    let m = LS.get('fdc:mt', null); if (!m || m.d !== day) m = { d: day, k: [] };
    if (m.k.includes(key)) return; m.k.push(key); if (m.k.length > 400) m.k = m.k.slice(-400); LS.set('fdc:mt', m);
    const b = { sid: MSID, k, s, src: MSRC, dev: MDEV };
    if (r) b.r = String(r).slice(0, 120);
    if (k === 'visita' || k === 'ativo') b.a = MATTR;
    fetch('/api/track', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', ...(TRACK_AUTH.has(k) ? authHeaders() : {}) }, body: JSON.stringify(b) }).catch(() => {});
  } catch (e) {}
}
// 11/12/2026 (briefing, seção 14): teste A/B. Cada navegador cai sempre na mesma versão (mesma conta de functions/_ab.js).
function abVersao(id, sid) { let h = 0x811c9dc5; const s = id + ':' + sid; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h % 2 ? 'B' : 'A'; }
let AB = null;
function abAplicar(t) {
  if (!t || !t.id || !t.versoes) return;
  const v = abVersao(t.id, MSID); AB = { id: t.id, v };
  for (const [sel, txt] of t.versoes[v] || []) document.querySelectorAll(sel).forEach((el) => { const n = [...el.childNodes].reverse().find((x) => x.nodeType === 3 && x.textContent.trim()); if (n) n.textContent = txt; else el.append(txt); });
  track('ab', 0, t.id + ':' + v);
}
async function initSupabase() {
  const [cfg, createClient] = await Promise.all([fetch('/api/config').then((r) => r.json()), SB_LIB()]);
  CH.on = cfg.chat !== false; $('chatFab').hidden = !CH.on; if (cfg.rewards) RWD = cfg.rewards;
  try { abAplicar(cfg.ab); } catch (e) {}
  GCID = cfg.googleClientId || '';
  GOOGLE = !!cfg.google && !IN_APP; document.querySelectorAll('[data-gsi]').forEach((x) => { x.hidden = !GOOGLE; });
  sb = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const { data } = await sb.auth.getSession();
  SESSION = data.session;
  sb.auth.onAuthStateChange((_ev, session) => {
    const changed = (session && session.user && session.user.id) !== (SESSION && SESSION.user && SESSION.user.id);
    SESSION = session;
    if (changed) refreshMe();
  });
  // Entrou (ou saiu) em outra aba, por exemplo pelo link do e-mail: esta aba percebe e se atualiza sozinha.
  addEventListener('storage', (e) => { if (!e.key || /^sb-.*-auth-token/.test(e.key)) syncAuth(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncAuth(); });
  addEventListener('focus', syncAuth);
}
async function syncAuth() {
  if (!sb) return;
  try {
    const { data } = await sb.auth.getSession(), s = data && data.session;
    if ((s && s.user && s.user.id) === (SESSION && SESSION.user && SESSION.user.id)) return;
    SESSION = s; await refreshMe();
  } catch (e) {}
}
const authHeaders = () => (SESSION && SESSION.access_token ? { authorization: `Bearer ${SESSION.access_token}` } : {});
const api = (path, opts = {}) => fetch(path, { ...opts, headers: { 'content-type': 'application/json', ...authHeaders(), ...(opts.headers || {}) } });

async function refreshMe() {
  let failed = false;
  try { ME = SESSION ? await api('/api/me').then((r) => r.json()) : { loggedIn: false }; } catch (e) { failed = true; ME = LS.get('fdc:me', null) || { loggedIn: false }; }
  // Sessão que o servidor não aceita mais (ex.: encerrada em outro aparelho): tenta renovar; se não der, sai só daqui.
  if (SESSION && !failed && ME && ME.loggedIn === false) {
    let fresh = null; try { const { data } = await sb.auth.refreshSession(); fresh = data && data.session; } catch (e) {}
    if (fresh) { SESSION = fresh; try { ME = await api('/api/me').then((r) => r.json()); } catch (e) {} }
    if (!ME || !ME.loggedIn) { try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {} SESSION = null; ME = { loggedIn: false }; try { localStorage.removeItem('fdc:me'); } catch (e) {} }
  }
  if (!failed) { if (ME.loggedIn) LS.set('fdc:me', ME); else { try { localStorage.removeItem('fdc:me'); } catch (e) {} } }
  // nomes no Brasil (para todos: catálogo, ingressos e listas)
  fetch('/nomes-br.json').then((r) => (r.ok ? r.json() : {})).then((j) => { if (j && typeof j === 'object' && Object.keys(j).length) { NB = j; try { render(); } catch (e) {} } }).catch(() => {});
  if (FULL() && (!D.length || CACHED_CAT)) {
    try { const r = await api('/api/catalog'); if (r.ok) { D = await r.json(); CACHED_CAT = false; initFilters(); LS.set('fdc:cat', D); rvCounts(); } } catch (e) {}
  }
  if (!FULL() && !failed && D.length) { D = []; try { localStorage.removeItem('fdc:cat'); } catch (e) {} }
  if (ME.loggedIn) await loadUserState();
  if (ME.loggedIn) { bindRef(); voltaCompra(); }
  setMode();
  // 10/12/2026: toda conta escolhe um nome de usuário; dá para deixar para depois (aí o pedido volta ao escrever na comunidade)
  if (ME.loggedIn && ME.email && !ME.nick && !LS.get('pcf:nomeDepois', false)) pedirNome(true);
  // Já entrou: a janela "Entrar" (esperando o link do e-mail) não faz mais sentido nesta aba.
  const dl = document.getElementById('dLogin'); if (ME.loggedIn && dl && dl.open) dl.close();
}

// ---------- avaliações e lista sincronizadas ----------
let pushT = null;
function saveLocal() { LS.set('filmes-marcas', MK); LS.set('filmes-lista', [...SV]); LS.set('filmes-lista-dados', SVD); }
function pushState() {
  saveLocal();
  if (!sb || !SESSION) return;
  clearTimeout(pushT);
  pushT = setTimeout(async () => {
    const marks = Object.fromEntries(Object.entries(MK).filter(([, v]) => v === 'bom' || v === 'ruim'));
    try { await sb.from('user_state').upsert({ user_id: SESSION.user.id, marks, lista: [...SV], updated_at: new Date().toISOString() }); } catch (e) {}
  }, 600);
}
async function loadUserState() {
  try {
    const { data } = await sb.from('user_state').select('marks,lista').eq('user_id', SESSION.user.id).maybeSingle();
    if (data) {
      for (const [t, v] of Object.entries(data.marks || {})) if (!(t in MK) && (v === 'bom' || v === 'ruim')) MK[t] = v;
      (data.lista || []).forEach((t) => typeof t === 'string' && SV.add(t));
    }
    pushState();
  } catch (e) {}
}
// ---------- bastidores e ficha técnica (Etapa 4) ----------
// Vêm do servidor junto com o filme: d[19] curiosidade de bastidores, d[20] ficha técnica (só no catálogo do assinante).
// Filme já revelado na conta grátis (ingresso, chat) traz só a curiosidade (f.b).
const TL = [['di', 'Direção'], ['ro', 'Roteiro'], ['el', 'Elenco principal'], ['ps', 'Participações'], ['pr', 'Prêmios e indicações'], ['ba', 'Baseado em'], ['cu', 'Curiosidade de produção']];
const pplOf = (f) => [...String(f.di || '').split(/,| e /), ...String(f.el || '').replace(/\([^)]*\)/g, '').split(';')]
  .map((x) => x.replace(/^\s*(animação:.*|vozes.*)$/i, '').trim()).filter((x) => /\S+\s+\S+/.test(x) && x.length <= 40);
let PPL = null, PPL_D = null; // pessoa da ficha (direção/elenco) -> filmes do catálogo: a "filmografia" dentro do Pipoca com Feijão
function people() {
  if (PPL && PPL_D === D) return PPL;
  PPL = new Map(); PPL_D = D;
  D.forEach((d) => { if (d[20]) for (const n of new Set(pplOf(d[20]))) { const k = norm(n); if (!PPL.has(k)) PPL.set(k, { n, ts: [] }); PPL.get(k).ts.push(d[0]); } });
  return PPL;
}
const hasB = (d) => !!(d && (d[19] || (d[20] && typeof d[20] === 'object')));
function bastHTML(t, b, f) {
  let h = b ? `<p>${esc(b)}</p>` : '';
  if (f && typeof f === 'object') {
    const rows = TL.filter(([k]) => f[k]).map(([k, l]) => `<li><strong>${l}</strong> ${esc(f[k])}</li>`).join('');
    if (rows) h += `<h5>🎞️ Ficha técnica</h5><ul class="tec">${rows}</ul>` + (f.cf ? `<p class="tcf">Ficha com confiança ${esc(f.cf)}: alguns dados ainda podem ser revisados.</p>` : '');
    const also = [...new Set(pplOf(f))].map((n) => { const p = people().get(norm(n)); const o = p ? p.ts.filter((x) => x !== t) : [];
      return o.length ? `<li><strong>${esc(n)}</strong> também em ${o.slice(0, 4).map((x) => `<button type="button" class="tfl" data-find="${esc(x)}">${esc(base(x))}</button>`).join(', ')}</li>` : ''; }).join('');
    if (also) h += `<h5>🔗 Também no catálogo</h5><ul class="tec">${also}</ul>`;
  }
  return h ? `<div class="bst" hidden><b>🎬 Bastidores</b>${h}</div>` : '';
}
// "Também no catálogo": tocar num título leva até ele na lista
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-find]'); if (!b || !FULL()) return;
  if (document.body.classList.contains('cmode')) { history.pushState(null, '', location.pathname + location.search); document.body.classList.remove('cmode'); $('cview').hidden = true; }
  tab = 'all'; KEEP.clear(); FILT.forEach((x) => { x.value = ''; }); q.value = base(b.dataset.find); render(); list.scrollIntoView({ block: 'start' });
});
async function loadFavs() {
  try { const L = await fetch('/api/favs').then((r) => r.json()); FAV = new Set(Array.isArray(L) ? L : []); } catch (e) {}
  render();
}

// ---------- catálogo: filtros ----------
const list = $('list'), q = $('q'), selP = $('pais'), selA = $('ano'), selG = $('grp'), selV = $('vis'), selGe = $('gen'), selN = $('nota'), selC = $('cont'), selDu = $('dur'), selS = $('sent'), selPr = $('prem'), selGf = $('feij'), selO = $('orig'), selW = $('onde'), selCi = $('cind');
const CONT = { 'EUA': 'América do Norte', 'Canadá': 'América do Norte', 'México': 'América do Norte', 'Brasil': 'América do Sul', 'Argentina': 'América do Sul', 'Chile': 'América do Sul', 'Uruguai': 'América do Sul', 'Paraguai': 'América do Sul', 'Colômbia': 'América do Sul', 'Peru': 'América do Sul', 'Japão': 'Ásia', 'Coreia do Sul': 'Ásia', 'Hong Kong': 'Ásia', 'China': 'Ásia', 'Índia': 'Ásia', 'Taiwan': 'Ásia', 'Tailândia': 'Ásia', 'Irã': 'Ásia', 'Austrália': 'Oceania', 'Israel': 'Ásia', 'Nova Zelândia': 'Oceania' };
const ctry = (d) => d[5].split(', ');
const conts = (d) => [...new Set(ctry(d).filter((c) => c !== 'Não identificado').map((c) => CONT[c] || 'Europa'))];
const plats = (d) => (Array.isArray(d[21]) ? d[21] : []); // plataformas confirmadas no Brasil (Etapa 5A)
const gens = (d) => (d[8] === 'Indefinido' ? [] : d[8].split(', '));
const dec = (y) => (y ? Math.floor(y / 10) * 10 : null);
const durOk = (d, v) => { const m = d[11]; if (!v) return true; if (v === 's') return m == null; if (m == null) return false; if (v === 'c') return m <= 40; if (v === '90') return m > 40 && m <= 90; if (v === '120') return m > 90 && m <= 120; return m > 120; };
const st = (d) => MK[d[0]] || '';
// 11/12/2026 (André): nome no Brasil quando o acervo guarda o título original (public/nomes-br.json, editado pelo Painel).
// A chave do filme continua a mesma (listas, notas e resenhas não mudam); só o nome mostrado muda.
let NB = {};
const base = (t) => (NB[t] || t.replace(/\s*\([^()]*\)\s*$/, '')).trim();
const sameT = (a, b) => norm(a).replace(/[^a-z0-9]/g, '') === norm(b).replace(/[^a-z0-9]/g, '');
const disp = (d) => { const b = base(d[0]), o = d[10] || ''; const parts = [d[4] || '', o && !sameT(b, o) ? o : ''].filter(Boolean); return b + (parts.length ? ' (' + parts.join(' · ') + ')' : ''); };
const durTxt = (d) => { const m = d[11]; if (m == null) return 'Série'; const h = Math.floor(m / 60), mm = m % 60; return h ? h + 'h' + (mm ? ' ' + String(mm).padStart(2, '0') + 'min' : '') : mm + ' min'; };
// 10/12/2026 (refino C2): título + (ano) e, quando existe, o título original numa linha pequena abaixo (antes ia no mesmo parêntese do ano).
const dispH = (d) => { const b = base(d[0]), o = d[10] || ''; return esc(b) + (d[4] ? ` <span class="ty">(${d[4]})</span>` : '') + (o && !sameT(b, o) ? `<span class="tor">${esc(o)}</span>` : ''); };
const meta = (d) => [d[5] === 'Não identificado' ? '' : d[5], d[8] === 'Indefinido' ? '' : d[8], (durTxt(d) === 'Série' && /Série/.test(d[8] || '') ? '' : durTxt(d)).replace(/ /g, '\u00a0'), /* 11/12/2026: não repete "Série" (já está no gênero) */ d[9] != null ? 'IMDb\u00a0' + d[9].toFixed(1).replace('.', ',') : ''].filter(Boolean).join(' · '); // 10/12/2026 (refino C3): "1h 32min" e "IMDb 6,9" não quebram no meio
// ---------- Etapa 4: novidades e adaptações literárias ----------
// d[17] = data de inclusão ('' = acervo inicial, que nunca conta como novidade); d[18] = [tipo, obra, autor] da adaptação confirmada.
const DAY = 864e5, NOVO_DIAS = 30; // mesma janela de functions/_inclusao.js (JANELA_DIAS)
const addedAt = (d) => (d && d[17] ? Date.parse(d[17] + 'T12:00:00-03:00') : NaN);
const isNew = (d) => { const t = addedAt(d), a = Date.now() - t; return t === t && a <= NOVO_DIAS * DAY && a >= -DAY; };
const LITP = { romance: 'no romance', novela: 'na novela', conto: 'no conto', contos: 'nos contos', livro: 'no livro', 'não ficção': 'no livro de não ficção', 'memórias': 'no livro de memórias' };
const litHTML = (a) => (Array.isArray(a) && a[1] ? `<div class="lit"><span class="tag">📚 Adaptação literária</span>Baseado ${esc(LITP[a[0]] || 'no livro')} <i>${esc(a[1])}</i>, de ${esc(a[2])}</div>` : '');
const nvdHTML = (d) => (isNew(d) ? `<span class="nvd">Novo no catálogo</span>` : '');
// "Onde assistir" abre o quadro do próprio site (só o nome das plataformas com o selo de confirmação). Sem links externos.
const watchUrl = () => '#onde';

const NC = (n) => (ME.admin ? ' (' + n + ')' : ''); // contagens só para o dono
function initFilters() {
  { const cnt = {}; D.forEach((d) => conts(d).forEach((c) => (cnt[c] = (cnt[c] || 0) + 1)));
    selC.innerHTML = '<option value="">Todos os continentes</option>' + ['América do Norte', 'América do Sul', 'Europa', 'Ásia', 'Oceania'].filter((k) => cnt[k]).map((k) => `<option value="${k}">${k}${NC(cnt[k])}</option>`).join(''); }
  // Onde assistir: só plataformas com confirmação em dia (d[21]). "Sem confirmação" não vira opção: não quer dizer indisponível.
  { const cnt = {}; D.forEach((d) => plats(d).forEach((p) => (cnt[p] = (cnt[p] || 0) + 1)));
    const ks = Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x] || x.localeCompare(y, 'pt')), cur = selW.value;
    selW.innerHTML = '<option value="">▶ Onde assistir: todos</option>' + (ks.length ? `<option value="*">✓ Em alguma plataforma${NC(D.filter((d) => plats(d).length).length)}</option>` + ks.map((k) => `<option value="${esc(k)}">✓ ${esc(k)}${NC(cnt[k])}</option>`).join('') : '');
    selW.value = [...selW.options].some((o) => o.value === cur) ? cur : ''; }
  { const cnt = {}; D.forEach((d) => ctry(d).forEach((c) => (cnt[c] = (cnt[c] || 0) + 1)));
    const ks = Object.keys(cnt).filter((k) => k !== 'Não identificado').sort((x, y) => x.localeCompare(y, 'pt'));
    selP.innerHTML = '<option value="">Todos os países</option><option value="!EUA">Fora dos EUA</option>' + ks.map((k) => `<option value="${esc(k)}">${esc(k)}${NC(cnt[k])}</option>`).join(''); }
  { const ds = [...new Set(D.map((d) => dec(d[4])))].filter((x) => x !== null).sort((x, y) => x - y);
    const yrs = [...new Set(D.map((d) => d[4]).filter(Boolean))].sort((x, y) => y - x);
    selA.innerHTML = '<option value="">Todos os anos</option><optgroup label="Década">' + ds.map((x) => `<option value="d${x}">${x < 1950 ? 'Antes de 1950' : x + '–' + (x + 9)}</option>`).join('') + '</optgroup><optgroup label="Ano">' + yrs.map((y) => `<option value="y${y}">${y}</option>`).join('') + '</optgroup>'; }
  { const cnt = {}; D.forEach((d) => gens(d).forEach((g) => (cnt[g] = (cnt[g] || 0) + 1)));
    selGe.innerHTML = '<option value="">Todos os gêneros</option>' + Object.keys(cnt).sort((x, y) => x.localeCompare(y, 'pt')).map((k) => `<option value="${esc(k)}">${esc(k)}${NC(cnt[k])}</option>`).join(''); }
  { const r = D.map((d) => d[9]); const c = (f) => r.filter(f).length;
    const L = { '': 'Todas as notas IMDb' + NC(D.length), '8': 'IMDb 8 ou mais' + NC(c((x) => x != null && x >= 8)), '7': 'IMDb 7 ou mais' + NC(c((x) => x != null && x >= 7)), '6': 'IMDb 6 ou mais' + NC(c((x) => x != null && x >= 6)), '-6': 'IMDb abaixo de 6' + NC(c((x) => x != null && x < 6)), 'none': 'Sem nota' + NC(c((x) => x == null)) };
    for (const o of selN.options) o.textContent = L[o.value]; }
  for (const o of selS.options) { if (!o.dataset.l) o.dataset.l = o.textContent; o.textContent = o.dataset.l + (o.value ? NC(D.filter((d) => (d[12] || '').includes(o.value)).length) : ''); }
  for (const o of selGf.options) { if (!o.dataset.l) o.dataset.l = o.textContent; o.textContent = o.dataset.l + (o.value ? NC(D.filter((d) => gfFaixa(d, o.value)).length) : ''); }
  for (const o of selPr.options) { if (!o.dataset.l) o.dataset.l = o.textContent; o.textContent = o.dataset.l + (o.value ? NC(D.filter((d) => (d[13] || '').includes(o.value)).length) : ''); }
  for (const o of selO.options) { if (!o.dataset.l) o.dataset.l = o.textContent; o.textContent = o.dataset.l + (o.value ? NC(D.filter((d) => d[18]).length) : ''); }
  for (const o of selV.options) if (o.value === 'novo') { if (!o.dataset.l) o.dataset.l = o.textContent; o.textContent = o.dataset.l + NC(D.filter(isNew).length); }
  { const L = { '': 'Com e sem 18+', sem18: 'Sem filmes 18+', '18': 'Só filmes 18+' };
    for (const o of selCi.options) o.textContent = L[o.value] + NC(D.filter((d) => ciOk(d, o.value)).length);
    if (!CI_SITE) selCi.value = '';
    selCi.hidden = !CI_SITE || (!D.some((d) => ciOf(d)) && !selCi.value); } // sem nenhum filme classificado, o filtro não aparece
  { const L = { '': 'Todas as durações', c: 'Curtas (até 40 min)', '90': 'Até 1h30', '120': 'De 1h30 a 2h', '121': 'Mais de 2h', s: 'Séries' };
    for (const o of selDu.options) o.textContent = L[o.value] + NC(D.filter((d) => durOk(d, o.value)).length); }
}

function ok(d, t) {
  const v = selV.value, x = st(d);
  if (v === 'fav') { if (!FAV.has(d[0])) return false; }
  if (v === 'novo' && !isNew(d)) return false;
  if (selO.value === 'lit' && !d[18]) return false;
  if (tab === 'aval' && !x && !KEEP.has(d[0])) return false;
  if (tab === 'aval' && AVF && x !== AVF && !KEEP.has(d[0])) return false;
  if (tab === 'fav' && !FAV.has(d[0])) return false;
  if (tab === 'lista' && !SV.has(d[0]) && !KEEP.has(d[0])) return false;
  if (tab === 'desc' && !DESC.has(d[0])) return false;
  if (selGe.value && !gens(d).includes(selGe.value)) return false;
  if (!durOk(d, selDu.value)) return false;
  if (!ciOk(d, selCi.value)) return false;
  if (selS.value && !(d[12] || '').includes(selS.value)) return false;
  if (selPr.value && !(d[13] || '').includes(selPr.value)) return false;
  if (selGf.value && !gfFaixa(d, selGf.value)) return false;
  if (selC.value && !conts(d).includes(selC.value)) return false;
  if (selW.value && !(selW.value === '*' ? plats(d).length : plats(d).includes(selW.value))) return false;
  const nv = selN.value, r = d[9];
  if (nv === 'none' && r != null) return false;
  if (nv && nv !== 'none') { if (r == null) return false; const lim = +nv; if (lim > 0 ? r < lim : r >= -lim) return false; }
  if (v === 'nao' && x) return false;
  if ((v === 'bom' || v === 'ruim') && x !== v) return false;
  if (t && !norm(d[0] + ' ' + (NB[d[0]] || '') + ' ' + (d[10] || '') + ' ' + d[7]).includes(t)) return false;
  const p = selP.value;
  if (p === '!EUA') { if ((ctry(d).includes('EUA') && ctry(d).length === 1) || d[5] === 'Não identificado') return false; }
  else if (p && !ctry(d).includes(p)) return false;
  const a = selA.value;
  if (a[0] === 'd') { const y = +a.slice(1); if (y < 1950 ? !(d[4] && d[4] < 1950) : dec(d[4]) !== y) return false; }
  if (a[0] === 'y' && d[4] !== +a.slice(1)) return false;
  return true;
}

const THUMB = '<svg class="ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 10v10H4.5A1.5 1.5 0 0 1 3 18.5v-7A1.5 1.5 0 0 1 4.5 10H7zm0 0l3.6-6.3a1.9 1.9 0 0 1 3.5 1.2L13.4 9h5.1a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.3 20H7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const STAR = (w) => `<svg class="ic star${w < 20 ? ' sm' : ''}" viewBox="0 0 24 24" width="${w}" height="${w}" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.6l-5.3 2.9 1.1-5.9-4.4-4.1 6-.8z" fill="#f2b41f" stroke="#c98a07" stroke-width="1.3" stroke-linejoin="round"/></svg>`;
const TICK = '<svg class="tick" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const LBL = { bom: THUMB.replace('width="20" height="20"', 'width="14" height="14"'), ruim: THUMB.replace('width="20" height="20"', 'width="14" height="14" style="transform:scaleY(-1)"') };

// Grau de feijão (d[22], 1 a 10): o quanto o filme foge do convencional. Não é nota de qualidade. 0 = ainda não revisado (não aparece).
const GF_TIP = 'Grau de feijão: o quanto o filme foge do cinema convencional (1 = mais perto do comum, 10 = extremamente inesperado). Não é nota de qualidade.';
// Mascote do feijão: grão vinho em formato de rim, com o "olhinho" claro na curva, olhos grandes e sorriso de lado
const BEAN = '<svg class="bean" viewBox="0 0 40 48" aria-hidden="true"><defs><radialGradient id="bnG" cx="32%" cy="26%" r="80%"><stop offset="0" stop-color="#c7484a"/><stop offset=".5" stop-color="#932328"/><stop offset="1" stop-color="#561015"/></radialGradient><radialGradient id="bnH" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff3df"/><stop offset="1" stop-color="#e7c9a8"/></radialGradient></defs><path d="M19.5 2.5C29.5 2.5 36 9 35.2 16.8c-.4 3.8-3.6 5.6-4.2 8.2-.6 2.7 3.4 5 3.4 10.3C34.4 42.2 28 46 19.6 46 9.8 46 4.2 38.6 4.2 25 4.2 11.2 9.6 2.5 19.5 2.5z" fill="url(#bnG)" stroke="#3d0a0d" stroke-width="1.3" stroke-linejoin="round"/><ellipse cx="30.6" cy="25.2" rx="1.9" ry="4" transform="rotate(8 30.6 25.2)" fill="url(#bnH)" stroke="#5a1014" stroke-width=".8"/><path d="M30.9 22.4v5.6" stroke="#9a5a4a" stroke-width=".7" stroke-linecap="round"/><path d="M10.2 12.5c1.8-4 5-6.2 8.8-6.5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".38"/><circle cx="9.1" cy="16.6" r="1.2" fill="#fff" opacity=".38"/><path d="M10.4 15.2c1.7-1.5 3.9-1.8 5.8-.8M20.6 13.6c1.9-1.1 4-1 5.6.4" fill="none" stroke="#2b0608" stroke-width="1.5" stroke-linecap="round"/><ellipse cx="13.6" cy="20.4" rx="3.6" ry="3.9" fill="#fff8ec"/><ellipse cx="23.4" cy="19.6" rx="3.6" ry="3.9" fill="#fff8ec"/><circle cx="14.6" cy="21" r="2" fill="#2b0608"/><circle cx="24.4" cy="20.2" r="2" fill="#2b0608"/><circle cx="15.3" cy="20.2" r=".7" fill="#fff"/><circle cx="25.1" cy="19.4" r=".7" fill="#fff"/><ellipse cx="9.8" cy="27" rx="2.6" ry="1.5" fill="#ff7a7a" opacity=".35"/><ellipse cx="26.6" cy="26.2" rx="2.4" ry="1.4" fill="#ff7a7a" opacity=".35"/><path d="M13.8 28.2c3 2.4 7.6 2.4 10.6-.8" fill="none" stroke="#2b0608" stroke-width="1.6" stroke-linecap="round"/><path d="M23.6 26.6l1.6.9" stroke="#2b0608" stroke-width="1.3" stroke-linecap="round"/></svg>';
// Selo do Grau de feijão: mascote + nota + medidor de 10 grãos (sem texto: o mascote já diz o que é)
const grauHTML = (d) => { const g = +d[22] || 0; if (!(g >= 1 && g <= 10)) return '';
  const lv = g >= 9 ? 'h' : g >= 6 ? 'm' : 'l';
  return `<span class="gf g${lv}" title="${GF_TIP}" aria-label="Grau de feijão ${g} de 10"><span class="bw">${BEAN}</span><span class="gn"><b>${g}</b>/10</span><span class="gb" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i${i < g ? ' class="on"' : ''}></i>`).join('')}</span></span>`; };
function item(d, muralArg) { const mural = muralArg === true; // mural: o 💬 leva à página do filme (o painel abre só na lista principal)
  const x = st(d), k = esc(d[0]), fav = FAV.has(d[0]);
  const SAVEB = `<button type="button" class="save" data-v="salvar" aria-pressed="${SV.has(d[0])}" aria-label="${SV.has(d[0]) ? 'Salvo na lista. Tocar para remover' : 'Salvar na lista'}">${SV.has(d[0]) ? TICK : 'Salvar'}</button>`;
  const rvo = !mural && RV && RV.t === d[0];
  return `<li class="${x}${rvo ? ' rvopen' : ''}">${filmArt(d[0], d[13], d[4], d[14], false, fav)}<div class="t">${dispH(d)}${x ? `<span class="st ${x}">${LBL[x]}</span>` : ''}</div>${tab === 'desc' && DESC.has(d[0]) && !mural ? `<p class="dorig">${DESC_LBL[DESC.get(d[0]).o] || ''}${DESC.get(d[0]).at ? ' · ' + new Date(DESC.get(d[0]).at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : ''}</p>` : ''}${synOrPrem(d, 'div')}${avisoHTML(d)}<div class="m">${grauHTML(d)}${ciHTML(d)}${esc(meta(d))}</div>${nvdHTML(d)}${litHTML(d[18])}${premBtn(d)}${premHTML(d)}${hasB(d) ? bastHTML(d[0], d[19], d[20]) : ''}<div class="acts" data-t="${k}"><button type="button" class="ico" data-v="bom" aria-pressed="${x === 'bom'}" aria-label="Gostei">${THUMB}</button><button type="button" class="ico" data-v="ruim" aria-pressed="${x === 'ruim'}" aria-label="Não gostei">${THUMB.replace('aria-hidden="true"', 'aria-hidden="true" style="transform:scaleY(-1)"')}</button>${SAVEB}<a class="watch" href="${watchUrl(d)}" data-onde="${esc(d[0])}">Onde assistir</a><i class="brk"></i>${hasB(d) ? '<button type="button" class="bsb" data-v="bast" aria-expanded="false" aria-label="Bastidores" title="Bastidores">🎬</button>' : ''}${rvBtn(d[0], mural)}${FULL() ? `<button type="button" class="shb" data-share="${k}" aria-label="Compartilhar este filme" title="Compartilhar este filme">📤</button>` : ''}<button type="button" class="corr" data-corrigir="${k}" aria-label="Sugerir correção" title="Viu algo errado? Sugerir correção">✏️</button></div>${rvo ? `<div class="rvx">${rvInner()}</div>` : ''}</li>`;
}

function stats() {
  if (!FULL()) { $('stats').innerHTML = ''; $('sstats').innerHTML = ''; $('avf').hidden = true; $('comuBtn').hidden = true; return; }
  const n = D.filter((d) => st(d)).length, fv = D.filter((d) => FAV.has(d[0])).length;
  // Com filtro ou busca ativos, o card "Todos" mostra quantos filmes correspondem a eles.
  const filt = q.value.trim() || FILT.some((x) => x.value);
  DESC = descMap(); const ndesc = D.filter((d) => DESC.has(d[0])).length;
  const t0 = norm(q.value.trim()), keepTab = tab; tab = 'all'; const nf = filt ? D.filter((d) => ok(d, t0)).length : D.length; tab = keepTab;
  $('stats').innerHTML = `<button type="button" class="stat tab" data-tab="all" aria-pressed="${tab === 'all'}"><b>${ME.admin ? nf : 'Todos'}</b><span>${ME.admin ? (filt ? (nf === 1 ? 'título no filtro' : 'títulos no filtro') : 'títulos') : 'os filmes'}</span></button><button type="button" class="stat tab" data-tab="aval" aria-pressed="${tab === 'aval'}"><b>${n}</b><span>avaliados</span></button><button type="button" class="stat tab" data-tab="lista" aria-pressed="${tab === 'lista'}"><b>${D.filter((d) => SV.has(d[0])).length}</b><span>minha lista</span></button><button type="button" class="stat tab" data-tab="desc" aria-pressed="${tab === 'desc'}"><b>${ndesc}</b><span>descobertas</span></button>`;
  const cb = $('comuBtn'); cb.hidden = false; cb.classList.toggle('on', document.body.classList.contains('cmode')); cb.setAttribute('aria-label', document.body.classList.contains('cmode') && matchMedia('(max-width:899px)').matches ? 'Voltar ao catálogo' : 'Comunidade');
  // Faixa que fica no topo ao rolar: títulos no filtro, avaliados e minha lista
  const nb = D.filter((d) => st(d) === 'bom').length, nr = D.filter((d) => st(d) === 'ruim').length, nl = D.filter((d) => SV.has(d[0])).length;
  $('sstats').innerHTML = `<button type="button" class="sst" data-tab="all" aria-pressed="${tab === 'all'}"><b>${ME.admin ? nf : '🎬'}</b> ${ME.admin ? (filt ? 'no filtro' : 'títulos') : (filt ? 'no filtro' : 'todos')}</button><button type="button" class="sst" data-tab="aval" aria-pressed="${tab === 'aval'}"><b>${n}</b> avaliados</button><button type="button" class="sst" data-tab="lista" aria-pressed="${tab === 'lista'}"><b>${nl}</b> lista</button><button type="button" class="sst" data-tab="desc" aria-pressed="${tab === 'desc'}"><b>${ndesc}</b> descobertas</button>`;
  const avf = $('avf'); avf.hidden = tab !== 'aval';
  avf.innerHTML = `<button type="button" data-avf="" aria-pressed="${AVF === ''}">Todos <b>${n}</b></button><button type="button" data-avf="bom" aria-pressed="${AVF === 'bom'}">👍 Gostei <b>${nb}</b></button><button type="button" data-avf="ruim" aria-pressed="${AVF === 'ruim'}">👎 Não gostei <b>${nr}</b></button>`;
}

function render() {
  stats(); showClr();
  if (!FULL()) { list.innerHTML = ''; return; }
  const t = norm(q.value.trim());
  const rows = D.filter((d) => ok(d, t)).sort((x, y) => (tab === 'desc' ? (DESC.get(y[0]) || {}).at - (DESC.get(x[0]) || {}).at : 0) || x[0].localeCompare(y[0], 'pt', { sensitivity: 'base', numeric: true }));
  const g = selG.value; let groups = [];
  if (g === 'fonte') groups = [['', rows]];
  else if (g === 'cont') { const m = {}; rows.forEach((d) => { const cs = conts(d); (cs.length ? cs : ['Continente não identificado']).forEach((c) => (m[c] = m[c] || []).push(d)); });
    groups = ['América do Norte', 'América do Sul', 'Europa', 'Ásia', 'Oceania', 'Continente não identificado'].filter((k) => m[k]).map((k) => [k, m[k]]); }
  else if (g === 'pais') { const m = {}; rows.forEach((d) => ctry(d).forEach((c) => (m[c] = m[c] || []).push(d)));
    groups = Object.keys(m).sort((x, y) => (x === 'Não identificado' ? 1 : y === 'Não identificado' ? -1 : m[y].length - m[x].length || x.localeCompare(y, 'pt'))).map((k) => [k, m[k]]); }
  else { const m = {}; rows.forEach((d) => { const k = d[4] ? (d[4] < 1950 ? 1900 : dec(d[4])) : '?'; (m[k] = m[k] || []).push(d); });
    groups = Object.keys(m).sort((x, y) => (x === '?' ? 1 : y === '?' ? -1 : y - x)).map((k) => [k === '?' ? 'Ano desconhecido' : k == 1900 ? 'Antes de 1950' : k + '–' + (+k + 9), m[k]]); }
  const nv = D.filter((d) => st(d)).length;
  let html = `<p class="keep">${ME.admin ? rows.length + (rows.length === 1 ? ' título · ' : ' títulos · ') : ''}${ME.admin ? 'você' : 'Você'} avaliou ${nv}. Notas IMDb e durações aproximadas: podem diferir um pouco do site.</p>`;
  // Mural "Recém Adicionados do Mês": só com inclusões reais dos últimos 30 dias, sem filtro nem busca ativos
  const novos = D.filter(isNew).sort((a, b) => addedAt(b) - addedAt(a) || a[0].localeCompare(b[0], 'pt'));
  let mural = '';
  if (tab === 'all' && !(q.value.trim() || FILT.some((x) => x.value))) {
    if (novos.length) mural = `<section class="novos" aria-labelledby="nvT"><h2 id="nvT">🆕 Recém Adicionados do Mês</h2><ul>${novos.slice(0, 6).map((d) => item(d, true)).join('')}</ul>${novos.length > 6 ? `<button type="button" class="nvall" data-novos>Ver todos os ${novos.length} recém-adicionados</button>` : ''}</section>`;
    else if (ME.admin) mural = '<p class="keep">🆕 Mural de novidades escondido: nenhum filme entrou no catálogo nos últimos ${NOVO_DIAS} dias (datas em functions/_inclusao.js).</p>';
  }
  html = mural + html;
  for (const [name, rs] of groups) { if (!rs.length) continue; html += (name ? `<h2>${esc(name)}${ME.admin ? ` <span class="note">· ${rs.length}</span>` : ''}</h2>` : '') + `<ul style="margin-top:${name ? 0 : 14}px">` + rs.map(item).join('') + '</ul>'; }
  list.innerHTML = rows.length ? html : tab === 'lista' && !SV.size ? '<p class="empty">Sua lista está vazia. Toque em Salvar num filme para guardá-lo aqui.</p>' : tab === 'aval' && !nv ? '<p class="empty">Você ainda não avaliou nenhum filme.</p>' : tab === 'desc' && !DESC.size ? '<p class="empty">Suas descobertas aparecem aqui: os filmes que o curador te indicar, os do sorteio e o do seu ingresso da trilha.</p>' : '<p class="empty">Nenhum título com esses filtros. <button type="button" class="clr2" data-clear>Limpar filtros</button>' + (q.value.trim() ? ` <button type="button" class="sgb2" data-sugerir="${esc(q.value.trim())}">Não está no acervo? Sugira</button>` : '') + '</p>';
}

function rate(t, v) {
  KEEP.add(t);
  const nx = MK[t] === v ? '' : v;
  if (nx) MK[t] = nx; else delete MK[t];
  if (nx) track('avaliar', nx === 'bom' ? 1 : 2, t);
  pushState(); render();
  if (nx === 'bom') refNudge(t);
}
// 11/12/2026 (Plano de execução do funil, etapa 5): depois de um 👍, convite discreto para indicar o filme a um amigo.
// Só assinante (é quem tem link de indicação), no máximo 1 vez a cada 3 dias neste aparelho, com o valor real da recompensa.
const NUDGE_DIAS = 3;
async function refNudge(t) {
  if (!FULL() || ME.admin || !SESSION) return;
  const last = Number(LS.get('pcf:refnudge', 0)) || 0;
  if (Date.now() - last < NUDGE_DIAS * 864e5 || $('refNudge')) return;
  const r = await refInfo(); if (!r || !r.link || !r.reward) return;
  LS.set('pcf:refnudge', Date.now());
  const el = document.createElement('div'); el.id = 'refNudge'; el.className = 'rnudge'; el.setAttribute('role', 'status');
  el.innerHTML = `<p><b>Gostou?</b> Indique este achado a um amigo cinéfilo. Se ele assinar pelo seu link, você ganha <b>+${r.reward} créditos</b> no chat.</p><div><button type="button" class="ok" data-share="${esc(t)}">📤 Compartilhar este filme</button><button type="button" class="lnk" data-rnx>Agora não</button></div>`;
  el.addEventListener('click', (e) => { if (e.target.closest('[data-rnx],[data-share]')) setTimeout(() => el.remove(), 0); });
  document.body.appendChild(el); track('indique_convite', 0, t);
  setTimeout(() => el.remove(), 15000);
}
function toggleSave(t, row) {
  if (SV.has(t)) { SV.delete(t); delete SVD[t]; } else { SV.add(t); if (row && !FULL()) SVD[t] = row; track('salvar', 0, t); ppMark('lista'); }
  pushState();
}
list.addEventListener('click', (e) => {
  if (e.target.closest('.rvx')) { if (e.target.closest('[data-rvx]')) { rvClose(); return; } cClick(e, CX_RV); return; }
  const pb = e.target.closest('.prb'); if (pb) { const box = pb.parentElement.querySelector('.prm'); const open = box.hidden; box.hidden = !open; pb.setAttribute('aria-expanded', open); return; }
  const b = e.target.closest('.acts button'); if (!b) return;
  const t = b.parentElement.dataset.t, v = b.dataset.v;
  if (v === 'rv') { rvToggle(t, b.closest('li')); return; }
  if (v === 'bast') { const box = b.closest('li').querySelector('.bst'); const open = box.hidden; box.hidden = !open; b.setAttribute('aria-expanded', open); if (open) track('bastidores', 0, t); return; }
  if (v === 'salvar') { KEEP.add(t); toggleSave(t); render(); return; }
  rate(t, v);
});
const onTab = (e) => { const b = e.target.closest('[data-tab]'); if (!b) return;
  if (b.dataset.tab === 'comu') { location.hash = '#comunidade'; return; }
  if (document.body.classList.contains('cmode')) history.pushState(null, '', location.pathname + location.search), document.body.classList.remove('cmode'), cview.hidden = true;
  if (tab !== b.dataset.tab) AVF = '';
  tab = b.dataset.tab; KEEP.clear(); render(); };
$('stats').addEventListener('click', onTab); $('sstats').addEventListener('click', onTab);
$('avf').addEventListener('click', (e) => { const b = e.target.closest('[data-avf]'); if (!b) return; AVF = b.dataset.avf; KEEP.clear(); render(); });
// Filtros avançados: abre e fecha; mostra quantos estão em uso
const MORE = [selC, selP, selA, selGe, selDu, selCi, selN, selV, selO, selG];
function moreCount() { const n = MORE.filter((x) => x !== selG && x.value).length + (selG.value && selG.value !== 'fonte' ? 1 : 0); $('moreN').textContent = n ? n : ''; $('moreN').hidden = !n; }
$('more').addEventListener('click', () => { const box = $('fmore'), open = box.hidden; box.hidden = !open; $('more').setAttribute('aria-expanded', open); });
// Ao rolar e os cards do topo sumirem, a faixa compacta aparece na barra fixa.
// 09/12/2026: com folga (histerese). Antes, com uma busca que deixava a página quase do tamanho da tela, compactar a barra
// encurtava a página, o navegador subia a rolagem, a barra voltava ao normal, a página crescia... em ciclo: a tela "travava" piscando.
{ const ST = $('stats'), FOLGA = 48; let stuck = false, raf = 0;
  const check = () => { raf = 0; const r = ST.getBoundingClientRect(); const fundo = r.height ? r.bottom : r.top; // posição do fim dos cards em relação ao topo da tela
    const nv = stuck ? fundo < FOLGA : fundo < -FOLGA; // só gruda depois de passar FOLGA px; só solta ao voltar FOLGA px além
    if (nv !== stuck) { stuck = nv; document.body.classList.toggle('stuck', stuck); } };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(check); }, { passive: true }); addEventListener('resize', check); check(); }
const FILT = [selPr, selS, selGf, selP, selA, selV, selGe, selN, selC, selW, selDu, selCi, selO];
function showClr() { $('clr').hidden = !(q.value.trim() || FILT.some((x) => x.value)); moreCount(); }
function clearFilters() { q.value = ''; FILT.forEach((x) => { x.value = ''; }); render(); }
// Busca e filtros (Fase 2 do painel): a busca conta quando a pessoa para de digitar; o filtro, quando escolhe um valor.
let QT = 0;
q.addEventListener('input', () => { render(); clearTimeout(QT); QT = setTimeout(() => { const v = q.value.trim(); if (v.length >= 2) track('busca', 0, v); }, 1500); });
[selPr, selS, selGf, selP, selA, selG, selV, selGe, selN, selC, selW, selDu, selCi, selO].forEach((x) => x.addEventListener('change', () => { render(); if (x.value) track('filtro', 0, (x.id || 'filtro') + '=' + x.value); }));
$('clr').addEventListener('click', clearFilters);
list.addEventListener('click', (e) => { if (e.target.closest('[data-clear]')) clearFilters(); if (e.target.closest('[data-novos]')) { selV.value = 'novo'; KEEP.clear(); render(); list.scrollIntoView({ block: 'start' }); } });
// botão de voltar ao topo
const topB = $('totop');
addEventListener('scroll', () => { const on = scrollY > 700; document.body.classList.toggle('totopon', on); if (on && topB.hidden) { topB.hidden = false; requestAnimationFrame(() => topB.classList.add('on')); } else if (!on && !topB.hidden) { topB.classList.remove('on'); topB.hidden = true; } }, { passive: true });
topB.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));

// ---------- sorteio ----------
// Assinante: sorteia no acervo completo. Conta grátis: sorteio ILIMITADO de prévias bloqueadas
// (o servidor só manda a categoria temática; título e detalhes nunca chegam ao navegador).
const pickEl = $('pick'), rollB = $('roll'), quotaEl = $('quota');
const SORTEIO_GRATIS = false; // 12/12/2026 (André): sem sorteio de prévias na conta grátis
const rollG = $('rollG'), rgMsg = $('rollGMsg'); let PICKG = LS.get('fdc:pickg', null); // sorteio pelo gosto (tema do card)
let PICK = LS.get('fdc:pick', null); // último sorteio fica até fechar ou sortear de novo
let PREV = LS.get('fdc:prev', null); // última prévia bloqueada da conta grátis
const pl = (n, a, b) => (n === 1 ? a : b);
const PK = () => (ME && ME.picks) || {};
const extraPicks = () => (PK().paid || 0) + (PK().chat_credits || 0); // compradas antes da Etapa 1: valem no chat
const BENEFITS = ['Acesso ao catálogo e às informações completas dos filmes.', 'Atendimento personalizado pelo chat, com 3 créditos todo mês (e 5 de bônus no plano Anual).', 'Bastidores e curiosidades cinematográficas.', 'Possibilidade de salvar filmes na sua lista.', 'Funcionalidades de avaliação.', 'Acesso à comunidade.', 'Publicação de resenhas sobre os filmes do catálogo.', 'HYPAR e reconhecimento pelas suas contribuições.', 'Créditos para o chat ao publicar sua primeira resenha e ao indicar amigos que assinam.'];
const SOON = []; // recompensas e créditos entraram na Etapa 3B (estão em BENEFITS)
// 10/12/2026 (André): mensagem depois das 3 indicações grátis = texto da Ordem de Execução; benefícios antes do preço; CTA "Quero descobrir sem limites".
const PAY_BEN = ['🎲 Descobertas sem limite', '🎬 Catálogo completo', '💬 Chat com o curador', '🎞️ Seu Perfil Cinematográfico'];
// 11/12/2026 (Plano do funil, 7.3): bônus de 1º dia (+DIA1 créditos para quem assina até 24 h depois da trilha; o servidor
// confere pelo horário real da trilha, functions/_creditos.js REWARDS.DIA1). Aqui só o aviso, pelo horário guardado neste aparelho.
const DIA1 = 0, DIA1_H = 24; // 12/12/2026 (André): bônus de 1º dia desligado (o +5 é o do Anual)
const dia1Ate = () => { if (!DIA1) return 0; const t = Number(LS.get('pcf:trilhaAt', 0)) || 0, ate = t + DIA1_H * 3600e3; return t && !FULL() && Date.now() < ate ? ate : 0; };
const dia1HTML = () => { const ate = dia1Ate(); if (!ate) return ''; const d = new Date(ate), hoje = d.toDateString() === new Date().toDateString(); return `<p class="dia1">⚡ Assinando até ${hoje ? 'hoje' : 'amanhã'} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}, você ganha <b>+${DIA1} créditos extras</b> para conversar com o curador.</p>`; };
const paywallHTML = () => `<div class="fbp"><p><b>Você já descobriu três filmes fora do óbvio. Mas o acervo tem muito mais esperando por você.</b></p><p>Com a assinatura, suas descobertas não têm limite: explore o catálogo completo, converse com nosso curador e encontre seu próximo filme sempre que quiser.</p><ul class="fbben">${PAY_BEN.map((b) => `<li>${esc(b)}</li>`).join('')}</ul><button type="button" class="ok" data-paywall>Quero descobrir sem limites</button><p class="fbpr">Planos a partir de R$ 8,33/mês no Anual (R$ 99,90 por ano, à vista).</p>${dia1HTML()}</div>`;
function showQuota() {
  quotaEl.classList.remove('fb');
  rollG.hidden = !FULL();
  rollB.hidden = !FULL() && !SORTEIO_GRATIS; const rw = rollB.closest('.rolls'); if (rw) rw.hidden = !FULL() && !SORTEIO_GRATIS;
  if (!FULL() && !SORTEIO_GRATIS) pickEl.hidden = true;
  if (FULL()) { quotaEl.hidden = !ME.active || ME.admin; rollB.disabled = false;
    if (ME.active && !ME.admin && ME.until) quotaEl.innerHTML = `⭐ Assinante do acervo completo até <b>${new Date(ME.until).toLocaleDateString('pt-BR')}</b>`
      + (ME.migrar ? '<button type="button" class="qmig" id="qMig"><span class="qmsh" aria-hidden="true"></span><span class="qmi" aria-hidden="true">🔄</span><span class="qmt"><b>Renove sua assinatura</b><small>Sem cobrança agora · leva 1 minuto</small></span><span class="qmg">🎁 +5 créditos<small>no plano Anual</small></span><span class="qma" aria-hidden="true">›</span></button>' : '');
    if (ME.migrar && $('qMig')) $('qMig').onclick = () => openApoio(false, ME.migrar);
    try { ppDraw(); } catch (e) {} return; }
  rollB.disabled = false;
  if (!SESSION) { quotaEl.hidden = true; quotaEl.innerHTML = ''; return; } // visitante: só a chamada da trilha
  const P = PK(), pend = P.pend || 0, used = Math.max(0, Math.min(3, P.used || 0) - pend), left = P.left || 0, extra = extraPicks();
  quotaEl.hidden = false; quotaEl.classList.add('fb');
  if (!P.ready) { quotaEl.innerHTML = '<p class="fbh">Carregando suas indicações grátis…</p><div class="fba"><button type="button" class="y" data-trilha>🎟️ Fazer a trilha de 7 perguntas</button></div>'; return; }
  const lab = P.chat_left && P.trilha_done ? ['1ª · trilha', '2ª · chat', '3ª · chat'] : ['1ª · trilha', '2ª · trilha', '3ª · trilha']; // contas antigas seguem com as do chat
  const tk = (u) => `<div class="fbt" aria-label="${u} de 3 indicações grátis usadas">${lab.map((l, i) => `<span class="${i < u ? 'used' : ''}"><i>🎟️</i>${l}</span>`).join('')}</div>`;
  const acts = [];
  if (P.trilha_left) acts.push('<button type="button" class="y" data-trilha>🎟️ Fazer a trilha de 7 perguntas</button>');
  if (P.chat_left || extra) acts.push(`<button type="button" class="${P.trilha_left ? 'w' : 'y'}" data-chat>💬 Pedir indicação ao chat</button>`);
  if (P.trilha_done) acts.push('<button type="button" class="o" data-ticket>Ver minhas indicações</button>');
  // 12/12/2026 (André, funil da Maratona): a conta grátis da trilha vira a página da Maratona (3 vagas, condução e ferramentas)
  if (P.trilha_done && (pend || (!left && !extra && !P.chat_left))) { quotaEl.innerHTML = maraHTML(pend); if (!pend) { track('limite'); track('paywall', 1); } return; }
  let head;
  if (left) head = `Você tem <b>${left} de 3</b> ${pl(left, 'indicação grátis', 'indicações grátis')}${P.trilha_left ? ', ' + pl(left, 'que começa', 'que começam') + ' na trilha de 7 perguntas' : ' pelo chat'}.`;
  else head = extra ? 'Suas 3 indicações grátis já foram usadas.' : '';
  const note = (extra ? `<p class="fbn">Você também tem <b>${extra}</b> ${pl(extra, 'indicação comprada', 'indicações compradas')} antes, que ${pl(extra, 'vale', 'valem')} no chat.</p>` : '')
    + (SORTEIO_GRATIS ? '<p class="fbn">🎲 Sortear prévias é ilimitado e não gasta suas indicações.</p>' : '');
  // 11/12/2026 (André): sem mais indicações, os 3 filmes aparecem no formato do card do assinante, lado a lado (no lugar dos canhotos e do "Ver minhas indicações").
  quotaEl.innerHTML = (left || extra) ? `${tk(used)}<p class="fbh">${head}</p><div class="fba">${acts.join('')}</div>${note}` : `${P.trilha_done || used ? qIndHTML() : tk(used)}${paywallHTML()}`;
  if (!left && !extra) { track('limite'); track('paywall', 1); } // acabaram as 3 indicações grátis: o paywall aparece aqui
}
// ---------- 12/12/2026 (André, funil da Maratona + diretrizes visuais): página da conta grátis ----------
// O ingresso é uma MOLDURA de conquista em volta do CARD ORIGINAL do filme: numeração (01 · 02 · 03), origem (QUIZ · CHAT ·
// FILTROS) e estado (Disponível · Em descoberta · Resgatado). Cada etapa usa a ferramenta original do site: o 2º sai no chat
// (Pergunte ao PCF) e o 3º na barra de filtros (Premissa · Emoção · Grau de feijão), com um passo a passo no próprio lugar.
const MTOOL = ['Quiz', 'Chat', 'Filtros'];
const MSTAT = { disp: 'Disponível', desc: 'Em descoberta', resg: 'Resgatado', bloq: 'Bloqueado' };
var MDESC = -1; // vaga em descoberta enquanto o chat ou os filtros da Maratona estão abertos
const n2 = (i) => '0' + (i + 1);
const MVAZ = ['Encontre pelo Quiz', 'Encontre conversando no Chat', 'Encontre cruzando os Filtros'];
const MBTN = ['Resgatar primeiro ingresso', 'Resgatar segundo ingresso', 'Resgatar terceiro ingresso'];
function mtkHTML(i, f, st, extra = '') {
  const ic = st === 'resg' ? '✓ ' : st === 'bloq' ? '🔒 ' : st === 'desc' ? '<i class="mdot" aria-hidden="true"></i>' : '';
  const body = f ? `<ul class="qcards mtkc">${item(qRow(f), true)}</ul>` : `<div class="mtkv"><span aria-hidden="true">🎟️</span><small>${MVAZ[i]}</small>${extra}</div>`;
  return `<div class="mtk st-${st}" data-i="${i}"><div class="mtkh"><b class="mtkn">${n2(i)}</b><span class="mtko">${MTOOL[i].toUpperCase()}</span><span class="mtkst">${ic}${MSTAT[st]}</span></div><div class="mtkb">${body}</div></div>`;
}
// Progressão sempre à vista (no celular fica presa no topo enquanto a pessoa rola os ingressos): 1/3 → 2/3 → 3/3 e o próximo passo.
function mprogHTML(got) {
  const up = got > (LS.get(QIND_K() + ':got', 0) || 0); LS.set(QIND_K() + ':got', got);
  return `<div class="mprog${up ? ' up' : ''}" role="status" aria-label="${got} de 3 ingressos resgatados"><b class="mpn"><span>${got}</span>/3</b><ol>${[0, 1, 2].map((i) => `<li class="${i < got ? 'ok' : i === got ? 'cur' : ''}"><i>${i < got ? '✓' : n2(i)}</i>${MTOOL[i]}</li>`).join('')}</ol>`
    + (got < 3 ? `<button type="button" class="mpgo" data-ticket>${MDESC === got ? 'Em descoberta…' : `Próximo: ${MTOOL[got]} ›`}</button>` : '') + '</div>';
}
const MARA_BOX = {
  2: ['Seu primeiro filme já está escolhido. Mas e se você pudesse simplesmente conversar sobre o que está procurando e deixar a gente encontrar o próximo?', 'Descubra uma segunda maneira de encontrar seu filme.', 'Resgatar segundo ingresso'],
  1: ['Agora vamos encontrar um filme do seu jeito.', 'Você já descobriu filmes pelo quiz e pela conversa. Agora, experimente escolher exatamente o que deseja encontrar. Vamos cruzar três características para chegar a uma seleção cinematográfica muito mais precisa.', 'Resgatar terceiro ingresso'],
};
function maraHTML(pend) {
  const got = 3 - pend, fs = (LS.get(QIND_K(), null) || []).slice(0, got);
  // busca de novo sempre que faltar filme para a situação atual da conta (a chave muda com a conta e com os ingressos pendentes)
  const lk = QIND_K() + '|' + pend, logado = !!(SESSION && SESSION.user);
  if (fs.length < got && logado && QIND_LOAD !== lk) qLoad(lk);
  const tk = (i) => {
    const f = fs[i];
    if (i < got) {
      if (f) return mtkHTML(i, f, 'resg');
      return QIND_DONE !== lk ? mtkHTML(i, null, 'resg', '<p class="mtkm">Carregando…</p>') : mtkHTML(i, null, 'resg', '<p class="mtkm">Não consegui mostrar este filme agora.</p><button type="button" class="y" data-mrel>Tentar de novo</button>');
    }
    if (i === MDESC) return mtkHTML(i, null, 'desc');
    return i === got ? mtkHTML(i, null, 'disp', `<button type="button" class="y" data-ticket>${MBTN[i]}</button>`) : mtkHTML(i, null, 'bloq');
  };
  const B = MARA_BOX[pend];
  const box = B && MDESC < 0 ? `<div class="mbox"><p><b>${B[0]}</b></p><p>${B[1]}</p><button type="button" class="y" data-ticket>🎟️ ${B[2]}</button></div>` : B ? '' : mfimHTML();
  return `<section class="mara qind${pend ? '' : ' mdone'}" aria-label="Maratona Pipoca com Feijão"><p class="mk">🎟️ Maratona Pipoca com Feijão</p>${mprogHTML(got)}`
    + `<div class="mtks">${[0, 1, 2].map(tk).join('')}</div>${box}</section>`;
}
// Conclusão: os 3 ingressos juntos (acima), o selo MARATONA COMPLETA e o convite com o componente comercial que já existe.
function mfimHTML() {
  const cele = !LS.get(QIND_K() + ':cele', 0); if (cele) LS.set(QIND_K() + ':cele', Date.now());
  return `<div class="mfim2${cele ? ' cele' : ''}"><p class="mstamp" aria-hidden="true"><span>Maratona completa</span></p><h3>Você desbloqueou seu fim de semana sem perder horas caçando o que assistir!</h3>`
    + '<p>Sua Maratona Pipoca com Feijão está completa.</p><p class="m3"><b>Três descobertas. Três filmes. Três maneiras de encontrar o que assistir.</b></p><p class="mprox">Para não perder os próximos que virão…</p>'
    + `${paywallHTML()}</div>`;
}
const maraEl = () => quotaEl.querySelector('.mara');
function maraVer() { showQuota(); const m = maraEl(); if (m && m.scrollIntoView) m.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
// Próxima etapa: 2º no chat original, 3º nos filtros originais.
function maraProx() { const P = PK(); if (P.pend === 2) mcOpen(); else if (P.pend === 1) mfStart(); else maraVer(); }
// O ingresso recém-resgatado "voa" até a sua vaga (breve; nada com movimento reduzido) e a vaga confirma com um brilho.
function mFly(from, i) {
  const go = () => { const t = quotaEl.querySelector(`.mtk[data-i="${i}"]`); if (!t) return; t.classList.add('mjust'); setTimeout(() => t.classList.remove('mjust'), 1600);
    const nx = quotaEl.querySelector(`.mtk[data-i="${i + 1}"]`); if (nx) { nx.classList.add('mnext'); setTimeout(() => nx.classList.remove('mnext'), 2600); } };
  const m = maraEl(); if (!m) return;
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  m.scrollIntoView({ behavior: rm ? 'auto' : 'smooth', block: 'start' });
  setTimeout(() => {
    const t = quotaEl.querySelector(`.mtk[data-i="${i}"]`);
    if (!from || !t || rm || !t.animate) { go(); return; }
    const to = t.getBoundingClientRect(), g = t.cloneNode(true);
    Object.assign(g.style, { position: 'fixed', left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: to.height + 'px', margin: 0, zIndex: 90, pointerEvents: 'none', transformOrigin: 'top left' });
    g.classList.add('mghost'); document.body.append(g); t.style.visibility = 'hidden';
    const sx = from.width / to.width, sy = Math.min(from.height / to.height, sx * 1.4);
    g.animate([{ transform: `translate(${from.left - to.left}px,${from.top - to.top}px) scale(${sx},${sy})`, opacity: 0.85 }, { transform: 'none', opacity: 1 }], { duration: 620, easing: 'cubic-bezier(.2,.7,.2,1)' })
      .finished.then(() => { g.remove(); t.style.visibility = ''; go(); }, () => { g.remove(); t.style.visibility = ''; go(); });
  }, rm ? 0 : 420);
}
async function mResg(n, body) {
  const r = await api('/api/trilha', { method: 'POST', body: JSON.stringify({ resgate: n, ...body }) }); const j = await r.json().catch(() => ({}));
  if (j.picks) { ME.picks = j.picks; LS.set('fdc:me', ME); }
  if (r.ok && j.films) { LS.set(QIND_K(), j.films.slice(0, 3)); const nv = j.films.find((f) => f.t === j.novo); if (nv) descAdd(nv.t, 'trilha'); }
  return { r, j };
}

// ---------- 2º ingresso: no chat ORIGINAL (Pergunte ao PCF), sem IA ----------
// Seção 1: o que a pessoa quer assistir agora (texto ou atalho). Seção 2: uma pergunta para refinar. Depois, o card original
// do filme na moldura 02 · CHAT, com "Resgatar meu ingresso".
var MCHAT = null;
function mcChrome() {
  if (!MCHAT) return;
  $('chBal').textContent = '🎟️ Ingresso 02 · Chat · Em descoberta'; $('chTop').hidden = true; $('chDone').hidden = true; $('chSug').hidden = true;
  $('chPay').hidden = true; $('chBuy').hidden = true; $('chForm').hidden = MCHAT.step !== 0; const rl = document.querySelector('.chrule'); if (rl) rl.hidden = true;
  chIn.placeholder = 'Ex.: quero algo leve, para dar risada, sem sustos'; $('chSend').disabled = !!MCHAT.busy;
}
const mcChips = (arr) => { chLog.querySelectorAll('.chnext').forEach((x) => x.remove()); const box = document.createElement('div'); box.className = 'chnext';
  box.innerHTML = arr.map(([v, l]) => `<button type="button" data-mc="${esc(v)}">${esc(l)}</button>`).join(''); chLog.append(box); chLog.scrollTop = chLog.scrollHeight; };
function mcOpen() {
  if (!SESSION) { openTrilha(); return; }
  MCHAT = { step: 0 }; MDESC = 1; showQuota(); dChat.classList.add('mchat');
  chLog.innerHTML = ''; $('chMsg').textContent = '';
  chSay('a', 'Que bom ter você por aqui! Vamos encontrar mais um filme para sua maratona?');
  chSay('a', 'Me conta: o que você gostaria de assistir neste momento?');
  mcChips(C2_ATALHOS.map((t) => ['t:' + t, t]));
  mcChrome(); openD(dChat); lockPage(); track('trilha_passo', 3);
  setTimeout(() => chIn.focus({ preventScroll: true }), 60);
}
async function mcLer(txt) {
  if (!MCHAT || MCHAT.busy) return;
  chLog.querySelectorAll('.chnext').forEach((x) => x.remove());
  chSay('u', esc(txt)); MCHAT = { step: 1, txt, busy: true }; mcChrome();
  const w = chSay('a', 'O curador está lendo…', 'w');
  let j = {};
  try { const r = await api('/api/trilha', { method: 'POST', body: JSON.stringify({ resgate: 2, ler: txt }) }); j = await r.json().catch(() => ({})); } catch (e) {}
  await new Promise((ok) => setTimeout(ok, 400));
  if (!MCHAT) return; w.remove(); MCHAT.busy = false; mcChrome();
  const ent = Array.isArray(j.entendi) ? j.entendi : [], f1 = (LS.get(QIND_K(), null) || [])[0] || {}, g = +f1.fe || 0;
  chSay('a', ent.length ? `Entendi: ${esc(ent.join(' · '))}.` : 'Anotado! Vou buscar algo nessa linha.');
  if (j.feijao) { chSay('a', 'Para refinar a busca: quanto tempo você tem para este filme?'); mcChips([['tc', '⏱️ Até 1h30'], ['tm', '🕑 Até 2h'], ['tl', '🌙 Sem pressa']]); return; }
  chSay('a', `Para refinar a busca: ${g ? `seu 1º filme tem Grau de feijão ${g}. ` : ''}Quanto você quer fugir do convencional desta vez?`);
  mcChips([['f=', '🫘 Na mesma medida'], ['f-', '🥄 Mais perto do convencional'], ['f+', '🌶️ Mais fora do comum']]);
}
async function mcEscolhe(v, label) {
  if (!MCHAT || MCHAT.busy) return;
  chLog.querySelectorAll('.chnext').forEach((x) => x.remove()); chSay('u', esc(label));
  MCHAT.busy = true; mcChrome(); const w = chSay('a', 'O curador está escolhendo…', 'w'); const t0 = Date.now();
  let res = null;
  try { res = await mResg(2, { ajuste: { k: 'chat', txt: MCHAT.txt || '', ...(v[0] === 'f' ? { d: v[1] } : { tm: v[1] }) } }); } catch (e) {}
  if (Date.now() - t0 < 900) await new Promise((ok) => setTimeout(ok, 900 - (Date.now() - t0)));
  if (!MCHAT) return; w.remove(); MCHAT.busy = false;
  if (!res || !res.r.ok || !res.j.films) { chSay('a', 'Não consegui escolher agora. Nada foi gasto: tente de novo.'); mcChips([[v, label]]); mcChrome(); return; }
  const fs = res.j.films, f = fs[1] || fs[fs.length - 1]; MCHAT.step = 2; mcChrome();
  track('trilha_resgate', 2, 'chat' + v.slice(1));
  const aj = trAjTxt(f); if (aj) chSay('a', esc(aj));
  chSay('a', `<div class="qind mtkwrap mrev">${mtkHTML(1, f, 'desc')}</div><button type="button" class="ok mres" data-mres="2">🎟️ Resgatar meu ingresso</button>`, 'mfilm');
}
// (ligado depois que o módulo inteiro carregou: chLog e dChat são declarados mais abaixo)
setTimeout(() => chLog.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mc],[data-mres]'); if (!b || !MCHAT) return;
  if (b.dataset.mc) { const v = b.dataset.mc; if (v.startsWith('t:')) mcLer(v.slice(2)); else mcEscolhe(v, b.textContent.trim()); return; }
  const fr = b.parentElement.querySelector('.mtk'), rect = fr ? fr.getBoundingClientRect() : null;
  if (fr) fr.classList.add('stamp'); b.disabled = true;
  setTimeout(() => { dChat.close(); mcFim(); mFly(rect, 1); }, 380);
}), 0);
function mcFim() { if (!MCHAT) return; MCHAT = null; MDESC = -1; dChat.classList.remove('mchat'); chLog.innerHTML = ''; $('chTop').hidden = false; chIn.placeholder = 'Ex.: vi Borgman e não paro de pensar nele'; showQuota(); }
setTimeout(() => dChat.addEventListener('close', mcFim), 0);

// ---------- 3º ingresso: na barra de filtros ORIGINAL, com passo a passo no próprio lugar ----------
// Premissa (select #prem) → Emoção (#sent) → Grau de feijão (#feij). Depois, a seleção em cards originais borrados; a pessoa
// toca um, ele se revela no design original, dentro da moldura 03 · FILTROS, e vai para a Maratona.
var MFIL = null, MF_CASA = null;
const MF_G = { 1: 'b', 4: 'm', 7: 'a', 9: 'x' };
const MF_STEP = [['Premissas', 'Que tipo de história você quer encontrar?', 'Nove famílias de ideias que organizam os filmes pelo conceito central da história.'],
  ['Emoções', 'O que você quer sentir?', 'Doze estados que traduzem a experiência que cada filme proporciona.'],
  ['Grau de feijão', 'O quanto você quer fugir do convencional?', 'De 1 a 10: do familiar ao completamente fora do convencional.']];
const mfSel = () => [selPr, selS, selGf];
function mfStart() {
  if (!SESSION) { openTrilha(); return; }
  MFIL = { s: 0 }; MDESC = 2; mfSel().forEach((x) => { x.value = ''; }); document.body.classList.add('mfilt'); showQuota();
  // A barra de filtros original sobe para logo abaixo da Maratona enquanto dura o passo a passo (na conta grátis ela fica no fim da página).
  const bar0 = $('bar'); if (!MF_CASA) { MF_CASA = document.createComment('lugar da barra de filtros'); bar0.before(MF_CASA); } document.querySelector('header').after(bar0);
  let r = $('mfres'); if (!r) { r = document.createElement('section'); r.id = 'mfres'; r.className = 'mfres qind'; r.setAttribute('aria-live', 'polite'); } bar0.after(r); r.innerHTML = '';
  track('trilha_passo', 4);
  const bar = $('bar'); const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  try { scrollTo({ top: bar.getBoundingClientRect().top + scrollY - 8, behavior: rm ? 'auto' : 'smooth' }); } catch (e) {}
  setTimeout(mfCoach, rm ? 0 : 450);
}
function mfTip() { let t = $('mftip'); if (!t) { t = document.createElement('div'); t.id = 'mftip'; t.className = 'mftip'; t.setAttribute('role', 'dialog'); t.setAttribute('aria-live', 'polite'); document.body.append(t); } return t; }
function mfPlace() {
  const t = $('mftip'); if (!t || !MFIL) return;
  const el = MFIL.s < 3 ? mfSel()[MFIL.s] : document.querySelector('.fkey'); if (!el) return;
  const r = el.getBoundingClientRect(), w = Math.min(340, innerWidth - 24);
  t.style.width = w + 'px'; t.style.left = Math.max(12, Math.min(r.left, innerWidth - w - 12)) + 'px'; t.style.top = (r.bottom + 12) + 'px';
}
function mfCoach() {
  if (!MFIL) return;
  document.querySelectorAll('.mfspot').forEach((x) => x.classList.remove('mfspot'));
  const t = mfTip(), dots = `<ol class="mfdots">${[0, 1, 2].map((i) => `<li class="${i < MFIL.s ? 'ok' : i === MFIL.s ? 'cur' : ''}">${i + 1}</li>`).join('')}</ol>`;
  if (MFIL.s < 3) {
    const el = mfSel()[MFIL.s], [k, q, d] = MF_STEP[MFIL.s]; el.classList.add('mfspot');
    t.innerHTML = `<p class="mfk">Ingresso 03 · Filtros</p>${dots}<b>${k}</b><p>${q}</p><small>${d}</small><p class="mfh">Escolha no filtro destacado ↑</p><button type="button" class="lnk" data-mfx>Sair do passo a passo</button>`;
  } else {
    document.querySelector('.fkey').classList.add('mfspot');
    const L = [selPr.options[selPr.selectedIndex].text, selS.options[selS.selectedIndex].text, selGf.options[selGf.selectedIndex].text];
    t.innerHTML = `<p class="mfk">Ingresso 03 · Filtros</p>${dots}<b>Encontramos o caminho da sua próxima descoberta.</b><p>Com suas escolhas, preparamos uma seleção de filmes que combinam com o que você procura.</p><small>${L.map(esc).join(' · ')}</small><button type="button" class="ok" data-mfsel>Mostrar minha seleção</button><p class="mfh" data-mferr></p><button type="button" class="lnk" data-mfx>Sair do passo a passo</button>`;
  }
  t.classList.remove('in'); void t.offsetWidth; t.classList.add('in'); mfPlace();
}
function mfChange(e) {
  if (!MFIL || MFIL.s > 3) return;
  const i = mfSel().indexOf(e.target); if (i < 0) return;
  const v = mfSel().map((x) => x.value);
  MFIL.p = v[0]; MFIL.e = v[1]; MFIL.g = MF_G[v[2]] || '';
  const s = !MFIL.p ? 0 : !MFIL.e ? 1 : !MFIL.g ? 2 : 3;
  if (s !== MFIL.s) { MFIL.s = s; mfCoach(); }
}
mfSel().forEach((x) => x.addEventListener('change', mfChange));
addEventListener('resize', mfPlace); addEventListener('scroll', mfPlace, { passive: true });
function mfSair() {
  MFIL = null; MDESC = -1; document.body.classList.remove('mfilt'); document.querySelectorAll('.mfspot').forEach((x) => x.classList.remove('mfspot'));
  const t = $('mftip'); if (t) t.remove(); const r = $('mfres'); if (r) r.innerHTML = ''; mfSel().forEach((x) => { x.value = ''; });
  if (MF_CASA && MF_CASA.parentNode) MF_CASA.parentNode.insertBefore($('bar'), MF_CASA);
  showQuota();
}
// Card original "em segredo": mesma estrutura do card do acervo, com a premissa escolhida e o resto borrado até a escolha.
const mfFake = (i) => { const d = ['Filme em segredo ' + (i + 1), '', 0, '', 2000, 'Em segredo', '', 'A sinopse fica guardada até você escolher este card.', 'Em segredo', 7, '', 100, '', MFIL.p, '']; d.length = 25; d[22] = 5; return d; };
async function mfMostrar(btn) {
  if (!MFIL) return; btn.disabled = true; const err = document.querySelector('[data-mferr]');
  try {
    const r = await api('/api/trilha', { method: 'POST', body: JSON.stringify({ resgate: 3, filtros: { p: MFIL.p, e: MFIL.e, g: MFIL.g } }) }); const j = await r.json().catch(() => ({}));
    if (r.ok && j.sel) {
      MFIL.s = 4; MFIL.n = j.sel; document.querySelectorAll('.mfspot').forEach((x) => x.classList.remove('mfspot')); const t = $('mftip'); if (t) t.remove();
      const nota = j.exato >= j.sel ? '' : j.exato ? `${j.exato} ${pl(j.exato, 'filme reúne', 'filmes reúnem')} as três características; ${pl(j.sel - j.exato, 'o outro chega', 'os outros chegam')} perto, com duas delas.` : 'Nenhum filme reúne as três características ao mesmo tempo: estes chegam perto, com duas delas.';
      $('mfres').innerHTML = `<p class="mk">🎟️ Ingresso 03 · Filtros</p><h3>Sua seleção: escolha um card</h3><p class="mfn">${j.sel} ${pl(j.sel, 'filme combina', 'filmes combinam')} com o que você escolheu. Toque em um card para revelar o seu filme.${nota ? ' ' + esc(nota) : ''}</p>`
        + `<ul class="qcards mfgrid">${Array.from({ length: j.sel }, (_, i) => item(mfFake(i), true).replace(/^<li class="([^"]*)">/, (m, c) => `<li class="${c} mblur" style="--d:${i * 70}ms"><button type="button" class="mfpick" data-mfpick="${i}" aria-label="Revelar o card ${i + 1}"><span>Revelar</span></button>`)).join('')}</ul>`
        + '<button type="button" class="lnk" data-mfx>Sair sem escolher</button>';
      const res = $('mfres'); try { scrollTo({ top: res.getBoundingClientRect().top + scrollY - 70, behavior: 'smooth' }); } catch (e) {}
      return;
    }
    if (j.films) { mfSair(); maraVer(); return; } // já resgatado em outra aba
    if (err) err.textContent = 'Não consegui montar a seleção agora. Tente de novo.';
  } catch (e) { if (err) err.textContent = 'Sem conexão. Tente de novo.'; }
  btn.disabled = false;
}
async function mfRevela(i, li) {
  if (!MFIL || MFIL.busy) return; MFIL.busy = true;
  const grid = li.parentElement; grid.classList.add('escolheu'); li.classList.add('abrindo');
  let res = null; try { res = await mResg(3, { filtros: { p: MFIL.p, e: MFIL.e, g: MFIL.g }, escolha: i }); } catch (e) {}
  MFIL.busy = false;
  if (!res || !res.r.ok || !res.j.films) { grid.classList.remove('escolheu'); li.classList.remove('abrindo'); const n = $('mfres').querySelector('.mfn'); if (n) n.textContent = 'Não consegui revelar agora. Nada foi gasto: toque de novo.'; return; }
  const f = res.j.films[2] || res.j.films[res.j.films.length - 1]; track('trilha_resgate', 3, 'filtros');
  const aj = trAjTxt(f);
  $('mfres').innerHTML = `<p class="mk">🎟️ Ingresso 03 · Filtros</p><h3>Seu ingresso foi revelado</h3>${aj ? `<p class="mfn">${esc(aj)}</p>` : ''}<div class="mtkwrap mrev mfone">${mtkHTML(2, f, 'desc')}</div><button type="button" class="ok mres" data-mfres>🎟️ Resgatar meu ingresso</button>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mfx],[data-mfsel],[data-mfpick],[data-mfres]'); if (!b) return;
  if (b.hasAttribute('data-mfx')) { mfSair(); return; }
  if (b.hasAttribute('data-mfsel')) { mfMostrar(b); return; }
  if (b.dataset.mfpick != null) { mfRevela(+b.dataset.mfpick, b.closest('li')); return; }
  const fr = $('mfres').querySelector('.mtk'), rect0 = fr ? fr.getBoundingClientRect() : null; if (fr) fr.classList.add('stamp'); b.disabled = true;
  setTimeout(() => { const rect = fr ? fr.getBoundingClientRect() : rect0; mfSair(); track('trilha_passo', 5); mFly(rect, 2); }, 380);
});
function qLoad(k = QIND_K()) { QIND_LOAD = k; api('/api/trilha').then((r) => r.json()).then((j) => { const l = (j.films && j.films.length ? j.films : j.film ? [j.film] : []).concat(j.outras || []).filter((x, i, a) => x && a.findIndex((y) => y.t === x.t) === i).slice(0, 3); QIND_DONE = k; if (l.length) LS.set(QIND_K(), l); showQuota(); }).catch(() => { QIND_DONE = k; showQuota(); }); }
// Os 3 filmes da conta grátis (GET /api/trilha), guardados neste aparelho para a página abrir já com eles.
const QIND_K = () => 'pcf:qind:' + (SESSION && SESSION.user ? SESSION.user.id : '');
let QIND_LOAD = '', QIND_DONE = '';
const qRow = (f) => { const d = [f.t, '', 0, '', f.y, f.c, '', f.s, f.g, f.r, f.o, f.m, '', f.p, f.l, '', '', '', f.a, f.b, null, '', f.fe]; d.length = 25; return d; };
function qIndHTML() {
  const fs = LS.get(QIND_K(), null);
  if (QIND_LOAD !== QIND_K()) qLoad();
  if (!fs || !fs.length) return QIND_DONE === QIND_K() ? '' : '<p class="fbh">Carregando suas indicações grátis…</p>';
  return `<section class="qind"><h3>🎟️ Suas ${fs.length === 3 ? '3 ' : ''}indicações grátis</h3><ul class="qcards">${fs.map((f) => item(qRow(f), true)).join('')}</ul></section>`;
}
quotaEl.addEventListener('click', (e) => {
  const b = e.target.closest('.qcards .acts button');
  if (b) { // ações do card (as mesmas do catálogo)
    const t = b.parentElement.dataset.t, v = b.dataset.v, f = (LS.get(QIND_K(), null) || []).find((x) => x.t === t);
    if (v === 'bast') { const box = b.closest('li').querySelector('.bst'); const open = box.hidden; box.hidden = !open; b.setAttribute('aria-expanded', open); if (open) track('bastidores', 0, t); return; }
    if (v === 'salvar') { toggleSave(t, f ? qRow(f).slice(0, 13) : undefined); showSaved(); showQuota(); return; }
    if (v === 'bom' || v === 'ruim') { rate(t, v); showQuota(); }
    return;
  }
  if (e.target.closest('[data-chat]')) openChat();
  if (e.target.closest('[data-mrel]')) { QIND_LOAD = ''; QIND_DONE = ''; showQuota(); return; }
  if (e.target.closest('[data-ticket]')) { if (PK().trilha_done && PK().pend) maraProx(); else openTrilha(); }
});
// ---------- Ciclo 2 (10/12/2026): primeiros passos do assinante ----------
// Um passo de cada vez, sem tudo de uma vez: sortear, ver o Perfil Cinematográfico, falar com o curador e salvar um filme.
// Depois dos 4, um último convite (Comunidade e créditos) e o quadro some. "Ocultar" fecha para sempre neste aparelho.
// Detecta o que já foi feito: conversa com o curador (histórico do chat) e lista (sincronizada) valem em qualquer aparelho.
const PP_KEY = () => 'pcf:pp:' + (SESSION && SESSION.user ? SESSION.user.id : '');
const ppGet = () => LS.get(PP_KEY(), {}) || {};
const ppMark = (k) => { if (!FULL() || ME.admin || !SESSION) return; const p = ppGet(); if (p[k]) return; p[k] = Date.now(); LS.set(PP_KEY(), p); track('boasvindas', { sorteio: 1, perfil: 2, curador: 3, lista: 4, nome: 5 }[k] || 0); ppDraw(); };
const PP_STEPS = [
  ['sorteio', '🎲', 'Sorteie seu primeiro filme do acervo', 'Sortear agora', 'data-pp-roll'],
  ['perfil', '🎞️', 'Conheça o seu Perfil Cinematográfico', 'Ver meu perfil', 'data-perfil'],
  ['curador', '💬', 'Faça a primeira pergunta ao curador', 'Perguntar', 'data-pp-chat'],
  ['lista', '⭐', 'Salve um filme na sua lista', 'Ver o catálogo', 'data-pp-cat'],
  // 11/12/2026 (Plano de execução do funil, etapa 5): nome de usuário para a Comunidade
  ['nome', '✍️', 'Escolha seu nome de usuário para a Comunidade', 'Escolher nome', 'data-pp-nome'],
];
// O passo do nome só aparece para quem ainda não tem nome (ou escolheu pelo quadro).
const ppSteps = () => PP_STEPS.filter(([k]) => k !== 'nome' || !ME.nick || ppGet().nome);
function ppDone() {
  const p = ppGet(), d = {};
  for (const [k] of PP_STEPS) d[k] = !!p[k];
  if (CHM.some((m) => m.role === 'user')) d.curador = true;
  if (SV.size) d.lista = true;
  if (ME.nick) d.nome = true;
  return d;
}
function ppDraw() {
  let el = $('pp'); if (!el) { el = document.createElement('div'); el.id = 'pp'; el.className = 'pp'; pickEl.after(el); } // depois do filme sorteado, para o sorteio aparecer logo abaixo do botão
  const p = ppGet();
  if (!FULL() || ME.admin || !SESSION || p.fim) { el.hidden = true; el.innerHTML = ''; return; }
  const ST = ppSteps(), d = ppDone(), n = ST.filter(([k]) => d[k]).length;
  if (!p.visto) { p.visto = Date.now(); LS.set(PP_KEY(), p); track('boasvindas', 0); }
  const prox = ST.find(([k]) => !d[k]);
  el.hidden = false;
  el.innerHTML = `<div class="pph"><b>${n < ST.length ? 'Primeiros passos no Acervo Completo' : 'Tudo pronto! 🎉'}</b><span class="ppn">${n} de ${ST.length}</span><button type="button" class="ppx" data-pp-fim aria-label="Ocultar os primeiros passos">Ocultar</button></div>`
    + `<ol class="ppl">${ST.map(([k, i, t, b, a]) => `<li class="${d[k] ? 'ok' : prox && prox[0] === k ? 'cur' : ''}"><span class="ppi" aria-hidden="true">${d[k] ? '✓' : i}</span><span class="ppt">${esc(t)}</span>${!d[k] && prox && prox[0] === k ? `<button type="button" class="ppb" ${a}>${esc(b)}</button>` : ''}</li>`).join('')}</ol>`
    + (n === ST.length ? '<p class="ppf">Próximos passos: escreva uma resenha na <a href="#comunidade">Comunidade</a> e veja <button type="button" class="lnk" data-wallet>como ganhar créditos</button> para conversar mais com o curador.</p>' : '');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-pp-fim],[data-pp-roll],[data-pp-chat],[data-pp-cat],[data-pp-nome]'); if (!b) return;
  if (b.hasAttribute('data-pp-nome')) { pedirNome(ME.nick ? false : 'escrever'); return; }
  if (b.hasAttribute('data-pp-fim')) { const p = ppGet(); p.fim = Date.now(); LS.set(PP_KEY(), p); ppDraw(); return; }
  if (b.hasAttribute('data-pp-roll')) { roll(); return; }
  if (b.hasAttribute('data-pp-chat')) { openChat().then(() => { if (!chIn.value) chIn.value = 'Quero um filme para hoje: '; chIn.focus({ preventScroll: true }); }); return; }
  if (b.hasAttribute('data-pp-cat')) { const bar = $('bar'); if (bar) bar.scrollIntoView({ behavior: 'smooth' }); }
});
async function roll() {
  if (SESSION && !SESSION.access_token) await READY; // ainda confirmando o login salvo
  if (!FULL() && !SESSION) { openTrilha(); return; }
  if (!FULL() && !SORTEIO_GRATIS) return;
  rollB.disabled = true; track('sorteio', FULL() ? 1 : 0);
  try {
    if (FULL() && D.length) { const pool = D.filter((x) => st(x) !== 'ruim' && (!PICK || x[0] !== PICK[0])); PICK = pool[Math.floor(Math.random() * pool.length)]; PICKG = null; LS.set('fdc:pickg', null); if (PICK) { track('sorteado', 0, PICK[0]); ppMark('sorteio'); descAdd(PICK[0], 'sorteio'); } }
    else { const j = await fetch('/api/roll').then((r) => r.json()); if (!j.prev) throw new Error('prev'); PREV = j.prev; }
    rollB.classList.remove('spin'); void rollB.offsetWidth; rollB.classList.add('spin');
    showPick();
  } catch (e) {}
  rollB.disabled = false; showQuota();
}
// ---------- arte própria de cada filme ----------
// A faixa conta "por que este filme leva feijão": o tipo de premissa vira um símbolo e uma cor; o ano vira um número de revista.
const PREM = {
  E: ['#a93424', 'E se…?'], T: ['#284f55', 'Tempo fora de ordem'], R: ['#c99a1c', 'Realidades alternativas'], A: ['#c8607e', 'Amores incomuns'],
  I: ['#6c5aa8', 'Jogos de identidade'], X: ['#d9682b', 'O impossível acontece'], S: ['#4f7a3a', 'Experimentos psicológicos'], D: ['#2f6f8f', 'Destinos improváveis'], M: ['#3e8a7e', 'Mundos imaginários'],
};
const EXPN = { r: 'Para dar boas risadas', a: 'Para se apaixonar', i: 'Para sair inspirado', p: 'Para pensar na vida', n: 'Para dar um nó na cabeça', s: 'Para viver reviravoltas insanas', g: 'Para roer as unhas', d: 'Para não dormir à noite', e: 'Para se emocionar', v: 'Para viajar sem sair do lugar', b: 'Para ficar de boca aberta', c: 'Para ver abraçado' };
// Símbolos em traço (64×64): .ln = traço, .fl = preenchimento suave, .ac = detalhe cheio
const ICON = {
  E: '<path class="fl" d="M14 30h36v24H14z"/><path class="ln" d="M14 30h36v24H14zM14 30l-6-9 34-6 8 15"/><path class="ac" d="M30 6l1.6 3.6 3.6 1.6-3.6 1.6L30 16.4l-1.6-3.6-3.6-1.6 3.6-1.6zM44 2l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1zM22 12l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z"/>',
  T: '<path class="ln" d="M18 6h28M18 58h28M21 6c0 14 22 16 22 26S21 44 21 58M43 6c0 14-22 16-22 26s22 12 22 26"/><path class="fl" d="M24 15h16c-2 6-8 9-8 9s-6-3-8-9zM23 55c1-7 9-11 9-11s8 4 9 11z"/><path class="ac" d="M31 30h2v8h-2z"/>',
  R: '<path class="ln" d="M16 58V8h28v50M10 58h44"/><path class="fl" d="M16 8l20 6v50l-20-6z"/><path class="ln" d="M16 8l20 6v44l-20 0M31 34v4"/><path class="ac" d="M48 16l8-4M50 26h8M48 36l8 4"/>',
  A: '<path class="fl" d="M32 56S8 41 8 24c0-8 6-14 13-14 5 0 9 3 11 7 2-4 6-7 11-7 7 0 13 6 13 14 0 17-24 32-24 32z"/><path class="ln" d="M32 56S8 41 8 24c0-8 6-14 13-14 5 0 9 3 11 7 2-4 6-7 11-7 7 0 13 6 13 14 0 17-24 32-24 32z"/><path class="ac" d="M32 24a4.5 4.5 0 0 1 2.4 8.3L36 41h-8l1.6-8.7A4.5 4.5 0 0 1 32 24z"/>',
  I: '<path class="fl" d="M6 12h22v18c0 9-5 15-11 15S6 39 6 30z"/><path class="ln" d="M6 12h22v18c0 9-5 15-11 15S6 39 6 30zM36 20h22v18c0 9-5 15-11 15s-11-6-11-15z"/><path class="ac" d="M11 23h4v3h-4zM19 23h4v3h-4zM41 31h4v3h-4zM49 31h4v3h-4z"/><path class="ln" d="M12 35q5 4 10 0M42 46q5-4 10 0"/>',
  X: '<path class="fl" d="M20 44l12-10 12 10v14H20z"/><path class="ln" d="M20 44l12-10 12 10v14H20zM29 58v-8h6v8M32 34L22 18M32 34l0-20M32 34l10-16"/><path class="ac" d="M22 18m-6 0a6 7 0 1 0 12 0a6 7 0 1 0-12 0M32 12m-6 0a6 7 0 1 0 12 0a6 7 0 1 0-12 0M42 18m-6 0a6 7 0 1 0 12 0a6 7 0 1 0-12 0"/>',
  S: '<path class="fl" d="M16 56V30c0-10 7-18 16-18s16 8 16 18v26z"/><path class="ln" d="M16 56V30c0-10 7-18 16-18s16 8 16 18v26M10 56h44M32 12V6M28 6h8"/><path class="ac" d="M32 28a5 5 0 1 1 0 10a5 5 0 1 1 0-10zM27 52c0-6 2-10 5-12 3 2 5 6 5 12z"/>',
  D: '<path class="ln" d="M6 54C20 50 26 40 32 32S46 12 58 8M6 10c14 4 20 14 26 22s14 18 26 22" stroke-dasharray="3 5"/><path class="fl" d="M32 32m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0"/><path class="ac" d="M32 23l2.6 6.2 6.4.6-4.9 4.2 1.5 6.3L32 37l-5.6 3.3 1.5-6.3-4.9-4.2 6.4-.6z"/>',
  M: '<path class="fl" d="M8 40h48l-8 12H16z"/><path class="ln" d="M8 40h48l-8 12H16zM32 40V8l-16 28h16M32 8l14 26H32"/><path class="ln" d="M4 58q7-4 14 0t14 0 14 0 14 0"/><path class="ac" d="M50 10a5 5 0 1 0 0 .1z"/>',
};
const hsh = (t) => { let h = 2166136261; for (const ch of String(t)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const ART = new Map();
const premOf = (d) => [...(d[13] || 'E')].filter((c) => PREM[c]);
function filmArt(t, prem, y, lab, big, fav) {
  // 08/12/2026: o número de resenhas saiu da arte do card (agora fica em destaque no botão 💬 da comunidade)
  const key = [t, prem, lab, big, fav].join('|'); if (ART.has(key)) return ART.get(key);
  const ps = [...(prem || 'E')].filter((c) => PREM[c]); if (!ps.length) ps.push('E');
  const c1 = PREM[ps[0]][0], c2 = PREM[ps[1] || ps[0]][0], h = hsh(t);
  const label = PREM[ps[0]][1]; // sempre o tipo de premissa, para não entregar nada do filme
  const tilt = (h % 13) - 6, dx = ((h >>> 5) % 15) - 7, dy = ((h >>> 9) % 9) - 4, sc = (92 + ((h >>> 13) % 17)) / 100; // 10/12/2026 (refino C5): cada filme com o símbolo num ponto e tamanho um pouco diferentes
  // 12/12/2026 (André): com 2 premissas, a faixa se divide nas duas cores e os dois símbolos se unem por um elo no meio
  if (ps[1] && ps[1] !== ps[0]) {
    const html2 = `<div class="fa dupla${fav ? ' fav' : ''}" style="--c1:${c1};--c2:${c2}" title="${esc(ps.slice(0, 2).map((c) => PREM[c][1]).join(' + '))}">`
      + `<span class="fwhy"><span class="w1">${esc(PREM[ps[0]][1])}</span><span class="w2"><em aria-hidden="true">+</em> ${esc(PREM[ps[1]][1])}</span></span>`
      + `<span class="fpair" aria-hidden="true"><svg class="fp1" viewBox="0 0 64 64" style="--c:var(--c1)">${ICON[ps[0]]}</svg>`
      + '<svg class="felo" viewBox="0 0 28 18"><circle cx="10" cy="9" r="6.5" style="stroke:var(--c1)"/><circle cx="18" cy="9" r="6.5" style="stroke:var(--c2)"/></svg>'
      + `<svg class="fp2" viewBox="0 0 64 64" style="--c:var(--c2)">${ICON[ps[1]]}</svg></span>`
      + (fav ? `<span class="fstar" title="Favorito do Público" aria-label="Favorito do Público">${STAR(18)}</span>` : '')
      + '</div>';
    ART.set(key, html2); return html2;
  }
  const html = `<div class="fa${fav ? ' fav' : ''}" style="--c1:${c1};--c2:${c2}" title="${esc(ps.map((c) => PREM[c][1]).join(' · '))}">`
    + `<span class="fwhy">${esc(label)}</span>` // 11/12/2026: a faixa mostra só o tipo de premissa, sem a frase de cima (pedido do André)
    + `<svg class="fic" viewBox="0 0 64 64" aria-hidden="true" style="--c:var(--c1);transform:translate(${dx}px,${dy}px) rotate(${tilt}deg) scale(${sc})">${ICON[ps[0]]}</svg>`
    + (ps[1] && ps[1] !== ps[0] ? `<svg class="fic2" viewBox="0 0 64 64" aria-hidden="true" style="--c:var(--c2)">${ICON[ps[1]]}</svg>` : '')
    + (fav ? `<span class="fstar" title="Favorito do Público" aria-label="Favorito do Público">${STAR(18)}</span>` : '')
    + '</div>';
  ART.set(key, html); return html;
}
// "Conheça a premissa": o e se…? de cada filme (só nos que já passaram pela curadoria)
// O card mostra sempre a sinopse; o tipo de premissa aparece na faixa de cima e nos filtros.
const synOrPrem = (d, tag) => d[7] ? `<${tag} class="sy">${esc(d[7])}</${tag}>` : '';
const premBtn = () => '', premHTML = () => '';
function showPick() {
  LS.set('fdc:pick', PICK); LS.set('fdc:prev', PREV);
  pickEl.classList.remove('lock');
  if (!FULL()) {
    // 12/12/2026 (André): a conta grátis não tem mais o sorteio de prévias bloqueadas (nem o botão "Sortear um filme")
    if (!SORTEIO_GRATIS) { pickEl.hidden = true; return; }
    const v = PREV; if (!v || !SESSION) { pickEl.hidden = true; return; }
    const DIS = (t) => `<button type="button" disabled aria-disabled="true" tabindex="-1">${t}</button>`;
    pickEl.classList.add('lock');
    pickEl.innerHTML = `${filmArt('prévia ' + v.n, v.p, null, '', true, false)}<button type="button" class="x" aria-label="Fechar">×</button>`
      + `<p class="lkt">🔒 Prévia bloqueada <em>Ingresso nº ${esc(v.n)}</em></p>`
      + '<div class="lkh"><span aria-hidden="true">🎬</span><span class="bl" role="img" aria-label="Título bloqueado"></span></div><div class="lks" aria-hidden="true"><i></i><i></i><i></i></div>'
      + `<div class="row" aria-label="Recursos liberados na assinatura">${DIS('Salvar')}${DIS('👍')}${DIS('👎')}${DIS('🎬 Bastidores')}${DIS('▶ Onde assistir')}</div>`
      + '<p class="lkn">Sorteie à vontade: as prévias são ilimitadas e não usam suas indicações. Título, ano, sinopse e detalhes ficam liberados na assinatura.</p>'
      + '<button type="button" class="lkc" data-paywall>⭐ Assinar para revelar tudo</button>';
    pickEl.hidden = false; track('paywall', 2); return;
  }
  const d = PICK; if (!d) { pickEl.hidden = true; return; }
  const g = PICKG ? 'jao' : ''; // 10/12/2026: o card do sorteio pelo gosto sempre com o feijão
  pickEl.classList.toggle('gosto', !!g); pickEl.classList.toggle('g-jao', g === 'jao');
  pickEl.innerHTML = `${filmArt(d[0], d[13], d[4], d[14], true, FAV.has(d[0]))}<button type="button" class="x" aria-label="Fechar">×</button>${g ? `<img class="pgm" src="/cena/feijao-solo.webp?v=2" alt="" aria-hidden="true">` : ''}${g ? '<p class="pgb">✨ Sorteio personalizado</p>' : ''}<p class="k">Hoje você vai assistir…</p><h3>${dispH(d)}</h3>${synOrPrem(d, 'p')}<p class="m">${grauHTML(d)}${ciHTML(d)}${esc(meta(d))}</p>${avisoHTML(d)}${litHTML(d[18])}${premBtn(d)}${premHTML(d)}${hasB(d) ? bastHTML(d[0], d[19], d[20]) : ''}<div class="row"><button type="button" class="sv" aria-pressed="${SV.has(d[0])}">${SV.has(d[0]) ? 'Salvo na lista' : 'Salvar na lista'}</button><a class="go" href="${watchUrl(d)}" data-onde="${esc(d[0])}">Onde assistir</a>${hasB(d) ? '<button type="button" class="bs" aria-expanded="false">🎬 Bastidores</button>' : ''}<a class="go" href="${fhash(d[0])}">💬 Resenhas</a><button type="button" class="bs" data-share="${esc(d[0])}">📤 Compartilhar</button></div>`;
  pickEl.hidden = false;
}
showPick();
// ---------- 📤 Compartilhar (11/12/2026, Ciclo 3): o assinante gera uma imagem para stories com o card do filme ----------
// Arte desenhada no próprio navegador (as cores e o símbolo da premissa, como no card; sem cartaz do filme).
// O texto leva o link de indicação da pessoa, quando ela tem; sem ele, o endereço do site.
let SHREF = null, REFI = null;
async function refInfo() {
  if (REFI) return REFI;
  try { const j = await api('/api/carteira?so=ref').then((r) => r.json()); if (j && j.ref && j.ref.link) { REFI = j.ref; SHREF = j.ref.link; } } catch (e) {}
  return REFI;
}
async function shLink() { if (!SHREF) await refInfo(); return SHREF || location.origin + '/'; }
function shWrap(c, txt, maxW, maxL) {
  const w = String(txt || '').split(/\s+/).filter(Boolean), out = []; let l = '';
  for (const x of w) { const t = l ? l + ' ' + x : x; if (c.measureText(t).width > maxW && l) { out.push(l); l = x; } else l = t; }
  if (l) out.push(l);
  if (out.length > maxL) { out.length = maxL; let z = out[maxL - 1]; while (z && c.measureText(z + '…').width > maxW) z = z.replace(/\s*\S+$/, ''); out[maxL - 1] = z + '…'; }
  return out;
}
const shImg = (svg) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
// mistura de cores em sRGB (aproxima o color-mix do CSS do card)
const shMix = (a, b, t) => { const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)); const A = h(a), B = h(b); return 'rgb(' + A.map((v, i) => Math.round(v * t + B[i] * (1 - t))).join(',') + ')'; };
function shRound(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }
// 11/12/2026: a imagem reproduz o card do filme sorteado (tema escuro), sem os botões, centralizado num fundo para stories.
let SH_LAST = null;
async function shImage(d) {
  const W = 1080, H = 1920, S = 2.55, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  const CARD = '#221915', INK = '#f3e6cc', SOFT = '#b9a68f', SERIF = 'Fraunces,Georgia,serif', COND = '"Barlow Condensed","Arial Narrow",sans-serif';
  try { await Promise.all(['600 60px Fraunces', '500 60px Fraunces', '800 40px "Barlow Condensed"', '700 40px "Barlow Condensed"', '400 40px Inter', 'italic 500 40px Inter', 'italic 800 40px "Barlow Condensed"'].map((f) => document.fonts.load(f))); } catch (e) {}
  const ps = premOf(d); if (!ps.length) ps.push('E'); const c1 = PREM[ps[0]][0];
  const ls = (v) => { try { c.letterSpacing = v; } catch (e) {} };
  const CW = 400 * S, X = (W - CW) / 2, P = 16 * S, TW = CW - 2 * P;
  // mede o conteúdo para centralizar o card
  const title = base(d[0]), orig = d[10] && !sameT(title, d[10]) ? d[10] : '';
  c.font = `600 ${26 * S}px ${SERIF}`; const tl = shWrap(c, title + (d[4] ? ` (${d[4]})` : ''), TW, 3);
  c.font = `400 ${15 * S}px Inter,sans-serif`; const sl = d[7] ? shWrap(c, d[7], TW, 7) : [];
  c.font = `400 ${13 * S}px Inter,sans-serif`; const ml = shWrap(c, meta(d).replace(/ /g, ' '), TW, 2);
  const gr = +d[22] || 0, hasG = gr >= 1 && gr <= 10;
  const FA = 110 * S, LH = 30 * S;
  const CH = FA + 14 * S + 16 * S + 6 * S + tl.length * LH + (orig ? 20 * S : 0) + (sl.length ? 10 * S + sl.length * 21.75 * S + 6 * S : 0) + (hasG ? 4 * S + 38 * S + 10 * S : 0) + ml.length * 19.5 * S + 18 * S;
  const FOOT = 180, Y = Math.max(60, (H - FOOT - CH) / 2 - 40); // 11/12/2026 (André): card e assinatura juntos, centralizados, longe da barra de resposta do Instagram
  SH_LAST = { X, Y, CW, CH }; // posição do card (usada por scripts/og-imagens.py para a prévia do link)
  // fundo
  const bg = c.createRadialGradient(W / 2, Y + CH / 2, 100, W / 2, Y + CH / 2, 1300); bg.addColorStop(0, '#2a1d18'); bg.addColorStop(1, '#120b09'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
  // card
  c.save(); c.shadowColor = 'rgba(20,4,6,.6)'; c.shadowBlur = 40 * S; c.shadowOffsetY = 18 * S; shRound(c, X, Y, CW, CH, 10 * S); c.fillStyle = CARD; c.fill(); c.restore();
  c.save(); shRound(c, X, Y, CW, CH, 10 * S); c.clip();
  // faixa da premissa
  const g = c.createRadialGradient(X + CW, Y, 0, X + CW, Y, CW * 1.1); g.addColorStop(0, shMix(c1, CARD, 0.3)); g.addColorStop(0.55, shMix(c1, CARD, 0.16)); g.addColorStop(1, shMix(c1, CARD, 0.12));
  c.fillStyle = g; c.fillRect(X, Y, CW, FA);
  const ink = shMix(c1, INK, 0.85), fill = shMix(c1, CARD, 0.3);
  const im = await shImg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="512" height="512"><style>.ln{fill:none;stroke:${ink};stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}.fl{fill:${fill}}.ac{fill:${ink}}</style>${ICON[ps[0]]}</svg>`);
  const h = hsh(d[0]), tilt = (h % 13) - 6;
  if (im) { const sz = 84 * S; c.save(); c.translate(X + CW - 60 * S - sz / 2, Y + FA / 2); c.rotate(tilt * Math.PI / 180); c.drawImage(im, -sz / 2, -sz / 2, sz, sz); c.restore(); }
  c.fillStyle = shMix(c1, INK, 0.7); c.font = `800 ${17 * S}px ${COND}`; ls(1.2 * S + 'px'); c.textBaseline = 'alphabetic';
  const lb = shWrap(c, PREM[ps[0]][1].toUpperCase(), CW - 170 * S, 2); lb.forEach((l, i) => c.fillText(l, X + P, Y + FA - 12 * S - (lb.length - 1 - i) * 19.5 * S)); ls('0px');
  c.strokeStyle = shMix(INK, CARD, 0.22); c.lineWidth = 2 * S; c.setLineDash([6 * S, 5 * S]); c.beginPath(); c.moveTo(X, Y + FA); c.lineTo(X + CW, Y + FA); c.stroke(); c.setLineDash([]);
  // recortes de ingresso nas laterais (meio círculo, como no card)
  c.fillStyle = '#a01c22'; [X, X + CW].forEach((x) => { c.beginPath(); c.arc(x, Y + FA, 9 * S, 0, Math.PI * 2); c.fill(); });
  c.restore();
  let y = Y + FA + 14 * S + 13 * S;
  c.fillStyle = '#ff9a85'; c.font = `800 ${13 * S}px ${COND}`; ls(1.6 * S + 'px'); c.fillText('UMA INDICAÇÃO DO PIPOCA COM FEIJÃO', X + P, y); ls('0px');
  y += 9 * S;
  tl.forEach((l) => { y += LH; const m = d[4] ? l.lastIndexOf(` (${d[4]})`) : -1;
    if (m >= 0 && m + (` (${d[4]})`).length === l.length) { c.font = `600 ${26 * S}px ${SERIF}`; c.fillStyle = INK; const a = l.slice(0, m); c.fillText(a, X + P, y); const w = c.measureText(a + ' ').width; c.font = `500 ${26 * S}px ${SERIF}`; c.globalAlpha = 0.75; c.fillText(`(${d[4]})`, X + P + w, y); c.globalAlpha = 1; }
    else { c.font = `600 ${26 * S}px ${SERIF}`; c.fillStyle = INK; c.fillText(l, X + P, y); } });
  if (orig) { y += 20 * S; c.font = `italic 500 ${14.5 * S}px Inter,sans-serif`; c.fillStyle = SOFT; let o = orig; while (o.length > 4 && c.measureText(o).width > TW) o = o.slice(0, -2).trimEnd() + '…'; c.fillText(o, X + P, y); } // título original longo termina em reticências
  y += 6 * S;
  if (sl.length) { y += 10 * S; c.font = `400 ${15 * S}px Inter,sans-serif`; c.fillStyle = INK; sl.forEach((l) => { y += 21.75 * S; c.fillText(l, X + P, y - 5 * S); }); y += 6 * S; }
  if (hasG) { y += 4 * S; const gx = X + P, gh = 38 * S; c.font = `700 ${22 * S}px ${COND}`; const gw = 40 * S + c.measureText(String(gr)).width + 26 * S + 9 * 9 * S + 7 * S + 12 * S;
    const gg = c.createLinearGradient(gx, y, gx + gw, y + gh); gg.addColorStop(0, '#9a2026'); gg.addColorStop(1, '#6c0f16');
    shRound(c, gx, y, gw, gh, 14 * S); c.fillStyle = gg; c.fill(); c.strokeStyle = 'rgba(240,196,60,.5)'; c.lineWidth = 1 * S; c.stroke();
    const bn = await shImg(BEAN.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="240" ')); if (bn) c.drawImage(bn, gx + 6 * S, y + 2 * S, 28 * S, 34 * S);
    c.fillStyle = '#f3e7cf'; c.font = `700 ${22 * S}px ${COND}`; const nx = gx + 40 * S; c.fillText(String(gr), nx, y + 27 * S); const nw = c.measureText(String(gr)).width;
    c.font = `700 ${13 * S}px ${COND}`; c.fillText('/10', nx + nw + 1 * S, y + 27 * S);
    const bx = nx + nw + 26 * S; for (let i = 0; i < 10; i++) { c.save(); c.translate(bx + i * 9 * S, y + gh / 2); c.rotate(-16 * Math.PI / 180); c.beginPath(); c.ellipse(0, 0, 3.5 * S, 5 * S, 0, 0, Math.PI * 2); c.fillStyle = i < gr ? '#f0c43c' : 'rgba(243,231,207,.2)'; c.fill(); c.beginPath(); c.arc(4.4 * S, 0, 3.4 * S, 0, Math.PI * 2); c.fillStyle = '#7f161c'; c.fill(); c.restore(); }
    y += gh + 10 * S; }
  c.font = `400 ${13 * S}px Inter,sans-serif`; c.fillStyle = SOFT; ml.forEach((l) => { y += 19.5 * S; c.fillText(l, X + P, y - 4 * S); });
  // assinatura do site
  // 11/12/2026 (André): a assinatura fica logo abaixo do card (antes, colada no pé da tela)
  // sem o título da marca nem a frase (o card já diz "Uma indicação do Pipoca com Feijão"; pedido do André)
  const FY = Y + CH - 40;
  c.textAlign = 'center';
  // 11/12/2026 (André): o Instagram em destaque ("Siga @pipocacomfeijao1", em selo dourado); o site vem depois, menor.
  // selo discreto no estilo das etiquetas do card (Barlow Condensed, contorno dourado), sem competir com o card
  c.font = `700 36px ${COND}`; ls('1.5px'); const sg = 'SIGA @PIPOCACOMFEIJAO1', sw = c.measureText(sg).width + 64, sh = 62, sx = (W - sw) / 2, sy = FY + 88;
  shRound(c, sx, sy, sw, sh, sh / 2); c.fillStyle = 'rgba(241,194,125,.10)'; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(241,194,125,.75)'; c.stroke();
  c.fillStyle = '#f1c27d'; c.fillText(sg, W / 2, sy + 43); ls('0px');
  c.font = '500 28px Inter,sans-serif'; c.fillStyle = SOFT; c.fillText('pipocacomfeijao.com.br', W / 2, sy + sh + 48); c.textAlign = 'left';
  return new Promise((ok) => cv.toBlob((b) => ok(b), 'image/png'));
}
function shAviso(btn, msg) {
  const el = document.createElement('p'); el.className = 'shav'; el.setAttribute('role', 'status'); el.textContent = msg;
  document.body.appendChild(el); setTimeout(() => el.remove(), 5000);
}
// 11/12/2026 (André): o WhatsApp do iPhone descarta o texto (e o link) quando recebe uma imagem junto. Agora o link
// leva à página do filme (/f/<código>, com prévia própria) e, no celular, a pessoa escolhe: enviar o link ou a imagem.
async function shFilmLink(t) {
  try { const j = await api('/api/carteira?so=ref&t=' + encodeURIComponent(t)).then((r) => r.json()); if (j && j.ref) { REFI = j.ref; SHREF = j.ref.link; } if (j && j.filme) return j.filme; } catch (e) {}
  return shLink();
}
function shEscolha(d, link, text, file, btn) {
  let dlg = $('dShare');
  if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'dShare'; dlg.className = 'md shd'; dlg.setAttribute('aria-label', 'Compartilhar filme'); document.body.appendChild(dlg); }
  dlg.innerHTML = `<button type="button" class="mdx" data-close aria-label="Fechar">×</button><p class="trk">Compartilhar</p><h3 class="trq">${esc(base(d[0]))}</h3>`
    + '<button type="button" class="shop" data-sh="link"><b>🔗 Enviar o link</b><small>WhatsApp e mensagens: abre a página do filme</small></button>'
    + (file ? '<button type="button" class="shop" data-sh="img"><b>🖼️ Enviar a imagem</b><small>Stories e redes sociais</small></button>' : '')
    + '<button type="button" class="shop" data-sh="sessao"><b>👥 Sugerir para a sessão</b><small>Para combinar o filme com quem vai assistir junto</small></button>';
  dlg.onclick = async (e) => {
    const b = e.target.closest('[data-sh],[data-close]'); if (!b) return;
    dlg.close(); if (b.hasAttribute('data-close')) return;
    const ind = REFI ? `Seu link de indicação foi junto. Se um amigo assinar por ele, você ganha +${REFI.reward} créditos.` : '';
    if (b.dataset.sh === 'sessao') { const tx = await sessaoTexto(d, link); try { await navigator.share({ text: tx }); track('compartilhar', 3, d[0]); } catch (er) {} return; }
    if (b.dataset.sh === 'link') { try { await navigator.share({ title: `${base(d[0])} · Pipoca com Feijão`, url: link }); /* 11/12/2026 (André): só o link; título e sinopse já vêm na prévia */ track('compartilhar', 2, d[0]); if (ind) shAviso(btn, ind); } catch (er) {} return; }
    try { await navigator.share({ files: [file] }); track('compartilhar', 0, d[0]); } catch (er) {} // 11/12/2026 (André): a imagem vai sozinha, sem texto nem link (o link é a outra opção)
  };
  openD(dlg);
}
// 11/12/2026 (Plano de execução do funil, 7.2): sessão a dois ou em grupo. Texto curto para o WhatsApp, com o Grau de feijão
// publicado e as plataformas com confirmação em dia (as mesmas do "Onde assistir"; sem plataforma, o texto não inventa).
async function sessaoTexto(d, link) {
  let p = []; try { const j = await fetch('/api/onde?t=' + encodeURIComponent(d[0])).then((r) => r.json()); if (j && Array.isArray(j.p)) p = j.p; } catch (e) {}
  return [`🎬 Sugestão para a nossa sessão: ${base(d[0])}${d[4] ? ` (${d[4]})` : ''}`, d[22] ? `🫘 Grau de feijão ${d[22]}/10` : '', p.length ? `▶ Onde ver: ${p.join(', ')}` : '', link].filter(Boolean).join('\n');
}
async function shareFilm(t, btn) {
  const d = D.find((x) => x[0] === t); if (!d || !FULL()) return;
  const old = btn && btn.textContent; if (btn) { btn.disabled = true; btn.textContent = '⏳'; }
  try {
    const [blob, link] = await Promise.all([shImage(d), shFilmLink(d[0])]);
    const text = `${base(d[0])}${d[4] ? ` (${d[4]})` : ''}: uma indicação do Pipoca com Feijão. Veja o filme e descubra os seus: ${link}`;
    const file = blob && new File([blob], 'pipoca-com-feijao.png', { type: 'image/png' });
    if (navigator.share) {
      shEscolha(d, link, text, file && navigator.canShare && navigator.canShare({ files: [file] }) ? file : null, btn);
    } else if (blob) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'pipoca-com-feijao.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      try { await navigator.clipboard.writeText(text); } catch (e) {}
      shAviso(btn, 'Imagem baixada. O texto com o seu link de indicação foi copiado: é só colar na legenda.' + (REFI ? ` Se um amigo assinar por ele, você ganha +${REFI.reward} créditos.` : '')); track('compartilhar', 1, d[0]);
    }
  } finally { if (btn) { btn.disabled = false; btn.textContent = old; } }
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-share]'); if (!b) return; e.preventDefault(); e.stopPropagation(); shareFilm(b.dataset.share, b); }, true);
pickEl.addEventListener('click', (e) => {
  if (e.target.closest('.x')) { if (FULL()) { PICK = null; PICKG = null; LS.set('fdc:pickg', null); } else PREV = null; showPick(); return; }
  const pb = e.target.closest('.prb'); if (pb) { const box = pickEl.querySelector('.prm'); const open = box.hidden; box.hidden = !open; pb.setAttribute('aria-expanded', open); return; }
  const bb = e.target.closest('.bs'); if (bb) { const box = pickEl.querySelector('.bst'); const open = box.hidden; box.hidden = !open; bb.setAttribute('aria-expanded', open); return; }
  if (e.target.closest('.sv') && PICK && FULL()) { toggleSave(PICK[0], PICK); showPick(); showSaved(); render(); }
});
rollB.addEventListener('click', roll);
// 09/12/2026: "Sortear pelo meu gosto" (só assinantes, 1 crédito): a IA escolhe pelo perfil, conversas e avaliações.
// Funciona como o outro botão: aperta e sai a indicação, num card com o feijão (desde 10/12/2026, a única identidade visual).
rollG.addEventListener('click', async () => {
  if (!FULL() || rollG.disabled) return;
  rollG.disabled = true; rgMsg.hidden = true; track('sorteio_gosto', 1);
  try {
    const r = await api('/api/curador', { method: 'POST', body: JSON.stringify({}) }); let j = {}; try { j = await r.json(); } catch (e) {}
    if (j.chat != null && CH) { CH.chat = j.chat; try { chDraw(); } catch (e) {} }
    if (r.status === 402) { rgMsg.innerHTML = 'Seus créditos acabaram. <button type="button" data-wallet>Ver como ganhar mais</button>'; rgMsg.hidden = false; }
    else if (!r.ok || !j.t) { rgMsg.textContent = j.msg || 'Não consegui sortear agora. Tente de novo.'; rgMsg.hidden = false; }
    else {
      const d = D.find((x) => x[0] === j.t);
      if (d) { PICK = d; PICKG = 'jao'; LS.set('fdc:pickg', PICKG); track('sorteado', 0, d[0]); descAdd(d[0], 'gosto');
        rollG.classList.remove('spin'); void rollG.offsetWidth; rollG.classList.add('spin'); showPick(); pickEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
    }
  } catch (e) { rgMsg.textContent = 'Não consegui sortear agora. Tente de novo.'; rgMsg.hidden = false; }
  rollG.disabled = false;
});

// Lista salva no modo grátis
const savedEl = $('saved');
function showSaved() {
  if (FULL()) { savedEl.hidden = true; return; }
  const L = [...SV].map((t) => SVD[t]).filter(Boolean);
  savedEl.hidden = !L.length; if (!L.length) return;
  savedEl.innerHTML = '<h4>Seus filmes salvos</h4><ul>' + L.map((d) => `<li><span>${esc(disp(d))}</span><span><a href="${watchUrl(d)}" data-onde="${esc(d[0])}">Onde assistir</a><button type="button" data-rm="${esc(d[0])}" aria-label="Remover">×</button></span></li>`).join('') + '</ul>';
}
savedEl.addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (!b) return; toggleSave(b.dataset.rm); showSaved(); showPick(); });

// ---------- conta, login e assinatura ----------
const dLogin = $('dLogin'), dApoio = $('dApoio');
// ---------- Modo claro / escuro (10/12/2026) ----------
// Sem escolha, segue o aparelho. O botão ☀️/🌙 grava a escolha neste aparelho (pcf:tema) e vale nas próximas visitas.
const temaAtual = () => document.documentElement.dataset.theme || (matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
function mostrarTema() {
  const b = $('tema'); if (!b) return; const escuro = temaAtual() === 'dark', t = escuro ? 'Mudar para o modo claro' : 'Mudar para o modo escuro';
  b.textContent = escuro ? '☀️' : '🌙'; b.setAttribute('aria-label', t); b.title = t;
}
if ($('tema')) {
  $('tema').addEventListener('click', () => {
    const novo = temaAtual() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = novo; try { localStorage.setItem('pcf:tema', novo); } catch (e) {}
    mostrarTema();
  });
  mostrarTema();
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', mostrarTema); } catch (e) {}
}
const openD = (d) => { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } };
// ---------- Nome de usuário (10/12/2026) ----------
// Toda conta escolhe um nome único, usado em todo o site (topo, comunidade, resenhas, ranking, desafio). Na 1ª vez é obrigatório.
const dNome = $('dNome');
function pedirNome(obrigatorio) {
  if (!dNome || dNome.open) return;
  // obrigatorio: true = 1ª vez (com "Escolher depois"); 'escrever' = pedido ao escrever na comunidade; false = trocar o nome
  const esc1 = obrigatorio === 'escrever', ini = obrigatorio === true;
  dNome.dataset.obr = ini ? '1' : ''; dNome.querySelector('.mdx').hidden = ini;
  $('nmDepois').hidden = !ini; $('nmDepoisTx').hidden = !ini;
  $('nmTit').textContent = ini || esc1 ? 'Escolha seu nome de usuário' : 'Trocar nome de usuário';
  $('nmIn').value = ini || esc1 ? '' : (ME.nick || ''); $('nmMsg').textContent = ''; $('nmBtn').disabled = false;
  openD(dNome); setTimeout(() => $('nmIn').focus(), 50);
}
if (dNome) {
  dNome.addEventListener('cancel', (e) => { if (dNome.dataset.obr) e.preventDefault(); }); // na 1ª vez, Esc não fecha
  $('nmDepois').addEventListener('click', () => { LS.set('pcf:nomeDepois', true); dNome.dataset.obr = ''; dNome.close(); });
  $('nmForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const msg = $('nmMsg'), btn = $('nmBtn'), v = $('nmIn').value.trim();
    if (v.length < 3) { msg.textContent = 'Use de 3 a 24 caracteres.'; return; }
    btn.disabled = true; msg.textContent = 'Salvando…';
    let j = {}; try { const r = await api('/api/nome', { method: 'POST', body: JSON.stringify({ nick: v }) }); j = await r.json().catch(() => ({})); if (!r.ok) throw 0; } catch (er) { btn.disabled = false; msg.textContent = j.msg || 'Não consegui salvar agora. Tente de novo.'; return; }
    ME.nick = j.nick; LS.set('fdc:me', ME); dNome.dataset.obr = ''; dNome.close(); setMode(); try { ppMark('nome'); } catch (er) {}
    if (document.body.classList.contains('cmode')) { try { cRoute(); } catch (er) {} }
  });
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-trocar-nome]')) { e.preventDefault(); pedirNome(false); } });
document.addEventListener('click', (e) => { if (e.target.closest('[data-escolher-nome]')) { e.preventDefault(); pedirNome('escrever'); } });
document.querySelectorAll('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

let afterLogin = null;
function askLogin(then) { afterLogin = then || null; $('lgMsg').textContent = '';
  dLogin.querySelector('h3').textContent = then === 'criar' ? 'Criar uma conta' : 'Entrar';
  $('lgBtn').textContent = then === 'criar' ? 'Criar conta grátis' : 'Enviar link de acesso';
  $('lgTx').innerHTML = then === 'chat' ? 'Entre com seu e-mail para pedir indicações ao chat. Contas novas têm <b>3 indicações grátis</b>, que começam na trilha de 7 perguntas. Enviamos um link de acesso, sem senha.'
    : then === 'sugerir' ? 'Entre com seu e-mail para sugerir um filme ao acervo. Enviamos um link de acesso, sem senha. Depois do login, toque de novo em Sugerir um filme.'
    : then === 'criar' ? 'Crie sua conta grátis com seu e-mail, sem senha: enviamos um link de acesso. Você ganha <b>3 indicações grátis</b>. <button type="button" class="lnk" data-trilha>Dica: comece pela trilha de 7 perguntas</button> e já receba a 1ª.'
    : GOOGLE ? 'Entre com a sua conta Google, num toque, ou com o seu e-mail (enviamos um link de acesso, sem senha).' : 'Digite seu e-mail. Enviamos um link de acesso, sem senha.'; openD(dLogin); setTimeout(() => $('lgEmail').focus(), 50); }
// ---------- sugerir um filme ----------
// Quem está logado manda nome, ano (opcional), onde encontrou o filme (obrigatório desde 10/12/2026) e por quê. O dono vê no Painel, gera o card com a IA e inclui no acervo.
const dSug = $('dSug');
async function sugMine() {
  const el = $('sgMine'); el.innerHTML = '';
  try {
    const j = await api('/api/sugestoes').then((r) => r.json());
    if (!j.items || !j.items.length) return;
    el.innerHTML = '<ul class="sgl" aria-label="Suas sugestões">' + j.items.slice(0, 5).map((x) => `<li><b>${esc(x.film || x.title + (x.year ? ' (' + x.year + ')' : ''))}</b></li>`).join('') + '</ul>';
  } catch (e) {}
}
function openSug(pre) {
  if (!ME.loggedIn) { askLogin('sugerir'); return; }
  $('sgForm').reset(); $('sgMsg').textContent = ''; $('sgY').max = new Date().getFullYear() + 1;
  if (pre) $('sgT').value = pre;
  openD(dSug); sugMine(); setTimeout(() => $(pre ? 'sgW' : 'sgT').focus(), 50);
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-sugerir]'); if (!b) return; e.preventDefault(); openSug(b.dataset.sugerir || ''); });
$('sgForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const m = $('sgMsg'), btn = $('sgBtn'), title = $('sgT').value.trim(), year = $('sgY').value.trim();
  if (title.length < 2) { m.textContent = 'Escreva o nome do filme.'; $('sgT').focus(); return; }
  if (year && !/^\d{4}$/.test(year)) { m.textContent = 'Confira o ano de lançamento (ex.: 2013) ou deixe em branco.'; $('sgY').focus(); return; }
  if ($('sgO').value.trim().length < 2) { m.textContent = 'Conte onde você encontrou o filme (ex.: MUBI, Netflix).'; $('sgO').focus(); return; }
  if ($('sgW').value.trim().length < 3) { m.textContent = 'Conte por que você está sugerindo esse filme.'; $('sgW').focus(); return; }
  btn.disabled = true; m.textContent = 'Enviando…';
  try {
    const r = await api('/api/sugestoes', { method: 'POST', body: JSON.stringify({ title, year, onde: $('sgO').value.trim(), motivo: $('sgW').value.trim(), grau: +$('sgG').value || null }) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { dSug.close(); askLogin('sugerir'); return; }
    if (j.ja) { m.innerHTML = `Boa escolha: esse já está no acervo, <b>${esc(j.ja)}</b>.${FULL() ? ` <button type="button" class="lnk" data-find="${esc(j.ja)}">Ver no acervo</button>` : ''}`; return; }
    if (j.repetida) { m.textContent = 'Você já tinha sugerido esse. Ele está na fila da curadoria.'; return; }
    if (j.ok) { $('sgForm').reset(); m.textContent = 'Recebemos! 🫘 A curadoria vai conferir se ele tem feijão.'; sugMine(); return; }
    m.textContent = j.error === 'limite' ? `Você já mandou ${j.limite || 5} sugestões hoje. Volte amanhã!` : j.error === 'ano' ? 'Confira o ano de lançamento.' : j.error === 'ano_obrigatorio' ? 'Por enquanto, informe também o ano de lançamento.' : j.error === 'onde' ? 'Conte onde você encontrou o filme.' : j.error === 'motivo' ? 'Conte por que você está sugerindo esse filme.' : j.error === 'titulo' ? 'Escreva o nome do filme.' : 'Não consegui enviar agora. Tente de novo em instantes.';
  } catch (err) { m.textContent = 'Não consegui enviar agora. Tente de novo em instantes.'; }
  finally { btn.disabled = false; }
});
dSug.addEventListener('click', (e) => { if (e.target.closest('[data-find]')) dSug.close(); });
// Entrar com Google: um toque, sem abrir o e-mail. A conta é a mesma do link por e-mail quando o e-mail é igual.
async function googleLogin(btn, redirect, mkt, msg) {
  if (!sb || !GOOGLE) return;
  btn.disabled = true; if (msg) msg.textContent = 'Abrindo o Google…';
  if (mkt) LS.set('fdc:mkt', Date.now()); // opt-in de novidades: gravado na conta quando ela volta do Google
  if (GCID) { // o Google mostra "pipocacomfeijao.com.br" (e não o endereço técnico do Supabase) e devolve o login direto aqui
    try {
      const nonce = rnd(), state = rnd();
      LS.set('fdc:gid', { nonce, state, at: Date.now() });
      const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      u.search = new URLSearchParams({ client_id: GCID, redirect_uri: location.origin + '/', response_type: 'id_token', scope: 'openid email profile', nonce: await sha256hex(nonce), state, prompt: 'select_account' }).toString();
      window.fdcGo(u.toString()); return;
    } catch (e) { /* navegador sem crypto: usa o caminho padrão do Supabase */ }
  }
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirect, queryParams: { prompt: 'select_account' } } });
  if (error) { btn.disabled = false; if (msg) msg.textContent = 'Não consegui abrir o login do Google agora. Use o link por e-mail.'; }
}
const rnd = () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
async function sha256hex(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
window.fdcGo = (u) => location.assign(u);
// Volta do Google: o endereço traz #id_token=…&state=…; confere o state e entra no Supabase com o token (mesma conta do e-mail).
async function googleReturn() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.has('state') || !(h.has('id_token') || h.has('error'))) return;
  history.replaceState(null, '', location.pathname + location.search); // o token não fica no endereço
  const g = LS.get('fdc:gid', null); LS.set('fdc:gid', null);
  if (!g || h.get('state') !== g.state || Date.now() - (g.at || 0) > 30 * 60e3 || !h.get('id_token')) return; // cancelou ou não veio daqui
  let ok = false;
  try { const { data, error } = await sb.auth.signInWithIdToken({ provider: 'google', token: h.get('id_token'), nonce: g.nonce }); if (!error && data && data.session) { SESSION = data.session; ok = true; } } catch (e) {}
  if (!ok) { askLogin(); $('lgMsg').textContent = 'Não consegui entrar com o Google agora. Tente de novo ou receba o link por e-mail.'; }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-google]'); if (!b) return;
  if (b.dataset.google === 'trilha') {
    track('trilha_email');
    const ans = trJoin(); LS.set('fdc:trilha', { ...(LS.get('fdc:trilha', null) || {}), a: ans, at: Date.now(), pv: TR.pv || null });
    googleLogin(b, trVolta(), $('trNews') && $('trNews').checked, $('trMsg'));
  } else {
    LS.set('filmes-apos-login', ['assinar', 'giros', 'girar', 'chat'].includes(afterLogin) ? afterLogin : '');
    googleLogin(b, location.origin + '/', $('lgNews').checked, $('lgMsg'));
  }
});
$('lgForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('lgEmail').value.trim(), msg = $('lgMsg'), btn = $('lgBtn');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = 'Digite um e-mail válido.'; return; }
  btn.disabled = true; msg.textContent = 'Enviando…';
  LS.set('filmes-apos-login', ['assinar', 'giros', 'girar', 'chat'].includes(afterLogin) ? afterLogin : '');
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + '/', data: { marketing: $('lgNews').checked, marketing_at: $('lgNews').checked ? new Date().toISOString() : null } } });
  btn.disabled = false;
  msg.innerHTML = error ? (error.status === 429 || /rate|second|segund/i.test(error.message || '') ? 'Acabamos de enviar um link para este e-mail. Confira a caixa de entrada (e o spam). Se não chegou, aguarde 1 minuto e peça de novo.' : 'Não consegui enviar agora. Tente de novo em alguns minutos.') : `Pronto! Enviamos um link de acesso para <b>${esc(email)}</b>. Abra o e-mail e toque no link (veja também o spam).`;
});

// Assinar não exige login: o visitante digita o e-mail e vai direto ao Mercado Pago.
// A conta é criada/ligada depois do pagamento (veja claimPurchase e /api/claim).
async function subscribe() {
  const btn = $('subBtn'), msg = $('subMsg');
  const body = {};
  if (!SESSION) {
    const email = $('subEmail').value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) { msg.textContent = 'Digite o seu e-mail para continuar.'; $('subEmail').focus(); return; }
    body.email = email; body.marketing = $('subNews').checked;
  }
  { // e-mail da conta do Mercado Pago (o MP recusa o pagamento se for diferente do e-mail da assinatura)
    const mpe = $('subMpEmail').value.trim().toLowerCase();
    if (mpe && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(mpe)) { msg.textContent = 'Confira o e-mail da sua conta do Mercado Pago.'; $('subMpEmail').focus(); return; }
    if (mpe) body.mp_email = mpe;
  }
  body.plano = planoEscolhido(); // 'mensal' ou 'anual' (o servidor confere e define o valor)
  { const rf = LS.get('fdc:ref', null); if (rf && rf.c) body.ref = rf.c; } // veio pelo link de um amigo
  body.sid = MSID; body.src = MSRC; body.a = MATTR; // checkout iniciado e origem da 1ª visita (Fase 2 do painel)
  btn.classList.add('busy'); msg.textContent = 'Abrindo o Mercado Pago…';
  try {
    const r = await api('/api/subscribe', { method: 'POST', body: JSON.stringify(body) }); const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (_) {}
    if (j.url) {
      if (j.claim) LS.set('fdc:claim', { c: j.claim, e: body.email, at: Date.now() });
      if (j.id) LS.set('fdc:checkout', { id: j.id, plano: j.plano, at: Date.now() }); // para a tela de volta saber o que aconteceu
      location.href = j.url; return;
    }
    msg.textContent = j.msg && ['email', 'ativa', 'limite', 'assinante', 'plano'].includes(j.error) ? j.msg : 'Não consegui abrir o pagamento agora. Tente de novo em instantes. (código ' + r.status + (j.msg ? ': ' + j.msg : j.error ? ': ' + j.error : '') + ')';
    if (j.error === 'ativa') { msg.innerHTML = esc(j.msg) + ' <button type="button" class="lnk" id="subLogin">Entrar</button>'; $('subLogin').onclick = () => { dApoio.close(); askLogin(); $('lgEmail').value = body.email; }; }
  } catch (e) { msg.textContent = 'Não consegui abrir o pagamento agora. Tente de novo em instantes. (' + String(e && e.message || e).slice(0, 120) + ')'; }
  btn.classList.remove('busy');
}
// Planos (dez/2026): mensal R$ 12,90 todo mês · anual R$ 99,90 cobrado de uma vez a cada 12 meses (≈ R$ 8,33/mês só para comparar).
const PLANO_TXT = {
  mensal: { nota: 'No cartão · R$ 12,90 cobrados todo mês · cancele quando quiser', btn: 'Mensal · R$ 12,90 por mês no cartão' },
  anual: { nota: 'No cartão · R$ 99,90 cobrados de uma vez agora e renovados a cada 12 meses · não é parcelado · cancele quando quiser', btn: 'Anual · R$ 99,90 por ano no cartão' },
  fundador: { nota: 'No cartão · R$ 9,99 cobrados todo mês, o seu preço de fundador · cancele quando quiser', btn: 'Fundador · R$ 9,99 por mês no cartão' },
};
const FUND_HTML = () => '<label class="pl pl-fund"><input type="radio" name="plano" value="fundador"><i class="plr" aria-hidden="true"></i><span class="pli"><span class="plk">Mensal de fundador <em class="plt">Seu preço de sempre</em></span><span class="pls">cobrado todo mês</span></span><span class="plp"><span class="plv"><b>R$ 9,99</b>/mês</span></span></label>';
const planoEscolhido = () => { const r = document.querySelector('#dApoio input[name="plano"]:checked'); return r && ['mensal', 'fundador'].includes(r.value) ? r.value : 'anual'; };
let MIG = null; // migração para a conta do CNPJ: { fundador, ate } (vem do /api/me)
// 10/12/2026 (Ciclo 1, checkout): resumo com o que é cobrado hoje e a data da renovação.
const dataBR = (d) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const maisMeses = (n) => { const d = new Date(); d.setMonth(d.getMonth() + n); return d; };
const RESUMO = { mensal: () => `No cartão · R$ 12,90 cobrados hoje · renova todo mês (a próxima em ${dataBR(maisMeses(1))}) · cancele quando quiser`, anual: () => `No cartão · R$ 99,90 cobrados hoje, de uma vez · renova em ${dataBR(maisMeses(12))} · não é parcelado · cancele quando quiser` };
function mostraPlano() { const k = planoEscolhido(), t = PLANO_TXT[k]; $('plNota').textContent = MIG ? t.nota.replace(' cobrados de uma vez agora e renovados', ' cobrados de uma vez na data acima e renovados').replace(' cobrados todo mês', ' cobrados todo mês a partir da data acima') : RESUMO[k] ? RESUMO[k]() : t.nota; $('subSmall').textContent = t.btn; $('subMsg').textContent = ''; }
document.querySelector('#dApoio .planos').addEventListener('change', (e) => { if (e.target.name === 'plano') mostraPlano(); }); // delegado: a opção de fundador é criada depois
$('mpOutro').addEventListener('click', () => { $('subMp').hidden = false; $('mpOutro').hidden = true; $('mpOutro').setAttribute('aria-expanded', 'true'); const me = $('subMpEmail'); if (SESSION && me.value.trim().toLowerCase() === String(SESSION.user.email || '').toLowerCase()) me.select(); me.focus(); });
function openApoio(paywall, mig) { track('assinar'); $('subMsg').textContent = ''; $('subWho').hidden = !!SESSION;
  { const n = $('dia1Nota'); if (n) { const h = mig ? '' : dia1HTML(); n.innerHTML = h; n.hidden = !h; } }
  // Migração (fundadores): Anual ou Mensal de fundador (preço de sempre); nada é cobrado agora, a nova começa quando a atual renovaria.
  MIG = mig || null;
  // 11/12/2026 (Plano do funil, seção 8): nada de fundador na página nem no código da janela; a opção só é criada
  // para o próprio fundador, na renovação dele (tratado de forma pessoal e à parte).
  if (MIG && MIG.fundador && !document.querySelector('#dApoio .pl-fund')) document.querySelector('#dApoio .pl-mensal').insertAdjacentHTML('beforebegin', FUND_HTML());
  { const fund = !!(MIG && MIG.fundador), pf = document.querySelector('#dApoio .pl-fund'); if (pf) pf.hidden = !fund; document.querySelector('#dApoio .pl-mensal').hidden = fund;
    const n = $('migNota'); n.hidden = !MIG;
    if (MIG) { const d = MIG.ate ? new Date(new Date(MIG.ate).getTime() - 3 * 864e5) : null; const quando = d && d > Date.now() ? d.toLocaleDateString('pt-BR') : 'hoje';
      n.innerHTML = `🔄 <b>Renovação da sua assinatura</b> (o Pipoca com Feijão agora recebe pela conta da empresa). <b>Nada é cobrado agora:</b> a nova assinatura começa em <b>${esc(quando)}</b>, quando a atual renovaria, e a atual é cancelada sozinha. Seu acesso continua igual.<br>🎁 <b>Escolhendo o Anual, você ganha +5 créditos no chat.</b>`; }
    document.querySelector('#dApoio .pl-anual .plg').textContent = MIG ? '🎁 +5 créditos' : '🎁 +5 créditos'; $('anualBon').hidden = !!MIG; }
  { const an = document.querySelector('#dApoio input[name="plano"][value="anual"]'); if (an) { an.checked = true; mostraPlano(); } } // abre sempre com o Anual marcado
  { const me = $('subMpEmail'); if (!me.value && SESSION && SESSION.user && SESSION.user.email) me.value = SESSION.user.email; me.placeholder = SESSION ? 'E-mail da sua conta do Mercado Pago' : 'E-mail da sua conta do Mercado Pago';
    // O campo do e-mail do Mercado Pago fica recolhido: só aparece para quem toca em "usa outro e-mail?" (ou já tinha trocado antes).
    const mine = SESSION && SESSION.user ? String(SESSION.user.email || '').toLowerCase() : '';
    const aberto = !!me.value.trim() && me.value.trim().toLowerCase() !== mine; $('subMp').hidden = !aberto; $('mpOutro').hidden = aberto; $('mpOutro').setAttribute('aria-expanded', String(aberto)); }
  $('payHead').hidden = $('payEnd').hidden = !paywall; openD(dApoio); } // o cartão com o preço aparece sempre (6E)
// Paywall: depois das 3 indicações grátis (ou ao tocar num recurso bloqueado).
// 10/12/2026 (Ciclo 1): botões dos planos da página de vendas (/assinatura e home): abrem a janela de assinatura com o plano marcado.
function abrirPlano(p) {
  if (FULL() && !ME.admin) { const j = $('asJa'); if (j) { j.hidden = false; j.scrollIntoView({ behavior: 'smooth', block: 'center' }); } return; }
  openApoio(false);
  const r = document.querySelector(`#dApoio input[name="plano"][value="${p}"]`); if (r && !r.closest('[hidden]')) { r.checked = true; mostraPlano(); }
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-plano]'); if (b) { e.preventDefault(); abrirPlano(b.dataset.plano); } });
if (document.body.classList.contains('salespage')) track('assinar');
const openPaywall = () => { document.querySelectorAll('dialog[open]').forEach((d) => d.id !== 'dApoio' && d.close()); openApoio(PK().ready && !PK().left); };
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-paywall]')) { e.preventDefault(); openPaywall(); }
  if (e.target.closest('[data-trilha]')) { e.preventDefault(); if (e.target.closest('#hero')) track('cta'); if (dLogin.open) dLogin.close(); openTrilha(); }
});
// Volta do Mercado Pago de quem assinou sem login: entra na conta sem precisar abrir o e-mail.
// poll = voltou agora do Mercado Pago (mostra o aviso e tenta por ~40 s). Sem poll: uma conferência silenciosa.
// 10/12/2026 (Ciclo 1, checkout): a volta do Mercado Pago explica o que aconteceu, consultando a situação da assinatura
// (/api/checkout, só leitura). O acesso continua dependendo do aviso do Mercado Pago, nunca desta consulta.
const CK_MSG = {
  aprovada: '✅ O Mercado Pago aprovou o pagamento. Estamos liberando o seu acesso: pode levar alguns minutos, e avisamos por e-mail.',
  pendente: '⏳ A assinatura ainda não foi concluída no Mercado Pago. Se você terminou o pagamento, a confirmação chega em alguns minutos (avisamos por e-mail).',
  nao_concluida: '⚠️ O pagamento não foi concluído no Mercado Pago, então a assinatura não foi criada.',
  desconhecida: 'Ainda não recebemos a confirmação do Mercado Pago. Se você concluiu o pagamento, a liberação chega em alguns minutos: avisamos por e-mail.',
};
async function voltaCheckout(id) {
  const ck = LS.get('fdc:checkout', null); id = id || (ck && Date.now() - (ck.at || 0) < 864e5 ? ck.id : '');
  let s = 'desconhecida';
  if (id) { try { const j = await fetch('/api/checkout?id=' + encodeURIComponent(id)).then((r) => r.json()); if (CK_MSG[j.situacao]) s = j.situacao; } catch (e) {} }
  const ok = $('okMsg'); ok.hidden = false;
  ok.innerHTML = esc(CK_MSG[s]) + (s === 'pendente' || s === 'nao_concluida' ? ' <button type="button" class="lnk" data-paywall>Tentar de novo</button>' : '');
  if (s === 'nao_concluida') LS.set('fdc:checkout', null);
  return s;
}
async function claimPurchase(poll) {
  const cl = LS.get('fdc:claim', null); if (!cl || !cl.c) return false;
  if (Date.now() - (cl.at || 0) > 7 * 864e5) { LS.set('fdc:claim', null); return false; }
  const ok = $('okMsg'); if (poll) { ok.hidden = false; ok.textContent = '⏳ Confirmando sua assinatura…'; }
  for (let i = 0; i < (poll ? 10 : 1); i++) {
    let j = {}; try { j = await fetch('/api/claim', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ claim: cl.c }) }).then((r) => r.json()); } catch (e) {}
    if (j.status === 'ok') {
      LS.set('fdc:claim', null);
      const { error } = await sb.auth.verifyOtp({ token_hash: j.token_hash, type: j.type });
      ok.hidden = false;
      if (!error) { const { data } = await sb.auth.getSession(); SESSION = data.session; await refreshMe(); ok.innerHTML = '🎉 Assinatura ativa! Você já está dentro do acervo completo. Enviamos um e-mail para confirmar o seu endereço.'; return true; }
      ok.innerHTML = `🎉 Assinatura ativa! Enviamos o link de acesso para <b>${esc(j.email)}</b>.`; return true;
    }
    if (j.status === 'email') { LS.set('fdc:claim', null); ok.hidden = false; ok.innerHTML = `🎉 Assinatura ativa! Como <b>${esc(j.email || cl.e || 'este e-mail')}</b> já tinha conta, enviamos um link de acesso para esse e-mail.`; return true; }
    if (j.status === 'usado' || j.status === 'expirado' || j.error) { LS.set('fdc:claim', null); if (poll) ok.hidden = true; return false; }
    if (poll) await new Promise((r) => setTimeout(r, 4000)); // pagamento ainda sendo aprovado
  }
  if (poll) await voltaCheckout(claimPurchase.id || '');
  return false;
}
// Conta criada pela assinatura sem login: ao entrar pelo link do e-mail, derruba as outras sessões
// (protege contra quem pagou digitando o e-mail de outra pessoa) e confirma o e-mail se houver código (?v=).
async function claimGuard() {
  if (!SESSION) return;
  const am = (SESSION.user && SESSION.user.app_metadata) || {};
  const v = LS.get('fdc:v', '');
  if (am.claim_unverified && URL_LOGIN) await sb.auth.signOut({ scope: 'others' }).catch(() => {});
  if (v) { try { await api('/api/claim-verify', { method: 'POST', body: JSON.stringify({ v }) }); } catch (e) {} LS.set('fdc:v', ''); }
}
$('subBtn').addEventListener('click', subscribe);
$('apoiar').addEventListener('click', () => openApoio());
$('entrar').addEventListener('click', async () => {
  if (SESSION) { try { ['fdc:me', 'fdc:cat', 'fdc:chat', 'fdc:conv', 'fdc:prev', 'fdc:trilha', 'pcf:painel2fa'].forEach((k) => localStorage.removeItem(k)); } catch (e) {} CHM = []; CH = { chat: null, on: true }; CONV = newConv(); PREV = null; await sb.auth.signOut({ scope: 'local' }).catch(() => {}); /* sai só deste aparelho */ SESSION = null; D = []; ME = { loggedIn: false }; tab = 'all'; setMode(); return; }
  askLogin();
});

// ---------- Pix (pacotes do chat dos assinantes; a compra de indicações foi encerrada na Etapa 1) ----------
const dGiros = $('dGiros');
const brl = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
let gTimer = null;
// 11/12/2026 (André): sem Pix enquanto MEI. Créditos só no cartão (Checkout do Mercado Pago).
dGiros.addEventListener('close', () => clearInterval(gTimer));
// Gera um Pix (indicações ou pacote do chat) e acompanha até ser pago.
async function startPix(body, onPaid) {
  const msg = $('gMsg'); msg.textContent = 'Preparando o pagamento…'; $('gTit').textContent = 'Pagamento';
  const r = await api('/api/giros', { method: 'POST', body: JSON.stringify(body) }); const txt = await r.text(); let j = {};
  try { j = JSON.parse(txt); } catch (e) { throw new Error(`Não consegui gerar o Pix agora (erro ${r.status}). Tente de novo em instantes.`); }
  if (r.ok && j.url) { // cartão: vai para o Checkout do Mercado Pago e volta em /?creditos=<pedido>
    LS.set('pcf:compra', { oid: j.oid, qty: j.qty, at: Date.now() }); msg.textContent = 'Abrindo o pagamento no Mercado Pago…'; location.href = j.url; return;
  }
  throw new Error(j.msg || 'Não consegui abrir o pagamento agora. Tente de novo em instantes.'); // sem Pix (MEI): só o Checkout no cartão
}


// ---------- card "Onde assistir" ----------
// Selo de confirmação no estilo do site (azul petróleo + amarelo, como o card da Comunidade).
const OCK = '<svg class="ock" viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><defs><linearGradient id="ockg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f5d64"/><stop offset="1" stop-color="#1b3a3f"/></linearGradient></defs><circle cx="14" cy="14" r="12.5" fill="url(#ockg)" stroke="#ffd76a" stroke-width="1.5"/><path d="M8.6 14.4l3.6 3.5 7.2-7.6" fill="none" stroke="#ffd76a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// Só o nome da plataforma com o selo de confirmação, e só quando a conferência está em dia (functions/_vod.js).
// Sem links, preços, tipo de acesso ou redirecionamentos.
const dOnde = $('dOnde');
async function openOnde(title) {
  track('onde', 0, title);
  const d = (D || []).find((x) => x[0] === title) || (PICK && PICK[0] === title ? PICK : null);
  $('oTit').textContent = d ? disp(d) : title;
  $('oBody').innerHTML = '<p class="msg">Carregando…</p>'; openD(dOnde);
  let j = null; try { j = await fetch('/api/onde?t=' + encodeURIComponent(title)).then((r) => r.json()); } catch (e) {}
  const p = j && Array.isArray(j.p) ? j.p : null;
  $('oBody').innerHTML = !p ? '<p class="onone">Não consegui carregar agora. Tente de novo em instantes.</p>'
    : p.length ? `<h4>🇧🇷 No Brasil</h4><ul class="olist">${p.map((s) => `<li class="osv">${OCK}<b>${esc(s)}</b></li>`).join('')}</ul>`
    : Array.isArray(j.fora) && j.fora.length ? '' // 12/12/2026 (André): com "Disponível em outros países", sem o aviso de não encontrado
    : '<p class="onone">Ainda não encontramos este filme em plataformas oficiais. Isso não quer dizer que ele não esteja disponível: a conferência é feita à mão e atualizada aos poucos.</p>' // 11/12/2026 (André);
  // 11/12/2026 (André): só quando não há plataforma no Brasil: "Disponível em outros países", um item por plataforma, "Netflix - Portugal" (sem links)
  if (p && !p.length && Array.isArray(j.fora) && j.fora.length) $('oBody').insertAdjacentHTML('beforeend', `<h4>🌍 Disponível em outros países</h4><ul class="olist ofora">${j.fora.flatMap((f) => (f.p || []).map((s) => `<li><b>${esc(s)}</b> - ${esc(f.pais)}</li>`)).slice(0, 16).join('')}</ul>`);
  // 10/12/2026: frase padrão em todo "Onde assistir" (texto do André)
  if (p) $('oBody').insertAdjacentHTML('beforeend', '<p class="odt">A curadoria considera apenas canais oficiais e conteúdos licenciados.<br>A plataforma informada pode oferecer o filme na assinatura ou com pagamento à parte.<br>Disponibilidade sujeita a mudanças.</p>');
  // 10/12/2026: a curadoria é feita aos poucos, com a ajuda da comunidade
  if (p && SESSION) $('oBody').insertAdjacentHTML('beforeend', `<p class="oinfo">${p.length ? 'Viu algo errado ou achou em outro streaming?' : 'Achou em algum lugar oficial?'} <button type="button" data-corrigir="${esc(title)}" data-ck="onde">Avise a gente</button></p>`);
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-onde]'); if (!a) return;
  e.preventDefault(); openOnde(a.dataset.onde);
});
// ---------- ✏️ Sugerir correção (08/12/2026): Grau de feijão, classificação indicativa ou onde assistir ----------
// Vai para a fila do Painel (Catálogo › Correções); nada muda no site sem a curadoria conferir.
const dCorr = $('dCorr'); let CR = { t: '', k: '' };
const CR_CI = [['L', 'L · Livre'], ['10', '10 anos'], ['12', '12 anos'], ['14', '14 anos'], ['16', '16 anos'], ['18', '18 anos'], ['NC', 'Não foi classificado no Brasil']];
function crFields() {
  document.querySelectorAll('#dCorr [data-ck]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.ck === CR.k)));
  const d = (D || []).find((x) => x[0] === CR.t) || (PICK && PICK[0] === CR.t ? PICK : null), g = d ? +d[22] || 0 : 0;
  $('crF').innerHTML = CR.k === 'grau' ? `<p class="cnow">Hoje: ${g ? '🫘 ' + g + '/10' : 'ainda sem Grau de feijão publicado'}. O grau mede o quanto o filme foge do convencional, não se ele é bom.</p><label class="lb" for="crV">Que Grau de feijão ele merece?</label><select id="crV"><option value="">Escolha</option>${Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}">${i + 1}/10${i === 0 ? ' · mais perto do convencional' : i === 9 ? ' · extremamente inesperado' : ''}</option>`).join('')}</select>`
    : CR.k === 'classind' ? `<label class="lb" for="crV">Qual é a classificação indicativa certa no Brasil?</label><select id="crV"><option value="">Escolha</option>${CR_CI.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`
    : CR.k === 'onde' ? `<label class="lb" for="crV">Em qual streaming você viu o filme?</label><input id="crV" maxlength="60" autocomplete="off" placeholder="Ex.: MUBI, Prime Video, Looke"><label class="lb" for="crTp">Como está disponível?</label><select id="crTp"><option value="assinatura">Na assinatura</option><option value="aluguel">Para alugar</option><option value="compra">Para comprar</option><option value="gratis">Grátis</option></select>`
    : '<p class="cnow">Escolha acima o que você quer corrigir.</p>';
}
function openCorr(t, k) {
  if (!SESSION) { askLogin(); return; }
  const d = (D || []).find((x) => x[0] === t) || (PICK && PICK[0] === t ? PICK : null);
  CR = { t, k: k || '' }; $('crTit').textContent = d ? disp(d) : t; $('crNote').value = ''; $('crMsg').textContent = ''; $('crBtn').disabled = false; $('crForm').hidden = false;
  crFields(); if (dOnde.open) dOnde.close(); openD(dCorr);
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-corrigir]'); if (!b) return; e.preventDefault(); openCorr(b.dataset.corrigir, b.dataset.ck || ''); });
dCorr.addEventListener('click', (e) => { const b = e.target.closest('[data-ck]'); if (!b || !dCorr.contains(b)) return; CR.k = b.dataset.ck; crFields(); const v = $('crV'); if (v) v.focus({ preventScroll: true }); });
$('crForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const m = $('crMsg'), v = $('crV');
  if (!CR.k) { m.textContent = 'Escolha o que você quer corrigir.'; return; }
  if (!v || !v.value.trim()) { m.textContent = CR.k === 'onde' ? 'Diga em qual streaming você viu.' : 'Escolha um valor.'; v && v.focus(); return; }
  $('crBtn').disabled = true; m.textContent = 'Enviando…';
  let r = null; try { r = await api('/api/correcoes', { method: 'POST', body: JSON.stringify({ film: CR.t, kind: CR.k, value: v.value.trim(), tipo: $('crTp') ? $('crTp').value : undefined, note: $('crNote').value }) }); } catch (er) {}
  const j = r ? await r.json().catch(() => ({})) : {};
  if (r && r.ok) { m.textContent = j.repetida ? 'Você já tinha mandado esse aviso. Obrigado!' : '✅ Obrigado! A curadoria vai conferir.'; setTimeout(() => { if (dCorr.open) dCorr.close(); }, 1600); return; }
  $('crBtn').disabled = false;
  m.textContent = j.error === 'limite' ? 'Você já mandou muitos avisos hoje. Volte amanhã!' : j.error === 'link' ? 'Sem links no comentário, por favor.' : j.error === 'valor' ? 'Confira o que você escreveu.' : 'Não consegui enviar agora. Tente de novo em instantes.';
});
// ---------- chat de indicação personalizada ----------
const dChat = $('dChat'), chLog = $('chLog'), chIn = $('chIn');
const md = (t) => esc(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*/g, '');
let CH = { chat: null, on: true }, CHM = LS.get('fdc:chat', []) || [], CHF = {}, CHQ = false;
// Conversa atual. Na conta grátis, cada conversa que entrega um filme usa 1 indicação; dúvidas depois dela não gastam.
const newConv = () => { const c = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^A-Za-z0-9]/g, '').slice(0, 24); LS.set('fdc:conv', c); return c; };
let CONV = LS.get('fdc:conv', '') || newConv();
const FREECHAT = () => CH.mode === 'picks';
const convMsgs = () => CHM.filter((m) => m.conv === CONV);
// Assinante: depois de 3 horas parado, a conversa recomeça do zero: a IA esquece as mensagens anteriores
// (que continuam na tela, acima de "Nova conversa", e guardadas na conta).
const CHAT_TTL = 3 * 3600e3;
const chFresh = () => { if (FREECHAT()) return false; /* conta grátis: a conversa é a da indicação (dúvidas sobre o filme seguem sem gastar) */ const last = CHM[CHM.length - 1], t = last && Date.parse(last.at || ''); if (Number.isFinite(t) && Date.now() - t > CHAT_TTL) { CONV = newConv(); return true; } return false; };
// 12/12/2026 (André): assinante: cada filme indicado usa 1 crédito. Antes de cada pedido a pessoa escolhe o caminho:
// "Quero logo a indicação" (1 filme · 1 crédito) ou "Quero especificar mais" (perguntas grátis e depois 2 filmes · 2 créditos).
// Depois de uma indicação, também "É só uma dúvida" (não gasta). A escolha vale até o próximo filme chegar.
let CHE = LS.get('fdc:che', null), CHPEND = '', CHLAST = '';
const cheAtual = () => (CHE && CHE.c === CONV ? CHE.e : null);
const cheSet = (e) => { CHE = e ? { c: CONV, e } : null; LS.set('fdc:che', CHE); };
const chPrecisaEscolher = () => !FREECHAT() && !cheAtual();
function chEscolha(t) {
  CHPEND = t; chIn.value = '';
  chLog.querySelectorAll('.chesc').forEach((x) => x.remove());
  const n = CH.chat, depois = convMsgs().some((m) => m.role === 'assistant' && m.films && m.films.length);
  const dois = ME.admin || !(n < 2);
  const box = document.createElement('div'); box.className = 'chesc';
  box.innerHTML = `<p>Como você prefere?</p><div class="chq"><button type="button" data-e="logo">🎯 Quero logo a indicação<small>1 filme · 1 crédito</small></button><button type="button" data-e="conversa">💬 Quero especificar mais<small>${dois ? 'perguntas grátis + 2 filmes · 2 créditos' : 'perguntas grátis + 1 filme · 1 crédito (seu saldo)'}</small></button>${depois ? '<button type="button" data-e="duvida">❓ É só uma dúvida<small>não gasta crédito</small></button>' : ''}</div>`;
  box.addEventListener('click', (e) => { const b = e.target.closest('button[data-e]'); if (!b || $('chSend').disabled) return;
    box.remove(); cheSet(b.dataset.e); chIn.value = CHPEND; CHPEND = ''; $('chForm').requestSubmit(); });
  chSay('u', esc(t)).classList.add('chpend'); chLog.append(box); chScroll(box);
  $('chMsg').textContent = 'Cada filme indicado usa 1 crédito. Perguntas e dúvidas não gastam.';
}
const convFilm = () => { const m = convMsgs().find((x) => x.role === 'assistant' && x.films && x.films.length); return m ? m.films[0] : null; };
// 6F: a rolagem acontece só dentro da conversa (chLog), nunca na página.
const chScroll = (el) => { const top = el ? el.offsetTop - chLog.offsetTop - 6 : chLog.scrollHeight; try { chLog.scrollTo({ top, behavior: 'smooth' }); } catch (e) { chLog.scrollTop = top; } };
const chSay = (role, html, cls = '') => { const el = document.createElement('div'); el.className = 'chm ' + role + (cls ? ' ' + cls : ''); el.innerHTML = html; chLog.append(el); chLog.scrollTop = chLog.scrollHeight; return el; };
const chFilm = (f) => { const el = document.createElement('div'); el.className = 'chf';
  const d = [f.t, '', 0, '', f.y]; const m = [f.c, f.g, f.m ? (f.m >= 60 ? Math.floor(f.m / 60) + 'h' + (f.m % 60 ? String(f.m % 60).padStart(2, '0') + 'min' : '') : f.m + 'min') : '', f.r != null ? 'IMDb ' + String(f.r).replace('.', ',') : ''].filter(Boolean).join(' · ');
  const v = CHF[f.t] || '';
  el.innerHTML = `<b>${esc(f.t)}</b><p>${esc(f.s || '')}</p><small>${esc(m)}</small>${litHTML(f.a)}<a href="${watchUrl(d)}" data-onde="${esc(d[0])}">▶ Onde assistir</a>`
    + `<div class="chact"><button type="button" class="chsv${SV.has(f.t) ? ' on' : ''}">${SV.has(f.t) ? '✓ Na sua lista' : '＋ Salvar na lista'}</button>`
    + `<span>Gostou da indicação?</span><button type="button" class="chv${v === 'bom' ? ' on' : ''}" data-v="bom" aria-label="Boa indicação">👍</button><button type="button" class="chv${v === 'ruim' ? ' on' : ''}" data-v="ruim" aria-label="Indicação ruim">👎</button></div>`;
  el.querySelector('.chsv').addEventListener('click', (e) => {
    const row = [f.t, '', 0, '', f.y, f.c, '', f.s, f.g, f.r, f.o, f.m, ''];
    toggleSave(f.t, row); const on = SV.has(f.t);
    document.querySelectorAll('.chf').forEach((x) => { if (x.dataset.t === f.t) { const b = x.querySelector('.chsv'); b.classList.toggle('on', on); b.textContent = on ? '✓ Na sua lista' : '＋ Salvar na lista'; } });
  });
  el.querySelectorAll('.chv').forEach((b) => b.addEventListener('click', () => {
    const nv = CHF[f.t] === b.dataset.v ? '' : b.dataset.v; if (nv) CHF[f.t] = nv; else delete CHF[f.t];
    document.querySelectorAll('.chf').forEach((x) => { if (x.dataset.t === f.t) x.querySelectorAll('.chv').forEach((y) => y.classList.toggle('on', y.dataset.v === nv)); });
    api('/api/chat-feedback', { method: 'POST', body: JSON.stringify({ title: f.t, vote: nv }) }).catch(() => {});
    if (nv) $('chMsg').textContent = nv === 'bom' ? 'Valeu! Vamos indicar mais filmes nessa linha.' : 'Anotado! Vamos acertar mais na próxima.';
  }));
  el.insertAdjacentHTML('afterbegin', filmArt(f.t, f.p, f.y, f.l)); el.dataset.t = f.t; chLog.append(el); };
// 11/12/2026 (Ciclo 2): primeira conversa do assinante com o curador: como funciona e o custo, em poucas linhas.
const CH_INTRO = () => `<b>Seu curador está pronto 🎬</b><br>A cada pedido, você escolhe: a indicação na hora (1 filme) ou especificar mais o que deseja (o curador faz até 2 perguntas e indica 2 filmes).<br><small>Cada filme indicado usa 1 crédito${CH.chat != null ? ` (você tem ${CH.chat})` : ''}. Perguntas e dúvidas não gastam.</small>`;
function chDrawLog() {
  chLog.innerHTML = ''; $('chClr').hidden = !CHM.length;
  if (FULL() && !ME.admin && !CHM.some((m) => m.role === 'user')) chSay('a', CH_INTRO(), 'intro');
  let last;
  CHM.forEach((m, i) => {
    if (i && (m.conv || null) !== last && (m.conv || last)) chSay('a', 'Nova conversa', 'sep');
    last = m.conv || null;
    chSay(m.role === 'user' ? 'u' : 'a', m.role === 'user' ? esc(m.content) : md(String(m.content || '').replace(/\n?[ \t]*\**ESCLARECER\**:[^\n]*/gi, '').replace(/^[ \t]*\**(?:pipoca com feij[ãa]o|pipoca|feij[ãa]o|j[ãa]o|pcf|curador(?:a)?|assistente)\**[ \t]*:\**[ \t]*/gim, '').trim())); (m.films || []).forEach(chFilm); // 12/12/2026: conversas antigas sem a linha de controle
  });
  if (CHM.length && !convMsgs().length) chSay('a', 'Nova conversa', 'sep');
  $('chSug').hidden = convMsgs().length > 0;
}
function chDraw() {
  const n = CH.chat, free = FREECHAT(), done = free && convFilm();
  // Conta grátis: pode conversar se ainda tem indicação ou se esta conversa já trouxe o filme (dúvidas não gastam).
  const can = free ? !!done || n > 0 : n > 0;
  $('chBal').textContent = n == null ? '' : free ? (n > 0 ? `🎟️ ${n} ${pl(n, 'indicação disponível', 'indicações disponíveis')} pelo chat` : '🎟️ Sem indicações grátis no chat') : n > 0 ? `💬 Você tem ${n} ${pl(n, 'crédito', 'créditos')}` : '🔒 Você não tem créditos disponíveis';
  $('chDone').hidden = !done;
  if (done) $('chDone').innerHTML = `🎟️ Esta conversa já trouxe sua indicação: <b>${esc(done.t)}</b>. Tire dúvidas sobre ela à vontade, sem gastar nada${n > 0 ? ', ou toque em <b>Nova indicação</b>' : ''}.`;
  $('chNew').hidden = !convMsgs().length; $('chNew').textContent = free ? '＋ Nova indicação' : '＋ Nova conversa';
  $('chWal').hidden = free;
  const pay = free && !can && CH.on, buy = !free && n === 0 && CH.on;
  $('chPay').hidden = !pay; $('chBuy').hidden = !buy;
  $('chSug').hidden = convMsgs().length > 0 || buy || pay; document.querySelector('.chrule').hidden = buy || pay || !CH.on; $('chForm').hidden = buy || pay || !CH.on;
  $('chBuyTx').textContent = CHM.length ? 'Seus créditos acabaram. Compre 5 créditos por R$ 9,90 ou 10 por R$ 12,90 no cartão, ou ganhe participando:' : 'Cada filme indicado pelo chat usa 1 crédito. Compre um pacote no cartão ou ganhe participando:';
  $('chSubB').parentElement.hidden = FULL();
  $('chatFab').dataset.modo = getModo();
  mcChrome();
  $('chatFab').innerHTML = `<img src="${FAB_IMG()}" alt="" width="40" height="40" draggable="false">` + '<span class="ft">Não sei o que assistir</span>' + (n === 0 || !SESSION ? ' <span class="lk" aria-hidden="true">🔒</span>' : '');
}
function emOculto() { try { return localStorage.getItem('pcf:ocultarEmail') === '1'; } catch (e) { return false; } }
const OLHO = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const OLHO_FECHADO = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-ocultar-email]')) return;
  try { localStorage.setItem('pcf:ocultarEmail', emOculto() ? '0' : '1'); } catch (er) {}
  setMode();
});
// 10/12/2026 (André): só o feijão como identidade visual; sem a escolha "modo pipoca / modo feijão". O desenho do chat é sempre o feijão.
function getModo() { return 'jao'; }
function FAB_IMG() { return '/cena/fab-jao.webp?v=2'; }
function fabModo() { const src = FAB_IMG(); document.querySelectorAll('#chatFab img, #chatShow img').forEach((i) => { if (!i.src.endsWith(src)) i.src = src; }); $('chatFab').dataset.modo = 'jao'; }
fabModo();
$('chNew').addEventListener('click', () => { CONV = newConv(); CHQ = false; cheSet(null); $('chMsg').textContent = FREECHAT() ? '' : 'Conversa nova: o curador começa do zero, mas continua lembrando do seu gosto.'; chDrawLog(); chDraw(); if (CH.chat > 0) setTimeout(() => chIn.focus({ preventScroll: true }), 60); });
async function chLoad() {
  if (!SESSION || !SESSION.access_token) { chDraw(); return; }
  try { const j = await api('/api/chat').then((x) => x.json()); if (j && 'chat' in j) { CH = j; if (j.picks) { ME.picks = j.picks; showQuota(); }
      if (j.feedback) CHF = j.feedback;
      if (Array.isArray(j.history)) { CHM = j.history; LS.set('fdc:chat', CHM.slice(-30)); chDrawLog(); try { if (FULL()) { stats(); if (tab === 'desc') render(); } } catch (e) {} } // descobertas do curador
      if (j.gift) $('chMsg').innerHTML = '🎁 Presente de assinante: <b>5 créditos</b> liberados para você!';
      else if (j.newCredits > 0) $('chMsg').innerHTML = `🪙 Você ganhou <b>${j.newCredits} ${pl(j.newCredits, 'crédito', 'créditos')}</b>! <button type="button" class="lnk" data-wallet>Ver na carteira</button>`; } } catch (e) {}
  chSugDraw(); chDraw();
}
// 6F: com o chat aberto, a página de trás fica travada no lugar (no celular ela "pulava" ao enviar mensagem ou abrir o teclado).
const PLOCK = { on: false, y: 0 };
// 08/12/2026: o body travado fica do TAMANHO DA TELA (top 0 · bottom 0 · overflow hidden) e a posição vai em body.scrollTop.
// Antes ele ia inteiro para cima (top: -Y) com a altura da página toda (508 cards): no iPhone isso virava uma camada gigante
// e o Safari caía ("Um problema ocorreu repetidamente") ao mexer no chat.
const PLOCK_CSS = ['position', 'top', 'left', 'right', 'bottom', 'width', 'overflow'];
function lockPage() { if (PLOCK.on) return; PLOCK.on = true; PLOCK.y = scrollY;
  Object.assign(document.body.style, { position: 'fixed', top: '0', left: '0', right: '0', bottom: '0', width: '100%', overflow: 'hidden' });
  document.body.scrollTop = PLOCK.y;
  // a página de trás não é recalculada enquanto o chat está aberto (o toque no chat responde na hora); guarda a altura dela
  for (const el of [list, $('cview')]) if (el) el.style.containIntrinsicSize = el.offsetHeight + 'px';
  document.body.classList.add('chatopen'); }
function unlockPage() { if (!PLOCK.on) return; PLOCK.on = false; document.body.classList.remove('chatopen'); for (const k of PLOCK_CSS) document.body.style[k] = '';
  try { scrollTo({ top: PLOCK.y, behavior: 'instant' }); } catch (e) { scrollTo(0, PLOCK.y); } }
dChat.addEventListener('close', () => { unlockPage(); fabModo(); });
async function openChat() {
  if (!SESSION) { askLogin('chat'); return; }
  if (SESSION && !SESSION.access_token) await READY;
  $('chMsg').textContent = ''; chDrawLog(); chDraw(); openD(dChat); lockPage(); await chLoad();
  if (!CH.on) $('chMsg').textContent = 'O chat está em manutenção. Volte daqui a pouco.';
  else if (CH.chat > 0 || (FREECHAT() && convFilm())) setTimeout(() => chIn.focus({ preventScroll: true }), 60);
  if (FREECHAT() && !convMsgs().length && CH.chat > 0) $('chMsg').textContent = 'Cada conversa traz 1 indicação. Perguntas para entender o seu pedido e dúvidas depois dela não gastam nada.';
}
// No celular o botão do chat vira um widget redondo que dá para arrastar; a posição fica guardada.
// 6F: arrasto suave (um quadro por vez), sem confundir com a rolagem da página e sempre dentro da tela.
(function fabDrag() {
  const fab = $('chatFab'), mob = matchMedia('(max-width:899px)');
  let st = null, moved = false, raf = 0, nx = 0, ny = 0;
  const clamp = (v, a, b) => Math.min(Math.max(a, b), Math.max(a, v));
  const vw = () => (window.visualViewport ? visualViewport.width : innerWidth), vh = () => (window.visualViewport ? visualViewport.height : innerHeight);
  const place = (x, y) => { const w = fab.offsetWidth || 72, h = fab.offsetHeight || 72;
    fab.style.left = clamp(x, 8, vw() - w - 8) + 'px'; fab.style.top = clamp(y, 8, vh() - h - 8) + 'px'; fab.style.right = 'auto'; fab.style.bottom = 'auto'; };
  const restore = () => { if (!mob.matches) { fab.removeAttribute('style'); return; } const p = LS.get('fdc:fab', null); if (p) place(p.x * vw(), p.y * vh()); else fab.removeAttribute('style'); };
  fab.addEventListener('pointerdown', (e) => { if (!mob.matches || (e.pointerType === 'mouse' && e.button !== 0)) return; const r = fab.getBoundingClientRect(); st = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY, id: e.pointerId }; moved = false; try { fab.setPointerCapture(e.pointerId); } catch (x) {} });
  fab.addEventListener('pointermove', (e) => { if (!st || e.pointerId !== st.id) return; if (!moved && Math.hypot(e.clientX - st.x0, e.clientY - st.y0) < 6) return;
    if (!moved) { moved = true; fab.classList.add('drag'); }
    e.preventDefault(); nx = e.clientX - st.dx; ny = e.clientY - st.dy;
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; place(nx, ny); }); });
  // iOS: enquanto o dedo arrasta o botão, a página não rola
  fab.addEventListener('touchmove', (e) => { if (st) e.preventDefault(); }, { passive: false });
  const end = () => { if (!st) return; st = null; if (raf) { cancelAnimationFrame(raf); raf = 0; place(nx, ny); } fab.classList.remove('drag'); if (!moved) return;
    // gruda na lateral mais próxima, para não ficar em cima dos cards
    const r = fab.getBoundingClientRect(); const x = r.left + r.width / 2 < vw() / 2 ? 8 : vw() - r.width - 8;
    fab.classList.add('snap'); place(x, r.top); setTimeout(() => fab.classList.remove('snap'), 260);
    LS.set('fdc:fab', { x: x / vw(), y: clamp(r.top, 8, vh() - r.height - 8) / vh() }); };
  fab.addEventListener('pointerup', end); fab.addEventListener('pointercancel', end); fab.addEventListener('lostpointercapture', end);
  fab.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopImmediatePropagation(); moved = false; return; } openChat(); });
  addEventListener('resize', restore); mob.addEventListener('change', restore); if (window.visualViewport) visualViewport.addEventListener('resize', restore); restore();
})();
// Esconder o chat da tela: um "×" no botão do chat; escondido, fica só uma abinha 💬 na lateral para trazer de volta.
(function chatHide() {
  const fab = $('chatFab'), hb = $('chatHide'), sb2 = $('chatShow');
  // 08/12/2026 (pedido do André): no celular o chat fica SEMPRE na forma pequena (o mascote no canto); tocar já abre o chat
  // e, ao fechar, volta para ela. Sem o botão grande arrastável e sem o "×". No computador continua como antes.
  const mobC = matchMedia('(max-width:899px)');
  const off = () => mobC.matches || !!LS.get('fdc:chathide', false);
  const sync = () => {
    const can = !fab.hidden || document.body.classList.contains('nochat') && CH.on; // o chat existe nesta página
    document.body.classList.toggle('nochat', off());
    sb2.hidden = !(off() && CH.on);
    hb.hidden = off() || fab.hidden || !can;
    if (!hb.hidden) { const r = fab.getBoundingClientRect(); hb.style.left = Math.round(r.right - 20) + 'px'; hb.style.top = Math.round(r.top - 6) + 'px'; }
  };
  hb.addEventListener('click', () => { LS.set('fdc:chathide', true); sync(); });
  sb2.addEventListener('click', () => { if (mobC.matches) { openChat(); return; } LS.set('fdc:chathide', false); sync(); });
  mobC.addEventListener('change', sync);
  new MutationObserver(sync).observe(fab, { attributes: true, attributeFilter: ['style', 'hidden', 'class'] });
  addEventListener('resize', sync); addEventListener('scroll', sync, { passive: true }); setTimeout(sync, 300);
})();
$('chClr').addEventListener('click', async () => {
  if (!CHM.length) return;
  const b = $('chClr'); if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Toque de novo para apagar'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Apagar histórico'; }, 4000); return; }
  delete b.dataset.sure; b.textContent = 'Apagar histórico';
  await api('/api/chat', { method: 'DELETE' }).catch(() => {});
  CHM = []; CHQ = false; LS.set('fdc:chat', []); chDrawLog(); chDraw(); $('chMsg').textContent = 'Histórico apagado.';
});
// Pontos de partida enxutos (6C): o 1º assunto da lista do servidor (functions/_fdc.js) + "Me surpreenda!".
// Os outros assuntos (dúvidas sobre o PCF) ficam recolhidos em "Dúvidas sobre o Pipoca com Feijão".
// Tocar numa pergunta já envia; as que terminam em "…" só preenchem a caixa para a pessoa completar.
const SUGF = [['🎬 Encontre seu próximo filme', ['Um filme parecido com um que eu amei: …', 'Quero algo para hoje à noite, a dois ou em grupo', 'Quero algo diferente de tudo que já vi']]];
let CHCAT = 1;
const sugBtn = (q) => `<button type="button" data-q${/…$/.test(q) ? ' class="fill"' : ''}>${esc(q)}</button>`;
function chSugDraw() {
  const S = (CH.sug && CH.sug.length ? CH.sug : SUGF), H = S.slice(1); if (CHCAT < 1 || CHCAT >= S.length) CHCAT = 1;
  $('chQs').innerHTML = '<button type="button" class="surp" data-surp>🎲 Me surpreenda!</button>' + S[0][1].slice(0, 3).map(sugBtn).join('');
  $('chMore').hidden = !H.length;
  $('chCats').innerHTML = H.map(([t], i) => `<button type="button" role="tab" aria-selected="${i + 1 === CHCAT}" class="${i + 1 === CHCAT ? 'on' : ''}" data-cat="${i + 1}">${esc(t)}</button>`).join('');
  $('chHq').innerHTML = H.length ? S[CHCAT][1].map(sugBtn).join('') : '';
}
chSugDraw();
const chAsk = (q) => { if (!q) return; if (/…$/.test(q)) { chIn.value = q.replace(/\s*…$/, ' '); chIn.focus({ preventScroll: true }); chIn.setSelectionRange(chIn.value.length, chIn.value.length); return; } chIn.value = q; $('chForm').requestSubmit(); };
$('chMore').addEventListener('click', () => { const h = $('chHelp'); h.hidden = !h.hidden; $('chMore').setAttribute('aria-expanded', String(!h.hidden)); });
$('chSug').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.id === 'chMore') return;
  if (b.hasAttribute('data-cat')) { CHCAT = +b.dataset.cat; chSugDraw(); return; }
  if (b.hasAttribute('data-surp')) { surprise(); return; }
  if (b.closest('#chHelp') && !FREECHAT()) cheSet('duvida'); // dúvida sobre o Pipoca com Feijão: sem escolha, não gasta
  chAsk(b.textContent); });
// Sugestões para continuar, logo abaixo da última resposta.
function chNext(list) {
  chLog.querySelectorAll('.chnext').forEach((x) => x.remove());
  if (!list || !list.length) return;
  const box = document.createElement('div'); box.className = 'chnext';
  box.innerHTML = list.map((q) => `<button type="button">${esc(q)}</button>`).join('');
  box.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !$('chSend').disabled) { box.remove(); if (!FREECHAT() && !cheAtual() && CHLAST === 'duvida') cheSet('duvida'); /* sugestão depois de uma dúvida segue como dúvida */ chAsk(b.textContent); } });
  chLog.append(box); chLog.scrollTop = chLog.scrollHeight;
}
// "Me surpreenda!": perguntas rápidas de múltipla escolha (grátis) e, no fim, uma única pergunta à IA (1 crédito).
const SURP = [
  ['Como você está se sentindo hoje?', ['Animado', 'Tranquilo', 'Meio pra baixo', 'Entediado', 'Curioso']],
  ['Vai assistir com quem?', ['Sozinho', 'A dois', 'Com amigos', 'Em família']],
  ['Quanto tempo você tem?', ['Até 1h30', 'Até 2h', 'A noite toda']],
  ['Que experiência você quer?', ['Rir muito', 'Me emocionar', 'Levar uns sustos', 'Ficar pensando depois', 'Algo bem estranho']],
  ['Pode ser pesado?', ['Leve, por favor', 'Um pouco de tensão', 'Pode pegar pesado']],
];
function surprise(step = 0, ans = []) {
  if (!(CH.chat > 0)) { chDraw(); return; }
  if (step === 0 && ((FREECHAT() && convMsgs().length) || chFresh())) { if (FREECHAT()) CONV = newConv(); chDrawLog(); }
  if (step === 0) { $('chSug').hidden = true; $('chMsg').textContent = ''; chSay('u', '🎲 Me surpreenda!'); }
  if (step === SURP.length) {
    const txt = `Me surpreenda! Hoje estou ${ans[0].toLowerCase()}, vou assistir ${ans[1].toLowerCase()}, tenho ${ans[2].toLowerCase()}, quero ${ans[3].toLowerCase()} e, sobre ser pesado: ${ans[4].toLowerCase()}. Escolha o filme ideal para mim.`;
    if (!FREECHAT()) cheSet('logo'); chIn.value = txt; $('chForm').requestSubmit(); return;
  }
  const [q, opts] = SURP[step];
  chSay('a', `${esc(q)} <small style="opacity:.6">(${step + 1}/${SURP.length})</small>`);
  const box = document.createElement('div'); box.className = 'chq';
  box.innerHTML = opts.map((o) => `<button type="button">${esc(o)}</button>`).join('');
  box.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return;
    box.querySelectorAll('button').forEach((x) => (x.disabled = true)); b.classList.add('on');
    surprise(step + 1, ans.concat(b.textContent)); });
  chLog.append(box); chLog.scrollTop = chLog.scrollHeight;
  if (step === 0) $('chMsg').textContent = FREECHAT() ? 'Responda 5 perguntinhas. Só o filme indicado no fim usa 1 indicação.' : 'Responda 5 perguntinhas. Só a indicação final usa 1 crédito.';
}
chIn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('chForm').requestSubmit(); } });
$('chForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const t = chIn.value.trim(); if (!t) return;
  if (MCHAT) { if (MCHAT.step === 0 && t.length >= 2) { chIn.value = ''; mcLer(t); } return; } // 2º ingresso da Maratona: sem IA
  if (!(CH.chat > 0) && !(FREECHAT() && convFilm())) { chDraw(); return; }
  if (chFresh()) chDrawLog();
  if (chPrecisaEscolher()) { chEscolha(t); return; }
  chLog.querySelectorAll('.chpend,.chesc').forEach((x) => x.remove());
  const conv = CONV, estilo = cheAtual() || 'conversa'; CHLAST = estilo;
  CHM.push({ role: 'user', content: t, conv, at: new Date().toISOString() }); ppMark('curador'); chIn.value = ''; $('chSug').hidden = true; chLog.querySelectorAll('.chnext').forEach((x) => x.remove()); chSay('u', esc(t));
  const wait = chSay('a', 'O curador está pensando…', 'w'); $('chSend').disabled = true; $('chMsg').textContent = '';
  try {
    const hist = CHM.filter((m) => m.conv === conv); // só a conversa atual (Nova indicação ou 3 h parado começam outra)
    if (FULL()) track('uso');
    const r = await api('/api/chat', { method: 'POST', body: JSON.stringify({ messages: hist.slice(-10).map(({ role, content, k }) => (role === 'assistant' ? { role, content, k: k || '' } : { role, content })), lastClarify: CHQ, conv, modo: getModo(), ...(FREECHAT() ? {} : { estilo }) }) });
    const j = await r.json().catch(() => ({}));
    wait.remove();
    if ('chat' in j) CH.chat = j.chat;
    if (j.picks) { CH.picks = ME.picks = j.picks; LS.set('fdc:me', ME); showQuota(); }
    if (!r.ok) {
      CHM.pop();
      const LIM = { limite_conversa: 'Esta conversa chegou ao limite de mensagens. Toque em Nova indicação para começar outra.', limite_dia: 'Você chegou ao limite de mensagens de hoje. Volte amanhã!', limite_total: 'Você usou todas as mensagens do chat da conta grátis. Assine o Acervo Completo para continuar conversando com o curador.', teto: 'O chat da conta grátis fez uma pausa por hoje. Volte amanhã!' };
      $('chMsg').textContent = r.status === 402 ? '' : r.status === 429 ? (LIM[j.error] || '⏸️ O chat foi pausado por 24 horas por mensagens fora das regras. Volte amanhã para pedir suas indicações.') : FREECHAT() ? 'Não consegui responder agora. Nenhuma indicação foi gasta; tente de novo.' : 'Não consegui responder agora. Seu crédito não foi descontado; tente de novo.';
      chDrawLog(); chIn.value = t;
    } else {
      CHM.push({ role: 'assistant', content: j.reply || '', films: j.films || [], k: j.k != null ? j.k : (j.films || []).length ? 'r' : j.clarify ? 'q' : '', conv, at: new Date().toISOString() });
      const rEl = chSay('a', md(j.reply || '')); (j.films || []).forEach(chFilm); chNext(j.next); chScroll(rEl); // mostra o começo da resposta
      CHQ = !!j.clarify; $('chClr').hidden = false;
      if (!FREECHAT() && ((j.films || []).length || estilo === 'duvida' || estilo === 'logo')) cheSet(null); // o próximo pedido pergunta de novo
      CHM = CHM.slice(-60); LS.set('fdc:chat', CHM.slice(-30));
      if (j.clarify && FREECHAT()) $('chMsg').textContent = 'Essa pergunta para entender seu pedido não gasta indicação.';
      else if (!FREECHAT() && j.usados > 0) $('chMsg').textContent = `🎬 ${j.usados} ${pl(j.usados, 'filme indicado', 'filmes indicados')} · ${j.usados} ${pl(j.usados, 'crédito usado', 'créditos usados')}.`;
      else if (!FREECHAT() && j.clarify) $('chMsg').textContent = 'Perguntas para entender seu pedido não gastam crédito.';
      else if (!FREECHAT()) $('chMsg').textContent = 'Perguntas e dúvidas não gastam crédito.';
      if (j.picked) $('chMsg').textContent = '🎟️ Indicação registrada. Pode tirar dúvidas sobre o filme nesta conversa, sem gastar nada.';
      if (j.warn) $('chMsg').textContent = j.warn >= 3 ? '⏸️ O chat foi pausado por 24 horas por mensagens fora das regras.' : `⚠️ Aviso ${j.warn} de 3.`;
    }
  } catch (err) { wait.remove(); CHM.pop(); chIn.value = t; $('chMsg').textContent = 'Sem conexão. Tente de novo.'; }
  $('chSend').disabled = false; chDraw();
});
// ---------- carteira de créditos (Etapa 3B) ----------
// Link de indicação: ?ref=código fica guardado até a pessoa entrar (ou assinar sem login).
{ const r0 = new URLSearchParams(location.search).get('ref'); if (r0 && /^[a-z0-9]{6,12}$/i.test(r0)) { LS.set('fdc:ref', { c: r0.toLowerCase(), at: Date.now() }); const u = new URL(location.href); u.searchParams.delete('ref'); history.replaceState(null, '', u.pathname + u.search + u.hash); } }
// Volta do pagamento no cartão (/?creditos=<pedido>): confere e mostra quando os créditos entrarem
async function voltaCompra() {
  const u = new URL(location.href), oid = u.searchParams.get('creditos'); if (!oid || !/^c-[0-9a-f-]{36}$/.test(oid)) return;
  const falhou = u.searchParams.has('falhou'); u.searchParams.delete('creditos'); u.searchParams.delete('falhou');
  ['collection_id', 'collection_status', 'payment_id', 'status', 'external_reference', 'payment_type', 'merchant_order_id', 'preference_id', 'site_id', 'processing_mode', 'merchant_account_id'].forEach((k) => u.searchParams.delete(k));
  history.replaceState(null, '', u.pathname + u.search + u.hash);
  const d = $('dGiros'); $('gStep1').hidden = true; $('gTit').textContent = 'Pagamento no cartão'; const m = $('gMsg'); openD(d);
  m.textContent = '⏳ Confirmando seu pagamento…';
  const t0 = Date.now();
  const tick = async () => {
    let st = null; try { st = await api('/api/giros?id=' + oid).then((x) => x.json()); } catch (e) {}
    if (st && st.credited) { m.innerHTML = `✅ <b>Pagamento confirmado!</b> ${st.qty} créditos já estão na sua carteira.`; if (st.chat != null) { CH.chat = st.chat; try { chDraw(); } catch (e) {} } LS.set('pcf:compra', null); return; }
    if (st && ['rejected', 'cancelled'].includes(st.status)) { m.textContent = 'O pagamento não foi aprovado e nada foi cobrado. Você pode tentar de novo pela carteira, com outro cartão.'; return; }
    if (Date.now() - t0 > 120e3) { m.textContent = st && st.status === 'in_process' ? 'O Mercado Pago está analisando o pagamento. Os créditos entram sozinhos assim que for aprovado; você recebe o aviso na carteira.' : falhou ? 'O pagamento não foi concluído e nada foi cobrado.' : 'Ainda não recebemos a confirmação. Se você concluiu o pagamento, os créditos entram sozinhos em instantes.'; return; }
    setTimeout(tick, 3000);
  };
  tick();
}
async function bindRef() {
  const rf = LS.get('fdc:ref', null); if (!rf || !rf.c || !SESSION || !SESSION.access_token) return;
  try { const r = await api('/api/carteira', { method: 'POST', body: JSON.stringify({ action: 'ref', code: rf.c }) }); if (r.status !== 503) localStorage.removeItem('fdc:ref'); } catch (e) {}
}
const dWal = $('dWal');
const WST = { pendente: '⏳ aguardando assinatura', recompensada: '✅ créditos recebidos', recusada: '— não aprovada' };
async function openWallet() {
  if (!SESSION) { askLogin(); return; }
  $('wBody').innerHTML = '<p class="msg">Carregando…</p>'; openD(dWal);
  let j = null; try { j = await api('/api/carteira').then((r) => r.json()); } catch (e) {}
  if (!j || !j.ready) { $('wBody').innerHTML = '<p class="msg">A carteira não carregou agora. Tente de novo em instantes.</p>'; return; }
  const d = (t) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
  const sign = (v) => (v > 0 ? '+' : '−') + Math.abs(v);
  let h = j.notices.length ? `<div class="wnew">🎉 ${j.notices.map((x) => `<b>${sign(x.delta)} ${pl(Math.abs(x.delta), 'crédito', 'créditos')}</b> · ${esc(x.note || '')}`).join('<br>')}</div>` : '';
  h += `<div class="wtot"><div><b>${j.balance}</b><span>saldo</span></div><div><b>${j.earned}</b><span>ganhos</span></div><div><b>${j.spent}</b><span>usados</span></div></div>`;
  // 12/12/2026 (André): os créditos do mês valem até o fim do mês (não acumulam); os outros não expiram
  if (j.doMes > 0 && j.mes) { const [yy, mm] = j.mes.split('-').map(Number), ult = new Date(Date.UTC(yy, mm, 0)).getUTCDate(); h += `<p class="msg wmes">📆 ${j.doMes} ${j.doMes === 1 ? 'crédito do mês vale' : 'créditos do mês valem'} até ${ult}/${String(mm).padStart(2, '0')} (são usados primeiro). Os outros não expiram.</p>`; }
  h += `<p class="msg" style="margin:0">Seus créditos são conquistados aqui dentro${(j.packs || []).length ? ' (e, se tiver pressa, dá para comprar um pacote)' : ''}. Cada filme indicado pelo chat usa 1 crédito; perguntas e dúvidas não gastam. Os créditos do mês valem até o fim do mês; os outros não expiram.</p>`;
  if (!j.sub) h += `<div class="wref"><p><b>Ganhar créditos é um benefício de assinante.</b> Assinando, você recebe ${RWD.mensal || 3} créditos todo mês${RWD.anual ? ` (e ${RWD.anual} de bônus no plano Anual)` : ''} e passa a ganhar mais participando.</p><button type="button" class="ok wide" data-paywall>⭐ Conhecer a assinatura</button></div>`;
  h += `<h4>Como ganhar créditos</h4><ul class="wrules">${j.rules.map((r) => r.v ? `<li title="${esc(r.t)}"><i aria-hidden="true">${r.i || ''}</i><b>+${r.v}</b><span>${esc(r.s)}</span></li>` : `<li class="wrt"><span>${esc(r.t)}</span></li>`).join('')}<li class="wsoon"><i aria-hidden="true">✨</i><b>Em breve</b><span>novas formas de ganhar</span></li></ul>`;
  h += `<p class="msg wmuda" style="margin:6px 0 0;font-size:12.5px">ℹ️ As regras e os valores para ganhar créditos podem mudar. Créditos que você já ganhou continuam na sua carteira.</p>`;
  if (j.ref) {
    h += `<h4>🤝 Indique um amigo</h4><div class="wref"><p>Mande seu link. Quando o amigo assinar e o 1º pagamento for confirmado, você ganha <b>+${j.ref.reward} créditos</b>.</p>
      <div class="wlink"><input id="wLink" readonly value="${esc(j.ref.link)}" aria-label="Seu link de indicação"><button type="button" class="ok" id="wCopy">Copiar</button>${navigator.share ? '<button type="button" class="ok" id="wShare">Compartilhar</button>' : ''}</div></div>`;
    h += j.ref.friends.length ? `<ul>${j.ref.friends.map((f) => `<li><span>${esc(f.who)}<small>${d(f.at)}</small></span><span class="wst">${WST[f.status] || f.status}</span></li>`).join('')}</ul>` : '<p class="msg">Nenhum amigo indicado ainda.</p>';
  }
  if ((j.packs || []).length) { // 09/12/2026: venda de créditos no Pix, como atalho (só assinantes)
    const maior = j.packs.reduce((a, p) => (p.qty > a.qty ? p : a)), base = j.packs.reduce((a, p) => (p.qty < a.qty ? p : a));
    const desc = Math.round((1 - (maior.valor / maior.qty) / (base.valor / base.qty)) * 100);
    h += `<h4>⚡ Quer agilizar?</h4><div class="wbuy"><p>Se você é um cinéfilo contumaz e não quer esperar o próximo mês, compre um pacote:</p><div class="wpk">${j.packs.map((p) => `<button type="button" class="wpkb${p === maior ? ' best' : ''}" data-buy="${esc(p.id)}" aria-pressed="false">${p === maior && desc > 0 ? `<em>${desc}% mais barato</em>` : ''}<b>${p.qty} créditos</b><span>${brl(p.valor)}</span></button>`).join('')}</div><button type="button" class="ok wide wbuygo" id="wBuyGo" hidden>Confirmar</button>${j.meio === 'cartao' ? '<p class="msg" style="margin:8px 0 0;text-align:center">💳 Pagamento à vista no cartão, pelo Mercado Pago. Os créditos entram assim que o pagamento é aprovado.</p>' : ''}</div>`;
  }
  // 09/12/2026: a carteira não mostra mais o histórico (pedido do André); saldo, ganhos e usados continuam no topo.
  $('wBody').innerHTML = h;
  const pw = $('wBody').querySelector('[data-paywall]'); if (pw) pw.addEventListener('click', () => dWal.close());
  // 09/12/2026: tocar no pacote só seleciona; o Pix é gerado no botão de confirmar
  const okb = $('wBuyGo');
  $('wBody').querySelectorAll('[data-buy]').forEach((b) => { b.onclick = () => {
    $('wBody').querySelectorAll('[data-buy]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const p = (j.packs || []).find((x) => x.id === b.dataset.buy);
    if (okb && p) { okb.hidden = false; okb.dataset.buy = p.id; okb.innerHTML = j.meio === 'cartao' ? `Pagar <b>${brl(p.valor)}</b> no cartão · ${p.qty} créditos` : `Gerar Pix de <b>${brl(p.valor)}</b> · ${p.qty} créditos`; }
  }; });
  if (okb) okb.onclick = () => { if (okb.dataset.buy) buyCredits(okb.dataset.buy); };
  const cp = $('wCopy'); if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(j.ref.link); cp.textContent = 'Copiado!'; } catch (e) { $('wLink').select(); } };
  const sh = $('wShare'); if (sh) sh.onclick = () => navigator.share({ title: 'Pipoca com Feijão', text: 'Descubra filmes com premissas fora do comum. Entra pelo meu link:', url: j.ref.link }).catch(() => {});
  if (j.notices.length && CH.chat != null) { CH.chat = j.balance; chDraw(); }
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-wallet]')) { e.preventDefault(); openWallet(); } });
// Compra de um pacote de créditos (cartão, Checkout do Mercado Pago; sem Pix enquanto MEI).
async function buyCredits(pacote) {
  try { dWal.close(); } catch (e) {}
  $('gStep1').hidden = true; $('gMsg').textContent = ''; openD(dGiros);
  try {
    await startPix({ kind: 'chat', pacote }, (st, j) => {
      $('gMsg').innerHTML = `✅ <b>Pagamento confirmado!</b> ${j.qty} créditos já estão na sua carteira.`;
      if (st && st.chat != null) { CH.chat = st.chat; try { chDraw(); } catch (e) {} }
    });
  } catch (e) { $('gMsg').textContent = e.message && e.message !== 'pix' ? e.message : 'Não consegui abrir o pagamento agora. Tente de novo em instantes.'; }
}
// ---------- Meu Perfil Cinematográfico (Etapa 6D) ----------
// Área privada: a IA resume o gosto da pessoa a partir das conversas, avaliações, lista e resenhas. Não gasta créditos.
// A pessoa confirma, corrige ou descarta cada percepção e pode acrescentar nuances; o perfil e o chat passam a usar isso.
const dPerf = $('dPerf');
const PF_CATS = [['emocao', '🎭 Experiências que você procura'], ['premissa', '💡 Premissas e ideias que te fisgam'], ['estilo', '🎞️ Narrativa e estética'], ['gosta', '👍 Afinidades'], ['evita', '🚫 O que você prefere evitar']];
const PF_TIPO = { busca: 'você procura', apreciou: 'você curtiu em filmes', conversou: 'apareceu nas conversas' };
let PF = null, PFEDIT = null;
const pfWhen = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
function pfItem(i) {
  const st = i.s === 'ok' ? `<p class="pfs">✓ Você confirmou. <button type="button" data-pf="" data-id="${esc(i.id)}">desfazer</button></p>`
    : i.s === 'fix' ? `<p class="pfs">✎ Sua correção: “${esc(i.txt || '')}” <button type="button" data-pf="" data-id="${esc(i.id)}">desfazer</button></p>` : '';
  const edit = PFEDIT === i.id ? `<textarea id="pfFix" maxlength="300" placeholder="Como você descreveria isso? Ex.: não é o desconforto em si, é a sensação de que ninguém percebe o absurdo"></textarea><div class="pfa"><button type="button" data-pfsave="${esc(i.id)}">Salvar correção</button><button type="button" data-pfcancel>Cancelar</button></div>`
    : i.s ? '' : `<div class="pfa"><button type="button" data-pf="ok" data-id="${esc(i.id)}">✓ É isso</button><button type="button" data-pfedit="${esc(i.id)}">✎ Corrigir</button><button type="button" data-pf="no" data-id="${esc(i.id)}">✕ Não sou eu</button></div>`;
  return `<div class="pfi${i.s ? ' pf-' + i.s : ''}"><b>${esc(i.t)}</b>${i.tipo ? `<span class="pft">${PF_TIPO[i.tipo] || ''}</span>` : ''}<span class="pff" title="força do sinal">${'●'.repeat(i.forca || 1)}${'○'.repeat(3 - (i.forca || 1))}</span>
    ${i.d ? `<p>${esc(i.d)}</p>` : ''}${(i.filmes || []).length ? `<div class="pfm">${i.filmes.map((f) => `<span>🎬 ${esc(f)}</span>`).join('')}</div>` : ''}${st}${edit}</div>`;
}
// 11/12/2026 (Ciclo 2): perfil ainda sem dados: mostra o caminho (uma das duas trilhas basta), com o progresso e um atalho para cada.
function pfFalta(f) {
  f = f || { m: 0, msgs: 2, av: 0, avs: 3 };
  const lin = (ok, ic, t, n, de, btn) => `<li class="${ok ? 'ok' : ''}"><span class="ppi" aria-hidden="true">${ok ? '✓' : ic}</span><span class="ppt">${t} <small>${Math.min(n, de)} de ${de}</small></span>${ok ? '' : btn}</li>`;
  const avBtn = FULL() ? '<button type="button" class="ppb" data-pfcat>Avaliar filmes</button>' : PK().trilha_done ? '<button type="button" class="ppb" data-pfticket>Avaliar meu ingresso</button>' : '<button type="button" class="ppb" data-trilha>Fazer a trilha</button>';
  return '<p class="msg">Seu perfil ganha forma assim que você fizer <b>uma</b> destas coisas:</p><ol class="ppl pffal">'
    + lin(f.m >= f.msgs, '💬', 'Converse com o curador', f.m, f.msgs, '<button type="button" class="ppb" data-pfchat>Conversar</button>')
    + lin(f.av >= f.avs, '👍', 'Avalie filmes com 👍 ou 👎', f.av, f.avs, avBtn)
    + '</ol>'; // o topo da janela já diz "Só você vê · não gasta créditos"
}
function pfDraw(msg = '') {
  const b = $('pfBody'), j = PF;
  if (!j) { b.innerHTML = '<p class="msg">Não consegui carregar agora. Tente de novo em instantes.</p>'; return; }
  if (!j.ready) { b.innerHTML = '<p class="msg">O Meu Perfil Cinematográfico está sendo ligado. Volte em breve!</p>'; return; }
  const P = j.perfil;
  if (!P) {
    b.innerHTML = `<p class="pfint">Aqui vai aparecer um retrato do seu gosto cinematográfico, construído a partir das suas conversas com o <b>Pergunte ao PCF</b>, das suas avaliações e da sua lista.</p>`
      + (j.pouco ? pfFalta(j.falta) : `<p class="msg">${j.motivo === 'limite' ? 'Seu perfil já foi atualizado hoje. Amanhã ele se atualiza de novo com as suas conversas.' : 'Não consegui montar o seu perfil agora. Tente de novo em instantes.'}</p>`
      + `<div class="pfa"><button type="button" data-pfchat>💬 Conversar com o curador</button><button type="button" data-pfup>🔄 Tentar de novo</button></div>`) + PFIND(); pfIndFill(); return;
  }
  let h = `<p class="pfint">Um retrato em evolução do seu gosto, feito a partir das suas conversas com o Pergunte ao PCF, avaliações, lista e resenhas. São hipóteses: confirme, corrija ou descarte o que não for você. Quanto mais você conversa, mais preciso ele fica.</p>`;
  if (P.resumo) h += `<p class="pfres">${esc(P.resumo)}</p>`;
  for (const [c, nome] of PF_CATS) { const L = P.itens.filter((i) => i.cat === c); if (L.length) h += `<h4>${nome}</h4>` + L.map(pfItem).join(''); }
  if (P.referencias.length) h += `<h4>🎬 Filmes que ajudam a explicar seu perfil</h4><ul class="pfref">${P.referencias.map((r) => `<li><b>${esc(r.t)}</b>${r.por ? ' — ' + esc(r.por) : ''}</li>`).join('')}</ul>`;
  h += `<h4>✍️ Quer acrescentar alguma nuance?</h4>${P.nuances.length ? `<ul class="pfref">${P.nuances.map((n) => `<li>“${esc(n.txt)}”</li>`).join('')}</ul>` : ''}<textarea id="pfNu" maxlength="300" placeholder="Ex.: gosto de estranheza, mas não de violência gráfica"></textarea><div class="pfa"><button type="button" data-pfnu>Salvar nuance</button></div>`;
  if (P.rejeitados.length) h += `<p class="pfx">Você descartou: ${P.rejeitados.map((r) => `${esc(r.t)} <button type="button" data-pf="" data-id="${esc(r.id)}">desfazer</button>`).join(' · ')}</p>`;
  h += `<div class="pfft"><span>Atualizado em ${pfWhen(j.updated_at)}. ${j.pendente ? 'Suas respostas entram na próxima atualização.' : 'Ele se atualiza sozinho conforme você conversa.'}</span><button type="button" class="ok" data-pfup>🔄 Atualizar agora</button><button type="button" class="pfdel" data-pfdel>Apagar meu perfil</button></div>`;
  if (msg) h += `<p class="msg" role="status">${esc(msg)}</p>`;
  b.innerHTML = h + PFIND(); pfIndFill();
}
// 11/12/2026 (Ciclo 3): "Indique um amigo" no fim do Perfil do assinante (mesmas regras e valor da carteira).
const PFIND = () => (FULL() && !ME.admin ? '<div class="pfind" id="pfInd"><h4>🤝 Indique um amigo</h4><p class="msg">Carregando seu link…</p></div>' : '');
async function pfIndFill() {
  const el = $('pfInd'); if (!el) return;
  const r = await refInfo(); const box = $('pfInd'); if (!box) return;
  if (!r) { box.remove(); return; }
  box.innerHTML = `<h4>🤝 Indique um amigo</h4><p>Quando um amigo assinar pelo seu link e o 1º pagamento for confirmado, você ganha <b>+${r.reward} créditos</b>.${r.amigos ? ` Até agora, ${r.amigos} ${r.amigos === 1 ? 'amigo assinou' : 'amigos assinaram'} pelo seu link.` : ''}</p>`
    + `<div class="wlink"><input readonly value="${esc(r.link)}" aria-label="Seu link de indicação" id="pfIndL"><button type="button" class="ok" data-pfindc>Copiar</button>${navigator.share ? '<button type="button" class="ok" data-pfinds>Compartilhar</button>' : ''}</div>`;
}
async function pfLoad(force = false) {
  try { const r = await api('/api/perfil' + (force ? '?force=1' : '')); PF = r.ok ? await r.json() : null; } catch (e) { PF = null; }
}
async function openPerfil() {
  if (!SESSION) { askLogin(); return; }
  if (SESSION && !SESSION.access_token) await READY;
  PFEDIT = null; $('pfBody').innerHTML = '<p class="msg">Montando o seu perfil… (pode levar alguns segundos)</p>'; openD(dPerf); ppMark('perfil');
  await pfLoad(); pfDraw();
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-perfil]')) { e.preventDefault(); openPerfil(); } });
const pfPost = async (body) => { try { const r = await api('/api/perfil', { method: 'POST', body: JSON.stringify(body) }); if (r.ok) { const j = await r.json(); PF = { ...PF, ...j }; return true; } } catch (e) {} return false; };
$('pfBody').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.hasAttribute('data-pfchat')) { dPerf.close(); openChat(); return; }
  if (b.hasAttribute('data-pfindc')) { try { await navigator.clipboard.writeText(REFI.link); b.textContent = 'Copiado!'; } catch (er) { $('pfIndL').select(); } return; }
  if (b.hasAttribute('data-pfinds')) { navigator.share({ title: 'Pipoca com Feijão', text: 'Descubra filmes que fogem do óbvio. Entra pelo meu link:', url: REFI.link }).catch(() => {}); return; }
  if (b.hasAttribute('data-pfcat')) { dPerf.close(); const bar = $('bar'); if (bar) bar.scrollIntoView({ behavior: 'smooth' }); return; }
  if (b.hasAttribute('data-pfticket')) { dPerf.close(); openTrilha(); return; }
  if (b.hasAttribute('data-trilha')) { dPerf.close(); return; } // a trilha abre pelo atalho geral
  if (b.hasAttribute('data-pfedit')) { PFEDIT = b.dataset.pfedit; pfDraw(); const t = $('pfFix'); if (t) t.focus(); return; }
  if (b.hasAttribute('data-pfcancel')) { PFEDIT = null; pfDraw(); return; }
  if (b.hasAttribute('data-pfsave')) { const t = $('pfFix').value.trim(); if (t.length < 3) { $('pfFix').focus(); return; } b.disabled = true; const ok = await pfPost({ action: 'item', id: b.dataset.pfsave, s: 'fix', txt: t }); PFEDIT = null; pfDraw(ok ? 'Correção anotada. Ela entra na próxima atualização do perfil e já vale para o chat.' : 'Não consegui salvar. Tente de novo.'); return; }
  if (b.hasAttribute('data-pf')) { b.disabled = true; const s0 = b.dataset.pf; const ok = await pfPost({ action: 'item', id: b.dataset.id, s: s0 }); pfDraw(!ok ? 'Não consegui salvar. Tente de novo.' : s0 === 'ok' ? 'Anotado: isso fica no seu perfil.' : s0 === 'no' ? 'Descartado: não vamos mais usar essa leitura.' : 'Desfeito.'); return; }
  if (b.hasAttribute('data-pfnu')) { const t = $('pfNu').value.trim(); if (t.length < 3) { $('pfNu').focus(); return; } b.disabled = true; const ok = await pfPost({ action: 'nuance', txt: t }); pfDraw(ok ? 'Nuance anotada. Ela já vale para o chat e entra na próxima atualização.' : 'Não consegui salvar. Tente de novo.'); return; }
  if (b.hasAttribute('data-pfup')) { b.disabled = true; b.textContent = 'Atualizando…'; const before = PF && PF.updated_at; await pfLoad(true);
    pfDraw(PF && PF.gerado ? 'Perfil atualizado.' : PF && PF.motivo === 'limite' ? 'Seu perfil já foi atualizado hoje. Volte amanhã para uma nova atualização!' : PF && PF.motivo === 'igual' ? 'Nada novo desde a última atualização: converse mais com o curador ou responda ao perfil.' : before ? 'Não consegui atualizar agora. Tente de novo.' : ''); return; }
  if (b.hasAttribute('data-pfdel')) { if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Toque de novo para apagar'; return; }
    await api('/api/perfil', { method: 'DELETE' }).catch(() => {}); PF = { ready: true, perfil: null, pouco: true }; $('pfBody').innerHTML = '<p class="msg">Seu perfil e suas respostas foram apagados. Se você quiser, ele é montado de novo da próxima vez que você abrir esta área.</p>'; }
});
$('chSubB').addEventListener('click', () => { dChat.close(); openApoio(); });

// ---------- Comunidade PCF (assinantes) ----------
// Duas áreas: "Resenhas" (textos sobre um filme do catálogo) e "Discussões e pontos de vista" (fórum).
// Rotas: #comunidade · #comunidade/discussoes[/<filme>] · #comunidade/topico/<id> · #comunidade/filme/<título> · #comunidade/autor/<apelido>
// A conta grátis só vê a vitrine bloqueada.
const cview = $('cview');
const CREASONS = ['Spoiler sem aviso', 'Ofensa ou preconceito', 'Spam ou propaganda', 'Conteúdo impróprio', 'Outro motivo'];
let CM = null, CROUTE = null;
const when = (iso) => { const t = new Date(iso), m = (Date.now() - t) / 60e3; return m < 1 ? 'agora' : m < 60 ? `há ${Math.floor(m)} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : t.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: t.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
const fhash = (t) => '#comunidade/filme/' + encodeURIComponent(t);
const ahash = (n) => '#comunidade/autor/' + encodeURIComponent(n);
const thash = (id) => '#comunidade/topico/' + id;
const dhash = (t) => '#comunidade/discussoes' + (t ? '/' + encodeURIComponent(t) : '');
const ctitle = (t) => { const d = (D || []).find((x) => x[0] === t); return d ? disp(d) : base(t); };
const filmFromInput = (v) => { v = String(v || '').trim(); if (!v) return null; return (D.find((x) => disp(x) === v || x[0] === v) || D.find((x) => v.length > 2 && norm(disp(x)).startsWith(norm(v))) || [null])[0]; };
const SPOILER_NOTE = '<p class="cspn" role="note">⚠️ <b>Atenção:</b> as resenhas são escritas pelos membros e podem conter spoilers. Os autores devem marcar quando contam segredos da trama, mas leia com cuidado se ainda não viu o filme.</p>';
const FORUM_NOTE = '<p class="cspn" role="note">⚠️ As conversas podem conter spoilers. Quem escreve deve marcar, mas fique atento se ainda não viu o filme.</p>';
const filmList = () => `<datalist id="cFilms">${D.map((d) => `<option value="${esc(disp(d))}">`).join('')}</datalist>`;
function bodyHTML(p, cut) {
  const long = cut && p.body.length > 420;
  const txt = esc(long ? p.body.slice(0, 400).replace(/\s+\S*$/, '') + '…' : p.body);
  return p.spoiler && !p.mine ? `<details class="cspo"><summary>⚠️ Contém spoiler · toque para ler</summary><p class="cb">${txt}</p></details>` : `<p class="cb">${p.spoiler ? '<span class="ctag">spoiler</span> ' : ''}${txt}</p>`;
}
function postHTML(p, o = {}) {
  if (p.kind === 'review') return reviewHTML(p, o);
  const long = o.cut && p.body.length > 420;
  const film = o.film && p.film ? `<a class="cfl" href="${fhash(p.film)}">${esc(ctitle(p.film))}</a>` : '';
  const acts = [
    long ? `<a class="cbt" href="${fhash(p.film)}">Ler completa</a>` : '',
    CONVERSA && o.reply ? `<button type="button" class="cbt" data-reply="${p.id}">💬 Responder</button>` : '',
    p.mine ? `<button type="button" class="cbt" data-edit="${p.id}">Editar</button><button type="button" class="cbt" data-del="${p.id}">Excluir</button>` : `<button type="button" class="cbt cdn" data-rep="${p.id}">Denunciar</button>`,
  ].join('');
  return `<article class="cpost ${p.kind}" data-id="${p.id}">${film}<p class="cby"><a href="${ahash(p.nick)}">@${esc(p.nick)}</a> · ${when(p.at)}${p.edited ? ' · editado' : ''}</p>${bodyHTML(p, o.cut)}<div class="cacts">${acts}</div>`
    + (o.answers && o.answers.length ? `<div class="cans">${o.answers.map((a) => postHTML(a)).join('')}</div>` : '') + '</article>';
}
// Resenha (08/12/2026): quem escreveu em destaque e o texto já aberto para ler. Um toque no card abre o texto inteiro
// (e revela o spoiler, quando o autor marcou). Sem "Ler completa".
function reviewHTML(p, o = {}) {
  // 08/12/2026: "Contém spoiler" é uma etiqueta logo abaixo do apelido (o texto fica aberto); só a resenha longa fica recolhida até o toque
  const longo = p.body.length > 520, fecha = longo;
  // 10/12/2026 (André): o filme da resenha ganha destaque próprio, acima do texto
  const film = '', filmBox = o.film && p.film ? `<a class="crfilm" href="${fhash(p.film)}"><i aria-hidden="true">🎬</i><span><small>Resenha sobre</small><b>${esc(ctitle(p.film))}</b></span><em aria-hidden="true">›</em></a>` : '';
  const hy = `<button type="button" class="chy${p.hyped ? ' on' : ''}" data-hype="${p.id}" ${p.mine ? 'disabled title="Sua resenha"' : ''} aria-pressed="${p.hyped}">🔥 HYPAR <b>${p.hypes}</b></button>`;
  const acts = [hy,
    CONVERSA && o.film ? `<a class="cbt" href="${fhash(p.film)}">💬 ${p.replies ? p.replies + ' ' + pl(p.replies, 'resposta', 'respostas') : 'Responder'}</a>` : '',
    CONVERSA && o.reply ? `<button type="button" class="cbt" data-reply="${p.id}">💬 Responder</button>` : '',
    p.mine ? `<button type="button" class="cbt" data-edit="${p.id}">Editar</button><button type="button" class="cbt" data-del="${p.id}">Excluir</button>` : `<button type="button" class="cbt cdn" data-rep="${p.id}">Denunciar</button>`,
  ].join('');
  const ini = esc(String(p.nick || '?').charAt(0).toUpperCase());
  const tags = (p.spoiler ? '<span class="crtag spo">⚠️ Contém spoiler</span>' : '') + (p.mine ? '<span class="crtag eu">Sua resenha</span>' : '');
  return `<article class="cpost review cr${fecha ? ' cr-fecha cr-longo' : ''}${p.spoiler ? ' cr-spo' : ''}" data-id="${p.id}">`
    + `<div class="crau"><a class="cav" href="${ahash(p.nick)}" aria-hidden="true" tabindex="-1">${ini}</a><div class="crw2"><a class="cnick" href="${ahash(p.nick)}">@${esc(p.nick)}</a>${tags ? `<p class="crtags">${tags}</p>` : ''}<p class="crm">✍️ resenha${film} · ${when(p.at)}${p.edited ? ' · editado' : ''}</p></div></div>`
    + filmBox
    + `<div class="crb"><p class="cb">${esc(p.body)}</p>`
    + (fecha ? '<button type="button" class="crx" data-cropen aria-expanded="false">Toque no card para ler tudo ▾</button>' : '') + '</div>'
    + `<div class="cacts">${acts}</div>`
    + (o.answers && o.answers.length ? `<div class="cans">${o.answers.map((a) => postHTML(a)).join('')}</div>` : '') + '</article>';
}
// toque em qualquer parte da resenha (fora de botões, links e formulários) abre o texto inteiro
document.addEventListener('click', (e) => {
  const art = e.target.closest('.cpost.cr-fecha'); if (!art) return;
  if (e.target.closest('a, button:not([data-cropen]), form, input, textarea, select, .cans')) return;
  art.classList.remove('cr-fecha'); art.classList.add('cr-aberta');
  const x = art.querySelector('.crx'); if (x) x.remove();
});
const topicRow = (t, showFilm = true) => `<li class="ctop"><a class="ctt" href="${thash(t.id)}">${esc(t.title || 'Discussão')}</a><p class="ctm"><a href="${ahash(t.nick)}">@${esc(t.nick)}</a>${showFilm && t.film ? ` · <a class="cftag" href="${fhash(t.film)}">🎬 ${esc(ctitle(t.film))}</a>` : ''} · 💬 ${t.replies} ${pl(t.replies, 'resposta', 'respostas')} · ${when(t.last || t.at)}</p>${t.spoiler ? '<p class="ctx"><span class="ctag">spoiler</span> conteúdo escondido</p>' : `<p class="ctx">${esc(t.body)}${t.body.length >= 220 ? '…' : ''}</p>`}</li>`;
// Formulário de escrita. kind: review | topic | comment. o.pick = escolher o filme no próprio formulário.
function editorHTML(kind, o = {}) {
  const big = kind === 'review' || kind === 'topic';
  return `<form class="ced${big ? ' big' : ''}" data-kind="${kind}"${o.parent ? ` data-parent="${o.parent}"` : ''}${o.id ? ` data-id="${o.id}"` : ''}${o.film ? ` data-film="${esc(o.film)}"` : ''}>`
    + (o.pick ? `<label class="clb">${kind === 'review' ? 'Filme do catálogo' : 'Filme (opcional)'}<input name="film" list="cFilms" placeholder="${kind === 'review' ? 'Busque o filme que você quer resenhar…' : 'Deixe em branco para falar de cinema em geral'}" autocomplete="off"></label>` : '')
    + (kind === 'topic' ? `<label class="clb">Título<input name="title" maxlength="100" placeholder="Ex.: Qual final te deixou mais tempo pensando?" value="${esc(o.title || '')}" autocomplete="off"></label>` : '')
    + `${big ? `<label class="clb">${kind === 'review' ? 'Sua resenha' : 'Seu ponto de vista'}</label>` : ''}<textarea maxlength="${kind === 'review' ? 4000 : kind === 'topic' ? 3000 : 1500}" rows="${kind === 'review' ? 9 : kind === 'topic' ? 6 : 3}" placeholder="${esc(o.ph || '')}" aria-label="${esc(o.ph || 'Texto')}">${esc(o.body || '')}</textarea>`
    + (kind === 'review' && !o.id ? (RWD.firstReview ? `<p class="crw">🪙 Sua primeira resenha, com no mínimo ${RWD.firstLines || 7} linhas, vale <b>+${RWD.firstReview} créditos</b> para o chat (entram depois de 24 horas publicada).</p>` : '') : '')
    + (kind === 'topic' && !o.id ? `<p class="crw">🪙 Quando <b>${RWD.discussionPeople || 3} pessoas diferentes</b> comentarem a sua discussão, você ganha <b>+${RWD.discussion || 5} créditos</b> para o chat.</p>` : '')
    + `<div class="cedb"><label><input type="checkbox" name="sp"${o.spoiler ? ' checked' : ''}> Contém spoiler</label>${kind === 'review' && !o.id ? '<span class="ccount" aria-live="polite"></span>' : ''}<button type="submit" class="ok">${o.id ? 'Salvar' : kind === 'review' ? 'Publicar resenha' : kind === 'topic' ? 'Abrir discussão' : 'Responder'}</button>${o.id || o.cancel ? '<button type="button" class="cbt" data-cancel>Cancelar</button>' : ''}</div><p class="cmsg" role="status"></p></form>`;
}
const rulesHTML = (r) => `<details class="crules"><summary>Regras de convivência</summary><ul>${r.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>`;
const canWrite = (j) => j.me.nick && j.me.regras !== false && !j.me.banned;
function onboardHTML(j) {
  if (j.me.banned) return '<div class="cme ban">Sua participação na comunidade está suspensa. Você ainda pode ler. Dúvidas: contato@pipocacomfeijao.com.br.</div>';
  if (j.me.nick && j.me.regras !== false) return '';
  if (j.me.nick) return `<form class="cme onb" id="cNick"><h3>Entre na comunidade</h3><p>Você vai participar como <b>${esc(j.me.nick)}</b>, o seu nome de usuário. Antes, leia as regras de convivência:</p><input type="hidden" name="nick" value="${esc(j.me.nick)}"><ul>${j.rules.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><label class="optin"><input type="checkbox" name="rules"> <span>Li e aceito as regras de convivência</span></label><button type="submit" class="ok">Entrar na comunidade</button><p class="cmsg" role="status"></p></form>`;
  // 10/12/2026: quem deixou o nome para depois escolhe agora, na mesma janela do início
  return `<div class="cme onb"><h3>Escolha seu nome de usuário</h3><p>Para escrever resenhas e dar HYPAR, escolha primeiro o seu nome de usuário. É com ele que você aparece na comunidade; seu e-mail nunca é mostrado.</p><button type="button" class="ok nmpede" data-escolher-nome>Escolher meu nome</button></div>`;
}
function rankBox(title, list, empty, row, note = '') {
  return `<section class="cbox"><h3>${title}</h3>${list ? `<ol class="crank">${list.map(row).join('')}</ol>${note}` : `<p class="cwait">⏳ ${empty}</p>`}</section>`;
}
const tabsHTML = (on) => !CONVERSA ? '' : `<nav class="ctabs" aria-label="Áreas da comunidade"><a href="#comunidade" class="${on === 'res' ? 'on' : ''}"${on === 'res' ? ' aria-current="page"' : ''}>✍️ Resenhas</a><a href="${dhash()}" class="${on === 'dis' ? 'on' : ''}"${on === 'dis' ? ' aria-current="page"' : ''}>💬 Discussões e pontos de vista</a></nav>`;
async function cLoad(q) {
  const r = await api('/api/comunidade' + q); const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error('c'), { s: r.status, j });
  return j;
}
async function cRoute() {
  const h = location.hash;
  if (!h.startsWith('#comunidade')) { if (document.body.classList.contains('cmode')) { document.body.classList.remove('cmode'); cview.hidden = true; render(); } return; }
  if (!FULL()) { // conta grátis e visitante: só a vitrine
    track('comunidade', 0);
    document.body.classList.remove('cmode'); cview.hidden = true;
    const v = $('comu'); if (v) v.scrollIntoView({ behavior: 'smooth' }); return;
  }
  document.body.classList.add('cmode'); cview.hidden = false; stats(); track('comunidade', 1);
  if (!CONVERSA && /^#comunidade\/(discussoes|topico)/.test(h)) { history.replaceState(null, '', '#comunidade'); return cRoute(); }
  const [, kind, arg] = h.slice(1).split('/'); CROUTE = { kind: kind || 'home', arg: arg ? decodeURIComponent(arg) : '' };
  cview.innerHTML = '<p class="cwait">Carregando a comunidade…</p>';
  try {
    const q = { filme: '?film=' + encodeURIComponent(CROUTE.arg), autor: '?autor=' + encodeURIComponent(CROUTE.arg), discussoes: '?forum=1' + (CROUTE.arg ? '&film=' + encodeURIComponent(CROUTE.arg) : ''), topico: '?topic=' + encodeURIComponent(CROUTE.arg) }[CROUTE.kind] || '';
    CM = await cLoad(q);
    cDraw();
  } catch (e) {
    cview.innerHTML = `<div class="chead"><a href="#comunidade" class="cbk">← Comunidade</a></div><p class="cwait">${e.s === 404 ? 'Não encontramos esta página.' : e.s === 403 ? 'A comunidade é exclusiva para assinantes.' : 'A comunidade não carregou agora. Tente de novo em instantes.'}</p>`;
  }
  if (cview.getBoundingClientRect().top < 0 || cview.getBoundingClientRect().top > innerHeight) cview.scrollIntoView();
}
function cDraw() {
  const j = CM, k = CROUTE.kind, out = '<a href="#" class="cbk" data-out>← Catálogo</a>';
  if (k === 'filme') {
    const f = j.film, d = [f.t, '', 0, '', f.y], m = [f.c, f.g, f.r != null ? 'IMDb ' + Number(f.r).toFixed(1).replace('.', ',') : ''].filter(Boolean).join(' · ');
    const mine = j.reviews.find((r) => r.mine);
    cview.innerHTML = `<div class="chead">${out}<a href="#comunidade" class="cbk">Comunidade</a></div>`
      + `<div class="cfilm">${filmArt(f.t, f.p, f.y, f.l, false, FAV.has(f.t))}<h2>${esc(ctitle(f.t))}</h2><p class="m">${esc(m)}</p>${litHTML(f.a)}<p class="sy">${esc(f.s || '')}</p>${(() => { const x = (D || []).find((y) => y[0] === f.t); return hasB(x) ? bastHTML(f.t, x[19], x[20]) : f.b ? bastHTML(f.t, f.b) : ''; })().replace('<div class="bst" hidden>', '<div class="bst">')}<a class="watch" href="${watchUrl(d)}" data-onde="${esc(f.t)}">▶ Onde assistir</a></div>`
      + onboardHTML(j)
      + `<section class="cbox"><h3>✍️ Resenhas <span class="cn">${j.reviews.length}</span></h3><div class="rvcount${j.reviews.length ? '' : ' zero'}">${j.reviews.length ? `⭐ ${j.reviews.length} ${pl(j.reviews.length, 'resenha', 'resenhas')} sobre este filme!` : '⭐ Nenhuma resenha ainda. A primeira pode ser a sua!'}</div>${j.reviews.length ? SPOILER_NOTE : ''}`
      + (j.reviews.length ? j.reviews.map((r) => postHTML(r, { reply: canWrite(j), answers: r.answers })).join('') : '') + '</section>'
      + (!CONVERSA ? '' : `<section class="cbox"><h3>💬 Discussões sobre este filme <span class="cn">${j.topics.length}</span></h3>`
      + (canWrite(j) ? `<button type="button" class="cbt cnewt" data-newtopic>＋ Abrir discussão sobre este filme</button><div class="cnewbox" hidden>${editorHTML('topic', { film: f.t, cancel: true, ph: 'Uma teoria, uma pergunta, um ponto de vista…' })}</div>` : '')
      + (j.topics.length ? `<ul class="ctops">${j.topics.map((t) => topicRow(t, false)).join('')}</ul>` : '<p class="cwait">Nenhuma discussão sobre este filme ainda.</p>') + '</section>')
      + (canWrite(j) && !mine ? `<section class="cbox">${editorHTML('review', { film: f.t, ph: 'O que o filme despertou em você? Interpretações, sensações, cenas marcantes. Marque spoiler se contar segredos da trama.' })}</section>` : '') // a participação vem antes do formulário
      + rulesHTML(j.rules);
    return;
  }
  if (k === 'autor') {
    cview.innerHTML = `<div class="chead">${out}<a href="#comunidade" class="cbk">Comunidade</a></div><div class="chero"><h2>@${esc(j.nick)}</h2><p>${j.stats.reviews} ${pl(j.stats.reviews, 'resenha', 'resenhas')} · 🔥 ${j.stats.hypes} HYPAR ${pl(j.stats.hypes, 'recebido', 'recebidos')} · ${j.stats.films} ${pl(j.stats.films, 'filme', 'filmes')}</p></div>`
      + `<section class="cbox">${j.reviews.length ? SPOILER_NOTE + j.reviews.map((r) => postHTML(r, { film: true, cut: true })).join('') : '<p class="cwait">Sem resenhas publicadas.</p>'}</section>`;
    return;
  }
  if (k === 'topico') {
    const t = j.topic;
    const head = `<article class="cpost topic big" data-id="${t.id}"><h2 class="cth">${esc(t.title || 'Discussão')}</h2><p class="cby"><a href="${ahash(t.nick)}">@${esc(t.nick)}</a> · ${when(t.at)}${t.edited ? ' · editado' : ''}${t.film ? ` · <a class="cftag" href="${fhash(t.film)}">🎬 ${esc(ctitle(t.film))}</a>` : ''}</p>${bodyHTML(t)}<div class="cacts">${t.mine ? `<button type="button" class="cbt" data-edit="${t.id}">Editar</button><button type="button" class="cbt" data-del="${t.id}">Excluir</button>` : `<button type="button" class="cbt cdn" data-rep="${t.id}">Denunciar</button>`}</div></article>`;
    cview.innerHTML = `<div class="chead">${out}<a href="${dhash()}" class="cbk">💬 Discussões</a></div>${head}`
      + `<section class="cbox"><h3>Respostas <span class="cn">${j.answers.length}</span></h3>${j.answers.length ? j.answers.map((a) => postHTML(a)).join('') : '<p class="cwait">Ninguém respondeu ainda. Comece a conversa.</p>'}`
      + (canWrite(j) ? editorHTML('comment', { parent: t.id, ph: 'Responda com o seu ponto de vista…' }) : onboardHTML(j)) + `</section>${rulesHTML(j.rules)}`;
    return;
  }
  if (k === 'discussoes') {
    cview.innerHTML = `<div class="chead">${out}</div><div class="chero"><h2>Comunidade PCF</h2></div>${tabsHTML('dis')}`
      + '<p class="cintro">O fórum da comunidade: teorias, perguntas, listas, interpretações e opiniões. Pode ser sobre um filme do catálogo ou sobre cinema em geral. Responda, concorde, discorde com respeito.</p>'
      + onboardHTML(j)
      + (j.film ? `<p class="cfilter">Mostrando discussões sobre <a href="${fhash(j.film)}">${esc(ctitle(j.film))}</a> · <a href="${dhash()}">ver todas</a></p>` : '')
      + (canWrite(j) ? `<button type="button" class="ok cnewt" data-newtopic>＋ Abrir uma discussão</button><div class="cnewbox" hidden>${editorHTML('topic', { pick: !j.film, film: j.film || '', cancel: true, ph: 'Conte o que você quer discutir…' })}${filmList()}</div>` : '')
      + FORUM_NOTE
      + (j.topics.length ? `<ul class="ctops">${j.topics.map((t) => topicRow(t, !j.film)).join('')}</ul>` : '<p class="cwait">Nenhuma discussão ainda. Que tal abrir a primeira?</p>') + rulesHTML(j.rules);
    return;
  }
  // Área de Resenhas (página inicial da comunidade)
  const filmRow = (x, extra) => `<li><a href="${fhash(x.film)}">${esc(ctitle(x.film))}</a><small>${extra(x)}</small></li>`;
  cview.innerHTML = `<div class="chead">${out}</div><div class="chero"><h2>Comunidade PCF</h2><p>A experiência continua depois dos créditos.</p>`
    + (j.me.nick ? `<p class="cmeL">Você participa como <a href="${ahash(j.me.nick)}">@${esc(j.me.nick)}</a> · ${j.me.reviews} ${pl(j.me.reviews, 'resenha', 'resenhas')} · 🔥 ${j.me.hypes} HYPAR ${pl(j.me.hypes, 'recebido', 'recebidos')}</p>` : '') + '</div>'
    + tabsHTML('res') + '<div id="cDes"></div>' + onboardHTML(j)
    + (canWrite(j) ? `<section class="cbox cwrite"><h3>✍️ Escreva sua resenha</h3><p class="cnote">Escolha um filme do catálogo e conte o que ele despertou em você: interpretações, sensações, cenas marcantes. Mínimo de ${j.cfg.REVIEW_MIN || 80} caracteres.</p>${editorHTML('review', { pick: true, ph: 'Comece sua resenha aqui…' })}${filmList()}</section>` : '')
    + (j.relevant.length ? `<section class="cbox"><h3>🔥 Resenhas em destaque</h3>${SPOILER_NOTE}${j.relevant.map((p) => postHTML(p, { film: true, cut: true })).join('')}</section>` : '')
    + `<section class="cbox"><h3>Resenhas recentes</h3>${j.recent.length ? SPOILER_NOTE + j.recent.map((p) => postHTML(p, { film: true, cut: true })).join('') : '<p class="cwait">Ainda não há resenhas. A primeira pode ser a sua!</p>'}</section>`
    + '<div class="cgrid">'
    + rankBox('🏆 Top 10 filmes da comunidade', j.top, 'O Top 10 aparece quando houver conversa de verdade em pelo menos 3 filmes.', (x) => filmRow(x, (y) => `${y.people} ${pl(y.people, 'pessoa', 'pessoas')} · ${y.reviews} ${pl(y.reviews, 'resenha', 'resenhas')}`), '<p class="cnote">Mede a participação da comunidade, não é uma lista dos melhores filmes.</p>')
    + rankBox('💬 Filmes mais comentados', j.commented, 'Aparece quando 3 filmes tiverem conversa entre duas ou mais pessoas no último mês.', (x) => filmRow(x, (y) => `${y.posts} ${pl(y.posts, 'publicação', 'publicações')} · ${y.people} pessoas`))
    + rankBox('🏅 Ranking da comunidade · este mês', j.ranking, 'O ranking do mês começa quando 3 pessoas ganharem créditos participando.', (x) => `<li><a href="${ahash(x.nick)}">@${esc(x.nick)}</a><small>+${x.credits} ${pl(x.credits, 'crédito', 'créditos')} ganhos participando</small></li>`, '<p class="cnote">Conta só os créditos ganhos com atividades na comunidade: resenhas, discussões movimentadas e amigos indicados. Créditos comprados e presentes de assinatura não entram.</p><p class="cnote cprem">🏆 Em breve, prêmios a serem divulgados para os primeiros colocados do mês.</p>')
    + '</div>'
    + (j.topics && j.topics.length ? `<section class="cbox"><h3>💬 Em discussão agora</h3><ul class="ctops">${j.topics.slice(0, 3).map((t) => topicRow(t)).join('')}</ul><a class="cbt" href="${dhash()}">Ver todas as discussões ›</a></section>` : '')
    + rulesHTML(j.rules);
  drawDesafio();
}
// 🎬 Desafio do mês (09/12/2026): 3 filmes, quiz de 5 perguntas por filme (+1 crédito por acerto, −1 por erro).
let DES = null;
async function drawDesafio() {
  const el = $('cDes'); if (!el) return;
  let j = null; try { j = await api('/api/desafio').then((r) => (r.ok ? r.json() : null)); } catch (e) {}
  if (!$('cDes')) return;
  // 10/12/2026 (André): sem desafio no ar, aviso em destaque "Desafio do Mês · Em breve"
  // 10/12/2026 (André, D7): sem desafio no ar, nada aparece (antes: aviso "Em breve")
  if (!j || !j.desafio) { el.innerHTML = ''; return; }
  DES = j; const d = j.desafio, fim = new Date(d.fim).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const tile = (f) => { const r = j.feitos[f];
    return `<li class="dsf"><a class="dsn" href="${fhash(f)}">${esc(ctitle(f))}</a>${r ? `<span class="dsr">✅ ${r.acertos}/${r.acertos + r.erros} · ${r.creditos >= 0 ? '+' : '−'}${Math.abs(r.creditos)} ${pl(Math.abs(r.creditos), 'crédito', 'créditos')}</span><a class="dsb ghost" href="${fhash(f)}">✍️ Resenha vale 2</a>`
      : j.participando ? `<button type="button" class="dsb" data-quiz="${esc(f)}">Fazer o quiz</button>` : ''}</li>`; };
  el.innerHTML = `<section class="cbox desf"><div class="dsh"><span class="dsk">🎬 Desafio do mês · até ${fim}</span><h3>${esc(d.titulo)}</h3>
    <p class="cnote">Assista aos 3 filmes e responda o quiz de cada um quando quiser: <b>+${j.regras.hit} crédito por acerto, −${j.regras.miss} por erro</b>.</p></div>
    <ol class="dsl">${d.filmes.map(tile).join('')}</ol>
    ${j.participando ? '' : '<button type="button" class="ok dsgo" id="desIn">🎬 Quero participar: vou assistir aos 3 filmes</button>'}
    ${j.placar.length ? `<div class="dsp"><b>🏆 Placar</b><ol>${j.placar.map((x) => `<li><a href="${ahash(x.nick)}">@${esc(x.nick)}</a> <small>${x.pontos} ${pl(Math.abs(x.pontos), 'ponto', 'pontos')}</small></li>`).join('')}</ol>${j.meu ? `<p class="cnote">Você: ${j.meu.pos}º lugar · ${j.meu.pontos} ${pl(Math.abs(j.meu.pontos), 'ponto', 'pontos')}</p>` : ''}</div>` : ''}
    <p class="cnote dsps">🏆 Em breve, os pontos poderão ser trocados por prêmios.</p></section>`;
  const b = $('desIn'); if (b) b.onclick = async () => { b.disabled = true; const r = await api('/api/desafio', { method: 'POST', body: JSON.stringify({ acao: 'participar' }) }).catch(() => null); if (r && r.ok) drawDesafio(); else { b.disabled = false; b.textContent = 'Não deu certo agora. Tente de novo.'; } };
  el.querySelectorAll('[data-quiz]').forEach((x) => { x.onclick = () => abrirQuiz(x.dataset.quiz); });
}
function abrirQuiz(film) {
  const P = (DES && DES.desafio.perguntas[film]) || []; if (!P.length) return;
  const dq = $('dQuiz'), body = $('qzBody'), R = []; let i = 0;
  const passo = () => {
    if (i < P.length) {
      const p = P[i];
      body.innerHTML = `<p class="qzk">${esc(ctitle(film))} · pergunta ${i + 1} de ${P.length}</p><h4 class="qzq">${esc(p.q)}</h4><div class="qzo">${p.o.map((o, k) => `<button type="button" data-k="${k}">${esc(o)}</button>`).join('')}</div><p class="cnote">Responde uma vez só. Acerto +1 crédito, erro −1.</p>`;
      body.querySelectorAll('[data-k]').forEach((bt) => { bt.onclick = () => { R[i] = Number(bt.dataset.k); i++; passo(); }; });
      return;
    }
    body.innerHTML = '<p class="msg">Corrigindo…</p>';
    api('/api/desafio', { method: 'POST', body: JSON.stringify({ acao: 'quiz', film, respostas: R }) }).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { body.innerHTML = `<p class="msg">${esc(j.msg || 'Não consegui corrigir agora. Tente de novo.')}</p>`; return; }
      body.innerHTML = `<h4 class="qzq">${j.acertos} de ${P.length} ${j.acertos >= 4 ? '🎉' : j.acertos >= 2 ? '👏' : '🎬'}</h4>
        <p class="qzres">${j.creditos >= 0 ? '+' : '−'}${Math.abs(j.creditos)} ${pl(Math.abs(j.creditos), 'crédito', 'créditos')} · saldo ${j.saldo}</p>
        <ol class="qzg">${P.map((p, k) => `<li class="${j.gabarito[k].ok ? 'qok' : 'qno'}">${j.gabarito[k].ok ? '✅' : '❌'} ${esc(p.q)}<small>${esc(p.o[j.gabarito[k].c])}</small></li>`).join('')}</ol>
        <div class="qzc"><a class="ok" href="${fhash(film)}" >✍️ Escrever resenha (vale 2 créditos)</a>${CONVERSA ? `<a class="ghost" href="${dhash(film)}">💬 Abrir uma discussão</a>` : ''}</div>`;
      body.querySelectorAll('.qzc a').forEach((a) => { a.onclick = () => dq.close(); });
      if (CH) { CH.chat = j.saldo; }
      drawDesafio();
    }).catch(() => { body.innerHTML = '<p class="msg">Sem conexão agora. Tente de novo.</p>'; });
  };
  passo(); openD(dq);
}

async function cSend(body) { const r = await api('/api/comunidade', { method: 'POST', body: JSON.stringify(body) }); return { r, j: await r.json().catch(() => ({})) }; }
const findPost = (id, j = CM || {}) => { const all = [j.topic, ...(j.answers || []), ...(j.reviews || []), ...(j.reviews || []).flatMap((r) => r.answers || []), ...(j.recent || []), ...(j.relevant || [])].filter(Boolean); return all.find((p) => p.id === id); };
// Os mesmos controles (HYPAR, responder, editar, excluir, denunciar, publicar) valem na página da comunidade e no painel
// de resenhas aberto embaixo do card do catálogo. ctx diz de onde vêm os dados e como redesenhar/recarregar.
const CX_VIEW = { data: () => CM, redraw: () => cDraw(), reload: () => cRoute(), isFilm: () => CROUTE && CROUTE.kind === 'filme', topicId: () => CROUTE && CROUTE.kind === 'topico' && CM.topic ? CM.topic.id : null };
cview.addEventListener('click', (e) => {
  if (e.target.closest('[data-out]')) { e.preventDefault(); history.pushState(null, '', location.pathname + location.search); cRoute(); return; }
  cClick(e, CX_VIEW);
});
async function cClick(e, ctx) {
  const b = e.target.closest('button'); if (!b) return;
  const art = b.closest('.cpost');
  if (b.hasAttribute('data-newtopic')) { const box = b.nextElementSibling; box.hidden = false; b.hidden = true; const f = box.querySelector('input[name=title]'); if (f) f.focus(); return; }
  if (b.dataset.hype) {
    // 08/12/2026: resposta na hora (otimista): acende e conta no toque; o servidor confirma em segundo plano e, se recusar, volta atrás
    if (b.dataset.busy) return;
    const was = b.classList.contains('on'), nb = b.querySelector('b'), n0 = +nb.textContent || 0;
    const set = (on, n) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); nb.textContent = n; };
    const old = art && art.querySelector(':scope > .chmsg'); if (old) old.remove();
    set(!was, Math.max(0, n0 + (was ? -1 : 1))); b.classList.remove('pop'); void b.offsetWidth; if (!was) b.classList.add('pop');
    b.dataset.busy = '1';
    let r, j; try { ({ r, j } = await cSend({ action: 'hype', id: +b.dataset.hype })); } catch (err) { r = { ok: false, status: 0 }; j = {}; }
    delete b.dataset.busy;
    if (r.ok) { if (typeof j.hyped === 'boolean' && Number.isFinite(+j.hypes)) set(j.hyped, +j.hypes); return; }
    set(was, n0); // não passou: volta como estava e explica o porquê logo abaixo dos botões
    const d = ctx.data() || {};
    const why = r.status === 401 ? 'Entre na sua conta para dar HYPAR.' : r.status === 403 && !j.msg ? 'O HYPAR é exclusivo para assinantes.' : r.status === 0 ? 'Sem conexão. Tente de novo em instantes.' : j.msg || 'Não consegui registrar o HYPAR agora. Tente de novo em instantes.';
    const nick = j.error === 'perfil' && d.rules ? onboardHTML({ me: { nick: '', banned: false }, rules: d.rules }) : '';
    if (art) art.querySelector('.cacts').insertAdjacentHTML('afterend', `<div class="chmsg" role="status"><p>🔥 ${esc(why)}</p>${nick}</div>`);
    return;
  }
  if (b.dataset.reply) { if (art.querySelector(':scope > .ced')) return; art.querySelector('.cacts').insertAdjacentHTML('afterend', editorHTML('comment', { parent: b.dataset.reply, ph: 'Responda a esta resenha…' })); art.querySelector('.ced textarea').focus(); return; }
  if (b.dataset.edit) { const p = findPost(+b.dataset.edit, ctx.data() || {}); if (!p) return; art.querySelector('.cb, .cspo').outerHTML = editorHTML(p.kind, { id: p.id, body: p.body, spoiler: p.spoiler, title: p.title }); art.querySelector('.cacts').hidden = true; const h = art.querySelector('.cth'); if (h) h.hidden = true; return; }
  if (b.hasAttribute('data-cancel')) { ctx.redraw(); return; }
  if (b.dataset.del) {
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Toque de novo para excluir'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Excluir'; } }, 4000); return; }
    const { r } = await cSend({ action: 'delete', id: +b.dataset.del });
    if (r.ok) { if (ctx.topicId() && +b.dataset.del === ctx.topicId()) location.hash = dhash(); else ctx.reload(); }
    return;
  }
  if (b.dataset.rep) {
    if (art.querySelector('.crep')) return;
    art.querySelector('.cacts').insertAdjacentHTML('afterend', `<div class="crep"><p>Por que denunciar?</p>${CREASONS.map((x) => `<button type="button" class="cbt" data-why="${esc(x)}">${esc(x)}</button>`).join('')}<button type="button" class="cbt" data-cancel-rep>Cancelar</button></div>`); return;
  }
  if (b.hasAttribute('data-cancel-rep')) { b.closest('.crep').remove(); return; }
  if (b.dataset.why) { const box = b.closest('.crep'); const { r } = await cSend({ action: 'report', id: +art.dataset.id, reason: b.dataset.why }); box.innerHTML = `<p>${r.ok ? '✅ Denúncia registrada. Obrigado por ajudar a cuidar da comunidade.' : 'Não consegui registrar agora.'}</p>`; return; }
}
cview.addEventListener('input', (e) => cInput(e, CX_VIEW));
function cInput(e, ctx) { // contador da resenha
  const f = e.target.closest('.ced[data-kind=review]'); if (!f || e.target.tagName !== 'TEXTAREA') return;
  const c = f.querySelector('.ccount'); if (!c) return; const D0 = ctx.data(), n = e.target.value.trim().length, min = (D0 && D0.cfg && D0.cfg.REVIEW_MIN) || 80;
  c.textContent = n < min ? `faltam ${min - n} caracteres` : `${n} caracteres`;
}
cview.addEventListener('submit', (e) => cSubmit(e, CX_VIEW));
async function cSubmit(e, ctx) {
  const f = e.target; if (!f.classList.contains('ced') && f.id !== 'cNick') return; e.preventDefault();
  const msg = f.querySelector('.cmsg'), btn = f.querySelector('button[type=submit]');
  if (f.id === 'cNick') {
    btn.disabled = true; const { r, j } = await cSend({ action: 'nick', nick: f.nick.value, rules: f.rules.checked }); btn.disabled = false;
    if (r.ok) ctx.reload(); else msg.textContent = j.msg || 'Não consegui salvar agora.'; return;
  }
  if (!f.classList.contains('ced')) return;
  const kind = f.dataset.kind, body = { body: f.querySelector('textarea').value, spoiler: f.elements.namedItem('sp').checked };
  const tf = f.elements.namedItem('title'); if (tf) body.title = tf.value; // (form.title é o atributo do form, não o campo)
  if (f.dataset.id) Object.assign(body, { action: 'edit', id: +f.dataset.id });
  else {
    let film = f.dataset.film || null;
    const ff = f.elements.namedItem('film');
    if (ff) { film = filmFromInput(ff.value); if (ff.value.trim() && !film) { msg.textContent = 'Escolha um filme da lista do catálogo.'; return; } if (kind === 'review' && !film) { msg.textContent = 'Escolha o filme da sua resenha.'; return; } }
    Object.assign(body, { action: 'post', kind, film, parent: f.dataset.parent ? +f.dataset.parent : null });
  }
  btn.disabled = true; msg.textContent = 'Publicando…'; const { r, j } = await cSend(body); btn.disabled = false;
  if (r.ok) {
    if (!f.dataset.id && kind === 'review' && !ctx.isFilm()) { location.hash = fhash(body.film); return; }
    if (!f.dataset.id && kind === 'topic' && j.id) { location.hash = thash(j.id); return; }
    ctx.reload(); return;
  }
  if (j.error === 'ja_resenhou') { msg.innerHTML = `Você já tem uma resenha deste filme. <a href="${fhash(body.film)}">Abrir para editar</a>`; return; }
  msg.textContent = j.msg || 'Não consegui publicar agora. Tente de novo.';
}
addEventListener('hashchange', cRoute);
// 6F: no celular, dentro da comunidade, o botão da Comunidade vira "VOLTAR AO CATÁLOGO" e leva direto ao catálogo.
$('comuBtn').addEventListener('click', (e) => {
  if (!document.body.classList.contains('cmode') || !matchMedia('(max-width:899px)').matches) return;
  e.preventDefault(); history.pushState(null, '', location.pathname + location.search); cRoute();
  requestAnimationFrame(() => { const b = $('bar'); if (b) b.scrollIntoView({ block: 'start' }); });
});

// ---------- resenhas embaixo do card do catálogo (sem sair da página) ----------
// O 💬 do card abre, logo abaixo dele, as resenhas e discussões do filme; o card fica compacto. Mesmos dados da página do filme na comunidade.
let RV = null; // RV: painel aberto { t, j, loading, err } · RVC (no início do arquivo): resenhas/discussões por filme
const CX_RV = { data: () => RV && RV.j, redraw: () => rvPaint(), reload: () => RV && rvLoad(RV.t), isFilm: () => true, topicId: () => null };
function rvBtn(t, link = false) {
  const n = (RVC[t] || {}).r || 0, open = !!(RV && RV.t === t);
  // 08/12/2026: com resenha, o botão vira um destaque (💬 + número + "resenha(s)"); sem resenha, continua só o balão
  const inner = n ? `<i aria-hidden="true">💬</i><b>${n}</b><span>${pl(n, 'resenha', 'resenhas')}</span>` : '💬';
  if (link) return `<a class="cmb${n ? ' has' : ''}" href="${fhash(t)}" aria-label="Resenhas${n ? ': ' + n + ' ' + pl(n, 'resenha', 'resenhas') : ''}">${inner}</a>`;
  return `<button type="button" class="cmb${n ? ' has' : ''}" data-v="rv" aria-expanded="${open}" aria-label="Resenhas${n ? ': ' + n + ' ' + pl(n, 'resenha', 'resenhas') : ''}" title="Resenhas">${inner}</button>`;
}
function rvInner() {
  if (!RV || RV.loading) return '<p class="cwait">Abrindo as resenhas…</p>';
  if (RV.err) return `<p class="cwait">${RV.err}</p><div class="rvft"><button type="button" class="cbt" data-rvx>Fechar</button></div>`;
  const j = RV.j, t = RV.t, n = j.reviews.length, mine = j.reviews.find((r) => r.mine);
  const hy = j.reviews.reduce((a, r) => a + (r.hypes || 0), 0), ans = j.reviews.reduce((a, r) => a + (r.answers || []).length, 0);
  return `<div class="rvcount${n ? '' : ' zero'}" aria-live="polite">${n ? `⭐ ${n} ${pl(n, 'resenha', 'resenhas')} sobre este filme!` : '⭐ Nenhuma resenha ainda. A primeira pode ser a sua!'}</div>`
    + `<p class="rvstats"><span>✍️ <b>${n}</b> ${pl(n, 'resenha', 'resenhas')}</span><span>🔥 <b>${hy}</b> HYPAR</span>${CONVERSA ? `<span>💬 <b>${ans + j.topics.length}</b> ${pl(ans + j.topics.length, 'conversa', 'conversas')}</span>` : ''}</p>`
    + (n ? SPOILER_NOTE + j.reviews.map((r) => postHTML(r, { reply: canWrite(j), answers: r.answers })).join('') : '')
    + (!CONVERSA ? '' : `<section class="rvsec"><h4>💬 Discussões sobre este filme</h4>`
    + (j.topics.length ? `<ul class="ctops">${j.topics.map((x) => topicRow(x, false)).join('')}</ul>` : '<p class="cwait">Nenhuma discussão ainda.</p>')
    + (canWrite(j) ? `<button type="button" class="cbt cnewt" data-newtopic>＋ Abrir discussão sobre este filme</button><div class="cnewbox" hidden>${editorHTML('topic', { film: t, cancel: true, ph: 'Uma teoria, uma pergunta, um ponto de vista…' })}</div>` : '') + '</section>')
    + onboardHTML(j)
    + (canWrite(j) && !mine ? `<section class="rvsec rvme">${editorHTML('review', { film: t, ph: 'O que o filme despertou em você? Interpretações, sensações, cenas marcantes. Marque spoiler se contar segredos da trama.' })}</section>` : '')
    + `<div class="rvft"><a class="cbt" href="${fhash(t)}">Abrir na comunidade ›</a><button type="button" class="cbt" data-rvx>Fechar resenhas</button></div>`;
}
function rvPaint() { const box = list.querySelector('li.rvopen > .rvx'); if (box) box.innerHTML = rvInner(); }
function rvClose() {
  const li = list.querySelector('li.rvopen'); RV = null;
  if (!li) return;
  li.classList.remove('rvopen'); const x = li.querySelector('.rvx'); if (x) x.remove();
  const b = li.querySelector('.cmb'); if (b) { b.setAttribute('aria-expanded', 'false'); b.focus({ preventScroll: true }); }
  li.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function rvToggle(t, li) {
  if (RV && RV.t === t) { rvClose(); return; }
  if (RV) rvClose();
  RV = { t, loading: true };
  li.classList.add('rvopen'); li.insertAdjacentHTML('beforeend', `<div class="rvx">${rvInner()}</div>`);
  const b = li.querySelector('.cmb'); if (b) b.setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => li.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  track('comunidade', 1); rvLoad(t);
}
async function rvLoad(t) {
  try {
    const j = await cLoad('?film=' + encodeURIComponent(t));
    if (!RV || RV.t !== t) return;
    RV.j = j; RV.loading = false; RV.err = '';
    RVC[t] = { r: j.reviews.length, d: j.topics.length }; // a contagem do 💬 acompanha o que acabou de ser publicado
    const li = list.querySelector('li.rvopen'), b = li && li.querySelector('.cmb'); if (b) b.outerHTML = rvBtn(t);
  } catch (e) {
    if (!RV || RV.t !== t) return;
    RV.loading = false; RV.err = e.s === 403 ? 'As resenhas são exclusivas para assinantes.' : 'As resenhas não carregaram agora. Tente de novo em instantes.';
  }
  rvPaint();
}
async function rvCounts() {
  if (!FULL()) return;
  try { const r = await api('/api/comunidade?counts=1'); if (!r.ok) return; RVC = (await r.json()).counts || {}; try { render(); if (PICK) showPick(); } catch (e) {} list.querySelectorAll('.acts[data-t]').forEach((a) => { const b = a.querySelector('.cmb'); if (b) b.outerHTML = rvBtn(a.dataset.t, b.tagName === 'A'); }); } catch (e) {}
}
list.addEventListener('submit', (e) => { if (e.target.closest('.rvx')) cSubmit(e, CX_RV); });
list.addEventListener('input', (e) => { if (e.target.closest('.rvx')) cInput(e, CX_RV); });

// ---------- trilha "Sétima Arte": 7 perguntas, 7 benefícios e a 1ª indicação em um ingresso ----------
// As letras de cada resposta são as mesmas de functions/_trilha.js (é o servidor que escolhe o filme).
const TQ = [
  { k: 'Sensação', q: 'Que sensação você quer levar do filme?', multi: 2, dica: 'Escolha até 2', o: [['r', '😂', 'Dar boas risadas'], ['e', '🥹', 'Me emocionar'], ['b', '🤯', 'Ficar de boca aberta'], ['p', '🧠', 'Pensar na vida'], ['a', '💘', 'Me apaixonar'], ['g', '😬', 'Roer as unhas']],
    br: (l) => `${l}. Anotado.`, b: { k: 'Descoberta personalizada', h: 'Começamos pelo que você quer sentir.', p: 'Chega de perder tempo navegando entre catálogos sem conseguir decidir. Aqui, a indicação parte do seu gosto, das suas sensações e do que você espera do filme.' } },
  { k: 'A ideia', q: 'Que tipo de ideia te fisga?', o: [['E', '📦', 'E se…?', 'uma pergunta improvável vira filme'], ['T', '⏳', 'Tempo fora de ordem'], ['R', '🚪', 'Realidades alternativas'], ['M', '⛵', 'Mundos imaginários'], ['I', '🎭', 'Jogos de identidade'], ['X', '🎈', 'O impossível acontece'], ['S', '🧪', 'Experimentos psicológicos'], ['*', '🎲', 'Me surpreenda']],
    br: (l) => (l === 'Me surpreenda' ? 'Surpresa é com a gente.' : `${l}: ótima escolha.`), b: { k: 'Curadoria fora do óbvio', h: 'É exatamente isso que a gente garimpa.', p: 'Nossa curadoria vai além dos filmes populares para encontrar histórias que talvez nunca aparecessem na sua busca convencional.', v: '<span>📦 mais de 500 filmes</span> · <span>🌍 mais de 40 países</span> · <span>🧭 9 tipos de premissa</span>' } },
  // 11/12/2026 (briefing, seção 3): convencional × experimental, pelo Grau de feijão (antes: "Quanta tensão você topa hoje?")
  { k: 'Grau de feijão', q: 'Qual Grau de feijão você quer hoje?', dica: 'Quanto maior o Grau de feijão, mais fora do comum', o: [['c', '🥄', 'Grau de feijão baixo', 'algo mais perto do que você conhece'], ['e', '🫘', 'Na medida', 'um pouco fora do comum'], ['x', '🌶️', 'Grau de feijão alto', 'o mais estranho possível']],
    br: () => 'Cada um tem seu limite, e a gente respeita.', b: { k: 'Atendimento cinematográfico', h: 'Ficou na dúvida? Pergunte.', p: 'Quer saber se um filme tem jump scares, se é perturbador ou se combina com seu estado de espírito? Converse com nosso assistente cinematográfico.', v: '<span class="bub me">Dá para ver sozinho sem medo?</span><span class="bub">Dá sim: é mais tensão do que susto, e nada de cenas pesadas.</span>' } },
  // 11/12/2026 (briefing do funil): no lugar de "Com quem você vai assistir?", as restrições (várias respostas; letras de functions/_trilha.js)
  { k: 'Evitar', q: 'Tem algo que você prefere evitar?', multi: 5, so: 'n', dica: 'Marque quantas quiser', o: [['t', '😱', 'Sustos e terror'], ['v', '🩸', 'Violência pesada'], ['l', '🐢', 'Ritmo lento'], ['h', '🎨', 'Animação'], ['o', '📼', 'Filmes antigos', 'antes de 1970'], ['n', '✅', 'Topo tudo']],
    br: () => 'Anotado. A curadoria respeita.', b: { k: 'Comunidade e resenhas', h: 'A experiência continua depois dos créditos.', p: 'Terminou um filme e ficou pensando no significado daquela cena? Na comunidade do Pipoca com Feijão, você escreve a sua resenha e lê como outras pessoas interpretaram o mesmo filme.', v: '<span>✍️ Resenhas</span> · <span>🔥 HYPAR</span> · <span>🏆 Top 10 da comunidade</span>' } },
  { k: 'Época', q: 'Clássicos ou novidades?', o: [['c', '🎞️', 'Clássicos', 'antes de 2000'], ['m', '📀', 'Dos anos 2000 a 2015'], ['n', '✨', 'Recentes', 'de 2016 para cá'], ['x', '🎬', 'Tanto faz']],
    br: () => 'Toda época tem suas histórias.', b: { k: 'Bastidores e curiosidades', h: 'E por trás de cada filme também.', p: 'Curiosidades de produção, elenco e direção para você conhecer o filme por outro ângulo. Sempre sem spoilers.', v: '🎬 <b>Bastidores</b> · uma curiosidade por filme, direto ao ponto' } },
  { k: 'Origem', q: 'De onde vem seu próximo filme?', o: [['b', '🌎', 'Brasil e América Latina'], ['u', '🇺🇸', 'Estados Unidos'], ['o', '🌍', 'Outros países'], ['x', '🗺️', 'Tanto faz']],
    br: () => 'Cada país tem um jeito de contar uma história.', b: { k: 'Reconhecimento e participação', h: 'Suas interpretações também têm valor.', p: 'Compartilhe suas resenhas e receba o reconhecimento da comunidade com o HYPAR. Participar também rende créditos para o chat.', v: '<span>🔥 HYPAR</span> · <span>📈 Ranking da comunidade</span> · <span>🪙 Créditos por participar</span>' } },
  { k: 'Tempo', q: 'Quanto tempo você tem?', o: [['c', '⏱️', 'Até 1h30'], ['m', '🕑', 'Até 2h'], ['l', '🌙', 'A noite toda']],
    br: () => 'Pronto: agora é com a curadoria.', b: { k: 'Um universo para explorar', h: 'Encontrar um bom filme é só o começo.', p: 'No Pipoca com Feijão, você descobre novas histórias, conhece outras perspectivas e encontra motivos para continuar explorando o cinema.', v: '🎟️ 3 indicações agora, escolhidas pelas suas respostas' } },
];
const dTrilha = $('dTrilha'), trBody = $('trBody');
// 11/12/2026 (Plano de execução do funil, 5.2): microtexto de progresso em cada pergunta.
// Plano V5 (11/12/2026): o microtexto mostra a convergência acontecendo (Emoção na 1ª, Premissa na 2ª, Feijão na 3ª).
const TRMIC = ['', 'Mapeando a emoção que você quer sentir agora…', 'Cruzando premissas como E se…?, Experimentos psicológicos e Realidades alternativas no acervo curado…', 'Calibrando seu Grau de feijão, do baixo ao extremo…', 'Respeitando o que você prefere evitar…', 'Afinando a época e a origem do seu filme…', 'Convergindo Premissa, Emoção e Grau de feijão para extrair a indicação mais próxima de você…'];
// Os três eixos acendem conforme as perguntas 1 (Emoção), 2 (Premissa) e 3 (Feijão) são respondidas.
const trEixos = () => `<p class="trax" aria-label="Eixos da curadoria">${[['Emoção', 0], ['Premissa', 1], ['Grau de feijão', 2]].map(([l, i]) => `<span class="${TR.a[i] ? 'on' : ''}">${TR.a[i] ? '✓ ' : ''}${l}</span>`).join('<i>+</i>')}</p>`;
// Curadoria, não streaming (alinhar a expectativa junto dos ingressos).
const TRNOTE = '<p class="trnote">🎬 Somos uma curadoria: mostramos em quais plataformas oficiais cada filme está. Não exibimos os filmes aqui.</p>';
// Respostas: uma parte por pergunta ("re-T-l-tv-c-x-m"); a pergunta 1 aceita até 2 e a 4, várias. As 7 letras antigas continuam valendo.
const LEG4 = { s: 'n', d: 'n', a: 'n', f: 'tv' };
// pergunta 3 antiga (tensão: l m f) vira "Na medida"; "Leve, por favor" passa a evitar sustos e terror (mesma regra de functions/_trilha.js)
const leg3 = (ps) => { if (ps && 'lmf'.includes(ps[2]) && ps[3]) { const leve = ps[2] === 'l'; ps[2] = 'e'; if (leve && !ps[3].includes('t')) ps[3] = ps[3] === 'n' ? 't' : ps[3] + 't'; } return ps; };
const trOk = (p, i) => { const Q = TQ[i], ks = Q.o.map((o) => o[0]); return !!p && p.length <= (Q.multi || 1) && new Set(p).size === p.length && [...p].every((c) => ks.includes(c)) && !(Q.so && p.includes(Q.so) && p.length > 1); };
function trParse(a) {
  if (typeof a !== 'string') return null;
  const ps = a.includes('-') ? a.split('-') : a.length === 7 ? [...a].map((c, i) => (i === 3 && LEG4[c] ? LEG4[c] : c)) : null;
  if (ps && ps.length === 7) leg3(ps);
  return ps && ps.length === 7 && ps.every(trOk) ? ps : null;
}
const TRV = (a) => !!trParse(a);
const trJoin = () => TR.a.join('-');
let TR = { i: 0, ph: 'q', a: [] };
const trLabel = (i) => [...(TR.a[i] || '')].map((c) => (TQ[i].o.find((x) => x[0] === c) || [])[2]).filter(Boolean).join(i === 3 ? ', ' : ' e ');
function trProgress() {
  const done = TR.ph === 'q' ? TR.i : TR.i + 1, all = ['mail', 'previa', 'plat', 'resgate', 'sent', 'load', 'open', 'ticket', 'err', 'load2'].includes(TR.ph);
  if (TR.ph === 'amigo') { $('trProg').innerHTML = ''; $('trBack').classList.add('off'); return; } // filme compartilhado: a trilha ainda não começou
  $('trProg').innerHTML = TQ.map((_, i) => `<i class="${all || i < done ? 'on' : i === TR.i ? 'cur' : ''}"></i>`).join('');
  const back = (['q', 'b'].includes(TR.ph) && (TR.i > 0 || TR.ph === 'b')) || ['mail', 'plat', 'resgate'].includes(TR.ph);
  $('trBack').classList.toggle('off', !back); $('trBack').tabIndex = back ? 0 : -1;
}
function trDraw() {
  trProgress();
  const Q = TQ[TR.i];
  let h = '';
  if (TR.ph === 'q') {
    h = `<p class="trk">Pergunta ${TR.i + 1} de 7 · ${esc(Q.k)}</p>${trEixos()}${TR.i ? `<p class="trmic">${TRMIC[TR.i]}</p>` : ''}${TR.i === 0 ? '<p class="trbr">O cinema é a sétima arte. Sua descoberta começa com sete perguntas.</p>' : ''}<h3 class="trq">${esc(Q.q)}</h3>${Q.dica ? `<p class="trdica">${esc(Q.dica)}</p>` : ''}<div class="tro">`
      + Q.o.map(([c, e, l, sm]) => `<button type="button" data-a="${c}" aria-pressed="${(TR.a[TR.i] || '').includes(c)}"><span class="e" aria-hidden="true">${e}</span><span>${esc(l)}${sm ? `<small>${esc(sm)}</small>` : ''}</span></button>`).join('') + '</div>'
      + (Q.multi ? `<button type="button" class="trgo" data-cont${TR.a[TR.i] ? '' : ' disabled'}>Continuar ›</button>` : '');
  } else if (TR.ph === 'b') {
    const B = Q.b;
    h = `<p class="trbr">${esc(Q.br(trLabel(TR.i)))}</p><div class="trben">${B.soon ? '<span class="soon">em breve</span>' : ''}<p class="bk">${TR.i + 1}/7 · ${esc(B.k)}</p><h3>${esc(B.h)}</h3><p>${esc(B.p)}</p>${B.v ? `<div class="bv">${B.v}</div>` : ''}</div>`
      + `<button type="button" class="trgo${TR.i === 6 ? ' gold' : ''}" data-next>${TR.i === 6 ? '🎟️ Revelar meu filme' : 'Próxima pergunta ›'}</button>`;
  } else if (TR.ph === 'mail') {
    // 12/12/2026 (André, funil da Maratona): texto do documento. Sem senha: o link do e-mail cria a conta grátis e revela o filme.
    h = `<p class="trk">Ingresso 1 de 3 · Quiz 🎟️</p><h3 class="trq">Seu primeiro filme está quase pronto!</h3><p class="trbr">Só precisamos do seu e-mail para revelar sua primeira descoberta e guardar seu ingresso da Maratona Pipoca com Feijão.</p>${trResumo()}`
      + trMailForm('Revelar meu filme');
  } else if (TR.ph === 'amigo') {
    h = `<p class="trk">Te mandaram uma indicação 🎟️</p><h3 class="trq">Um filme que foge do óbvio</h3>${ticketHTML(TR.film, [], false, 'amigo')}`
      + (FULL() ? '<div class="trnext">Ele está no acervo completo: procure pelo nome no catálogo.<button type="button" class="ok" data-close-tr>Explorar o acervo</button></div>'
        : '<div class="trmore"><p class="trk">E o seu próximo filme?</p><h3 class="trq">Responda 7 perguntas e receba 3 indicações grátis</h3><p class="trbr">Cerca de 1 minuto. Com o seu e-mail, você revela a primeira na hora.</p><button type="button" class="trgo gold" data-trstart>Descobrir os meus filmes</button></div>');
  } else if (TR.ph === 'previa') {
    // 11/12/2026 (André): 1º o ingresso; depois uma página explicando a plataforma; depois como resgatar os outros 2.
    // Plano V5: depois do 1º, a leitura do critério e a ponte para o 2º (que sai na conversa com o curador, depois do cadastro).
    h = `<p class="trk">Ingresso 1 de 3 resgatado 🎟️</p><h3 class="trq">Escolhemos este filme pelas suas respostas</h3>${ticketHTML(TR.film, TR.why, false, 'previa', 1)}`
      + '<div class="trponte"><p>Você ainda tem <b>2 ingressos gratuitos</b>: o 2º sai numa conversa no Chat e o 3º pelos Filtros.</p></div><button type="button" class="trgo gold" data-prv="resgate">💬 Resgatar meu 2º ingresso no chat</button>'
      + '<button type="button" class="lnk trcomo" data-prv="plat">Como o Pipoca com Feijão funciona</button>';
  } else if (TR.ph === 'plat') {
    h = '<p class="trk">Antes dos outros 2 ingressos</p><h3 class="trq">Como o Pipoca com Feijão funciona</h3><ul class="trplat">'
      + '<li><i aria-hidden="true">🎬</i><span><b>Curadoria fora do óbvio</b>Mais de 500 filmes de mais de 40 países, escolhidos a dedo. Não é lista de populares.</span></li>'
      + '<li><i aria-hidden="true">🫘</i><span><b>Grau de feijão</b>De 1 a 10, o quanto cada filme foge do convencional. Não é nota de qualidade.</span></li>'
      + '<li><i aria-hidden="true">▶️</i><span><b>Onde assistir</b>Mostramos em quais plataformas oficiais o filme está. Não exibimos os filmes aqui.</span></li>'
      + '<li><i aria-hidden="true">⭐</i><span><b>E para quem assina</b>O catálogo completo, um curador no chat e o seu Perfil Cinematográfico.</span></li></ul>'
      + '<button type="button" class="trgo gold" data-prv="resgate">Resgatar os outros 2 ingressos ›</button>';
  } else if (TR.ph === 'resgate') {
    h = '<p class="trk">Faltam 2 ingressos 🎟️🎟️</p><h3 class="trq">Como resgatar os outros 2</h3><ol class="trres3">'
      + `<li><b>${GOOGLE ? 'Entre com o Google ou informe seu e-mail' : 'Informe seu e-mail'}</b>É assim que criamos a sua conta grátis.</li>`
      + '<li><b>Abra o link que enviamos</b>Sem senha. Ele já leva você de volta para cá.</li>'
      + '<li><b>Continue a Maratona</b>O 2º ingresso sai numa conversa rápida no Chat e o 3º pelos Filtros.</li></ol>'
      + trMailForm('Resgatar meus outros 2 ingressos');
  } else if (TR.ph === 'sent') {
    h = `<p class="trk">Quase lá ✉️</p><h3 class="trq">Abra o link que enviamos para ${esc(TR.email || 'o seu e-mail')}</h3><p class="trbr">Toque no link do e-mail (veja também o spam): ele cria a sua conta grátis e revela o seu primeiro filme. Pode fechar esta janela: suas respostas ficam guardadas.</p><button type="button" class="trgo" data-close-tr>Entendi</button>`;
  } else if (TR.ph === 'load') {
    h = trPrepHTML();
  } else if (TR.ph === 'open') {
    h = '<p class="trk">Abrindo…</p><h3 class="trq">Buscando seus ingressos 🎟️</h3>';
  } else if (TR.ph === 'err') {
    h = `<p class="trk">Ops</p><h3 class="trq">${esc(TR.err || 'Não consegui revelar agora.')}</h3>${TR.pay ? paywallHTML() : '<button type="button" class="trgo" data-retry>Tentar de novo</button>'}`;
  } else if (TR.ph === 'load2') {
    h = `<p class="trk">Ingresso ${TR.nres} de 3 · ${TR.nres === 3 ? 'Filtros' : 'Chat'}</p><h3 class="trq">${TR.nres === 3 ? 'Revelando o seu ingresso' : 'Encontrando o seu próximo filme'}</h3>${TR.nres === 2 ? trMinis() : ''}<div class="cvb cur typing" aria-label="Escolhendo"><i></i><i></i><i></i></div><p class="trsub">${TR.nres === 3 ? 'Abrindo o card que você escolheu…' : 'Cruzando o que você contou com Premissa, Emoção e Grau de feijão no acervo…'}</p>`;
  } else if (TR.ph === 'ticket' && !TR.full && TR.pend) {
    if (!LS.get('pcf:trilhaAt', 0)) LS.set('pcf:trilhaAt', Date.now());
    h = trProgHTML();
  } else if (TR.ph === 'ticket' && !TR.full && (TR.films || []).length >= 3 && TR.v5) {
    h = trProgHTML();
  } else if (TR.ph === 'ticket') {
    const fs = TR.films && TR.films.length ? TR.films : [{ ...TR.film, why: TR.why }];
    if (!TR.full && !LS.get('pcf:trilhaAt', 0)) LS.set('pcf:trilhaAt', Date.now()); // aviso do bônus de 1º dia (o servidor usa o horário real)
    h = (fs.length > 1 ? `<p class="trk">${TR.full ? 'Pelas suas respostas' : 'Suas 3 indicações grátis'} 🎟️</p><h3 class="trq">Três filmes que talvez você nunca encontrasse sozinho</h3>` : '')
      + fs.map((f, i) => ticketHTML(f, f.why, TR.full, false, fs.length > 1 ? i + 1 : 0)).join('') + TRNOTE + trNextHTML(fs.length);
  }
  trBody.innerHTML = `<div class="trfade">${h}</div>`;
  if (TR.ph === 'load') trPrepRun();
  if (TR.ph === 'mail') setTimeout(() => $('trEmail') && $('trEmail').focus(), 60);
  if (TR.ph === 'previa') { LS.set('pcf:resgatou', Date.now()); document.body.classList.remove('entrada', 'igmode'); } // depois do 1º ingresso, a página atrás volta a ser a completa
}
// 10/12/2026 (André): avaliação da indicação da trilha, para medir se as 3 indicações grátis acertam o gosto.
// Grava como as avaliações do catálogo (MK: entra no perfil de gosto do chat) + evento trilha_aval (1 combina · 2 não combina).
const tkfbHTML = (t) => { const v = MK[t]; return `<div class="tkfb" data-t="${esc(t)}"><span>Essa indicação combina com você?</span><button type="button" data-tkfb="1" aria-pressed="${v === 'bom'}">👍 Combina</button><button type="button" data-tkfb="2" aria-pressed="${v === 'ruim'}">👎 Não combina</button>${v ? '<p class="tkok">Obrigado! Isso ajuda a curadoria a acertar o seu gosto.</p>' : ''}</div>`; };
// 10/12/2026 (André, D1/D5): card de demonstração da página inicial e de /assinatura = o ingresso de um filme que a trilha já entrega
// (O Anjo Exterminador, escolhido por ele). Sem botões nem avaliação; não é outra fonte de indicações grátis.
const DEMO = { f: {"t": "O Anjo Exterminador (1962)", "o": "El ángel exterminador", "y": 1962, "c": "México", "g": "Drama, Comédia", "m": 95, "r": 8, "s": "Depois de um jantar chique, os convidados simplesmente não conseguem sair da sala, sem nenhum motivo aparente.", "p": "ES", "l": "", "a": null, "b": null, "fe": 9, "ex": "b", "pm": "E"}, why: ["Experimento psicológico", "um clássico", "cinema latino-americano"] };
// Plano V5 (11/12/2026): bloco de convergência no ingresso: Premissa · Emoção · Feijão (faixas de functions/_trilha.js FAIXA).
const FAIXA = (g) => (!g ? '' : g <= 3 ? 'Grau de feijão baixo' : g <= 6 ? 'Grau de feijão médio' : g <= 8 ? 'Grau de feijão alto' : 'Grau de feijão extremo'); // 11/12/2026 (André): sempre "Grau de feijão"
const cvLbl = (f) => ({ pm: f.pm && PREM[f.pm] ? PREM[f.pm][1] : '', ex: f.ex && EXPN[f.ex] ? EXPN[f.ex] : '', fx: FAIXA(+f.fe || 0) });
function cvHTML(f) {
  const L = cvLbl(f); if (!L.pm && !L.ex && !L.fx) return '';
  return `<div class="tkcv" aria-label="Por que este filme: premissa, emoção e Grau de feijão"><span><small>Premissa</small>${esc(L.pm || '—')}</span><span><small>Emoção</small>${esc(L.ex || '—')}</span><span><small>Grau de feijão</small>${L.fx ? `${esc(L.fx.replace('Grau de feijão ', '').replace(/^./, (c) => c.toUpperCase()))} · ${+f.fe}` : '—'}</span></div>`;
}
function ticketHTML(f, why, full, demo, k) {
  const d = [f.t, '', 0, '', f.y], n = String(hsh(f.t) % 900000 + 100000);
  const m = [f.c, f.g, f.m ? durTxt([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, f.m]) : '', f.r != null ? 'IMDb ' + Number(f.r).toFixed(1).replace('.', ',') : ''].filter(Boolean).join(' · ');
  const amigo = demo === 'amigo', pre = demo === 'previa' || amigo; if (pre) demo = false;
  const kk = amigo ? 'Uma indicação do Pipoca com Feijão' : pre ? 'Indicação grátis 1 de 3' : demo ? '' : // 12/12/2026 (André): no exemplo, o rótulo fica só acima do card ("Exemplo do seu ingresso")
     k ? (full ? `Indicação ${k}` : `Indicação grátis ${k} de 3`) : full ? 'Sua indicação' : 'Sua 1ª indicação grátis';
  return `<div class="tkc pop-in"${k ? ` style="animation-delay:${(k - 1) * 0.12}s"` : ''}><div class="tkm">${filmArt(f.t, f.p, f.y, f.l, false, false)}${kk ? `<p class="tkk">${kk}</p>` : ''}<h4>${esc(base(f.t))}${f.y ? ` <small>(${f.y})</small>` : ''}</h4><p class="m">${esc(m)}</p>${f.di ? `<p class="m tkdi">Direção: ${esc(f.di)}</p>` : ''}${(() => { const gd = []; gd[22] = f.fe; return grauHTML(gd); })()}`
    + (why && why.length ? `<div class="why">${why.map((w) => `<span>✓ ${esc(String(w).charAt(0).toUpperCase() + String(w).slice(1))}</span>`).join('')}</div>` : '')
    + `${litHTML(f.a)}<p class="sy">${esc(f.s || '')}</p>${cvHTML(f)}${f.cu ? `<div class="tkcu"><b>Por que indicamos</b><p>${esc(f.cu)}</p></div>` : ''}${f.b ? bastHTML(f.t, f.b) : ''}${demo || pre ? '' : `<div class="row" data-t="${esc(f.t)}"><button type="button" class="sv" aria-pressed="${SV.has(f.t)}">${SV.has(f.t) ? '✓ Na sua lista' : 'Salvar na lista'}</button><a href="${watchUrl(d)}" data-onde="${esc(f.t)}">▶ Onde assistir</a>${f.b ? '<button type="button" class="bs" aria-expanded="false">🎬 Bastidores</button>' : ''}</div>${tkfbHTML(f.t)}`}</div>`
    + `<div class="tks" aria-hidden="true"><small>🫘</small><b>${full || amigo ? 'Indicação' : `Indicação ${k || 1} de 3`}</b><small>Nº ${n}</small></div></div>`;
}
// 11/12/2026: página /f/<código> (filme compartilhado por um assinante): abre o card com o convite para a trilha.
if (window.__FILME && window.__FILME.t) {
  setTimeout(() => { try { TR = { i: 0, ph: 'amigo', a: [], film: window.__FILME }; openD(dTrilha); trDraw(); track('filme_link', 0, window.__FILME.t); } catch (e) {} }, 0);
  try { history.replaceState(null, '', '/' + location.search + location.hash); } catch (e) {}
}
document.querySelectorAll('[data-demo]').forEach((el) => { try { el.innerHTML = ticketHTML(DEMO.f, DEMO.why, false, true); } catch (e) {} });
// 11/12/2026 (Plano do funil, seção 8): prova social REAL (trechos de resenhas da comunidade, functions/_provas.js).
// Sem resenhas suficientes, a seção continua escondida. Assinantes não veem (CSS: body:not(.guest)).
(async () => {
  if (!document.querySelector('[data-provas]')) return; // 11/12/2026 (André): resenhas fora da página por enquanto
  try {
    const j = await fetch('/api/provas').then((r) => r.json()); const P = j && Array.isArray(j.provas) ? j.provas : [];
    if (P.length < 3) return;
    const h = P.map((x) => `<blockquote class="pvq"><p>“${esc(x.texto)}”</p><cite>${esc(x.nick)}${x.hypes ? `<span>🔥 ${x.hypes} HYPAR</span>` : ''}</cite></blockquote>`).join('');
    document.querySelectorAll('[data-provas]').forEach((el) => { el.innerHTML = h; });
    ['provas', 'provasAp'].forEach((id) => { const el = $(id); if (el) el.hidden = false; });
  } catch (e) {}
})();
// 11/12/2026 (briefing do funil): resumo das respostas e preparação ligada ao pedido real ao servidor (sem barra falsa).
const trResumo = () => `<div class="trres">${TQ.map((Q, i) => trLabel(i) ? `<span><small>${esc(Q.k)}</small>${esc(trLabel(i))}</span>` : '').join('')}</div>`;
const PREP = ['Interpretando suas preferências', 'Identificando estilos cinematográficos', 'Selecionando filmes compatíveis no acervo', 'Preparando seus ingressos'];
function trPrepHTML() {
  const det = [[0, 2].map(trLabel).filter(Boolean).join(' · '), [1, 4, 5].map(trLabel).filter(Boolean).join(' · '), '', ''];
  return `<p class="trk">Com base nas suas respostas</p><h3 class="trq">Estamos preparando sua próxima descoberta</h3><p class="trsub">Cruzando Premissa, Emoção e Grau de feijão no acervo para encontrar o encaixe mais próximo do seu momento…</p><ol class="trprep">${PREP.map((t, i) => `<li data-i="${i}"><b>${t}</b>${det[i] ? `<small>${esc(det[i])}</small>` : ''}</li>`).join('')}</ol>`;
}
// Os 2 primeiros passos só leem as respostas (acontecem de fato no navegador); o 3º fica aberto até o servidor responder.
function trPrepRun() {
  const li = [...trBody.querySelectorAll('.trprep li')];
  li.forEach((el, i) => { if (i < 2) setTimeout(() => el.classList.add('on'), 250 * (i + 1)); else if (i === 2) setTimeout(() => el.classList.add('cur'), 600); });
}
async function trPrepDone() {
  const li = [...trBody.querySelectorAll('.trprep li')];
  if (!li.length) return;
  li.forEach((el, i) => { if (i < 3) { el.classList.remove('cur'); el.classList.add('on'); } });
  li[3].classList.add('on');
  await new Promise((r) => setTimeout(r, 350));
}
const trMailForm = (btn) => `<div class="gsi" data-gsi${GOOGLE ? '' : ' hidden'}><button type="button" class="gbtn" data-google="trilha">${GSVG}<span>Continuar com Google</span></button><p class="gor"><span>ou receba um link no seu e-mail</span></p></div>`
  + (IN_APP ? '<p class="inapp">📱 O link de acesso abre no seu navegador (Safari ou Chrome). Suas respostas e o filme que você já viu ficam guardados.</p>' : '')
  + `<form class="trmail" id="trMail"><label class="trlbl" for="trEmail">Seu e-mail</label><input id="trEmail" type="email" autocomplete="email" inputmode="email" placeholder="Digite seu melhor e-mail" required><label class="optin"><input type="checkbox" id="trNews"><span>Quero receber novidades e indicações por e-mail</span></label><button type="submit" class="trgo gold">${btn}</button></form>`
  + '<p class="legal">Ao criar a conta, você concorda com os <a href="/termos.html" target="_blank">Termos de Uso e a Política de Privacidade</a>. Já tem conta? Use o mesmo e-mail.</p><p class="trmsg" id="trMsg" role="status"></p>';
// Endereço de volta do login: respostas + filme já visto (assinado pelo servidor), para funcionar em outro aparelho.
const trVolta = () => location.origin + '/?trilha=' + trJoin() + (TR.pv ? '&pv=' + encodeURIComponent(TR.pv) : '');
// 11/12/2026 (André): visitante vê a 1ª indicação sem e-mail. Se o servidor não mostrar (limite da rede, falha), pede o e-mail como antes.
async function trPrevia() {
  TR.ph = 'load'; trDraw();
  const t0 = Date.now();
  try {
    const r = await fetch('/api/trilha', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ answers: trJoin(), vid: MSID, previa: true }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.film && j.pv) {
      if (Date.now() - t0 < 900) await new Promise((ok) => setTimeout(ok, 900 - (Date.now() - t0)));
      await trPrepDone();
      TR = { ...TR, ph: 'previa', film: j.film, why: j.why || [], pv: j.pv };
      LS.set('fdc:trilha', { a: trJoin(), at: Date.now(), pv: j.pv, film: j.film, why: j.why || [] });
      track('trilha_previa'); trDraw(); return;
    }
  } catch (e) {}
  TR.ph = 'mail'; trDraw();
}
function trNextHTML(nf = 1) {
  if (TR.full) return '<div class="trnext">Você tem o acervo completo: sorteie, filtre e converse com o chat à vontade.<button type="button" class="ok" data-close-tr>Explorar o acervo</button></div>';
  const P = PK(), n = (P.chat_left || 0) + extraPicks();
  if (nf > 1 && !P.chat_left) return `<div class="trnext trpay">${paywallHTML()}</div>`;
  return n ? `<div class="trnext">Você ainda tem <b>${n} ${pl(n, 'indicação', 'indicações')}</b> pelo chat: conte o que está a fim de ver e receba uma indicação sob medida.<button type="button" class="ok" data-tr-chat>💬 Pedir minha próxima indicação</button></div>`
    : `<div class="trnext">Quer mais? Com a assinatura, você tem indicações ilimitadas e o catálogo completo.<button type="button" class="ok" data-paywall>⭐ Conhecer a assinatura</button></div>`;
}
// ---------- 12/12/2026 (André, funil da Maratona): cada ingresso por uma ferramenta ----------
// 1º pelo Quiz (trilha de 7 perguntas) → 2º pelo Chat (conversa em 2 seções: entender o momento e refinar) →
// 3º pelos Filtros (Premissa · Emoção · Grau de feijão; seleção com cards borrados, a pessoa revela um) → conclusão e assinatura.
// A escolha é sempre do servidor (sem IA). Documento: docs/funil-maratona.md.
const trF = () => TR.films || [];
const trMinis = (fs = trF()) => `<div class="trminis">${fs.map((f, i) => { const L = cvLbl(f); return `<div class="trmini"><small>🎟️ ${i + 1}º ingresso · ${MTOOL[i] || ''}</small><b>${esc(base(f.t))}${f.y ? ` <i>(${f.y})</i>` : ''}</b><span>${[L.pm, L.ex, L.fx && `${L.fx} · ${+f.fe}`].filter(Boolean).map(esc).join(' · ')}</span></div>`; }).join('')}</div>`;
const C2_ATALHOS = ['Algo para dar boas risadas', 'Um filme que me faça pensar na vida', 'Um suspense de roer as unhas', 'Algo bem estranho, fora do comum', 'Um romance diferente'];
// Resposta do curador sobre a escolha (só o que foi pedido de fato).
function trAjTxt(f) {
  const a = f && f.aj; if (!a) return '';
  if (a.k === 'manter') return 'Mantive a sua linha e busquei outro título que conversa com o 1º.';
  if (a.k === 'feijao') return 'Ajustei o Grau de feijão como você pediu.';
  if (a.k === 'emocao') return 'Troquei a emoção e busquei uma premissa diferente da do 1º.';
  if (a.k === 'livre' || a.k === 'chat') return a.entendi && a.entendi.length ? `Encontrei pelo que você contou: ${a.entendi.join(' · ')}.` : 'Encontrei um título na linha do que você contou, sem repetir o 1º.';
  if (a.k === 'contraste') return 'Escolhi um contraste com os dois primeiros, para a maratona ter início, meio e virada.';
  if (a.k === 'filtros') return a.exato ? 'Este filme reúne as três características que você escolheu.' : 'Nenhum filme reunia as três características ao mesmo tempo: este chega mais perto, com duas delas.';
  return '';
}
// 12/12/2026 (diretrizes visuais da Maratona): o 1º ingresso revelado no modal da trilha aparece no CARD ORIGINAL do filme,
// dentro da moldura do ingresso (01 · QUIZ · Em descoberta). "Resgatar meu ingresso" carimba e leva o ingresso até a sua vaga.
function trProgHTML() {
  const fs = trF(), n = fs.length, f = fs[n - 1] || TR.film;
  if (n >= 3) return `<p class="trk">Maratona completa 🎟️🎟️🎟️</p><h3 class="trq">Seus 3 ingressos estão na sua Maratona</h3><button type="button" class="trgo gold" data-mara>Ver minha Maratona</button>`;
  return `<p class="trk">Ingresso 01 · Quiz 🎟️</p><h3 class="trq">Sua primeira descoberta</h3><div class="qind mtkwrap mrev">${mtkHTML(n - 1 < 0 ? 0 : n - 1, f, 'desc')}</div>${TRNOTE}<p class="trbr">Sua conta grátis já está criada: o ingresso fica guardado na sua Maratona Pipoca com Feijão.</p><button type="button" class="trgo gold" data-mara>🎟️ Resgatar meu ingresso</button>`;
}
function trFimHTML() { return trProgHTML(); }
async function trSubmit() {
  TR.ph = 'load'; trDraw();
  const t0 = Date.now();
  try {
    const r = await api('/api/trilha', { method: 'POST', body: JSON.stringify({ answers: trJoin(), ...(TR.pv ? { previa: TR.pv } : {}) }) }); const j = await r.json().catch(() => ({}));
    if (j.picks) { ME.picks = j.picks; LS.set('fdc:me', ME); showQuota(); }
    if (r.ok && j.film) {
      const fs = j.films && j.films.length ? j.films : [{ ...j.film, why: j.why || [] }];
      fs.forEach((f) => descAdd(f.t, 'trilha'));
      if (Date.now() - t0 < 900) await new Promise((ok) => setTimeout(ok, 900 - (Date.now() - t0))); // deixa ler os passos já feitos
      await trPrepDone();
      if (!j.full) LS.set(QIND_K(), fs.slice(0, 3));
      TR = { ...TR, ph: 'ticket', film: j.film, why: j.why || [], films: fs, full: !!j.full, pend: j.pend || 0, v5: 'pend' in j, c2: null, rev3: false }; LS.set('fdc:trilha', null); trDraw(); return;
    }
    LS.set('fdc:trilha', null);
    TR.ph = 'err'; TR.pay = r.status === 402; if (TR.pay) { track('limite'); track('paywall', 1); } TR.err = r.status === 402 ? 'Suas indicações grátis já foram usadas.' : r.status === 401 ? 'Entre na sua conta para revelar o filme.' : 'Não consegui revelar agora. Nenhuma indicação foi gasta.';
  } catch (e) { TR.ph = 'err'; TR.pay = false; TR.err = 'Sem conexão. Nenhuma indicação foi gasta.'; }
  trDraw();
}
async function openTrilha() {
  if (SESSION && !SESSION.access_token) await READY;
  // 12/12/2026 (diretrizes da Maratona): com a trilha feita, cada etapa abre na ferramenta ORIGINAL: o 2º no chat e o 3º na barra de filtros.
  if (SESSION && PK().trilha_done && !FULL() && PK().pend) { maraProx(); return; }
  if (SESSION && PK().trilha_done && !FULL() && !PK().chat_left) { maraVer(); return; }
  // Já revelou: mostra o ingresso de novo (sem gastar nada).
  if (SESSION && PK().trilha_done && !FULL()) {
    TR = { i: 6, ph: 'open', a: [] }; openD(dTrilha); trDraw();
    try { const j = await api('/api/trilha').then((r) => r.json()); if (j.film) {
      TR = { i: 6, ph: 'ticket', a: [], film: j.film, why: j.why || [], films: j.films || null, full: false, pend: j.pend || 0, v5: 'pend' in j };
      if (j.films && j.films.length) LS.set(QIND_K(), j.films.slice(0, 3));
      trDraw(); return; } } catch (e) {}
    TR.ph = 'err'; TR.err = 'Não consegui abrir seu ingresso agora.'; trDraw(); return;
  }
  const saved = LS.get('fdc:trilha', null);
  if (!SESSION && saved && TRV(saved.a)) { TR = { i: 6, ph: 'mail', a: trParse(saved.a), pv: saved.pv || null }; openD(dTrilha); trDraw(); return; } // respondeu e não entrou: volta ao pedido de e-mail
  TR = { i: 0, ph: 'q', a: saved && Array.isArray(saved.p) ? saved.p.slice(0, 7) : [] };
  openD(dTrilha); trDraw(); track('trilha_inicio');
}
trBody.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.prv) { TR.ph = b.dataset.prv; track('trilha_passo', b.dataset.prv === 'plat' ? 1 : 2); trDraw(); trBody.scrollTop = 0; return; }
  if (b.dataset.a) {
    const Q = TQ[TR.i], c = b.dataset.a;
    if (Q.multi) { // várias respostas: marca/desmarca; "Topo tudo" sozinho; no máximo Q.multi (a mais antiga sai)
      let cur = TR.a[TR.i] || '';
      if (cur.includes(c)) cur = cur.replace(c, '');
      else if (Q.so && c === Q.so) cur = c;
      else { cur = cur.replace(Q.so || '#', '') + c; if (cur.length > Q.multi) cur = cur.slice(1); }
      TR.a[TR.i] = [...cur].sort((x, y) => Q.o.findIndex((o) => o[0] === x) - Q.o.findIndex((o) => o[0] === y)).join('');
      TR.a.length = Math.max(TR.a.length, TR.i + 1); LS.set('fdc:trilha', { p: TR.a, at: Date.now() }); trDraw(); return;
    }
    TR.a[TR.i] = c; TR.a.length = Math.max(TR.a.length, TR.i + 1); LS.set('fdc:trilha', { p: TR.a, at: Date.now() }); track('trilha_q', TR.i + 1); TR.ph = 'b'; trDraw(); return;
  }
  if (b.hasAttribute('data-cont')) { if (!TR.a[TR.i]) return; track('trilha_q', TR.i + 1); TR.ph = 'b'; trDraw(); return; }
  if (b.hasAttribute('data-next')) {
    if (TR.i < 6) { TR.i++; TR.ph = 'q'; trDraw(); return; }
    if (!TRV(trJoin())) { TR.i = TQ.findIndex((_, i) => !trOk(TR.a[i], i)); if (TR.i < 0) TR.i = 0; TR.ph = 'q'; trDraw(); return; }
    LS.set('fdc:trilha', { a: trJoin(), at: Date.now() });
    // 11/12/2026 (André): o visitante informa o e-mail para revelar o 1º ingresso (sem prévia: a aba anônima burlava as indicações)
    if (SESSION) trSubmit(); else { TR.ph = 'mail'; trDraw(); }
    return;
  }
  if (b.hasAttribute('data-retry')) { trSubmit(); return; }
  if (b.hasAttribute('data-conv')) { dTrilha.close(); maraProx(); return; }
  if (b.hasAttribute('data-mara')) { // confirma o resgate: carimba, fecha e leva o ingresso até a vaga 01 da Maratona
    const fr = trBody.querySelector('.mtk'), rect = fr ? fr.getBoundingClientRect() : null;
    if (fr) fr.classList.add('stamp');
    setTimeout(() => { dTrilha.close(); MDESC = -1; showQuota(); if (rect && trF().length < 3) mFly(rect, Math.max(0, trF().length - 1)); else maraVer(); }, rect ? 380 : 0);
    return;
  }
  if (b.hasAttribute('data-trall')) { const box = trBody.querySelector('.trall'); if (box) { box.hidden = !box.hidden; b.setAttribute('aria-expanded', !box.hidden); } return; }
  if (b.hasAttribute('data-trstart')) { TR = { i: 0, ph: 'q', a: [] }; trDraw(); track('trilha_inicio'); return; }
  if (b.hasAttribute('data-close-tr')) { dTrilha.close(); return; }
  if (b.hasAttribute('data-tr-chat')) { dTrilha.close(); CONV = newConv(); openChat(); return; }
  if (b.dataset.tkfb && TR.film) { const t = b.closest('.tkfb').dataset.t, v = b.dataset.tkfb === '1' ? 'bom' : 'ruim'; if (MK[t] !== v) { rate(t, v); track('trilha_aval', v === 'bom' ? 1 : 2, t); } const box = b.closest('.tkfb'); if (box) box.outerHTML = tkfbHTML(t); return; }
  const row = b.closest('.row[data-t]');
  if (row && b.classList.contains('sv') && TR.film) { const f = (TR.films || []).find((x) => x.t === row.dataset.t) || TR.film; toggleSave(f.t, [f.t, '', 0, '', f.y, f.c, '', f.s, f.g, f.r, f.o, f.m, '']); b.setAttribute('aria-pressed', SV.has(f.t)); b.textContent = SV.has(f.t) ? '✓ Na sua lista' : 'Salvar na lista'; showSaved(); render(); return; }
  if (row && b.classList.contains('bs')) { const box = b.closest('.tkc').querySelector('.bst'); const open = box.hidden; box.hidden = !open; b.setAttribute('aria-expanded', open); }
});
trBody.addEventListener('submit', async (e) => {
  if (e.target.id !== 'trMail') return;
  e.preventDefault();
  const email = $('trEmail').value.trim(), msg = $('trMsg');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) { msg.textContent = 'Digite um e-mail válido.'; return; }
  const btn = e.target.querySelector('button'); btn.disabled = true; msg.textContent = 'Enviando…';
  const ans = trJoin();
  LS.set('fdc:trilha', { ...(LS.get('fdc:trilha', null) || {}), a: ans, at: Date.now(), pv: TR.pv || null });
  // As respostas vão também no endereço do link: assim o filme é revelado mesmo se o e-mail for aberto em outro aparelho.
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: trVolta(), data: { marketing: $('trNews').checked, marketing_at: $('trNews').checked ? new Date().toISOString() : null, origem: 'trilha' } } });
  btn.disabled = false;
  if (error) { msg.textContent = error.status === 429 || /rate|second|segund/i.test(error.message || '') ? 'Acabamos de enviar um link para este e-mail. Confira a caixa de entrada (e o spam). Se não chegou, aguarde 1 minuto e peça de novo.' : 'Não consegui enviar agora. Tente de novo em alguns minutos.'; return; }
  TR.email = email; TR.ph = 'sent'; trDraw(); track('trilha_email');
});
$('trBack').addEventListener('click', () => {
  if (TR.ph === 'resgate' || TR.ph === 'plat') TR.ph = 'previa'; else if (TR.ph === 'mail') { TR.i = 6; TR.ph = 'b'; } else if (TR.ph === 'b') TR.ph = 'q'; else if (TR.ph === 'q' && TR.i > 0) { TR.i--; TR.ph = 'q'; }
  trDraw();
});

function setMode() {
  document.body.classList.remove('pre'); // estado de login já aplicado (ver script no início do index.html)
  const full = FULL();
  document.body.classList.toggle('guest', !full);
  document.body.classList.toggle('admin', !!ME.admin);
  document.body.classList.toggle('visitor', !SESSION);
  $('hero').hidden = !!SESSION;
  $('entrar').textContent = SESSION ? 'Sair' : 'Entrar';
  const em = SESSION ? (ME.email || SESSION.user.email || '') : '';
  const tag = ME.admin ? 'Desenvolvedor' : ME.active ? '⭐ Assinante' : 'Conta grátis';
  // 11/12/2026 (André): pontos conquistados participando, ao lado do nome (créditos ganhos com resenhas, HYPAR, amigos e Desafio do Mês)
  const ptsHTML = () => (typeof ME.pontos === 'number' ? `<span class="apts" title="Pontos conquistados participando: resenhas, HYPAR, amigos indicados e Desafio do Mês">🏆 ${ME.pontos} ${ME.pontos === 1 ? 'ponto' : 'pontos'}</span>` : '');
  // 08/12/2026: botão de ocultar o e-mail (para mostrar a tela, gravar ou tirar print); a escolha fica no aparelho
  const oc = emOculto();
  // 10/12/2026: com nome de usuário, o topo mostra o nome (não o e-mail) e o lápis troca o nome
  const nk = SESSION && ME.nick ? ME.nick : '';
  $('acct').innerHTML = !em ? '' : nk
    ? `<span class="who"><span class="emr"><span class="em">${esc(nk)}</span><button type="button" class="emh" data-trocar-nome aria-label="Trocar nome de usuário" title="Trocar nome de usuário">✏️</button>${ptsHTML()}</span><span class="atag">${tag}</span></span>`
    : `<span class="who"><span class="emr"><span class="em">${oc ? 'Usuário' : esc(em)}</span><button type="button" class="emh" data-ocultar-email aria-pressed="${oc}" aria-label="${oc ? 'Mostrar e-mail' : 'Ocultar e-mail'}" title="${oc ? 'Mostrar e-mail' : 'Ocultar e-mail'}">${oc ? OLHO_FECHADO : OLHO}</button></span><span class="atag">${tag}</span></span>`;
  $('acct').closest('.acctbar').classList.toggle('on', !!em);
  $('acct').hidden = !SESSION;
  $('walBtn').hidden = !SESSION;
  $('sgrTop').hidden = !SESSION; // 12/12/2026 (André): logado, o "Sugira um filme" vai para baixo do painel do usuário // carteira de créditos, ao lado do e-mail e do Sair
  { const dm = $('desMini'); if (dm) dm.hidden = true; } // 10/12/2026 (André, D7): sem "Desafio do Mês · Em breve"; o desafio só aparece quando estiver no ar
  $('pfBtn').hidden = !SESSION; // Meu Perfil Cinematográfico (6D)
  $('apoiar').hidden = full;
  $('teaser').hidden = full;
  $('adminLink').hidden = !ME.admin;
  { const j = $('asJa'); if (j) j.hidden = !(FULL() && !ME.admin); } // 10/12/2026: em /assinatura, assinante vê que já assina
  if (!FAV.size && tab === 'fav') tab = 'all';
  showQuota(); showSaved(); showPick(); render();
  if (location.hash.startsWith('#comunidade') || document.body.classList.contains('cmode')) cRoute();
  // 11/12/2026: link dos e-mails (/assinatura?plano=anual) abre a janela de assinatura com o plano marcado
  try { const q = new URLSearchParams(location.search), pl = q.get('plano'); if (pl && /^(anual|mensal)$/.test(pl) && SESSION !== undefined && !setMode.plano) { setMode.plano = 1; q.delete('plano'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); if (!FULL()) setTimeout(() => abrirPlano(pl), 300); } } catch (e) {}
  // 10/12/2026: link do e-mail de lembrete (/?renovar=1) abre a renovação direto
  try { const q = new URLSearchParams(location.search); if (q.get('renovar') && ME.migrar && !setMode.renov) { setMode.renov = 1; q.delete('renovar'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); setTimeout(() => openApoio(false, ME.migrar), 300); } } catch (e) {}
}

// 11/12/2026 (André): sem botões no topo do visitante; "Entrar" fica no rodapé.
document.addEventListener('click', (e) => { if (e.target.closest('[data-entrar]')) { e.preventDefault(); $('entrar').click(); } });
// 11/12/2026 (André): sem a faixa "abra no Safari ou no Chrome" na entrada. Dentro do Instagram/Facebook, o aviso aparece só na hora do cadastro.
if (IN_APP) document.querySelectorAll('[data-inapp]').forEach((p) => { p.hidden = false; });

// ---------- início ----------
// Mostra na hora o último estado de login salvo neste aparelho, enquanto confere com o servidor.
let CACHED_CAT = false;
let READY_OK; const READY = new Promise((r) => (READY_OK = r));
(() => {
  let hasToken = false;
  try { for (let i = 0; i < localStorage.length; i++) if (/^sb-.*-auth-token$/.test(localStorage.key(i))) hasToken = true; } catch (e) {}
  const me = hasToken ? LS.get('fdc:me', null) : null;
  if (!me || !me.loggedIn) return;
  ME = me; SESSION = { access_token: '', user: { id: null, email: me.email } };
  // Cópia do catálogo guardada no aparelho: só serve se já tiver todos os campos atuais (25, com o aviso de conteúdo pesado);
  // cópia antiga é descartada e o catálogo vem do servidor (10/12/2026).
  if (FULL()) { const cat = LS.get('fdc:cat', null); if (Array.isArray(cat) && cat.length && !(Array.isArray(cat[0]) && cat[0].length >= 25)) { try { localStorage.removeItem('fdc:cat'); } catch (e) {} } else if (Array.isArray(cat) && cat.length) { D = cat; CACHED_CAT = true; try { initFilters(); } catch (e) {} } }
})();
(async () => {
  setMode();
  loadFavs();
  try { await initSupabase(); } catch (e) { READY_OK(); return; }
  await googleReturn();
  await refreshMe(); READY_OK(); chLoad();
  track('visita'); if (SESSION && SESSION.access_token) track('ativo');
  // Voltou do Google e tinha marcado "Quero receber novidades": grava na conta (como no link por e-mail).
  { const mk = LS.get('fdc:mkt', null); if (mk) { LS.set('fdc:mkt', null); if (SESSION && Date.now() - mk < 3600e3) { try { await sb.auth.updateUser({ data: { marketing: true, marketing_at: new Date().toISOString() } }); } catch (e) {} } } }
  const qs = new URLSearchParams(location.search);
  await claimGuard();
  if (!SESSION && LS.get('fdc:claim', null)) { const back = qs.get('assinatura') === 'ok'; claimPurchase.id = qs.get('preapproval_id') || ''; if (back) history.replaceState(null, '', '/'); await claimPurchase(back); }
  else if (qs.get('assinatura') === 'ok') {
    const qsId = qs.get('preapproval_id') || '';
    history.replaceState(null, '', '/');
    $('okMsg').hidden = false;
    // O aviso do Mercado Pago pode levar alguns segundos: confere de novo.
    for (let i = 0; i < 6 && !FULL(); i++) { await new Promise((r) => setTimeout(r, 4000)); await refreshMe(); }
    if (FULL()) { $('okMsg').textContent = '🎉 Assinatura ativa! O acervo completo já está liberado.'; LS.set('fdc:checkout', null); }
    else await voltaCheckout(qsId);
  }
  const after = SESSION ? LS.get('filmes-apos-login', '') : '';
  if (after) LS.set('filmes-apos-login', '');
  if (after === 'assinar' && !FULL()) openApoio();
  if (after === 'chat') openChat();
  // Voltou do link do e-mail com a trilha respondida: revela o ingresso (o servidor nunca gasta duas vezes).
  const tp = LS.get('fdc:trilha', null);
  if (SESSION && tp && TRV(tp.a) && Date.now() - (tp.at || 0) < 7 * 864e5) { TR = { i: 6, ph: 'load', a: trParse(tp.a), pv: tp.pv || null }; openD(dTrilha); trSubmit(); }
})();
