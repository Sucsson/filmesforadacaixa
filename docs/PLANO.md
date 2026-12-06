# Plano de execução do FDC (ponto de partida de cada conversa nova)

Leia este arquivo e `docs/documento-mestre.md` (planejamento consolidado do André) antes de começar.
Trabalhe UMA etapa por conversa, para economizar o limite do plano Pro.

## Decisões do André (06/12/2026) — valem sobre o documento-mestre quando houver conflito
- Executar 100% das decisões do documento-mestre.
- Indicações grátis: exatamente 3 (1 pela trilha de 7 perguntas + 2 pelo chat). Acabam a indicação mensal grátis e a compra de indicações no Pix (preservar saldos/histórico já pagos).
- Créditos do chat: remover os pacotes pagos (5 por R$ 1,99 e 50 por R$ 12,90). MANTER os 10 créditos de presente do assinante. Nunca apagar saldos existentes.
- Onde assistir: mostrar só o nome da plataforma com ✅, sem links, preços ou tipo de acesso.
- Elenco/filmografia: sem TMDB; guardar nas fichas com nível de confiança e o chat nunca inventa.
- Preço da assinatura (R$ 9,99) e regras de cobrança: não mudar.

## Ajustes fora das etapas
- 06/12/2026: "Favoritos do FDC" (marcados pelo dono) virou "Favoritos do Público": calculado em `/api/favs` a partir dos 👍/👎 dos usuários (mínimo 3 votos, 70% positivos, ordem por Wilson, até 30 títulos). Catálogo: filtros principais (busca, premissa, sentimento, continente) e o resto em "Filtros específicos"; faixa compacta no topo ao rolar; avaliados separados em 👍/👎; Salvar ao lado dos polegares em todo card; 🎬 só com o emoji; botão para esconder o chat. Painel do dono virou "Painel de Controle" (sem compras no Pix).

## Etapas (ordem do documento-mestre, seção 42)
- [x] 1. Conversão e experiência gratuita (home, trilha de 7 perguntas com benefícios, cadastro, 1ª indicação em ingresso, sorteio de prévias ilimitado e bloqueado no servidor, 2 indicações pelo chat, contagem central, paywall, vitrine bloqueada da comunidade) — concluída em 06/12/2026
  - Feito: home do visitante só com a chamada + Criar conta/Entrar; trilha de 7 perguntas com 7 benefícios (comunidade e reconhecimento marcados "em breve"); e-mail no fim (as respostas vão no link do e-mail, então funciona em outro aparelho); 1ª indicação em ingresso, escolhida no servidor sem IA (`functions/_trilha.js`, `/api/trilha`); prévias ilimitadas e bloqueadas (`/api/roll` só manda categoria e nº de ingresso); chat da conta grátis gasta 1 indicação por conversa só quando entrega o filme (dúvidas, perguntas de esclarecimento e falhas não gastam; limites de 8 mensagens por conversa e 30 por dia); contagem central em `supabase/etapa1.sql`; paywall do documento-mestre (recursos ainda inexistentes marcados "em breve"); vitrine bloqueada da comunidade (sem dados, nada a vazar); compra de indicações no Pix encerrada (saldos comprados continuam valendo no chat); termos atualizados; testes em `tests/etapa1.test.mjs`.
  - Decisão a confirmar pelo André: boas-vindas já usadas no sistema antigo contam dentro das 3 (quem gastou as 3 antigas não ganha mais).
  - Pendências para outras etapas: pacotes pagos do chat seguem no ar para assinantes (saem na Etapa 3); métricas por pergunta da trilha (Etapa 5; hoje só fica o evento `trilha_indicacao`).
