// Segunda camada de segurança do Painel de Controle (09/12/2026, pedido do André).
// Depois do login normal (e-mail de dono), o Painel exige uma PASSKEY: digital, Face ID, PIN do Windows ou o celular
// lendo um QR code. Sem passkey, códigos de reserva (cada um vale uma vez).
// - Verificação WebAuthn feita aqui com a criptografia do próprio Cloudflare (WebCrypto), sem biblioteca externa.
// - Depois de passar, o navegador recebe uma "ficha do Painel" assinada (HMAC) válida por 12 horas, enviada no
//   cabeçalho x-painel em toda chamada /api/admin/* (conferida em functions/api/admin/_middleware.js).
// - Desafios sem estado: o servidor assina o desafio + validade (5 min); não precisa de tabela.
// - Último recurso: variável PAINEL_2FA_DESLIGADO = 1 no Cloudflare desliga a exigência.
// - Enquanto não houver passkey cadastrada (ou o SQL etapa16 não rodou), o Painel funciona como antes e mostra o convite.
import { db, hmacHex, sha256Hex, notify } from './_lib.js';

export const P2 = { HORAS: 12, DESAFIO_MIN: 5, FALHAS: 5, BLOQUEIO_MIN: 15, RESERVA_QTD: 8 };

// ---------- base64url ----------
export const b64u = (buf) => { const b = buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf; let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const unb64u = (s) => { const t = String(s || '').replace(/-/g, '+').replace(/_/g, '/'); const p = t + '==='.slice((t.length + 3) % 4); const bin = atob(p); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };
const enc = new TextEncoder();
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
const eq = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

// Chave das assinaturas: PAINEL_2FA_CHAVE (se existir) ou derivada da chave de serviço do Supabase (segredo que só o servidor tem).
const chave = (env) => String(env.PAINEL_2FA_CHAVE || ('p2fa:' + (env.SUPABASE_SERVICE_KEY || '')));
export const desligado = (env) => String(env.PAINEL_2FA_DESLIGADO || '').trim() === '1';

// ---------- fichas assinadas (desafio e sessão do Painel) ----------
async function assina(env, obj) { const p = b64u(enc.encode(JSON.stringify(obj))); return p + '.' + (await hmacHex(chave(env), p)); }
async function confere(env, token, tipo) {
  const [p, sig] = String(token || '').split('.');
  if (!p || !sig || !eq(sig, await hmacHex(chave(env), p))) return null;
  let o; try { o = JSON.parse(new TextDecoder().decode(unb64u(p))); } catch (e) { return null; }
  if (!o || o.t !== tipo || !(o.exp > Date.now())) return null;
  return o;
}
// A ficha do Painel fica presa à SESSÃO de login (session_id do Supabase): saiu e entrou de novo = pede a passkey outra vez.
export function sessaoDoLogin(request) {
  const tok = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const p = tok.split('.')[1]; if (!p) return '';
  try { const o = JSON.parse(new TextDecoder().decode(unb64u(p))); return String(o.session_id || ''); } catch (e) { return ''; }
}
export const novaSessao = (env, sid) => assina(env, { t: 'painel', s: String(sid || ''), exp: Date.now() + P2.HORAS * 3600e3, n: b64u(rand(9)) });
// (sem session_id no login, o que não deveria acontecer, a ficha só vale para quem também não tem)
export const sessaoValida = async (env, token, sid) => { const o = await confere(env, token, 'painel'); return !!o && String(o.s || '') === String(sid || ''); };
export async function novoDesafio(env, uso) { const ch = b64u(rand(32)); return { ch, ficha: await assina(env, { t: 'desafio', u: uso, ch, exp: Date.now() + P2.DESAFIO_MIN * 60e3 }) }; }
async function desafioDe(env, ficha, uso) { const o = await confere(env, ficha, 'desafio'); return o && o.u === uso ? o.ch : null; }

// Identificador fixo do dono para a passkey (o mesmo em todas as passkeys, para o aparelho não duplicar).
export const userHandle = async (env) => b64u(enc.encode((await hmacHex(chave(env), 'dono')).slice(0, 32)));

// ---------- banco ----------
// null = tabela não existe (SQL etapa16 não rodou)
export async function passkeys(env) { try { return (await db(env, 'admin_passkeys?select=id,public_key,alg,sign_count,name,created_at,last_used_at&order=created_at.asc')) || []; } catch (e) { return null; } }
let CACHE = { t: 0, v: null };
// Quantas passkeys existem (com cache de 60 s por instância, para não consultar o banco em cada chamada do Painel).
export async function protegido(env, fresh = false) {
  if (desligado(env)) return false;
  if (!fresh && Date.now() - CACHE.t < 60e3 && CACHE.v != null) return CACHE.v;
  const l = await passkeys(env); const v = !!(l && l.length); CACHE = { t: Date.now(), v }; return v;
}
export const limpaCache = () => { CACHE = { t: 0, v: null }; };

// ---------- tentativas erradas ----------
async function falhasRecentes(env) {
  const since = new Date(Date.now() - P2.BLOQUEIO_MIN * 60e3).toISOString();
  const r = await db(env, `events?kind=eq.painel_2fa_falha&created_at=gte.${since}&select=id`).catch(() => []);
  return (r || []).length;
}
export async function bloqueado(env) { return (await falhasRecentes(env)) >= P2.FALHAS; }
export async function registraFalha(env, motivo) {
  await db(env, 'events', { method: 'POST', body: [{ kind: 'painel_2fa_falha', level: 'info', detail: String(motivo).slice(0, 200) }] }).catch(() => {});
  if ((await falhasRecentes(env)) === P2.FALHAS) {
    await notify(env, 'painel_2fa_bloqueio', 'Painel bloqueado por tentativas erradas', [`Houve ${P2.FALHAS} tentativas erradas de passar pela segunda camada do Painel (passkey/código de reserva). O Painel ficou bloqueado por ${P2.BLOQUEIO_MIN} minutos.`, 'Se não foi você, troque a senha do seu e-mail e confira quem tem acesso à sua conta.'], 'erro').catch(() => {});
  }
}

// ---------- WebAuthn ----------
const ALGS = { '-7': { name: 'ECDSA', namedCurve: 'P-256' }, '-257': { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } };
const sha = async (u8) => new Uint8Array(await crypto.subtle.digest('SHA-256', u8));
// Assinatura ECDSA do WebAuthn vem em DER; o WebCrypto quer r||s (64 bytes).
export function derParaRaw(der) {
  let i = 0; if (der[i++] !== 0x30) throw new Error('assinatura');
  let len = der[i++]; if (len & 0x80) i += len & 0x7f;
  const parte = () => { if (der[i++] !== 0x02) throw new Error('assinatura'); const n = der[i++]; let v = der.slice(i, i + n); i += n; while (v.length > 32 && v[0] === 0) v = v.slice(1); const o = new Uint8Array(32); o.set(v, 32 - v.length); return o; };
  const r = parte(), s = parte(); const out = new Uint8Array(64); out.set(r, 0); out.set(s, 32); return out;
}
function clientData(cdj, tipo, ch, origin) {
  let c; try { c = JSON.parse(new TextDecoder().decode(cdj)); } catch (e) { return 'clientData ilegível'; }
  if (c.type !== tipo) return 'tipo';
  if (c.challenge !== ch) return 'desafio';
  if (c.origin !== origin) return 'origem';
  return null;
}
// Cadastro: o navegador manda a chave pública (getPublicKey, SPKI) e o algoritmo; conferimos o clientData e o rpId.
export async function verificaCadastro(env, { ficha, id, clientDataJSON, attestationObject, authenticatorData, publicKey, alg }, { origin, rpId }) {
  const ch = await desafioDe(env, ficha, 'cadastro'); if (!ch) return { ok: false, erro: 'desafio vencido' };
  const cdj = unb64u(clientDataJSON); const e = clientData(cdj, 'webauthn.create', ch, origin); if (e) return { ok: false, erro: e };
  if (!ALGS[String(alg)]) return { ok: false, erro: 'algoritmo' };
  if (authenticatorData) { // conferência extra do rpId e da verificação do usuário, quando o navegador entrega os dados
    const ad = unb64u(authenticatorData);
    if (!eq(b64u(ad.slice(0, 32)), b64u(await sha(enc.encode(rpId))))) return { ok: false, erro: 'rpId' };
    if (!(ad[32] & 0x01) || !(ad[32] & 0x04)) return { ok: false, erro: 'verificação do usuário' };
  }
  try { await crypto.subtle.importKey('spki', unb64u(publicKey), ALGS[String(alg)], false, ['verify']); } catch (er) { return { ok: false, erro: 'chave pública' }; }
  if (!id || String(id).length > 1400) return { ok: false, erro: 'id' };
  return { ok: true, row: { id: String(id), public_key: String(publicKey), alg: Number(alg), sign_count: 0 } };
}
// Entrada: confere desafio, origem, rpId, presença + verificação do usuário (digital/PIN) e a assinatura.
export async function verificaEntrada(env, { ficha, id, clientDataJSON, authenticatorData, signature }, pk, { origin, rpId }) {
  const ch = await desafioDe(env, ficha, 'entrada'); if (!ch) return { ok: false, erro: 'desafio vencido' };
  if (!pk) return { ok: false, erro: 'passkey desconhecida' };
  const cdj = unb64u(clientDataJSON); const e = clientData(cdj, 'webauthn.get', ch, origin); if (e) return { ok: false, erro: e };
  const ad = unb64u(authenticatorData);
  if (ad.length < 37 || !eq(b64u(ad.slice(0, 32)), b64u(await sha(enc.encode(rpId))))) return { ok: false, erro: 'rpId' };
  if (!(ad[32] & 0x01) || !(ad[32] & 0x04)) return { ok: false, erro: 'verificação do usuário' };
  const count = (ad[33] << 24 >>> 0) + (ad[34] << 16) + (ad[35] << 8) + ad[36];
  if (count > 0 && Number(pk.sign_count || 0) > 0 && count <= Number(pk.sign_count)) return { ok: false, erro: 'contador (possível cópia da passkey)' };
  const data = new Uint8Array(ad.length + 32); data.set(ad, 0); data.set(await sha(cdj), ad.length);
  let sig = unb64u(signature);
  const alg = ALGS[String(pk.alg)]; if (!alg) return { ok: false, erro: 'algoritmo' };
  if (pk.alg === -7) { try { sig = derParaRaw(sig); } catch (er) { return { ok: false, erro: 'assinatura' }; } }
  const key = await crypto.subtle.importKey('spki', unb64u(pk.public_key), alg, false, ['verify']);
  const okSig = await crypto.subtle.verify(pk.alg === -7 ? { name: 'ECDSA', hash: 'SHA-256' } : { name: 'RSASSA-PKCS1-v1_5' }, key, sig, data);
  return okSig ? { ok: true, count } : { ok: false, erro: 'assinatura' };
}

// ---------- códigos de reserva ----------
const ALFA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function geraCodigos(n = P2.RESERVA_QTD) { return Array.from({ length: n }, () => { const r = rand(10); let s = ''; for (const x of r) s += ALFA[x % ALFA.length]; return s.slice(0, 5) + '-' + s.slice(5); }); }
export const normCodigo = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const hashCodigo = (c) => sha256Hex('p2fa-reserva:' + normCodigo(c));
