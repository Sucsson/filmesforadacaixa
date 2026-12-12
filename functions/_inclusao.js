// Data de inclusão de cada filme no catálogo (Etapa 4: mural "Recém Adicionados do Mês", últimos 30 dias).
// O acervo inicial (os 506 títulos de curadoria/acervo-inicial.json, migrados em 04/12/2026) não tem data:
// ele não conta como novidade, para o mural nunca simular lançamentos.
// AO INCLUIR UM FILME NOVO em functions/_catalog.js, acrescente aqui: "Título exatamente como no catálogo": "AAAA-MM-DD".
// (tests/etapa4a.test.mjs falha se um título novo ficar sem data.)
export const JANELA_DIAS = 30;
export default {
  "O Ensaio (2022)": "2026-12-07",
  "American Vandal (2017)": "2026-12-07",
  "Como Seria se…? (2022)": "2026-12-11",
  "Interestelar (2014)": "2026-12-12",
};
