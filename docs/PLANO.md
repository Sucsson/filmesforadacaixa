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

## Etapas (ordem do documento-mestre, seção 42)
- [ ] 1. Conversão e experiência gratuita (home, trilha de 7 perguntas com benefícios, cadastro, 1ª indicação em ingresso, sorteio de prévias ilimitado e bloqueado no servidor, 2 indicações pelo chat, contagem central, paywall, vitrine bloqueada da comunidade)
- [ ] 2. Comunidade (resenhas, discussões por filme, HYPAR, moderação, rankings só com dados reais)
- [ ] 3. Chat e créditos (central de conhecimento, ficha técnica, botões sugeridos, carteira unificada com histórico, recompensas, indicação de amigos, remoção da compra de créditos, controles do dono, custo da IA)
- [ ] 4. Descoberta (recém-adicionados, filtros com Premissa/Sentimento em destaque e "Filtros avançados", adaptação literária, bastidores, ícone da tela inicial)
- [ ] 5. Gestão (mapa VOD sem links, relatório de cobertura, métricas do funil/comunidade/créditos)

## Arquitetura atual (resumo)
- Cloudflare Pages: `public/` (index.html, app.js, admin.html, termos.html) e `functions/api/*` (servidor). Push na main publica. Segredos só no painel da Cloudflare.
- Supabase: login por link mágico; tabelas subscriptions, user_state, chat_credits, chat_usage, chat_messages, chat_feedback, pix_orders, events, sub_claims (+ RPCs use_spin, add_credits, add_chat_credits, use_chat_credit, give_chat_gift). SQL em `supabase/*.sql` (o André roda no SQL Editor).
- Mercado Pago: assinatura no cartão sem login (/api/subscribe + /api/claim), webhook /api/mp-webhook, Pix avulso.
- Chat: /api/chat (Anthropic, claude-haiku-5-5), catálogo + fichas (`functions/_fichas.js`) + curadoria (`functions/_curadoria.js`).
- Dados dos filmes: `functions/_catalog.js`, `_curadoria.js`, `_fichas.js`, `_onde.js`, `_moods.js`. Lotes em `curadoria/` (tarefa agendada a cada 5h).
- Painel do dono: /admin.html (/api/admin/*). Saúde: /api/health.
- Testes: `tests/assinatura-sem-login.test.mjs` (node). Cache: subir `app.js?v=` em index.html a cada mudança no app.js.
