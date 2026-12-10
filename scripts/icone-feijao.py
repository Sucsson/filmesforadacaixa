# Gera a arte do ícone (feijão com contorno creme sobre fundo vermelho) a partir de public/cena/feijao.webp. 10/12/2026.
# Rode na raiz:  python3 scripts/icone-feijao.py && python3 scripts/icones.py
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw, ImageFilter
import math, sys
# 10/12/2026: versão em alta definição (ampliada 4x com super-resolução EDSR a partir de feijao.webp)
_hd = Image.open(ROOT+'/public/cena/feijao-hd.webp').convert('RGBA'); bean = _hd.crop(_hd.split()[-1].getbbox())
def bg(W,H):
    im = Image.new('RGB',(W,H)); d=ImageDraw.Draw(im)
    cx,cy=W/2,H*0.45; R=math.hypot(W,H)/2
    for r in range(int(R),0,-4):
        t=r/R; c=(int(0xd0*(1-t)+0x86*t), int(0x24*(1-t)+0x0b*t), int(0x3a*(1-t)+0x20*t))
        d.ellipse((cx-r,cy-r,cx+r,cy+r),fill=c)
    return im
def star(d,x,y,r,col):
    pts=[]
    for k in range(8):
        a=math.pi/4*k - math.pi/2; rr = r if k%2==0 else r*0.32
        pts.append((x+rr*math.cos(a), y+rr*math.sin(a)))
    d.polygon(pts,fill=col)
def make(W,H,bh,cy=0.52,stars=True):
    im=bg(W,H).convert('RGBA')
    b=bean.resize((int(bean.width*bh/bean.height), bh), Image.LANCZOS)
    x=(W-b.width)//2; y=int(H*cy - bh/2)
    sh=Image.new('RGBA',(W,H),(0,0,0,0)); sd=ImageDraw.Draw(sh)
    sd.ellipse((W/2-b.width*0.42, y+bh-bh*0.05, W/2+b.width*0.42, y+bh+bh*0.05), fill=(40,4,8,150))
    im=Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(bh*0.02)))
    glow=Image.new('RGBA',(W,H),(0,0,0,0)); gd=ImageDraw.Draw(glow)
    gd.ellipse((W/2-bh*0.55, H*cy-bh*0.55, W/2+bh*0.55, H*cy+bh*0.55), fill=(255,176,80,70))
    im=Image.alpha_composite(im, glow.filter(ImageFilter.GaussianBlur(bh*0.12)))
    # contorno creme (efeito adesivo) para o feijão destacar no fundo vermelho
    a=b.split()[-1]; t=max(2,int(bh*0.009))
    ab=a.point(lambda v: 255 if v>60 else 0)
    halo=ab.filter(ImageFilter.MaxFilter(t*2+1)).filter(ImageFilter.MaxFilter(t*2+1)).filter(ImageFilter.GaussianBlur(1.2))
    st=Image.new('RGBA',b.size,(255,243,214,0)); st.putalpha(halo)
    im.alpha_composite(st,(x,y))
    im.alpha_composite(b,(x,y))
    if stars:
        d=ImageDraw.Draw(im); g=(255,215,106,255)
        for fx,fy,fr in [(0.2,0.22,0.035),(0.8,0.18,0.028),(0.84,0.62,0.03),(0.16,0.7,0.024),(0.7,0.08,0.018)]:
            star(d,W*fx,H*fy,W*fr,g)
    return im.convert('RGB')
make(1024,1024,900,cy=0.51).save(ROOT+'/public/icons/fonte.png')
make(1024,1024,800).save(ROOT+'/public/icone.png')
make(1200,1200,820).save(ROOT+'/public/compartilhar.jpg',quality=90)
print('ok')
# maskable (Android recorta em círculo): fundo inteiro em gradiente, feijão dentro dos 80% do centro
make(1024,1024,700,cy=0.5).save(ROOT+'/public/icons/fonte-maskable.png')
