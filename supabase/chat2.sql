-- Histórico do chat e avaliações das indicações (perfil de gostos de cada pessoa).
-- Cole no Supabase: "SQL Editor" > "New query" > "Run". Pode rodar mais de uma vez.

create table if not exists public.chat_messages (
  id         bigserial primary key,
  email      text not null,
  role       text not null check (role in ('user', 'assistant')),
  content    text not null,
  films      jsonb,                 -- filmes indicados nesta resposta (títulos do catálogo)
  created_at timestamptz default now()
);
create index if not exists chat_messages_email_idx on public.chat_messages (email, created_at desc);
alter table public.chat_messages enable row level security;

create table if not exists public.chat_feedback (
  email      text not null,
  title      text not null,
  vote       text not null check (vote in ('bom', 'ruim')),
  created_at timestamptz default now(),
  primary key (email, title)
);
alter table public.chat_feedback enable row level security;

grant all on public.chat_messages, public.chat_feedback to service_role;
grant usage, select on sequence public.chat_messages_id_seq to service_role;
