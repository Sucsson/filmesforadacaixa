// 11/12/2026 (Plano de Execução · Funil de Vendas e Conversão, etapa 5): sequência de 3 e-mails para quem fez a trilha
// e não assinou. Regras (LGPD e decisões do André):
//   - SÓ para quem marcou "Quero receber novidades e indicações por e-mail" (user_metadata.marketing === true).
//   - Só trilhas feitas a partir de RECUP.inicio (nada retroativo para a base antiga).
//   - Nunca para quem assina (acesso em dia), para o dono, nem para quem saiu da lista (evento email_sair).
//   - Sem 4ª indicação de filme por e-mail: as indicações grátis continuam sendo exatamente 3 (decisão de 06/12/2026).
//   - Cada e-mail tem link para sair da lista (e cabeçalho List-Unsubscribe de um clique).
// Não há agendador no Cloudflare Pages: a rodada acontece no máximo a cada RECUP.intervaloMin minutos, puxada pelas visitas
// ao site (/api/track) e pela abertura do Painel (/api/admin/avisos).
import { db, lower, isAdminEmail, sha256Hex, hmacHex, PLANOS, MAIL_FROM_PADRAO } from './_lib.js';
import FEIJAO from './_feijao.js';

export const RECUP = {
  ativo: true,             // false = desliga a sequência inteira
  inicio: '2026-12-11',    // trilhas feitas a partir deste dia (horário de Brasília)
  intervaloMin: 20,        // no máximo uma rodada a cada 20 minutos
  maxPorRodada: 40,
  // horas depois da trilha: [a partir de, até]. Passou do prazo sem enviar = pula (nada de e-mail atrasado fora de contexto).
  etapas: [
    { n: 1, de: 2, ate: 48 },
    { n: 2, de: 48, ate: 120 },
    { n: 3, de: 120, ate: 192 },
  ],
};

const brl = (v) => Number(v).toFixed(2).replace('.', ',');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const base = (t) => String(t || '').replace(/\s*\(\d{4}\)\s*$/, '');
export const grauDe = (t) => { const g = FEIJAO[t]; return g && g[1] ? g[1] : 0; };
export const chaveSair = (env) => String((env && (env.PAINEL_2FA_CHAVE || env.SUPABASE_SERVICE_KEY)) || 'pcf');
export const hashEmail = async (e) => (await sha256Hex('pcf-mail|' + lower(e))).slice(0, 24);
export const assinaSair = async (env, e) => (await hmacHex(chaveSair(env), 'sair|' + lower(e))).slice(0, 32);
export async function linkSair(env, site, e) { return `${site}/api/sair?e=${encodeURIComponent(lower(e))}&s=${await assinaSair(env, e)}`; }

// Qual e-mail mandar agora (ou 0). horas = idade da trilha; enviados = Set de números já enviados.
export function etapaDevida(horas, enviados = new Set()) {
  for (const et of RECUP.etapas) if (horas >= et.de && horas < et.ate && !enviados.has(et.n)) {
    // nunca manda um e-mail anterior depois de um posterior
    if ([...enviados].some((x) => x > et.n)) return 0;
    return et.n;
  }
  return 0;
}

