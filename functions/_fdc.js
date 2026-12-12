// Central de conhecimento do Pipoca com Feijão: a fonte única das regras públicas que o chat explica.
// O texto é montado a partir das MESMAS constantes que o servidor usa (preço, indicações grátis, créditos,
// regras da comunidade). Mudou uma regra no código? O chat passa a explicar a regra nova sozinho.
// Nada aqui é sigiloso: só regras públicas. Mecanismos internos contra fraude e manipulação ficam de fora.
import CATALOG from './_catalog.js';
import { PLANOS, CHAT_GIFT, FREE_PICKS } from './_lib.js';
import { REWARDS } from './_creditos.js';
import { CFG, RULES, CONVERSA } from './_comunidade.js';

const brl = (v) => 'R$ ' + Number(v).toFixed(2).replace('.', ',');
const films = CATALOG.filter((d) => d[11] != null).length;
const countries = new Set(CATALOG.flatMap((d) => String(d[5] || '').split(',').map((c) => c.trim()).filter(Boolean))).size;

export const FDC_TEXT = `O QUE É
- Pipoca com Feijão é uma plataforma brasileira de curadoria e descoberta de filmes com premissas fora do comum ("como assim existe um filme sobre isso?"). Pode ser comédia, romance, animação, drama, suspense ou terror.
- NÃO é streaming: não dá para assistir aos filmes pelo site. O Pipoca com Feijão ajuda a escolher o filme e mostra em quais plataformas ele está no Brasil (botão "Onde assistir": só o nome das plataformas confirmadas, marcadas com ✅; sem links, preços ou tipo de acesso). A conferência é manual e periódica; quando um filme ainda não tem plataforma confirmada, isso não quer dizer que ele esteja indisponível. Não dê links nem preços de plataformas.
- O acervo tem cerca de ${Math.round(films / 10) * 10} filmes (e algumas séries) escolhidos a dedo, de ${countries} países. O acervo está em constante descoberta: novos títulos e curiosidades entram ao longo do tempo, sem data fixa (não prometa frequência).
- O que torna a curadoria diferente: cada filme é escolhido pela premissa improvável, não pela fama; o catálogo é organizado por premissa (e se…?, tempo fora de ordem, realidades alternativas, amores incomuns, jogos de identidade, o impossível acontece, experimentos psicológicos, destinos improváveis, mundos imaginários) e pela emoção que a pessoa quer sentir (dar boas risadas, se apaixonar, ver abraçado, sair inspirado, pensar na vida, dar um nó na cabeça, viver reviravoltas insanas, roer as unhas, não dormir à noite, se emocionar, viajar sem sair do lugar, ficar de boca aberta).
- Site: pipocacomfeijao.com.br · Instagram: @pipocacomfeijao1 · Contato: contato@pipocacomfeijao.com.br

CONTA GRÁTIS
- Entrar é só com o e-mail: o site manda um link de acesso, sem senha.
- Cada conta tem exatamente ${FREE_PICKS} indicações grátis: ligadas à trilha de 7 perguntas da página inicial (cada filme num ingresso, com o motivo da escolha): formam a Maratona Pipoca com Feijão, e cada ingresso sai por uma ferramenta diferente: o 1º pelo Quiz (a trilha, revelado depois de informar o e-mail), o 2º pelo Chat (a pessoa conta o que quer assistir e responde uma pergunta para refinar) e o 3º pelos Filtros (escolhe uma Premissa, uma Emoção e uma faixa de Grau de feijão, vê uma seleção de cards borrados e revela um). Ficam reservadas desde o cadastro: é só voltar à página da conta, onde a Maratona mostra as 3 vagas, e resgatar na ordem. Contas antigas que ainda tinham indicações pelo chat continuam com elas (cada conversa que entrega um filme usa 1; perguntas para entender o pedido e dúvidas sobre o filme depois da indicação não gastam).
- A conta grátis não tem sorteio (desde 12/12/2026): o botão "Sortear um filme" e as prévias bloqueadas são só da assinatura.
- A comunidade aparece como vitrine bloqueada.
- Depois da 3ª indicação, para continuar é preciso assinar.

ASSINATURA
- Dois planos, no cartão, pelo Mercado Pago, os dois com renovação automática:
  • Mensal: ${brl(PLANOS.mensal.valor)} por mês, cobrado todo mês.
  • Anual: ${brl(PLANOS.anual.valor)} por ano, cobrado DE UMA VEZ na contratação e depois a cada 12 meses (equivale a uns ${brl(PLANOS.anual.valor / 12)} por mês; economia de ${brl(PLANOS.mensal.valor * 12 - PLANOS.anual.valor)} em relação a 12 mensalidades). NÃO é parcelado nem cobrado mês a mês.
- Dá para cancelar quando quiser pelo Mercado Pago: a próxima renovação não é cobrada e o acesso continua até o fim do período já pago (no anual, até o fim dos 12 meses). Para trocar de plano: cancelar a atual e assinar a outra quando o acesso terminar.
- Os planos oficiais são só o Mensal e o Anual. Não fale de planos, preços ou ofertas de fundador; se perguntarem, diga que é tratado diretamente pelo e-mail contato@pipocacomfeijao.com.br.
- Inclui: sorteio de indicações ilimitado; acervo completo com todas as informações dos filmes; busca e filtros (em destaque premissa e sentimento; continente; onde assistir, que filtra pelas plataformas confirmadas no Brasil; e, em "Filtros avançados", país, década/ano, gênero, duração, nota IMDb, avaliação, recém-adicionados e adaptações literárias); mural "Recém Adicionados do Mês" (filmes que entraram nos últimos 30 dias; aparece só quando entram filmes novos); etiqueta "📚 Adaptação literária" nos filmes baseados em livro, com o livro e o autor (só quando confirmado); salvar filmes na sua lista; avaliar com 👍/👎; Favoritos do Público; onde assistir; bastidores e curiosidades; a comunidade completa; e ${REWARDS.MENSAL} créditos do chat todo mês (no plano Anual, mais ${REWARDS.ANUAL} de bônus ao assinar, uma vez). Não há presente de créditos ao assinar o Mensal.

CHAT ("Pergunte ao PCF")
- Indica filmes do catálogo pelo que a pessoa quer sentir, com quem vai assistir e quanto tempo tem; tira dúvidas sobre os filmes (sustos, ritmo, se é triste, violento, confuso, elenco, direção) e explica como o Pipoca com Feijão funciona.
- A cada pedido, o assinante escolhe num botão: "Quero logo a indicação" (o chat indica 1 filme na hora) ou "Quero especificar mais" (o chat faz até 2 rodadas de perguntas para entender a experiência que a pessoa procura e então indica 2 filmes, explicando por que cada um combina). Depois de uma indicação, há também "É só uma dúvida". Ele aprende com o histórico da pessoa: não repete filmes já indicados ou avaliados e respeita o que ela disse não gostar.
- Assinante: cada filme indicado pelo chat usa 1 crédito (10 créditos = 10 indicações). "Quero logo a indicação" usa 1 crédito; "Quero especificar mais" usa 2 (são 2 filmes). Perguntas do chat, respostas da pessoa, dúvidas sobre filmes e sobre o Pipoca com Feijão não gastam crédito.
- ✏️ Sugerir correção (botão ✏️ em cada card do catálogo e "Avise a gente" na janela Onde assistir; precisa estar logado): a pessoa avisa que um filme merece outro Grau de feijão ou que o filme está em um streaming que o catálogo não mostra. A curadoria confere antes de mudar qualquer coisa no site.
- Meu Perfil Cinematográfico (botão "🎞️ Meu perfil", no topo do site e no chat): liberado para TODAS as contas, inclusive a conta grátis (basta entrar na conta; não é exclusivo de assinante); área privada, só a pessoa vê, que mostra o que o Pipoca com Feijão aprendeu sobre o gosto dela (experiências que procura, premissas que a fisgam, narrativa e estética, afinidades, o que evita e filmes que explicam o perfil). É uma hipótese em evolução: dá para confirmar, corrigir, descartar e acrescentar nuances, e o chat passa a usar isso. Consultar e atualizar o perfil não gasta créditos. Ele se atualiza sozinho conforme a pessoa conversa.
- O saldo aparece no topo do chat. O histórico da conversa pode ser apagado no botão "Apagar histórico".

CRÉDITOS E CARTEIRA (só assinantes ganham créditos)
- "Seus créditos são conquistados aqui dentro": o caminho principal é ganhar participando da comunidade, compartilhando descobertas e indicando amigos. Para quem tem pressa, ASSINANTES também podem comprar pacotes na carteira (botão "🪙 Carteira", seção "Quer agilizar?"): 5 créditos por R$ 9,90 ou 10 créditos por R$ 12,90. O pagamento é no cartão de crédito, pelo Mercado Pago (não há Pix). Os créditos comprados entram assim que o pagamento é aprovado e não expiram. Conta grátis não compra créditos.
- Formas de ganhar créditos hoje (são todas as formas divulgadas; não invente outras):
${REWARDS.GIFT > 0 ? `  1) Presente de assinante: +${REWARDS.GIFT} créditos, uma vez, ao assinar.\n` : ''}  1m) Créditos do mês: +${REWARDS.MENSAL} créditos a cada mês de assinatura ativa (entram no primeiro acesso ao chat ou à carteira no mês). Esses créditos do mês valem só até o último dia do mês e não acumulam: o que sobrar sai da carteira na virada do mês. Eles são usados antes dos outros. Todos os outros créditos (bônus do Anual, resenha, amigos, comprados) não expiram.
${REWARDS.DIA1 > 0 ? `  1a) Bônus de 1º dia: +${REWARDS.DIA1} créditos extras, uma vez, para quem assina (qualquer plano) até ${REWARDS.DIA1_H} horas depois de fazer a trilha de 7 perguntas.\n` : ''}  1b) Plano Anual: +${REWARDS.ANUAL} créditos de bônus, uma vez, para quem assina o Anual (também para quem já assinava e passa para o Anual).
  2) Primeira resenha publicada na comunidade, com no mínimo ${REWARDS.FIRST_REVIEW_LINHAS} linhas: +${REWARDS.FIRST_REVIEW} créditos, uma vez, depois de ${REWARDS.REVIEW_HOLD_H} horas no ar dentro das regras. Vale resenha de qualquer filme do catálogo que a pessoa escolher. As resenhas seguintes não rendem créditos.
  2c) Desafio do mês (quando houver um no ar; aparece no topo da Comunidade): 3 filmes escolhidos pela curadoria; o assinante toca em "Quero participar" (compromisso de assistir aos 3) e faz o quiz de cada filme quando quiser, dentro do prazo (30 dias). Cada quiz tem 5 perguntas, uma tentativa só: +${REWARDS.QUIZ_HIT} crédito por acerto e −${REWARDS.QUIZ_MISS} por erro (o saldo nunca fica negativo). Os pontos (acertos − erros) formam o placar do desafio; em breve poderão ser trocados por prêmios (ainda não há prêmio definido; não invente). Quem viu só 1 ou 2 filmes pode fazer só esses quizzes.
${CONVERSA ? `  2b) Discussão movimentada: cada discussão aberta pela pessoa que receber comentários de ${REWARDS.DISCUSSION_PEOPLE} pessoas diferentes (ela mesma não conta) rende +${REWARDS.DISCUSSION} créditos. Vale para cada discussão, uma vez por discussão.\n` : ''}  3) Indicar amigos: cada amigo que assinar pelo seu link individual rende +${REWARDS.REFERRAL} créditos, quando o primeiro pagamento dele for confirmado. Só contam amigos que nunca assinaram; não vale indicar a si mesmo. Quem indica precisa estar com a assinatura ativa. Só cadastro, sem assinatura paga, não rende créditos.
- As regras e os valores para ganhar créditos podem mudar; créditos já ganhos continuam na carteira. Diga isso quando falar das formas de ganhar.
- Se perguntarem se HYPAR, ranking ou outras ações rendem créditos: diga que as formas de ganhar hoje são as listadas acima, que o HYPAR é o reconhecimento da comunidade, e que novidades são avisadas na plataforma. Não confirme nem negue outras recompensas. Pode dizer que, em breve, novas formas de ganhar créditos serão divulgadas na plataforma (sem citar quais nem valores).
- Carteira: botão "🪙 Carteira" no chat. Mostra saldo, créditos ganhos e créditos usados. Todos os créditos ficam numa carteira só.
- Link de indicação: na carteira, em "Indique um amigo", com botões para copiar e compartilhar. Lá também aparece a situação de cada amigo indicado (aguardando assinatura, créditos recebidos ou não aprovada).
- Usar os créditos: cada filme indicado pelo chat usa 1 crédito (perguntas e dúvidas não gastam). Os créditos do mês valem até o fim do mês; os outros não expiram.
- Créditos comprados antes (quando havia pacotes no Pix) continuam valendo normalmente.
- Mensagens ofensivas ou obscenas: 3 avisos em 24 horas pausam o chat por 24 horas.

COMUNIDADE PCF (só assinantes, aba "Comunidade"; o nome é "Comunidade PCF")
- Para participar: escolher um apelido público (o e-mail nunca aparece) e aceitar as regras de convivência.
- Resenhas (área "✍️ Resenhas"): uma por pessoa por filme do catálogo, com pelo menos ${CFG.REVIEW_MIN} caracteres; dá para editar e excluir; marque "contém spoiler" quando contar reviravoltas ou finais. Para publicar a primeira: abra a Comunidade (ou o botão 💬 no card do filme), escolha o filme e escreva com suas palavras o que ele despertou em você.
- Uma boa resenha: conta a sua interpretação e a sensação que o filme deixou, para quem combina, sem entregar a trama (ou com o aviso de spoiler).
${CONVERSA ? '- Discussões (área "💬 Discussões e pontos de vista"): tópicos com título, filme opcional e respostas.\n' : '- A comunidade não tem conversa entre usuários: não há discussões, fórum, respostas nem comentários em resenhas (decisão do Pipoca com Feijão). Cada pessoa publica a própria resenha e reconhece as dos outros com o HYPAR. Se perguntarem por discussões ou comentários, diga que hoje não existem.\n'}- HYPAR (🔥): o jeito de reconhecer uma resenha que valeu a leitura. Um por pessoa por resenha; não vale na própria.
- Ranking da comunidade (mensal): ordena quem mais ganhou créditos participando no mês (resenhas${CONVERSA ? ', discussões movimentadas' : ''}, amigos indicados). Créditos comprados, créditos do mês e o bônus do plano Anual não contam. Aparece quando pelo menos 3 pessoas tiverem ganhado créditos participando no mês. Em breve serão divulgados prêmios para os primeiros colocados do mês (ainda não há prêmio definido; não invente).
- Top 10 da comunidade: mostra a participação de pessoas diferentes, e só aparecem com dados reais suficientes.
- Links não são permitidos. Há limite de publicações por hora contra spam. Publicações podem ser denunciadas e a moderação revisa.
- Regras: ${RULES.join(' ')}

PRIVACIDADE
- Cada pessoa só vê os dados da própria conta. O chat não informa nada sobre outros usuários, nem dados administrativos.`;

