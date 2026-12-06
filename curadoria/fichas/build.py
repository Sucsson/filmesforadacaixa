# Gera functions/_fichas.js a partir dos lotes (curadoria/fichas/lote*.py). Rode na raiz do repositório:
#   python3 curadoria/fichas/build.py
import json, glob, subprocess, importlib.util, os
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
cat = json.loads(subprocess.check_output(['node', '-e', "import('" + ROOT + "/functions/_catalog.js').then(m=>console.log(JSON.stringify(m.default)))"]))
out = {}
for f in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lote*.py'))):
    spec = importlib.util.spec_from_file_location('m', f); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    for i, v in m.F.items(): out[cat[i][0]] = v
p = os.path.join(ROOT, 'functions', '_fichas.js')
hdr = open(p).read().split('export default')[0]
open(p, 'w').write(hdr + 'export default ' + json.dumps(out, ensure_ascii=False, indent=0) + ';\n')
done = sorted(i for f in glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lote*.py')) for i in __import__('re').findall(r'^(\d+):', open(f).read(), __import__('re').M))
print(len(out), 'fichas de', len(cat))
