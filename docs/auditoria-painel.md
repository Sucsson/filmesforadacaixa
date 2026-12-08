# Auditoria do Painel de Controle (Fase 1) — 08/12/2026

Entregável da Fase 1 da especificação `docs/painel-inteligencia.md` (evolução do painel em centro de inteligência).
O documento fala em "Filmes Fora da Caixa (FDC)"; o produto hoje é o **Pipoca com Feijão (PCF)** — vale tudo igual.

## 1. Arquitetura atual

- **Site e servidor:** Cloudflare Pages. Páginas em `public/` (site `index.html` + `app.js`; painel `admin.html`, tudo num arquivo só, desenhado no navegador). Servidor em `functions/api/*` (uma rota por arquivo). Regras puras e testáveis em `functions/_*.js`.
- **Banco:** Supabase (Postgres + login). O servidor usa a chave de serviço; as tabelas têm RLS ligada.
- **Pagamentos:** Mercado Pago (assinatura no cartão via `/preapproval`; aviso em `/api/mp-webhook`; o painel lê cobranças, taxas e devoluções direto da API do MP em `/api/admin/charges`).
- **E-mails:** Resend (link de acesso, boas-vindas, alertas ao dono via `notify()`, que também grava na tabela `events`).
- **IA:** Anthropic (Haiku 5.5) no chat, no Meu Perfil, nos cards de sugestão e nas pautas do Instagram.
- **Catálogo:** arquivos JS versionados no GitHub (`_catalog.js`, `_curadoria.js`, `_fichas.js`, `_feijao.js`, `_onde.js`…), não no banco. O painel publica mudanças por commit.
- **Painel hoje (seções):** 🔔 Avisos, 🗄️ Supabase, 📊 Visão geral, 📈 Métricas, 💰 Financeiro, 💳 Assinaturas, 🪙 Créditos, 👥 Leads, 💬 Comunidade, 🤖 Chat com IA (+ custos em % e por usuário), 🫘 Sugestões, 🌶️ Grau de Feijão, 🎞️ Onde assistir, 📸 Instagram, 🎁 Cortesias e créditos.

## 2. Entidades da especificação × o que existe

| Entidade | Onde está hoje | Situação |
|---|---|---|
| Usuários | Supabase Auth (`/auth/v1/admin/users`): e-mail, cadastro, último acesso, confirmação | ✅ existe |
| Assinaturas | `subscriptions` (email, status `authorized`/`manual`/`cancelled`/`paused`/`pending`, `until`, `preapproval_id`, `note`, `updated_at`) | ✅ só o estado ATUAL (sem histórico de mudanças) |
| Planos | um plano só (R$ 9,99/mês, constante `PRICE`) | ✅ (não há tabela; não é preciso enquanto houver 1 plano) |
| Pagamentos / transações | API do Mercado Pago (aprovado, recusado, devolvido, taxa, líquido) + eventos `cobranca_paga`, `cobranca_recusada`, `reembolso` | ✅ no MP; ⚠️ não há cópia local (relatórios dependem da API) |
| Cortesias | `subscriptions` com `status = manual` (+ `note`) | ⚠️ sem data de concessão, responsável e motivo estruturados; vencidas viram indistinguíveis |
| Cupons | não existem no produto | ⛔ criar cupons mudaria regra comercial → precisa de autorização do André |
| Filmes | arquivos do catálogo (508) | ✅ |
| Favoritos / avaliações | `user_state.marks` (👍/👎) e `lista` por pessoa | ⚠️ só o estado atual, sem data de cada ação |
| Pesquisas (busca, filtros) | não registradas | ❌ falta coletar |
| Sorteios | `metrics` kind `sorteio` (1 por navegador por dia) | ⚠️ não guarda QUAL filme saiu nem quantos sorteios |
| Indicações grátis | `free_picks` (fonte trilha/chat, título, conversa, data) | ✅ |
| Resenhas / comunidade | `posts`, `hypes`, `reports`, `profiles` | ✅ com datas |
| Sessões | `metrics` (sid aleatório por navegador, 1 linha por etapa por dia) | ⚠️ não há sessão nem duração; dá DAU/WAU/MAU por dia ativo |
| Campanhas / UTM | `metrics.src` = origem da 1ª visita (instagram, google, indicação…) | ⚠️ só `utm_source` resumido; faltam medium, campaign, content, term e dispositivo |
| Eventos de uso | `metrics` (analítico) + `events` (operacional/alertas) | ✅ já separados, como pede a especificação |
| Custos de aquisição (CAC) | não existem dados de gasto com marketing | ❌ precisa de entrada manual de custos no painel |
| Chat / IA | `chat_messages`, `chat_usage`, `credit_ledger`, `cine_profiles` | ✅ |

