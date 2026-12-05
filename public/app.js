import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// ---------- utilidades ----------
if (location.hostname.endsWith('.pages.dev')) location.replace('https://filmesforadacaixa.com.br' + location.pathname + location.search + location.hash);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const LS = {
  get(k, def) { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};

// ---------- estado ----------
let D = [];                 // acervo (só chega para assinantes)
let ME = { loggedIn: false, active: false, admin: false };
let SESSION = null;
let MK = LS.get('filmes-marcas', {}) || {};        // avaliações {titulo: 'bom'|'ruim'}
let SV = new Set(LS.get('filmes-lista', []));      // minha lista (títulos)
let SVD = LS.get('filmes-lista-dados', {}) || {};  // dados dos filmes salvos no modo grátis
let FAV = new Set();                               // favoritos do dono
let tab = 'all';
const KEEP = new Set();
const FULL = () => ME.admin || ME.active;

// ---------- Supabase ----------
let sb = null;
async function initSupabase() {
  const cfg = await fetch('/api/config').then((r) => r.json());
  CH.on = cfg.chat !== false; $('chatFab').hidden = !CH.on;
  sb = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const { data } = await sb.auth.getSession();
  SESSION = data.session;
  sb.auth.onAuthStateChange((_ev, session) => {
    const changed = (session && session.user && session.user.id) !== (SESSION && SESSION.user && SESSION.user.id);
    SESSION = session;
    if (changed) refreshMe();
  });
}
const authHeaders = () => (SESSION && SESSION.access_token ? { authorization: `Bearer ${SESSION.access_token}` } : {});
const api = (path, opts = {}) => fetch(path, { ...opts, headers: { 'content-type': 'application/json', ...authHeaders(), ...(opts.headers || {}) } });

async function refreshMe() {
  let failed = false;
  try { ME = SESSION ? await api('/api/me').then((r) => r.json()) : { loggedIn: false }; } catch (e) { failed = true; ME = LS.get('fdc:me', null) || { loggedIn: false }; }
  if (!failed) { if (ME.loggedIn) LS.set('fdc:me', ME); else { try { localStorage.removeItem('fdc:me'); } catch (e) {} } }
  if (FULL() && (!D.length || CACHED_CAT)) {
    try { const r = await api('/api/catalog'); if (r.ok) { D = await r.json(); CACHED_CAT = false; initFilters(); LS.set('fdc:cat', D); } } catch (e) {}
  }
  if (!FULL() && !failed && D.length) { D = []; try { localStorage.removeItem('fdc:cat'); } catch (e) {} }
  if (ME.loggedIn) await loadUserState();
  setMode();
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
let BS = {}; // bastidores: {titulo: texto}
async function loadBast() { try { BS = await fetch('/bastidores.json').then((r) => r.json()); render(); showPick(); } catch (e) {} }
const bastHTML = (t) => `<div class="bst" hidden><b>🎬 Bastidores</b>${esc(BS[t])}</div>`;
async function loadFavs() {
  try { const L = await fetch('/api/favs').then((r) => r.json()); FAV = new Set(Array.isArray(L) ? L : []); } catch (e) {}
  render();
}
let favT = null;
function pushFavs() {
  clearTimeout(favT);
  favT = setTimeout(() => api('/api/favs', { method: 'POST', body: JSON.stringify([...FAV]) }).catch(() => {}), 500);
}

// ---------- catálogo: filtros ----------
const list = $('list'), q = $('q'), selP = $('pais'), selA = $('ano'), selG = $('grp'), selV = $('vis'), selGe = $('gen'), selN = $('nota'), selC = $('cont'), selDu = $('dur'), selS = $('sent');
const CONT = { 'EUA': 'América do Norte', 'Canadá': 'América do Norte', 'México': 'América do Norte', 'Brasil': 'América do Sul', 'Argentina': 'América do Sul', 'Chile': 'América do Sul', 'Uruguai': 'América do Sul', 'Paraguai': 'América do Sul', 'Colômbia': 'América do Sul', 'Peru': 'América do Sul', 'Japão': 'Ásia', 'Coreia do Sul': 'Ásia', 'Hong Kong': 'Ásia', 'China': 'Ásia', 'Índia': 'Ásia', 'Taiwan': 'Ásia', 'Tailândia': 'Ásia', 'Irã': 'Ásia', 'Austrália': 'Oceania', 'Israel': 'Ásia', 'Nova Zelândia': 'Oceania' };
const ctry = (d) => d[5].split(', ');
const conts = (d) => [...new Set(ctry(d).filter((c) => c !== 'Não identificado').map((c) => CONT[c] || 'Europa'))];
const gens = (d) => (d[8] === 'Indefinido' ? [] : d[8].split(', '));
const dec = (y) => (y ? Math.floor(y / 10) * 10 : null);
const durOk = (d, v) => { const m = d[11]; if (!v) return true; if (v === 's') return m == null; if (m == null) return false; if (v === 'c') return m <= 40; if (v === '90') return m > 40 && m <= 90; if (v === '120') return m > 90 && m <= 120; return m > 120; };
const st = (d) => MK[d[0]] || '';
const base = (t) => t.replace(/\s*\([^()]*\)\s*$/, '').trim();
const sameT = (a, b) => norm(a).replace(/[^a-z0-9]/g, '') === norm(b).replace(/[^a-z0-9]/g, '');
const disp = (d) => { const b = base(d[0]), o = d[10] || ''; const parts = [d[4] || '', o && !sameT(b, o) ? o : ''].filter(Boolean); return b + (parts.length ? ' (' + parts.join(' · ') + ')' : ''); };
const qname = (t) => { const m = t.match(/\(([^)]*?),\s*\d{4}\)$/); return (m && !/^\d/.test(m[1]) ? m[1] : t.replace(/\s*\(.*\)\s*$/, '')).trim(); };
const durTxt = (d) => { const m = d[11]; if (m == null) return 'Série'; const h = Math.floor(m / 60), mm = m % 60; return h ? h + 'h' + (mm ? ' ' + String(mm).padStart(2, '0') + 'min' : '') : mm + ' min'; };
const meta = (d) => [d[5] === 'Não identificado' ? '' : d[5], d[8] === 'Indefinido' ? '' : d[8], durTxt(d), d[9] != null ? 'IMDb ' + d[9].toFixed(1).replace('.', ',') : ''].filter(Boolean).join(' · ');
const watchUrl = (d) => 'https://www.google.com/search?hl=pt-BR&gl=br&q=' + encodeURIComponent(qname(d[0]) + (d[4] ? ' ' + d[4] : '') + ' filme onde assistir');

const NC = (n) => (ME.admin ? ' (' + n + ')' : ''); // contagens só para o dono
function initFilters() {
  { const cnt = {}; D.forEach((d) => conts(d).forEach((c) => (cnt[c] = (cnt[c] || 0) + 1)));
    selC.innerHTML = '<option value="">Todos os continentes</option>' + ['América do Norte', 'América do Sul', 'Europa', 'Ásia', 'Oceania'].filter((k) => cnt[k]).map((k) => `<option value="${k}">${k}${NC(cnt[k])}</option>`).join(''); }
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
  { const L = { '': 'Todas as durações', c: 'Curtas (até 40 min)', '90': 'Até 1h30', '120': 'De 1h30 a 2h', '121': 'Mais de 2h', s: 'Séries' };
    for (const o of selDu.options) o.textContent = L[o.value] + NC(D.filter((d) => durOk(d, o.value)).length); }
}

function ok(d, t) {
  const v = selV.value, x = st(d);
  if (v === 'fav') { if (!FAV.has(d[0])) return false; }
  if (tab === 'aval' && !x && !KEEP.has(d[0])) return false;
  if (tab === 'fav' && !FAV.has(d[0])) return false;
  if (tab === 'lista' && !SV.has(d[0]) && !KEEP.has(d[0])) return false;
  if (selGe.value && !gens(d).includes(selGe.value)) return false;
  if (!durOk(d, selDu.value)) return false;
  if (selS.value && !(d[12] || '').includes(selS.value)) return false;
  if (selC.value && !conts(d).includes(selC.value)) return false;
  const nv = selN.value, r = d[9];
  if (nv === 'none' && r != null) return false;
  if (nv && nv !== 'none') { if (r == null) return false; const lim = +nv; if (lim > 0 ? r < lim : r >= -lim) return false; }
  if (v === 'nao' && x) return false;
  if ((v === 'bom' || v === 'ruim') && x !== v) return false;
  if (t && !norm(d[0] + ' ' + (d[10] || '') + ' ' + d[7]).includes(t)) return false;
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

function item(d) {
  const x = st(d), k = esc(d[0]), fav = FAV.has(d[0]), admin = ME.admin;
  return `<li class="${x}">${filmArt(d[0], d[12], d[4])}<div class="t">${esc(disp(d))}${fav ? `<span class="fvb" title="Favorito do FDC">${STAR(13)} Favorito do FDC</span>` : ''}${x ? `<span class="st ${x}">${LBL[x]}</span>` : ''}</div>${d[7] ? `<div class="sy">${esc(d[7])}</div>` : ''}<div class="m">${esc(meta(d))}</div><div class="acts" data-t="${k}"><button type="button" class="ico${admin && fav ? ' isfav' : ''}" data-v="bom" aria-pressed="${x === 'bom'}" aria-label="${admin ? 'Bom (toque de novo para recomendar)' : 'Bom'}">${admin && fav ? STAR(20) : THUMB}</button><button type="button" class="ico" data-v="ruim" aria-pressed="${x === 'ruim'}" aria-label="Ruim">${THUMB.replace('aria-hidden="true"', 'aria-hidden="true" style="transform:scaleY(-1)"')}</button><button type="button" class="save" data-v="salvar" aria-pressed="${SV.has(d[0])}" aria-label="${SV.has(d[0]) ? 'Salvo na lista. Tocar para remover' : 'Salvar na lista'}">${SV.has(d[0]) ? TICK : 'Salvar'}</button><i class="brk"></i>${BS[d[0]] ? '<button type="button" class="bsb" data-v="bast" aria-expanded="false">🎬 Bastidores</button>' : ''}<a class="watch" href="${watchUrl(d)}" data-onde="${esc(d[0])}" target="_blank" rel="noopener">Onde assistir</a></div>${BS[d[0]] ? bastHTML(d[0]) : ''}</li>`;
}

function stats() {
  if (!FULL()) { $('stats').innerHTML = ''; return; }
  const n = D.filter((d) => st(d)).length, fv = D.filter((d) => FAV.has(d[0])).length;
  $('stats').innerHTML = `<button type="button" class="stat tab" data-tab="all" aria-pressed="${tab === 'all'}"><b>${ME.admin ? D.length : 'Todos'}</b><span>${ME.admin ? 'títulos' : 'os filmes'}</span></button><button type="button" class="stat tab" data-tab="aval" aria-pressed="${tab === 'aval'}"><b>${n}</b><span>avaliados</span></button><button type="button" class="stat tab" data-tab="lista" aria-pressed="${tab === 'lista'}"><b>${D.filter((d) => SV.has(d[0])).length}</b><span>minha lista</span></button>`;
}

function render() {
  stats(); showClr();
  if (!FULL()) { list.innerHTML = ''; return; }
  const t = norm(q.value.trim());
  const rows = D.filter((d) => ok(d, t)).sort((x, y) => x[0].localeCompare(y[0], 'pt', { sensitivity: 'base', numeric: true }));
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
  for (const [name, rs] of groups) { if (!rs.length) continue; html += (name ? `<h2>${esc(name)}${ME.admin ? ` <span class="note">· ${rs.length}</span>` : ''}</h2>` : '') + `<ul style="margin-top:${name ? 0 : 14}px">` + rs.map(item).join('') + '</ul>'; }
  list.innerHTML = rows.length ? html : tab === 'lista' && !SV.size ? '<p class="empty">Sua lista está vazia. Toque em Salvar num filme para guardá-lo aqui.</p>' : tab === 'aval' && !nv ? '<p class="empty">Você ainda não avaliou nenhum filme.</p>' : '<p class="empty">Nenhum título com esses filtros. <button type="button" class="clr2" data-clear>Limpar filtros</button></p>';
}

function rate(t, v) {
  KEEP.add(t);
  const nx = MK[t] === v ? '' : v;
  if (nx) MK[t] = nx; else delete MK[t];
  if (nx !== 'bom' && FAV.has(t) && ME.admin) { FAV.delete(t); pushFavs(); }
  pushState(); render();
}
function toggleSave(t, row) {
  if (SV.has(t)) { SV.delete(t); delete SVD[t]; } else { SV.add(t); if (row && !FULL()) SVD[t] = row; }
  pushState();
}
list.addEventListener('click', (e) => {
  const b = e.target.closest('.acts button'); if (!b) return;
  const t = b.parentElement.dataset.t, v = b.dataset.v;
  if (v === 'bast') { const box = b.closest('li').querySelector('.bst'); const open = box.hidden; box.hidden = !open; b.setAttribute('aria-expanded', open); return; }
  if (v === 'salvar') { KEEP.add(t); toggleSave(t); render(); return; }
  if (ME.admin && v === 'bom' && MK[t] === 'bom' && !FAV.has(t)) { FAV.add(t); pushFavs(); render(); return; }
  rate(t, v);
});
$('stats').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (!b) return; tab = b.dataset.tab; KEEP.clear(); render(); });
const FILT = [selS, selP, selA, selV, selGe, selN, selC, selDu];
function showClr() { $('clr').hidden = !(q.value.trim() || FILT.some((x) => x.value)); }
function clearFilters() { q.value = ''; FILT.forEach((x) => { x.value = ''; }); render(); }
q.addEventListener('input', render);
[selS, selP, selA, selG, selV, selGe, selN, selC, selDu].forEach((x) => x.addEventListener('change', render));
$('clr').addEventListener('click', clearFilters);
list.addEventListener('click', (e) => { if (e.target.closest('[data-clear]')) clearFilters(); });
// botão de voltar ao topo
const topB = $('totop');
addEventListener('scroll', () => { const on = scrollY > 700; if (on && topB.hidden) { topB.hidden = false; requestAnimationFrame(() => topB.classList.add('on')); } else if (!on && !topB.hidden) { topB.classList.remove('on'); topB.hidden = true; } }, { passive: true });
topB.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));

