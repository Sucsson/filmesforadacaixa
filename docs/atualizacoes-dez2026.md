# PIPOCA COM FEIJÃO — DOCUMENTO DE ATUALIZAÇÕES E IMPLEMENTAÇÃO

## 1. COMANDO DE EXECUÇÃO — INSTRUÇÕES PRIORITÁRIAS AO CLAUDE

**Este documento contém as atualizações e melhorias solicitadas para o projeto Pipoca com Feijão. Sua tarefa é executar as implementações diretamente no projeto.**

Não se limite a analisar os requisitos, elaborar um planejamento ou apresentar sugestões. Examine a estrutura existente e implemente as funcionalidades descritas nas seções seguintes.

### 1.1. Antes de começar

- Examine a arquitetura do projeto, as páginas, os componentes, as funções e as integrações existentes.
- Entenda como o sistema funciona antes de modificar qualquer parte.
- Identifique quais funcionalidades já existem e como podem ser aproveitadas.
- Preserve os recursos que já estão funcionando.
- Evite duplicações, soluções improvisadas ou alterações desnecessárias na arquitetura.

### 1.2. Execução

Implemente as atualizações descritas neste documento, organizando o trabalho em etapas:

1. Identidade visual, catálogo e indicador de curadoria.
2. Cards, resenhas e participação da comunidade.
3. Chat Pergunte ao PCF e experiência mobile.
4. Personalização cinematográfica e Meu Perfil Cinematográfico.
5. Landing page, comunidade e assinatura.
6. Ajustes técnicos, responsividade e testes gerais.

A ordem das etapas pode ser adaptada quando houver dependências técnicas, mas nenhum requisito deve ser ignorado.

### 1.3. Diretrizes obrigatórias

- Faça as alterações diretamente no código e nos componentes existentes.
- Mantenha a identidade e as decisões de produto descritas neste documento.
- Priorize uma experiência consistente em computadores e celulares.
- Preserve dados, histórico de conversas, avaliações e informações dos usuários.
- Não utilize dados fictícios para simular funcionalidades reais.
- Não deixe botões ou controles sem funcionamento.
- Respeite as regras de créditos e monetização descritas neste documento.
- Não faça alterações destrutivas em banco de dados ou migrações sem necessidade e sem autorização.
- Proteja as informações pessoais e as conversas dos usuários.
- Utilize autonomia para resolver detalhes técnicos, mas não altere decisões de produto por conta própria.

Se algum requisito não puder ser implementado exatamente como descrito, explique a limitação técnica e apresente uma alternativa que preserve a intenção original.

### 1.4. Testes

Depois de implementar cada etapa:

- Teste as funcionalidades no desktop e no mobile.
- Verifique se os recursos anteriores continuam funcionando.
- Teste navegação, abertura de cards, resenhas, chat, envio e recebimento de mensagens.
- Verifique o comportamento dos créditos.
- Teste a persistência dos dados e das preferências.
- Confira o posicionamento dos elementos e os problemas de rolagem no celular.

Não considere uma funcionalidade concluída apenas porque sua interface foi criada. Ela precisa funcionar de verdade.

### 1.5. Relatório final

Ao terminar, apresente um relatório contendo:

1. Funcionalidades efetivamente implementadas.
2. Arquivos, páginas e componentes modificados.
3. Testes realizados e respectivos resultados.
4. Problemas encontrados e soluções adotadas.
5. Funcionalidades que não puderam ser concluídas e os motivos.
6. Dependências, configurações ou ações que ainda precisam de intervenção do usuário.

**Critério de conclusão:** as atualizações devem estar implementadas e testadas no projeto. Não basta entregar um diagnóstico, uma proposta ou um plano de execução.

Comece examinando o projeto e, em seguida, execute as implementações.

---

## 2. IDENTIDADE E POSICIONAMENTO DA MARCA

**Nome:** Pipoca com Feijão

**Frase de identidade:**

“Pra quem enjoou de pipoca com sal e quer ir além do feijão com arroz.”

**Posicionamento central:**

“Descubra o cinema para além do óbvio.”

O projeto deve transmitir a ideia de descoberta de filmes que fogem do convencional. Não se trata simplesmente de apresentar filmes obscuros, cult ou difíceis, mas de oferecer experiências cinematográficas inesperadas, curiosas e extraordinárias.

Os pilares da marca são:

- O inesperado.
- O desconhecido.
- O extraordinário.

**Princípio de curadoria:**

“Caos na combinação, critério na curadoria.”

A comunicação deve ter personalidade, humor e irreverência, sem perder a credibilidade cinematográfica.

Exemplos de linguagem:

