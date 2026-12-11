#!/usr/bin/env python3
"""Conferência visual das telas principais (11/12/2026, pedido do André depois da crítica).

Tira fotos das telas que o visitante vê e compara com as fotos de referência em tests/telas-base/.
Se uma tela mudou além do limite, mostra qual e grava a imagem da diferença em /tmp/conferir-telas/.

Uso (precisa de Python com Playwright e Pillow, e do Google Chrome):
  python3 scripts/conferir-telas.py              # compara
  python3 scripts/conferir-telas.py --atualizar  # depois de conferir que a mudança é a desejada, grava as novas referências

O servidor é simulado: a página roda como visitante, sem nenhuma chamada a /api (respostas vazias), sem animação.
"""
import asyncio, functools, http.server, os, socketserver, sys, threading
from PIL import Image, ImageChops

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.path.join(RAIZ, 'tests', 'telas-base')
SAIDA = '/tmp/conferir-telas'
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
LIMITE = 0.005  # até 0,5% dos pixels diferentes = igual (diferenças de fonte/antisserrilhado)
SEM_MOV = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}'

TELAS = [
    # nome, largura, altura, página inteira?, ação antes da foto
    ('entrada-celular', 390, 844, True, 'novo'),  # 1ª visita: só marca, título, botão e microtexto
    ('home-celular', 390, 844, True, None),
    ('home-computador', 1366, 860, True, None),
    ('trilha-pergunta1', 390, 844, False, 'trilha'),
    ('janela-assinatura', 390, 844, False, 'planos'),
]

def servidor():
    class Quieto(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quieto, directory=os.path.join(RAIZ, 'public'))
    s = socketserver.TCPServer(('127.0.0.1', 0), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s

async def fotos(porta):
    from playwright.async_api import async_playwright
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        for nome, w, h, inteira, acao in TELAS:
            pg = await b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=1, reduced_motion='reduce', color_scheme='light')
            async def rota(r):
                u = r.request.url
                if '/api/' in u: return await r.fulfill(status=404, content_type='application/json', body='{}')
                if u.startswith(f'http://127.0.0.1:{porta}/'): return await r.continue_()
                return await r.abort()
            await pg.route('**/*', rota)
            # quem já resgatou o 1º ingresso vê a página completa; 'novo' = 1ª visita
            await pg.add_init_script("try{localStorage.clear()}catch(e){}" if acao == 'novo' else "try{localStorage.clear();localStorage.setItem('pcf:resgatou','1')}catch(e){}")
            await pg.goto(f'http://127.0.0.1:{porta}/'); await pg.add_style_tag(content=SEM_MOV); await pg.wait_for_timeout(1200)
            if acao == 'trilha': await pg.click('#hero .hrb'); await pg.wait_for_timeout(500)
            if acao == 'planos': await pg.evaluate("document.querySelector('[data-plano=\"anual\"]').click()"); await pg.wait_for_timeout(500)
            arq = os.path.join(SAIDA, nome + '.png')
            await pg.screenshot(path=arq, full_page=inteira)
            out[nome] = arq
            await pg.close()
        await b.close()
    return out

def compara(a, b):
    A, B = Image.open(a).convert('RGB'), Image.open(b).convert('RGB')
    if A.size != B.size: return 1.0, None, f'tamanho mudou: {B.size} → {A.size}'
    d = ImageChops.difference(A, B).convert('L').point(lambda v: 255 if v > 40 else 0)
    n = sum(1 for v in d.getdata() if v)
    return n / (A.size[0] * A.size[1]), d, ''

def main():
    atualizar = '--atualizar' in sys.argv
    os.makedirs(SAIDA, exist_ok=True); os.makedirs(BASE, exist_ok=True)
    s = servidor()
    try: novas = asyncio.run(fotos(s.server_address[1]))
    finally: s.shutdown()
    falhas = 0
    for nome, arq in novas.items():
        ref = os.path.join(BASE, nome + '.png')
        if atualizar or not os.path.exists(ref):
            Image.open(arq).save(ref, optimize=True); print(f'📸 {nome}: referência gravada'); continue
        frac, d, msg = compara(arq, ref)
        if frac <= LIMITE: print(f'✅ {nome}: igual ({frac:.2%} de diferença)')
        else:
            falhas += 1
            if d: d.save(os.path.join(SAIDA, nome + '-diferenca.png'))
            print(f'❌ {nome}: mudou ({msg or f"{frac:.2%} dos pixels"}) · nova: {arq}')
    if falhas: print(f'\n{falhas} tela(s) mudaram. Se a mudança for a desejada: python3 scripts/conferir-telas.py --atualizar')
    sys.exit(1 if falhas else 0)

if __name__ == '__main__': main()