// ---------- sorteio ----------
const pickEl = $('pick'), rollB = $('roll'), quotaEl = $('quota');
let PICK = LS.get('fdc:pick', null); // último sorteio fica até fechar ou sortear de novo
const CR = () => (ME && ME.credits) || 0;
const pl = (n, a, b) => (n === 1 ? a : b);
const left = () => ((ME && ME.welcome) || 0) + (ME && ME.monthly ? 1 : 0) + CR();
function showQuota() {
  if (FULL()) { quotaEl.hidden = !ME.active || ME.admin; rollB.disabled = false;
    if (ME.active && !ME.admin && ME.until) quotaEl.innerHTML = `⭐ Assinante do acervo completo até <b>${new Date(ME.until).toLocaleDateString('pt-BR')}</b>`;
    return; }
  quotaEl.hidden = false; rollB.disabled = false;
  if (!SESSION) { quotaEl.innerHTML = '<button type="button" class="lnk" data-login>Entre com seu e-mail</button> e ganhe <b>3 indicações de boas-vindas!</b>'; return; }
  const w = ME.welcome || 0, m = ME.monthly ? 1 : 0, c = CR(), parts = [];
  const wd = w && ME.welcome_until ? new Date(ME.welcome_until).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';
  if (w) parts.push(`<b>${w}</b> ${pl(w, 'indicação grátis', 'indicações grátis')} de boas-vindas${wd ? ' (até ' + wd + ')' : ''}`);
  if (m) parts.push('<b>1</b> indicação grátis do mês');
  if (c) parts.push(`<b>${c}</b> ${pl(c, 'indicação comprada', 'indicações compradas')}`);
  const tot = w + m + c;
  const wu = wd && parts.length === 1 ? ` <span class="wu">Válidas até ${wd}</span>` : '';
  const buy = '<button type="button" class="buyb" data-buy><span aria-hidden="true">🎟️</span> Comprar mais indicações <span class="pr">R$ 2,99 cada</span></button><span class="orsub">ou assine <span class="dirb">abaixo</span><span class="dirl">ao lado</span> para sorteios ilimitados</span>';
  let head;
  if (!tot) head = 'Suas indicações acabaram. Uma nova indicação grátis chega no dia&nbsp;1º.';
  else if (parts.length === 1 && w) head = `Você tem <b>${w} ${pl(w, 'indicação grátis', 'indicações grátis')} de boas-vindas!</b>`;
  else head = 'Você tem ' + parts.join(' + ') + (parts.length > 1 ? ` = <b>${tot}</b> no total` : '');
  quotaEl.innerHTML = head + wu + '<br>' + buy;
}
quotaEl.addEventListener('click', (e) => { if (e.target.closest('[data-buy]')) openGiros(); if (e.target.closest('[data-login]')) askLogin('girar'); });
async function roll() {
  if (SESSION && !SESSION.access_token) await READY; // ainda confirmando o login salvo
  if (!FULL()) {
    if (!SESSION) { askLogin('girar'); return; }
    if (left() <= 0) { openGiros(); return; }
  }
  rollB.disabled = true;
  try {
    let d;
    if (FULL() && D.length) { const pool = D.filter((x) => st(x) !== 'ruim' && (!PICK || x[0] !== PICK[0])); d = pool[Math.floor(Math.random() * pool.length)]; }
    else {
      const r = await api('/api/roll?skip=' + encodeURIComponent(PICK ? PICK[0] : ''), { method: 'POST' }); const j = await r.json();
      ME.welcome = j.welcome; ME.welcome_until = j.welcome_until; ME.monthly = j.monthly; ME.credits = j.credits;
      if (!r.ok) { rollB.disabled = false; showQuota(); openGiros(); return; }
      d = j.film;
    }
    PICK = d;
    rollB.classList.remove('spin'); void rollB.offsetWidth; rollB.classList.add('spin');
    showPick();
  } catch (e) {}
  rollB.disabled = false; showQuota();
}
// ---------- arte própria de cada filme ----------
// Uma faixa gerada a partir do que sabemos do filme (sem imagem de terceiros):
// cada sentimento vira um desenho e uma cor; a época muda a textura; o ano vira um selo.
const MOODS = {
  R: ['#d8323f', 'Roer as unhas'], N: ['#6a46b8', 'Não dormir'], C: ['#14918c', 'Nó na cabeça'], A: ['#e0607e', 'Ver abraçado'],
  I: ['#d99a12', 'Sair inspirado'], B: ['#5fa32a', 'Bizarro'], E: ['#3d68d8', 'Sem entender (e amar)'], T: ['#e46b12', 'Reviravoltas'],
};
const hsh = (t) => { let h = 2166136261; for (const ch of String(t)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const f1 = (n) => Math.round(n * 10) / 10;
const W = 320, H = 72;
const MOTIF = {
  R: (r, cx, cy, s, k) => { // batimento acelerado
    const y = cy + 4; let p = `M-4 ${y}`, x = 0; const beats = [cx - s * 1.6, cx, cx + s * 1.3].map(f1);
    for (const b of beats) { p += ` L${f1(b - 14)} ${y} L${f1(b - 8)} ${f1(y - 5)} L${f1(b - 4)} ${y} L${b} ${f1(y - 26 * k)} L${f1(b + 5)} ${f1(y + 14 * k)} L${f1(b + 10)} ${y}`; x = b; }
    return `<path d="${p} L${W + 4} ${y}" class="ln" stroke-width="${f1(1.8 * k)}"/>`;
  },
  N: (r, cx, cy, s) => { // lua e estrelas
    const R = s * .42; let o = `<path d="M${f1(cx)} ${f1(cy - R)} A${f1(R)} ${f1(R)} 0 1 0 ${f1(cx)} ${f1(cy + R)} A${f1(R * .74)} ${f1(R)} 0 1 1 ${f1(cx)} ${f1(cy - R)}Z" class="fl"/>`;
    for (let i = 0; i < 9; i++) { const x = f1(r() * W), y = f1(6 + r() * (H - 12)), z = f1(1 + r() * 2.4);
      o += `<path d="M${x} ${f1(y - z * 1.6)}L${f1(x + z * .4)} ${f1(y - z * .4)}L${f1(x + z * 1.6)} ${y}L${f1(x + z * .4)} ${f1(y + z * .4)}L${x} ${f1(y + z * 1.6)}L${f1(x - z * .4)} ${f1(y + z * .4)}L${f1(x - z * 1.6)} ${y}L${f1(x - z * .4)} ${f1(y - z * .4)}Z" class="fl" opacity="${f1(.35 + r() * .5)}"/>`; }
    return o;
  },
  C: (r, cx, cy, s, k) => { // nó (curva de Lissajous)
    const [a, b] = [[3, 2], [5, 4], [3, 4], [5, 2]][Math.floor(r() * 4)], d = r() * Math.PI; let p = '';
    for (let i = 0; i <= 160; i++) { const t = i / 160 * Math.PI * 2; p += (i ? 'L' : 'M') + f1(cx + s * .62 * Math.sin(a * t + d)) + ' ' + f1(cy + s * .4 * Math.sin(b * t)); }
    return `<path d="${p}Z" class="ln" stroke-width="${f1(1.4 * k)}"/>`;
  },
  A: (r, cx, cy, s) => { const R = s * .34, dx = R * .62; // dois círculos que se abraçam
    return `<circle cx="${f1(cx - dx)}" cy="${f1(cy)}" r="${f1(R)}" class="fl" opacity=".35"/><circle cx="${f1(cx - dx)}" cy="${f1(cy)}" r="${f1(R)}" class="ln"/><circle cx="${f1(cx + dx)}" cy="${f1(cy)}" r="${f1(R)}" class="ln"/>`; },
  I: (r, cx, cy, s, k) => { // sol nascendo
    const by = H + 2, R = s * .3, n = 11; let o = `<circle cx="${f1(cx)}" cy="${by}" r="${f1(R)}" class="fl"/>`;
    for (let i = 0; i < n; i++) { const a = Math.PI + (i + .5) / n * Math.PI, r1 = R + 6, r2 = R + s * (.5 + (i % 2) * .22) * k;
      o += `<path d="M${f1(cx + r1 * Math.cos(a))} ${f1(by + r1 * Math.sin(a))}L${f1(cx + r2 * Math.cos(a))} ${f1(by + r2 * Math.sin(a))}" class="ln"/>`; }
    return o;
  },
  B: (r, cx, cy, s) => { const w = s * .62, h = s * .36, R = h * .78; // olho
    return `<path d="M${f1(cx - w)} ${f1(cy)}Q${f1(cx)} ${f1(cy - h * 2)} ${f1(cx + w)} ${f1(cy)}Q${f1(cx)} ${f1(cy + h * 2)} ${f1(cx - w)} ${f1(cy)}Z" class="ln"/><circle cx="${f1(cx + (r() - .5) * w * .5)}" cy="${f1(cy)}" r="${f1(R)}" class="fl"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(R * .38)}" class="bg"/>`; },
  E: (r, cx, cy, s, k) => { let o = '', z = s * .78, a = r() * 20; // espiral de quadrados
    for (let i = 0; i < 6; i++) { o += `<rect x="${f1(cx - z / 2)}" y="${f1(cy - z / 2)}" width="${f1(z)}" height="${f1(z)}" transform="rotate(${f1(a)} ${f1(cx)} ${f1(cy)})" class="ln" opacity="${f1(1 - i * .12)}"/>`; z *= .78; a += 15; }
    return o;
  },
  T: (r, cx, cy, s, k) => { const x0 = cx - s * .9, x1 = cx + s * .9, y = cy + s * .18, L = s * .3; // seta que dá uma volta
    return `<path d="M${f1(x0)} ${f1(y)}C${f1(cx - s * .1)} ${f1(y)} ${f1(cx + L)} ${f1(cy - L * 1.4)} ${f1(cx)} ${f1(cy - L * 1.4)}C${f1(cx - L)} ${f1(cy - L * 1.4)} ${f1(cx - L * .6)} ${f1(y + 4)} ${f1(cx + s * .2)} ${f1(y)}L${f1(x1)} ${f1(y - 10)}" class="ln" stroke-width="${f1(1.8 * k)}"/><path d="M${f1(x1 - 9)} ${f1(y - 13)}L${f1(x1)} ${f1(y - 10)}L${f1(x1 - 6)} ${f1(y - 3)}" class="ln" stroke-width="${f1(1.8 * k)}"/>`; },
};
const ART = new Map();
function filmArt(t, moods, y) {
  const key = t + '|' + moods; if (ART.has(key)) return ART.get(key);
  const r = rng(hsh(t)); let ms = [...(moods || '')].filter((c) => MOODS[c]);
  if (!ms.length) ms = ['CBETNRIA'[hsh(t) % 8]];
  const c1 = MOODS[ms[0]][0], c2 = MOODS[ms[1] || ms[0]][0];
  let g = '';
  if (y && y < 1970) for (let i = 0; i < 70; i++) g += `<circle cx="${f1(r() * W)}" cy="${f1(r() * H)}" r="${f1(.4 + r() * .8)}" class="gr"/>`; // grão de película antiga
  else if (y && y < 2000) for (let i = 4; i < H; i += 6) g += `<path d="M0 ${i}H${W}" class="sc"/>`; // linhas de VHS
  // o primeiro sentimento é o desenho grande; os outros, menores, em volta
  const spots = [[205 + r() * 50, 36, 64, 1], [88 + r() * 40, 34, 40, .8], [292 - r() * 14, 22, 30, .7]];
  const body = ms.slice(0, 3).map((m, i) => `<g style="--c:var(--c${i + 1})" opacity="${i ? .8 : 1}">${MOTIF[m](r, spots[i][0], spots[i][1], spots[i][2], spots[i][3])}</g>`).join('');
  const lab = ms.slice(0, 2).map((m) => MOODS[m][1]).join(' · ');
  const yr = y ? '’' + String(y).slice(2) : '';
  const html = `<div class="fa" style="--c1:${c1};--c2:${c2};--c3:${MOODS[ms[2] || ms[0]][0]}" title="${esc(ms.map((m) => MOODS[m][1]).join(', '))}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${g}${body}</svg><span class="fl8">${esc(lab)}</span>${yr ? `<span class="fyr">${yr}</span>` : ''}</div>`;
  ART.set(key, html); return html;
}
function showPick() {
  LS.set('fdc:pick', PICK);
  const d = PICK; if (!d) { pickEl.hidden = true; return; }
  pickEl.innerHTML = `${filmArt(d[0], d[12], d[4])}<button type="button" class="x" aria-label="Fechar">×</button><p class="k">Hoje você vai assistir…</p>${FAV.has(d[0]) ? `<span class="fvb">${STAR(13)} Favorito do FDC</span>` : ''}<h3>${esc(disp(d))}</h3>${d[7] ? `<p class="sy">${esc(d[7])}</p>` : ''}<p class="m">${esc(meta(d))}</p><div class="row"><button type="button" class="sv" aria-pressed="${SV.has(d[0])}">${SV.has(d[0]) ? 'Salvo na lista' : 'Salvar na lista'}</button><a class="go" href="${watchUrl(d)}" data-onde="${esc(d[0])}" target="_blank" rel="noopener">Onde assistir</a>${BS[d[0]] ? '<button type="button" class="bs" aria-expanded="false">🎬 Bastidores</button>' : ''}</div>${BS[d[0]] ? bastHTML(d[0]) : ''}`;
  pickEl.hidden = false;
}
showPick();
pickEl.addEventListener('click', (e) => {
  if (e.target.closest('.x')) { PICK = null; showPick(); return; }
  const bb = e.target.closest('.bs'); if (bb) { const box = pickEl.querySelector('.bst'); const open = box.hidden; box.hidden = !open; bb.setAttribute('aria-expanded', open); return; }
  if (e.target.closest('.sv') && PICK) { toggleSave(PICK[0], PICK); showPick(); showSaved(); render(); }
});
rollB.addEventListener('click', roll);

// Lista salva no modo grátis
const savedEl = $('saved');
function showSaved() {
  if (FULL()) { savedEl.hidden = true; return; }
  const L = [...SV].map((t) => SVD[t]).filter(Boolean);
  savedEl.hidden = !L.length; if (!L.length) return;
  savedEl.innerHTML = '<h4>Seus filmes salvos</h4><ul>' + L.map((d) => `<li><span>${esc(disp(d))}</span><span><a href="${watchUrl(d)}" data-onde="${esc(d[0])}" target="_blank" rel="noopener">Onde assistir</a><button type="button" data-rm="${esc(d[0])}" aria-label="Remover">×</button></span></li>`).join('') + '</ul>';
}
savedEl.addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (!b) return; toggleSave(b.dataset.rm); showSaved(); showPick(); });