- “Parece mentira, mas esse filme existe.”
- “Uma premissa dessas merece sua atenção.”
- “O algoritmo não trouxe? A gente trouxe.”

A identidade visual e textual deve explorar a brincadeira entre pipoca com sal e feijão com arroz: o habitual, o previsível e o convencional de um lado; a combinação inesperada e a descoberta cinematográfica do outro.

Não reduzir a marca a filmes estranhos. A proposta é despertar curiosidade e ampliar o repertório do público.

## 3. INDICADOR DE CURADORIA — GRAU DE FEIJÃO

Criar um indicador chamado **Grau de Feijão**, com escala de 1/10 a 10/10.

O indicador deve estar presente em todos os filmes do catálogo e ser visível diretamente nos cards, sem exigir que o usuário abra a página individual do filme.

A escala representa o quanto o filme se distancia do cinema convencional:

- **1/10:** filme mais próximo das convenções cinematográficas.
- **10/10:** filme extremamente inesperado, incomum ou distante dos padrões convencionais.

O indicador não representa qualidade, nota ou avaliação do filme. Representa o grau de afastamento do convencional.

### Filmes sugeridos pela comunidade

Quando um usuário sugerir um filme, poderá indicar um Grau de Feijão.

Essa indicação deve ficar visível apenas no painel administrativo enquanto o filme estiver em análise.

Caso o título seja aprovado e incorporado ao catálogo, o indicador passa a ser exibido publicamente no card.

## 4. CARDS, RESENHAS E INTERAÇÃO DA COMUNIDADE

### 4.1. Abertura das resenhas

Ao clicar no ícone de nuvem presente no card de um filme, as resenhas devem ser expandidas logo abaixo do próprio card.

A abertura deve acontecer sem redirecionamento e sem recarregar a página.

A transição deve ser suave. O card original deve assumir um formato mais compacto, preservando título, ano e informações essenciais.

### 4.2. Destaque para a quantidade de resenhas

A quantidade de resenhas deve receber destaque visual, com uma aparência dourada, iluminada ou comemorativa.

O destaque deve existir mesmo quando houver apenas uma resenha.

Exemplo:

“⭐ 1 resenha sobre este filme!”

A contagem deve ser atualizada automaticamente conforme novas resenhas forem publicadas.

### 4.3. Exibição de spoilers

- Resenhas sem spoilers devem aparecer integralmente.
- Resenhas com spoilers devem começar ocultas.
- Utilizar o aviso: “⚠ Contém spoiler · toque para ler”.
- Ao clicar, o usuário poderá revelar o conteúdo.

Preservar as funcionalidades existentes de curtir, responder e denunciar.

### 4.4. Organização do conteúdo

A prioridade de organização deve ser:

1. Card compacto do filme.
2. Destaque da quantidade de resenhas.
3. Resenhas já publicadas.
4. Discussões e interações.
5. Formulário “Sua resenha” ao final.

A participação da comunidade deve ter prioridade visual sobre o formulário de contribuição.

### 4.5. Conceito de card colecionável

A apresentação dos filmes pode explorar a inspiração visual de cards colecionáveis, como os do FIFA Ultimate Team.

A intenção é transmitir a sensação de coleção, participação e reconhecimento da comunidade.

O card deve valorizar a participação dos usuários, inclusive por meio de indicadores de atividade e contribuições.

## 5. CHAT — PERGUNTE AO PCF

### 5.1. Identidade e apresentação

Ao abrir o chat, utilizar o título:

**“Pergunte ao PCF”**

Abaixo da quantidade de créditos, organizar melhor as possibilidades de navegação e interação.

Evitar excesso de botões com perguntas predefinidas. O objetivo é incentivar o usuário a conversar e escrever suas próprias perguntas.

Sugestões prontas podem existir como ponto de partida, mas não devem limitar a interação.

### 5.2. Personalidade do chat

O chat deve funcionar como um curador de cinema que conversa, interpreta e demonstra conhecimento.

Não deve parecer um robô que associa palavras-chave a listas genéricas de filmes.

A experiência deve ser curiosa, envolvente, contextualizada e progressiva.

### 5.3. Chat minimizado

Quando o chat estiver minimizado ou oculto, manter um símbolo flutuante de pipoca.

O símbolo deve ser uma pequena pipoca usando fones de ouvido.

Posicionar o ícone um pouco abaixo da seta de voltar ao topo, mantendo espaçamento visual suficiente entre os dois controles.

Os dois elementos devem funcionar de maneira independente.

## 6. DESCOBERTA CINEMATOGRÁFICA PERSONALIZADA

