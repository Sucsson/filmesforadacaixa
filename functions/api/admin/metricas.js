import { json, getUser, isAdmin, adminEmails, rpc } from '../../_lib.js';
import { SOURCE_LABEL } from '../../_metricas.js';
// Painel do dono: métricas do funil, contas novas, comunidade, créditos, chat e retenção (?d=7|30|90).
// Tudo é somado no banco (supabase/etapa5.sql, função fdc_metrics). As contas do dono ficam de fora.
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const d = Math.max(1, Math.min(365, parseInt(new URL(request.url).searchParams.get('d'), 10) || 30));
  // o dono pode ter mais de um e-mail (ex.: o do Google com pontos): todos ficam de fora
  const skip = [...new Set(adminEmails(env).flatMap((e) => [e, e.replace(/^([^@+]*)(\+[^@]*)?@(gmail|googlemail)\.com$/, (m, u) => u.replace(/\./g, '') + '@gmail.com')]))];
  try {
    const m = await rpc(env, 'fdc_metrics', { p_days: d, p_skip: skip });
    return json({ ...m, labels: SOURCE_LABEL });
  } catch (e) {
    return json({ missing: true, error: String(e).slice(0, 160) });
  }
};
