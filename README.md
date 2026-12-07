# Pipoca com Feijão — site com assinatura automática

Site: https://pipocacomfeijao.com.br (antes filmesforadacaixa.com.br, que redireciona para o novo; veja `functions/_middleware.js`)

## Como funciona

- Visitante sem login vê a chamada "Descubra seu filme fora da caixa" e faz a **trilha de 7 perguntas** (`functions/_trilha.js` escolhe o filme no servidor). No fim cria a conta pelo e-mail e recebe a 1ª indicação num ingresso.
- Cada conta tem **3 indicações grátis**: 1 pela trilha + 2 pelo chat (uma por conversa que entrega um filme). A contagem é central, no banco (`supabase/etapa1.sql`: `free_picks`, `free_pick_status`, `use_free_pick`). Depois da 3ª vem o paywall.
- A conta grátis sorteia **prévias bloqueadas** à vontade (`/api/roll` só manda a categoria temática). A vitrine da comunidade aparece bloqueada.
- A compra de indicações e de créditos no Pix foi encerrada; saldos comprados antes continuam valendo no chat.
- **Carteira de créditos** (`/api/carteira`, regras e valores em `functions/_creditos.js`): histórico auditável de cada crédito e consumo, presente de assinante, primeira resenha, amigo indicado que assina (link `/?ref=`). Só assinantes ganham créditos. Rode `supabase/etapa3.sql`.
- **Comunidade** (só assinantes, `/api/comunidade`, regras em `functions/_comunidade.js`): apelido público e regras, resenhas (uma por filme), respostas, fórum "Discussões e pontos de vista" (tópicos com título, filme opcional e respostas), HYPAR (um por pessoa, nunca na própria), denúncias (3 ocultam) e moderação no Painel. Rankings só aparecem com dados reais. Rode `supabase/etapa2.sql` e `supabase/etapa2b.sql`.
- **Chat** (`/api/chat`, Etapa 3A): indica filmes, tira dúvidas sobre eles com a ficha técnica (`functions/_tecnica.js`, sem inventar elenco ou prêmios) e explica o FDC a partir da central de conhecimento `functions/_fdc.js` (montada das regras reais do código). Dados da conta só da própria pessoa. Perguntas sugeridas por assunto e sugestões para continuar. Dúvidas sobre o FDC não gastam crédito (até 20 por dia).
- Para assinar, a pessoa entra com o e-mail (link de acesso, sem senha) e paga com cartão no Mercado Pago.
- O Mercado Pago avisa o site (`/api/mp-webhook`) e o acesso é liberado na hora, em qualquer aparelho.
- Se a assinatura for cancelada, o acesso vale até o fim do período já pago.
- O acervo completo só sai do servidor para quem tem assinatura ativa.
- **Descoberta** (Etapa 4): mural "Recém-adicionados na semana" (datas em `functions/_inclusao.js`; só aparece com inclusões reais), Premissa e Sentimento em destaque e o resto em "Filtros avançados", etiqueta e filtro "📚 Adaptação literária" (`curadoria/adaptacoes.py`), e 🎬 Bastidores com ficha técnica e "também no catálogo" (`functions/_bastidores.js` + `functions/_tecnica.js`, só para assinantes; o chat usa os mesmos dados).
- **Ícone da tela inicial**: `public/icons/` + `public/manifest.webmanifest`, gerados por `python3 scripts/icones.py` a partir de `public/icons/fonte.png`. Para trocar o ícone, substitua esse arquivo e rode o script. A imagem de compartilhamento do link (og:image, WhatsApp etc.) é `public/compartilhar.jpg`.
- **Onde assistir** (Etapa 5A): só o nome das plataformas com ✅, sem links, preços ou tipo de acesso, e só com conferência de até 30 dias (`functions/_onde.js` + `functions/_vod.js`; como conferir em `curadoria/LEIA-ME.md`). O Painel mostra a cobertura e a fila de conferência.
- **Métricas** (Etapa 5B): eventos anônimos de uso (`/api/track`, `functions/_metricas.js`) e a seção Métricas do Painel (funil da trilha, origem/Instagram, contas novas, comunidade, créditos, retenção). Rode `supabase/etapa5.sql`. No link da bio do Instagram, use `https://pipocacomfeijao.com.br/?utm_source=instagram`.
- O dono (ADMIN_EMAIL) vê tudo e tem o painel em `/admin.html`.

## Estrutura

```
public/            site (HTML, JS, ícone)
functions/api/     servidor (Cloudflare Pages Functions)
functions/_catalog.js   acervo de filmes (não é público)
supabase/schema.sql     tabelas do banco
```

