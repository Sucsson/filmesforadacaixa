// 11/12/2026 (Plano de Execução · Funil de Vendas e Conversão, parte 3): pós-venda, e-mails da trilha, indicação e sessão em grupo.
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const A = fs.readFileSync(ROOT + 'public/app.js', 'utf8'), L = fs.readFileSync(ROOT + 'functions/_lib.js', 'utf8'), T = fs.readFileSync(ROOT + 'public/termos.html', 'utf8');
const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc', RESEND_API_KEY: 're_x', ADMIN_EMAIL: 'dono@site.test', SITE_URL: 'https://pipocacomfeijao.com.br', PAINEL_2FA_CHAVE: 'k' };
const R = await import(ROOT + 'functions/_recupera.js');
const { PLANOS } = await import(ROOT + 'functions/_lib.js');
const M = await import(ROOT + 'functions/_metricas.js');

// ---- quando mandar
ok(R.etapaDevida(1) === 0 && R.etapaDevida(2.5) === 1 && R.etapaDevida(50) === 2 && R.etapaDevida(130) === 3 && R.etapaDevida(200) === 0, 'e-mails 2 h, 48 h e 5 dias depois da trilha; depois de 8 dias, nada');
ok(R.etapaDevida(50, new Set([2])) === 0 && R.etapaDevida(30, new Set([1])) === 0, 'cada e-mail sai uma vez só');
ok(R.etapaDevida(3, new Set([2])) === 0, 'nunca manda um e-mail anterior depois de um posterior');

// ---- textos
const fx = { titulos: ['O Anjo Exterminador (1962)', 'Coherence (2013)', 'Primer (2004)'], grau: 9, site: 'https://pipocacomfeijao.com.br', sair: 'https://pipocacomfeijao.com.br/api/sair?e=a&s=b' };
const e1 = R.emailRecup(1, fx), e2 = R.emailRecup(2, fx), e3 = R.emailRecup(3, fx);
ok(/O Anjo Exterminador · Coherence · Primer/.test(e1.text) && /Grau de feijão 9\/10/.test(e1.text), 'e-mail 1 lembra as 3 indicações e o Grau de feijão da 1ª');
ok(!/4ª|quarta indicação|dica extra que ficou de fora|bônus/i.test(e1.text + e1.subject), 'e-mail 1 sem 4ª indicação grátis (continuam exatamente 3)');
ok(/Premissa, Emoção e Grau de feijão/.test(e2.subject) && /Experimentos psicológicos/.test(e2.text) && /Grau de feijão extremo/.test(e2.text) && /não é nota de qualidade/.test(e2.text) && /7 dias/.test(e2.text), 'e-mail 2 explica a convergência de Premissa, Emoção e Feijão e a garantia de 7 dias (Plano V5)');
const brl = (v) => v.toFixed(2).replace('.', ',');
ok(e3.text.includes(`R$ ${brl(PLANOS.anual.valor)}`) && e3.text.includes(`R$ ${brl(PLANOS.mensal.valor)}`) && /R\$ 8,33 por mês/.test(e3.text) && /3 créditos para pedir indicações/.test(e3.text) && /5 de bônus/.test(e3.text) && /plano=anual/.test(e3.text), 'e-mail 3 com os preços de PLANOS, créditos do mês, bônus do Anual e link direto para o Anual');
ok([e1, e2, e3].every((m) => m.html.includes(fx.sair.replace(/&/g, '&amp;')) && m.text.includes(fx.sair) && /Não quero mais receber estes e-mails/.test(m.html)), 'todos com o link para sair da lista');
ok([e1, e2, e3].every((m) => !/toda semana|9,99/.test(m.text)), 'sem promessa de frequência e sem preço de fundador');
ok([e1, e2, e3].every((m) => /utm_source=email&utm_medium=recuperacao&utm_campaign=e\d/.test(m.text)), 'links com UTM (aparecem em Aquisição no Painel)');