// ---------- conta, login e assinatura ----------
const dLogin = $('dLogin'), dApoio = $('dApoio');
const openD = (d) => { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } };
document.querySelectorAll('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

let afterLogin = null;
function askLogin(then) { afterLogin = then || null; $('lgMsg').textContent = '';
  $('lgTx').innerHTML = then === 'chat' ? 'Entre com seu e-mail para usar o chat de indicações personalizadas. Enviamos um link de acesso, sem senha.' : then === 'girar' ? 'Entre com seu e-mail e ganhe <b>3 indicações de boas-vindas</b>. Depois, você tem <b>1 indicação grátis por mês</b>. Enviamos um link de acesso, sem senha.' : 'Digite seu e-mail. Enviamos um link de acesso, sem senha.'; openD(dLogin); setTimeout(() => $('lgEmail').focus(), 50); }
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

async function subscribe() {
  if (!SESSION) { askLogin('assinar'); return; }
  const btn = $('subBtn'), msg = $('subMsg');
  btn.classList.add('busy'); msg.textContent = 'Abrindo o Mercado Pago…';
  try {
    const r = await api('/api/subscribe', { method: 'POST' }); const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (_) {}
    if (j.url) { location.href = j.url; return; }
    msg.textContent = 'Não consegui abrir o pagamento agora. Tente de novo em instantes. (código ' + r.status + (j.msg ? ': ' + j.msg : j.error ? ': ' + j.error : '') + ')';
  } catch (e) { msg.textContent = 'Não consegui abrir o pagamento agora. Tente de novo em instantes. (' + String(e && e.message || e).slice(0, 120) + ')'; }
  btn.classList.remove('busy');
}
$('subBtn').addEventListener('click', subscribe);
$('apoiar').addEventListener('click', () => { $('subMsg').textContent = ''; openD(dApoio); });
$('entrar').addEventListener('click', async () => {
  if (SESSION) { try { localStorage.removeItem('fdc:me'); localStorage.removeItem('fdc:cat'); localStorage.removeItem('fdc:chat'); } catch (e) {} CHM = []; CH = { chat: null, on: true }; await sb.auth.signOut(); SESSION = null; D = []; ME = { loggedIn: false }; tab = 'all'; setMode(); return; }
  askLogin();
});

// ---------- compra de giros no Pix ----------
const dGiros = $('dGiros'), GP = 2.99, SUBP = 9.99, GMAX = 10;
const brl = (v) => 'R$\u00a0' + v.toFixed(2).replace('.', ',');
let gN = 1, gTimer = null;
function gDraw() {
  $('gQty').textContent = gN; $('gUn').textContent = pl(gN, 'indicação', 'indicações'); $('gTot').textContent = brl(gN * GP);
  $('gMinus').disabled = gN <= 1; $('gPlus').disabled = gN >= GMAX;
  const tot = gN * GP, w = $('gWarn');
  w.hidden = gN < 3;
  if (gN >= 3) $('gWarnTx').innerHTML = tot < SUBP
    ? `${gN} indicações custam <b>${brl(tot)}</b>. Por apenas <b>${brl(SUBP - tot)}</b> a mais, você assina por um mês e sorteia <b>quantas indicações quiser</b>, com acesso a <b>todo o catálogo</b>. Vale muito mais a pena!`
    : `${gN} indicações custam <b>${brl(tot)}</b>, mais que a assinatura de <b>${brl(SUBP)}</b>, que libera <b>indicações ilimitadas</b> e <b>todo o catálogo</b> por um mês. Vale muito mais a pena!`;
}
function openGiros() {
  clearInterval(gTimer); gN = 1; gDraw();
  $('gStep1').hidden = false; $('gStep2').hidden = true; $('gMsg').textContent = ''; $('gPay').disabled = false;
  openD(dGiros);
}
$('gMinus').addEventListener('click', () => { if (gN > 1) { gN--; gDraw(); } });
$('gPlus').addEventListener('click', () => { if (gN < GMAX) { gN++; gDraw(); } });
$('gSub').addEventListener('click', () => { dGiros.close(); $('subMsg').textContent = ''; openD(dApoio); });
$('gCopy').addEventListener('click', async () => {
  const b = $('gCopy');
  try { await navigator.clipboard.writeText($('gCode').value); } catch (e) { $('gCode').select(); }
  b.textContent = 'Código copiado!'; setTimeout(() => (b.textContent = 'Copiar código Pix'), 2500);
});
dGiros.addEventListener('close', () => clearInterval(gTimer));
// Gera um Pix (indicações ou pacote do chat) e acompanha até ser pago.
async function startPix(body, onPaid) {
  const msg = $('gMsg'); msg.textContent = 'Gerando o Pix…';
  const r = await api('/api/giros', { method: 'POST', body: JSON.stringify(body) }); const j = await r.json();
  if (!r.ok || !j.qr) throw new Error('pix');
  const what = j.kind === 'chat' ? `${j.qty} créditos do chat` : `${j.qty} ${pl(j.qty, 'indicação', 'indicações')}`;
  $('gStep1').hidden = true; $('gStep2').hidden = false;
  $('gInfo').innerHTML = `<b>${what} · ${brl(j.amount)}</b><br>Pague pelo app do seu banco. O código vale por 30 minutos.`;
  $('gImg').src = 'data:image/png;base64,' + j.img; $('gImg').hidden = !j.img;
  $('gCode').value = j.qr; msg.textContent = '⏳ Aguardando o pagamento…';
  const t0 = Date.now(); clearInterval(gTimer);
  gTimer = setInterval(async () => {
    if (Date.now() - t0 > 31 * 60e3) { clearInterval(gTimer); msg.textContent = 'O código expirou. Feche e gere um novo Pix.'; return; }
    try {
      const st = await api('/api/giros?id=' + j.id).then((x) => x.json());
      if (st.credited) { clearInterval(gTimer); onPaid(st, j); }
      else if (st.status === 'cancelled' || st.status === 'rejected') { clearInterval(gTimer); msg.textContent = 'Este Pix foi cancelado ou expirou. Feche e gere um novo.'; }
    } catch (e) {}
  }, 4000);
}
$('gPay').addEventListener('click', async () => {
  if (!SESSION) { LS.set('filmes-giros-qtd', gN); dGiros.close(); askLogin('giros'); return; }
  $('gPay').disabled = true;
  try {
    await startPix({ qty: gN }, (st, j) => {
      ME.credits = st.credits; showQuota();
      $('gMsg').innerHTML = `✅ Pagamento confirmado! <b>${j.qty} ${pl(j.qty, 'indicação adicionada', 'indicações adicionadas')}</b>. Feche esta janela e toque em Sortear um filme.`;
    });
  } catch (e) { $('gPay').disabled = false; $('gMsg').textContent = 'Não consegui gerar o Pix agora. Tente de novo em instantes.'; }
});


// ---------- card "Onde assistir" ----------
const SVC = {
  'Netflix': ['#e50914', (q) => 'https://www.netflix.com/search?q=' + q],
  'Prime Video': ['#1399ff', (q) => 'https://www.primevideo.com/search/?phrase=' + q],
  'Max': ['#002be7', (q) => 'https://play.max.com/search?q=' + q],
  'Disney+': ['#113ccf', (q) => 'https://www.disneyplus.com/search?q=' + q],
  'Apple TV': ['#111111', (q) => 'https://tv.apple.com/search?term=' + q],
  'Globoplay': ['#fb0234', (q) => 'https://globoplay.globo.com/busca/?q=' + q],
  'MUBI': ['#001489', (q) => 'https://mubi.com/pt/search/films?query=' + q],
  'Paramount+': ['#0064ff', null], 'Telecine': ['#e4002b', null], 'Claro tv+': ['#da291c', null],
  'YouTube': ['#ff0000', (q) => 'https://www.youtube.com/results?search_query=' + q],
  'Google Play': ['#01875f', (q) => 'https://play.google.com/store/search?c=movies&q=' + q],
  'Looke': ['#ff4b00', null], 'Pluto TV': ['#2d2d2d', null], 'Filmicca': ['#222', null],
  'Belas Artes à La Carte': ['#7b1f2a', null], 'Reserva Imovision': ['#333', null], 'Itaú Cultural Play': ['#ec7000', null],
};
const TIPO = { assinatura: 'Incluído na assinatura', aluguel: 'Aluguel', compra: 'Compra', gratis: 'Grátis', anuncios: 'Grátis com anúncios' };
const PAIS = { US: '🇺🇸 Estados Unidos', GB: '🇬🇧 Reino Unido', ES: '🇪🇸 Espanha', PT: '🇵🇹 Portugal', FR: '🇫🇷 França', DE: '🇩🇪 Alemanha', IT: '🇮🇹 Itália', JP: '🇯🇵 Japão', KR: '🇰🇷 Coreia do Sul', MX: '🇲🇽 México', AR: '🇦🇷 Argentina', CA: '🇨🇦 Canadá' };
const dOnde = $('dOnde');
function ondeRows(list, title) {
  return list.map((o) => { const c = SVC[o.s] || ['#5a1a10', null]; const q = encodeURIComponent(qname(title));
    const url = o.u || (c[1] ? c[1](q) : 'https://www.google.com/search?q=' + encodeURIComponent(qname(title) + ' ' + o.s));
    return `<a class="osv" href="${esc(url)}" target="_blank" rel="noopener"><span class="olg" style="background:${c[0]}">${esc(o.s.slice(0, 1))}</span><span class="onm"><b>${esc(o.s)}</b><small>${esc(TIPO[o.t] || o.t || '')}</small></span><span class="oar">Abrir ›</span></a>`; }).join('');
}
async function openOnde(title, href) {
  const d = (D || []).find((x) => x[0] === title) || (PICK && PICK[0] === title ? PICK : null);
  $('oTit').textContent = d ? disp(d) : title;
  $('oBody').innerHTML = '<p class="msg">Carregando…</p>'; $('oGoogle').href = href; openD(dOnde);
  let j = null; try { j = await fetch('/api/onde?t=' + encodeURIComponent(title)).then((r) => r.json()); } catch (e) {}
  const dt = j && j.at ? new Date(j.at + 'T12:00:00').toLocaleDateString('pt-BR') : '';
  let h = '';
  if (j && j.br && j.br.length) h += `<h4>🇧🇷 No Brasil</h4><div class="olist">${ondeRows(j.br, title)}</div>`;
  else if (j && j.at) h += '<p class="onone">Não encontramos este filme em streaming no Brasil na última conferência. Ele pode estar disponível para compra digital ou em mídia física.</p>';
  else h += '<p class="onone">Ainda estamos conferindo onde este filme está disponível. Enquanto isso, a busca abaixo mostra as opções.</p>';
  const ex = j && j.ex ? Object.entries(j.ex).filter(([, v]) => v && v.length) : [];
  if (ex.length) h += `<details class="oex"><summary>🌎 Disponível em outros países (${ex.length})</summary>${ex.map(([k, v]) => `<p class="opa">${esc(PAIS[k] || k)}</p><div class="olist">${ondeRows(v, title)}</div>`).join('')}</details>`;
  if (j && j.nota) h += `<p class="onote">${esc(j.nota)}</p>`;
  if (dt) h += `<p class="odt">Conferido em ${dt}. Os catálogos dos streamings mudam com frequência.</p>`;
  $('oBody').innerHTML = h;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-onde]'); if (!a) return;
  e.preventDefault(); openOnde(a.dataset.onde, a.href);
});
// ---------- chat de indicação personalizada ----------
const dChat = $('dChat'), chLog = $('chLog'), chIn = $('chIn');
const md = (t) => esc(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*/g, '');
let CH = { chat: null, on: true }, CHM = LS.get('fdc:chat', []) || [], CHF = {}, CHQ = false;
const chSay = (role, html, cls = '') => { const el = document.createElement('div'); el.className = 'chm ' + role + (cls ? ' ' + cls : ''); el.innerHTML = html; chLog.append(el); chLog.scrollTop = chLog.scrollHeight; return el; };
const chFilm = (f) => { const el = document.createElement('div'); el.className = 'chf';
  const d = [f.t, '', 0, '', f.y]; const m = [f.c, f.g, f.m ? (f.m >= 60 ? Math.floor(f.m / 60) + 'h' + (f.m % 60 ? String(f.m % 60).padStart(2, '0') + 'min' : '') : f.m + 'min') : '', f.r != null ? 'IMDb ' + String(f.r).replace('.', ',') : ''].filter(Boolean).join(' · ');
  const v = CHF[f.t] || '';
  el.innerHTML = `<b>${esc(f.t)}</b><p>${esc(f.s || '')}</p><small>${esc(m)}</small><a href="${watchUrl(d)}" data-onde="${esc(d[0])}" target="_blank" rel="noopener">▶ Onde assistir</a>`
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
  el.insertAdjacentHTML('afterbegin', filmArt(f.t, f.e, f.y)); el.dataset.t = f.t; chLog.append(el); };