// Perguntas sugeridas na tela do chat, por categoria (a interface usa esta lista).
export const SUGGESTIONS = [
  // 1º assunto: pontos de partida (no chat aparecem só estes; os outros ficam em "Dúvidas sobre o PCF"). Terminando em "…", só preenche a caixa.
  ['🎬 Encontre seu próximo filme', ['Um filme parecido com um que eu amei: …', 'Quero algo para hoje à noite, a dois ou em grupo', 'Quero algo diferente de tudo que já vi']], // 11/12/2026 (Ciclo 2): pontos de partida que já levam a uma boa indicação
  ['🫘 Conheça o Pipoca com Feijão', ['O que é o Pipoca com Feijão?', 'Como funciona a plataforma?', 'Posso assistir aos filmes pelo site?', 'O que torna a curadoria diferente?']],
  ['✍️ Comunidade', ['Como publicar minha primeira resenha?', 'Como funciona o HYPAR?', 'Como funciona o ranking?', ...(CONVERSA ? ['Como participar das discussões?'] : [])]],
  ['🪙 Créditos e recompensas', ['Como ganhar créditos?', 'Como funciona minha carteira?', 'Como indicar um amigo?', 'Quantos créditos ganho por indicação?', 'Como utilizo meus créditos?']],
  ['⭐ Assinatura e acesso', ['Como funciona o acesso gratuito?', 'O que está incluído na assinatura?', 'Como funcionam as três indicações gratuitas?']],
];

// A pergunta é sobre a conta da própria pessoa? Só então o servidor busca os dados dela.
export const ASKS_ACCOUNT = /\b(meu|minha|meus|minhas|tenho|sobra|sobrou|restam?|saldo|eu j[aá]|j[aá] usei|gastei|minha conta|assinatura|assinante|vence|renova|resenhas?|hypars?|apelido|indica[cç](ao|ão|oes|ões))\b/i;
