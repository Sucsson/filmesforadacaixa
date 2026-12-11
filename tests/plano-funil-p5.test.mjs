// 11/12/2026 (Plano do funil, versão atualizada pelo André): só os 2 planos oficiais em público (fundador à parte),
// prova social REAL com trechos de resenhas e a regra visual do feijão como único mascote.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const H = fs.readFileSync(ROOT + 'public/index.html', 'utf8'), A = fs.readFileSync(ROOT + 'public/app.js', 'utf8'), T = fs.readFileSync(ROOT + 'public/termos.html', 'utf8');
const P = await import(ROOT + 'functions/_provas.js');
const { FDC_TEXT } = await import(ROOT + 'functions/_fdc.js').catch(() => ({}));
const FDC = fs.readFileSync(ROOT + 'functions/_fdc.js', 'utf8');

// fundador fora do público
ok(!/fundador|9,99/i.test(H.replace(/\.pl-fund[^{]*\{[^}]*\}/g, '')), 'página (inicial, /assinatura e janela) sem nenhuma menção a fundador');
ok(/if \(MIG && MIG\.fundador && !document\.querySelector\('#dApoio \.pl-fund'\)\)/.test(A), 'opção de fundador criada só na renovação do próprio fundador');
ok(/\.planos'\)\.addEventListener\('change'/.test(A), 'troca de plano funciona também na opção criada depois');
ok(!/R\$ 9,99|PRECO_FUNDADOR/.test(FDC) && /Não fale de planos, preços ou ofertas de fundador/.test(FDC), 'o chat não divulga preço de fundador');

// prova social real
const perfis = [{ email: 'a@x', nick: 'Ana' }, { email: 'b@x', nick: 'Bia' }, { email: 'c@x', nick: 'Caio' }, { email: 'd@x', nick: 'Duda', banned: true }, { email: 'dono@x', nick: 'Dono' }, { email: 'e@x' }];
const longo = (t) => t + ' ' + 'Uma experiência que me deixou pensando por dias depois da sessão.';
const posts = [
  { email: 'a@x', film: 'Primer (2004)', kind: 'review', status: 'ok', spoiler: false, hypes: 4, body: longo('Primer é o filme mais confuso e genial que já vi.'), created_at: '2026-12-10' },
  { email: 'a@x', film: 'Coherence (2013)', kind: 'review', status: 'ok', spoiler: false, hypes: 1, body: longo('Outra da Ana.'), created_at: '2026-12-09' },
  { email: 'b@x', film: 'Coherence (2013)', kind: 'review', status: 'ok', spoiler: false, hypes: 2, body: longo('Um jantar que vira multiverso.'), created_at: '2026-12-08' },
  { email: 'c@x', film: 'Lunar (2009)', kind: 'review', status: 'ok', spoiler: true, hypes: 9, body: longo('No fim ele descobre que é um clone.'), created_at: '2026-12-08' },
  { email: 'c@x', film: 'Lunar (2009)', kind: 'review', status: 'hidden', spoiler: false, hypes: 9, body: longo('Oculta.'), created_at: '2026-12-08' },
  { email: 'd@x', film: 'Lunar (2009)', kind: 'review', status: 'ok', spoiler: false, hypes: 9, body: longo('Suspensa.'), created_at: '2026-12-08' },
  { email: 'dono@x', film: 'Lunar (2009)', kind: 'review', status: 'ok', spoiler: false, hypes: 9, body: longo('Do dono.'), created_at: '2026-12-08' },
  { email: 'e@x', film: 'Lunar (2009)', kind: 'review', status: 'ok', spoiler: false, hypes: 9, body: longo('Sem nome.'), created_at: '2026-12-08' },
  { email: 'c@x', film: 'Pi (1998)', kind: 'review', status: 'ok', spoiler: false, hypes: 0, body: 'Curta demais.', created_at: '2026-12-08' },
];
ok(P.escolherProvas(posts, perfis, { fora: ['dono@x'] }).length === 0, 'menos de 3 resenhas válidas: a seção não aparece (nada inventado)');
posts.push({ email: 'c@x', film: 'Pi (1998)', kind: 'review', status: 'ok', spoiler: false, hypes: 1, body: longo('Matemática virando paranoia.'), created_at: '2026-12-07' });
const pv = P.escolherProvas(posts, perfis, { fora: ['dono@x'] });
ok(pv.length === 3 && pv.map((x) => x.nick).join() === 'Ana,Bia,Caio', 'só resenhas no ar, sem spoiler, de quem tem nome e não está suspenso; dono fora; uma por pessoa; mais HYPAR primeiro');
ok(!/Primer/.test(pv[0].texto) && /^O filme é o filme mais confuso/.test(pv[0].texto), 'o nome do filme vira "o filme" (sem vitrine pública de títulos)');
ok(pv.every((x) => !('email' in x) && x.texto.length <= P.PROVAS.trecho + 1), 'sem e-mail e com trecho curto');
ok(/id="provas"[^>]*hidden/.test(H) && /id="provasAp" hidden/.test(H) && H.indexOf('id="planos"') < H.indexOf('id="provas"') && H.indexOf('id="provas"') < H.indexOf('id="faqT"'), 'resenhas logo depois dos planos (antes do FAQ) e na janela de assinatura, escondidas até haver dados');
ok(/fetch\('\/api\/provas'\)/.test(A) && /if \(P\.length < 3\) return;/.test(A) && /body:not\(\.guest\) \.provas,body:not\(\.guest\) \.provap\{display:none!important\}/.test(H), 'carrega do servidor; assinante não vê');
ok(/Trechos de resenhas nas páginas públicas/.test(T), 'Termos avisam que trechos podem aparecer (sem filme e sem e-mail) e como pedir para não aparecer');
// endpoint
globalThis.fetch = async (url) => { const u = new URL(url); return new Response(JSON.stringify(u.pathname.endsWith('/posts') ? posts : perfis), { status: 200 }); };
const E = await import(ROOT + 'functions/api/provas.js');
const r = await E.onRequestGet({ env: { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 's', ADMIN_EMAIL: 'dono@x' } });
const j = await r.json();
ok(j.provas.length === 3 && /max-age=600/.test(r.headers.get('cache-control')), '/api/provas devolve os trechos com cache de 10 minutos');
console.log(f ? `\n${f} falha(s)` : '\nTudo certo.');
process.exit(f ? 1 : 0);
