# Filmes fora da caixa — site com assinatura automática

Site: https://filmesforadacaixa.com.br

## Como funciona

- Quem entra com o e-mail ganha 3 giros grátis de boas-vindas e, depois, 1 giro grátis por semana. Também dá para comprar giros avulsos (R$ 2,99 cada) no Pix, com liberação automática (rode também `supabase/giros.sql`). Sem login não há giro.
- Para assinar, a pessoa entra com o e-mail (link de acesso, sem senha) e paga com cartão no Mercado Pago.
- O Mercado Pago avisa o site (`/api/mp-webhook`) e o acesso é liberado na hora, em qualquer aparelho.
- Se a assinatura for cancelada, o acesso vale até o fim do período já pago.
- O acervo completo só sai do servidor para quem tem assinatura ativa.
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
| `ADMIN_EMAIL` | seu e-mail de dono |
| `SITE_URL` | `https://filmesforadacaixa.com.br` |

## Configuração do Cloudflare Pages

- Framework preset: **None**
- Build command: *(vazio)*
- Build output directory: `public`

## Supabase

1. SQL Editor > New query > cole `supabase/schema.sql` > Run.
2. Authentication > URL Configuration:
   - Site URL: `https://filmesforadacaixa.com.br`
   - Redirect URLs: `https://filmesforadacaixa.com.br/**`
3. Authentication > Emails > SMTP: configure um SMTP próprio (por exemplo Resend, grátis até 3.000 e-mails/mês).
   O envio padrão do Supabase tem limite muito baixo de e-mails por hora.

## Mercado Pago

1. https://www.mercadopago.com.br/developers > Suas integrações > Criar aplicação
   (tipo: pagamentos online; produto: assinaturas).
2. Copie o **Access Token de produção**.
3. Em Webhooks (Notificações): URL `https://filmesforadacaixa.com.br/api/mp-webhook`,
   eventos **Planos e assinaturas** (subscription_preapproval e subscription_authorized_payment).
   Copie a **assinatura secreta**.

## Atualizar o acervo

Edite `functions/_catalog.js` (cada filme é uma linha:
`[título, fonte, 0, nota, ano, países, "", sinopse, gêneros, imdb, título original, duração em minutos]`).
