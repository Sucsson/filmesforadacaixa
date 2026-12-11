// Situação de um checkout de assinatura, para a tela de volta do Mercado Pago (Ciclo 1, 10/12/2026).
// Só LEITURA: não cria, não altera e não cancela nada no Mercado Pago, e não libera acesso
// (o acesso continua dependendo do aviso do Mercado Pago, em /api/mp-webhook).
// Devolve só a situação, sem e-mail, valor ou qualquer dado da pessoa.
export const ID_OK = /^[A-Za-z0-9-]{16,64}$/;
// authorized = o Mercado Pago aprovou · pending = não concluída · cancelled/paused = não seguiu
export function situacao(status) {
  if (status === 'authorized') return 'aprovada';
  if (status === 'pending') return 'pendente';
  if (status === 'cancelled' || status === 'paused') return 'nao_concluida';
  return 'desconhecida';
}