function chDrawLog() { chLog.innerHTML = ''; $('chClr').hidden = !CHM.length; CHM.forEach((m) => { chSay(m.role === 'user' ? 'u' : 'a', m.role === 'user' ? esc(m.content) : md(m.content)); (m.films || []).forEach(chFilm); }); $('chSug').hidden = CHM.length > 0; }
function chDraw() {
  const n = CH.chat;
  $('chBal').textContent = n == null ? '' : n > 0 ? `💬 Você tem ${n} ${pl(n, 'crédito', 'créditos')}` : '🔒 Você não tem créditos disponíveis';
  const buy = n === 0 && CH.on; $('chBuy').hidden = !buy; $('chSug').hidden = CHM.length > 0 || buy; document.querySelector('.chrule').hidden = buy || !CH.on; $('chForm').hidden = buy || !CH.on;
  $('chBuyTx').textContent = CHM.length ? 'Seus créditos acabaram. Escolha um pacote, pago no Pix:' : 'Cada mensagem ao chat usa 1 crédito. Escolha um pacote, pago no Pix:';
  $('chSubB').parentElement.hidden = FULL();
  $('chatFab').innerHTML = '<span aria-hidden="true">💬</span> Pergunte ao FDC' + (n === 0 || !SESSION ? ' <span class="lk" aria-hidden="true">🔒</span>' : '');
}
async function chLoad() {
  if (!SESSION || !SESSION.access_token) { chDraw(); return; }
  try { const j = await api('/api/chat').then((x) => x.json()); if (j && 'chat' in j) { CH = j;
      if (j.feedback) CHF = j.feedback;
      if (Array.isArray(j.history)) { CHM = j.history; LS.set('fdc:chat', CHM.slice(-30)); chDrawLog(); }
      if (j.gift) $('chMsg').innerHTML = '🎁 Presente de assinante: <b>10 créditos</b> liberados para você!'; } } catch (e) {}
  chDraw();
}
async function openChat() {
  if (!SESSION) { askLogin('chat'); return; }
  if (SESSION && !SESSION.access_token) await READY;
  $('chMsg').textContent = ''; chDrawLog(); chDraw(); openD(dChat); await chLoad();
  if (!CH.on) $('chMsg').textContent = 'O chat está em manutenção. Volte daqui a pouco.';
  else if (CH.chat > 0) setTimeout(() => chIn.focus(), 60);
}
$('chatFab').addEventListener('click', openChat);
$('chClr').addEventListener('click', async () => {
  if (!CHM.length) return;
  const b = $('chClr'); if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Toque de novo para apagar'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Apagar histórico'; }, 4000); return; }
  delete b.dataset.sure; b.textContent = 'Apagar histórico';
  await api('/api/chat', { method: 'DELETE' }).catch(() => {});
  CHM = []; CHQ = false; LS.set('fdc:chat', []); chDrawLog(); chDraw(); $('chMsg').textContent = 'Histórico apagado.';
});
$('chSug').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-surp')) { surprise(); return; } chIn.value = b.textContent; chIn.focus(); });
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
  if (step === 0) { $('chSug').hidden = true; $('chMsg').textContent = ''; chSay('u', '🎲 Me surpreenda!'); }
  if (step === SURP.length) {
    const txt = `Me surpreenda! Hoje estou ${ans[0].toLowerCase()}, vou assistir ${ans[1].toLowerCase()}, tenho ${ans[2].toLowerCase()}, quero ${ans[3].toLowerCase()} e, sobre ser pesado: ${ans[4].toLowerCase()}. Escolha o filme ideal para mim.`;
    chIn.value = txt; $('chForm').requestSubmit(); return;
  }
  const [q, opts] = SURP[step];
  chSay('a', `${esc(q)} <small style="opacity:.6">(${step + 1}/${SURP.length})</small>`);
  const box = document.createElement('div'); box.className = 'chq';
  box.innerHTML = opts.map((o) => `<button type="button">${esc(o)}</button>`).join('');
  box.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return;
    box.querySelectorAll('button').forEach((x) => (x.disabled = true)); b.classList.add('on');
    surprise(step + 1, ans.concat(b.textContent)); });
  chLog.append(box); chLog.scrollTop = chLog.scrollHeight;
  if (step === 0) $('chMsg').textContent = 'Responda 5 perguntinhas. Só a indicação final usa 1 crédito.';
}
chIn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('chForm').requestSubmit(); } });
$('chForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const t = chIn.value.trim(); if (!t) return;
  if (!(CH.chat > 0)) { chDraw(); return; }
  CHM.push({ role: 'user', content: t }); chIn.value = ''; $('chSug').hidden = true; chSay('u', esc(t));
  const wait = chSay('a', 'Procurando no catálogo…', 'w'); $('chSend').disabled = true; $('chMsg').textContent = '';
  try {
    const r = await api('/api/chat', { method: 'POST', body: JSON.stringify({ messages: CHM.slice(-8).map(({ role, content }) => ({ role, content })), lastClarify: CHQ }) });
    const j = await r.json().catch(() => ({}));
    wait.remove();
    if ('chat' in j) CH.chat = j.chat;
    if (!r.ok) {
      CHM.pop();
      $('chMsg').textContent = r.status === 402 ? '' : r.status === 429 ? '⏸️ O chat foi pausado por 24 horas por mensagens fora das regras. Volte amanhã para pedir suas indicações.' : 'Não consegui responder agora. Seu crédito não foi descontado; tente de novo.';
      chDrawLog(); chIn.value = t;
    } else {
      CHM.push({ role: 'assistant', content: j.reply || '', films: j.films || [] });
      chSay('a', md(j.reply || '')); (j.films || []).forEach(chFilm);
      CHQ = !!j.clarify; $('chClr').hidden = false;
      CHM = CHM.slice(-60); LS.set('fdc:chat', CHM.slice(-30));
      if (j.clarify) $('chMsg').textContent = 'Não descontamos crédito por essa pergunta para entender seu pedido.';
      if (j.warn) $('chMsg').textContent = j.warn >= 3 ? '⏸️ O chat foi pausado por 24 horas por mensagens fora das regras.' : `⚠️ Aviso ${j.warn} de 3.`;
    }
  } catch (err) { wait.remove(); CHM.pop(); chIn.value = t; $('chMsg').textContent = 'Sem conexão. Tente de novo.'; }
  $('chSend').disabled = false; chDraw();
});
$('chBuy').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-pack]'); if (!b) return;
  const pack = +b.dataset.pack; dChat.close();
  clearInterval(gTimer); $('gStep1').hidden = true; $('gStep2').hidden = true; $('gMsg').textContent = ''; openD(dGiros);
  try {
    await startPix({ kind: 'chat', qty: pack }, (st, j) => {
      CH.chat = st.chat; chDraw();
      $('gMsg').innerHTML = `✅ Pagamento confirmado! <b>${j.qty} créditos</b> liberados. <button type="button" class="ok wide" id="gToChat">Voltar ao chat</button>`;
      $('gToChat').onclick = () => { dGiros.close(); openChat(); };
    });
  } catch (err) { $('gMsg').textContent = 'Não consegui gerar o Pix agora. Tente de novo em instantes.'; }
});
$('chSubB').addEventListener('click', () => { dChat.close(); $('subMsg').textContent = ''; openD(dApoio); });