## 3. Eventos que já existem

- **Analíticos (`metrics`, anônimos, 1 por navegador por etapa por dia):** `visita`, `cta`, `trilha_inicio`, `trilha_q` (1–7), `trilha_email`, `ativo` (logado, com e-mail), `comunidade`, `sorteio`, `assinar` (abriu a tela de assinatura = paywall/checkout visto). Origem da 1ª visita em `src`.
- **Operacionais (`events`):** `assinatura_nova`, `assinatura_cancelled`, `assinatura_paused`, `cobranca_paga`, `cobranca_recusada`, `reembolso`, `erro_chat`, `erro_webhook`, `erro_reembolso`, `chat_bloqueio`, `chat_abuso`, `chat_fdc`, `custo_chat_alto`, `trilha_indicacao`, `perfil_ia`, `pauta_ia`, `sql_rodado`, `sugestao`, `comunidade_oculta`, `pix_pago`.
- **Faltam (para a especificação):** checkout iniciado de fato (`/api/subscribe` chamado), paywall por motivo (acabaram as 3 indicações × tocou em recurso bloqueado), filme aberto (card/bastidores/onde assistir), busca e filtros usados, filme sorteado, salvar/avaliar com data, dispositivo, UTM completo, limite grátis atingido.

## 4. Auditoria dos indicadores da página inicial

Números citados na especificação: 8 cadastros · 3 assinantes pagantes · 2 cortesias · 3 contas grátis · 1 não confirmou · MRR R$ 29,97 · receita total R$ 29,97 · conversão 37,5%.

1. **"A soma das categorias passa do total" — origem encontrada, não é erro de contagem.** Em Leads, Assinantes (3) + Cortesias (2) + Grátis (3) = 8 = Todos. "Não confirmaram" (1) é um **recorte** de quem pediu o link e nunca entrou — está DENTRO de Grátis — mas aparecia como se fosse mais um grupo. ✔️ Corrigido na apresentação: agora fica separado como "filtros", com a frase "Assinantes + Cortesias + Grátis = Todos; os filtros não somam".
2. **Populações diferentes no numerador e no denominador.** "Assinantes pagantes", "Cortesias" e o MRR vinham da tabela `subscriptions` inteira — incluindo contas do dono/teste —, enquanto "Cadastros" (Leads) já excluía o dono. ✔️ Corrigido: o painel recebe `owner: true` nessas linhas e não as conta nos indicadores (a lista de Assinaturas continua mostrando tudo).
3. **Conversão (37,5% = 3 ÷ 8).** Era "pagantes hoje (tabela inteira) ÷ cadastros". ✔️ Agora é "cadastros que estão pagando hoje ÷ cadastros", os dois da mesma lista. Ainda é uma razão de ESTOQUE (hoje), não de fluxo: a conversão por período e por coorte (quem se cadastrou no mês X e assinou) entra na Fase 3.
4. **MRR (R$ 29,97).** = pagantes ativos × R$ 9,99. Correto para um plano único mensal (receita recorrente CONTRATADA, bruta, sem taxas). Não é receita recebida — o rótulo já dizia "estimada"; na Fase 3 vira "contratado" com o recebido ao lado.
5. **Receita total (R$ 29,97).** = soma dos pagamentos APROVADOS no Mercado Pago (bruto; "líquido" desconta as taxas). Pagamentos devolvidos ficam de fora da soma (o MP muda o status para `refunded`), então a receita bruta histórica fica subestimada e a devolução não aparece como linha própria. Coincide com o MRR porque cada um dos 3 assinantes pagou 1 mês até agora. Na Fase 3: bruto, taxas, devoluções, estornos e líquido separados.
6. **Cortesias.** Contadas pelo `status = manual` com acesso válido. Não há data de concessão, quem concedeu nem conversão posterior — ver lacunas.
7. **Pagamentos pendentes.** Assinaturas `pending` (checkout aberto e não pago) já ficam fora de pagantes e da lista ✔️.