## Variáveis de ambiente (Cloudflare Pages > Settings > Variables and secrets)

| Nome | Onde pegar |
|---|---|
| `SUPABASE_URL` | Supabase > Project Settings > API > Project URL |
| `SUPABASE_ANON_KEY` | Supabase > Project Settings > API > anon public |
| `SUPABASE_SERVICE_KEY` | Supabase > Project Settings > API > service_role (secreta!) |
| `MP_ACCESS_TOKEN` | Mercado Pago > Suas integrações > sua aplicação > Credenciais de produção > Access Token (secreta!) |
| `MP_WEBHOOK_SECRET` | Mercado Pago > sua aplicação > Webhooks > Assinatura secreta (secreta!) |
| `ADMIN_EMAIL` | seu e-mail de dono (pode ter mais de um, separados por vírgula: ex. o do link por e-mail e o da conta Google; o primeiro recebe os avisos) |
| `SITE_URL` | `https://pipocacomfeijao.com.br` |

## Configuração do Cloudflare Pages

- Framework preset: **None**
- Build command: *(vazio)*
- Build output directory: `public`

## Supabase

1. SQL Editor > New query > cole `supabase/schema.sql` > Run. Depois rode, nesta ordem, `giros.sql`, `chat.sql`, `chat2.sql`, `claims.sql`, `etapa1.sql`, `etapa2.sql`, `etapa2b.sql`, `etapa3.sql` e `etapa5.sql`.
2. Authentication > URL Configuration:
   - Site URL: `https://pipocacomfeijao.com.br`
   - Redirect URLs: `https://pipocacomfeijao.com.br/**`
3. Authentication > Emails > SMTP: configure um SMTP próprio (por exemplo Resend, grátis até 3.000 e-mails/mês).
   O envio padrão do Supabase tem limite muito baixo de e-mails por hora.

## Mercado Pago

1. https://www.mercadopago.com.br/developers > Suas integrações > Criar aplicação
   (tipo: pagamentos online; produto: assinaturas).
2. Copie o **Access Token de produção**.
3. Em Webhooks (Notificações): URL `https://pipocacomfeijao.com.br/api/mp-webhook`,
   eventos **Planos e assinaturas** (subscription_preapproval e subscription_authorized_payment).
   Copie a **assinatura secreta**.

## Atualizar o acervo

Edite `functions/_catalog.js` (cada filme é uma linha:
`[título, fonte, 0, nota, ano, países, "", sinopse, gêneros, imdb, título original, duração em minutos]`).
Ao incluir um filme novo, registre a data em `functions/_inclusao.js` (é o que alimenta o mural "Recém-adicionados na semana"). Adaptações literárias confirmadas: `curadoria/adaptacoes.py` (veja `curadoria/LEIA-ME.md`).

## Login com Google (opcional)

O botão "Continuar com Google" aparece sozinho quando o Google está ligado no Supabase, e só em navegadores comuns (Safari, Chrome…). No navegador do Instagram, Facebook e outros apps ele fica escondido, porque o Google bloqueia o login ali; nesses casos continua o link por e-mail. A conta é a mesma do link por e-mail quando o e-mail é igual (assinatura, créditos e lista continuam).

1. Google Cloud Console (console.cloud.google.com) > crie um projeto > "APIs e serviços" > "Tela de consentimento OAuth": tipo Externo, nome "Pipoca com Feijão", seu e-mail de suporte, domínio `pipocacomfeijao.com.br`; publique o app ("Publicar app").
2. "Credenciais" > "Criar credenciais" > "ID do cliente OAuth" > tipo "Aplicativo da Web". Em "URIs de redirecionamento autorizados", cole a Callback URL que aparece no Supabase (Authentication > Providers > Google), no formato `https://SEU-PROJETO.supabase.co/auth/v1/callback`.
3. Supabase > Authentication > Providers > Google: ligue, cole o Client ID e o Client Secret e salve. Em até 5 minutos o botão aparece no site.
4. Para a tela do Google mostrar `pipocacomfeijao.com.br` (e não o endereço técnico do Supabase): no cliente OAuth do Google, acrescente `https://pipocacomfeijao.com.br/` em "URIs de redirecionamento autorizados"; no Cloudflare Pages > Settings > Variables and secrets, crie `GOOGLE_CLIENT_ID` com o ID do cliente (é público) e faça um novo deploy. Sem essa variável, o login funciona do jeito padrão do Supabase.
