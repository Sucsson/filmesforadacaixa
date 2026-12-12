import CATALOG from '../_catalog.js';
import CUR from '../_curadoria.js';
import { json, getUser, db, rpc, canSeeCatalog, pickStatus, usePick, filmCard } from '../_lib.js';
import { validAnswers, answersText, choose, choose3, score, chooseNext, eixos, lerTexto, filtrosOk, candidatosFiltro, porqueFiltro } from '../_trilha.js';
import { grauPublico } from '../_grau.js';
import TEC from '../_tecnica.js';
import { PESADO } from '../_pesado.js';
import FICHAS from '../_fichas.js';

// Trilha de 7 perguntas -> 1ª indicação grátis (ingresso).
// POST { answers: '7 letras' }: guarda as respostas, escolhe o filme e registra a indicação (uma única vez por pessoa).
// GET: devolve o ingresso já revelado (para mostrar de novo em outro aparelho).
const cur = (t) => CUR[t] || ['', 'E', '', '', ''];
const byTitle = (t) => CATALOG.find((d) => d[0] === t);

async function savedAnswers(env, email) {
  const rows = await db(env, `trail_answers?email=eq.${encodeURIComponent(email)}&select=answers`).catch(() => null);
  return rows && rows[0] ? validAnswers(rows[0].answers) : null;
}
// 10/12/2026 (André): o ingresso mostra também o selo do Grau de feijão publicado (fe; 0 = ainda sem revisão, não aparece).
// 11/12/2026 (briefing do funil): direção (di, da ficha técnica) e a justificativa editorial da curadoria (cu). Nada inventado:
// sem ficha, sem direção; o texto editorial é o que já está escrito em _curadoria.js.
const direcao = (t) => ((TEC[t] || {}).di || '').trim();
// Justificativa: o texto editorial da curadoria quando existe; senão, a ficha do filme (clima + para quem é), escrita pela curadoria.
const cap = (t) => t ? t[0].toUpperCase() + t.slice(1) : '';
export function porQue(t) {
  const c = cur(t); if (c[4]) return c[4];
  const f = FICHAS[t] || {}; const cl = (f.cl || '').trim(), pq = (f.pq || '').trim();
  return [cl && cap(cl) + '.', pq && `Indicado para ${pq.replace(/^(quem|fãs)/i, (m) => m.toLowerCase())}.`].filter(Boolean).join(' ') || c[3] || '';
}
// Plano V5 (11/12/2026): ex = emoção e pm = premissa que o ingresso mostra no bloco de convergência (com o Grau de feijão).
const card = (d, ans) => { const c = cur(d[0]); return { ...filmCard(d, c), fe: grauPublico(d[0]), di: direcao(d[0]), cu: porQue(d[0]), ...eixos(d[0], ans) }; };
const ticket = (d, why, picks, extra = {}, ans) => json({ film: card(d, ans), why, picks, ...extra });
// Vários ingressos (as 3 indicações da trilha). film/why continuam com o 1º, para telas antigas abertas.
const tickets = (list, picks, extra = {}, ans) => json({ film: card(list[0].d, ans), why: list[0].why, films: list.map((x) => ({ ...card(x.d, x.A || ans), why: x.why, ...(x.aj ? { aj: x.aj } : {}), ...(x.pm ? { pm: x.pm } : {}) })), picks, ...extra });
const OPTS = { pesado: PESADO, direcao };
// Títulos da trilha já gravados (o 1º é 'trilha'; os outros, conv_id 'trilha:2' e 'trilha:3').
// Plano V5 (11/12/2026): o 2º e o 3º ficam reservados (conv_id 'trilha:2:p' e 'trilha:3:p') até a pessoa resgatar cada um.
// Reservar no cadastro mantém a contagem igual (sem SQL novo); o título reservado é só um lugar guardado e é trocado no resgate.
async function trilhaRows(env, email) {
  return await db(env, `free_picks?email=eq.${encodeURIComponent(email)}&select=title,source,conv_id`).catch(() => null) || [];
}
export function estadoTrilha(rows) {
  const t = rows.filter((r) => r.source === 'trilha').map((r) => r.title);
  const tr = rows.filter((r) => /^trilha:\d$/.test(String(r.conv_id || ''))).sort((a, b) => String(a.conv_id).localeCompare(String(b.conv_id)));
  const pend = rows.filter((r) => /^trilha:\d:p$/.test(String(r.conv_id || ''))).map((r) => Number(String(r.conv_id)[7])).sort();
  return { titles: t.concat(tr.map((r) => r.title)), pend };
}
async function trilhaTitles(env, email) { return estadoTrilha(await trilhaRows(env, email)).titles; }
const withWhy = (titles, ans) => titles.map(byTitle).filter(Boolean).map((d) => ({ d, why: ans ? score(d, ans).why : [] }));
const E = (e) => encodeURIComponent(e);

