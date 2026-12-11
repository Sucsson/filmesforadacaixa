import { json, db, adminEmails } from '../../_lib.js';
import { TESTES, resultado } from '../../_ab.js';
// Painel › Funil › 🧪 Testes A/B: cada teste que já começou, com as duas versões lado a lado.
// Lê as métricas (navegador por navegador), os pagamentos aprovados e os cancelamentos desde o início do teste.
const KINDS = 'ab,trilha_inicio,trilha_q,trilha_previa,ativo,uso,assinar';
async function todas(env, path, max = 50) { // o Supabase devolve no máximo 1.000 linhas por vez
  const out = [];
  for (let i = 0; i < max; i++) {
    const rows = (await db(env, `${path}&limit=1000&offset=${i * 1000}`)) || [];
    out.push(...rows); if (rows.length < 1000) break;
  }
  return out;
}
export const onRequestGet = async ({ env }) => {
  const testes = [];
  for (const t of TESTES) {
    const base = { id: t.id, nome: t.nome, ativo: t.ativo, inicio: t.inicio, versoes: Object.fromEntries(Object.entries(t.versoes).map(([k, v]) => [k, v.nome])) };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t.inicio || '')) { testes.push({ ...base, resultado: null }); continue; }
    try {
      const [rows, pagos, canc] = await Promise.all([
        todas(env, `metrics?day=gte.${t.inicio}&kind=in.(${KINDS})&select=sid,kind,step,email,ref&order=id.asc`),
        todas(env, `payments?status=eq.approved&date_created=gte.${t.inicio}&select=email`),
        todas(env, `sub_history?status_to=eq.cancelled&created_at=gte.${t.inicio}&select=email`),
      ]);
      testes.push({ ...base, resultado: resultado(t, rows, pagos.map((x) => x.email).filter(Boolean), canc.map((x) => x.email).filter(Boolean), adminEmails(env)) });
    } catch (e) { testes.push({ ...base, erro: String(e.message || e).slice(0, 160) }); }
  }
  return json({ testes });
};
