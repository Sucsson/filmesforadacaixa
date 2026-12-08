-- Etapa 5B: métricas do funil, da comunidade, dos créditos e de retenção (Painel de Controle).
-- Cole no Supabase: "SQL Editor" > "New query" > "Run". Pode rodar mais de uma vez sem problema.
-- Não mexe em nenhum dado existente: só cria a tabela de métricas e a função que soma tudo para o Painel.

-- Eventos de uso, um por navegador por etapa por dia (o índice único impede contar duas vezes).
--   sid:   número aleatório guardado no navegador (não identifica a pessoa)
--   kind:  visita · cta · trilha_inicio · trilha_q (step 1 a 7) · trilha_email · ativo · comunidade · sorteio · assinar
--   email: só no evento "ativo" (pessoa logada; conferido pelo servidor), para medir retenção e ligar a origem à conta
--   src:   de onde a pessoa chegou na primeira visita (instagram, facebook, tiktok, whatsapp, google, indicacao, outro, direto)
create table if not exists public.metrics (
  id         bigserial primary key,
  sid        text not null,
  kind       text not null,
  step       smallint not null default 0,
  day        date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  src        text,
  email      text,
  created_at timestamptz default now()
);
-- Depois do etapa8.sql a regra passa a incluir o objeto do evento (metrics_uq2); aí este índice antigo não volta.
do $$ begin
  if to_regclass('public.metrics_uq2') is null then
    create unique index if not exists metrics_uq on public.metrics (sid, kind, step, day);
  end if;
end $$;
create index if not exists metrics_day_idx on public.metrics (day, kind);
create index if not exists metrics_email_idx on public.metrics (email) where email is not null;
alter table public.metrics enable row level security;   -- sem políticas: só o servidor acessa
grant all on public.metrics to service_role;
grant usage, select on sequence public.metrics_id_seq to service_role;

-- Tudo o que o Painel mostra em "Métricas", somado no banco (sem limite de linhas).
-- p_days: período (1 a 365 dias, contando hoje, no horário de Brasília). p_skip: e-mails do dono (ficam de fora).
create or replace function public.fdc_metrics(p_days integer default 30, p_skip text[] default '{}')
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  nd   integer := greatest(1, least(coalesce(p_days, 30), 365));
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  d0   date := today - (nd - 1);
  t0   timestamptz := (d0::timestamp at time zone 'America/Sao_Paulo');
  skip text[] := (select coalesce(array_agg(lower(x)), '{}') from unnest(coalesce(p_skip, '{}')) x);
  o    jsonb := jsonb_build_object('days', nd, 'from', d0, 'to', today);
  j    jsonb;
  -- navegadores do dono (qualquer navegador onde ele entrou) ficam fora de tudo
  own  text[];
