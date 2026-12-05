-- Assinatura sem login: liga a compra feita por um visitante ao navegador dele.
-- Cole no Supabase: "SQL Editor" > "New query" > "Run". Pode rodar mais de uma vez.
create table if not exists public.sub_claims (
  token_hash     text primary key,          -- sha-256 do código guardado só no navegador de quem comprou
  email          text not null,
  preapproval_id text not null,
  marketing      boolean default false,     -- aceitou receber novidades (LGPD)
  created_at     timestamptz default now(),
  used_at        timestamptz                -- preenchido quando o navegador entra na conta (uso único)
);
create index if not exists sub_claims_pre_idx on public.sub_claims (preapproval_id);
alter table public.sub_claims enable row level security;   -- sem políticas: só o servidor acessa
grant all on public.sub_claims to service_role;
