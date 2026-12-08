-- Etapa 6D (atualizações de dez/2026): Meu Perfil Cinematográfico.
-- Cria UMA tabela nova; não altera nem apaga nada. Pode rodar mais de uma vez. Rodar no SQL Editor do Supabase.
--   perfil: o último retrato gerado pela IA (resumo, itens por categoria, filmes de referência)
--   notas:  o que a pessoa disse sobre cada item (confirmou, corrigiu, rejeitou) e as nuances que ela acrescentou
--   base:   o tamanho do histórico quando o perfil foi gerado (para saber quando vale atualizar)
--   gen_day / gen_n: quantas vezes o perfil foi gerado no dia (limite contra custo)
create table if not exists public.cine_profiles (
  email      text primary key,
  perfil     jsonb,
  notas      jsonb not null default '{}'::jsonb,
  base       jsonb not null default '{}'::jsonb,
  gen_day    date,
  gen_n      integer not null default 0,
  updated_at timestamptz default now()
);
-- Só o servidor (chave de serviço) lê e grava: o perfil é privado e nunca aparece para outras pessoas.
alter table public.cine_profiles enable row level security;