begin
  own := array(select distinct sid from metrics where kind = 'ativo' and lower(email) = any(skip));

  -- ---------- funil (navegadores únicos por etapa, por origem) ----------
  select coalesce(jsonb_agg(jsonb_build_object('k', kind, 's', step, 'src', src, 'n', n)), '[]') into j from (
    select kind, step, coalesce(src, 'direto') src, count(distinct sid) n
    from metrics where day >= d0 and kind <> 'ativo' and sid <> all(own)
    group by 1, 2, 3) q;
  o := o || jsonb_build_object('funnel', j);

  -- contas ativas e assinaturas por origem da primeira visita
  select coalesce(jsonb_agg(jsonb_build_object('src', src, 'accounts', a, 'paid', p)), '[]') into j from (
    select coalesce(m.src, 'direto') src, count(distinct m.email) a,
      count(distinct m.email) filter (where exists (select 1 from subscriptions s where s.email = m.email
        and s.status in ('authorized', 'cancelled', 'paused') and s.until is not null)) p
    from metrics m where m.kind = 'ativo' and m.day >= d0 and not (lower(m.email) = any(skip))
    group by 1) q;
  o := o || jsonb_build_object('sources', j);

  -- ---------- contas novas no período: cadastro, ativação, indicações grátis e assinatura ----------
  with u as (
    select lower(email) e, last_sign_in_at from auth.users
    where created_at >= t0 and email is not null and not (lower(email) = any(skip))
  ), fp as (
    select u.e, (select count(*) from free_picks f where f.email = u.e and f.source in ('trilha', 'chat')) n
    from u
  )
  select jsonb_build_object(
    'signups', (select count(*) from u),
    'activated', (select count(*) from u where last_sign_in_at is not null),
    'picks0', (select count(*) from fp where n = 0),
    'picks1', (select count(*) from fp where n = 1),
    'picks2', (select count(*) from fp where n = 2),
    'picks3', (select count(*) from fp where n >= 3),
    'paid', (select count(*) from u where exists (select 1 from subscriptions s where s.email = u.e
      and s.status in ('authorized', 'cancelled', 'paused') and s.until is not null))
  ) into j;
  o := o || jsonb_build_object('accounts', j);

  -- indicações grátis entregues no período (filmes revelados), por origem
  select jsonb_build_object(
    'trilha', count(*) filter (where source = 'trilha'),
    'chat', count(*) filter (where source = 'chat'),
    'people', count(distinct email))
  into j from free_picks where created_at >= t0 and not (lower(email) = any(skip));
  o := o || jsonb_build_object('picks', j);

  -- ---------- assinaturas ----------
  select jsonb_build_object(
    'new', (select count(*) from events where kind = 'assinatura_nova' and created_at >= t0),
    'cancelled', (select count(*) from events where kind = 'assinatura_cancelled' and created_at >= t0),
    'paused', (select count(*) from events where kind = 'assinatura_paused' and created_at >= t0),
    'paying', (select count(*) from subscriptions where status = 'authorized' and until > now() and not (lower(email) = any(skip))),
    'active', (select count(*) from subscriptions where until > now() and status <> 'pending' and not (lower(email) = any(skip))),
    'courtesy', (select count(*) from subscriptions where status = 'manual' and until > now() and not (lower(email) = any(skip))))
  into j;
  o := o || jsonb_build_object('subs', j);

  -- ---------- retenção (pessoas logadas) ----------
  with a as (
    select lower(email) e, count(distinct day) dd, max(day) last
    from metrics where kind = 'ativo' and day >= d0 and email is not null and not (lower(email) = any(skip))
    group by 1
  )
  select jsonb_build_object(
    'active', (select count(*) from a),
    'active7', (select count(distinct lower(email)) from metrics where kind = 'ativo' and day >= today - 6 and email is not null and not (lower(email) = any(skip))),
    'returning', (select count(*) from a where dd >= 2),
    'avgDays', (select coalesce(round(avg(dd)::numeric, 1), 0) from a),
    'activeSubs', (select count(*) from a where exists (select 1 from subscriptions s where s.email = a.e and s.until > now() and s.status <> 'pending')),
    'roll', (select count(distinct sid) from metrics where kind = 'sorteio' and day >= d0 and sid <> all(own)))
  into j;
  o := o || jsonb_build_object('retention', j);

  -- ---------- chat ----------
  if to_regclass('public.chat_usage') is not null then
    select jsonb_build_object('messages', count(*), 'people', count(distinct email),
      'in_tokens', coalesce(sum(in_tokens), 0), 'cache_read', coalesce(sum(cache_read), 0),
      'cache_write', coalesce(sum(cache_write), 0), 'out_tokens', coalesce(sum(out_tokens), 0))
    into j from chat_usage where created_at >= t0 and not (lower(email) = any(skip));
    o := o || jsonb_build_object('chat', j);
  end if;

  -- ---------- comunidade ----------
  if to_regclass('public.posts') is not null then
    select jsonb_build_object(
      'reviews', count(*) filter (where kind = 'review'),
      'comments', count(*) filter (where kind = 'comment'),
      'authors', count(distinct email),
      'reviewAuthors', count(distinct email) filter (where kind = 'review'))
    into j from posts where created_at >= t0 and status in ('ok', 'hidden') and not (lower(email) = any(skip));
    o := o || jsonb_build_object('community', j || jsonb_build_object(
      'hypes', (select count(*) from hypes where created_at >= t0 and not (lower(email) = any(skip))),
      'hypedPeople', (select count(distinct p.email) from hypes h join posts p on p.id = h.post_id where h.created_at >= t0 and not (lower(h.email) = any(skip))),
      'members', (select count(*) from profiles where not banned and not (lower(email) = any(skip))),
      'newMembers', (select count(*) from profiles where created_at >= t0 and not (lower(email) = any(skip))),
      'participants', (select count(distinct x.e) from (
          select lower(email) e from posts where created_at >= t0 and status in ('ok', 'hidden')
          union select lower(email) from hypes where created_at >= t0) x where not (x.e = any(skip))),
      'readers', (select count(distinct sid) from metrics where kind = 'comunidade' and step = 1 and day >= d0 and sid <> all(own)),
      'reads', (select count(*) from metrics where kind = 'comunidade' and step = 1 and day >= d0 and sid <> all(own)),
      'returningReaders', (select count(*) from (select sid from metrics where kind = 'comunidade' and step = 1 and day >= d0 and sid <> all(own) group by sid having count(distinct day) >= 2) r),
      'top', (select coalesce(jsonb_agg(t), '[]') from (
          select p.film, count(distinct p.id) posts,
            (select count(*) from hypes h join posts p2 on p2.id = h.post_id where p2.film = p.film and h.created_at >= t0) hypes,
            count(distinct p.email) people
          from posts p where p.created_at >= t0 and p.status in ('ok', 'hidden') and not (lower(p.email) = any(skip))
          group by p.film order by count(distinct p.id) desc, count(distinct p.email) desc, p.film limit 5) t)));
  end if;

  -- ---------- créditos ----------
  if to_regclass('public.credit_ledger') is not null then
    select jsonb_build_object(
      'granted', coalesce(sum(delta) filter (where delta > 0 and kind <> 'estorno'), 0),
      'spent', greatest(0, coalesce(-sum(delta) filter (where delta < 0), 0) - coalesce(sum(delta) filter (where kind = 'estorno'), 0)),
      'byKind', (select coalesce(jsonb_object_agg(kind, n), '{}') from (select kind, sum(delta) n from credit_ledger
          where created_at >= t0 and delta > 0 and kind <> 'estorno' and not (lower(email) = any(skip)) group by kind) k))
    into j from credit_ledger where created_at >= t0 and not (lower(email) = any(skip));
    o := o || jsonb_build_object('credits', j || jsonb_build_object(
      'balance', (select coalesce(sum(balance), 0) from chat_credits where balance > 0 and not (lower(email) = any(skip))),
      'holders', (select count(*) from chat_credits where balance > 0 and not (lower(email) = any(skip))),
      'pending', (select count(*) from referrals where status = 'pendente'),
      'rejected', (select count(*) from referrals where status = 'recusada' and coalesce(done_at, created_at) >= t0),
      'rewarded', (select count(*) from referrals where status = 'recompensada' and coalesce(done_at, created_at) >= t0)));
  end if;

  return o;
end $$;
revoke all on function public.fdc_metrics(integer, text[]) from public, anon, authenticated;
grant execute on function public.fdc_metrics(integer, text[]) to service_role;
