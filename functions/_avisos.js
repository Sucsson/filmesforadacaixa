// Central de avisos do Painel de Controle: o que precisa da ação do dono e o que aconteceu de novo.
// montarAvisos recebe os números já levantados (veja /api/admin/avisos) e devolve a lista pronta, sem acessar nada.
// Cada aviso: { id, nivel: 'acao' | 'atencao' | 'novidade', icone, titulo, texto, onde (âncora da seção; '' = fora do Painel), n? }
// id é estável: o Painel lembra quais o dono já marcou como vistos (novidades) e mostra de novo se o número mudar.

export const AVISOS = {
  COBERTURA_META: 80,          // % do catálogo com "onde assistir" confirmado (meta do lançamento)
  CHARS_POR_TOKEN: 3,          // estimativa conservadora para português
  TOKENS_ATENCAO: 75000,       // o Haiku 5.5 cobra 5× mais acima de 100 mil tokens por pedido
  TOKENS_ACAO: 90000,
  SALDO_IA_ATENCAO_USD: 20,    // saldo estimado na Anthropic abaixo disso: aviso de atenção (pedido do André, 08/12/2026)
  SALDO_IA_MIN_USD: 5,         // abaixo disso: recarregar (aviso de ação + e-mail, em _saldo_ia.js)
  CUSTO_MSG_MAX_BRL: 0.04,     // custo MÉDIO por mensagem do chat (últimos 7 dias) acima disso: avisar (pedido do André, 08/12/2026)
  USD_BRL: 5.30,               // dólar com IOF (o mesmo do Painel)
};
// Custo de uma chamada à IA em reais (preços do Haiku 5.5 até 100 mil tokens, os mesmos do Painel).
export const custoBRL = (u) => ((u.in_tokens || 0) * 0.10 + (u.cache_read || 0) * 0.01 + (u.cache_write || 0) * 0.125 + (u.out_tokens || 0) * 0.50) / 1e6 * AVISOS.USD_BRL;
// Média por mensagem de uma lista de linhas do chat_usage: { media, n }.
export const custoMedio = (rows) => { const n = (rows || []).length; return { n, media: n ? rows.reduce((a, r) => a + custoBRL(r), 0) / n : 0 }; };
const reais = (v) => 'R$ ' + v.toFixed(3).replace('.', ',');

