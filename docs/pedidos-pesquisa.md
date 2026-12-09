# Pedidos padrão para o ChatGPT, o Gemini e o Grok (08/12/2026)

Lista de 57 serviços para procurar (André, 08/12/2026) incluída nos dois pedidos; os nomes estão em `PLATAFORMAS` (`functions/_vod.js`) e os apelidos em `functions/_importar.js`.

A pesquisa de títulos e a conferência de "onde assistir" ficam com o ChatGPT, o Gemini e o Grok; completar as informações do acervo fica com o Claude.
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

Procure em TODAS estas plataformas (e em outras que encontrar no Brasil):
- Generalistas: Netflix; Amazon Prime Video; HBO Max; Disney+; Apple TV; Paramount+; Globoplay; Claro video; Claro tv+.
- Independente, autoral e curadoria: MUBI; Belas Artes à La Carte; Reserva Imovision; Filmicca; Looke; Oldflix; MovieSaints; DOCSVILLE; DocAlliance Films; True Story; Eventive; Pijama Films; Lente Curta+; Takflix.
- Especializadas e internacionais: Cultpix; Dekkoo; Kocowa; Hoichoi; Sun Nxt; Tencent Video; Shahid VIP; Curiosity Stream; Magellan TV; Crunchyroll; Revry; WOW Presents Plus; BroadwayHD; GOSPEL PLAY; Univer Video; KableOne; Bloodstream; FOUND TV; MovieMe.
- Gratuitas, com anúncios ou acesso aberto: Plex; Pluto TV; Runtime; Mercado Play; NetMovies; Libreflix; Filmzie; Artiflix; Artify; CaixaForum+; TV Brasil Play; JustWatch TV Beta.
- Lojas (aluguel/compra): Apple TV Store; Amazon Video; Paramount+ Premium.
Escreva o nome da plataforma como está nesta lista. Nas lojas, diga se é aluguel ou compra, ex.: "Apple TV Store (aluguel)". O JustWatch TV Beta é uma plataforma de filmes; o site/agregador JustWatch continua NÃO valendo como fonte.

Responda APENAS com o bloco abaixo, um filme por linha, campos separados por " | ", sem texto antes ou depois:

PCF-IMPORT v1
TÍTULO NO BRASIL | TÍTULO ORIGINAL | ANO | PAÍS(ES) | GÊNERO(S) | DURAÇÃO EM MINUTOS (ou "série") | POR QUE FOGE DO ÓBVIO | ONDE ASSISTIR NO BRASIL (plataformas separadas por ";") | DATA DA CONFERÊNCIA (AAAA-MM-DD) | PÁGINA CONFERIDA (link da plataforma ou "—")
FIM
```

## Pedido 2: conferir onde assistir + se é +18 (de 30 em 30 títulos)

Fonte do texto: `functions/_pedidos.js` (botão 📋 Copiar pedido em Painel › Sugestões e importação).

```
Você é pesquisador do Pipoca com Feijão. Confira onde cada filme da lista abaixo está disponível HOJE no Brasil (assinatura, aluguel, compra ou grátis), olhando a página da própria plataforma. Não use JustWatch. Plataformas pequenas e de nicho contam. Se for aluguel, compra ou grátis, escreva entre parênteses depois do nome, ex.: "Prime Video (aluguel)"; assinatura não precisa. Se não encontrar em nenhuma, escreva "não encontrado". Nunca invente.

Diga também se a CLASSIFICAÇÃO INDICATIVA do filme no Brasil é 18 ("não recomendado para menores de 18 anos", do Ministério da Justiça / ClassInd). Só vale a classificação do Brasil: nunca converta a de outro país (R, NC-17 etc.) nem deduza pelo conteúdo. Se for 18, escreva "+18" na última coluna; se não for, ou se não tiver certeza, deixe a última coluna em branco, mas mantenha as 5 colunas (a linha termina com " | ").

