// "Sugerir correção" (pedido do André, 08/12/2026): quem está logado avisa que um filme do catálogo
//   grau     -> merece outro Grau de Feijão (1 a 10)
//   classind -> tem a classificação indicativa errada (L, 10, 12, 14, 16, 18 ou NC = não classificado no Brasil)
//   onde     -> está num streaming que o catálogo não mostra (nome da plataforma + tipo de acesso)
// Nada muda sozinho: o dono confere no Painel (Catálogo › Correções) e aplica ou recusa. Tabela: supabase/etapa13.sql.
import CATALOG from './_catalog.js';
import { CI_TODOS } from './_ci.js';
import { TIPOS } from './_vod.js';

export const CORR = { LIMITE_DIA: 20, NOTA_MAX: 300, PLAT_MAX: 60, KINDS: ['grau', 'classind', 'onde'] };
const TITULOS = new Set(CATALOG.map((d) => d[0]));
const limpa = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// -> { film, kind, value, tipo, note } ou { error }
export function validarCorrecao(b) {
  const film = String(b && b.film || '');
  if (!TITULOS.has(film)) return { error: 'filme' };
  const kind = String(b.kind || '');
  if (!CORR.KINDS.includes(kind)) return { error: 'tipo' };
  const note = limpa(b.note, CORR.NOTA_MAX);
  if (/https?:\/\/|www\./i.test(note)) return { error: 'link' };
  let value = '', tipo = null;
  if (kind === 'grau') { const n = Math.round(Number(b.value)); if (!(n >= 1 && n <= 10)) return { error: 'valor' }; value = String(n); }
  if (kind === 'classind') { value = String(b.value || '').toUpperCase(); if (value === 'LIVRE') value = 'L'; if (!CI_TODOS.includes(value)) return { error: 'valor' }; }
  if (kind === 'onde') {
    value = limpa(b.value, CORR.PLAT_MAX); if (value.length < 2 || /https?:\/\/|www\./i.test(value)) return { error: 'valor' };
    tipo = TIPOS.includes(b.tipo) ? b.tipo : 'assinatura';
  }
  return { film, kind, value, tipo, note: note || null };
}

// ---------- aplicar "onde assistir" (Painel): acrescenta a plataforma ao que já está confirmado, sem apagar nada ----------
export function adicionarOnde(fileText, titulo, plat, hoje) {
  const i = fileText.indexOf('export default ');
  if (i < 0) throw new Error('formato inesperado em _onde.js');
  const head = fileText.slice(0, i), obj = JSON.parse(fileText.slice(i + 15).replace(/;\s*$/, ''));
  const prev = obj[titulo] || {}, quando = hoje.split('-').reverse().join('/');
  const br = (Array.isArray(prev.br) ? prev.br : []).filter((p) => p.s !== plat.s);
  br.push({ s: plat.s, t: plat.t, src: `Aviso de usuário conferido pelo dono no Painel (${quando})` });
  const e = { ...prev, at: hoje, br };
  delete e.div;
  if (prev.div) e.nota = `Antes: ${prev.div}`.slice(0, 400);
  obj[titulo] = e;
  const body = Object.entries(obj).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
  return `${head}export default {\n${body}\n};\n`;
}
