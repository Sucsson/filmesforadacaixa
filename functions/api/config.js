import { json } from '../_lib.js';
// Dados públicos que o site precisa. Nada aqui é secreto.
// chat: se o chat com IA está ligado (existe a chave ANTHROPIC_API_KEY no Cloudflare).
// seller: identificação do vendedor exigida para comércio eletrônico (variáveis SELLER_NAME, SELLER_DOC, SELLER_ADDRESS).
export const onRequestGet = ({ env }) => json({
  supabaseUrl: env.SUPABASE_URL,
  supabaseAnonKey: env.SUPABASE_ANON_KEY,
  chat: !!env.ANTHROPIC_API_KEY,
  seller: { name: env.SELLER_NAME || 'André Simantob', doc: env.SELLER_DOC || '', address: env.SELLER_ADDRESS || '' },
});
