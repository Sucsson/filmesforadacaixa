// 11/12/2026 (Plano do funil, parte 4; André: "sem Pix enquanto MEI; o restante pode rodar"): bônus de 1º dia e teste A/B ligado.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const A = fs.readFileSync(ROOT + 'public/app.js', 'utf8'), H = fs.readFileSync(ROOT + 'public/index.html', 'utf8'), T = fs.readFileSync(ROOT + 'public/termos.html', 'utf8'), L = fs.readFileSync(ROOT + 'functions/_lib.js', 'utf8');
const C = await import(ROOT + 'functions/_creditos.js');
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc' };
const AGORA = Date.parse('2026-12-12T15:00:00Z');
// 12/12/2026 (André): bônus de 1º dia desligado (o +5 agora é o do plano Anual)
ok(C.REWARDS.DIA1 === 0 && C.REWARDS.ANUAL === 5, 'bônus de 1º dia desligado; o +5 é o do Anual');
let calls = [];
globalThis.fetch = async (url, init = {}) => { calls.push(url); return new Response('[]', { status: 200 }); };
ok(await C.rewardDia1(env, 'ana@ex.com', AGORA) === -1 && !calls.length, 'nada é concedido nem consultado');
ok(!C.PUBLIC_RULES.some((r) => r.k === 'dia1') && C.PUBLIC_RULES.some((r) => r.k === 'anual' && r.v === 5), 'carteira sem o card do 1º dia, com o do Anual');
ok(/const DIA1 = 0, DIA1_H = 24;/.test(A) && /const dia1Ate = \(\) => \{ if \(!DIA1\) return 0;/.test(A) && !/Bônus de 1º dia:<\/b>/.test(T), 'site e Termos sem o aviso do 1º dia');
const AB = await import(ROOT + 'functions/_ab.js');
ok(!AB.testeAtivo() && AB.TESTES.find((x) => x.id === 'cta2').inicio === '2026-12-11', 'teste A/B cta2 encerrado: "Descobrir meus 3 filmes grátis" virou o texto do site (11/12/2026)');
ok(!/\bPix\b/i.test(H.slice(H.indexOf('<section class="vsec assin"'), H.indexOf('</section>', H.indexOf('<section class="vsec assin"')))), 'sem Pix na página de planos (MEI)');
console.log(f ? `\n${f} falha(s)` : '\nTudo certo.');
process.exit(f ? 1 : 0);