### Definições documentadas (valem a partir de agora)

| Indicador | Definição |
|---|---|
| Cadastro | conta no Supabase Auth, exceto contas do dono |
| Confirmado | cadastro que já entrou ao menos uma vez (`last_sign_in_at` / e-mail confirmado) |
| Assinante pagante | assinatura `authorized` com acesso válido (`until` no futuro), exceto contas do dono |
| Cortesia ativa | assinatura `manual` com acesso válido, exceto contas do dono |
| Conta grátis | cadastro sem acesso pago nem cortesia válidos |
| Conversão (painel inicial) | cadastros pagantes hoje ÷ cadastros (estoque, hoje) |
| MRR | pagantes ativos × R$ 9,99 (contratado, bruto) |
| ARR | MRR × 12 |
| Receita total | soma dos pagamentos aprovados no Mercado Pago (bruto); líquido = bruto − taxas |

## 5. Mapa de lacunas (o que precisa ser coletado antes de virar indicador)

| Precisa de | Para | Fase |
|---|---|---|
| Histórico de assinatura (cada mudança de status com data) | churn, renovação, retorno após cancelar, tempo de permanência, coortes | 2 |
| Pagamentos copiados do MP para uma tabela local (idempotente pelo id do pagamento) | receita recebida × prevista por mês, taxas, devoluções, inadimplência, coortes de receita | 2 |
| Eventos novos: checkout iniciado, paywall (motivo), limite grátis atingido, filme aberto, onde assistir, busca/filtro, sorteio (qual filme), salvar/avaliar | funil de 10 etapas, inteligência de uso, catálogo mais visto/pesquisado | 2 |
| UTM completo + dispositivo na 1ª visita, levados até o cadastro e a assinatura | aquisição por canal/campanha, receita e retenção por canal | 2 |
| Custos de marketing por mês e canal (entrada manual no painel) | CAC, CAC por canal | 3 |
| Cortesia com data de concessão, responsável e motivo | eficiência das cortesias | 2 |
| Status e resolução nos alertas | histórico de alertas | 5 |

Indicadores que JÁ dá para calcular com dados reais: cadastros e confirmação; pagantes, cortesias, MRR/ARR; receita aprovada, taxas e líquido (via MP); funil da trilha (visita → 7 perguntas → e-mail); indicações grátis usadas (1ª, 2ª, 3ª); ativos por dia (DAU/WAU/MAU de logados); comunidade (resenhas, HYPAR, autores); créditos e custo da IA; cobertura do "onde assistir"; completude do catálogo (sinopse, gênero, curadoria, ficha, bastidores, Grau de Feijão).

Indicadores que dependem de histórico (aparecerão com amostra e aviso de baixa confiança): churn, retenção, LTV, coortes, projeções. Com 3 assinantes, qualquer taxa será apresentada com o tamanho da amostra.

## 6. Plano de execução (uma fase por conversa)

- **Fase 2 — estrutura analítica:** tabelas `sub_history` (histórico de assinatura, alimentada pelo webhook e pela concessão de cortesia) e `payments` (cópia idempotente do MP + sincronização manual pelo painel); eventos novos em `metrics` (mesma tabela, com `step`/`ref` e índice); UTM completo e dispositivo; cortesia com motivo/responsável/data. Tudo com SQL não destrutivo, rodado pelo ▶️ do painel.
- **Fase 3 — negócio:** Visão geral com filtros de período (hoje, 7/30/90 dias, mês atual/anterior, ano, personalizado), variação × período anterior e gráficos; Financeiro (MRR/ARR/ARPU/churn de assinantes e de receita, recebido × previsto, bruto/taxas/devoluções/líquido, projeções 3/6/12 meses com premissas); Assinantes (indicadores, ficha individual, coortes); Funil de 10 etapas; custos de marketing para CAC.
- **Fase 4 — uso e produto:** Inteligência de uso (DAU/WAU/MAU, sorteador, catálogo, experiência grátis), Catálogo (quantitativos, uso, completude), Comunidade (participação × retenção, como associação), Cortesias (eficiência).
- **Fase 5 — automação:** central de alertas com histórico/status/resolução e alertas comerciais (quedas e altas), relatórios comparativos, perguntas à IA sobre os dados do painel (só dados reais, com período, fonte e limitações), reorganização final do menu nos 11 módulos.

