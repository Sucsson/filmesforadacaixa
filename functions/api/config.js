import { json } from '../_lib.js';
// Dados públicos que o site precisa para o login. Nada aqui é secreto.
export const onRequestGet = ({ env }) => json({ supabaseUrl: env.SUPABASE_URL, supabaseAnonKey: env.SUPABASE_ANON_KEY });
