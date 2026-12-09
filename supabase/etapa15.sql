-- 08/12/2026 (André): as 3 indicações grátis contam só a partir da regra nova.
-- Quem usou as boas-vindas do sistema antigo também tem direito às 3 novas (1 pela trilha + 2 pelo chat).
-- Não apaga nada. Pode rodar mais de uma vez. Precisa do etapa1.sql.
-- As 3 contam só a partir da regra nova (decisão do André, 08/12/2026): boas-vindas usadas no sistema antigo NÃO entram na conta.
create or replace function public.free_pick_status(p_email text)
returns jsonb language plpgsql stable as $$
declare e text := lower(p_email); n_tr int; n_ch int; tot int; tr_title text; paid int; chc int;
begin
  select count(*) filter (where source = 'trilha'), count(*) filter (where source = 'chat'),
         max(title) filter (where source = 'trilha')
    into n_tr, n_ch, tr_title from public.free_picks where email = e;
  tot := greatest(0, 3 - n_tr - n_ch);
  select coalesce(max(balance), 0) into paid from public.credits where email = e;
  select coalesce(max(balance), 0) into chc from public.chat_credits where email = e;
  return jsonb_build_object(
    'used', least(3, n_tr + n_ch), 'left', tot,
    'trilha_done', n_tr > 0, 'trilha_title', tr_title,
    'trilha_left', case when n_tr = 0 and tot > 0 then 1 else 0 end,
    'chat_left', greatest(0, least(2 - n_ch, tot - case when n_tr > 0 then 0 else 1 end)),
    'paid', paid, 'chat_credits', chc);
end $$;

-- Prova para a aba 🗄️ Supabase saber que este arquivo já foi rodado.
create or replace function public.fdc_picks_sem_legado() returns boolean language sql stable as $$ select true $$;
revoke all on function public.fdc_picks_sem_legado() from public, anon, authenticated;
grant execute on function public.fdc_picks_sem_legado() to service_role;
