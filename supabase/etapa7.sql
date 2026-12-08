-- Etapa 7 (documento-mestre, seção 35): fluxo editorial do Instagram (pautas de vídeos sobre premissas do catálogo).
-- Cria UMA tabela nova; não altera nem apaga nada. Pode rodar mais de uma vez. Rodar no SQL Editor do Supabase.
--   film: título exatamente como no catálogo · roteiro: { gancho, premissa, curiosidade, suspense, encerramento }
--   status: ideia → roteiro → gravado → publicado · metricas: números do Instagram Insights digitados pelo dono
create table if not exists public.pautas (
  id           bigserial primary key,
  film         text not null,
  gancho       text not null default '',
  roteiro      jsonb not null default '{}'::jsonb,
  spoilers     text not null default '',
  legenda      text not null default '',
  status       text not null default 'ideia' check (status in ('ideia', 'roteiro', 'gravado', 'publicado')),
  post_url     text,
  publicado_em date,
  metricas     jsonb not null default '{}'::jsonb,
  created_at   timestamptz default now(),
  updated_at   timestamptz default now()
);
create index if not exists pautas_status_idx on public.pautas (status, updated_at desc);
-- Só o servidor (chave de serviço) lê e grava: é material interno do dono.
alter table public.pautas enable row level security;