Decisões do André (08/12/2026): sem cupons (o módulo fica só "Cortesias") e sem módulo "Configurações" (menu com 10 módulos).

## 7. Fase 2 — estrutura analítica (feita em 08/12/2026)

| Lacuna (seção 5) | Onde ficou |
|---|---|
| Histórico de assinatura | `sub_history` (de → para, data de acesso, origem da mudança, motivo, responsável) |
| Pagamentos locais | `payments` (id do MP como chave; bruto, taxa, líquido, devolvido, status, tipo) |
| Eventos do funil e do catálogo | `metrics` com `ref`/`dev`: limite, paywall (motivo), checkout (servidor), bastidores, onde, busca, filtro, sorteado, avaliar, salvar |
| UTM completo + dispositivo | `visitors` (por navegador) → `user_origin` (por conta, no login ou na assinatura; 1ª origem vale para sempre) |
| Cortesia com data, responsável e motivo | `courtesies` |

Mapa do funil de 10 etapas para a Fase 3 (dados já coletados): 1 visita (`metrics.visita`) · 2 cadastro iniciado (`trilha_email`) · 3 cadastro concluído (Supabase Auth, `last_sign_in_at`) · 4–6 1ª/2ª/3ª indicação (`free_picks`) · 7 paywall (`metrics.paywall`) · 8 checkout (`metrics.checkout` + `sub_history` pending) · 9 pagamento aprovado (`payments`) · 10 assinatura ativada (`sub_history` → authorized).

**Retenção e acesso.** Todas as tabelas novas têm RLS ligada e sem políticas: só o servidor (chave de serviço) lê e grava; o navegador nunca acessa. Eventos de uso não guardam IP nem e-mail (só o número aleatório do navegador); a ligação com a conta fica em `user_origin` (1 linha por conta) e no evento `ativo`, como antes. A busca guarda o texto digitado sem e-mails e sem números longos. Sem apagamento automático por enquanto (volume pequeno); se for preciso, a sugestão é manter eventos de uso por 24 meses e histórico financeiro (`payments`, `sub_history`, `courtesies`) sem prazo, por ser registro contábil. Quando uma pessoa pedir exclusão de dados, apagar as linhas do e-mail dela em `user_origin`, `courtesies` e `sub_history` (os pagamentos ficam pelo registro fiscal).

## 8. Fase 3 — definições dos indicadores de negócio (08/12/2026)

Código: `functions/_negocio.js`. Tudo em horário de Brasília, sem as contas do dono.

