import { json, getUser, isAdmin } from '../../_lib.js';
import { loadBase } from '../../_negocio_dados.js';
import { projecaoPlanos } from '../../_planos_painel.js';
import { onRequestGet as migracao } from './migracao.js';
// Painel › Assinantes › 📅 Mensal × Anual (09/12/2026): quem está em cada plano, próximas cobranças e projeção por plano.
// As renovações já agendadas na conta do CNPJ vêm de /api/admin/migracao (consulta o Mercado Pago); se ela falhar,
// a projeção sai sem elas e avisa (agendadasOk = false).
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  try {
    const now = Date.now();
    const [{ B, missing }, mig] = await Promise.all([
      loadBase(env, now),
      migracao({ request, env }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    const agendadas = mig && Array.isArray(mig.lista) ? mig.lista : [];
    return json({ ...projecaoPlanos(B, agendadas), agendadasOk: !!mig, missing, jaPagaram: Object.keys(B.first).length });
  } catch (e) {
    return json({ error: 'falha', msg: String(e.message || e).slice(0, 200) }, 500);
  }
};
