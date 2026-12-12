set -e
R=/home/claude/pipocacomfeijao/public; O=/home/claude/proto/site
rm -rf $O; mkdir -p $O/fonts $O/cena
cp $R/fonts/*.woff2 $O/fonts/; sed 's#url(/fonts/#url(#g' $R/fonts/fonts.css > $O/fonts/fonts.css
cp $R/nomes-br.json $O/; cp $R/cena/fab-jao.webp $R/cena/feijao-solo.webp $O/cena/
sed -e "s#^const SB_LIB = .*#const SB_LIB = async () => () => window.__sb;#" -e "s#'/cena/#'cena/#g" -e "s#'/nomes-br.json#'nomes-br.json#g" -e 's#"/cena/#"cena/#g' $R/app.js > $O/app.js
{ printf 'window.__D='; cat /home/claude/proto/data.json; printf ';\n'; cat /home/claude/proto/mock.src.js; } > $O/mock.js
python3 - <<'PY'
import re
R='/home/claude/pipocacomfeijao/public/index.html'; O='/home/claude/proto/site/index.html'
s=open(R).read()
s=s.replace('href="/fonts/fonts.css"','href="fonts/fonts.css"').replace('href="/fonts/','href="fonts/')
s=s.replace('src="/cena/','src="cena/').replace("url(/cena/","url(cena/")
s=re.sub(r'<script type="module" src="/app.js\?v=[^"]*"></script>','<script src="mock.js"></script><script type="module" src="app.js"></script>',s)
s=re.sub(r'<link rel="(icon|apple-touch-icon|manifest|canonical)"[^>]*>\n?','',s)
s=s.replace('<title>','<title>Protótipo · Maratona Pipoca com Feijão</title><meta name="claude:search" content="Protótipo navegável da Maratona do Pipoca com Feijão: o site real com servidor simulado, para percorrer o resgate dos 3 ingressos (Quiz, Chat e Filtros) até a conclusão. Tem um painel para pular etapas."><title hidden>',1)
css='<style>#protoP{position:fixed;left:10px;bottom:10px;z-index:200;max-width:250px;border-radius:12px;background:#111;color:#fff;font:600 12.5px Inter,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5)}#protoP .pt{all:unset;cursor:pointer;display:block;padding:9px 12px}#protoP .pb{padding:0 10px 10px;display:grid;gap:6px}#protoP .pb p{margin:0;opacity:.7;font-weight:500}#protoP .pb button{all:unset;cursor:pointer;padding:7px 10px;border-radius:8px;background:#2a2a2a}#protoP .pb button:hover{background:#3a3a3a}#protoP .pk{background:#ffd24a!important;color:#3a1000}</style>'
s=s.replace('</head>',css+'</head>',1)
open(O,'w').write(s)
PY
ls -la $O | head