O chat deve compreender a experiência cinematográfica que o usuário procura antes de recomendar filmes.

Não deve produzir listas prematuramente.

### 6.1. Entender antes de recomendar

O sistema deve conduzir uma conversa interpretativa, com perguntas naturais e progressivas.

Deve investigar o que despertou o interesse do usuário em filmes que ele assistiu, mencionou ou avaliou.

Por exemplo, quando alguém menciona *Borgman*, o chat não deve presumir automaticamente que a pessoa quer outro filme do mesmo gênero ou com a mesma temática.

Deve procurar entender o que chamou a atenção: manipulação, desconforto, ambiguidade, personagens enigmáticos, ameaça, comportamentos estranhos ou outros elementos que realmente tenham despertado interesse.

Esses exemplos não devem ser tratados como respostas presumidas. O chat precisa descobrir o que o próprio usuário valoriza.

### 6.2. Recomendações

Depois de compreender o desejo cinematográfico, apresentar no máximo dois filmes por solicitação.

As recomendações devem ser contextualizadas, explicando por que cada filme pode proporcionar a experiência procurada.

Cada indicação personalizada deve consumir um crédito.

### 6.3. Aprendizado progressivo

O sistema deve considerar:

- Recomendações anteriores.
- Filmes salvos.
- Filmes avaliados.
- Conversas anteriores.
- Preferências identificadas.
- Restrições explícitas.
- Reações às recomendações.
- Filmes que o usuário gostou ou não gostou.

Não repetir recomendações já apresentadas.

Respeitar as restrições do usuário e evitar gêneros, características ou abordagens que ele tenha manifestado não gostar.

O sistema deve aprender progressivamente, refinando sua compreensão a cada interação.

## 7. MEU PERFIL CINEMATOGRÁFICO

Criar uma área personalizada dentro da conta do usuário, chamada:

**Meu Perfil Cinematográfico**

Essa área deve apresentar uma análise qualitativa e evolutiva do gosto cinematográfico do usuário, construída a partir das conversas com o chat Pergunte ao PCF.

A intenção é fazer com que o usuário perceba que o sistema está compreendendo suas preferências de maneira cada vez mais profunda.

O perfil deve funcionar como uma espécie de retrato cinematográfico em constante evolução.

### 7.1. O que o sistema deve identificar

**1. Experiências emocionais procuradas**

Identificar quais sensações o usuário demonstra buscar ou apreciar no cinema.

Exemplos:

- Desconforto.
- Inquietação.
- Surpresa.
- Perplexidade.
- Tensão psicológica.
- Melancolia.
- Contemplação.
- Ambiguidade.
- Mistério.
- Absurdo.
- Provocação intelectual.
- Estranheza.
- Imprevisibilidade.

A lista não é fechada.

É importante distinguir emoções que o usuário procura deliberadamente, emoções que apreciou em filmes específicos e emoções que apenas discutiu durante uma conversa.

**2. Premissas e ideias que despertam interesse**

Identificar conceitos e situações narrativas que costumam despertar curiosidade.

Exemplos:

- Manipulação e controle.
- Situações aparentemente normais que se tornam absurdas.
- Personagens enigmáticos.
- Realidades ambíguas.
- Acontecimentos inexplicáveis.
- Premissas moralmente desconcertantes.
- Situações provocativas ou imprevisíveis.

**3. Características narrativas e estéticas**

Identificar afinidades relacionadas a:

- Ritmo.
- Construção narrativa.
- Atmosfera.
- Personagens.
- Ambiguidade.
- Humor.
- Surrealismo.
- Desfechos.
- Direção e estilo visual.

**4. Afinidades e rejeições**

Registrar o que o usuário demonstra apreciar e o que prefere evitar.

**5. Filmes que ajudam a explicar o perfil**

Utilizar filmes reais que o usuário tenha mencionado, assistido, salvo ou avaliado.

As interpretações devem estar apoiadas em evidências das conversas, sem inventar preferências.

### 7.2. Apresentação do perfil

O sistema pode apresentar uma síntese em linguagem natural.

Exemplo ilustrativo:

“Estamos começando a perceber que você gosta de filmes que transformam situações aparentemente comuns em experiências desconcertantes. Você parece se interessar por narrativas que não entregam todas as respostas e deixam uma sensação de inquietação mesmo depois dos créditos.”

O exemplo não deve ser apresentado automaticamente como verdade sobre qualquer usuário. O texto precisa refletir o histórico real de cada pessoa.

O perfil deve ser tratado como uma hipótese em evolução, e não como uma definição imutável.

### 7.3. Participação do usuário

Permitir que o usuário:

