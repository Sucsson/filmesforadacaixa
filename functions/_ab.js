// Testes A/B (briefing do funil, seção 14; aprovado pelo André em 11/12/2026).
// UM teste por vez. Cada navegador cai sempre na mesma versão (A ou B), pelo número aleatório do navegador
// (o mesmo das métricas), sem login e sem dado pessoal. A métrica principal é quem ASSINA e fica (não só quem clica).
//
// Para ligar um teste: ativo: true e a data de início (AAAA-MM-DD, horário de Brasília). Para encerrar: ativo: false
// (o resultado continua no Painel). Mudanças: [seletor CSS, texto] — troca o último texto de cada elemento encontrado.
export const TESTES = [
  {
    id: 'cta1',
    nome: 'Texto do botão principal da página inicial',
    ativo: false,
    inicio: '',
    versoes: {
      A: { nome: 'Descubra gratuitamente', mudancas: [] }, // A = como está no site
      B: { nome: 'Descubra seu próximo filme', mudancas: [['.hrb[data-trilha]', 'Descubra seu próximo filme']] },
    },
  },
  // 11/12/2026 (Plano de execução do funil, 5.1): o botão do documento como versão B. DESLIGADO (ligar um teste por vez).
  {
    id: 'cta2',
    nome: 'Botão principal: "Descobrir meus 3 filmes grátis"',
    ativo: false, // 11/12/2026: encerrado no mesmo dia; o André adotou "Descobrir meus 3 filmes grátis" como texto do site (home enxuta)
    inicio: '2026-12-11',
    versoes: {
      A: { nome: 'Descubra gratuitamente', mudancas: [] },
      B: { nome: 'Descobrir meus 3 filmes grátis', mudancas: [['.hrb[data-trilha]', 'Descobrir meus 3 filmes grátis']] },
    },
  },
];

export const testeAtivo = () => TESTES.find((t) => t.ativo) || null;

// Mesma conta no navegador (public/app.js, abVersao): FNV-1a de "id:sid", par = A, ímpar = B.
export function versao(id, sid) {
  let h = 0x811c9dc5;
  const s = id + ':' + sid;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h % 2 ? 'B' : 'A';
}

// O que vai para o navegador (/api/config): só o teste ligado e as mudanças de cada versão.
export const configPublica = () => { const t = testeAtivo(); return t ? { id: t.id, versoes: Object.fromEntries(Object.entries(t.versoes).map(([k, v]) => [k, v.mudancas])) } : null; };

// Amostra mínima por versão antes de dizer qualquer coisa.
export const MIN_VISITANTES = 200;

// Teste de duas proporções (z). Devolve { z, p } (p bilateral).
export function zTeste(x1, n1, x2, n2) {
  if (!n1 || !n2) return { z: 0, p: 1 };
  const p = (x1 + x2) / (n1 + n2), se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  if (!se) return { z: 0, p: 1 };
  const z = (x2 / n2 - x1 / n1) / se;
  const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2);
  const q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return { z, p: Math.min(1, 2 * q) };
}

// Resultado de um teste. rows: métricas desde o início ({ sid, kind, step, email, ref });
// pagos/cancelados: e-mails com pagamento aprovado / assinatura cancelada desde o início; dono: e-mails a ignorar.
export function resultado(teste, rows, pagos = [], cancelados = [], dono = []) {
  const vSid = new Map();
  for (const r of rows) if (r.kind === 'ab' && String(r.ref).startsWith(teste.id + ':') && !vSid.has(r.sid)) vSid.set(r.sid, String(r.ref).split(':')[1]);
  const fora = new Set(dono.map((e) => String(e).toLowerCase()));
  const V = {};
  for (const k of Object.keys(teste.versoes)) V[k] = { visitantes: new Set(), trilha: new Set(), q7: new Set(), previa: new Set(), assinatura: new Set(), contas: new Set() };
  const emailV = new Map();
  for (const r of rows) {
    const v = vSid.get(r.sid); if (!v || !V[v]) continue;
    const g = V[v];
    if (r.kind === 'ab') g.visitantes.add(r.sid);
    if (r.kind === 'trilha_inicio') g.trilha.add(r.sid);
    if (r.kind === 'trilha_q' && r.step === 7) g.q7.add(r.sid);
    if (r.kind === 'trilha_previa') g.previa.add(r.sid);
    if (r.kind === 'assinar') g.assinatura.add(r.sid);
    const e = r.email && String(r.email).toLowerCase();
    if (e && !fora.has(e) && (r.kind === 'ativo' || r.kind === 'uso' || r.kind === 'assinar')) { if (!emailV.has(e)) emailV.set(e, v); }
  }
  for (const [e, v] of emailV) V[v].contas.add(e);
  const P = new Set(pagos.map((e) => String(e).toLowerCase())), C = new Set(cancelados.map((e) => String(e).toLowerCase()));
  const out = {};
  for (const [k, g] of Object.entries(V)) {
    const assinaram = [...g.contas].filter((e) => P.has(e)), cancelaram = assinaram.filter((e) => C.has(e));
    out[k] = { nome: teste.versoes[k].nome, visitantes: g.visitantes.size, trilha: g.trilha.size, q7: g.q7.size, previa: g.previa.size, contas: g.contas.size, telaAssinatura: g.assinatura.size, assinaram: assinaram.length, cancelaram: cancelaram.length, ficaram: assinaram.length - cancelaram.length };
  }
  const a = out.A, b = out.B;
  const comp = (campo) => zTeste(a[campo], a.visitantes, b[campo], b.visitantes);
  const pouco = !a || !b || a.visitantes < MIN_VISITANTES || b.visitantes < MIN_VISITANTES;
  const principal = a && b ? comp('ficaram') : { p: 1, z: 0 }, entrada = a && b ? comp('trilha') : { p: 1, z: 0 };
  let veredito;
  if (pouco) veredito = `Ainda inconclusivo: cada versão precisa de pelo menos ${MIN_VISITANTES} visitantes.`;
  else if (principal.p < 0.05) veredito = `Versão ${principal.z > 0 ? 'B' : 'A'} traz mais assinantes que ficam (diferença confiável).`;
  else if (entrada.p < 0.05) veredito = `Versão ${entrada.z > 0 ? 'B' : 'A'} leva mais gente à trilha, mas ainda não há diferença confiável em assinaturas.`;
  else veredito = 'Sem diferença confiável entre as versões até agora.';
  return { versoes: out, pValor: { assinantes: principal.p, trilha: entrada.p }, pouco, veredito };
}
