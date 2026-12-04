-- Cole tudo isto no Supabase: menu "SQL Editor" > "New query" > "Run".

-- Assinaturas. Só o servidor (chave de serviço) lê e grava.
create table if not exists public.subscriptions (
  email          text primary key,
  user_id        uuid,
  preapproval_id text,
  status         text,          -- pending, authorized, paused, cancelled, manual
  until          timestamptz,   -- até quando o acesso vale
  note           text,
  updated_at     timestamptz default now()
);
alter table public.subscriptions enable row level security;
-- (sem políticas: ninguém acessa pelo navegador)

-- Avaliações e lista de cada pessoa. Cada um só vê e altera a própria linha.
create table if not exists public.user_state (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  marks      jsonb not null default '{}'::jsonb,
  lista      jsonb not null default '[]'::jsonb,
  updated_at timestamptz default now()
);
alter table public.user_state enable row level security;
drop policy if exists "own state select" on public.user_state;
drop policy if exists "own state insert" on public.user_state;
drop policy if exists "own state update" on public.user_state;
create policy "own state select" on public.user_state for select using (auth.uid() = user_id);
create policy "own state insert" on public.user_state for insert with check (auth.uid() = user_id);
create policy "own state update" on public.user_state for update using (auth.uid() = user_id);

-- Configurações do site (favoritos do dono). Gravação só pelo servidor.
create table if not exists public.site_config (
  key   text primary key,
  value jsonb
);
alter table public.site_config enable row level security;

-- Permissões de acesso pela API (necessárias se o projeto foi criado
-- sem "Grant API access to new tables automatically").
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update on public.user_state to authenticated;
grant all on public.user_state, public.subscriptions, public.site_config to service_role;

-- Favoritos atuais do dono (ponto de partida).
insert into public.site_config(key,value) values ('owner_favs', '["Monstros S.A. (2001)", "A Onda (2008)", "Black Mirror", "Bee Movie: A História de uma Abelha (2007)", "Click (2006)", "Corra! (2017)", "Depois de Horas (1985)", "Estômago (2007)", "Jojo Rabbit (2019)", "O Abutre (Nightcrawler, 2014)", "O Amor é Cego (2001)", "O Auto da Compadecida (2000)", "O Primeiro Mentiroso (2009)", "O Show de Truman (1998)", "Parasita (2019)", "Ratatouille (2007)", "Relatos Selvagens (2014)", "Todo Poderoso (2003)", "Um Conto Chinês (2011)", "Um Dia Difícil (2014)", "Vidas em Jogo (The Game, 1997)"]'::jsonb)
on conflict (key) do nothing;
