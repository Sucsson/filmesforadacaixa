Preparei o documento como uma especificação de produto e implementação, não apenas uma lista de sugestões. A ideia é que o Claude primeiro investigue o sistema existente e depois execute a evolução do painel, preservando o que já funciona.

O documento contempla:

- Estrutura completa dos 11 módulos administrativos.
- Indicadores e fórmulas de cálculo.
- Funil de conversão específico do FDC.
- Eventos e rastreamento de comportamento.
- Estrutura de dados necessária.
- Inteligência financeira e retenção.
- Análise de catálogo e comunidade.
- Alertas automáticos.
- Inteligência de decisão com IA.
- Etapas de implementação e critérios de aceitação.
- Regras para evitar dados duplicados, métricas falsas e alterações desnecessárias na arquitetura.

# ESPECIFICAÇÃO DE EVOLUÇÃO DO PAINEL ADMINISTRATIVO

## FILMES FORA DA CAIXA (FDC)

**Documento de implementação para Claude**

---

# 1. COMANDO PRINCIPAL — INSTRUÇÕES DE EXECUÇÃO

Claude, analise este documento integralmente antes de iniciar qualquer implementação.

Seu objetivo é evoluir o painel administrativo existente do Filmes Fora da Caixa (FDC), transformando-o em um sistema completo de gestão, monitoramento e inteligência empresarial.

**A implementação deve respeitar obrigatoriamente esta ordem:**

1. Investigar a arquitetura atual da aplicação.
2. Identificar o banco de dados, as tabelas, os relacionamentos e as integrações existentes.
3. Mapear as funcionalidades administrativas já implementadas.
4. Identificar quais informações já são coletadas e quais ainda precisam ser registradas.
5. Comparar a estrutura existente com os requisitos deste documento.
6. Elaborar um plano técnico de execução, identificando dependências e possíveis riscos.
7. Implementar os módulos progressivamente, preservando as funcionalidades existentes.
8. Validar os cálculos, os dados e o funcionamento de cada módulo.

**REGRAS FUNDAMENTAIS**

- Não reconstruir o painel do zero.
- Não substituir funcionalidades existentes sem necessidade.
- Não duplicar tabelas, eventos ou estruturas que já atendam aos requisitos.
- Não criar indicadores fictícios ou preencher informações inexistentes com estimativas apresentadas como dados reais.
- Não modificar a lógica comercial da plataforma sem autorização.
- Não alterar preços, planos, regras de assinatura, cortesias ou limites de utilização.
- Não comprometer a experiência dos usuários finais.
- Preservar a identidade visual atual do painel.
- Priorizar a reutilização da arquitetura e das integrações existentes.
- Garantir que todas as métricas tenham definições e fórmulas documentadas.

Quando uma informação não puder ser calculada com os dados existentes, implementar primeiro a coleta necessária. Não apresentar um indicador como funcional enquanto sua fonte de dados não estiver disponível.

**AUTONOMIA DE EXECUÇÃO**

Você tem autonomia para implementar as melhorias descritas neste documento, respeitando a arquitetura existente e as regras acima.

Não interrompa a execução para solicitar aprovação de cada módulo. Faça as escolhas técnicas necessárias, documente as decisões e prossiga.

Entretanto, não execute alterações destrutivas, migrações irreversíveis, exclusões de dados ou mudanças em serviços externos sem autorização explícita.

Ao final, apresente um relatório contendo:

- Funcionalidades implementadas.
- Funcionalidades já existentes e reaproveitadas.
- Novas estruturas de dados.
- Indicadores efetivamente operacionais.
- Indicadores aguardando coleta de dados.
- Testes realizados.
- Problemas identificados.
- Melhorias que dependem de integrações ou serviços externos.

---

# 2. OBJETIVO DO PROJETO

Transformar o painel administrativo do FDC em um centro de inteligência empresarial.

O painel atual já oferece uma estrutura inicial com:

