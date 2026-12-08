-- Etapa 6 (atualizações de dez/2026): sugestões com "por que sugere" e Grau de Feijão sugerido.
-- Só acrescenta colunas; não apaga nada. Rodar no SQL Editor do Supabase.
alter table public.suggestions add column if not exists motivo text;
alter table public.suggestions add column if not exists grau smallint;
do $$ begin
  alter table public.suggestions add constraint suggestions_grau_chk check (grau is null or grau between 1 and 10);
exception when duplicate_object then null; end $$;
