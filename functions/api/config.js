import { json } from '../_lib.js';
import { REWARDS } from '../_creditos.js';
import { CONVERSA } from '../_comunidade.js';
import { configPublica } from '../_ab.js';
// Dados públicos que o site precisa. Nada aqui é secreto.
// chat: se o chat com IA está ligado (existe a chave ANTHROPIC_API_KEY no Cloudflare).
// google: se o login com Google está ligado no Supabase (Authentication > Providers > Google). O botão só aparece
//   quando estiver ligado, e o site ainda o esconde em navegadores de apps (Instagram etc.), onde o Google bloqueia.
// Identificação do vendedor (SELLER_NAME, SELLER_DOC, SELLER_ADDRESS): fora do ar a pedido do André (08/12/2026) até o MEI/endereço comercial;
// as variáveis continuam no Cloudflare. Para voltar: devolver o campo seller aqui e o bloco/script em termos.html (ver docs/PLANO.md).
let GCACHE = { at: 0, on: false };
async function googleOn(env) {
  if (Date.now() - GCACHE.at < 5 * 60e3) return GCACHE.on;
  let on = false;
  try {
    const r = await fetch(`${env.SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: env.SUPABASE_ANON_KEY } });
    if (r.ok) { const j = await r.json(); on = !!(j && j.external && j.external.google); }
  } catch (e) {}
  GCACHE = { at: Date.now(), on };
  return on;
}
export const onRequestGet = async ({ env }) => json({
  supabaseUrl: env.SUPABASE_URL,
  supabaseAnonKey: env.SUPABASE_ANON_KEY,
  chat: !!env.ANTHROPIC_API_KEY,
  google: await googleOn(env),
  ab: configPublica(), // teste A/B ligado (functions/_ab.js) ou null
  // ID do cliente Google (é público; o segredo fica só no Supabase). Com ele, a tela do Google mostra pipocacomfeijao.com.br.
  googleClientId: String(env.GOOGLE_CLIENT_ID || '').replace(/\s+/g, ''),
  // Recompensas públicas (a de HYPAR é sigilosa e não sai daqui).
  rewards: { gift: REWARDS.GIFT, anual: REWARDS.ANUAL, mensal: REWARDS.MENSAL, discussion: CONVERSA ? REWARDS.DISCUSSION : 0, discussionPeople: REWARDS.DISCUSSION_PEOPLE, firstReview: REWARDS.FIRST_REVIEW, firstLines: REWARDS.FIRST_REVIEW_LINHAS, review: REWARDS.REVIEW, referral: REWARDS.REFERRAL },
});