- Visão geral.
- Financeiro.
- Assinaturas.
- Leads.
- Comunidade.
- Chat com IA.
- Cortesias.

Também apresenta indicadores de:

- Assinantes pagantes.
- Receita mensal recorrente.
- Receita total.
- Cadastros.
- Conversão.
- Cortesias ativas.
- Entradas e saídas.
- Cobranças do cartão.

A evolução proposta deverá ampliar essa estrutura para permitir acompanhar três dimensões fundamentais:

**DIMENSÃO 1 — SAÚDE DO NEGÓCIO**

Receita, despesas, assinaturas, retenção, cancelamentos e crescimento.

**DIMENSÃO 2 — COMPORTAMENTO DOS USUÁRIOS**

Aquisição, conversão, utilização do produto, engajamento e participação na comunidade.

**DIMENSÃO 3 — QUALIDADE DO PRODUTO**

Catálogo, funcionalidades, disponibilidade dos filmes, experiência do usuário e qualidade das informações.

O objetivo não é simplesmente acumular indicadores, mas permitir que o administrador identifique oportunidades, problemas e tendências.

---

# 3. NOVA ESTRUTURA DO MENU ADMINISTRATIVO

Manter o menu lateral atual, reorganizando e ampliando as categorias.

Estrutura desejada:

1. Visão geral
2. Financeiro
3. Assinantes
4. Funil de conversão
5. Aquisição e marketing
6. Inteligência de uso
7. Catálogo
8. Comunidade
9. Cortesias e cupons
10. Alertas e sistema
11. Configurações

As funcionalidades administrativas já existentes devem ser preservadas e realocadas quando necessário.

---

# 4. MÓDULO: VISÃO GERAL

A página inicial deverá apresentar uma visão consolidada da saúde do negócio.

## 4.1 Indicadores principais

Adicionar:

- MRR: receita recorrente mensal.
- ARR: receita recorrente anualizada.
- Churn: taxa de cancelamento.
- Retenção: permanência dos assinantes.
- LTV: valor estimado do cliente durante seu relacionamento com a plataforma.
- CAC: custo de aquisição de clientes.
- ARPU: receita média por assinante pagante.
- Usuários ativos nos últimos 7 dias.
- Usuários ativos nos últimos 30 dias.
- Novos assinantes no período.
- Cancelamentos no período.

Os indicadores devem apresentar:

- Valor atual.
- Variação em relação ao período anterior.
- Evolução histórica.
- Período de referência.
- Possibilidade de acessar o relatório detalhado.

## 4.2 Gráficos

Implementar:

- Evolução da receita mensal.
- Evolução do número de assinantes.
- Novos assinantes versus cancelamentos.
- Evolução dos cadastros.
- Evolução da conversão.
- Evolução dos usuários ativos.
- Receita recebida versus receita prevista.

## 4.3 Filtros globais

Disponibilizar filtros por:

- Hoje.
- Últimos 7 dias.
- Últimos 30 dias.
- Últimos 90 dias.
- Mês atual.
- Mês anterior.
- Ano atual.
- Período personalizado.

Os filtros deverão afetar os indicadores compatíveis com o período selecionado.

Não misturar métricas de estoque, como assinantes ativos, com métricas de fluxo, como novos assinantes, sem deixar clara a referência temporal.

---

# 5. MÓDULO: FINANCEIRO

Expandir o módulo financeiro existente.

## 5.1 Indicadores

Implementar:

**MRR — Monthly Recurring Revenue**

Soma da receita recorrente mensal normalizada dos contratos ativos e pagantes.

**ARR — Annual Recurring Revenue**

MRR multiplicado por 12.

**ARPU — Average Revenue Per User**

Receita recorrente do período dividida pela quantidade média de assinantes pagantes no período.

**LTV — Lifetime Value**

Estimativa do valor financeiro gerado por um assinante durante seu relacionamento com a plataforma.

A metodologia de cálculo deve considerar receita líquida e histórico de retenção. Enquanto a amostra for pequena, apresentar o LTV como estimativa de baixa confiabilidade.

