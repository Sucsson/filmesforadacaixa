# Gera functions/_adaptacoes.js a partir de curadoria/adaptacoes.py.
# Rode na raiz do repositório:  python3 curadoria/adaptacoes_build.py
import json, subprocess, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from adaptacoes import A
cat = json.loads(subprocess.check_output(['node', '-e', "import('" + ROOT + "/functions/_catalog.js').then(m=>console.log(JSON.stringify(m.default.map(d=>d[0]))))"]))
TIPOS = {'romance', 'novela', 'conto', 'contos', 'livro', 'não ficção', 'memórias'}
out, seen = {}, set()
for i, pref, tipo, obra, autor in A:
    if i in seen: raise SystemExit(f'índice {i} repetido')
    seen.add(i)
    if i >= len(cat) or not cat[i].startswith(pref): raise SystemExit(f'índice {i}: esperava "{pref}…", o catálogo tem "{cat[i] if i < len(cat) else "nada"}"')
    if tipo not in TIPOS: raise SystemExit(f'índice {i}: tipo "{tipo}" desconhecido')
    if not obra.strip() or not autor.strip(): raise SystemExit(f'índice {i}: obra e autor são obrigatórios')
    out[cat[i]] = [tipo, obra.strip(), autor.strip()]
HDR = '''// Adaptações literárias CONFIRMADAS (título do catálogo -> [tipo, obra, autor]). GERADO por curadoria/adaptacoes_build.py: não edite à mão.
// Filme fora desta lista NÃO é "roteiro original": só não tem adaptação confirmada.
'''
open(os.path.join(ROOT, 'functions', '_adaptacoes.js'), 'w').write(HDR + 'export default ' + json.dumps(out, ensure_ascii=False, indent=0) + ';\n')
print(len(out), 'adaptações literárias de', len(cat), 'filmes')
