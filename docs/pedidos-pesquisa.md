# Pedidos padrão para o ChatGPT e o Gemini (08/12/2026)

A pesquisa de títulos e a conferência de "onde assistir" ficam com o ChatGPT e o Gemini; completar as informações do acervo fica com o Claude.
As respostas são coladas em **Painel › Catálogo › Sugestões e importação › 📥 Importar pesquisa** (`functions/_importar.js`, `/api/admin/importar`).
Filmes novos entram na fila de Sugestões (o dono gera o card e aprova); a conferência de "onde assistir" atualiza `functions/_onde.js` por commit.

## Pedido 1: pesquisar filmes novos

```
Você é pesquisador de cinema do Pipoca com Feijão, um catálogo de filmes com premissas extraordinárias: ideias que fogem do óbvio, de qualquer gênero e de qualquer país (não precisam ser sombrios nem "cult"). O assinante precisa conseguir assistir: priorize filmes disponíveis no Brasil, em qualquer plataforma (as pequenas e de nicho valem tanto quanto as grandes), ou de fácil acesso no exterior.

Tarefa: sugira [QUANTIDADE] filmes [TEMA OPCIONAL, ex.: "de loop temporal", "asiáticos", "comédias absurdas"].

Regras:
1. Só filmes que realmente existem. Confira ano, título original e país. Se não tiver certeza de um dado, escreva "?" no campo, nunca invente.
2. "Por que foge do óbvio": uma frase sobre a PREMISSA, sem spoiler (nada de final, reviravolta ou segredo da trama).
3. Onde assistir: confira na página da própria plataforma, no Brasil. Não use JustWatch. Liste só plataformas confirmadas hoje; se for aluguel, compra ou grátis, escreva entre parênteses depois do nome, ex.: "Prime Video (aluguel)". Se não achar nenhuma, escreva "não encontrado".
4. Não repita filmes muito conhecidos do grande público (ex.: Matrix, A Origem, Clube da Luta).

Responda APENAS com o bloco abaixo, um filme por linha, campos separados por " | ", sem texto antes ou depois:

PCF-IMPORT v1
TÍTULO NO BRASIL | TÍTULO ORIGINAL | ANO | PAÍS(ES) | GÊNERO(S) | DURAÇÃO EM MINUTOS (ou "série") | POR QUE FOGE DO ÓBVIO | ONDE ASSISTIR NO BRASIL (plataformas separadas por ";") | DATA DA CONFERÊNCIA (AAAA-MM-DD) | PÁGINA CONFERIDA (link da plataforma ou "—")
FIM
```

## Pedido 2: conferir onde assistir (de 30 em 30 títulos)

```
Você é pesquisador do Pipoca com Feijão. Confira onde cada filme da lista abaixo está disponível HOJE no Brasil (assinatura, aluguel, compra ou grátis), olhando a página da própria plataforma. Não use JustWatch. Plataformas pequenas e de nicho contam. Se for aluguel, compra ou grátis, escreva entre parênteses depois do nome, ex.: "Prime Video (aluguel)"; assinatura não precisa. Se não encontrar em nenhuma, escreva "não encontrado". Nunca invente.

Lista:
[TÍTULOS, UM POR LINHA, COMO "Título (ano)"]

Responda APENAS com o bloco abaixo, um filme por linha, campos separados por " | ", sem texto antes ou depois. Repita o título exatamente como veio na lista:

PCF-IMPORT v1 ONDE
TÍTULO (ANO) | ONDE ASSISTIR NO BRASIL (plataformas separadas por ";") | DATA DA CONFERÊNCIA (AAAA-MM-DD) | PÁGINA CONFERIDA (link ou "—")
FIM
```
