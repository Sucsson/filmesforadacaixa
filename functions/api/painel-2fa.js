// Segunda camada do Painel (passkey + códigos de reserva). Regras e verificação em functions/_painel2fa.js.
// GET  → situação: { sql, protegido, desligado, passkeys:[{id,name,created_at,last_used_at}] (só com ficha válida), reservas }
// POST { acao } :
//   'cadastro-opcoes'  → desafio para cadastrar passkey. Exige: nenhuma passkey ainda (1º cadastro) OU ficha do Painel válida.
//   'cadastro'         → salva a passkey; no 1º cadastro gera os códigos de reserva e devolve a ficha do Painel.
//   'entrada-opcoes'   → desafio + passkeys permitidas.
//   'entrada'          → confere a passkey e devolve a ficha do Painel (12 h).
//   'reserva'          → entra com um código de reserva (uso único).
//   'novos-codigos'    → gera códigos de reserva novos (apaga os antigos). Exige ficha.
//   'remover'          → remove uma passkey (não deixa remover a última). Exige ficha.
import { json, getUser, isAdmin, db } from '../_lib.js';
import * as F from '../_painel2fa.js';

const ctxOf = (request) => { const u = new URL(request.url); return { origin: u.origin, rpId: u.hostname }; };
const fichaDe = (request) => request.headers.get('x-painel') || '';
const ok2 = (env, request) => F.sessaoValida(env, fichaDe(request), F.sessaoDoLogin(request));

export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const l = await F.passkeys(env);
  const ok = await ok2(env, request);
  let reservas = null;
  if (ok && l) { const r = await db(env, 'admin_backup_codes?used_at=is.null&select=hash').catch(() => null); reservas = r ? r.length : null; }
  return json({ sql: l !== null, protegido: !!(l && l.length) && !F.desligado(env), desligado: F.desligado(env), sessao: ok,
    passkeys: ok && l ? l.map((p) => ({ id: p.id, name: p.name, created_at: p.created_at, last_used_at: p.last_used_at })) : undefined, reservas });
};

export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const b = await request.json().catch(() => ({}));
  const l = await F.passkeys(env);
  if (l === null) return json({ error: 'sql', msg: 'Rode o etapa16.sql (aba 🗄️ Supabase do Painel) para ligar a passkey.' }, 409);
  const ctx = ctxOf(request);
  const temSessao = await ok2(env, request);
  const sid = F.sessaoDoLogin(request);
  const acao = String(b.acao || '');

  if (acao === 'cadastro-opcoes') {
    if (l.length && !temSessao) return json({ error: '2fa' }, 401);
    const d = await F.novoDesafio(env, 'cadastro');
    return json({ ficha: d.ficha, opcoes: {
      challenge: d.ch, rp: { name: 'Pipoca com Feijão · Painel', id: ctx.rpId },
      user: { id: await F.userHandle(env), name: 'dono@pipocacomfeijao', displayName: 'Dono · Painel de Controle' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
      excludeCredentials: l.map((p) => ({ type: 'public-key', id: p.id })), timeout: 120000, attestation: 'none',
    } });
  }
  if (acao === 'cadastro') {
    const primeira = !l.length;
    if (!primeira && !temSessao) return json({ error: '2fa' }, 401);
    const v = await F.verificaCadastro(env, b, ctx);
    if (!v.ok) return json({ error: 'cadastro', msg: 'Não deu para cadastrar esta passkey (' + v.erro + '). Tente de novo.' }, 400);
    const name = String(b.nome || '').trim().slice(0, 40) || 'Passkey ' + (l.length + 1);
    await db(env, 'admin_passkeys', { method: 'POST', body: [{ ...v.row, name }], prefer: 'return=minimal' });
    F.limpaCache();
    let codigos;
    if (primeira) { codigos = F.geraCodigos(); await db(env, 'admin_backup_codes', { method: 'POST', body: await Promise.all(codigos.map(async (c) => ({ hash: await F.hashCodigo(c) }))), prefer: 'return=minimal' }); }
    return json({ ok: true, ficha: await F.novaSessao(env, sid), ...(codigos ? { codigos } : {}) });
  }
  if (acao === 'entrada-opcoes') {
    if (!l.length) return json({ error: 'sem passkey' }, 400);
    const d = await F.novoDesafio(env, 'entrada');
    return json({ ficha: d.ficha, opcoes: { challenge: d.ch, rpId: ctx.rpId, userVerification: 'required', timeout: 120000, allowCredentials: l.map((p) => ({ type: 'public-key', id: p.id })) } });
  }
  if (acao === 'entrada' || acao === 'reserva') {
    if (await F.bloqueado(env)) return json({ error: 'bloqueado', msg: `Muitas tentativas erradas. Tente de novo em ${F.P2.BLOQUEIO_MIN} minutos.` }, 429);
    if (acao === 'entrada') {
      const pk = l.find((p) => p.id === b.id);
      const v = await F.verificaEntrada(env, b, pk, ctx);
      if (!v.ok) { await F.registraFalha(env, 'passkey: ' + v.erro); return json({ error: 'entrada', msg: 'Passkey não confirmada (' + v.erro + ').' }, 401); }
      await db(env, `admin_passkeys?id=eq.${encodeURIComponent(pk.id)}`, { method: 'PATCH', body: { sign_count: v.count, last_used_at: new Date().toISOString() } }).catch(() => {});
      return json({ ok: true, ficha: await F.novaSessao(env, sid) });
    }
    const h = await F.hashCodigo(b.codigo);
    const used = F.normCodigo(b.codigo).length === 10 ? await db(env, `admin_backup_codes?hash=eq.${h}&used_at=is.null`, { method: 'PATCH', body: { used_at: new Date().toISOString() }, prefer: 'return=representation' }).catch(() => null) : null;
    if (!used || !used.length) { await F.registraFalha(env, 'código de reserva'); return json({ error: 'reserva', msg: 'Código de reserva inválido ou já usado.' }, 401); }
    return json({ ok: true, ficha: await F.novaSessao(env, sid) });
  }
  if (!temSessao) return json({ error: '2fa' }, 401);
  if (acao === 'novos-codigos') {
    await db(env, 'admin_backup_codes?hash=neq.x', { method: 'DELETE' }).catch(() => {});
    const codigos = F.geraCodigos();
    await db(env, 'admin_backup_codes', { method: 'POST', body: await Promise.all(codigos.map(async (c) => ({ hash: await F.hashCodigo(c) }))), prefer: 'return=minimal' });
    return json({ ok: true, codigos });
  }
  if (acao === 'remover') {
    if (l.length <= 1) return json({ error: 'ultima', msg: 'Esta é a única passkey. Cadastre outra antes de remover.' }, 400);
    await db(env, `admin_passkeys?id=eq.${encodeURIComponent(String(b.id || ''))}`, { method: 'DELETE' });
    F.limpaCache();
    return json({ ok: true });
  }
  return json({ error: 'acao' }, 400);
};