// Textos. f = { titulos: [até 3], grau: Grau de feijão publicado da 1ª (0 = sem), site, sair }
export function textoRecup(n, f) {
  const anual = PLANOS.anual.valor, mes = Math.ceil((anual / 12) * 100) / 100, mensal = PLANOS.mensal.valor;
  const t = (f.titulos || []).map(base);
  const utm = (c) => `?utm_source=email&utm_medium=recuperacao&utm_campaign=e${n}${c || ''}`;
  if (n === 1) return {
    subject: 'Seus 3 filmes do Pipoca com Feijão (e uma dica para escolher o próximo)',
    titulo: '🎟️ Suas indicações estão guardadas',
    paras: [
      t.length ? `A curadoria escolheu, pelas suas respostas: ${t.join(' · ')}.` : 'A curadoria escolheu 3 filmes pelas suas respostas.',
      f.pend ? `E você ainda tem ${f.pend === 1 ? '1 ingresso grátis' : f.pend + ' ingressos grátis'} para resgatar: ${f.pend === 2 ? 'o 2º sai numa conversa rápida no Chat e o 3º pelos Filtros, cruzando Premissa, Emoção e Grau de feijão' : 'o último sai pelos Filtros, cruzando Premissa, Emoção e Grau de feijão, e completa a sua Maratona'}.` : '',
      t[0] && f.grau ? `${t[0]} tem Grau de feijão ${f.grau}/10: ${f.grau >= 8 ? 'bem fora do convencional, do jeito que a gente gosta' : f.grau >= 5 ? 'fora do comum na medida certa' : 'uma porta de entrada suave para o cinema fora do óbvio'}.` : '',
      'A dica: o Grau de feijão não é nota de qualidade. Ele mostra o quanto o filme foge do convencional. Quer algo leve hoje? Vá de Grau de feijão baixo. Quer sair da sessão pensando? Suba o Grau de feijão.',
      'Seus ingressos ficam na sua conta: é só entrar com este e-mail, sem senha.',
    ].filter(Boolean),
    cta: [f.pend ? 'Resgatar meus ingressos' : 'Ver minhas indicações', `${f.site}/${utm()}`],
  };
  // Plano V5 (11/12/2026): o e-mail 2 aprofunda a convergência de Premissa, Emoção e Grau de feijão.
  if (n === 2) return {
    subject: 'Premissa, Emoção e Grau de feijão: como a curadoria foge do óbvio',
    titulo: '🫘 Três eixos, uma indicação certeira',
    paras: [
      'Cada indicação do Pipoca com Feijão nasce do cruzamento de três eixos: a Premissa (E se…?, Experimentos psicológicos, Realidades alternativas…), a Emoção (para ficar intrigado, para dar boas risadas, para ficar de boca aberta…) e o Grau de feijão, de 1 a 10, que mostra o quanto o filme foge do convencional (não é nota de qualidade).',
      'É esse cruzamento que evita o óbvio sem cair no cansaço: dá para alternar um título de Grau de feijão médio para dar boas risadas com outro de Grau de feijão extremo para ficar de boca aberta, em vez de três filmes com a mesma sensação.',
      'No acervo completo, você combina os três do seu jeito, com mais de 500 filmes de mais de 40 países, e ainda conta com o atendimento personalizado com o curador.',
      'Assinando, você tem 7 dias para desistir e receber o valor de volta.',
    ],
    cta: ['Conhecer o acervo completo', `${f.site}/assinatura${utm()}`],
  };
  return {
    subject: `Menos de R$ 8,50 por mês para nunca mais travar na escolha do filme`,
    titulo: '⭐ Seu próximo filme sem depender de sorte',
    paras: [
      'Quando o seu tempo livre da semana é curto, errar a escolha de um filme pode custar seu único momento de lazer.',
      `No plano Anual, o Acervo Completo sai por R$ ${brl(mes)} por mês (R$ ${brl(anual)} cobrados uma vez por ano, no cartão). No Mensal, R$ ${brl(mensal)} por mês.`,
      'Acaba o tempo perdido rolando catálogo sem escolher nada: indicações sem limite, mais de 500 filmes, onde assistir cada um e o atendimento personalizado com o curador no chat.',
      'Todo mês de assinatura você ganha 3 créditos para pedir indicações ao curador, e o Anual ainda vem com 5 de bônus. E você tem 7 dias para desistir e receber o valor de volta.',
    ],
    cta: ['Assinar o Anual', `${f.site}/assinatura${utm()}&plano=anual`],
  };
}

