-- Etapa 1: as 3 indicações grátis (1 pela trilha de 7 perguntas + 2 pelo chat), com contagem central.
-- Cole no Supabase: "SQL Editor" > "New query" > "Run". Pode rodar mais de uma vez sem problema.
-- Precisa que giros.sql, chat.sql e chat2.sql já tenham sido rodados (usa free_spins, credits, chat_credits e chat_messages).
-- Nada aqui apaga saldos: indicações e créditos do chat comprados antes continuam valendo.

-- Cada indicação entregue fica registrada aqui: quando, qual filme e de onde veio.
--   source: 'trilha' (1ª grátis), 'chat' (2ª e 3ª grátis),
--           'paid' (indicação comprada no Pix antes da mudança), 'chat_credit' (crédito do chat comprado antes)
create table if not exists public.free_picks (
  id         bigserial primary key,
  email      text not null,
  source     text not null check (source in ('trilha', 'chat', 'paid', 'chat_credit')),
  title      text not null,
  conv_id    text,                      -- conversa do chat que gerou a indicação (uma conversa = uma indicação)
  created_at timestamptz default now()
);
create unique index if not exists free_picks_trilha_uq on public.free_picks (email) where source = 'trilha';
create unique index if not exists free_picks_conv_uq on public.free_picks (email, conv_id) where conv_id is not null;
create index if not exists free_picks_email_idx on public.free_picks (email);
alter table public.free_picks enable row level security;   -- sem políticas: só o servidor acessa

-- Respostas da trilha de 7 perguntas (base da 1ª indicação e do perfil de gostos).
create table if not exists public.trail_answers (
  email      text primary key,
  answers    text not null,             -- 7 letras, uma por pergunta (veja functions/_trilha.js)
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.trail_answers enable row level security;

-- O histórico do chat passa a saber de qual conversa é cada mensagem.
alter table public.chat_messages add column if not exists conv text;
create index if not exists chat_messages_conv_idx on public.chat_messages (email, conv);

-- Situação das indicações de uma pessoa (mesma conta que use_free_pick faz).
-- legacy: indicações de boas-vindas já usadas no sistema antigo contam dentro das 3.
create or replace function public.free_pick_status(p_email text)
returns jsonb language plpgsql stable as $$
declare e text := lower(p_email); legacy int := 0; n_tr int; n_ch int; tot int; tr_title text; paid int; chc int;
begin
  select greatest(0, least(3, 3 - welcome_left)) into legacy from public.free_spins where email = e;
  legacy := coalesce(legacy, 0);
  select count(*) filter (where source = 'trilha'), count(*) filter (where source = 'chat'),
         max(title) filter (where source = 'trilha')
    into n_tr, n_ch, tr_title from public.free_picks where email = e;
  tot := greatest(0, 3 - legacy - n_tr - n_ch);
  select coalesce(max(balance), 0) into paid from public.credits where email = e;
  select coalesce(max(balance), 0) into chc from public.chat_credits where email = e;
  return jsonb_build_object(
    'used', least(3, legacy + n_tr + n_ch), 'left', tot,
    'trilha_done', n_tr > 0, 'trilha_title', tr_title,
    'trilha_left', case when n_tr = 0 and tot > 0 then 1 else 0 end,
    'chat_left', greatest(0, least(2 - n_ch, tot - case when n_tr > 0 then 0 else 1 end)),
    'paid', paid, 'chat_credits', chc);
end $$;

-- Gasta 1 indicação. Seguro contra cliques repetidos e várias abas:
--   a trilha só gera uma indicação por pessoa; cada conversa do chat só gera uma.
-- Ordem no chat: grátis do chat, depois indicação comprada antes, depois crédito do chat comprado antes.
-- Devolve {ok, source, again?, title?}.
create or replace function public.use_free_pick(p_email text, p_source text, p_title text, p_conv text)
returns jsonb language plpgsql as $$
declare e text := lower(p_email); st jsonb; ex public.free_picks;
begin
  perform pg_advisory_xact_lock(hashtext('fdc_pick:' || e));
  if p_source = 'trilha' then
    select * into ex from public.free_picks where email = e and source = 'trilha' limit 1;
  else
    select * into ex from public.free_picks where email = e and conv_id = p_conv limit 1;
  end if;
  if found then return jsonb_build_object('ok', true, 'again', true, 'source', ex.source, 'title', ex.title); end if;

  st := public.free_pick_status(e);
  if p_source = 'trilha' then
    if (st->>'trilha_left')::int > 0 then
      insert into public.free_picks(email, source, title) values (e, 'trilha', p_title);
      return jsonb_build_object('ok', true, 'source', 'trilha');
    end if;
    return jsonb_build_object('ok', false);
  end if;

  if (st->>'chat_left')::int > 0 then
    insert into public.free_picks(email, source, title, conv_id) values (e, 'chat', p_title, p_conv);
    return jsonb_build_object('ok', true, 'source', 'chat');
  end if;
  update public.credits set balance = balance - 1, updated_at = now() where email = e and balance > 0;
  if found then
    insert into public.free_picks(email, source, title, conv_id) values (e, 'paid', p_title, p_conv);
    return jsonb_build_object('ok', true, 'source', 'paid');
  end if;
  update public.chat_credits set balance = balance - 1, updated_at = now() where email = e and balance > 0;
  if found then
    insert into public.free_picks(email, source, title, conv_id) values (e, 'chat_credit', p_title, p_conv);
    return jsonb_build_object('ok', true, 'source', 'chat_credit');
  end if;
  return jsonb_build_object('ok', false);
end $$;

revoke all on function public.free_pick_status(text) from public, anon, authenticated;
revoke all on function public.use_free_pick(text, text, text, text) from public, anon, authenticated;
grant execute on function public.free_pick_status(text) to service_role;
grant execute on function public.use_free_pick(text, text, text, text) to service_role;
grant all on public.free_picks, public.trail_answers to service_role;
grant usage, select on sequence public.free_picks_id_seq to service_role;
