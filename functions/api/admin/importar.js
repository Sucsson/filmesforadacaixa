import { json, getUser, isAdmin, db } from '../../_lib.js';
import { commitGitHub } from '../../_sugestoes.js';
import { previa, linhaSugestao, aplicarOnde, FONTES } from '../../_importar.js';
import ONDE from '../../_onde.js';
import { pedidoOnde } from '../../_pedidos.js';
import { aplicarClasse } from '../../_ci.js';
// Painel do dono: importar a pesquisa do ChatGPT/Gemini (blocos PCF-IMPORT). POST { acao: 'previa' | 'importar', texto, fonte }
// Filmes novos -> fila de Sugestões (o dono gera o card e aprova como sempre). Onde assistir -> commit em functions/_onde.js.
// Classificação indicativa -> commit em functions/_classind.js (regras em functions/_ci.js).
export const onRequestPost = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return json({ error: 'proibido' }, 403);
  const b = await request.json().catch(() => ({}));
  const texto = String(b.texto || '').slice(0, 200000), fonte = FONTES.includes(b.fonte) ? b.fonte : 'Outra';
  // segunda IA (opcional): as duas respostas são comparadas filme a filme
  const texto2 = String(b.texto2 || '').slice(0, 200000), fonte2 = FONTES.includes(b.fonte2) ? b.fonte2 : 'Outra';
  const sug = await db(env, 'suggestions?status=eq.nova&select=title,year&limit=5000').catch(() => []);
  let P; try { P = previa(texto, { sugeridos: sug || [], texto2, fonte, fonte2: fonte2 === fonte ? fonte2 + ' (2ª)' : fonte2, atual: ONDE }); }
  catch (e) { return json({ error: 'leitura', msg: 'Erro ao ler a resposta: ' + String(e && e.message || e).slice(0, 200) }, 400); } // 10/12/2026: mostra o erro real no Painel
  if (!P.blocos) return json({ error: 'formato', msg: 'Não achei nenhum bloco "PCF-IMPORT v1" … "FIM". Cole a resposta inteira do ChatGPT, do Gemini ou do Grok. Se for uma lista simples de filmes 18+, cole em Catálogo › Sugestões e importação › 🔞 Lista simples de filmes 18+.' }, 400);
  if (b.acao !== 'importar') return json({ ok: true, ...P });
  const res = { sugestoes: 0, atualizados: 0, classificados: 0, erros: [] };
  const novos = P.filmes.filter((f) => f.st === 'novo');
  if (novos.length) {
    try { await db(env, 'suggestions', { method: 'POST', prefer: 'return=minimal', body: novos.map((f) => linhaSugestao(f, fonte, user.email)) }); res.sugestoes = novos.length; }
    catch (e) {
      try { await db(env, 'suggestions', { method: 'POST', prefer: 'return=minimal', body: novos.map((f) => { const { motivo, ...r } = linhaSugestao(f, fonte, user.email); return r; }) }); res.sugestoes = novos.length; } // antes do etapa6.sql (sem a coluna motivo)
      catch (e2) { res.erros.push('sugestões: ' + String(e2.message || e2).slice(0, 160)); }
    }
  }
  const okOnde = P.onde.filter((l) => l.st === 'ok' || l.st === 'divergente');
  if (okOnde.length) {
    if (!env.GITHUB_TOKEN) res.erros.push('onde assistir: falta o segredo GITHUB_TOKEN no Cloudflare');
    else {
      const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
      try {
        const r = await commitGitHub(env, (files) => { const a = aplicarOnde(files.onde, okOnde, fonte, hoje); return { out: { onde: a.text }, n: a.n }; }, `Onde assistir: ${okOnde.length} filmes conferidos (${texto2 ? fonte + ' + ' + fonte2 : fonte}, importado pelo Painel)`, fetch, ['onde']);
        res.atualizados = r.n; res.sha = r.sha;
      } catch (e) { res.erros.push('onde assistir: ' + String(e.message || e).slice(0, 200)); }
    }
  }
  // Classificação indicativa: confirmadas (2 IAs iguais) e as que ficam para o dono conferir -> functions/_classind.js
  const okCi = (P.classe || []).filter((l) => l.st === 'ok' || l.st === 'conferir' || l.st === 'nao18');
  if (okCi.length) {
    if (!env.GITHUB_TOKEN) res.erros.push('classificação: falta o segredo GITHUB_TOKEN no Cloudflare');
    else {
      const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
      try {
        const r = await commitGitHub(env, (files) => { const a = aplicarClasse(files.classind, okCi, hoje); return { out: { classind: a.text }, n: a.n }; }, `Classificação indicativa: ${okCi.length} filmes (${texto2 ? fonte + ' + ' + fonte2 : fonte}, importado pelo Painel)`, fetch, ['classind']);
        res.classificados = r.n; res.sha = r.sha;
      } catch (e) { res.erros.push('classificação: ' + String(e.message || e).slice(0, 200)); }
    }
  }
  if (res.sugestoes || res.atualizados || res.classificados) await db(env, 'events', { method: 'POST', body: [{ kind: 'importacao', level: 'info', detail: `${fonte}: ${res.sugestoes} sugestões, ${res.atualizados} onde assistir, ${res.classificados} classificação` }] }).catch(() => {});
  return json({ ok: !res.erros.length, ...res, ...P });
};

// Pedido padrão de "onde assistir" + "+18", sem filmes (botão 📋 Copiar pedido do Painel)
export const onRequestGet = async ({ request, env }) => {
  if (!isAdmin(await getUser(request, env), env)) return json({ error: 'proibido' }, 403);
  return json({ pedido: pedidoOnde([]) });
};
