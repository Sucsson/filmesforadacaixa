import { json } from '../_lib.js';
// Dados públicos que o site precisa para o login. Nada aqui é secreto.
// chat: se o chat com IA está ligado (existe a chave ANTHROPIC_API_KEY no Cloudflare).
export const onRequestGet = ({ env }) => json({ supabaseUrl: env.SUPABASE_URL, supabaseAnonKey: env.SUPABASE_ANON_KEY, chat: !!env.ANTHROPIC_API_KEY });
