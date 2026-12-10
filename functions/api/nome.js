import { json, getUser } from '../_lib.js';
import { salvarNome } from '../_nome.js';
// POST { nick }: escolhe ou troca o nome de usuário da conta (único; usado em todo o site). Veja functions/_nome.js.
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  let b = {}; try { b = await request.json(); } catch (e) {}
  try {
    const r = await salvarNome(env, user.email, b.nick);
    return json(r, r.ok ? 200 : r.msg && /em uso/.test(r.msg) ? 409 : 400);
  } catch (e) {
    return json({ error: 'falha', msg: 'Não consegui salvar agora. Tente de novo em instantes.' }, 500);
  }
};
