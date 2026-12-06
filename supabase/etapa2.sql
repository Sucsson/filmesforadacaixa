-- Etapa 2: Comunidade (resenhas, discussões por filme, HYPAR, denúncias e moderação).
-- Cole no Supabase: "SQL Editor" > "New query" > "Run". Pode rodar mais de uma vez sem problema.
-- Só o servidor acessa estas tabelas (sem políticas de acesso): quem não assina não consegue ler nada pelo navegador.

-- Apelido público de cada pessoa. O e-mail nunca aparece para os outros.
create table if not exists public.profiles (
  email       text primary key,
  nick        text not null,
  rules_at    timestamptz not null default now(),   -- quando aceitou as regras de convivência
  banned      boolean not null default false,       -- suspenso pela moderação: não publica, não dá HYPAR
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);
create unique index if not exists profiles_nick_uq on public.profiles (lower(nick));
alter table public.profiles enable row level security;

-- Resenhas e comentários.
--   kind 'review': resenha de um filme (uma por pessoa por filme; dá para editar)
--   kind 'comment': discussão do filme (parent_id vazio) ou resposta a uma resenha (parent_id = resenha)
--   status: 'ok' visível · 'hidden' ocultado (denúncias ou dono) · 'removed' removido pelo dono · 'deleted' apagado pelo autor
create table if not exists public.posts (
  id          bigserial primary key,
  email       text not null,
  film        text not null,                -- título exatamente como no catálogo
  kind        text not null check (kind in ('review', 'comment')),
  parent_id   bigint references public.posts(id) on delete set null,
  body        text not null default '',
  spoiler     boolean not null default false,
  status      text not null default 'ok' check (status in ('ok', 'hidden', 'removed', 'deleted')),
  hypes       integer not null default 0,
  reports     integer not null default 0,
  edited_at   timestamptz,
  created_at  timestamptz default now()
);
create index if not exists posts_film_idx on public.posts (film, created_at desc);
create index if not exists posts_email_idx on public.posts (email, created_at desc);
create index if not exists posts_recent_idx on public.posts (created_at desc);
create unique index if not exists posts_review_uq on public.posts (email, film) where kind = 'review' and status in ('ok', 'hidden');
alter table public.posts enable row level security;

-- HYPAR: um por pessoa por resenha, registrado (base das recompensas da Etapa 3).
create table if not exists public.hypes (
  post_id    bigint not null references public.posts(id) on delete cascade,
  email      text not null,
  created_at timestamptz default now(),
  primary key (post_id, email)
);
create index if not exists hypes_email_idx on public.hypes (email);
alter table public.hypes enable row level security;

-- Denúncias: uma por pessoa por publicação.
create table if not exists public.reports (
  post_id    bigint not null references public.posts(id) on delete cascade,
  email      text not null,
  reason     text not null,
  created_at timestamptz default now(),
  resolved   boolean not null default false,
  primary key (post_id, email)
);
alter table public.reports enable row level security;

-- Dá ou tira o HYPAR. Não vale na própria resenha, em resenha oculta nem para conta suspensa.
-- Devolve {ok, hyped, hypes} ou {ok:false, error}.
create or replace function public.hype_toggle(p_post bigint, p_email text)
returns jsonb language plpgsql as $$
declare e text := lower(p_email); p public.posts; n int;
begin
  select * into p from public.posts where id = p_post for update;
  if not found or p.kind <> 'review' or p.status <> 'ok' then return jsonb_build_object('ok', false, 'error', 'post'); end if;
  if p.email = e then return jsonb_build_object('ok', false, 'error', 'proprio'); end if;
  if exists (select 1 from public.profiles where email = e and banned) then return jsonb_build_object('ok', false, 'error', 'suspenso'); end if;
  delete from public.hypes where post_id = p_post and email = e;
  if found then
    update public.posts set hypes = greatest(0, hypes - 1) where id = p_post returning hypes into n;
    return jsonb_build_object('ok', true, 'hyped', false, 'hypes', n);
  end if;
  insert into public.hypes(post_id, email) values (p_post, e);
  update public.posts set hypes = hypes + 1 where id = p_post returning hypes into n;
  return jsonb_build_object('ok', true, 'hyped', true, 'hypes', n);
end $$;

-- Registra uma denúncia. Com p_limit denúncias de pessoas diferentes, a publicação é ocultada até o dono revisar.
create or replace function public.report_post(p_post bigint, p_email text, p_reason text, p_limit int)
returns jsonb language plpgsql as $$
declare e text := lower(p_email); p public.posts; n int;
begin
  select * into p from public.posts where id = p_post for update;
  if not found or p.status <> 'ok' then return jsonb_build_object('ok', false, 'error', 'post'); end if;
  if p.email = e then return jsonb_build_object('ok', false, 'error', 'proprio'); end if;
  insert into public.reports(post_id, email, reason) values (p_post, e, left(p_reason, 300)) on conflict do nothing;
  if not found then return jsonb_build_object('ok', true, 'again', true); end if;
  update public.posts set reports = reports + 1,
         status = case when reports + 1 >= p_limit then 'hidden' else status end
   where id = p_post returning reports into n;
  return jsonb_build_object('ok', true, 'reports', n, 'hidden', n >= p_limit);
end $$;

revoke all on function public.hype_toggle(bigint, text) from public, anon, authenticated;
revoke all on function public.report_post(bigint, text, text, int) from public, anon, authenticated;
grant execute on function public.hype_toggle(bigint, text) to service_role;
grant execute on function public.report_post(bigint, text, text, int) to service_role;
grant all on public.profiles, public.posts, public.hypes, public.reports to service_role;
grant usage, select on sequence public.posts_id_seq to service_role;
