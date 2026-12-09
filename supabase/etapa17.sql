-- 09/12/2026: Desafio do mês (quiz). Pedido do André: 3 filmes por mês, quiz de 5 perguntas por filme,
-- +1 crédito por acerto e -1 por erro (o saldo nunca fica negativo), só assinantes. Pode rodar mais de uma vez.
create table if not exists public.desafios (
  id text primary key,
  titulo text not null,
  filmes jsonb not null default '[]',
  perguntas jsonb not null default '{}',
  status text not null default 'rascunho' check (status in ('rascunho', 'ativo', 'encerrado')),
  inicio timestamptz,
  fim timestamptz,
  created_at timestamptz default now()
);
create table if not exists public.desafio_part (
  desafio_id text not null references public.desafios(id) on delete cascade,
  email text not null,
  created_at timestamptz default now(),
  primary key (desafio_id, email)
);
create table if not exists public.desafio_resp (
  desafio_id text not null references public.desafios(id) on delete cascade,
  email text not null,
  film text not null,
  acertos integer not null,
  erros integer not null,
  respostas jsonb,
  creditos integer not null default 0,
  created_at timestamptz default now(),
  primary key (desafio_id, email, film)
);
alter table public.desafios enable row level security;
alter table public.desafio_part enable row level security;
alter table public.desafio_resp enable row level security;
revoke all on public.desafios, public.desafio_part, public.desafio_resp from anon, authenticated;
grant all on public.desafios, public.desafio_part, public.desafio_resp to service_role;

-- Corrige e grava o quiz de UM filme, uma vez só por pessoa. Crédito: acertos - erros; se der negativo, tira só o que
-- a pessoa tem (nunca fica abaixo de zero). Devolve o saldo novo e quanto mudou, ou null se já tinha respondido.
create or replace function public.desafio_quiz(p_desafio text, p_email text, p_film text, p_acertos integer, p_erros integer, p_respostas jsonb)
returns jsonb language plpgsql as $$
declare e text := lower(p_email); d integer := p_acertos - p_erros; b integer; aplicado integer := 0;
begin
  insert into public.desafio_resp (desafio_id, email, film, acertos, erros, respostas) values (p_desafio, e, p_film, p_acertos, p_erros, p_respostas)
  on conflict do nothing;
  if not found then return null; end if;
  insert into public.chat_credits (email) values (e) on conflict (email) do nothing;
  select balance into b from public.chat_credits where email = e for update;
  if d > 0 then aplicado := d; elsif d < 0 then aplicado := -least(-d, greatest(b, 0)); end if;
  if aplicado <> 0 then
    update public.chat_credits set balance = balance + aplicado, updated_at = now() where email = e returning balance into b;
    insert into public.credit_ledger (email, delta, kind, key, note, seen)
    values (e, aplicado, 'quiz', 'quiz:' || p_desafio || ':' || p_film, 'Quiz do Desafio do mês: ' || p_film || ' (' || p_acertos || ' acertos, ' || p_erros || ' erros)', false)
    on conflict (email, key) do nothing;
  end if;
  update public.desafio_resp set creditos = aplicado where desafio_id = p_desafio and email = e and film = p_film;
  return jsonb_build_object('saldo', b, 'creditos', aplicado);
end $$;
revoke all on function public.desafio_quiz(text, text, text, integer, integer, jsonb) from public, anon, authenticated;
grant execute on function public.desafio_quiz(text, text, text, integer, integer, jsonb) to service_role;

-- Desafio de Natal pronto como rascunho (o André lança pelo Painel quando quiser; dura 30 dias a partir do lançamento).
insert into public.desafios (id, titulo, filmes, perguntas, status) values (
  'natal-2026', 'Natal fora do óbvio',
  '["Rare Exports (2010)", "O Estranho Mundo de Jack (1993)", "Brazil (1985)"]'::jsonb,
  $json${"Rare Exports (2010)": [{"q": "Em que região se passa a história?", "o": ["Lapônia, no norte da Finlândia", "Groenlândia", "Alasca", "Sibéria"], "c": 0}, {"q": "O que a escavação americana está procurando na montanha?", "o": ["Petróleo", "O túmulo do Papai Noel \"original\"", "Um meteorito", "Ouro"], "c": 1}, {"q": "O que os criadores de renas encontram depois da explosão na montanha?", "o": ["Um trenó congelado", "Pegadas gigantes", "O rebanho de renas massacrado", "Um mapa antigo"], "c": 2}, {"q": "Quem cai na armadilha de lobo que o pai de Pietari montou?", "o": ["Um lobo branco", "Um dos escavadores", "Pietari", "Um velho barbudo e nu"], "c": 3}, {"q": "No final, o que o grupo faz com os velhos barbudos capturados?", "o": ["Treina e exporta como Papais Noéis pelo mundo", "Devolve à montanha", "Entrega ao governo", "Abre um museu"], "c": 0}], "O Estranho Mundo de Jack (1993)": [{"q": "Jack Skellington é conhecido como o quê na sua cidade?", "o": ["O prefeito de duas caras", "O Rei das Abóboras", "O cientista maluco", "O guardião do cemitério"], "c": 1}, {"q": "Como Jack chega à Cidade do Natal?", "o": ["Voando no trenó", "Por um túnel no cemitério", "Por uma porta no tronco de uma árvore da floresta", "Por um espelho mágico"], "c": 2}, {"q": "Quem Jack manda sequestrar o Papai Noel?", "o": ["Oogie Boogie", "O Dr. Finkelstein", "Sally", "Lock, Shock e Barrel"], "c": 3}, {"q": "Quem guia o trenó de Jack no meio da neblina?", "o": ["Zero, o cachorro fantasma com o nariz que brilha", "Uma rena esqueleto", "Um morcego", "Sally"], "c": 0}, {"q": "Quem é Sally?", "o": ["A irmã de Jack", "Uma boneca de pano criada pelo Dr. Finkelstein", "A esposa do Papai Noel", "Uma bruxa da cidade"], "c": 1}], "Brazil (1985)": [{"q": "Onde Sam Lowry trabalha no começo do filme?", "o": ["Num hospital", "Num banco", "No Ministério da Informação", "Numa fábrica de dutos"], "c": 2}, {"q": "Que erro dá início à história?", "o": ["Um computador desliga sozinho", "Um carimbo trocado", "Uma carta extraviada", "Um inseto cai na máquina e troca \"Tuttle\" por \"Buttle\""], "c": 3}, {"q": "Quem é Harry Tuttle, personagem de Robert De Niro?", "o": ["Um técnico de aquecimento clandestino", "Um chefe do ministério", "Um torturador", "Um médico de cirurgias plásticas"], "c": 0}, {"q": "Como Sam aparece nos próprios sonhos?", "o": ["Como um rei", "Como um guerreiro alado voando", "Como um pirata", "Como uma criança"], "c": 1}, {"q": "Como o filme termina para Sam?", "o": ["Ele foge com Jill para o campo", "Ele vira chefe do ministério", "A fuga é só fantasia: ele está preso, perdido na própria mente", "Ele é solto no Natal"], "c": 2}]}$json$::jsonb,
  'rascunho'
) on conflict (id) do nothing;
notify pgrst, 'reload schema';
