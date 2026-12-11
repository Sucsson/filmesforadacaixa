-- 11/12/2026 (André, briefing do funil): as 3 indicações grátis saem JUNTAS no fim da trilha de 7 perguntas.
-- A 1ª fica gravada como 'trilha' (como antes) e as demais como 'chat' com conv_id 'trilha:2' e 'trilha:3',
-- então free_pick_status continua igual: depois da trilha sobram 0. Contas antigas não perdem nada:
-- quem já fez a trilha segue com as indicações do chat que tinha; quem usou o chat antes recebe só as que restam.
-- Nunca gasta indicação comprada nem crédito do chat. Seguro contra cliques repetidos e várias abas.
-- Não apaga nada. Pode rodar mais de uma vez. Precisa do etapa1.sql (e do etapa15.sql).
create or replace function public.use_trilha_picks(p_email text, p_titles text[])
returns jsonb language plpgsql as $$
declare e text := lower(p_email); st jsonb; n int; i int; got text[] := '{}';
begin
  perform pg_advisory_xact_lock(hashtext('fdc_pick:' || e));
  if exists (select 1 from public.free_picks where email = e and source = 'trilha') then
    select array_agg(title order by case when source = 'trilha' then 0 else 1 end, conv_id) into got
      from public.free_picks where email = e and (source = 'trilha' or conv_id like 'trilha:%');
    return jsonb_build_object('ok', true, 'again', true, 'titles', to_jsonb(got));
  end if;
  st := public.free_pick_status(e);
  if (st->>'trilha_left')::int = 0 then return jsonb_build_object('ok', false); end if;
  n := least((st->>'left')::int, coalesce(array_length(p_titles, 1), 0), 3);
  if n < 1 then return jsonb_build_object('ok', false); end if;
  insert into public.free_picks(email, source, title) values (e, 'trilha', p_titles[1]);
  got := array_append(got, p_titles[1]);
  for i in 2..n loop
    insert into public.free_picks(email, source, title, conv_id) values (e, 'chat', p_titles[i], 'trilha:' || i)
      on conflict do nothing;
    got := array_append(got, p_titles[i]);
  end loop;
  return jsonb_build_object('ok', true, 'titles', to_jsonb(got));
end $$;
revoke all on function public.use_trilha_picks(text, text[]) from public, anon, authenticated;
grant execute on function public.use_trilha_picks(text, text[]) to service_role;

-- Prova para a aba 🗄️ Supabase saber que este arquivo já foi rodado.
create or replace function public.fdc_trilha_tres() returns boolean language sql stable as $$ select true $$;
revoke all on function public.fdc_trilha_tres() from public, anon, authenticated;
grant execute on function public.fdc_trilha_tres() to service_role;
notify pgrst, 'reload schema';