**CAC — Customer Acquisition Cost**

Custos de aquisição atribuíveis divididos pelo número de novos clientes pagantes atribuídos ao mesmo período e canal.

**Churn de assinantes**

Assinantes que cancelaram durante o período divididos pelos assinantes ativos no início do período.

**Churn de receita**

Receita recorrente perdida por cancelamentos e reduções de plano, dividida pelo MRR inicial do período.

Não considerar expansão de receita como perda.

## 5.2 Separação obrigatória das receitas

O painel deverá distinguir:

- Receita recorrente contratada.
- Receita efetivamente recebida.
- Receita bruta.
- Receita líquida.
- Taxas de processamento.
- Reembolsos.
- Estornos.
- Inadimplência.
- Receitas extraordinárias.

Não apresentar receita prevista como receita recebida.

## 5.3 Relatórios financeiros

Criar:

- Histórico mensal de faturamento.
- Evolução do MRR.
- Evolução do ARR.
- Evolução do ticket médio.
- Receita por modalidade de assinatura.
- Receita por período.
- Taxas de pagamento.
- Valores pendentes.
- Valores reembolsados.
- Projeções para 3, 6 e 12 meses.

As projeções devem ser identificadas como estimativas, acompanhadas das premissas utilizadas.

---

# 6. MÓDULO: ASSINANTES

Ampliar a gestão atual de assinaturas.

## 6.1 Indicadores

- Total de assinantes ativos.
- Novos assinantes.
- Assinantes renovados.
- Assinantes cancelados.
- Assinantes inadimplentes.
- Pagamentos recusados.
- Assinaturas próximas da renovação.
- Assinaturas em cortesia.
- Assinantes que retornaram após cancelamento.
- Tempo médio de permanência.

## 6.2 Informações individuais

Cada assinante deverá possuir uma ficha administrativa contendo, respeitando as permissões e a LGPD:

- Data de cadastro.
- Data da primeira assinatura.
- Plano contratado.
- Valor contratado.
- Status atual.
- Histórico de pagamentos.
- Histórico de renovações.
- Histórico de cancelamentos.
- Histórico de cortesias.
- Último acesso.
- Atividade na plataforma.
- Origem do cadastro, quando disponível.

## 6.3 Análise de coortes

Implementar análise de retenção por mês de aquisição.

Exemplo:

| Coorte    | Mês 0 | Mês 1      | Mês 2      | Mês 3      |
| --------- | ----- | ---------- | ---------- | ---------- |
| Dezembro  | 100%  | A calcular | A calcular | A calcular |
| Janeiro   | 100%  | A calcular | A calcular | —          |
| Fevereiro | 100%  | A calcular | —          | —          |

O sistema deverá acompanhar a permanência dos assinantes ao longo dos meses.

---

# 7. MÓDULO: FUNIL DE CONVERSÃO

Este é um dos módulos mais importantes do projeto.

O FDC possui uma experiência gratuita de descoberta que antecede a assinatura.

O painel precisa acompanhar toda essa jornada.

## 7.1 Etapas do funil

Registrar:

1. Visitante do site.
2. Cadastro iniciado.
3. Cadastro concluído.
4. Primeira indicação recebida.
5. Segunda indicação recebida.
6. Terceira indicação recebida.
7. Paywall visualizado.
8. Checkout iniciado.
9. Pagamento aprovado.
10. Assinatura ativada.

A sequência deve refletir a experiência comercial efetivamente implementada no produto. Caso a aplicação possua etapas diferentes, mapear e preservar a lógica existente.

## 7.2 Indicadores

Para cada etapa:

- Quantidade de usuários.
- Taxa de avanço.
- Taxa de abandono.
- Tempo médio até a próxima etapa.
- Conversão final em assinantes.

Criar relatórios por:

- Dia.
- Semana.
- Mês.
- Origem do usuário.
- Campanha.
- Dispositivo.
- Período de cadastro.

