// Métricas de uso (Etapa 5B). Eventos anônimos: um número aleatório por navegador (sid), sem IP e sem e-mail.
// Só o evento "ativo" (pessoa logada, conferida pelo servidor) guarda o e-mail, para medir retenção e ligar a origem à conta.
// Cada navegador conta uma vez por etapa por dia (índice único em supabase/etapa5.sql).
// k -> maior "step" aceito.
export const KINDS = {
  visita: 0,          // abriu o site
  cta: 0,             // tocou na chamada principal ("Começar minha trilha")
  trilha_inicio: 0,   // viu a 1ª pergunta da trilha
  trilha_q: 7,        // respondeu a pergunta 1..7
  trilha_email: 0,    // pediu o link por e-mail ou tocou em "Continuar com Google" no fim da trilha
  ativo: 0,           // esteve no site logado (guarda o e-mail)
  comunidade: 1,      // abriu a comunidade (0 = vitrine bloqueada, 1 = assinante lendo)
  sorteio: 1,         // usou o sorteio (0 = prévia da conta grátis, 1 = assinante)
  assinar: 0,         // abriu a tela da assinatura
};
// De onde a pessoa chegou na primeira visita.
export const SOURCES = ['instagram', 'facebook', 'tiktok', 'whatsapp', 'google', 'youtube', 'indicacao', 'outro', 'direto'];
export const SOURCE_LABEL = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', whatsapp: 'WhatsApp', google: 'Google', youtube: 'YouTube', indicacao: 'Link de indicação', outro: 'Outros sites', direto: 'Direto / sem origem' };
// Dia no horário de Brasília (AAAA-MM-DD).
export const spDay = (t = Date.now()) => new Date(t - 3 * 3600e3).toISOString().slice(0, 10);
export const validSid = (s) => typeof s === 'string' && /^[A-Za-z0-9]{16,40}$/.test(s);

// Valida um evento vindo do navegador. Devolve a linha para o banco ou null.
export function cleanEvent(b) {
  if (!b || typeof b !== 'object') return null;
  const k = String(b.k || '');
  if (!(k in KINDS) || !validSid(b.sid)) return null;
  const s = Number.isInteger(b.s) ? b.s : 0;
  if (s < 0 || s > KINDS[k] || (k === 'trilha_q' && s < 1)) return null;
  const src = SOURCES.includes(b.src) ? b.src : 'direto';
  return { sid: b.sid, kind: k, step: s, day: spDay(), src };
}
