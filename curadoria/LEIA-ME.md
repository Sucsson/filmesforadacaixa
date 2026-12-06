# Curadoria e fichas (feitas em lotes)

## Curadoria (functions/_curadoria.js)
Lotes em `curadoria/cur*.py`, lista `L` de tuplas:
`(índice_no_catálogo, premissas, experiências, etiqueta, pergunta, premissa)` — só os 3 primeiros campos são obrigatórios; os 3 últimos podem ser `''`.
- Premissas (1 ou 2 letras, a principal primeiro): E e se…? · T tempo fora de ordem · R realidades alternativas · A amores incomuns · I jogos de identidade · X o impossível acontece · S experimentos sociais · D destinos improváveis · M mundos imaginários
- Experiências (1 a 3 letras): r dar boas risadas · a se apaixonar · i sair inspirado · p pensar na vida · s se surpreender · g ficar intrigado · e se emocionar · v viajar sem sair do lugar · b ficar de boca aberta · c assistir acompanhado
Gerar: `python3 curadoria/build.py`

## Fichas (functions/_fichas.js)
Lotes em `curadoria/fichas/lote*.py`, dicionário `F = {índice: dict(...)}`.
Campos: cl clima · ri ritmo · av avisos de conteúdo · su sustos (só terror/suspense) · co companhia · pq para quem é · nq para quem não é · pa parecido com · tr trilha · mf músicas famosas · fi final (só quando ajuda, sem spoiler) · cf confiança ("baixa"/"média"; omitir = alta) · nota (opcional)
Sem spoilers. Se não conhecer bem o filme, use cf="baixa" e seja genérico em vez de inventar.
Gerar: `python3 curadoria/fichas/build.py`

## Ficha técnica (functions/_tecnica.js) — Etapa 3A
Lotes em `curadoria/tecnica/lote*.py`, dicionário `F = {índice: dict(...)}`. O chat só afirma o que está aqui.
Campos (todos opcionais; omita o que não souber):
- di direção · ro roteiro
- el elenco principal: protagonistas primeiro, separados por `;`, cada um como `Nome (trabalhos conhecidos)`. Para animação, `Animação: vozes originais de ...`
- ps participações menores (pontas, coadjuvantes conhecidos)
- pr prêmios e indicações importantes · ba baseado em (livro, conto, peça, história real) · cu uma curiosidade de produção
- cf confiança: "média" ou "baixa" (omitir = alta)
Regra de ouro: na dúvida, deixe o campo de fora. Nunca invente participações, prêmios ou relações.
Gerar: `python3 curadoria/tecnica/build.py` (o chat cruza diretores e atores repetidos entre filmes do catálogo sozinho).

## Adaptações literárias (functions/_adaptacoes.js) — Etapa 4
Lista em `curadoria/adaptacoes.py`: `(índice, começo do título no catálogo, tipo, obra, autor)`.
- Tipos: romance · novela · conto · contos · livro · não ficção · memórias.
- Só entra o que é CONFIRMADO (filme creditado como baseado no livro/conto). Mangá, HQ, peça de teatro, refilmagem e "inspirado livremente" ficam de fora. Na dúvida, deixe de fora.
- Ao fazer um lote de ficha técnica, se o campo `ba` for um livro, romance, novela ou conto confirmado, acrescente também aqui.
Gerar: `python3 curadoria/adaptacoes_build.py` (confere se o título de cada índice bate com o catálogo).

## Data de inclusão (functions/_inclusao.js) — Etapa 4
Mural "Recém-adicionados na semana". Ao incluir um filme novo no catálogo, registre `"Título": "AAAA-MM-DD"` em `functions/_inclusao.js`.
Os 506 títulos do acervo inicial (`curadoria/acervo-inicial.json`) não têm data e nunca aparecem como novidade. O teste `tests/etapa4a.test.mjs` falha se um filme novo ficar sem data.
