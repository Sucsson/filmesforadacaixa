-- 08/12/2026: "Sugerir correção" (pedido do André): a pessoa avisa que um filme merece outro Grau de Feijão,
-- que a classificação indicativa está errada ou que o filme está em um streaming que o catálogo não mostra.
-- O dono confere no Painel (Catálogo › Correções) e aplica ou recusa. Não apaga nada. Pode rodar mais de uma vez.
create table if not exists public.corrections (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  email text not null,
  film text not null,
  kind text not null check (kind in ('grau', 'classind', 'onde')),
  value text not null,
  tipo text,
  note text,
  status text not null default 'nova' check (status in ('nova', 'aplicada', 'recusada')),
  resolved_at timestamptz,
  resolved_by text
);
create index if not exists corrections_status_idx on public.corrections (status, created_at desc);
create index if not exists corrections_email_idx on public.corrections (email, created_at desc);
alter table public.corrections enable row level security;
-- sem políticas: só o servidor (service_role) lê e grava
revoke all on public.corrections from anon, authenticated;
