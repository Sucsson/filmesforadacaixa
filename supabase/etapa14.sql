-- 08/12/2026: "Membros online" no Painel (pedido do André). Cada aba aberta do site avisa a cada minuto que está ativa.
-- Anônimo: só o número aleatório do navegador (o mesmo das métricas) e o tipo de conta; sem e-mail, sem IP.
-- Online = sinal nos últimos 2 minutos. Linhas com mais de 1 dia são apagadas pelo próprio Painel. Pode rodar mais de uma vez.
create table if not exists public.presence (
  sid text primary key,
  last_seen timestamptz not null default now(),
  kind text not null default 'visitante' check (kind in ('visitante', 'gratis', 'assinante')),
  page text
);
create index if not exists presence_last_seen_idx on public.presence (last_seen desc);
alter table public.presence enable row level security;
revoke all on public.presence from anon, authenticated;
-- Avisa a API do Supabase (PostgREST) que a tabela nova existe; sem isso, o site pode continuar dizendo que ela falta.
notify pgrst, 'reload schema';
