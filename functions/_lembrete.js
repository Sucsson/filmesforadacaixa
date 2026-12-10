// Lembrete por e-mail para quem ainda tem a assinatura na conta antiga do Mercado Pago (CPF). Pedido do André, 10/12/2026.
// Mensagem sobre a própria assinatura (LGPD: execução do contrato), um e-mail por pessoa, sem propaganda.
// O botão entra na conta (link mágico, vale 1 h) e abre a janela de renovação (/?renovar=1).
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const brData = (t) => { try { return new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }); } catch (e) { return ''; } };
export const ASSUNTO = 'Sua assinatura do Pipoca com Feijão: renove na nossa nova conta (sem cobrança agora)';
export function textoLembrete({ fundador, ate }) {
  const planos = fundador
    ? 'Como fundador, você escolhe entre manter o Mensal de fundador (R$ 9,99 por mês) ou passar para o Anual (R$ 99,90 por ano).'
    : 'Você escolhe entre o Mensal (R$ 12,90 por mês) e o Anual (R$ 99,90 por ano).';
  const quando = ate ? ` (${brData(ate)})` : '';
  return [
    'Olá!',
    'O Pipoca com Feijão agora é uma empresa (CNPJ), e as assinaturas passaram para a nossa nova conta no Mercado Pago. A sua ainda está na conta antiga, e por isso pedimos que você a renove na conta nova. Leva menos de um minuto.',
    `Como funciona: você não paga nada agora. A nova assinatura só começa na data em que a atual renovaria${quando}, e a antiga é cancelada automaticamente, sem cobrança em dobro. O seu acesso continua normal durante todo o processo.`,
    planos,
    'É só tocar no botão abaixo: ele já entra na sua conta e abre a renovação.',
  ];
}
export function emailLembrete({ fundador, ate, link }) {
  const P = textoLembrete({ fundador, ate });
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:#f6efe4;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6efe4"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden">
<tr><td bgcolor="#b3122e" style="background:#b3122e;background-image:linear-gradient(180deg,#d01f3a,#8e0b22);padding:26px 28px 20px;color:#ffffff">
<div style="font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#ffd76a;font-weight:bold">Pipoca com Feijão</div>
<div style="font-size:24px;font-weight:bold;line-height:1.25;margin-top:8px;color:#ffffff">🔄 Renove sua assinatura na nossa nova conta</div></td></tr>
<tr><td style="padding:24px 28px 6px;font-size:16px;line-height:1.55;color:#2a1216">${P.map((x) => `<p style="margin:0 0 14px">${esc(x)}</p>`).join('')}</td></tr>
<tr><td align="center" style="padding:4px 28px 12px"><a href="${esc(link)}" style="display:inline-block;background:#f2b41f;background-image:linear-gradient(180deg,#ffd76a,#e0a526);color:#3b1a05;text-decoration:none;font-weight:bold;font-size:17px;padding:15px 30px;border-radius:999px">Renovar minha assinatura</a></td></tr>
<tr><td style="padding:8px 28px 26px;font-size:13px;line-height:1.5;color:#6b4a46">O botão entra na sua conta e vale por 1 hora. Depois disso, é só entrar no site, que o botão "Renove sua assinatura" aparece na página inicial.<br><br>Você recebe este e-mail porque tem uma assinatura ativa do Pipoca com Feijão. Dúvidas? É só responder esta mensagem.</td></tr>
</table></td></tr></table></body></html>`;
  const text = P.join('\n\n') + `\n\nRenovar minha assinatura: ${link}\n\nO link entra na sua conta e vale por 1 hora. Depois disso, é só entrar no site, que o botão "Renove sua assinatura" aparece na página inicial.\n\nVocê recebe este e-mail porque tem uma assinatura ativa do Pipoca com Feijão. Dúvidas? É só responder esta mensagem.`;
  return { subject: ASSUNTO, html, text };
}