// ---- rodada com o banco e o Resend simulados
const hrs = (h) => new Date(Date.parse('2026-12-20T12:00:00Z') - h * 3600e3).toISOString();
const AGORA = Date.parse('2026-12-20T12:00:00Z');
function mundo() {
  const W = { cfg: null, events: [], sent: [], puts: [] };
  W.users = [
    { id: 'u1', email: 'ana@ex.com', user_metadata: { marketing: true } },
    { id: 'u2', email: 'bia@ex.com', user_metadata: { marketing: false } },
    { id: 'u3', email: 'caio@ex.com', user_metadata: { marketing: true } },
    { id: 'u4', email: 'dono@site.test', user_metadata: { marketing: true } },
    { id: 'u5', email: 'edu@ex.com', user_metadata: { marketing: true } },
    { id: 'u6', email: 'fe@ex.com', user_metadata: { marketing: true } },
  ];
  W.picks = [
    { email: 'ana@ex.com', title: 'O Anjo Exterminador (1962)', created_at: hrs(3), source: 'trilha' },
    { email: 'bia@ex.com', title: 'Primer (2004)', created_at: hrs(3), source: 'trilha' }, // não aceitou novidades
    { email: 'caio@ex.com', title: 'Primer (2004)', created_at: hrs(50), source: 'trilha' }, // assinante
    { email: 'dono@site.test', title: 'Primer (2004)', created_at: hrs(3), source: 'trilha' },
    { email: 'edu@ex.com', title: 'Primer (2004)', created_at: hrs(130), source: 'trilha' },
    { email: 'fe@ex.com', title: 'Primer (2004)', created_at: hrs(3), source: 'trilha' }, // saiu da lista
  ];
  W.extras = [{ email: 'ana@ex.com', title: 'Coherence (2013)', conv_id: 'trilha:2' }, { email: 'ana@ex.com', title: 'Lunar (2009)', conv_id: 'trilha:3' }];
  W.subs = [{ email: 'caio@ex.com', until: '2027-01-01T00:00:00Z' }];
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url), m = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
    const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
    if (u.hostname === 'api.resend.com') { W.sent.push({ ...body }); return J({ id: 'm' }); }
    if (u.pathname === '/auth/v1/admin/users') return J({ users: W.users });
    if (u.pathname.startsWith('/auth/v1/admin/users/')) { W.puts.push({ id: u.pathname.split('/').pop(), body }); return J({}); }
    const t = u.pathname.replace('/rest/v1/', '');
    if (t === 'site_config') { if (m === 'POST') { W.cfg = body[0].value; return J(null); } return J(W.cfg ? [{ value: W.cfg }] : []); }
    if (t === 'events') { if (m === 'POST') { W.events.push(...body); return new Response('', { status: 201 }); } return J(W.events); }
    if (t === 'subscriptions') return J(W.subs);
    if (t === 'free_picks') return J(u.searchParams.get('source') === 'eq.trilha' ? W.picks : W.extras);
    return J([]);
  };
  return W;
}
let W = mundo();
W.events.push({ kind: 'email_sair', detail: 'e:' + (await R.hashEmail('fe@ex.com')) });
let r = await R.rodarRecuperacao(env, { agora: AGORA });
const para = W.sent.map((s) => s.to[0]).sort();
ok(JSON.stringify(para) === JSON.stringify(['ana@ex.com', 'edu@ex.com']), `só quem aceitou novidades, não assina, não é o dono e não saiu da lista (${para.join(', ')})`);
const ana = W.sent.find((s) => s.to[0] === 'ana@ex.com'), edu = W.sent.find((s) => s.to[0] === 'edu@ex.com');
ok(ana && /Suas indicações estão guardadas/.test(ana.html) && /O Anjo Exterminador · Coherence · Lunar/.test(ana.text), 'Ana (trilha há 3 h) recebe o e-mail 1 com os 3 filmes dela');
ok(edu && /Menos de R\$ 8,50/.test(edu.subject), 'Edu (trilha há 5 dias) recebe o e-mail 3');
ok(ana && ana.headers['List-Unsubscribe'].includes('/api/sair?e=ana%40ex.com&s=') && ana.headers['List-Unsubscribe-Post'] === 'List-Unsubscribe=One-Click', 'cabeçalho de "cancelar inscrição" de um clique');
ok(W.events.filter((e) => e.kind === 'recup_email').length === 2 && W.events.every((e) => !String(e.detail).includes('@')), 'cada envio fica registrado sem o e-mail (só um código)');
const antes = W.sent.length;
r = await R.rodarRecuperacao(env, { agora: AGORA + 5 * 60e3 });
ok(r.pulou === 'intervalo' && W.sent.length === antes, 'no máximo uma rodada a cada 20 minutos');
r = await R.rodarRecuperacao(env, { agora: AGORA + 30 * 60e3 });
ok(W.sent.length === antes, 'rodada seguinte não repete e-mail já enviado');
// trilha antes do início da sequência: nada retroativo
W = mundo(); W.picks = [{ email: 'ana@ex.com', title: 'Primer (2004)', created_at: '2026-12-10T12:00:00Z', source: 'trilha' }];
r = await R.rodarRecuperacao(env, { agora: Date.parse('2026-12-10T18:00:00Z'), forcar: true });
ok(W.sent.length === 0, 'trilhas de antes de 11/12/2026 não recebem a sequência');
// sem Resend configurado, não faz nada
W = mundo(); r = await R.rodarRecuperacao({ ...env, RESEND_API_KEY: '' }, { agora: AGORA });
ok(r.pulou && !W.sent.length, 'sem o Resend configurado, não faz nada');

