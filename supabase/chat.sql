-- Chat de indicação personalizada: créditos de perguntas e registro de uso.
-- Cole no Supabase: "SQL Editor" > "New query" > "Run". Pode rodar mais de uma vez sem problema.

-- Os pedidos de Pix passam a dizer o que foi comprado: 'giros' (indicações) ou 'chat' (perguntas).
alter table public.pix_orders add column if not exists kind text not null default 'giros';

-- Saldo de perguntas ao chat de cada pessoa.
create table if not exists public.chat_credits (
  email      text primary key,
  balance    integer not null default 0 check (balance >= 0),
  gift_given boolean not null default false,   -- já ganhou os 10 de presente de assinante?
  updated_at timestamptz default now()
);
alter table public.chat_credits enable row level security;

-- Uso do chat (sem o texto das conversas): serve para acompanhar o custo da IA no Painel.
create table if not exists public.chat_usage (
  id          bigserial primary key,
  email       text not null,
  in_tokens   integer not null default 0,
  cache_read  integer not null default 0,
  cache_write integer not null default 0,
  out_tokens  integer not null default 0,
  created_at  timestamptz default now()
);
alter table public.chat_usage enable row level security;
-- (sem políticas: só o servidor acessa)

-- Soma perguntas ao saldo. Devolve o saldo novo.
create or replace function public.add_chat_credits(p_email text, p_qty integer)
returns integer language sql as $$
  insert into public.chat_credits(email, balance, updated_at) values (lower(p_email), p_qty, now())
  on conflict (email) do update set balance = public.chat_credits.balance + excluded.balance, updated_at = now()
  returning balance;
$$;

-- Gasta 1 pergunta. Devolve o saldo restante, ou -1 se não havia.
create or replace function public.use_chat_credit(p_email text)
returns integer language sql as $$
  with u as (
    update public.chat_credits set balance = balance - 1, updated_at = now()
    where email = lower(p_email) and balance > 0
    returning balance
  )
  select coalesce((select balance from u), -1);
$$;

-- Dá o presente de assinante uma única vez. Devolve true se deu agora.
create or replace function public.give_chat_gift(p_email text, p_qty integer)
returns boolean language plpgsql as $$
declare e text := lower(p_email);
begin
  insert into public.chat_credits(email) values (e) on conflict (email) do nothing;
  update public.chat_credits set balance = balance + p_qty, gift_given = true, updated_at = now()
   where email = e and gift_given = false;
  return found;
end $$;

revoke all on function public.add_chat_credits(text, integer) from public, anon, authenticated;
revoke all on function public.use_chat_credit(text) from public, anon, authenticated;
revoke all on function public.give_chat_gift(text, integer) from public, anon, authenticated;
grant execute on function public.add_chat_credits(text, integer) to service_role;
grant execute on function public.use_chat_credit(text) to service_role;
grant execute on function public.give_chat_gift(text, integer) to service_role;
grant all on public.chat_credits, public.chat_usage to service_role;
grant usage, select on sequence public.chat_usage_id_seq to service_role;

-- Registro de acontecimentos do site (vendas, assinaturas, erros), usado nos avisos por e-mail
-- e na conferência diária de saúde do site.
create table if not exists public.events (
  id         bigserial primary key,
  kind       text not null,        -- ex.: 'pix_pago', 'assinatura_nova', 'erro_webhook'
  level      text not null default 'info',  -- 'info' ou 'erro'
  detail     text,
  created_at timestamptz default now()
);
alter table public.events enable row level security;
grant all on public.events to service_role;
grant usage, select on sequence public.events_id_seq to service_role;
