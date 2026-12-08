-- Etapa 8, Fase 5 (painel de inteligência): central de alertas com histórico. Pode rodar mais de uma vez. NÃO apaga dados.
--   alerts: cada alerta (financeiro, comercial ou técnico) com gravidade, status, resolução e responsável.
--   key: identifica o acontecimento (ex.: "recusado:123", "comercial:cadastros:2026-12-08"), para o mesmo alerta não se repetir.
create table if not exists public.alerts (
  id          bigserial primary key,
  key         text not null unique,
  tipo        text not null check (tipo in ('financeiro', 'comercial', 'tecnico')),
  kind        text not null,
  gravidade   text not null check (gravidade in ('critica', 'alta', 'media', 'baixa')),
  titulo      text not null,
  descricao   text,
  status      text not null default 'aberto' check (status in ('aberto', 'em_andamento', 'resolvido', 'ignorado')),
  resolucao   text,
  responsavel text,
  ocorreu_em  timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists alerts_quando_idx on public.alerts (ocorreu_em desc);
create index if not exists alerts_status_idx on public.alerts (status, gravidade);
alter table public.alerts enable row level security;
grant all on public.alerts to service_role;
grant usage, select on sequence public.alerts_id_seq to service_role;