- Confirme uma percepção.
- Corrija uma interpretação.
- Rejeite uma característica atribuída.
- Acrescente nuances às suas preferências.

O perfil deve evoluir com essas correções.

### 7.4. Separação entre chat e perfil

O chat continua funcionando normalmente, com conversas e consumo de créditos.

O Meu Perfil Cinematográfico será uma área separada, que apresenta uma síntese do conhecimento acumulado pelo sistema.

**Consultar o perfil não deve consumir créditos.**

A atualização do perfil deve ser um processamento interno do sistema, e não uma nova conversa cobrada do usuário.

As conversas e preferências individuais devem permanecer privadas e não podem ser expostas a outros usuários.

### 7.5. Diretriz estratégica

O diferencial do PCF não está apenas em recomendar filmes raros ou desconhecidos.

Está em compreender por que determinada experiência cinematográfica marcou alguém e utilizar esse entendimento para encontrar a próxima experiência certa.

Gostar de *Borgman*, por exemplo, não significa necessariamente querer assistir a outro filme do mesmo gênero. O sistema precisa compreender o que realmente despertou interesse naquele filme antes de buscar a próxima indicação.

**O chat conversa. O sistema aprende. O perfil revela o que foi aprendido.**

## 8. SUGESTÃO DE FILMES PELA COMUNIDADE

Ao clicar no botão de sugerir um filme, remover a frase:

“Conhece um filme que leva feijão?”

Substituir por:

**“Compartilhe com a comunidade um título curioso, insólito, inusitado.”**

Adicionar um campo ou botão opcional para que o usuário explique por que está sugerindo aquele filme.

A indicação de Grau de Feijão feita pelo usuário deve permanecer privada no painel administrativo durante a análise.

Se o filme for aprovado e adicionado ao catálogo, o indicador passa a ser exibido publicamente.

## 9. LANDING PAGE — ANTES DO LOGIN

### 9.1. Comunidade PCF

Alterar o título da seção para:

**“Comunidade PCF”**

Reorganizar a apresentação dos benefícios da comunidade exatamente nesta ordem:

1. Resenha dos usuários.
2. Discussões e pontos de vista.
3. Top 10 Filmes da comunidade.
4. Melhores escritores.
5. Ranking da comunidade (sistema de crédito).
6. Reconhecimento dos Membros.

### 9.2. Ajustes de apresentação

- Corrigir o espaçamento entre o botão “Começar minha trilha” e a apresentação da comunidade.
- Remover a seção de sugestões de filmes localizada no final da página.
- Modernizar o card de benefícios da assinatura exibido quando o usuário clica para assinar o catálogo completo.

O botão de assinatura deve utilizar exatamente o texto:

**“ASSINAR ACERVO COMPLETO”**

## 10. NAVEGAÇÃO E EXPERIÊNCIA MOBILE

### 10.1. Retorno ao catálogo

Quando o usuário estiver dentro da área da comunidade pelo celular, o botão de comunidade deve se transformar em um botão clicável com o texto:

**“VOLTAR AO CATÁLOGO”**

Ao clicar, o usuário deve retornar diretamente ao catálogo.

### 10.2. Atualização da página

Ao atualizar ou recarregar a página, o sistema deve iniciar no topo.

Corrigir o comportamento atual em que a página retorna posicionada aproximadamente na metade do conteúdo.

### 10.3. Botão flutuante do chat

Corrigir o arrasto do botão flutuante do chat no celular.

O movimento deve ser suave e responder corretamente ao toque, sem confundir o gesto de arrastar o botão com a rolagem normal da página.

O botão deve permanecer dentro dos limites da tela.

### 10.4. Rolagem durante as conversas

Corrigir o comportamento em que a página sofre um salto ou rolagem inesperada para baixo quando o usuário envia uma pergunta pelo chat no celular.

Requisitos:

- Preservar a posição da página principal.
- Fazer com que as novas mensagens sejam roladas dentro da área do chat.
- Impedir que o envio de uma mensagem provoque uma rolagem automática da página inteira.
- Garantir continuidade suave tanto durante o envio quanto durante o recebimento das respostas.

A experiência deve ser estável e confortável, especialmente em dispositivos móveis.

## 11. CRÉDITOS E MONETIZAÇÃO

### 11.1. Referência de custo

Considerar como estimativa inicial de planejamento:

- 1 crédito equivale a 1 mensagem.
- 40 créditos mensais por assinante.
- Custo máximo estimado de R$ 1,40 por assinante.
- Assinatura de referência: R$ 9,99.

Esses valores são estimativas e precisam ser validados com os custos reais dos modelos, do processamento e da extensão das conversas.

