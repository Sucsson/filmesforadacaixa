# Plano de Execução · Funil de Vendas e Conversão (recebido do André em 11/12/2026; versão atualizada às 12:48)

> Texto original (convertido do .docx). O que foi feito e as decisões estão em `docs/PLANO.md`, seção "Plano de Execução · Funil de Vendas e Conversão".

**Projeto:** Pipoca com Feijão (pipocacomfeijao.com.br)\
**Objetivo:** Reestruturar a jornada de descoberta, onboarding e
checkout para maximizar a conversão de visitantes em assinantes do
Acervo Completo (com foco no Plano Anual) e aumentar a retenção nos
primeiros 30 dias.\
Inspiração Estratégica: Product-Led Growth (PLG), micro-compromissos via
quiz interativo, revelação emocional personalizada (\"Momento Aha!\") e
ancoragem de valor antes do paywall.

# 1. Diagnóstico Executivo do Cenário Atual

## 1.1. Ativos de Conversão Já Existentes (Manter e Potencializar)

-   **Identidade Verbal e Conceito Único:** A assinatura *\"Critério na
    > curadoria e caos na combinação\"* e a métrica **Grau de Feijão**
    > (escala de 1 a 10 que mede o quanto o filme foge do convencional,
    > sem confundir com nota de qualidade) diferenciam o produto de
    > agregadores comuns.

-   **Mecanismo de Entrada via Quiz:** A trilha gratuita de 7 perguntas
    > (\~1 minuto) é a melhor porta de entrada possível para gerar
    > micro-compromisso antes de pedir cadastro ou cartão.

-   **Artefato Visual de Entrega:** O formato de **ingresso
    > personalizado** para a primeira indicação (com motivo da
    > curadoria, ficha técnica, nota IMDb e Grau de Feijão) cria
    > percepção de valor artesanal e alta compartilhabilidade.

-   **Ticket Acessível e Garantia:** Plano Anual a R\$ 99,90 à vista
    > (R\$ 8,33/mês --- economia de 35% sobre o Mensal de R\$ 12,90/mês)
    > com garantia de arrependimento de 7 dias.

## 1.2. Gargalos e Vazamentos no Funil Atual (O que Corrigir)

-   **Dispersão de Foco na Primeira Dobra (Paradoxo da Escolha):** A
    > home atual expõe simultaneamente menus administrativos/logados
    > (*Painel de Controle*, *Meu perfil*, *Carteira*, *Planos*,
    > *Entrar*), funcionalidades futuras (*Desafio do Mês*), sorteios,
    > blocos repetidos do mesmo ingresso de exemplo e filtros avançados.
    > O visitante não tem um caminho único e óbvio.

-   **Alinhamento de Expectativa sobre \"Onde Assistir\":** O Pipoca com
    > Feijão é uma curadoria que indica em quais plataformas oficiais os
    > filmes estão, mas não exibe os filmes. Sem deixar isso cristalino
    > antes da assinatura (e explicando que a disponibilidade é
    > conferida periodicamente e pode variar entre assinatura, aluguel
    > ou compra), há risco de frustração e pedido de reembolso.

-   **Atrito Psicológico nos Créditos do Chat:** Informar logo na
    > proposta de valor que cada mensagem ao curador consome 1 crédito
    > (10 no Mensal, 20 no Anual) pode soar como \"taxímetro ligado\",
    > freando o entusiasmo pelo recurso mais diferenciado do produto.

-   **Fricção Técnica e Financeira no Checkout:** A exigência de usar no
    > site o mesmo e-mail da conta do Mercado Pago e a cobrança anual
    > exclusivamente à vista (sem parcelamento no cartão ou opção direta
    > via Pix na assinatura) criam abandono na última etapa.

-   **Ausência de Prova Social Específica e Prévia do Acervo:** Faltam
    > depoimentos reais de assinantes, trechos de resenhas da comunidade
    > e uma amostra visual clara do que existe além das 3 indicações
    > gratuitas para justificar o upgrade.

# 2. Arquitetura do Novo Funil de Conversão (5 Etapas)

## Etapa 1: Topo de Funil --- Landing Page de Foco Único

-   **Meta:** Fazer o visitante clicar para iniciar o quiz de 7
    > perguntas nos primeiros 10 segundos.

-   **Ações de Execução:**

    -   **Limpeza do Cabeçalho (Header):** Para visitantes não logados,
        > exibir apenas a marca *Pipoca com Feijão*, um link discreto
        > para *Como funciona* / *Planos* e o botão *Entrar*. Ocultar
        > itens de usuário logado (*Carteira*, *Painel de Controle*,
        > *Meu Perfil*) e badges de recursos futuros (*Em breve*) da
        > dobra principal.

    -   **Hero Section Direta:**

        -   Headline: *\"Descubra o cinema que foge do óbvio.\"*

        -   Subheadline: *\"Responda 7 perguntas rápidas (1 minuto) e
            > receba 3 indicações feitas sob medida para o seu momento
            > --- com o motivo de cada escolha e onde assistir.\"*

        -   CTA Primário Único: **\"Descobrir meus 3 filmes grátis\"**
            > (botão de alto contraste).

    -   **Prova de Conceito Visual:** Exibir apenas **uma** instância
        > limpa do exemplo de ingresso (*O Anjo Exterminador*, 1962) ao
        > lado ou logo abaixo da dobra, eliminando a duplicação do mesmo
        > card ao longo da página.

## Etapa 2: Onboarding Interativo --- O Quiz de 7 Perguntas (Micro-Compromissos)

-   **Meta:** Maximizar a taxa de conclusão do quiz (\>75%) e criar
    > senso de diagnóstico personalizado.

-   **Ações de Execução:**

    -   **Barra de Progresso Visível:** Indicar claramente *Pergunta X
        > de 7* com micro-textos dinâmicos de reforço (ex.:
        > *\"Calibrando seu Grau de Feijão\...\"*, *\"Buscando premissas
        > fora do comum\...\"*).

    -   **Tela de Transição / Processamento (2 a 3 segundos):** Antes de
        > pedir e-mail ou entregar o resultado, exibir uma tela animada
        > de curadoria (*\"Cruzando suas respostas com mais de 500
        > filmes de 40+ países\...\"*) para aumentar o valor percebido
        > do diagnóstico.

    -   **Captura de Lead Sem Atrito (Login sem Senha / Google):**
        > Solicitar apenas o e-mail (com envio de link mágico) ou login
        > com 1 clique via Google para liberar o ingresso e salvar o
        > histórico, deixando o opt-in de newsletter claro e sem
        > poluição visual.

## Etapa 3: Meio de Funil --- A Revelação Emocional (\"Momento Aha!\")

-   **Meta:** Entregar valor real imediato e despertar o desejo de
    > explorar o restante do catálogo.

-   **Ações de Execução:**

    -   **Entrega em Dois Tempos:**

        -   **Indicação 1 de 3 em formato de Ingresso Colecionável:**
            > Com título, país, ano, duração, nota IMDb, selos de
            > premissa/emoção, indicador visual do **Grau de Feijão**,
            > justificativa personalizada (\"Por que escolhemos este
            > filme para você\") e onde assistir.

        -   **Indicações 2 e 3 via Curador no Chat:** Apresentar as
            > outras duas recomendações dentro da interface de conversa
            > com o curador, demonstrando na prática como o chat
            > funciona e permitindo uma interação guiada gratuita.

    -   **Clareza sobre Plataformas (\"Onde Assistir\"):** Inserir um
        > selo informativo elegante e transparente: *\"Somos uma
        > curadoria: indicamos onde assistir nas plataformas oficiais
        > (streaming, aluguel ou compra). Não exibimos os filmes no
        > site.\"*

## Etapa 4: Pré-Paywall e Oferta --- Ancoragem de Valor e Fechamento

-   **Meta:** Converter o usuário engajado logo após consumir as 3
    > indicações grátis ou ao tentar explorar o catálogo/filtros
    > bloqueados.

-   **Ações de Execução:**

    -   **Gatilho Contextual de Upgrade:** Quando o usuário clicar em
        > *\"Ver mais filmes parecidos\"*, tentar usar os filtros
        > avançados (*Premissa*, *Emoção*, *Grau de Feijão*) ou esgotar
        > as 3 indicações grátis, abrir uma tela de transição mostrando
        > o que ele desbloqueia imediatamente:

        -   Catálogo completo com +500 títulos curados de +40 países.

        -   Indicações e sorteios ilimitados.

        -   Acesso ao Curador no Chat + Perfil Cinematográfico
            > evolutivo.

        -   Comunidade PCF (resenhas, selo HYPAR e ranking mensal).

    -   **Reestruturação da Comunicação dos Créditos do Chat:** Em vez
        > de enfatizar limites, posicionar os créditos como **bônus de
        > engajamento**: *\"Inclui 20 sessões de conversa com o curador
        > no Plano Anual (10 no Mensal) --- e você ganha mais créditos
        > sempre que publicar uma resenha ou indicar um amigo.\"*

    -   **Apresentação de Planos com Ancoragem Forte:** O site público e
        > o paywall devem exibir **apenas os 2 planos oficiais**, sem
        > nenhuma menção pública a planos ou ofertas de fundador
        > (tratados exclusivamente de forma pessoal e à parte). Destacar
        > visualmente o **Plano Anual** com selo *\"Mais escolhido ·
        > Economize 35%\"*: **R\$ 8,33/mês** (cobrado R\$ 99,90/ano à
        > vista) vs. **Plano Mensal**: **R\$ 12,90/mês**.

    -   **Otimização do Checkout (Mercado Pago / Pix):** Simplificar o
        > aviso sobre o e-mail do Mercado Pago em um componente visual
        > amigável: *\"Dica rápida: use o mesmo e-mail da sua conta
        > Mercado Pago para aprovação instantânea.\"* Avaliar
        > habilitação de pagamento via Pix recorrente/avulso ou
        > parcelamento no cartão no gateway para reduzir abandono por
        > cobrança à vista. Reforçar os 3 selos de segurança abaixo do
        > botão de compra: *Acesso liberado na hora*, *Garantia de 7
        > dias com reembolso integral* e *Cancele quando quiser*.

## Etapa 5: Pós-Venda, Retenção e Loop Viral

-   **Meta:** Garantir que o novo assinante tenha sua primeira grande
    > descoberta nas primeiras 48 horas e convide novos usuários.

-   **Ações de Execução:**

    -   **Checklist de Boas-Vindas (Primeiros 3 Passos):** Logo após a
        > confirmação do pagamento, exibir 3 ações rápidas: (1) Salvar 1
        > filme na lista *\"Quero ver\"*, (2) Enviar a primeira pergunta
        > ao Curador, (3) Definir nome de usuário para a Comunidade.

    -   **E-mail de Onboarding e Recuperação de Abandono:**

        -   *Para quem fez o quiz e não assinou:* Sequência de 3 e-mails
            > em 7 dias enviando 1 dica extra alinhada ao perfil do
            > quiz, explicando o Grau de Feijão na prática e oferecendo
            > o link direto para desbloquear o acervo.

        -   *Para novos assinantes:* E-mail imediato com link de acesso
            > direto (sem senha) e curadoria semanal temática para
            > manter o hábito de uso.

    -   **Loop de Indicação (Member-Get-Member):** Destacar o link de
        > indicação (*\"Indique um amigo cinéfilo e ganhe +10 créditos
        > no chat quando ele assinar\"*) dentro do Perfil
        > Cinematográfico e após cada avaliação positiva de filme.

# 3. Roadmap de Implementação por Sprints

  -----------------------------------------------------------------------
  Sprint            Foco Principal    Entregáveis       Métrica de
                                      Concretos         Sucesso (KPI)
  ----------------- ----------------- ----------------- -----------------
  **Sprint 1        **Enxugamento da  Remover menus de  Taxa de início do
  (Semanas 1--2)**  Home e Fluxo do   usuário logado da quiz e taxa de
                    Quiz**            home pública;     conclusão das 7
                                      eliminar          perguntas.
                                      duplicação do     
                                      card de exemplo;  
                                      destacar CTA      
                                      único para o quiz 
                                      de 7 perguntas;   
                                      adicionar tela de 
                                      carregamento      
                                      personalizado     
                                      antes do          
                                      resultado.        

  **Sprint 2        **Paywall, Planos Redesign da tela  Taxa de conversão
  (Semanas 3--4)**  e Checkout**      de planos com     de leads do quiz
                                      ancoragem visual  para assinantes
                                      no Anual; remover pagos e proporção
                                      menções a plano   Anual vs. Mensal.
                                      de fundador da    
                                      grade pública e   
                                      consolidar a      
                                      ancoragem entre   
                                      Plano Anual e     
                                      Plano Mensal;     
                                      reescrever copy   
                                      dos créditos do   
                                      chat; melhorar    
                                      aviso de e-mail   
                                      do Mercado Pago e 
                                      selos de          
                                      garantia.         

  **Sprint 3        **Prova Social,   Adicionar 3--5    Ativação nas
  (Semanas 5--6)**  Transparência e   depoimentos reais primeiras 48h,
                    Pós-Venda**       e exemplos de     redução de
                                      resenhas na       pedidos de
                                      home/paywall;     reembolso e taxa
                                      incluir selo      de retenção no
                                      claro sobre       D30.
                                      \"Onde            
                                      assistir\"; criar 
                                      checklist de      
                                      ativação          
                                      pós-pagamento e   
                                      automação de 3    
                                      e-mails de        
                                      recuperação de    
                                      carrinho/quiz.    
  -----------------------------------------------------------------------

# 4. Checklist de Acompanhamento de Execução

-   **Home & Navegação:** Ocultar itens exclusivos de assinantes para
    > visitantes deslogados e manter apenas 1 CTA primário na dobra
    > inicial.

    > **Limpeza Visual:** Remover a repetição do exemplo de ingresso (*O
    > Anjo Exterminador*) para que apareça apenas uma vez como
    > demonstração.

    > **Quiz:** Implementar indicador de progresso claro (1/7 a 7/7) e
    > tela intermediária de \"curadoria em andamento\" antes da captura
    > de e-mail.

    > **Alinhamento de Expectativa:** Deixar explícito na home, no
    > ingresso e no FAQ que o site é um serviço de curadoria e indicação
    > de plataformas (não streaming próprio).

    > **Copy de Créditos:** Reformular a explicação dos créditos do chat
    > para destacar benefícios e formas gratuitas de ganhar créditos
    > (resenhas e indicações).

    > **Estrutura de Preços:** Remover qualquer menção pública a
    > \'Mensal de Fundador\' da grade de planos do site e consolidar a
    > ancoragem apenas entre Plano Anual (R\$ 8,33/mês) e Plano Mensal
    > (R\$ 12,90/mês).

    > **Checkout:** Simplificar a instrução de e-mail do Mercado Pago e
    > validar opções de Pix/parcelamento.

    > **Pós-Compra & E-mail:** Configurar fluxo de onboarding imediato
    > após pagamento e sequência de 3 e-mails para leads que concluíram
    > o quiz mas não assinaram.

# 5. Banco de Copywriting Pronto para Implementação

## 5.1. Copy da Nova Landing Page (Home Pública)

-   **Header (Visitante Deslogado):** Logo Pipoca com Feijão \| Como
    > funciona \| Planos \| Botão: Entrar

-   **Hero Section (Dobra Principal):**

    -   **Tag de apoio:** Critério na curadoria e caos na combinação

    -   **Headline (H1):** Descubra o cinema que foge do óbvio.

    -   **Subheadline:** Responda 7 perguntas rápidas (cerca de 1
        > minuto) e receba 3 indicações personalizadas --- com o motivo
        > de cada escolha, o Grau de Feijão e onde assistir.

    -   **CTA Primário:** Descobrir meus 3 filmes grátis

    -   **Micro-copy abaixo do botão:** Grátis · Sem cartão de crédito ·
        > Resultado na hora

-   **Seção \"Como funciona\" (3 passos curtos):**

    -   **1. Conte o que você quer sentir:** 7 perguntas sobre clima,
        > companhia, tempo e premissa.

    -   **2. Receba 3 indicações com contexto:** A primeira chega em um
        > ingresso exclusivo; as outras duas, em conversa com nosso
        > curador.

    -   **3. Explore sem limites:** Desbloqueie mais de 500 filmes de
        > 40+ países filtrados por emoção, premissa e Grau de Feijão.

-   **Bloco de Transparência (\"Onde assistir\"):**

    -   **Título:** Somos uma curadoria, não um streaming.

    -   **Texto:** Indicamos filmes fora do radar e mostramos em quais
        > plataformas oficiais (streaming, aluguel ou compra digital)
        > cada título está disponível hoje.

## 5.2. Copy das Telas do Quiz de 7 Perguntas e Transição

-   **Abertura do Quiz:** \"Vamos calibrar seu paladar cinematográfico.
    > Leva menos de 1 minuto.\"

-   **Micro-textos de progresso entre perguntas:**

    -   **Perguntas 1--2:** \"Entendendo o clima da sua sessão\...\"

    -   **Perguntas 3--4:** \"Calibrando seu Grau de Feijão\...\"

    -   **Perguntas 5--6:** \"Filtrando premissas fora do comum em 40+
        > países\...\"

    -   **Pergunta 7:** \"Último ajuste antes de emitir seu
        > ingresso\...\"

-   **Tela de Processamento (2,5 segundos antes do resultado):**

    -   **Título:** \"Preparando sua curadoria\...\"

    -   **Subtexto:** \"Cruzando seu momento com mais de 500 filmes fora
        > do óbvio.\"

-   **Tela de Captura de Lead (Desbloqueio do Ingresso):**

    -   **Título:** \"Seu ingresso está pronto.\"

    -   **Subtítulo:** \"Digite seu e-mail ou entre com o Google para
        > abrir suas 3 indicações gratuitas e salvar seu Perfil
        > Cinematográfico. Sem senha.\"

    -   **CTA:** \"Abrir minhas 3 indicações\"

## 5.3. Copy do Paywall e Tela de Planos

-   **Headline do Paywall (após as 3 indicações grátis):** \"Você já
    > descobriu 3 filmes fora do óbvio. O acervo inteiro tem mais de 500
    > esperando por você.\"

-   **Subheadline:** \"Nunca mais perca 40 minutos rolando catálogo sem
    > escolher nada. Tenha indicações ilimitadas, curador no chat e
    > filtros por emoção e Grau de Feijão.\"

-   **Cards de Planos:**

    -   **Plano Anual (Destaque --- Selo: Mais escolhido · Economize
        > 35%):**

        -   **Preço destaque:** R\$ 8,33/mês

        -   **Detalhe:** Cobrado R\$ 99,90 uma vez por ano (equivale a
            > menos de um ingresso de cinema por mês)

        -   **Bônus incluído:** +20 créditos de presente para conversar
            > com o curador

        -   **CTA:** \"Assinar o Anual · R\$ 99,90/ano\"

    -   **Plano Mensal:**

        -   **Preço destaque:** R\$ 12,90/mês

        -   **Detalhe:** Cobrado todo mês · Cancele quando quiser

        -   **Bônus incluído:** +10 créditos de presente para conversar
            > com o curador

        -   **CTA:** \"Assinar o Mensal · R\$ 12,90/mês\"

-   **Bloco de Créditos do Chat (Reenquadramento Positivo):**

    -   **Título:** \"Como funciona o Curador no Chat?\"

    -   **Texto:** \"Você já começa com 20 mensagens de presente no
        > Anual (10 no Mensal). Precisa de mais? Você ganha créditos
        > extras gratuitamente ao publicar resenhas ou indicar amigos
        > --- ou pode recarregar quando quiser.\"

-   **Garantias e Aviso de Checkout (Mercado Pago):**

    -   **Dica de checkout:** \"Importante: use no pagamento o mesmo
        > e-mail da sua conta Mercado Pago para liberar seu acesso na
        > hora.\"

    -   **Selos de confiança:** Acesso imediato · 7 dias de garantia
        > incondicional · Cancele quando quiser com 1 clique.

## 5.4. Sequência de 3 E-mails de Recuperação (Leads do Quiz que não Assinaram)

-   **E-mail 1 (Enviado 2 horas após concluir o quiz):**

    -   **Assunto:** Seu ingresso do Pipoca com Feijão (+ 1 dica extra
        > que ficou de fora)

    -   **Corpo:** Resumo da primeira indicação recebida no quiz,
        > lembrando o Grau de Feijão do filme e por que ele combina com
        > as respostas do usuário. Apresenta uma 4ª indicação bônus
        > (apenas título, país e premissa de 1 linha) com CTA para
        > desbloquear o filme e o catálogo completo.

-   **E-mail 2 (Enviado 48 horas depois):**

    -   **Assunto:** O que significa um filme \"Grau de Feijão 9\"?

    -   **Corpo:** Explica de forma leve e editorial a diferença entre
        > \"filme difícil/chato\" e \"filme com muito feijão\"
        > (premissas inesperadas, finais imprevisíveis, cinema de 40+
        > países). Mostra exemplos reais de combinações de filtros (ex.:
        > \"Para ficar intrigado + Experimentos sociais + Grau 8\") e
        > convida para testar o acervo com garantia de 7 dias.

-   **E-mail 3 (Enviado 5 dias depois --- Fechamento):**

    -   **Assunto:** Menos de R\$ 8,50/mês para nunca mais travar na
        > escolha do filme

    -   **Corpo:** Quebra a objeção de tempo e dinheiro comparando R\$
        > 8,33/mês (Plano Anual) com o tempo perdido escolhendo filme
        > nos streamings. Reforça os 20 créditos de chat incluídos e a
        > garantia de reembolso integral em até 7 dias. CTA direto para
        > o checkout do Plano Anual.

# 6. Direção Estética, Identidade Visual e Design para Conversão

### ⚠️ Aviso Importante de Identidade Visual (Regra Obrigatória)

-   **O Feijão é o único personagem/mascote da marca:** Na identidade
    > visual do Pipoca com Feijão, **não existe personagem ou mascote de
    > pipoca** --- o **feijão** é o único personagem/mascote ilustrado
    > da identidade.

-   **Uso de referências visuais de pipoca:** Referências visuais
    > pontuais ou texturais ligadas à pipoca (como elementos gráficos
    > discretos de cinema, ícones minimalistas de apoio ou detalhes
    > tipográficos/ambientais) podem ser usadas com parcimônia para
    > reforçar o universo de sessão de cinema, desde que nunca assumam
    > forma de personagem ou mascote e nunca compitam com o protagonismo
    > do feijão.

## 6.1. Conceito Visual: \"Cinema de Culto + Papel Tátil\"

Em vez de um dark mode frio e genérico, o site deve evocar o contraste
caloroso de uma sala de cinema clássica com ingressos impressos:

-   **Fundo \"Veludo Escuro / Carvão Quente\" (**#12100E ou #181412):
    > Cria atmosfera cinematográfica, reduz o cansaço visual e faz os
    > elementos claros saltarem aos olhos.

-   **Superfícies em \"Papel Creme / Ingresso Vintage\" (**#F5EFE6 ou
    > #EFE6D5): O contraste entre o fundo escuro e o ingresso em papel
    > texturizado (com leve granulação e bordas serrilhadas de ticket)
    > cria um ponto focal magnético na primeira dobra.

-   **Cor de Ação (CTA) Exclusiva:** Usar um **Terracota / Vermelho
    > Cortina de Cinema (**#D94E34**)** ou **Amarelo Manteiga Quente
    > (**#F2B84B**)** reservado exclusivamente para o botão principal
    > (\"Descobrir meus 3 filmes grátis\") e selos de destaque, evitando
    > competição visual.

## 6.2. Tipografia Editorial com Personalidade

-   **Headlines (Títulos):** Fonte **Serifada Editorial expressiva**
    > (ex.: Playfair Display, Fraunces ou Instrument Serif) para
    > transmitir curadoria humana, cinema autoral e repertório.

-   **Interface e Quiz:** Fonte **Sans-Serif limpa e legível** (ex.:
    > Inter ou Plus Jakarta Sans) com espaçamento generoso para leitura
    > rápida nas 7 perguntas.

-   **Metadados do Ingresso (Nº do ticket, ano, duração, Grau de
    > Feijão):** Fonte **Monoespaçada** (ex.: JetBrains Mono ou Space
    > Mono) para reforçar o visual analógico de bilheteria e ficha
    > catalográfica.

## 6.3. O Ingresso como \"Isca Visual\" e Gatilho de Curiosidade

-   **Profundidade e Movimento Sutil:** Dar ao ingresso de exemplo (*O
    > Anjo Exterminador*, 1962) uma leve rotação (-2deg), sombra
    > projetada suave e linha pontilhada de picote, endireitando-se
    > suavemente no hover.

-   **Efeito \"Espiar pela Fresta\":** Exibir o ingresso de exemplo
    > nitidamente e, logo ao lado ou abaixo, sugerir um segundo ingresso
    > parcialmente coberto/desfocado com o selo *\"Seu próximo filme
    > está a 7 perguntas daqui\"* para ativar o gatilho de curiosidade e
    > completude.

## 6.4. Micro-interações e Representação do Grau de Feijão

-   **Opções do Quiz como \"Fichas de Escolha\":** Substituir radio
    > buttons pequenos por cartões clicáveis largos com ícones
    > minimalistas (grão de feijão, lua, olho, relógio) que acendem a
    > borda em terracota/dourado e dão um micro-salto (scale(1.02)) ao
    > serem selecionados.

-   **Medidor Visual do Grau de Feijão:** Além da nota numérica (1 a
    > 10), representar a intensidade visualmente com uma barra ilustrada
    > de grãos de feijão que se preenchem e mudam de tom conforme o
    > nível (do bege suave no nível 1--3 ao vermelho-pimenta/preto
    > intenso no nível 9--10).

## 6.5. Direção de Fotografia e Regra de Ouro da Primeira Dobra

-   **Fotogramas (Stills) com Tratamento Editorial:** Priorizar frames
    > marcantes dos filmes com leve vinheta ou granulação de película
    > 35mm nos ingressos, evitando pôsteres poluídos.

-   **Teste do Blur (Regra de Ouro):** Ao borrar a primeira dobra da
    > home, apenas três elementos devem permanecer visíveis pelo
    > contraste: (1) o título principal, (2) o botão principal de
    > iniciar o quiz e (3) o ingresso iluminado em papel creme.

# 7. Camadas Estratégicas de Crescimento, Dados e Retenção de Assinantes

## 7.1. Rastreamento de Funil e Atribuição (Métricas que Guiam Decisão)

Instrumentar os eventos principais da jornada para identificar com
precisão onde os visitantes avançam ou abandonam o funil:

-   **Funil de Descoberta e Lead:** quiz_started →
    > quiz_question_completed (1..7) → quiz_completed →
    > lead_email_submitted

-   **Funil de Revelação e Conversão:** ticket_1_viewed →
    > curator_chat_2_3_viewed → paywall_opened → plan_selected
    > (mensal/anual) → checkout_started → subscription_paid

-   **Aplicação Prática:** Cruzar a taxa de conversão entre cada etapa
    > para priorizar melhorias onde houver maior queda (ex.: ajustar a
    > transição pós-quiz se houver fuga antes do paywall, ou otimizar o
    > checkout do Mercado Pago se o abandono ocorrer após a escolha do
    > plano).

## 7.2. Modo Casal / Grupo / Sessão Compartilhada (Recurso Exclusivo para Assinantes)

-   **Escopo Exclusivo:** Esta funcionalidade faz parte da experiência
    > **exclusiva para assinantes ativos** dentro da área logada do
    > acervo.

-   **Mecânica e Loop Viral:** Permitir que o assinante inicie uma
    > curadoria voltada para sessão acompanhada (a dois, em família ou
    > com amigos), gerando um **ingresso resumido compartilhável** para
    > WhatsApp (*\"Sugestão para hoje à noite: \[Filme\] · Grau de
    > Feijão X · Onde ver: \[Plataforma\]\"*), transformando cada sessão
    > em grupo em um canal orgânico de divulgação da marca.

## 7.3. Bônus Concreto de Ativação no Primeiro Dia

-   **Gatilho de Urgência sem Desvalorizar o Produto:** Em vez de
    > depender apenas de descontos agressivos, oferecer um bônus
    > imediato de engajamento para novos assinantes no primeiro dia
    > (ex.: *\"Assine hoje e receba +5 créditos extras de chat para
    > montar sua maratona do fim de semana\"*), acelerando o uso do
    > Curador no Chat logo após a compra e aumentando a retenção nos
    > primeiros 30 dias.

# 8. Reanálise Pós-Implementação e Pendências Prioritárias

-   **O que já foi implementado com sucesso:** Clareza de que o site é
    > uma curadoria (não streaming), explicação transparente dos
    > créditos do chat (10 no Mensal, 20 no Anual e ganho por
    > resenhas/indicações), opção de pagamento via Pix (QR Code / copia
    > e cola) além de cartão no Mercado Pago, login sem senha (e-mail ou
    > Google) e garantia de 7 dias.

-   **Checklist Revisado do que Ainda Falta Ajustar no Site:**

```{=html}
<!-- -->
```
-   **Remover \"Mensal de Fundador\" (R\$ 9,99/mês) do modal/grade de
    > planos:** Manter na interface pública apenas Plano Anual (R\$
    > 8,33/mês · R\$ 99,90/ano) e Plano Mensal (R\$ 12,90/mês).

    > **Enxugar a Home Pública:** Ocultar itens de área logada (*Painel
    > de Controle*, *Meu perfil*, *Carteira*) para visitantes deslogados
    > e evitar exibir blocos extensos do catálogo/comunidade antes do
    > CTA principal do quiz de 7 perguntas.

    > **Eliminar Duplicação do Ingresso de Exemplo:** Exibir o card *O
    > Anjo Exterminador* (1962) apenas uma vez na home.

    > **Suavizar Aviso de E-mail do Mercado Pago:** Trocar o alerta
    > restritivo por orientação leve de aprovação instantânea.

    > **Adicionar Prova Social Real:** Inserir 3 a 5 depoimentos curtos
    > ou trechos reais de resenhas da comunidade antes do paywall.
