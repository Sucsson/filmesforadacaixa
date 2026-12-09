// Segunda camada do Painel: toda rota /api/admin/* exige a ficha do Painel (cabeçalho x-painel), obtida com a passkey
// ou um código de reserva, presa à sessão de login (sair e entrar de novo pede a passkey outra vez) (functions/api/painel-2fa.js). Só vale quando já existe passkey cadastrada e a proteção
// não foi desligada no Cloudflare (PAINEL_2FA_DESLIGADO = 1). Quem não é dono segue para a rota, que responde 403.
import { json, getUser, isAdmin } from '../../_lib.js';
import { protegido, sessaoValida, sessaoDoLogin } from '../../_painel2fa.js';

export const onRequest = async ({ request, env, next }) => {
  if (request.method === 'OPTIONS') return next();
  if (!(await protegido(env))) return next();
  const user = await getUser(request, env).catch(() => null);
  if (!isAdmin(user, env)) return next();
  if (await sessaoValida(env, request.headers.get('x-painel'), sessaoDoLogin(request))) return next();
  return json({ error: '2fa', msg: 'Confirme com a passkey para usar o Painel.' }, 401);
};