Procure em TODAS estas plataformas (e em outras que encontrar no Brasil):
- Generalistas: Netflix; Amazon Prime Video; HBO Max; Disney+; Apple TV; Paramount+; Globoplay; Claro video; Claro tv+.
- Independente, autoral e curadoria: MUBI; Belas Artes à La Carte; Reserva Imovision; Filmicca; Looke; Oldflix; MovieSaints; DOCSVILLE; DocAlliance Films; True Story; Eventive; Pijama Films; Lente Curta+; Takflix.
- Especializadas e internacionais: Cultpix; Dekkoo; Kocowa; Hoichoi; Sun Nxt; Tencent Video; Shahid VIP; Curiosity Stream; Magellan TV; Crunchyroll; Revry; WOW Presents Plus; BroadwayHD; GOSPEL PLAY; Univer Video; KableOne; Bloodstream; FOUND TV; MovieMe.
- Gratuitas, com anúncios ou acesso aberto: Plex; Pluto TV; Runtime; Mercado Play; NetMovies; Libreflix; Filmzie; Artiflix; Artify; CaixaForum+; TV Brasil Play; JustWatch TV Beta.
- Lojas (aluguel/compra): Apple TV Store; Amazon Video; Paramount+ Premium.
Escreva o nome da plataforma como está nesta lista. Nas lojas, diga se é aluguel ou compra, ex.: "Apple TV Store (aluguel)". O JustWatch TV Beta é uma plataforma de filmes; o site/agregador JustWatch continua NÃO valendo como fonte.

A lista de filmes vem no fim deste pedido (ou na minha próxima mensagem), um filme por linha, como "Título (ano)". Se a lista tiver mais de 30 filmes, responda em grupos de 30: mande só os 30 primeiros num bloco completo (PCF-IMPORT … FIM) e espere eu escrever "continue" para mandar os 30 seguintes, até acabar.

Responda APENAS com o bloco abaixo, um filme por linha, campos separados por " | ", sem texto antes ou depois. Repita o título exatamente como veio na lista:

PCF-IMPORT v1 ONDE
TÍTULO (ANO) | ONDE ASSISTIR NO BRASIL (plataformas separadas por ";") | DATA DA CONFERÊNCIA (AAAA-MM-DD) | PÁGINA CONFERIDA (link ou "—") | +18 (só se for 18 no Brasil; senão, em branco)
FIM
```

## Pedido 3: classificação indicativa brasileira (de 30 em 30 títulos)

O Painel copia este pedido (só o pedido, sem nomes de filmes) em **Painel › Catálogo › 🔞 Classificação › 📋 Copiar pedido**: cole na IA e, logo abaixo, a lista de filmes. Com mais de 30 filmes, a IA responde de 30 em 30 (escreva "continue"). Cole cada resposta em 📥 Importar pesquisa. Regras: `functions/_ci.js`.

```
Você é pesquisador do Pipoca com Feijão. Para cada filme da lista abaixo, informe a CLASSIFICAÇÃO INDICATIVA BRASILEIRA (a do Ministério da Justiça, conhecida como ClassInd): L (livre), 10, 12, 14, 16 ou 18.

Regras:
1. Só vale a classificação do Brasil. Nunca converta a de outro país (EUA: G, PG, PG-13, R, NC-17; Reino Unido; etc.) e nunca deduza pelo conteúdo do filme.
2. Fontes aceitas: a consulta pública da Classificação Indicativa do Ministério da Justiça, o Diário Oficial da União, a página do filme numa plataforma brasileira (Netflix, Prime Video, Globoplay, MUBI, Looke…) ou o material da distribuidora no Brasil. Diga qual fonte usou.
3. Se o filme nunca foi classificado no Brasil, escreva "não classificado". Se não conseguir confirmar, escreva "não confirmado". Nunca invente.
4. Se fontes brasileiras discordarem (ex.: cinema 14, plataforma 16), escreva a mais recente e cite as duas na coluna da fonte.
5. Série: a classificação da série (ou da 1ª temporada).
6. Se a lista tiver mais de 30 filmes, responda em grupos de 30: mande só os 30 primeiros num bloco completo (PCF-IMPORT … FIM) e espere eu escrever "continue" para mandar os 30 seguintes, até acabar.

A lista de filmes vem no fim deste pedido (ou na minha próxima mensagem), um filme por linha, como "Título (ano)".

Responda APENAS com o bloco abaixo, um filme por linha, campos separados por " | ", sem texto antes ou depois. Repita o título exatamente como veio na lista:

PCF-IMPORT v1 CLASSIFICACAO
TÍTULO (ANO) | CLASSIFICAÇÃO (L, 10, 12, 14, 16, 18, "não classificado" ou "não confirmado") | FONTE (ex.: "ClassInd", "Netflix Brasil", "DOU 2019") | DATA DA CONFERÊNCIA (AAAA-MM-DD)
FIM
```
