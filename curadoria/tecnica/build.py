# Gera functions/_tecnica.js (ficha técnica dos filmes) a partir dos lotes curadoria/tecnica/lote*.py.
# Rode na raiz do repositório:  python3 curadoria/tecnica/build.py
import json, glob, subprocess, importlib.util, os
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
cat = json.loads(subprocess.check_output(['node', '-e', "import('" + ROOT + "/functions/_catalog.js').then(m=>console.log(JSON.stringify(m.default)))"]))
OK = {'di', 'ro', 'el', 'ps', 'pr', 'ba', 'cu', 'cf'}
out = {}
for f in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lote*.py'))):
    spec = importlib.util.spec_from_file_location('m', f); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    for i, v in m.F.items():
        bad = set(v) - OK
        if bad: raise SystemExit(f'{os.path.basename(f)}: filme {i} tem campos desconhecidos {bad}')
        if v.get('cf') not in (None, 'média', 'baixa'): raise SystemExit(f'filme {i}: cf deve ser "média" ou "baixa"')
        out[cat[i][0]] = {k: v[k] for k in ['di', 'ro', 'el', 'ps', 'pr', 'ba', 'cu', 'cf'] if v.get(k)}
HDR = '''// Ficha técnica dos filmes (título do catálogo -> ficha). GERADO por curadoria/tecnica/build.py: não edite à mão.
// di direção · ro roteiro · el elenco principal (protagonistas primeiro; entre parênteses, trabalhos conhecidos)
// ps participações menores · pr prêmios · ba baseado em · cu curiosidade de produção · cf confiança (média/baixa; vazio = alta)
// O chat só afirma o que está aqui; o que faltar, ele diz que não tem a informação.
'''
open(os.path.join(ROOT, 'functions', '_tecnica.js'), 'w').write(HDR + 'export default ' + json.dumps(out, ensure_ascii=False, indent=0) + ';\n')
print(len(out), 'fichas técnicas de', len(cat))