- [x] 2. Comunidade (resenhas, discussões por filme, HYPAR, moderação, rankings só com dados reais) — concluída em 06/12/2026
  - Feito: aba "Comunidade" para assinantes (rotas #comunidade, #comunidade/filme/…, #comunidade/autor/…) com resenhas recentes e em destaque, discussões recentes, Top 10 filmes, filmes mais comentados e ranking de escritores (cada ranking só aparece acima de um mínimo de participação real; abaixo dele mostra "ainda reunindo participação"); apelido público + aceite das regras (e-mail nunca exposto); resenhas (uma por pessoa por filme, editar/excluir, aviso de spoiler), respostas a resenhas e discussão por filme; HYPAR (um por pessoa, não vale na própria, registrado em `hypes`); denúncias com 3 pessoas diferentes ocultando automaticamente e e-mail ao dono; moderação no Painel (ocultar, manter, restaurar, remover, suspender/reativar apelido); limites contra spam (8 publicações/hora, 20 s entre publicações, sem links, sem texto repetido, tamanho mínimo); botão 💬 em cada filme do catálogo e no sorteio; conta grátis segue com a vitrine bloqueada (servidor devolve 403); textos de "em breve" atualizados; termos com seção Comunidade. SQL: `supabase/etapa2.sql`. Testes: `tests/etapa2.test.mjs`.
  - Ajuste do André (06/12): a comunidade tem duas áreas. "✍️ Resenhas" (campo próprio para escrever sobre um filme do catálogo, destaques, recentes e rankings) e "💬 Discussões e pontos de vista" (fórum: tópicos com título, filme opcional e respostas; página de cada tópico). A página do filme mostra as resenhas e as discussões sobre ele. SQL: `supabase/etapa2b.sql` (os comentários soltos antigos viram tópicos).
  - Regras configuráveis em `functions/_comunidade.js` (CFG). As recompensas em créditos por resenha/HYPAR/ranking ficam para a Etapa 3 (os dados já ficam registrados).
  - Escala: a página inicial calcula os rankings com os últimos 6 meses (até 3.000 publicações). Se a comunidade crescer muito, passar os cálculos para o banco.
- [ ] 3. Chat e créditos (central de conhecimento, ficha técnica, botões sugeridos, carteira unificada com histórico, recompensas, indicação de amigos, remoção da compra de créditos, controles do dono, custo da IA)
  - Dividida em duas partes, cada uma publicada só depois de testada.
  - [x] 3A. Chat — concluída em 06/12/2026
    - Feito: central de conhecimento `functions/_fdc.js` (regras públicas montadas das constantes reais: preço, 3 indicações, presente de 10 créditos, pacotes, regras da comunidade; sem mecanismos antifraude); o chat atende nos dois modos (cinema e funcionamento do FDC) e não inventa regras nem promete recompensas que ainda não existem; dados da PRÓPRIA conta (saldo, indicações, assinatura, apelido, resenhas e HYPAR recebidos) só quando a pergunta é sobre ela; ficha técnica `functions/_tecnica.js` (direção, roteiro, elenco principal x participações, prêmios, baseado em, curiosidade, confiança), gerada de `curadoria/tecnica/lote*.py`, com cruzamento automático de diretores/atores entre filmes do catálogo e perguntas sobre uma pessoa ("o que mais tem com o Nicolas Cage?"); filme sem ficha técnica: o chat diz que não tem a informação; botões de perguntas sugeridas nos 5 assuntos do documento-mestre (tocar já envia) e 2–3 sugestões para continuar depois de cada resposta; dúvidas sobre o FDC não gastam crédito do assinante (até 20 por dia, evento `chat_fdc`) nem indicação da conta grátis. Testes: `tests/etapa3a.test.mjs` (+ teste de interface em jsdom feito na entrega). Corrigido um teste instável da Etapa 1 (títulos só com números, como 1408, colidiam com o nº do ingresso).
    - Ficha técnica: lote 01 (filmes 0 a 61) pronto; os demais entram pela tarefa agendada de curadoria, um lote por execução.
    - Nenhum SQL novo nesta parte.
  - [ ] 3B. Carteira unificada com histórico, recompensas, indicação de amigos, remoção da compra de créditos, controles do dono e custo da IA (depois da aprovação dos valores pelo André)
- [ ] 4. Descoberta (recém-adicionados, filtros com Premissa/Sentimento em destaque e "Filtros avançados", adaptação literária, bastidores, ícone da tela inicial)
- [ ] 5. Gestão (mapa VOD sem links, relatório de cobertura, métricas do funil/comunidade/créditos)

## Arquitetura atual (resumo)
- Cloudflare Pages: `public/` (index.html, app.js, admin.html, termos.html) e `functions/api/*` (servidor). Push na main publica. Segredos só no painel da Cloudflare.
- Supabase: login por link mágico; tabelas subscriptions, user_state, chat_credits, chat_usage, chat_messages, chat_feedback, pix_orders, events, sub_claims (+ RPCs use_spin, add_credits, add_chat_credits, use_chat_credit, give_chat_gift). SQL em `supabase/*.sql` (o André roda no SQL Editor). Etapa 1 acrescentou free_picks, trail_answers, RPCs free_pick_status/use_free_pick e a coluna chat_messages.conv (`supabase/etapa1.sql`). Etapa 2: profiles, posts, hypes, reports, RPCs hype_toggle/report_post (`supabase/etapa2.sql`).
- Mercado Pago: assinatura no cartão sem login (/api/subscribe + /api/claim), webhook /api/mp-webhook, Pix avulso.
- Chat: /api/chat (Anthropic, claude-haiku-5-5), catálogo + fichas (`functions/_fichas.js`) + curadoria (`functions/_curadoria.js`).
- Dados dos filmes: `functions/_catalog.js`, `_curadoria.js`, `_fichas.js`, `_onde.js`, `_moods.js`. Lotes em `curadoria/` (tarefa agendada a cada 5h).
- Painel do dono: /admin.html (/api/admin/*). Saúde: /api/health.
- Testes: `tests/assinatura-sem-login.test.mjs`, `tests/etapa1.test.mjs` e `tests/etapa2.test.mjs` (node). Cache: subir `app.js?v=` em index.html a cada mudança no app.js.