## 7.3 Análises fundamentais

Identificar:

- Quantos usuários não chegam à primeira indicação.
- Quantos utilizam somente uma indicação.
- Quantos chegam à terceira indicação.
- Quantos visualizam o paywall.
- Quantos iniciam o checkout.
- Quantos abandonam o checkout.
- Quantos concluem a assinatura.

A análise deve permitir identificar em qual etapa está o maior gargalo comercial.

---

# 8. MÓDULO: AQUISIÇÃO E MARKETING

Implementar rastreamento de origem dos usuários.

## 8.1 Canais

Identificar, quando possível:

- Acesso direto.
- Instagram.
- Google.
- Redes sociais.
- Indicação de usuários.
- Links externos.
- Campanhas pagas.
- Outros canais identificados.

Não atribuir uma origem sem evidência.

## 8.2 Parâmetros UTM

Registrar:

- utm_source.
- utm_medium.
- utm_campaign.
- utm_content.
- utm_term.

Preservar os parâmetros desde a primeira visita até o cadastro e a conversão, conforme viabilidade técnica e consentimentos aplicáveis.

## 8.3 Indicadores

- Visitantes por canal.
- Cadastros por canal.
- Assinantes por canal.
- Conversão por canal.
- Receita atribuída por canal.
- CAC por canal.
- Retenção por canal.

O objetivo é identificar não apenas os canais que geram tráfego, mas aqueles que trazem usuários com maior potencial de se tornarem assinantes e permanecerem na plataforma.

---

# 9. MÓDULO: INTELIGÊNCIA DE USO

Criar um módulo dedicado ao comportamento dos usuários dentro do FDC.

## 9.1 Indicadores gerais

- Usuários ativos diários (DAU).
- Usuários ativos semanais (WAU).
- Usuários ativos mensais (MAU).
- Sessões por usuário.
- Frequência de retorno.
- Tempo médio de sessão, se tecnicamente mensurável.
- Funcionalidades mais utilizadas.

Definir critérios claros de atividade. Uma visualização passiva de página não deve necessariamente ser considerada uma utilização significativa.

## 9.2 Sorteador

Registrar:

- Quantidade de sorteios.
- Usuários que utilizaram o sorteador.
- Sorteios por usuário.
- Filmes mais sorteados.
- Frequência de utilização.
- Retorno após o primeiro sorteio.
- Conversão em assinantes dos usuários que utilizaram o recurso.

## 9.3 Catálogo

Registrar:

- Filmes visualizados.
- Filmes favoritados.
- Filmes pesquisados.
- Categorias acessadas.
- Gêneros pesquisados.
- Países pesquisados.
- Décadas pesquisadas.
- Cliques em informações de disponibilidade.

## 9.4 Experiência gratuita

Acompanhar:

- Indicações consumidas.
- Usuários que atingem o limite gratuito.
- Retorno após atingir o limite.
- Conversão após visualizar o paywall.
- Tempo entre o primeiro uso e a assinatura.

---

# 10. MÓDULO: CATÁLOGO

Criar um painel de inteligência do acervo.

## 10.1 Indicadores quantitativos

- Total de filmes cadastrados.
- Filmes por gênero.
- Filmes por país.
- Filmes por década.
- Filmes por ano.
- Filmes por classificação.
- Filmes por disponibilidade em streaming.

## 10.2 Indicadores de utilização

- Filmes mais visualizados.
- Filmes mais sorteados.
- Filmes mais favoritados.
- Filmes mais pesquisados.
- Filmes mais resenhados.
- Filmes mais avaliados.

## 10.3 Qualidade cadastral

Identificar:

- Filmes sem imagem.
- Filmes sem sinopse.
- Filmes sem gêneros.
- Filmes sem informações de disponibilidade.
- Registros duplicados.
- Informações incompletas.
- Disponibilidade desatualizada.

Criar um indicador de completude do catálogo.

A pontuação deve ser baseada em critérios explícitos e verificáveis.

