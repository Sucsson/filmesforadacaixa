import json, glob, importlib.util, unicodedata, re, sys, subprocess, os
# Rode na raiz do repositório: python3 curadoria/build.py
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
cat = json.loads(subprocess.check_output(['node', '-e', "Promise.all([import('" + ROOT + "/functions/_catalog.js'),import('" + ROOT + "/functions/_moods.js')]).then(([c,m])=>console.log(JSON.stringify(c.default.map(d=>[...d,m.default[d[0]]||'']))))"]))  # 12 = letras antigas de sentimento (só para a classificação provisória)
def nrm(s): return unicodedata.normalize('NFD', s or '').encode('ascii', 'ignore').decode().lower()
cur = {}
for f in sorted(glob.glob(os.path.join(HERE, 'cur*.py'))):
    sp = importlib.util.spec_from_file_location('m', f); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m)
    for i, p, x, lab, q, d in m.L: cur[i] = (x, p, lab, q, d)
KW = {
 'T': ['tempo', 'loop', 'mesmo dia', 'se repete', 'repete', 'passado', 'futuro', 'memoria', 'lembra', 'envelhec', 'idade', 'relogio', 'dia seguinte'],
 'R': ['universo', 'paralel', 'realidade', 'dimens', 'outro mundo', 'simula', 'sonho', 'virtual', 'jogo'],
 'A': ['apaixon', 'amor', 'namor', 'romance', 'casamento', 'noiv', 'paixao'],
 'I': ['corpo', 'identidade', 'sosia', 'clone', 'copia', 'personalidade', 'troca de', 'se passa por', 'fingindo', 'disfarc', 'mesmo rosto', 'outra pessoa'],
 'S': ['experiment', 'sociedade', 'regra', 'governo', 'sistema', 'reality', 'seita', 'comunidade', 'proibid', 'empresa', 'prisao', 'cidade inteira', 'todos os'],
 'X': ['magic', 'poder', 'fantasma', 'morto', 'morte', 'zumbi', 'vampir', 'transforma', 'encolh', 'voa', 'invisi', 'robo', 'aliens', 'alienigen', 'monstro', 'criatura', 'maldi', 'demonio'],
 'D': ['encontra', 'conhece', 'acaso', 'destino', 'desconhecid', 'viagem', 'estrada', 'missao'],
 'M': ['reino', 'ilha', 'planeta', 'mundo de', 'fabula', 'conto'],
}
def prov_p(d):
    t = nrm(d[0] + ' ' + (d[7] or '')); g = nrm(d[8])
    sc = {k: sum(t.count(w) for w in ws) for k, ws in KW.items()}
    if 'animac' in g or 'fantasia' in g: sc['M'] += 1
    best = [k for k, v in sorted(sc.items(), key=lambda kv: -kv[1]) if v > 0][:2]
    return ''.join(best) or 'E'
def prov_x(d):
    o = d[12] or ''; g = nrm(d[8]); x = []
    add = lambda c: x.append(c) if c not in x else None
    if 'B' in o: add('b')
    if 'T' in o: add('s')
    if 'C' in o or 'E' in o: add('p')
    if 'I' in o: add('i')
    if 'A' in o: add('c')
    if 'R' in o or 'N' in o or 'suspense' in g or 'misterio' in g or 'terror' in g: add('g')
    if 'comedia' in g: add('r')
    if 'romance' in g: add('a')
    if 'drama' in g: add('e')
    if any(w in g for w in ('fantasia', 'animac', 'aventura', 'ficcao')): add('v')
    return ''.join(x[:3]) or 'b'
out = {}
for i, d in enumerate(cat):
    if i in cur: out[d[0]] = list(cur[i])
    else: out[d[0]] = [prov_x(d), prov_p(d), '', '', '']
js = '// Curadoria de cada filme: [experiências, premissas, "por que está no FDC", "E se…?", premissa].\n'
js += '// Experiências: r risadas · a se apaixonar · i inspirado · p pensar na vida · s se surpreender · g intrigado · e se emocionar · v viajar · b boca aberta · c acompanhado\n'
js += '// Premissas: E e se…? · T tempo fora de ordem · R realidades alternativas · A amores incomuns · I jogos de identidade · X o impossível acontece · S experimentos psicológicos · D destinos improváveis · M mundos imaginários\n'
js += '// Filmes sem etiqueta/“E se” ainda não passaram pela curadoria manual (classificação provisória automática).\n'
js += 'export default ' + json.dumps(out, ensure_ascii=False).replace('],"', '],\n"') + ';\n'
open(os.path.join(ROOT, 'functions', '_curadoria.js'), 'w').write(js)
print(len(out), 'filmes;', len(cur), 'com curadoria manual')
from collections import Counter
print(Counter(c for v in out.values() for c in v[1])); print(Counter(c for v in out.values() for c in v[0]))
