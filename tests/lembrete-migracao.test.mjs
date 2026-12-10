// 10/12/2026: lembrete por e-mail para quem ainda está na conta antiga do Mercado Pago
import fs from 'fs';
const ROOT = new URL('..', import.meta.url).pathname;
const L = await import(ROOT + 'functions/_lembrete.js');
let f = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) f++; };
const m = L.emailLembrete({ fundador: true, ate: '2027-01-05T12:00:00Z', link: 'https://x.test/l?a=1&b=2' });
ok(/sem cobrança agora/.test(m.subject) && /Renovar minha assinatura/.test(m.html) && /x\.test\/l\?a=1&amp;b=2/.test(m.html), 'assunto, botão e link (escapado)');
ok(/R\$ 9,99/.test(m.text) && /05\/01\/2027/.test(m.text) && /cancelada automaticamente/.test(m.text) && /não paga nada agora/.test(m.text), 'fundador: plano de fundador, data e sem cobrança em dobro');
ok(/R\$ 12,90/.test(L.emailLembrete({ fundador: false, ate: null, link: 'x' }).text), 'não fundador: Mensal R$ 12,90');
ok(!/cupom|promo|desconto/i.test(m.text) && /assinatura ativa/.test(m.text), 'só sobre a assinatura (sem propaganda) e explica por que recebe');
const API = fs.readFileSync(ROOT + 'functions/api/admin/migracao.js', 'utf8'), ADM = fs.readFileSync(ROOT + 'public/admin.html', 'utf8'), APP = fs.readFileSync(ROOT + 'public/app.js', 'utf8');
ok(/onRequestPost/.test(API) && /to: \[x\.email\]/.test(API) && /3 \* 864e5/.test(API) && /isAdmin\(user, env\)/.test(API), 'um e-mail por pessoa, só o dono, não repete em 3 dias');
ok(/migLem/.test(ADM) && /acao: 'previa'/.test(ADM) && /acao: 'enviar'/.test(ADM), 'Painel: prévia antes de enviar');
ok(/get\('renovar'\) && ME\.migrar/.test(APP), 'site: /?renovar=1 abre a renovação');
console.log(`\n${f ? f + ' falharam' : 'todos ok'}`); process.exit(f ? 1 : 0);