---

# 11. MÓDULO: COMUNIDADE

Ampliar a análise da participação dos usuários.

## 11.1 Indicadores

- Total de membros.
- Membros ativos nos últimos 7 dias.
- Membros ativos nos últimos 30 dias.
- Resenhas publicadas.
- Avaliações realizadas.
- Comentários publicados, se existentes.
- Filmes mais discutidos.
- Filmes mais avaliados.
- Usuários mais ativos.
- Participação de assinantes e usuários gratuitos.

## 11.2 Retenção e conversão

Comparar:

- Retenção dos usuários que participam da comunidade.
- Retenção dos usuários que não participam.
- Conversão em assinantes entre participantes.
- Frequência de utilização da comunidade.

Essas comparações devem ser apresentadas como associações observadas, sem afirmar causalidade.

---

# 12. MÓDULO: CORTESIAS E CUPONS

Ampliar o módulo existente.

Registrar:

- Total de cortesias concedidas.
- Cortesias ativas.
- Cortesias expiradas.
- Cortesias utilizadas.
- Cortesias não utilizadas.
- Tempo médio de utilização.
- Conversão de cortesia em assinatura paga.

Para cada cortesia:

- Identificação do usuário.
- Data de concessão.
- Responsável pela concessão.
- Motivo.
- Prazo de validade.
- Status.
- Conversão posterior em assinatura.

Criar relatórios de eficiência das cortesias.

O objetivo é entender se as cortesias estão gerando aquisição, fidelização ou apenas acessos gratuitos sem conversão.

---

# 13. MÓDULO: ALERTAS E SISTEMA

Criar uma central de monitoramento operacional.

## 13.1 Alertas financeiros

- Pagamento recusado.
- Cobrança pendente.
- Falha de renovação.
- Aumento de inadimplência.
- Reembolso.
- Estorno.

## 13.2 Alertas comerciais

- Queda de conversão.
- Aumento de cancelamentos.
- Redução de novos cadastros.
- Queda de usuários ativos.
- Redução de utilização do produto.

## 13.3 Alertas técnicos

- Falha de integração.
- Erro de processamento.
- Falha de carregamento do catálogo.
- Erro no envio de e-mails.
- Falha na comunicação com o serviço de pagamento.

## 13.4 Histórico

Cada alerta deverá apresentar:

- Tipo.
- Data.
- Gravidade.
- Descrição.
- Status.
- Resolução.
- Responsável, quando aplicável.

Permitir filtrar alertas por período e gravidade.

---

# 14. MÓDULO: INTELIGÊNCIA DE DECISÃO COM IA

Criar uma camada de análise inteligente que utilize os dados reais do painel.

O objetivo é transformar indicadores em diagnósticos compreensíveis.

## 14.1 Perguntas que o administrador poderá realizar

- Qual foi o principal gargalo de conversão neste mês?
- Qual canal trouxe mais assinantes?
- Qual canal trouxe os assinantes com maior retenção?
- Quantos usuários estão próximos de atingir o limite gratuito?
- Qual funcionalidade gera maior engajamento?
- Qual foi a evolução da receita em relação ao mês anterior?
- Qual foi a taxa de cancelamento?
- Quais indicadores apresentaram piora?
- Quais foram as principais mudanças no comportamento dos usuários?
- Quais oportunidades de crescimento aparecem nos dados?

## 14.2 Regras de funcionamento

A IA deverá:

- Consultar dados efetivamente disponíveis.
- Informar o período analisado.
- Explicar a origem dos indicadores.
- Apresentar comparações.
- Identificar limitações da amostra.
- Distinguir fatos de hipóteses.
- Não inventar informações.
- Não afirmar causalidade sem evidência.

A IA poderá sugerir ações, mas não deverá executar alterações comerciais, financeiras ou administrativas automaticamente.

---

# 15. ARQUITETURA DE DADOS E RASTREAMENTO

Antes de criar novas estruturas, auditar o banco de dados existente.

