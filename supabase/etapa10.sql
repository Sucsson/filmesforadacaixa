-- Etapa 8, Fase 4 (painel de inteligência): uso e produto. Pode rodar mais de uma vez. NÃO apaga nem altera dados:
-- só cria a função que soma o uso do site num período (Painel > 🧭 Inteligência de uso).
--   p_from/p_to: período (datas no horário de Brasília) · p_skip: e-mails do dono (os navegadores dele ficam de fora)
create or replace function public.fdc_uso(p_from date, p_to date, p_skip text[] default '{}')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  skip text[] := (select coalesce(array_agg(lower(x)), '{}') from unnest(coalesce(p_skip, '{}')) x);
  own  text[];
  o    jsonb := jsonb_build_object('from', p_from, 'to', p_to);
  j    jsonb;
begin
  own := array(select distinct sid from metrics where kind = 'ativo' and lower(email) = any(skip));
  -- por dia (inclui os 29 dias antes do período, para o MAU do primeiro dia): contas logadas e navegadores
  select coalesce(jsonb_agg(jsonb_build_object('d', day, 'contas', c, 'nav', n) order by day), '[]') into j from (
    select day, count(distinct lower(email)) filter (where kind = 'ativo' and not (lower(email) = any(skip))) c,
      count(distinct sid) filter (where kind <> 'ativo' and sid <> all(own)) n
    from metrics where day between p_from - 29 and p_to group by day) q;
  o := o || jsonb_build_object('dias', j);
  -- contas e os dias em que usaram o site no período (frequência de retorno)
  select coalesce(jsonb_object_agg(e, n), '{}') into j from (
    select lower(email) e, count(distinct day) n from metrics
    where kind = 'ativo' and email is not null and day between p_from and p_to and not (lower(email) = any(skip)) group by 1) q;
  o := o || jsonb_build_object('diasPorConta', j);
  -- cada tipo de evento: navegadores, navegador-dias e registros
  select coalesce(jsonb_agg(jsonb_build_object('k', kind, 's', step, 'nav', n, 'navDias', nd, 'reg', r)), '[]') into j from (
    select kind, step, count(distinct sid) n, count(distinct (sid, day)) nd, count(*) r from metrics
    where day between p_from and p_to and kind <> 'ativo' and sid <> all(own) group by 1, 2) q;
  o := o || jsonb_build_object('eventos', j);
  -- objetos mais frequentes por tipo (filmes, buscas, filtros), por navegadores únicos
  select coalesce(jsonb_object_agg(k, top), '{}') into j from (
    select k, jsonb_agg(jsonb_build_object('ref', ref, 'n', n, 's', s) order by n desc, ref) top from (
      select kind k, ref, step s, count(distinct sid) n, row_number() over (partition by kind, step order by count(distinct sid) desc, ref) rk
      from metrics where day between p_from and p_to and ref <> '' and sid <> all(own) group by kind, step, ref) r
    where rk <= 40 group by k) q;
  o := o || jsonb_build_object('top', j);
  -- quem usou o sorteio: dias de uso, 1º dia e a conta ligada ao navegador (se a pessoa entrou alguma vez nele)
  select coalesce(jsonb_agg(jsonb_build_object('sid', sid, 'dias', d, 'primeiro', f, 'assinante', sub, 'email', e)), '[]') into j from (
    select m.sid, count(distinct m.day) d, min(m.day) f, bool_or(m.step = 1) sub,
      coalesce((select lower(a.email) from metrics a where a.sid = m.sid and a.kind = 'ativo' and a.email is not null limit 1),
               (select lower(u.email) from user_origin u where u.sid = m.sid limit 1)) e
    from metrics m where m.kind = 'sorteio' and m.day between p_from and p_to and m.sid <> all(own) group by m.sid) q;
  o := o || jsonb_build_object('sorteio', j);
  -- leitores da comunidade (navegadores) e a conta ligada a eles
  select coalesce(jsonb_agg(distinct e), '[]') into j from (
    select (select lower(a.email) from metrics a where a.sid = m.sid and a.kind = 'ativo' and a.email is not null limit 1) e
    from metrics m where m.kind = 'comunidade' and m.step = 1 and m.day between p_from and p_to and m.sid <> all(own)) q where e is not null and not (e = any(skip));
  o := o || jsonb_build_object('leitoresContas', j);
  return o;
end $$;
revoke all on function public.fdc_uso(date, date, text[]) from public, anon, authenticated;
grant execute on function public.fdc_uso(date, date, text[]) to service_role;