// ---- sair da lista
const S = await import(ROOT + 'functions/api/sair.js');
W = mundo();
const sig = await R.assinaSair(env, 'ana@ex.com');
let res = await S.onRequestGet({ request: new Request('https://pipocacomfeijao.com.br/api/sair?e=ana%40ex.com&s=errado'), env });
ok(/Link inválido/.test(await res.text()), 'link adulterado não tira ninguém da lista');
res = await S.onRequestGet({ request: new Request(`https://pipocacomfeijao.com.br/api/sair?e=ana%40ex.com&s=${sig}`), env });
const g = await res.text();
ok(/Confirmar e sair da lista/.test(g) && !W.events.length, 'abrir o link só mostra a confirmação (leitores automáticos de link não descadastram)');
res = await S.onRequestPost({ request: new Request(`https://pipocacomfeijao.com.br/api/sair?e=ana%40ex.com&s=${sig}`, { method: 'POST', body: 'List-Unsubscribe=One-Click' }), env });
ok(/você saiu da lista/.test(await res.text()) && W.events.some((e) => e.kind === 'email_sair') && W.puts[0] && W.puts[0].body.user_metadata.marketing === false, 'confirmar tira da lista e desmarca o aceite na conta');
W.picks = [{ email: 'ana@ex.com', title: 'Primer (2004)', created_at: hrs(3), source: 'trilha' }];
await R.rodarRecuperacao(env, { agora: AGORA, forcar: true });
ok(!W.sent.length, 'quem saiu da lista não recebe mais nada');

// ---- ligações no site
ok(/rodarRecuperacao\(env\)/.test(fs.readFileSync(ROOT + 'functions/api/track.js', 'utf8')) && /rodarRecuperacao\(env\)/.test(fs.readFileSync(ROOT + 'functions/api/admin/avisos.js', 'utf8')), 'rodadas puxadas pelas visitas e pela abertura do Painel');
ok(/get\('plano'\)/.test(A) && /abrirPlano\(pl\)/.test(A), '/assinatura?plano=anual abre a janela com o plano marcado');
ok(/até 3 e-mails na semana seguinte/.test(T) && /Não quero mais receber estes e-mails/.test(T), 'Política de Privacidade explica a sequência e como sair');
ok(!/toda semana|discussões e HYPAR/.test(L.slice(L.indexOf('export async function sendWelcome'), L.indexOf('// ---------- avisos para o dono'))), 'e-mail de boas-vindas sem promessa semanal e sem discussões');

// ---- primeiros passos, convite de indicação e sessão em grupo
ok(/\['nome', '✍️', 'Escolha seu nome de usuário para a Comunidade', 'Escolher nome', 'data-pp-nome'\]/.test(A) && /k !== 'nome' \|\| !ME\.nick/.test(A), 'passo "Escolha seu nome de usuário" (só para quem ainda não tem nome)');
ok(M.cleanEvent({ k: 'boasvindas', s: 5, sid: 'a'.repeat(20) }) && M.cleanEvent({ k: 'compartilhar', s: 3, r: 'Primer (2004)', sid: 'a'.repeat(20) }) && M.cleanEvent({ k: 'indique_convite', s: 0, r: 'Primer (2004)', sid: 'a'.repeat(20) }), 'métricas novas aceitas (nome escolhido, sessão, convite)');
ok(/if \(nx === 'bom'\) refNudge\(t\);/.test(A) && /NUDGE_DIAS = 3/.test(A) && /\+\$\{r\.reward\} créditos/.test(A), 'depois de um 👍, convite de indicação com o valor real (no máximo a cada 3 dias)');
ok(/if \(!FULL\(\) \|\| ME\.admin \|\| !SESSION\) return;\n  const last = Number\(LS\.get\('pcf:refnudge'/.test(A), 'convite só para assinante (quem tem link de indicação)');
ok(/data-sh="sessao"/.test(A) && /Sugestão para a nossa sessão/.test(A) && /Grau de feijão \$\{d\[22\]\}\/10/.test(A) && /Onde ver: \$\{p\.join/.test(A), 'compartilhar tem "Sugerir para a sessão" com Grau e onde ver (só plataformas confirmadas)');
ok(/'Quero algo para hoje à noite, a dois ou em grupo'/.test(A) && /'Quero algo para hoje à noite, a dois ou em grupo'/.test(fs.readFileSync(ROOT + 'functions/_fdc.js', 'utf8')), 'ponto de partida do chat para sessão a dois ou em grupo');

console.log(f ? `\n${f} falha(s)` : '\nTudo certo.');
process.exit(f ? 1 : 0);
