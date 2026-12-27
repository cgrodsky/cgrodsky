"""Cooking Plus GUI toolkit — Minecraft Bedrock dialog style pixel art.
Draw everything at 'pixel-unit' (pu) resolution, then upscale x PX with NEAREST.
"""
import os
from PIL import Image, ImageDraw, ImageFont

FONT_MONO="/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf"
if not os.path.exists(FONT_MONO):
    FONT_MONO="/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"

# ---- Minecraft GUI palette ----
BLACK=(0,0,0,255)
PANEL=(198,198,198,255); PANEL_HI=(255,255,255,255); PANEL_SH=(85,85,85,255)
SLOT=(139,139,139,255); SLOT_DK=(55,55,55,255); SLOT_HI=(255,255,255,255)
TEXT_DK=(62,62,62,255); TEXT_WH=(255,255,255,255); TEXT_SH=(63,63,63,255)
ARROW=(90,90,90,255); ARROW_DK=(54,54,54,255)

def canvas(w,h,bg=(0,0,0,0)):
    return Image.new("RGBA",(w,h),bg)

# ---- crisp pixel text ----
def pixel_text_img(s, px_h, font_path=FONT_MONO):
    big=px_h*16
    f=ImageFont.truetype(font_path, big)
    bb=f.getbbox(s); w=bb[2]-bb[0]; h=bb[3]-bb[1]
    im=Image.new("L",(w+big,h+big),0); d=ImageDraw.Draw(im)
    d.text((big//2-bb[0], big//2-bb[1]), s, fill=255, font=f)
    im=im.crop(im.getbbox())
    tw=max(1,round(im.width/(big/px_h)))
    sm=im.resize((tw,px_h),Image.BOX).point(lambda v:255 if v>96 else 0)
    return sm  # mode L (0/255)

def draw_text(img, x, y, s, px_h, color=TEXT_WH, shadow=TEXT_SH, font_path=FONT_MONO, center_w=None):
    t=pixel_text_img(s, px_h, font_path)
    if center_w is not None:
        x=x+(center_w-t.width)//2
    def paste(mask,xx,yy,col):
        layer=Image.new("RGBA",img.size,(0,0,0,0))
        solid=Image.new("RGBA",mask.size,col)
        layer.paste(solid,(xx,yy),mask)
        img.alpha_composite(layer)
    if shadow: paste(t, x+1, y+1, shadow)
    paste(t, x, y, color)
    return t.width

# ---- chrome ----
def panel(d, x, y, w, h):
    d.rectangle([x,y,x+w-1,y+h-1], fill=BLACK)                  # outer border
    d.rectangle([x+1,y+1,x+w-2,y+h-2], fill=PANEL)
    d.line([(x+1,y+1),(x+w-2,y+1)], fill=PANEL_HI)             # top hi
    d.line([(x+1,y+1),(x+1,y+h-2)], fill=PANEL_HI)             # left hi
    d.line([(x+1,y+h-2),(x+w-2,y+h-2)], fill=PANEL_SH)         # bottom sh
    d.line([(x+w-2,y+1),(x+w-2,y+h-2)], fill=PANEL_SH)         # right sh

def slot(d, x, y, size=18, bg=SLOT):
    d.rectangle([x,y,x+size-1,y+size-1], fill=SLOT_HI)          # bottom-right light base
    d.rectangle([x,y,x+size-2,y+size-2], fill=SLOT_DK)          # top-left dark
    d.rectangle([x+1,y+1,x+size-2,y+size-2], fill=bg)           # interior

def arrow(d, x, y, w=22, h=16):
    # Minecraft-style progress arrow (hollow look): shaft + head
    cy=y+h//2
    th=h//3
    # outline dark then fill
    # shaft
    d.rectangle([x, cy-th, x+w-h//2, cy+th-1], fill=ARROW)
    # head triangle
    hh=h
    d.polygon([(x+w-h, y),(x+w, cy),(x+w-h, y+h-1)], fill=ARROW)
    # a touch of outline
    d.polygon([(x+w-h, y),(x+w, cy),(x+w-h, y+h-1)], outline=ARROW_DK)
    d.rectangle([x, cy-th, x+w-h//2, cy+th-1], outline=ARROW_DK)

def hbar(d, x, y, w, h, frac, fill_cols, empty=(70,70,70,255), border=(20,20,20,255)):
    d.rectangle([x,y,x+w-1,y+h-1], fill=border)
    d.rectangle([x+1,y+1,x+w-2,y+h-2], fill=empty)
    fw=int((w-2)*max(0,min(1,frac)))
    # gradient fill across fill_cols
    for i in range(fw):
        t=i/max(1,(w-2))
        ci=min(len(fill_cols)-1,int(t*len(fill_cols)))
        d.line([(x+1+i,y+1),(x+1+i,y+h-2)], fill=fill_cols[ci])

# ---- sprite stamping ----
def stamp(img, x, y, rows, pal, sc=1):
    """rows: list of strings; pal: char->(r,g,b,a); space/'.'=skip."""
    px=img.load()
    W,H=img.size
    for ry,row in enumerate(rows):
        for cx,ch in enumerate(row):
            if ch in (' ','.'): continue
            c=pal.get(ch)
            if not c: continue
            for dy in range(sc):
                for dx in range(sc):
                    X=x+cx*sc+dx; Y=y+ry*sc+dy
                    if 0<=X<W and 0<=Y<H: px[X,Y]=c

def finalize(img, PX):
    return img.resize((img.width*PX, img.height*PX), Image.NEAREST)

# ---- shared machine-GUI frame ----
def frame(title, W=200, H=120):
    img=canvas(W,H,(28,28,30,255)); d=ImageDraw.Draw(img)
    MX=6; panel(d, MX, MX, W-2*MX, H-2*MX)
    draw_text(img, 0, 11, title, 13, color=TEXT_DK, shadow=None, center_w=W)
    d.line([(MX+6,28),(W-MX-6,28)], fill=(150,150,150,255))
    d.line([(MX+6,29),(W-MX-6,29)], fill=(236,236,236,255))
    xx,xy=W-20,11
    for i in range(8):
        d.point((xx+i,xy+i),fill=(96,96,96,255)); d.point((xx+i+1,xy+i),fill=(96,96,96,255))
        d.point((xx+7-i,xy+i),fill=(96,96,96,255)); d.point((xx+8-i,xy+i),fill=(96,96,96,255))
    return img, d, MX

def io_slots(img, d, in_sprite, in_pal, out_sprite, out_pal, cp_fn, sy=42):
    slot(d, 22, sy); stamp(img, 27, sy+5, in_sprite, in_pal)
    arrow(d, 46, sy+2, w=20, h=14)
    cp_fn(img, d)
    arrow(d, 128, sy+2, w=20, h=14)
    slot(d, 154, sy); stamp(img, 159, sy+5, out_sprite, out_pal)

def finish(img, d, label, frac, cols, path, PX=8, W=200):
    MX=6
    draw_text(img, MX+8, 92, label, 9, color=TEXT_DK, shadow=None)
    hbar(d, MX+8, 103, W-2*MX-16, 8, frac, cols, empty=(74,70,66,255), border=(26,22,20,255))
    out=finalize(img,PX).convert("RGB"); out.save(path); return out.size
