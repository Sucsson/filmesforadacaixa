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
