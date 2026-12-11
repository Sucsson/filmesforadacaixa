// Etapa 6 (atualizações de dez/2026), parte 1: Grau de feijão e sugestões com motivo e grau.
import fs from 'fs'; import os from 'os'; import path from 'path';
import { test } from 'node:test'; import assert from 'node:assert';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const F = ROOT + '/functions';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? '✅' : '❌', n); };

const G = await import(F + '/_grau.js');
const S = await import(F + '/_sugestoes.js');
const CATALOG = (await import(F + '/_catalog.js')).default;
const FEIJAO = (await import(F + '/_feijao.js')).default;
const TXT = fs.readFileSync(F + '/_feijao.js', 'utf8');

// ---------- dados ----------
ok(CATALOG.every((d) => FEIJAO[d[0]]), 'todo filme do acervo tem proposta da IA');
ok(Object.values(FEIJAO).every(([p, n]) => G.grauValido(p) && (n === 0 || G.grauValido(n))), 'propostas de 1 a 10; publicada 0 ou 1 a 10');
ok(G.escreverFeijao(G.lerFeijao(TXT)) === TXT, 'ler e escrever o arquivo não muda nada');
ok(G.grauPublico('Quero Ser John Malkovich (1999)', { 'Quero Ser John Malkovich (1999)': [9, 0] }) === 0, 'sem revisão do dono, não aparece');
ok(G.grauPublico('X (2000)', { 'X (2000)': [9, 7] }) === 7 && G.grauPublico('Y (2000)', {}) === 0, 'aparece a nota publicada (não a proposta)');
ok(G.grauDe(0) === 0 && G.grauDe(0.4) === 0 && G.grauDe(9.6) === 10 && G.grauDe(14) === 10 && G.grauDe('3') === 3, 'converte para 1..10');

// ---------- revisões do Painel ----------
const t0 = CATALOG[0][0];
const r1 = G.aplicarRevisoes(TXT, [{ t: t0, n: 8 }, { t: 'Filme inventado (1900)', n: 5 }, { t: t0 + 'x', n: 99 }]);
ok(r1.n === 1 && G.lerFeijao(r1.text)[t0][1] === 8 && !G.lerFeijao(r1.text)['Filme inventado (1900)'], 'publica a nota; ignora filme fora do acervo e nota inválida');
ok(G.lerFeijao(G.aplicarRevisoes(r1.text, [{ t: t0, n: 0 }]).text)[t0][1] === 0, 'nota 0 tira do site');
ok(G.lerFeijao(G.aplicarRevisoes(TXT, [{ t: 'Novo (2026)', n: 6 }], new Set(['Novo (2026)'])).text)['Novo (2026)'][1] === 6, 'filme do acervo ainda sem linha no arquivo entra pela revisão');

// ---------- sugestão: motivo e grau ----------
const now = Date.parse('2026-12-07T15:00:00-03:00');
const v = S.validarSugestao({ title: 'Borgman', year: 2013, motivo: '  um andarilho estranho  ', grau: '8' }, now);
ok(v.motivo === 'um andarilho estranho' && v.grau === 8, 'sugestão guarda por que e o grau');
ok(S.validarSugestao({ title: 'Borgman', year: 2013, grau: 11 }, now).grau === null && S.validarSugestao({ title: 'Borgman', year: 2013 }, now).grau === null, 'grau fora de 1..10 ou vazio vira nulo');

// ---------- inclusão de filme pelo Painel grava o grau ----------
const read = (p) => fs.readFileSync(ROOT + '/' + p, 'utf8');
const files = Object.fromEntries(Object.entries(S.PATHS).map(([k, p]) => [k, fs.existsSync(ROOT + '/' + p) ? read(p) : null]));
const RAW = { encontrado: true, titulo_br: 'Jantar de Cometas', original: 'Jantar de Cometas', ano: 2013, pais: 'EUA', duracao: 89, generos: 'Suspense', imdb: '7,2', sinopse: 'Num jantar entre amigos, a passagem de um cometa divide a noite em versões.', premissas: 'R', experiencias: 'g', etiqueta: 'Jantar em várias realidades', pergunta: 'E se?', premissa: 'Ficção com uma mesa de jantar.', feijao: { tem: true, nota: 9, motivo: 'x' } };
const { card } = S.normalizarCard(RAW, now);
const a = S.incluirNosArquivos(files, card, { date: '2026-12-07', onde: [], grau: 7 });
ok(G.lerFeijao(a.out.feijao)['Jantar de Cometas (2013)'].join() === '9,7', 'grau conferido no card sai publicado; proposta = nota da IA');
const b = S.incluirNosArquivos(files, card, { date: '2026-12-07', onde: [] });
ok(G.lerFeijao(b.out.feijao)['Jantar de Cometas (2013)'].join() === '9,0', 'sem grau conferido: fica para revisão');

// ---------- catálogo devolve o campo 22 ----------
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-'));
fs.cpSync(F, TMP + '/functions', { recursive: true });
fs.writeFileSync(TMP + '/functions/_feijao.js', r1.text);
const env = {};
const lib = await import(TMP + '/functions/_lib.js');
const cat = await import(TMP + '/functions/api/catalog.js');
ok(typeof cat.onRequestGet === 'function' && /grauPublico\(d\[0\]\)/.test(fs.readFileSync(F + '/api/catalog.js', 'utf8')), 'catálogo do assinante inclui o grau publicado (campo 22)');
void lib; void env;

// ---------- interface ----------
const app = fs.readFileSync(ROOT + '/public/app.js', 'utf8'), html = fs.readFileSync(ROOT + '/public/index.html', 'utf8'), adm = fs.readFileSync(ROOT + '/public/admin.html', 'utf8');
ok(/grauHTML\(d\)\}(?:\$\{ciHTML\(d\)\})?\$\{esc\(meta\(d\)\)\}<\/div>/.test(app) && /grauHTML\(d\)\}(?:\$\{ciHTML\(d\)\})?\$\{esc\(meta\(d\)\)\}<\/p>/.test(app), 'selo no card do catálogo e no sorteio');
ok(/Não é nota de qualidade/.test(app), 'explica que não é nota de qualidade');
ok(html.includes('Compartilhe com a comunidade um título curioso, insólito, inusitado.') && !html.includes('Conhece um filme que leva feijão?'), 'texto novo do Sugerir um filme');
ok(/id="sgW"/.test(html) && /id="sgG"/.test(html) && /motivo: \$\('sgW'\)/.test(app), 'campos opcionais: por que e grau');
ok(/id="grauCard"/.test(adm) && /\/api\/admin\/feijao/.test(adm) && /data-grau/.test(adm), 'Painel: seção Grau de feijão e grau no card da sugestão');
ok(fs.existsSync(ROOT + '/supabase/etapa6.sql') && /add column if not exists grau/.test(fs.readFileSync(ROOT + '/supabase/etapa6.sql', 'utf8')), 'SQL só acrescenta colunas');

console.log(`\n${pass} ok, ${fail} falha(s)`);
test('etapa 6 — Grau de feijão', () => assert.strictEqual(fail, 0));