Reutilizar tabelas e relacionamentos quando possível.

## 15.1 Entidades que precisam ser identificadas

- Usuários.
- Assinaturas.
- Planos.
- Pagamentos.
- Transações.
- Cortesias.
- Cupons.
- Filmes.
- Favoritos.
- Pesquisas.
- Sorteios.
- Resenhas.
- Avaliações.
- Sessões.
- Campanhas.
- Eventos de utilização.

## 15.2 Registro de eventos

Criar ou adaptar uma estrutura centralizada de eventos.

Cada evento deverá registrar, conforme aplicável:

- Identificador do evento.
- Tipo de evento.
- Identificador do usuário.
- Identificador da sessão.
- Data e horário.
- Origem.
- Dispositivo.
- Metadados relevantes.
- Identificador do objeto relacionado.

Exemplos de eventos:

- user_registered.
- email_verified.
- recommendation_received.
- recommendation_limit_reached.
- paywall_viewed.
- checkout_started.
- payment_approved.
- subscription_activated.
- subscription_renewed.
- subscription_cancelled.
- movie_viewed.
- movie_favorited.
- movie_searched.
- movie_drawn.
- review_published.
- community_interaction.

Os nomes acima são uma proposta de padronização. Adaptar à convenção existente no projeto.

## 15.3 Requisitos técnicos

- Evitar eventos duplicados.
- Implementar idempotência quando necessário.
- Utilizar timestamps consistentes.
- Separar eventos operacionais de eventos analíticos.
- Evitar armazenar dados pessoais desnecessários.
- Respeitar consentimentos e políticas de privacidade.
- Garantir que a coleta não prejudique a performance da aplicação.
- Criar índices adequados para consultas analíticas.
- Documentar a retenção e o acesso aos dados.

---

# 16. AUDITORIA DOS INDICADORES EXISTENTES

Antes de implementar novas métricas, revisar os indicadores que já aparecem na página inicial.

No painel atual há:

- 8 cadastros.
- 3 assinantes pagantes.
- 2 cortesias.
- 3 contas grátis.
- 1 cadastro que não confirmou.
- Receita mensal recorrente de R$ 29,97.
- Receita total de R$ 29,97.
- Conversão apresentada de 37,5%.

A soma das categorias de usuários apresentada é superior ao total de cadastros.

Investigar se as categorias são sobrepostas ou se existe uma inconsistência na contabilização.

Revisar também:

- Definição de assinante pagante.
- Definição de cadastro.
- Definição de conversão.
- Tratamento de cortesias.
- Tratamento de pagamentos pendentes.
- Receita bruta e líquida.
- Receita recorrente e receita extraordinária.
- Critério de atualização dos indicadores.

Cada indicador deverá possuir uma definição documentada.

Não corrigir números diretamente sem identificar primeiro a origem da inconsistência.

---

# 17. REQUISITOS DE DESIGN E EXPERIÊNCIA

Preservar a identidade visual atual.

Características desejadas:

- Interface escura.
- Fundo predominantemente preto.
- Cards em tons de grafite.
- Destaques em amarelo.
- Tipografia editorial.
- Hierarquia visual clara.
- Gráficos integrados à identidade da plataforma.
- Navegação lateral.
- Interface responsiva.

A ampliação do painel não deve resultar em excesso de informações na página inicial.

Distribuir os dados entre os módulos correspondentes.

## 17.1 Usabilidade

Cada indicador deve apresentar:

- Nome.
- Valor.
- Descrição.
- Período.
- Variação.
- Fonte dos dados, quando pertinente.

Incluir explicações acessíveis para métricas como MRR, ARR, LTV, CAC e churn.

Permitir que os cards principais direcionem para os relatórios detalhados.

---

# 18. ETAPAS DE IMPLEMENTAÇÃO

Executar em fases.

## FASE 1 — AUDITORIA E FUNDAMENTAÇÃO

