-- Etapa 8, Fase 2 (painel de inteligência): estrutura analítica.
-- Cole no Supabase: "SQL Editor" > "New query" > "Run" (ou ▶️ Rodar no Supabase, na aba 🗄️ Supabase do Painel).
-- Pode rodar mais de uma vez. NÃO apaga nenhum dado: só cria tabelas, acrescenta colunas e copia o que já existe.
--
--   sub_history  cada mudança de assinatura (status e/ou data de acesso), com a origem da mudança
--   payments     cópia local dos pagamentos do Mercado Pago (um por id de pagamento; repetir não duplica)
--   courtesies   cada cortesia dada no Painel: quem deu, quando, motivo e até quando
--   visitors     origem da 1ª visita de cada navegador (UTM completo + tipo de aparelho)
--   user_origin  a mesma origem ligada à conta (no 1º login ou na assinatura); a 1ª origem nunca é trocada
--   metrics      ganha "ref" (o filme, a busca ou o filtro do evento) e "dev" (celular, tablet, computador)

-- ---------- histórico de assinatura ----------
create table if not exists public.sub_history (
  id             bigserial primary key,
  email          text not null,
  status_from    text,
  status_to      text,
  until_from     timestamptz,
  until_to       timestamptz,
  preapproval_id text,
  source         text not null default 'sistema',   -- mercadopago · checkout · painel · reembolso · registro_inicial
  reason         text,
  actor          text,                               -- quem fez (e-mail do dono, nas ações do Painel)
  created_at     timestamptz not null default now()
);
create index if not exists sub_history_email_idx on public.sub_history (lower(email), created_at);
create index if not exists sub_history_created_idx on public.sub_history (created_at);
alter table public.sub_history enable row level security;
grant all on public.sub_history to service_role;
grant usage, select on sequence public.sub_history_id_seq to service_role;

-- ---------- pagamentos (cópia do Mercado Pago) ----------
create table if not exists public.payments (
  id             text primary key,                  -- id do pagamento no Mercado Pago
  kind           text not null default 'assinatura', -- assinatura · pix · outro
  email          text,
  preapproval_id text,
  status         text,                              -- approved · rejected · refunded · charged_back · pending…
  status_detail  text,
  method         text,
  amount         numeric(12, 2) not null default 0,  -- bruto
  fee            numeric(12, 2),                    -- taxas do Mercado Pago
  net            numeric(12, 2),                    -- líquido recebido
  refunded       numeric(12, 2) not null default 0,  -- valor devolvido
  date_created   timestamptz,
  date_approved  timestamptz,
  date_updated   timestamptz,
  synced_at      timestamptz not null default now()
);
create index if not exists payments_date_idx on public.payments (coalesce(date_approved, date_created));
create index if not exists payments_email_idx on public.payments (lower(email));
alter table public.payments enable row level security;
grant all on public.payments to service_role;

-- ---------- cortesias ----------
create table if not exists public.courtesies (
  id          bigserial primary key,
  email       text not null,
  granted_at  timestamptz not null default now(),
  granted_by  text,
  reason      text,
  until       timestamptz,
  prev_status text,   -- situação da pessoa antes da cortesia (null = nunca teve assinatura)
  created_at  timestamptz not null default now()
);
create index if not exists courtesies_email_idx on public.courtesies (lower(email), granted_at);
alter table public.courtesies enable row level security;
grant all on public.courtesies to service_role;
grant usage, select on sequence public.courtesies_id_seq to service_role;

-- ---------- origem: navegador e conta ----------
create table if not exists public.visitors (
  sid          text primary key,
  src          text,
  utm_source   text,
  utm_medium   text,
  utm_campaign text,
  utm_content  text,
  utm_term     text,
  referrer     text,   -- só o domínio de onde veio (ex.: instagram.com)
  landing      text,   -- caminho da 1ª página (sem parâmetros)
  dev          text,   -- celular · tablet · computador
  first_day    date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  created_at   timestamptz not null default now()
);
create index if not exists visitors_day_idx on public.visitors (first_day);
alter table public.visitors enable row level security;
grant all on public.visitors to service_role;

create table if not exists public.user_origin (
  email        text primary key,
  sid          text,
  src          text,
  utm_source   text,
  utm_medium   text,
  utm_campaign text,
  utm_content  text,
  utm_term     text,
  referrer     text,
  landing      text,
  dev          text,
  first_day    date,
  via          text,   -- login · assinatura (em que momento a origem foi ligada à conta)
  linked_at    timestamptz not null default now()
);
alter table public.user_origin enable row level security;
grant all on public.user_origin to service_role;

-- ---------- eventos de uso: objeto do evento e aparelho ----------
alter table public.metrics add column if not exists ref text not null default '';
alter table public.metrics add column if not exists dev text;
-- Um por navegador por etapa por dia POR OBJETO (dois filmes diferentes no mesmo dia contam os dois).
create unique index if not exists metrics_uq2 on public.metrics (sid, kind, step, day, ref);
drop index if exists public.metrics_uq;   -- índice antigo (sem ref); a regra nova acima o substitui
create index if not exists metrics_kind_ref_idx on public.metrics (kind, day, ref) where ref <> '';

