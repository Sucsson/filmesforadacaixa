-- "Sugerir um filme": sugestões dos usuários, lidas e tratadas no Painel de Controle.
-- Rode uma vez no Supabase (SQL Editor). Só o servidor (chave de serviço) lê e grava: sem políticas públicas.
create table if not exists public.suggestions (
  id bigint generated always as identity primary key,
  email text not null,
  title text not null check (char_length(title) between 2 and 120),
  year int not null check (year between 1888 and 2100),
  onde text not null default '' check (char_length(onde) <= 160),
  status text not null default 'nova' check (status in ('nova', 'adicionada', 'recusada')),
  card jsonb,                -- card gerado pela IA (e revisado pelo dono)
  catalog_title text,        -- título com que entrou no catálogo
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists suggestions_email_idx on public.suggestions (email, created_at desc);
create index if not exists suggestions_status_idx on public.suggestions (status, created_at desc);
alter table public.suggestions enable row level security;
