-- 09/12/2026: segunda camada de segurança do Painel de Controle (pedido do André): passkey (digital, Face ID,
-- PIN do Windows ou o celular por QR code) + códigos de reserva. Só o servidor acessa. Não apaga nada. Pode rodar mais de uma vez.

-- Passkeys do dono. id = id da credencial (base64url); public_key = chave pública (SPKI, base64url); alg = -7 (ES256) ou -257 (RS256).
create table if not exists public.admin_passkeys (
  id           text primary key,
  public_key   text not null,
  alg          integer not null,
  sign_count   bigint not null default 0,
  name         text,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.admin_passkeys enable row level security;
revoke all on public.admin_passkeys from anon, authenticated;
grant all on public.admin_passkeys to service_role;

-- Códigos de reserva (só o hash SHA-256 fica guardado; cada código vale uma vez).
create table if not exists public.admin_backup_codes (
  hash       text primary key,
  created_at timestamptz not null default now(),
  used_at    timestamptz
);
alter table public.admin_backup_codes enable row level security;
revoke all on public.admin_backup_codes from anon, authenticated;
grant all on public.admin_backup_codes to service_role;