-- ---------- cópia do que já existe (só na primeira vez) ----------
-- Situação atual de cada assinatura vira o primeiro registro do histórico.
insert into public.sub_history (email, status_to, until_to, preapproval_id, source, reason, created_at)
select s.email, s.status, s.until, s.preapproval_id, 'registro_inicial', 'situação no dia em que o histórico começou', coalesce(s.updated_at, now())
from public.subscriptions s
where not exists (select 1 from public.sub_history h where h.source = 'registro_inicial' and lower(h.email) = lower(s.email));
-- Assinaturas novas, cancelamentos e pausas já avisados por e-mail (tabela events) entram com a data original.
insert into public.sub_history (email, status_to, source, reason, created_at)
select lower(m[1]), case e.kind when 'assinatura_nova' then 'authorized' when 'assinatura_cancelled' then 'cancelled' else 'paused' end,
  'mercadopago', 'copiado dos avisos antigos', e.created_at
from public.events e
cross join lateral regexp_match(e.detail, '([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})') m
where e.kind in ('assinatura_nova', 'assinatura_cancelled', 'assinatura_paused') and m is not null
  and not exists (select 1 from public.sub_history h where h.source = 'mercadopago' and h.reason = 'copiado dos avisos antigos'
    and lower(h.email) = lower(m[1]) and h.created_at = e.created_at);
-- Cortesias que já existiam (sem data de concessão nem responsável registrados).
insert into public.courtesies (email, granted_at, granted_by, reason, until)
select s.email, coalesce(s.updated_at, now()), '(antes do registro)', s.note, s.until
from public.subscriptions s
where s.status = 'manual' and not exists (select 1 from public.courtesies c where lower(c.email) = lower(s.email));

-- ---------- conferência da coleta (Painel > Métricas > Coleta de dados) ----------
-- p_days: período (1 a 365, contando hoje). p_skip: e-mails do dono (ficam de fora).
create or replace function public.fdc_coleta(p_days integer default 7, p_skip text[] default '{}')
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  nd   integer := greatest(1, least(coalesce(p_days, 7), 365));
  d0   date := (now() at time zone 'America/Sao_Paulo')::date - (nd - 1);
  t0   timestamptz := (d0::timestamp at time zone 'America/Sao_Paulo');
  skip text[] := (select coalesce(array_agg(lower(x)), '{}') from unnest(coalesce(p_skip, '{}')) x);
  own  text[];
  o    jsonb := jsonb_build_object('days', nd, 'from', d0);
  j    jsonb;
begin
  own := array(select distinct sid from metrics where kind = 'ativo' and lower(email) = any(skip));
  -- eventos: navegadores únicos e registros por tipo/etapa
  select coalesce(jsonb_agg(jsonb_build_object('k', kind, 's', step, 'people', p, 'rows', n)), '[]') into j from (
    select kind, step, count(distinct sid) p, count(*) n from metrics
    where day >= d0 and sid <> all(own) group by 1, 2 order by 1, 2) q;
  o := o || jsonb_build_object('events', j);
  -- objetos mais frequentes (filmes, buscas, filtros)
  select coalesce(jsonb_object_agg(kind, top), '{}') into j from (
    select kind, jsonb_agg(jsonb_build_object('ref', ref, 'n', n) order by n desc) top from (
      select kind, ref, count(distinct sid) n, row_number() over (partition by kind order by count(distinct sid) desc, ref) rk
      from metrics where day >= d0 and ref <> '' and sid <> all(own) group by kind, ref) r
    where rk <= 8 group by kind) q;
  o := o || jsonb_build_object('top', j);
  -- aparelho dos eventos
  select coalesce(jsonb_object_agg(coalesce(dev, '?'), n), '{}') into j from (
    select dev, count(distinct sid) n from metrics where day >= d0 and sid <> all(own) group by 1) q;
  o := o || jsonb_build_object('devices', j);
  -- navegadores novos por origem/campanha
  select coalesce(jsonb_agg(jsonb_build_object('src', src, 'medium', utm_medium, 'campaign', utm_campaign, 'dev', dev, 'n', n) order by n desc), '[]') into j from (
    select coalesce(src, 'direto') src, utm_medium, utm_campaign, dev, count(*) n
    from visitors where first_day >= d0 and sid <> all(own) group by 1, 2, 3, 4) q;
  o := o || jsonb_build_object('visitors', j);
  o := o || jsonb_build_object('origin', jsonb_build_object(
    'accounts', (select count(*) from auth.users where email is not null and not (lower(email) = any(skip))),
    'linked', (select count(*) from user_origin where not (lower(email) = any(skip))),
    'linkedPeriod', (select count(*) from user_origin where linked_at >= t0 and not (lower(email) = any(skip)))));
  o := o || jsonb_build_object('history', jsonb_build_object(
    'rows', (select count(*) from sub_history where created_at >= t0 and source <> 'registro_inicial' and not (lower(email) = any(skip))),
    'last', (select coalesce(jsonb_agg(h), '[]') from (select email, status_from, status_to, until_to, source, reason, created_at
      from sub_history where not (lower(email) = any(skip)) order by created_at desc, id desc limit 12) h)));
  o := o || jsonb_build_object('payments', jsonb_build_object(
    'rows', (select count(*) from payments),
    'approved', (select count(*) from payments where status = 'approved'),
    'lastSync', (select max(synced_at) from payments)));
  o := o || jsonb_build_object('courtesies', (select coalesce(jsonb_agg(c), '[]') from (
    select email, granted_at, granted_by, reason, until from courtesies where not (lower(email) = any(skip))
    order by granted_at desc, id desc limit 30) c));
  return o;
end $$;
revoke all on function public.fdc_coleta(integer, text[]) from public, anon, authenticated;
grant execute on function public.fdc_coleta(integer, text[]) to service_role;
