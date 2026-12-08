-- Etapa 8, Fase 3 (painel de inteligência): negócio. Visão geral, financeiro, assinantes, funil e CAC.
-- Cole no Supabase (ou ▶️ Rodar no Supabase, na aba 🗄️ Supabase do Painel). Pode rodar mais de uma vez. NÃO apaga dados.
--   mkt_costs    custos de marketing lançados à mão no Painel (um valor por mês e canal), para o CAC
--   fdc_ativos   dias em que cada conta usou o site logada (para ativos 7/30 dias e por mês)
--   fdc_funil    navegadores únicos por etapa num período (visita, cadastro iniciado, paywall, checkout…)

create table if not exists public.mkt_costs (
  id         bigserial primary key,
  month      date not null,                 -- 1º dia do mês do gasto
  channel    text not null default 'outro', -- instagram, google, tiktok, facebook, youtube, indicacao, outro…
  amount     numeric(12, 2) not null check (amount >= 0),
  note       text,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists mkt_costs_month_idx on public.mkt_costs (month);
alter table public.mkt_costs enable row level security;
grant all on public.mkt_costs to service_role;
grant usage, select on sequence public.mkt_costs_id_seq to service_role;

create or replace function public.fdc_ativos(p_since date, p_skip text[] default '{}')
returns jsonb language sql security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(e, ds), '{}') from (
    select lower(email) e, jsonb_agg(distinct day order by day) ds
    from metrics where kind = 'ativo' and email is not null and day >= p_since
      and not (lower(email) = any(select lower(x) from unnest(coalesce(p_skip, '{}')) x))
    group by 1) q;
$$;
revoke all on function public.fdc_ativos(date, text[]) from public, anon, authenticated;
grant execute on function public.fdc_ativos(date, text[]) to service_role;

create or replace function public.fdc_funil(p_from date, p_to date, p_skip text[] default '{}')
returns jsonb language plpgsql security definer set search_path = public as $$
declare own text[];
begin
  own := array(select distinct sid from metrics where kind = 'ativo' and lower(email) = any(select lower(x) from unnest(coalesce(p_skip, '{}')) x));
  return (select coalesce(jsonb_agg(jsonb_build_object('k', kind, 's', step, 'src', src, 'n', n)), '[]') from (
    select kind, step, coalesce(src, 'direto') src, count(distinct sid) n from metrics
    where day between p_from and p_to and kind in ('visita', 'trilha_email', 'paywall', 'checkout', 'assinar', 'limite') and sid <> all(own)
    group by 1, 2, 3) q);
end $$;
revoke all on function public.fdc_funil(date, date, text[]) from public, anon, authenticated;
grant execute on function public.fdc_funil(date, date, text[]) to service_role;