export function emailRecup(n, f) {
  const T = textoRecup(n, f);
  const rodape = 'Você recebe este e-mail porque pediu novidades e indicações do Pipoca com Feijão ao fazer a trilha.';
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"></head><body style="margin:0;padding:0;background:#f6efe4;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6efe4"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff6e6;border-radius:18px;overflow:hidden">
<tr><td bgcolor="#b3122e" style="background:#b3122e;background-image:linear-gradient(180deg,#d01f3a,#8e0b22);padding:26px 28px 20px;color:#ffffff">
<div style="font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#ffd76a;font-weight:bold">Pipoca com Feijão</div>
<div style="font-size:24px;font-weight:bold;line-height:1.25;margin-top:8px;color:#ffffff">${esc(T.titulo)}</div></td></tr>
<tr><td style="padding:24px 28px 6px;font-size:16px;line-height:1.55;color:#2a1216">${T.paras.map((x) => `<p style="margin:0 0 14px">${esc(x)}</p>`).join('')}</td></tr>
<tr><td align="center" style="padding:4px 28px 14px"><a href="${esc(T.cta[1])}" style="display:inline-block;background:#f2b41f;background-image:linear-gradient(180deg,#ffd76a,#e0a526);color:#3b1a05;text-decoration:none;font-weight:bold;font-size:17px;padding:15px 30px;border-radius:999px">${esc(T.cta[0])}</a></td></tr>
<tr><td style="padding:8px 28px 26px;font-size:12.5px;line-height:1.5;color:#6b4a46">${esc(rodape)} <a href="${esc(f.sair)}" style="color:#b3122e">Não quero mais receber estes e-mails</a>.</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${T.titulo}\n\n${T.paras.join('\n\n')}\n\n${T.cta[0]}: ${T.cta[1]}\n\n${rodape}\nPara sair da lista: ${f.sair}`;
  return { subject: T.subject, html, text };
}

// Lista de contas (Auth do Supabase), por e-mail.
async function contas(env) {
  const out = new Map();
  for (let page = 1; page <= 20; page++) {
    const r = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers: { apikey: env.SUPABASE_SERVICE_KEY } });
    if (!r.ok) throw new Error('auth ' + r.status);
    const list = (await r.json()).users || [];
    for (const u of list) if (u.email) out.set(lower(u.email), u);
    if (list.length < 1000) break;
  }
  return out;
}

async function enviar(env, para, msg, sair) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM || MAIL_FROM_PADRAO, reply_to: env.MAIL_REPLY_TO || 'contato@pipocacomfeijao.com.br', to: [para],
      subject: msg.subject, html: msg.html, text: msg.text,
      headers: { 'List-Unsubscribe': `<${sair}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    }),
  });
  return r.ok;
}

