-- Giros: grátis para quem entra (3 de boas-vindas + 1 por mês) e avulsos pagos no Pix. Cole no Supabase: "SQL Editor" > "New query" > "Run".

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

-- Giros grátis de cada pessoa logada: 3 de boas-vindas e, depois, 1 por mês.
create table if not exists public.free_spins (
  email          text primary key,
  welcome_left   integer not null default 3,
  last_free_week text,                       -- mês (AAAA-MM) do último giro grátis mensal
  updated_at     timestamptz default now()
);
alter table public.free_spins enable row level security;

-- Gasta 1 giro na ordem: boas-vindas, mensal, comprado. p_week recebe o mês (AAAA-MM). Devolve {ok, source}.
create or replace function public.use_spin(p_email text, p_week text)
returns jsonb language plpgsql as $$
declare e text := lower(p_email); r public.free_spins; c integer;
begin
  insert into public.free_spins(email) values (e) on conflict (email) do nothing;
  select * into r from public.free_spins where email = e for update;
  if r.welcome_left > 0 then
    update public.free_spins
       set welcome_left = welcome_left - 1,
           last_free_week = case when r.welcome_left = 1 then p_week else last_free_week end,
           updated_at = now()
     where email = e;
    return jsonb_build_object('ok', true, 'source', 'welcome');
  end if;
  if r.last_free_week is distinct from p_week then
    update public.free_spins set last_free_week = p_week, updated_at = now() where email = e;
    return jsonb_build_object('ok', true, 'source', 'monthly');
  end if;
  update public.credits set balance = balance - 1, updated_at = now()
   where email = e and balance > 0 returning balance into c;
  if found then return jsonb_build_object('ok', true, 'source', 'paid'); end if;
  return jsonb_build_object('ok', false);
end $$;
revoke all on function public.use_spin(text, text) from public, anon, authenticated;
grant execute on function public.use_spin(text, text) to service_role;
grant all on public.free_spins to service_role;
