# Gera os ícones da tela inicial (iOS e Android) e o favicon a partir de UMA imagem quadrada.
# Para trocar o ícone: substitua public/icons/fonte.png (quadrada, de preferência 1024x1024, sem transparência)
# e rode na raiz do repositório:  python3 scripts/icones.py
# A imagem social de compartilhamento (og:image) é outra coisa: continua em public/icone.png.
from PIL import Image
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = os.path.join(ROOT, 'public', 'icons')
src = Image.open(os.path.join(D, 'fonte.png')).convert('RGB')
w, h = src.size; s = min(w, h); src = src.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))
def save(img, n, size): img.resize((size, size), Image.LANCZOS).save(os.path.join(D, n), optimize=True)
save(src, 'apple-touch-icon.png', 180)       # iOS (Safari > Compartilhar > Adicionar à Tela de Início)
save(src, 'icon-192.png', 192)               # Android
save(src, 'icon-512.png', 512)               # Android (tela de abertura e instalação)
save(src, 'favicon-32.png', 32); save(src, 'favicon-48.png', 48)
# "maskable": o Android recorta em círculo/gota; a arte vai para os 80% do centro, com a cor da borda em volta
mk = os.path.join(D, 'fonte-maskable.png')  # 10/12/2026: arte própria para o recorte do Android (sem moldura)
if os.path.exists(mk): save(Image.open(mk).convert('RGB'), 'icon-maskable-512.png', 512)
else:
    bg = src.getpixel((4, 4)); m = Image.new('RGB', (1024, 1024), bg); inner = src.resize((820, 820), Image.LANCZOS); m.paste(inner, (102, 102))
    save(m, 'icon-maskable-512.png', 512)
src.resize((48, 48), Image.LANCZOS).save(os.path.join(ROOT, 'public', 'favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)])
print('ícones gerados em public/icons e public/favicon.ico')
