// Métricas de uso (Etapa 5B). Eventos anônimos: um número aleatório por navegador (sid), sem IP e sem e-mail.
// Só o evento "ativo" (pessoa logada, conferida pelo servidor) guarda o e-mail, para medir retenção e ligar a origem à conta.
// Cada navegador conta uma vez por etapa por dia (índice único em supabase/etapa5.sql).
// k -> maior "step" aceito.
export const KINDS = {
  visita: 0,          // abriu o site
  cta: 0,             // tocou na chamada principal ("Começar minha trilha")
  trilha_inicio: 0,   // viu a 1ª pergunta da trilha
  trilha_q: 7,        // respondeu a pergunta 1..7
  trilha_previa: 0,   // 11/12/2026: viu a 1ª indicação sem e-mail (visitante)
  trilha_passo: 5,    // 11/12/2026: depois do 1º ingresso: 1 = viu a página que explica a plataforma · 2 = viu "Como resgatar os outros 2" · 3 = abriu a conversa do 2º ingresso (Chat) · 4 = abriu os Filtros do 3º · 5 = viu a conclusão da Maratona (12/12/2026)
  trilha_resgate: 3,  // 11/12/2026 (Plano V5): resgatou o 2º (step 2; ref = atalho: manter, feijao+/-, emocao<letra>, livre) ou o 3º (step 3)
  trilha_email: 0,    // pediu o link por e-mail ou tocou em "Continuar com Google" no fim da trilha
  ativo: 0,           // esteve no site logado (guarda o e-mail)
  comunidade: 1,      // abriu a comunidade (0 = vitrine bloqueada, 1 = assinante lendo)
  sorteio: 1,         // usou o sorteio (0 = prévia da conta grátis, 1 = assinante)
  assinar: 0,         // abriu a tela da assinatura
  // Fase 2 do painel de inteligência (08/12/2026). Os que têm "ref" guardam o objeto do evento (filme, busca, filtro).
  limite: 0,          // conta grátis: acabaram as 3 indicações (apareceu o aviso de limite)
  paywall: 2,         // viu o paywall: 1 = depois das 3 indicações · 2 = prévia/recurso bloqueado
  bastidores: 0,      // abriu os bastidores de um filme (ref = título)
  onde: 0,            // abriu o "Onde assistir" de um filme (ref = título)
  busca: 0,           // buscou no catálogo (ref = o que digitou, até 60 letras)
  filtro: 0,          // usou um filtro (ref = filtro=valor)
  sorteado: 0,        // assinante: filme que saiu no sorteio (ref = título)
  avaliar: 2,         // 1 = 👍 · 2 = 👎 (ref = título)
  salvar: 0,          // salvou na lista (ref = título)
  boasvindas: 5,      // 10/12/2026 (Ciclo 2): primeiros passos do assinante: 0 = viu o quadro · 1 sorteou · 2 abriu o Perfil · 3 falou com o curador · 4 salvou · 5 escolheu o nome (11/12/2026)
  trilha_aval: 2,     // 10/12/2026: avaliou a indicação da trilha: 1 = combina · 2 = não combina (ref = título)
  uso: 0,            // 11/12/2026 (Ciclo 3): assinante usou um recurso (sorteio, salvar, avaliar, onde assistir, bastidores, chat, compartilhar). Guarda o e-mail, para o funil saber o 1º uso depois de assinar
  compartilhar: 3,    // 11/12/2026 (Ciclo 3): assinante compartilhou o card de um filme: 0 = imagem pelo celular · 1 = baixou a imagem · 2 = mandou o link da página do filme · 3 = sugeriu para a sessão (a dois/em grupo) (ref = título)
  indique_convite: 0, // 11/12/2026 (Plano do funil): viu o convite "Indique este achado" depois de um 👍 (ref = título)
  ab: 0,              // 11/12/2026: versão do teste A/B que o navegador viu (ref = "teste:A" ou "teste:B"; functions/_ab.js)
  filme_link: 0,      // 11/12/2026: alguém abriu a página de um filme compartilhado (/f/…; ref = título)
};
// Gravados só pelo servidor (o navegador não consegue mandar).
export const SERVER_KINDS = {
  checkout: 1,        // o Mercado Pago foi aberto (/api/subscribe deu certo): 0 = visitante · 1 = logado
};
// Eventos que guardam o e-mail (conferido pelo servidor, nunca vindo do navegador). ativo e uso só valem com login;
// assinar (abriu a tela da assinatura) guarda o e-mail quando a pessoa está logada (desde 11/12/2026, para o funil por conta).
export const EMAIL_KINDS = ['ativo', 'uso', 'assinar'];
export const LOGIN_KINDS = ['ativo', 'uso'];
// Eventos que precisam de um objeto (ref).
export const REF_KINDS = ['bastidores', 'onde', 'busca', 'filtro', 'sorteado', 'avaliar', 'salvar', 'trilha_aval', 'compartilhar', 'filme_link', 'ab', 'indique_convite'];
export const DEVICES = ['celular', 'tablet', 'computador'];
// Tipo de aparelho pelo navegador (sem guardar o navegador em si).
export const deviceOf = (ua = '') => /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua) ? 'tablet'
  : /Mobi|iPhone|iPod|Android|Windows Phone|BlackBerry|Opera Mini/i.test(ua) ? 'celular' : 'computador';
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
  if (s < 0 || s > KINDS[k] || (k === 'trilha_q' && s < 1) || ((k === 'paywall' || k === 'avaliar' || k === 'trilha_aval') && s < 1)) return null;
  const src = SOURCES.includes(b.src) ? b.src : 'direto';
  const row = { sid: b.sid, kind: k, step: s, day: spDay(), src };
  if (REF_KINDS.includes(k)) { const r = cleanRef(k, b.r); if (!r) return null; row.ref = r; }
  if (DEVICES.includes(b.dev)) row.dev = b.dev;
  return row;
}
// Objeto do evento: texto curto, sem quebras. Na busca, e-mails e números longos (telefone, CPF) são apagados.
export function cleanRef(k, r) {
  let t = String(r ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (k === 'busca') t = t.toLowerCase().replace(/[^\s@]+@[^\s@]+/g, '[e-mail]').replace(/\d[\d .-]{6,}\d/g, '[número]').slice(0, 60).trim();
  else t = t.slice(0, 120);
  return t.length >= (k === 'busca' ? 2 : 1) ? t : '';
}
// Origem da 1ª visita mandada pelo navegador -> linha da tabela visitors (supabase/etapa8.sql). null = nada útil.
const U = (v, n = 80) => { const t = String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, '').trim().toLowerCase().slice(0, n); return t || null; };
export function cleanAttr(a, sid, src) {
  if (!a || typeof a !== 'object' || !validSid(sid)) return null;
  const host = U(a.rf, 100);
  return {
    sid, src: SOURCES.includes(src) ? src : 'direto',
    utm_source: U(a.us), utm_medium: U(a.um), utm_campaign: U(a.uc), utm_content: U(a.ut), utm_term: U(a.uk),
    referrer: host && /^[a-z0-9.-]+$/.test(host) ? host : null,
    landing: typeof a.lp === 'string' && /^\/[\w\-./]*$/.test(a.lp) ? a.lp.slice(0, 80) : '/',
    dev: DEVICES.includes(a.dv) ? a.dv : null,
    first_day: /^\d{4}-\d{2}-\d{2}$/.test(a.d || '') && a.d <= spDay() ? a.d : spDay(),
  };
}