- Mapear arquitetura.
- Auditar banco de dados.
- Identificar integrações.
- Auditar indicadores existentes.
- Identificar eventos já registrados.
- Elaborar mapa de lacunas.

Entregável: relatório técnico da situação atual.

## FASE 2 — ESTRUTURA ANALÍTICA

- Implementar eventos ausentes.
- Padronizar registros.
- Criar mecanismos de rastreamento.
- Implementar origem de tráfego.
- Corrigir inconsistências identificadas.
- Garantir integridade dos dados.

Entregável: estrutura de coleta e armazenamento confiável.

## FASE 3 — INTELIGÊNCIA COMERCIAL E FINANCEIRA

- Evoluir visão geral.
- Implementar MRR e ARR.
- Implementar churn.
- Implementar retenção.
- Implementar funil de conversão.
- Implementar gestão avançada de assinantes.
- Implementar relatórios financeiros.

Entregável: acompanhamento completo do negócio.

## FASE 4 — INTELIGÊNCIA DE USO E PRODUTO

- Implementar inteligência de uso.
- Implementar análise do sorteador.
- Implementar análise do catálogo.
- Implementar inteligência da comunidade.
- Implementar análise de cortesias.

Entregável: acompanhamento do comportamento e da qualidade do produto.

## FASE 5 — AUTOMAÇÃO E INTELIGÊNCIA

- Implementar alertas.
- Implementar relatórios comparativos.
- Implementar diagnósticos com IA.
- Implementar projeções.
- Consolidar a experiência administrativa.

Entregável: painel de inteligência empresarial.

---

# 19. CRITÉRIOS DE ACEITAÇÃO

Uma funcionalidade só poderá ser considerada concluída quando:

1. Estiver integrada à arquitetura existente.
2. Apresentar dados reais.
3. Possuir cálculo validado.
4. Respeitar os filtros de período.
5. Não duplicar registros.
6. Não comprometer funcionalidades existentes.
7. Apresentar estados de carregamento e ausência de dados.
8. Possuir tratamento de erros.
9. Funcionar em diferentes resoluções de tela.
10. Possuir testes compatíveis com sua importância.

Para métricas financeiras e de assinatura, validar os resultados com registros de origem.

Para métricas de comportamento, validar a correspondência entre eventos registrados e ações efetivamente executadas pelos usuários.

Para projeções, explicitar as premissas.

Para indicadores que ainda não possuem histórico suficiente, apresentar amostra e limitações.

---

# 20. PRINCÍPIO FINAL DO PROJETO

O painel administrativo do FDC não deve ser apenas um sistema de consulta.

Ele deve funcionar como uma ferramenta de gestão capaz de responder quatro perguntas fundamentais:

**1. COMO ESTÁ O NEGÓCIO?**

Saúde financeira, crescimento, assinaturas e retenção.

**2. COMO OS USUÁRIOS ESTÃO SE COMPORTANDO?**

Aquisição, utilização, engajamento e conversão.

**3. O QUE ESTÁ FUNCIONANDO OU NÃO?**

Identificação de gargalos, oportunidades, funcionalidades relevantes e problemas operacionais.

**4. O QUE PRECISAMOS FAZER PARA MELHORAR?**

Diagnósticos, comparações, projeções e recomendações fundamentadas em dados.

A prioridade não é ter o maior número possível de gráficos ou indicadores.

A prioridade é construir uma estrutura confiável de informações que permita tomar decisões melhores e desenvolver o FDC de maneira sustentável.

**RESULTADO ESPERADO: TRANSFORMAR O PAINEL ADMINISTRATIVO DO FILMES FORA DA CAIXA EM UM CENTRO COMPLETO DE INTELIGÊNCIA EMPRESARIAL, COMERCIAL, FINANCEIRA E DE PRODUTO.**

**Minha orientação:** envie esse documento ao Claude junto com acesso ao projeto atual. Peça que ele comece pela Fase 1 e siga até a implementação completa, sem sacrificar a confiabilidade dos dados para acelerar a entrega.