export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const picks = await pickStatus(env, user.email);
  const rows = await trilhaRows(env, user.email);
  // 11/12/2026 (André): indicações grátis recebidas pelo chat no modelo antigo também aparecem nos cards da conta grátis.
  const outras = rows.filter((r) => ['chat', 'chat_credit', 'paid'].includes(r.source) && !String(r.conv_id || '').startsWith('trilha:')).map((r) => byTitle(r.title)).filter(Boolean).map((x) => card(x));
  const d = picks.trilha_title && byTitle(picks.trilha_title);
  if (!d) return json({ film: null, picks, outras });
  const ans = await savedAnswers(env, user.email);
  const st = estadoTrilha(rows);
  const list = withWhy(st.titles, ans);
  return list.length ? tickets(list, picks, { pend: st.pend.length, outras }, ans) : ticket(d, ans ? score(d, ans).why : [], picks, { outras }, ans);
};

// ---------- 11/12/2026 (André): a 1ª indicação aparece SEM e-mail; o e-mail libera as outras duas ----------
// Um navegador vê sempre o mesmo filme (refazer a trilha não mostra outro). Uma mesma rede vê no máximo PREVIA_IP_DIA
// filmes por dia (aba anônima e casas com mais de uma pessoa). Navegador e rede ficam guardados só como resumo (hash),
// nunca o endereço. O filme volta assinado (pv) e, ao criar a conta, vira a indicação 1 de 3.
export const PREVIA_IP_DIA = 3;
// 11/12/2026 (André): DESLIGADO. O e-mail volta a ser pedido antes do 1º ingresso (com a prévia, a aba anônima dava indicações sem fim).
// A lógica fica guardada; para religar, ativa = true (e voltar a tela do visitante em public/app.js).
export const PREVIA = { ativa: false };
const enc8 = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const chave = (env) => env.PAINEL_2FA_CHAVE || env.SUPABASE_SERVICE_KEY || 'pcf';
async function resumo(env, txt) { return hex(await crypto.subtle.digest('SHA-256', enc8.encode(chave(env) + '|' + txt))).slice(0, 16); }
async function hmac(env, txt) {
  const k = await crypto.subtle.importKey('raw', enc8.encode(chave(env)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc8.encode('pcf-previa|' + txt))).slice(0, 24);
}
const b64u = (t) => btoa(String.fromCharCode(...enc8.encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (t) => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
export async function assinaPrevia(env, title) { return b64u(title) + '.' + await hmac(env, title); }
export async function lePrevia(env, pv) {
  const m = /^([A-Za-z0-9_-]{2,400})\.([0-9a-f]{24})$/.exec(String(pv || '')); if (!m) return null;
  let t; try { t = unb64u(m[1]); } catch (e) { return null; }
  return (await hmac(env, t)) === m[2] ? byTitle(t) || null : null;
}
async function previa(request, env, body, ans) {
  const vid = /^[A-Za-z0-9]{16,40}$/.test(body.vid || '') ? body.vid : null;
  if (!vid) return json({ error: 'navegador' }, 400);
  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '';
  const [hi, hv] = await Promise.all([resumo(env, 'ip:' + ip), resumo(env, 'v:' + vid)]);
  let d = null;
  try {
    const mine = await db(env, `events?kind=eq.trilha_previa&detail=like.*${encodeURIComponent('|v:' + hv + '|')}*&select=detail&limit=1`);
    if (mine && mine[0]) d = byTitle(String(mine[0].detail).split('|t:')[1] || '');
    if (!d) {
      const since = new Date(Date.now() - 864e5).toISOString();
      const rede = await db(env, `events?kind=eq.trilha_previa&created_at=gte.${since}&detail=like.${encodeURIComponent('ip:' + hi + '|')}*&select=detail&limit=${PREVIA_IP_DIA}`);
      if ((rede || []).length >= PREVIA_IP_DIA) return json({ error: 'previa_limite' }, 429);
      d = choose3(ans, Math.random, OPTS)[0].d;
      await db(env, 'events', { method: 'POST', body: [{ kind: 'trilha_previa', level: 'info', detail: `ip:${hi}|v:${hv}|t:${d[0]}` }] });
    }
  } catch (e) { console.log('trilha_previa', String(e).slice(0, 200)); return json({ error: 'indisponivel' }, 503); } // sem registro, sem prévia: a tela pede o e-mail
  return json({ film: card(d, ans), why: score(d, ans).why, pv: await assinaPrevia(env, d[0]), previa: true });
}

export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const ans = validAnswers(body.answers);
  if (!user) return PREVIA.ativa && body.previa && ans ? previa(request, env, body, ans) : json({ error: 'login' }, 401);
  if (body.resgate) return resgatar(env, user, body);
  if (!ans) return json({ error: 'respostas' }, 400);
  const OPT = { ...OPTS, first: await lePrevia(env, body.previa) };

  // As respostas ficam guardadas (perfil de gostos), mesmo que a pessoa refaça a trilha depois.
  await db(env, 'trail_answers?on_conflict=email', {
    method: 'POST', body: [{ email: user.email, answers: answersText(ans), updated_at: new Date().toISOString() }], prefer: 'resolution=merge-duplicates',
  }).catch((e) => console.log('trail_answers', String(e).slice(0, 200)));

  // Assinante e dono: a trilha só indica, não mexe em contagem nenhuma.
  if (await canSeeCatalog(user, env)) return tickets(choose3(ans, Math.random, OPT), await pickStatus(env, user.email), { full: true }, ans);

  let picks = await pickStatus(env, user.email);
  if (!picks.ready) return json({ error: 'indisponivel' }, 503);
  if (picks.trilha_done) { // já revelou: devolve os mesmos ingressos, sem gastar nada
    const st = estadoTrilha(await trilhaRows(env, user.email));
    const list = withWhy(st.titles, ans);
    if (list.length) return tickets(list, picks, { again: true, pend: st.pend.length }, ans);
  }
  if (!picks.trilha_left) return json({ error: 'sem indicações', picks }, 402);

  // 11/12/2026: as 3 juntas (supabase/etapa18.sql). Até o SQL rodar, segue o jeito antigo (1 ingresso + 2 pelo chat).
  const tres = choose3(ans, Math.random, OPT);
  let r3 = null;
  try { r3 = await rpc(env, 'use_trilha_picks', { p_email: user.email, p_titles: tres.map((x) => x.d[0]) }); }
  catch (e) { console.log('use_trilha_picks', String(e).slice(0, 200)); }
  if (r3 && r3.ok) {
    if (r3.again) { const st = estadoTrilha(await trilhaRows(env, user.email)); return tickets(withWhy(st.titles, ans), await pickStatus(env, user.email), { again: true, pend: st.pend.length }, ans); }
    const n = (r3.titles || []).length || 1;
    // Plano V5: o 2º e o 3º ficam guardados para o resgate progressivo (se a marcação falhar, seguem como antes: os 3 juntos).
    let pend = 0;
    if (n > 1) {
      try {
        for (let i = 2; i <= n; i++) await db(env, `free_picks?email=eq.${E(user.email)}&conv_id=eq.trilha:${i}`, { method: 'PATCH', body: { conv_id: `trilha:${i}:p` }, prefer: 'return=minimal' });
        pend = n - 1;
      } catch (e) { console.log('trilha_pend', String(e).slice(0, 200)); pend = estadoTrilha(await trilhaRows(env, user.email)).pend.length; }
    }
    picks = await pickStatus(env, user.email);
    await db(env, 'events', { method: 'POST', body: [{ kind: 'trilha_indicacao', level: 'info', detail: user.email }] }).catch(() => {});
    return tickets(tres.slice(0, pend ? n - pend : n), picks, { pend }, ans);
  }
  if (r3 && r3.ok === false) return json({ error: 'sem indicações', picks: await pickStatus(env, user.email) }, 402);

  const c = tres[0];
  let r;
  try { r = await usePick(env, user.email, 'trilha', c.d[0]); } catch (e) {
    console.log('use_free_pick', String(e).slice(0, 200)); return json({ error: 'indisponivel' }, 503); // nada foi gasto
  }
  if (!r || !r.ok) return json({ error: 'sem indicações', picks: await pickStatus(env, user.email) }, 402);
  const d = (r.again && byTitle(r.title)) || c.d;
  picks = await pickStatus(env, user.email);
  // Registro para as métricas do funil (sem e-mail para o dono, para não lotar a caixa de entrada).
  if (!r.again) await db(env, 'events', { method: 'POST', body: [{ kind: 'trilha_indicacao', level: 'info', detail: user.email }] }).catch(() => {});
  return ticket(d, d === c.d ? c.why : score(d, ans).why, picks, r.again ? { again: true } : {}, ans);
};

// ---------- Plano V5 (11/12/2026): resgate do 2º e do 3º ingresso ----------
// POST { resgate: 2|3, ajuste: { k: 'manter'|'feijao'|'emocao'|'livre', d, s, txt } }. O 3º sempre fecha a maratona com contraste.
// Só troca o lugar reservado (conv_id 'trilha:N:p'); se outra aba já resgatou, devolve o que está gravado. Nunca gasta nada a mais.
// 12/12/2026 (André, funil da Maratona): o 2º sai do Chat em 2 seções (k 'chat': texto livre + afinação de Grau de feijão '+'/'-'/'='
// ou tempo 'c'/'m'/'l') e o 3º sai dos Filtros (POST { resgate: 3, filtros: { p, e, g } } devolve só a quantidade da seleção;
// com escolha: i, revela e grava o i-ésimo). { resgate: 2, ler: 'texto' } só diz o que o curador entendeu (não grava nada).
const AJ_K = ['manter', 'feijao', 'emocao', 'livre', 'chat'];
async function resgatar(env, user, body) {
  const n = Number(body.resgate);
  if (n !== 2 && n !== 3) return json({ error: 'resgate' }, 400);
  if (n === 2 && typeof body.ler === 'string') { const r = lerTexto(body.ler); return json({ entendi: r.entendi, feijao: !!r.aj.f, tempo: !!r.aj.tm }); }
  const ans = await savedAnswers(env, user.email);
  if (!ans) return json({ error: 'respostas' }, 400);
  const rows = await trilhaRows(env, user.email), st = estadoTrilha(rows);
  const devolve = async (extra = {}) => { const s2 = estadoTrilha(await trilhaRows(env, user.email)); return tickets(withWhy(s2.titles, ans), await pickStatus(env, user.email), { pend: s2.pend.length, ...extra }, ans); };
  if (!st.titles.length) return json({ error: 'sem trilha' }, 409);
  if (!st.pend.includes(n)) return devolve({ again: true }); // já resgatado
  if (st.pend[0] !== n) return json({ error: 'ordem' }, 409); // resgata um de cada vez, na ordem
  if (n === 3 && body.filtros) return resgateFiltros(env, user, body, ans, st, devolve);
  const a0 = body.ajuste && typeof body.ajuste === 'object' ? body.ajuste : {};
  const aj = n === 3 ? { k: 'contraste' } : { k: AJ_K.includes(a0.k) ? a0.k : 'manter', d: a0.d === '-' ? '-' : a0.d === '=' ? '=' : '+', s: String(a0.s || '').slice(0, 1), txt: String(a0.txt || '').slice(0, 300), tm: /^[cml]$/.test(a0.tm || '') ? a0.tm : '' };
  const nx = chooseNext(ans, st.titles, aj, Math.random, OPTS);
  if (!nx) return json({ error: 'indisponivel' }, 503);
  let up;
  try { up = await db(env, `free_picks?email=eq.${E(user.email)}&conv_id=eq.trilha:${n}:p`, { method: 'PATCH', body: { title: nx.d[0], conv_id: `trilha:${n}` }, prefer: 'return=representation' }); }
  catch (e) { console.log('trilha_resgate', String(e).slice(0, 200)); return json({ error: 'indisponivel' }, 503); }
  if (!up || !up.length) return devolve({ again: true });
  await db(env, 'events', { method: 'POST', body: [{ kind: 'trilha_resgate', level: 'info', detail: `n:${n}|a:${aj.k}${aj.k === 'feijao' ? aj.d : aj.k === 'emocao' ? aj.s : ''}` }] }).catch(() => {});
  const s2 = estadoTrilha(await trilhaRows(env, user.email));
  const list = withWhy(s2.titles, ans).map((x) => (x.d[0] === nx.d[0] ? { ...x, A: nx.A, why: score(x.d, nx.A).why, aj: { k: aj.k, entendi: nx.entendi || [] } } : x));
  return tickets(list, await pickStatus(env, user.email), { pend: s2.pend.length, novo: nx.d[0] }, ans);
}

async function resgateFiltros(env, user, body, ans, st, devolve) {
  const f = filtrosOk(body.filtros);
  if (!f) return json({ error: 'filtros' }, 400);
  const cand = candidatosFiltro(f, st.titles, ans, OPTS);
  if (!cand.length) return json({ error: 'indisponivel' }, 503);
  const exato = cand.filter((x) => x.n === 3).length;
  if (body.escolha == null) return json({ sel: cand.length, exato }); // só a quantidade: os filmes continuam escondidos
  const i = Number(body.escolha);
  if (!Number.isInteger(i) || i < 0 || i >= cand.length) return json({ error: 'escolha' }, 400);
  const x = cand[i];
  let up;
  try { up = await db(env, `free_picks?email=eq.${E(user.email)}&conv_id=eq.trilha:3:p`, { method: 'PATCH', body: { title: x.d[0], conv_id: 'trilha:3' }, prefer: 'return=representation' }); }
  catch (e) { console.log('trilha_filtros', String(e).slice(0, 200)); return json({ error: 'indisponivel' }, 503); }
  if (!up || !up.length) return devolve({ again: true });
  await db(env, 'events', { method: 'POST', body: [{ kind: 'trilha_resgate', level: 'info', detail: `n:3|a:filtros|f:${f.p}${f.e}${f.g}|x:${x.n === 3 ? 1 : 0}` }] }).catch(() => {});
  const s2 = estadoTrilha(await trilhaRows(env, user.email));
  const A = [...ans]; A[0] = f.e;
  const list = withWhy(s2.titles, ans).map((y) => (y.d[0] === x.d[0] ? { ...y, A, why: porqueFiltro(x, f), pm: x.mp ? f.p : '', aj: { k: 'filtros', ...f, exato: x.n === 3 } } : y));
  return tickets(list, await pickStatus(env, user.email), { pend: s2.pend.length, novo: x.d[0] }, ans);
}
