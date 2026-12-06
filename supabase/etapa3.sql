-- Etapa 3B: carteira unificada de créditos (com histórico auditável), recompensas e indicação de amigos.
-- Cole no Supabase: "SQL Editor" > "New query" > "Run". Pode rodar mais de uma vez sem problema.
-- NADA é apagado: os saldos de chat_credits continuam como estão e viram a 1ª linha do histórico ("saldo anterior").

-- Histórico de movimentações. Cada linha é um crédito (+) ou um consumo (-), com origem e motivo.
--   kind: saldo_anterior · presente · resenha · hypar · indicacao · dono · pix · chat · estorno
--   key: identifica recompensas que só podem acontecer UMA vez por pessoa (ex.: 'primeira_resenha').
--   seen = false: aviso ainda não mostrado para a pessoa.
create table if not exists public.credit_ledger (
  id         bigserial primary key,
  email      text not null,
  delta      integer not null,
  kind       text not null,
  key        text,
  note       text,
  seen       boolean not null default true,
  created_at timestamptz default now()
);
create unique index if not exists credit_ledger_key_uq on public.credit_ledger (email, key);
create index if not exists credit_ledger_email_idx on public.credit_ledger (email, created_at desc);
alter table public.credit_ledger enable row level security;

-- Saldos que já existiam viram a linha "saldo anterior" (só uma vez por pessoa).
insert into public.credit_ledger (email, delta, kind, key, note)
select email, balance, 'saldo_anterior', 'saldo_anterior', 'Saldo que você já tinha antes da carteira'
from public.chat_credits where balance > 0
on conflict (email, key) do nothing;

-- Link de indicação de cada assinante.
create table if not exists public.ref_codes (
  email      text primary key,
  code       text not null unique,
  created_at timestamptz default now()
);
alter table public.ref_codes enable row level security;

-- Amigos indicados: um amigo só pode ser indicado uma vez.
--   status: pendente (ainda não assinou e pagou) · recompensada · recusada
create table if not exists public.referrals (
  friend_email   text primary key,
  referrer_email text not null,
  status         text not null default 'pendente' check (status in ('pendente', 'recompensada', 'recusada')),
  reason         text,
  created_at     timestamptz default now(),
  done_at        timestamptz
);
create index if not exists referrals_referrer_idx on public.referrals (referrer_email);
alter table public.referrals enable row level security;

-- Concede uma recompensa uma única vez (p_key). Devolve o saldo novo, ou -1 se já tinha sido concedida.
create or replace function public.grant_credits(p_email text, p_qty integer, p_kind text, p_key text, p_note text, p_seen boolean default false)
returns integer language plpgsql as $$
declare e text := lower(p_email); nid bigint; b integer;
begin
  if p_qty <= 0 then return -1; end if;
  insert into public.credit_ledger (email, delta, kind, key, note, seen) values (e, p_qty, p_kind, p_key, p_note, p_seen)
  on conflict (email, key) do nothing returning id into nid;
  if nid is null then return -1; end if;
  insert into public.chat_credits (email, balance, updated_at) values (e, p_qty, now())
  on conflict (email) do update set balance = public.chat_credits.balance + excluded.balance, updated_at = now()
  returning balance into b;
  return b;
end $$;

-- Soma créditos (estorno de falha, Pix antigo, cortesia do dono). Agora registra no histórico.
drop function if exists public.add_chat_credits(text, integer);
create or replace function public.add_chat_credits(p_email text, p_qty integer, p_kind text default 'estorno', p_note text default null)
returns integer language plpgsql as $$
declare e text := lower(p_email); b integer;
begin
  insert into public.chat_credits (email, balance, updated_at) values (e, p_qty, now())
  on conflict (email) do update set balance = public.chat_credits.balance + excluded.balance, updated_at = now()
  returning balance into b;
  insert into public.credit_ledger (email, delta, kind, note) values (e, p_qty, p_kind, p_note);
  return b;
end $$;

-- Gasta 1 crédito numa mensagem do chat. Devolve o saldo restante, ou -1 se não havia.
create or replace function public.use_chat_credit(p_email text)
returns integer language plpgsql as $$
declare e text := lower(p_email); b integer;
begin
  update public.chat_credits set balance = balance - 1, updated_at = now()
   where email = e and balance > 0 returning balance into b;
  if b is null then return -1; end if;
  insert into public.credit_ledger (email, delta, kind) values (e, -1, 'chat');
  return b;
end $$;

-- Presente de assinante: uma única vez. Devolve true se deu agora.
create or replace function public.give_chat_gift(p_email text, p_qty integer)
returns boolean language plpgsql as $$
declare e text := lower(p_email);
begin
  insert into public.chat_credits(email) values (e) on conflict (email) do nothing;
  update public.chat_credits set balance = balance + p_qty, gift_given = true, updated_at = now()
   where email = e and gift_given = false;
  if not found then return false; end if;
  insert into public.credit_ledger (email, delta, kind, key, note) values (e, p_qty, 'presente', 'presente_assinante', 'Presente de boas-vindas da assinatura')
  on conflict (email, key) do nothing;
  return true;
end $$;

revoke all on function public.grant_credits(text, integer, text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.add_chat_credits(text, integer, text, text) from public, anon, authenticated;
revoke all on function public.use_chat_credit(text) from public, anon, authenticated;
revoke all on function public.give_chat_gift(text, integer) from public, anon, authenticated;
grant execute on function public.grant_credits(text, integer, text, text, text, boolean) to service_role;
grant execute on function public.add_chat_credits(text, integer, text, text) to service_role;
grant execute on function public.use_chat_credit(text) to service_role;
grant execute on function public.give_chat_gift(text, integer) to service_role;
grant all on public.credit_ledger, public.ref_codes, public.referrals to service_role;
grant usage, select on sequence public.credit_ledger_id_seq to service_role;
