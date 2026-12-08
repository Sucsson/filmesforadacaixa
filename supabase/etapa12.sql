-- 08/12/2026: na sugestão de filme, o ano de lançamento passa a ser opcional (o "por que sugere" vira obrigatório, conferido no site).
-- Não apaga nada. Pode rodar mais de uma vez.
alter table public.suggestions alter column year drop not null;
-- Prova para a aba 🗄️ Supabase saber que este arquivo já foi rodado.
create or replace function public.fdc_sug_ano_opcional() returns boolean language sql stable as $$ select true $$;
revoke all on function public.fdc_sug_ano_opcional() from public, anon, authenticated;
grant execute on function public.fdc_sug_ano_opcional() to service_role;