// Links diretos (pedido do André: toda ação fora do Painel vem com o link do lugar exato).
// O Cloudflare pergunta a conta uma vez (":account") e cai direto na página do projeto.
export const LINKS = {
  CF_SEGREDOS: 'https://dash.cloudflare.com/?to=/:account/pages/view/pipocacomfeijao/settings/environment-variables',
  CF_DEPLOYS: 'https://dash.cloudflare.com/?to=/:account/pages/view/pipocacomfeijao',
  SB_TOKENS: 'https://supabase.com/dashboard/account/tokens',
};
const SEGREDOS = [
  ['MP_ACCESS_TOKEN', 'Mercado Pago (assinaturas não abrem)'],
  ['MP_WEBHOOK_SECRET', 'a conferência de segurança do aviso de pagamento do Mercado Pago (sem ele, o site aceita avisos sem checar a assinatura digital)'],
  ['RESEND_API_KEY', 'envio de e-mails (link de acesso, boas-vindas, alertas)'],
  ['ANTHROPIC_API_KEY', 'chat com IA e cards das sugestões'],
  ['GITHUB_TOKEN', 'adicionar filmes e salvar o Grau de Feijão pelo Painel'],
];
// Arquivo SQL que liga cada parte: [chave, arquivo, o que liga, consulta-prova (tabela/coluna que ele cria; se falha, não foi rodado)].
// Ao criar um SQL novo, acrescente aqui: ele aparece sozinho na aba 🗄️ Supabase do Painel e nos Avisos.
export const SQLS = [
  ['sugestoes', 'supabase/sugestoes.sql', 'Sugestões de filmes', 'suggestions?select=id&limit=1'],
  ['etapa1', 'supabase/etapa1.sql', 'Trilha e indicações grátis', 'free_picks?select=email&limit=1'],
  ['etapa2', 'supabase/etapa2.sql', 'Comunidade', 'posts?select=id&limit=1'],
  ['etapa2b', 'supabase/etapa2b.sql', 'Fórum da comunidade', 'posts?select=title&limit=1'],
  ['etapa3', 'supabase/etapa3.sql', 'Carteira de créditos e indicação de amigos', 'credit_ledger?select=email&limit=1'],
  ['etapa5', 'supabase/etapa5.sql', 'Métricas', 'metrics?select=id&limit=1'],
  ['etapa6', 'supabase/etapa6.sql', 'Motivo e Grau de Feijão das sugestões', 'suggestions?select=motivo,grau&limit=1'],
  ['etapa6d', 'supabase/etapa6d.sql', 'Meu Perfil Cinematográfico', 'cine_profiles?select=email&limit=1'],
  ['etapa7', 'supabase/etapa7.sql', 'Pautas do Instagram (fluxo editorial)', 'pautas?select=id&limit=1'],
  ['etapa8', 'supabase/etapa8.sql', 'Coleta de dados do painel (histórico de assinatura, pagamentos, origem/UTM, cortesias)', 'metrics?select=ref,dev&limit=1'],
  ['etapa9', 'supabase/etapa9.sql', 'Negócio: custos de marketing (CAC), ativos e funil de conversão', 'mkt_costs?select=id&limit=1'],
  ['etapa10', 'supabase/etapa10.sql', 'Inteligência de uso (sorteador, catálogo, frequência)', 'rpc/fdc_uso?p_from=2026-01-01&p_to=2026-01-01'],
  ['etapa11', 'supabase/etapa11.sql', 'Central de alertas com histórico', 'alerts?select=id&limit=1'],
  ['etapa12', 'supabase/etapa12.sql', 'Ano opcional nas sugestões de filmes', 'rpc/fdc_sug_ano_opcional'],
  ['etapa13', 'supabase/etapa13.sql', 'Sugestões de correção (Grau de Feijão, classificação, onde assistir)', 'corrections?select=id&limit=1'],
  ['etapa14', 'supabase/etapa14.sql', 'Membros online no Painel', 'presence?select=sid&limit=1'],
  ['etapa15', 'supabase/etapa15.sql', '3 indicações grátis contadas só pela regra nova (boas-vindas antigas não entram)', 'rpc/fdc_picks_sem_legado'],
  ['etapa16', 'supabase/etapa16.sql', 'Segurança do Painel: passkey e códigos de reserva', 'admin_passkeys?select=id&limit=1'],
  ['etapa17', 'supabase/etapa17.sql', 'Desafio do mês (quiz dos filmes, com o desafio de Natal pronto)', 'desafios?select=id&limit=1'],
  ['etapa18', 'supabase/etapa18.sql', '3 indicações grátis juntas no fim da trilha', 'rpc/fdc_trilha_tres'],
];
// SQL que depende de outro: sem o primeiro, o aviso é só o dele.
export const SQL_DEP = { etapa6: 'sugestoes', etapa2b: 'etapa2', etapa8: 'etapa5', etapa9: 'etapa8', etapa10: 'etapa9', etapa12: 'sugestoes', etapa15: 'etapa1', etapa17: 'etapa3', etapa18: 'etapa15' };
// Quais SQL já foram rodados. q(path) devolve null quando a consulta falha. Resultado: { chave: true | false | null (depende de outro) }.
export async function sqlStatus(q) {
  const sql = {};
  await Promise.all(SQLS.map(async ([k, , , prova]) => { sql[k] = (await q(prova)) !== null; }));
  for (const [k, dep] of Object.entries(SQL_DEP)) if (!sql[dep]) sql[k] = null;
  return sql;
}
const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export function montarAvisos(d) {
  const A = [];
  const add = (id, nivel, icone, titulo, texto, onde, n, link) => A.push({ id, nivel, icone, titulo, texto, onde, ...(n != null ? { n } : {}), ...(link ? { link } : {}) });
  const env = d.env || {};

  // ---------- você precisa agir ----------
  for (const [k, uso] of SEGREDOS) if (!env[k]) add('segredo:' + k, 'acao', '🔑', `Falta o segredo ${k} no Cloudflare`, `Ele cuida de: ${uso}. Toque em Abrir no Cloudflare ↗, depois em Add (tipo Secret, nome ${k}), salve e, em Deployments, faça Retry deployment.`, '', null, LINKS.CF_SEGREDOS);
  for (const [k, arq, parte] of SQLS) if (d.sql && d.sql[k] === false) add('sql:' + k, 'acao', '🗄️', `Rode o ${arq} no Supabase`, `${parte} depende dele. Na aba 🗄️ Supabase do Painel, toque em ▶️ Rodar no Supabase (ou 📋 Colar no Supabase). Não apaga nada.`, '#supabase');
  if (d.sugNovas > 0) add('sug', 'acao', '🫘', pl(d.sugNovas, 'sugestão de filme esperando análise', 'sugestões de filmes esperando análise'), 'Gere o card, confira o Grau de Feijão e adicione ao catálogo, ou recuse.', '#sugestoes', d.sugNovas);
  if (d.grauPendentes > 0) add('grau', d.grauPublicados ? 'atencao' : 'acao', '🌶️', `${pl(d.grauPendentes, 'filme', 'filmes')} sem Grau de Feijão publicado`, d.grauPublicados ? 'O selo só aparece no card depois da sua revisão.' : 'A IA já propôs as notas. Nenhum selo aparece no site até você revisar e salvar.', '#grau', d.grauPendentes);
  if (d.ciConferir > 0) add('classind', 'acao', '🔞', `${pl(d.ciConferir, 'filme', 'filmes')} com possível classificação 18 para você conferir`, 'Alguma IA disse 18, mas não houve confirmação: o selo 18 só aparece no card depois que você confirmar.', '#sugestoes', d.ciConferir);
  if (d.tetoIA && d.tetoIA.atingido) add('teto_ia', 'acao', '⏸️', `Teto diário de IA atingido (US$ ${d.tetoIA.teto})`, `Gasto de hoje: US$ ${Number(d.tetoIA.gasto).toFixed(3)}. O chat e o Meu Perfil da conta grátis estão pausados até a meia-noite; assinantes seguem normais.`, '#chat');
  if (d.correcoes > 0) add('correcoes', 'acao', '✏️', pl(d.correcoes, 'sugestão de correção esperando análise', 'sugestões de correção esperando análise'), 'Grau de Feijão, classificação ou onde assistir: confira, aplique ou recuse.', '#correcoes', d.correcoes);
  if (d.moderacao > 0) add('mod', 'acao', '🚩', `${pl(d.moderacao, 'publicação', 'publicações')} da comunidade para moderar`, 'Denunciadas ou ocultadas automaticamente: decida se mantém, restaura ou remove.', '#comunidade', d.moderacao);
  if (d.indicacoes > 0) add('ref', 'acao', '🤝', `${pl(d.indicacoes, 'indicação de amigo pendente', 'indicações de amigos pendentes')}`, 'Passaram do teto do mês: aprovar concede os créditos, recusar não concede.', '#creditos', d.indicacoes);
  if (d.saldoIA != null && d.saldoIA < AVISOS.SALDO_IA_MIN_USD) add('saldoia', 'acao', '💳', `Saldo da IA (Anthropic) abaixo de US$ ${AVISOS.SALDO_IA_MIN_USD}`, `Estimativa: US$ ${Math.max(0, d.saldoIA).toFixed(2).replace('.', ',')} restantes. Sem saldo, o chat e os cards param. Recarregue na Anthropic e atualize o crédito em Chat com IA.`, '#chat', null, 'https://platform.claude.com/settings/billing');
  else if (d.saldoIA != null && d.saldoIA < AVISOS.SALDO_IA_ATENCAO_USD) add('saldoia20', 'atencao', '💳', `Saldo da IA (Anthropic) abaixo de US$ ${AVISOS.SALDO_IA_ATENCAO_USD}`, `Estimativa: US$ ${Math.max(0, d.saldoIA).toFixed(2).replace('.', ',')} restantes. Vale programar a próxima recarga.`, '#chat', null, 'https://platform.claude.com/settings/billing');

  if (d.custoMsg && d.custoMsg.n && d.custoMsg.media > AVISOS.CUSTO_MSG_MAX_BRL) add('custo', 'acao', '💸', `Custo por mensagem do chat acima de ${reais(AVISOS.CUSTO_MSG_MAX_BRL)}`, `Média dos últimos 7 dias: ${reais(d.custoMsg.media)} por mensagem (${pl(d.custoMsg.n, 'mensagem', 'mensagens')}). Me mande este aviso para enxugar o que vai em cada mensagem.`, '#chat');
  if (d.erros && d.erros.length) {
    const nome = { erro_chat: 'chat com IA', erro_webhook: 'aviso de pagamento do Mercado Pago', erro_reembolso: 'devolução de cobrança' };
    const tipos = [...new Set(d.erros.map((e) => nome[e.kind] || e.kind))];
    add('erros', 'acao', '🛠️', `${pl(d.erros.length, 'erro', 'erros')} no sistema nos últimos 7 dias`, `Onde: ${tipos.join(', ')}. Último: ${d.erros[0].detail || 'sem detalhe'}. Se repetir, me mande este aviso.`, d.erros.some((e) => e.kind !== 'erro_chat') ? '#financeiro' : '#chat', d.erros.length);
  }
  if (d.recusadas > 0) add('recusada', 'acao', '💳', `${pl(d.recusadas, 'cobrança recusada', 'cobranças recusadas')} no cartão (7 dias)`, 'O Mercado Pago tenta de novo sozinho; se continuar, vale avisar a pessoa para trocar o cartão.', '#assinaturas', d.recusadas);
  // ---------- atenção ----------
  if (d.vod) {
    const { divergente = 0, vencido = 0 } = d.vod.counts || {};
    if (divergente) add('vod:div', 'acao', '⚠️', `${pl(divergente, 'filme', 'filmes')} com "onde assistir" divergente`, 'Fontes diferentes dizem coisas diferentes: confira e corrija.', '#vod', divergente);
    if (vencido) add('vod:venc', 'atencao', '🎞️', `${pl(vencido, 'filme', 'filmes')} com "onde assistir" vencido`, 'A conferência passou de 30 dias e o filme saiu do filtro. Mande a lista para a nova conferência.', '#vod', vencido);
    if (d.vod.coverage < AVISOS.COBERTURA_META) add('vod:meta', 'atencao', '🎯', `Cobertura de "onde assistir": ${String(d.vod.coverage).replace('.', ',')}%`, `A meta para o lançamento é ${AVISOS.COBERTURA_META}% do catálogo com plataforma confirmada.`, '#vod');
  }
  if (d.bloqueios > 0) add('bloqueio', 'atencao', '🚫', `${pl(d.bloqueios, 'pessoa teve', 'pessoas tiveram')} o chat pausado por abuso (7 dias)`, 'O chat volta sozinho em 24 h. Veja se é caso de suspender a conta.', '#chat', d.bloqueios);
  if (d.vencendo > 0) add('venc', 'atencao', '⏳', `${pl(d.vencendo, 'acesso vence', 'acessos vencem')} em até 5 dias`, 'Cortesias e assinaturas sem renovação confirmada. Veja se precisa estender alguma cortesia.', '#assinaturas', d.vencendo);
  if (d.prefixoChars) {
    const tk = Math.round(d.prefixoChars / AVISOS.CHARS_POR_TOKEN);
    if (tk >= AVISOS.TOKENS_ATENCAO) add('prefixo', tk >= AVISOS.TOKENS_ACAO ? 'acao' : 'atencao', '📏', 'O texto fixo do chat está perto do limite de 100 mil tokens', `Estimativa: ${Math.round(tk / 1000)} mil tokens por pedido. Acima de 100 mil, o Haiku 5.5 cobra 5× mais. Peça para enxugar o catálogo enviado ao chat.`, '#chat');
  }

  // ---------- novidades desde a sua última visita ----------
  const nv = d.novidades || {};
  if (nv.assinaturas > 0) add('nv:sub', 'novidade', '🎉', pl(nv.assinaturas, 'assinatura nova', 'assinaturas novas'), 'Desde a sua última visita.', '#assinaturas', nv.assinaturas);
  if (nv.cancelamentos > 0) add('nv:canc', 'novidade', '👋', pl(nv.cancelamentos, 'assinatura cancelada ou pausada', 'assinaturas canceladas ou pausadas'), 'Desde a sua última visita. O acesso continua até o fim do período pago.', '#assinaturas', nv.cancelamentos);
  if (nv.renovacoes > 0) add('nv:ren', 'novidade', '🔁', pl(nv.renovacoes, 'renovação mensal paga', 'renovações mensais pagas'), 'Desde a sua última visita.', '#financeiro', nv.renovacoes);
  if (nv.reembolsos > 0) add('nv:reemb', 'novidade', '↩️', pl(nv.reembolsos, 'cobrança devolvida', 'cobranças devolvidas'), 'Desde a sua última visita.', '#financeiro', nv.reembolsos);
  if (nv.resenhas > 0) add('nv:res', 'novidade', '✍️', pl(nv.resenhas, 'resenha nova', 'resenhas novas'), 'Desde a sua última visita.', '#comunidade', nv.resenhas);
  if (nv.discussoes > 0) add('nv:dis', 'novidade', '💬', pl(nv.discussoes, 'discussão ou resposta nova', 'discussões e respostas novas'), 'Desde a sua última visita.', '#comunidade', nv.discussoes);
  if (nv.sugestoes > 0) add('nv:sug', 'novidade', '🫘', pl(nv.sugestoes, 'sugestão de filme recebida', 'sugestões de filmes recebidas'), 'Desde a sua última visita.', '#sugestoes', nv.sugestoes);
  if (nv.cadastros > 0) add('nv:cad', 'novidade', '👥', pl(nv.cadastros, 'cadastro novo', 'cadastros novos'), 'Desde a sua última visita.', '#leads', nv.cadastros);

  const ord = { acao: 0, atencao: 1, novidade: 2 };
  return A.sort((a, b) => ord[a.nivel] - ord[b.nivel]);
}
