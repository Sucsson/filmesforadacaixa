// Membros online (08/12/2026): cada aba do site manda um sinal por minuto (só quando está visível).
// Online = sinal nos últimos ONLINE_MIN minutos. Tabela presence (supabase/etapa14.sql). Anônimo: sid do navegador + tipo de conta.
export const PRES = { ONLINE_MIN: 2, INTERVALO_S: 60, KINDS: ['visitante', 'gratis', 'assinante'], PAGINAS: ['catalogo', 'comunidade', 'chat', 'trilha', 'outra'] };
export function limparSinal(b) {
  const sid = String(b && b.sid || '');
  if (!/^[A-Za-z0-9]{16,40}$/.test(sid)) return null;
  const kind = PRES.KINDS.includes(b.k) ? b.k : 'visitante';
  const page = PRES.PAGINAS.includes(b.p) ? b.p : 'outra';
  return { sid, kind, page };
}
// rows: [{ kind, page, last_seen }] -> resumo dos que estão online
export function contarOnline(rows, now = Date.now()) {
  const lim = now - PRES.ONLINE_MIN * 60e3;
  const on = (rows || []).filter((r) => Date.parse(r.last_seen) >= lim);
  const por = (k, lista) => Object.fromEntries(lista.map((x) => [x, on.filter((r) => r[k] === x).length]));
  return { total: on.length, tipos: por('kind', PRES.KINDS), paginas: por('page', PRES.PAGINAS), min: PRES.ONLINE_MIN };
}
