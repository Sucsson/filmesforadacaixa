import { json, getUser, isAdmin, adminEmails, rpc } from '../../_lib.js';
import { SOURCE_LABEL } from '../../_metricas.js';
// Painel do dono: conferência da coleta de dados (Fase 2 do painel de inteligência). ?d=1..90
// Mostra o que está sendo registrado (eventos, origem/UTM, aparelho, histórico de assinatura, pagamentos, cortesias),
// para o dono comparar com o que ele mesmo fez no site. Tudo somado no banco (supabase/etapa8.sql, fdc_coleta).
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const d = Math.max(1, Math.min(90, parseInt(new URL(request.url).searchParams.get('d'), 10) || 7));
  const skip = [...new Set(adminEmails(env).flatMap((e) => [e, e.replace(/^([^@+]*)(\+[^@]*)?@(gmail|googlemail)\.com$/, (m, u) => u.replace(/\./g, '') + '@gmail.com')]))];
  try {
    return json({ ...(await rpc(env, 'fdc_coleta', { p_days: d, p_skip: skip })), labels: SOURCE_LABEL });
  } catch (e) {
    return json({ missing: true, error: String(e).slice(0, 160) });
  }
};
