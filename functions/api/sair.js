// 11/12/2026: sair da lista de e-mails do Pipoca com Feijão (link no rodapé e cabeçalho List-Unsubscribe).
// GET mostra a confirmação (um botão), para que leitores de link automáticos não tirem ninguém da lista sem querer.
// POST (o botão ou o "cancelar inscrição" de um clique do Gmail/Apple Mail) confere a assinatura do link e tira da lista.
import { lower } from '../_lib.js';
import { assinaSair, sairDaLista } from '../_recupera.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pagina = (titulo, corpo, form = '') => new Response(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(titulo)} · Pipoca com Feijão</title>
<style>body{margin:0;font-family:Arial,Helvetica,sans-serif;background:#f6efe4;color:#2a1216}main{max-width:480px;margin:40px auto;padding:28px;background:#fff6e6;border-radius:18px}h1{font-size:22px;margin:0 0 12px;color:#9c0f27}p{line-height:1.5}button{min-height:48px;padding:0 24px;border:0;border-radius:999px;background:#9c0f27;color:#fff;font-weight:bold;font-size:16px;cursor:pointer}a{color:#9c0f27}</style></head>
<body><main><h1>${esc(titulo)}</h1>${corpo}${form}<p><a href="/">Voltar ao Pipoca com Feijão</a></p></main></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

async function valido(env, e, s) { return !!e && e.includes('@') && !!s && s === (await assinaSair(env, e)); }

export const onRequestGet = async ({ request, env }) => {
  const u = new URL(request.url), e = lower(u.searchParams.get('e')), s = u.searchParams.get('s') || '';
  if (!(await valido(env, e, s))) return pagina('Link inválido', '<p>Este link não está completo. Se quiser sair da lista, responda qualquer e-mail nosso pedindo, ou escreva para contato@pipocacomfeijao.com.br.</p>');
  return pagina('Sair da lista de e-mails', `<p>Você não vai mais receber dicas e novidades do Pipoca com Feijão em <b>${esc(e)}</b>. Os e-mails da sua conta (acesso e assinatura) continuam.</p>`,
    `<form method="post" action="/api/sair?e=${encodeURIComponent(e)}&amp;s=${esc(s)}"><button type="submit">Confirmar e sair da lista</button></form>`);
};

export const onRequestPost = async ({ request, env }) => {
  const u = new URL(request.url), e = lower(u.searchParams.get('e')), s = u.searchParams.get('s') || '';
  if (!(await valido(env, e, s))) return pagina('Link inválido', '<p>Não consegui confirmar este pedido. Escreva para contato@pipocacomfeijao.com.br que tiramos você da lista.</p>');
  try { await sairDaLista(env, e); } catch (er) { return pagina('Não deu certo agora', '<p>Tente de novo em instantes ou escreva para contato@pipocacomfeijao.com.br.</p>'); }
  return pagina('Pronto, você saiu da lista', '<p>Não vamos mais mandar dicas e novidades para este e-mail. Se mudar de ideia, é só marcar a opção de novidades da próxima vez que entrar.</p>');
};
