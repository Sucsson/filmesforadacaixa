-- Etapa 2b: "Discussões e pontos de vista" vira um fórum (tópicos com título e respostas).
-- Cole no Supabase: "SQL Editor" > "New query" > "Run". Pode rodar mais de uma vez sem problema.
-- Precisa que etapa2.sql já tenha sido rodado.

-- Tópico do fórum: kind 'topic', com título; o filme é opcional (um tópico pode ser sobre cinema em geral).
alter table public.posts add column if not exists title text;
alter table public.posts alter column film drop not null;
alter table public.posts drop constraint if exists posts_kind_check;
alter table public.posts add constraint posts_kind_check check (kind in ('review', 'comment', 'topic'));
create index if not exists posts_parent_idx on public.posts (parent_id, created_at);

-- Comentários soltos da antiga "Discussão" de cada filme viram tópicos do fórum (nada é perdido).
update public.posts
   set kind = 'topic', title = left(regexp_replace(body, '\s+', ' ', 'g'), 80)
 where kind = 'comment' and parent_id is null;