function setMode() {
  const full = FULL();
  document.body.classList.toggle('guest', !full);
  document.body.classList.toggle('admin', !!ME.admin);
  $('entrar').textContent = SESSION ? 'Sair' : 'Entrar';
  const em = SESSION ? (ME.email || SESSION.user.email || '') : '';
  const tag = ME.admin ? 'Desenvolvedor' : ME.active ? '⭐ Assinante' : 'Conta grátis';
  $('acct').innerHTML = em ? `<span class="av" aria-hidden="true">${esc(em[0].toUpperCase())}</span><span class="who"><span class="em">${esc(em)}</span><span class="atag">${tag}</span></span>` : '';
  $('acct').closest('.acctbar').classList.toggle('on', !!em);
  $('acct').hidden = !SESSION;
  $('apoiar').hidden = full;
  $('teaser').hidden = full;
  $('adminLink').hidden = !ME.admin;
  if (!FAV.size && tab === 'fav') tab = 'all';
  showQuota(); showSaved(); render();
}

// Aviso para quem abre pelo navegador do Instagram/Facebook
const UA = navigator.userAgent || '';
if (/Instagram|FBAN|FBAV|FB_IAB|FBIOS/i.test(UA)) {
  $('igb').classList.add('on');
  const BRW = /Android/i.test(UA) ? 'Chrome' : 'Safari';
  document.querySelectorAll('[data-steps]').forEach((p) => (p.textContent = `1. Toque em Copiar link · 2. Abra o ${BRW} e cole na barra de endereço`));
}
document.querySelectorAll('[data-cplink]').forEach((b) => b.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(location.origin); b.textContent = 'Link copiado!'; } catch (e) { b.textContent = location.origin; }
  setTimeout(() => (b.textContent = 'Copiar link'), 2500);
}));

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
  if (FULL()) { const cat = LS.get('fdc:cat', null); if (Array.isArray(cat) && cat.length) { D = cat; CACHED_CAT = true; try { initFilters(); } catch (e) {} } }
})();
(async () => {
  setMode();
  loadFavs();
  loadBast();
  try { await initSupabase(); } catch (e) { READY_OK(); return; }
  await refreshMe(); READY_OK(); chLoad();
  const qs = new URLSearchParams(location.search);
  if (qs.get('assinatura') === 'ok') {
    history.replaceState(null, '', '/');
    $('okMsg').hidden = false;
    // O aviso do Mercado Pago pode levar alguns segundos: confere de novo.
    for (let i = 0; i < 6 && !FULL(); i++) { await new Promise((r) => setTimeout(r, 4000)); await refreshMe(); }
    $('okMsg').textContent = FULL() ? '🎉 Assinatura ativa! O acervo completo já está liberado.' : 'Pagamento recebido! A liberação pode levar alguns minutos. Atualize a página daqui a pouco.';
  }
  const after = SESSION ? LS.get('filmes-apos-login', '') : '';
  if (after) LS.set('filmes-apos-login', '');
  if (after === 'assinar' && !FULL()) { $('subMsg').textContent = ''; openD(dApoio); }
  if (after === 'chat') openChat();
  if (after === 'giros' && !FULL()) { openGiros(); gN = Math.min(GMAX, Math.max(1, +LS.get('filmes-giros-qtd', 1) || 1)); gDraw(); }
})();