// Uma rodada. Devolve um resumo (para teste e para o Painel). opts.agora (ms) e opts.forcar (ignora o intervalo).
export async function rodarRecuperacao(env, opts = {}) {
  const agora = opts.agora || Date.now();
  if (!RECUP.ativo) return { pulou: 'desligado' };
  if (!env.RESEND_API_KEY || !env.SUPABASE_URL) return { pulou: 'sem configuração' };
  try {
    const cfg = await db(env, 'site_config?key=eq.recup_run&select=value').catch(() => null);
    const last = cfg && cfg[0] && cfg[0].value ? Number(cfg[0].value.at) || 0 : 0;
    if (!opts.forcar && agora - last < RECUP.intervaloMin * 60e3) return { pulou: 'intervalo' };
    await db(env, 'site_config?on_conflict=key', { method: 'POST', body: [{ key: 'recup_run', value: { at: agora } }], prefer: 'resolution=merge-duplicates,return=minimal' });
  } catch (e) { return { pulou: 'site_config' }; }
  const desde = new Date(Math.max(new Date(RECUP.inicio + 'T03:00:00Z').getTime(), agora - 8 * 864e5)).toISOString();
  const trilhas = await db(env, `free_picks?source=eq.trilha&created_at=gte.${encodeURIComponent(desde)}&select=email,title,created_at&order=created_at.asc&limit=2000`).catch(() => []);
  if (!trilhas || !trilhas.length) return { enviados: 0, candidatos: 0 };
  const [users, subs, ev, extras] = await Promise.all([
    contas(env).catch(() => null),
    db(env, 'subscriptions?select=email,until').catch(() => []),
    db(env, `events?kind=in.(recup_email,email_sair)&select=kind,detail&created_at=gte.${encodeURIComponent(new Date(agora - 400 * 864e5).toISOString())}&limit=20000`).catch(() => []),
    db(env, `free_picks?source=eq.chat&conv_id=like.trilha*&created_at=gte.${encodeURIComponent(desde)}&select=email,title,conv_id`).catch(() => []),
  ]);
  if (!users) return { pulou: 'auth' };
  const ativo = new Set((subs || []).filter((s) => s.until && new Date(s.until).getTime() > agora).map((s) => lower(s.email)));
  const sairam = new Set(), env1 = new Map();
  for (const e of ev || []) {
    const d = String(e.detail || '');
    if (e.kind === 'email_sair') sairam.add(d.replace(/^e:/, ''));
    else { const m = d.match(/^n:(\d)\|e:(\w+)/); if (m) { if (!env1.has(m[2])) env1.set(m[2], new Set()); env1.get(m[2]).add(Number(m[1])); } }
  }
  const outras = {}; for (const x of extras || []) (outras[lower(x.email)] ||= []).push(x);
  const site = (env.SITE_URL || 'https://pipocacomfeijao.com.br').replace(/\/$/, '');
  let enviados = 0, candidatos = 0;
  for (const t of trilhas) {
    if (enviados >= RECUP.maxPorRodada) break;
    if (new Date(t.created_at).getTime() < new Date(desde).getTime()) continue; // nada antes do início (nem se o filtro do banco falhar)
    const e = lower(t.email), u = users.get(e);
    if (!u || !(u.user_metadata && u.user_metadata.marketing === true) || isAdminEmail(e, env) || ativo.has(e)) continue;
    const h = await hashEmail(e);
    if (sairam.has(h)) continue;
    const n = etapaDevida((agora - new Date(t.created_at).getTime()) / 3600e3, env1.get(h) || new Set());
    if (!n) continue;
    candidatos++;
    // Plano V5: só os ingressos já resgatados entram no e-mail; os guardados (conv_id 'trilha:N:p') viram convite para resgatar.
    const meus = outras[e] || [], pend = meus.filter((x) => /:p$/.test(String(x.conv_id))).length;
    const titulos = [t.title, ...meus.filter((x) => !/:p$/.test(String(x.conv_id))).sort((a, b) => String(a.conv_id).localeCompare(String(b.conv_id))).map((x) => x.title)].slice(0, 3);
    const sair = await linkSair(env, site, e);
    // registra antes de enviar: se duas rodadas se cruzarem, no pior caso o e-mail deixa de sair (nunca sai em dobro na mesma rodada)
    try { await db(env, 'events', { method: 'POST', prefer: 'return=minimal', body: [{ kind: 'recup_email', level: 'info', detail: `n:${n}|e:${h}` }] }); } catch (er) { continue; }
    try { if (await enviar(env, e, emailRecup(n, { titulos, pend, grau: grauDe(t.title), site, sair }), sair)) enviados++; } catch (er) {}
  }
  return { enviados, candidatos };
}

// Sair da lista: grava o evento (a sequência para) e desmarca o aceite na conta (best effort).
export async function sairDaLista(env, email) {
  const e = lower(email);
  await db(env, 'events', { method: 'POST', prefer: 'return=minimal', body: [{ kind: 'email_sair', level: 'info', detail: 'e:' + (await hashEmail(e)) }] });
  try {
    const users = await contas(env), u = users.get(e);
    if (u) await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users/${u.id}`, { method: 'PUT', headers: { apikey: env.SUPABASE_SERVICE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ user_metadata: { ...(u.user_metadata || {}), marketing: false, marketing_at: null } }) });
  } catch (er) {}
  return true;
}