| Indicador | Definição |
|---|---|
| Pagamento cobrado | assinatura com status approved, refunded ou charged_back (entrou dinheiro; devolução/estorno aparecem à parte) |
| Pagante numa data (séries e churn) | pagamento de assinatura APROVADO nos 33 dias até a data (mensal + 3 dias de folga, a mesma regra do acesso) |
| Pagantes agora / MRR atual | assinatura authorized com acesso válido (estoque, como na Fase 1) |
| Novo assinante | 1º pagamento cobrado do e-mail dentro do período |
| Cancelamento | mudança para cancelled no histórico (uma por pessoa no período) |
| Churn de assinantes | cancelados no período que eram pagantes no início ÷ pagantes no início |
| Churn de receita | MRR perdido por esses cancelamentos ÷ MRR do início (igual ao de assinantes enquanto houver um só plano) |
| Retenção | 100% − churn |
| ARPU (mensal) | líquido recebido nos 30 dias até o fim do período ÷ cobranças pagas nesses dias (= assinantes-mês, plano mensal). A divisão pela média de pagantes inflava o valor com a base crescendo (quem assina no fim da janela paga o mês inteiro) |
| LTV (estimativa) | líquido médio por cobrança ÷ churn mensal (90 dias). Sem cancelamentos, mostra o já gerado em média (líquido × meses de permanência). Baixa confiança abaixo de 30 pagantes |
| CAC | custos de marketing do período (cada lançamento mensal entra proporcional aos dias do mês dentro do período) ÷ novos assinantes; por canal, pela origem da 1ª visita de quem assinou |
| Recebido × previsto | recebido = cobrado no mês; previsto = pagantes no início do mês × R$ 9,99 |
| Inadimplência | cobranças recusadas sem pagamento aprovado da mesma pessoa nos 30 dias seguintes |
| Receitas extraordinárias | pagamentos aprovados que não são de assinatura (Pix antigos, avulsos) |
| Coorte | mês do 1º pagamento; mês k = % que tem pagamento aprovado nos 33 dias até a data do 1º pagamento + k meses |
| Funil | contas criadas no período (etapas 3–10, até hoje); etapas 1–2 e paywall/checkout também por navegador no período. Paywall da conta = chegou à 3ª indicação ou foi direto ao checkout; checkout = histórico "pending" ou qualquer pagamento; pagamento aprovado preenche checkout/paywall de quem assinou direto |
| Projeções | pagantes(m+1) = pagantes(m) × (1 − churn mensal de 90 dias) + novos por mês (média de 90 dias); preço fixo, sem sazonalidade |

## 9. Relatório final da especificação (08/12/2026)

**Implementado:** Fase 1 (auditoria e correções), Fase 2 (coleta: histórico de assinatura, pagamentos locais, origem/UTM/aparelho, eventos do funil e do catálogo, cortesias com motivo), Fase 3 (visão geral com períodos e variação, financeiro completo, assinantes com ficha e coortes, funil de 10 etapas, custos e CAC), Fase 4 (uso, sorteador, experiência grátis, catálogo, comunidade, cortesias), Fase 5 (alertas com histórico, comparativos, IA sobre os dados, aquisição, menu nos 10 módulos).

**Já existia e foi reaproveitado:** Avisos (🔔), aba Supabase, Métricas do funil da trilha, Financeiro e cobranças do MP, Leads, Comunidade/moderação, Chat com IA (custos), Créditos, Onde assistir, Sugestões, Grau de Feijão, Instagram, Cortesias e créditos, tabelas metrics/events/free_picks/posts/hypes/credit_ledger.

**Estruturas novas:** etapa8.sql (sub_history, payments, courtesies, visitors, user_origin, metrics.ref/dev, fdc_coleta), etapa9.sql (mkt_costs, fdc_ativos, fdc_funil), etapa10.sql (fdc_uso), etapa11.sql (alerts). Módulos: _analitica, _negocio, _negocio_dados, _uso, _alertas, _painel_ia.

**Operacionais agora (dados reais):** MRR/ARR, pagantes, novos, cancelamentos, renovações, recusas, inadimplência, receitas separadas (bruto, taxas, reembolsos, estornos, líquido, extraordinárias), cadastros e conversão, funil por conta, ativos 7/30 e DAU/WAU/MAU (dias logados desde a Etapa 5), comunidade, completude do acervo, alertas financeiros e técnicos.

**Aguardando coleta/amostra:** origem/campanha/aparelho por conta (só contas novas desde 08/12/2026), eventos do catálogo e do paywall (desde 08/12/2026), CAC (depende de lançar custos), churn/LTV/coortes/projeções (amostra pequena: baixa confiança), alertas comerciais (precisam de volume mínimo de 5 por semana).

**Limitações conhecidas:** sessões e tempo de tela não são medidos (um registro por navegador, por ação, por dia); sorteios contados por dia de uso; o acervo não tem imagem nem classificação indicativa; navegadores diferentes da mesma pessoa contam separados nos eventos anônimos.

**Dependem de serviços externos:** e-mails de login (Supabase Auth) não geram evento de falha; disponibilidade em streaming depende da conferência manual (Gemini); custos de marketing precisam ser lançados à mão (sem integração com Meta/Google Ads).
