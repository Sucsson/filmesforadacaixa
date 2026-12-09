// Painel > Chat com IA: custos em % e por usuário (função aiShare do admin.html), sem rede.
import fs from 'fs';
const ADM = fs.readFileSync(new URL('../public/admin.html', import.meta.url), 'utf8');
const pick = (re) => { const m = ADM.match(re); if (!m) throw new Error('não achei ' + re); return m[0]; };
const code = [pick(/const brl = .*$/m), pick(/const USD = .*$/m), pick(/const aiCost = .*$/m), pick(/const MENS = [\s\S]*?\n}\n/)].join('\n');
const aiShare = new Function(code + '\nreturn aiShare;')();
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };
const txt = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
// mensalidade = plano mensal vigente (R$ 12,90; dez/2026)
// 1 mensagem = 1 milhão de tokens de entrada sem cache = US$ 0,10 = R$ 0,53
const M = (email, n = 1) => Array.from({ length: n }, () => ({ email, in_tokens: 1e6, cache_read: 0, cache_write: 0, out_tokens: 0 }));
const act = [{ email: 'pag@ex.com', status: 'authorized' }, { email: 'pag2@ex.com', status: 'authorized' }, { email: 'cort@ex.com', status: 'manual' }];
const h = txt(aiShare([...M('pag@ex.com', 3), ...M('cort@ex.com'), ...M('free@ex.com', 2)], act));
ok(/Assinantes pagantes 3 mensagens · R\$ 1,59 \(50% do custo\) 1 R\$ 1,59 12,3%/.test(h), 'assinante: mensagens, custo, % do total, usuários, média e % da mensalidade');
ok(/Cortesias 1 mensagem/.test(h) && /Contas grátis 2 mensagens · R\$ 1,06 \(33,3% do custo\) 1 R\$ 1,06 8,2%/.test(h) && /Total 6 mensagens · R\$ 3,18 \(100% do custo\) 3 R\$ 1,06/.test(h), 'cortesias, contas grátis e total');
ok(/12,3% da mensalidade por assinante 12,3% da receita do mês/.test(h) && /2 assinantes pagantes ativos/.test(h), '% da mensalidade por assinante e custo ÷ receita (2 pagantes ativos)');
ok(/maior usuário \(12,3%\)/.test(h) && /Texto novo \(sem cache\) R\$ 3,18 100%/.test(h), 'maior custo de um usuário e composição do custo');
ok(/Nenhuma mensagem/.test(aiShare([], act)), 'sem uso no mês: mensagem simples');
console.log(`\n${pass} ok, ${fail} falharam`); if (fail) process.exit(1);
