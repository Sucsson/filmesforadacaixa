-- Giros avulsos pagos no Pix. Cole no Supabase: "SQL Editor" > "New query" > "Run".

-- Saldo de giros comprados de cada pessoa.
create table if not exists public.credits (
  email      text primary key,
  balance    integer not null default 0 check (balance >= 0),
  updated_at timestamptz default now()
);
alter table public.credits enable row level security;

-- Pedidos de Pix (um por compra).
create table if not exists public.pix_orders (
  id         text primary key,          -- id do pagamento no Mercado Pago
  email      text not null,
  qty        integer not null,
  amount     numeric(10,2) not null,
  status     text,
  credited   boolean not null default false,
  created_at timestamptz default now(),
  paid_at    timestamptz
);
alter table public.pix_orders enable row level security;
-- (sem políticas: só o servidor acessa)

-- Soma giros ao saldo.
create or replace function public.add_credits(p_email text, p_qty integer)
returns integer language sql as $$
  insert into public.credits(email, balance, updated_at) values (lower(p_email), p_qty, now())
  on conflict (email) do update set balance = public.credits.balance + excluded.balance, updated_at = now()
  returning balance;
$$;

-- Gasta 1 giro. Devolve o saldo restante, ou -1 se não havia giro.
create or replace function public.use_credit(p_email text)
returns integer language sql as $$
  with u as (
    update public.credits set balance = balance - 1, updated_at = now()
    where email = lower(p_email) and balance > 0
    returning balance
  )
  select coalesce((select balance from u), -1);
$$;

revoke all on function public.add_credits(text, integer) from public, anon, authenticated;
revoke all on function public.use_credit(text) from public, anon, authenticated;
grant execute on function public.add_credits(text, integer) to service_role;
grant execute on function public.use_credit(text) to service_role;
grant all on public.credits, public.pix_orders to service_role;