### 11.2. Recomendações personalizadas

Cada indicação personalizada de filme deve consumir um crédito.

### 11.3. Meu Perfil Cinematográfico

A consulta ao perfil cinematográfico não deve consumir créditos.

A atualização interna do perfil também não deve gerar uma cobrança adicional.

As conversas normais continuam obedecendo ao sistema de créditos existente.

Não alterar as regras de monetização sem respeitar essas definições.

## 12. DIRETRIZ ESTRATÉGICA CENTRAL DO PRODUTO

O Pipoca com Feijão não deve ser apenas um catálogo de filmes diferentes.

A proposta é construir uma experiência de descoberta cinematográfica que combine:

- Curadoria.
- Participação da comunidade.
- Reconhecimento dos usuários.
- Personalização.
- Aprendizado sobre o gosto cinematográfico de cada pessoa.

O sistema precisa compreender que duas pessoas podem gostar do mesmo filme por motivos completamente diferentes.

O objetivo não é encontrar simplesmente outro filme parecido com aquele que o usuário gostou, mas descobrir qual aspecto daquela experiência despertou seu interesse e utilizar essa informação para encontrar algo novo.

O projeto deve transmitir ao usuário a sensação de que suas conversas têm continuidade, que o sistema aprende com elas e que suas recomendações se tornam progressivamente mais precisas.

**A grande proposta do PCF é transformar a descoberta de filmes em uma experiência pessoal, curiosa e continuamente renovada.**

---

## 13. CHECKLIST GERAL DE IMPLEMENTAÇÃO

### Identidade e catálogo

- Preservar o nome Pipoca com Feijão e sua frase de identidade.
- Manter o posicionamento de descoberta para além do óbvio.
- Implementar o Grau de Feijão em todos os cards.
- Garantir que o indicador represente distância do convencional, não qualidade.

### Cards e comunidade

- Expandir resenhas abaixo do card, sem navegação.
- Compactar o card durante a expansão.
- Destacar a quantidade de resenhas.
- Ocultar spoilers até o clique.
- Preservar curtidas, respostas e denúncias.
- Priorizar resenhas e discussões antes do formulário.
- Explorar a identidade de cards colecionáveis.

### Chat e personalização

- Implementar o título Pergunte ao PCF.
- Melhorar a organização das sugestões de conversa.
- Criar o ícone de pipoca com fones no chat minimizado.
- Implementar conversa interpretativa antes das recomendações.
- Limitar recomendações a dois filmes por solicitação.
- Consumir um crédito por indicação personalizada.
- Evitar recomendações repetidas.
- Respeitar preferências e restrições.
- Utilizar o histórico para aprender progressivamente.

### Meu Perfil Cinematográfico

- Criar uma área própria dentro da conta.
- Analisar emoções, premissas, características narrativas e estéticas.
- Identificar afinidades e rejeições.
- Utilizar filmes reais do histórico como referências.
- Apresentar interpretações como hipóteses evolutivas.
- Permitir confirmação e correção pelo usuário.
- Manter o perfil privado.
- Não cobrar créditos pela consulta ou atualização interna.

### Sugestões de filmes

- Substituir o texto antigo do botão de sugestão.
- Adicionar campo opcional para justificar a sugestão.
- Manter o Grau de Feijão sugerido privado durante a análise.
- Exibir o indicador publicamente somente após aprovação.

### Landing page

- Alterar o título para Comunidade PCF.
- Reorganizar os seis benefícios na ordem especificada.
- Corrigir espaçamento da apresentação da comunidade.
- Remover a seção de sugestões no final da página.
- Modernizar o card de assinatura.
- Utilizar o texto ASSINAR ACERVO COMPLETO.

### Navegação e mobile

- Implementar VOLTAR AO CATÁLOGO na comunidade mobile.
- Fazer a página iniciar no topo após atualização.
- Posicionar corretamente o ícone do chat minimizado.
- Corrigir o arrasto do botão flutuante.
- Corrigir saltos de rolagem durante conversas.
- Garantir que novas mensagens rolem dentro do chat.

### Validação final

- Testar todas as funcionalidades no desktop.
- Testar todas as funcionalidades no celular.
- Verificar persistência dos dados.
- Verificar regras de créditos.
- Verificar funcionamento das interações.
- Garantir que nenhuma funcionalidade existente tenha sido prejudicada.
- Apresentar relatório final de execução.

**FIM DO DOCUMENTO — IMPLEMENTAR OS REQUISITOS ACIMA, SEGUINDO O COMANDO DE EXECUÇÃO DA PRIMEIRA SEÇÃO.**
