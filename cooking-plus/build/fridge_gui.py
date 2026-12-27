import os
from PIL import Image, ImageDraw
import guikit as G

HERE=os.path.dirname(os.path.abspath(__file__))
W,H,PX=224,196,6
img=G.canvas(W,H,(28,28,30,255)); d=ImageDraw.Draw(img)
MX=6; G.panel(d,MX,MX,W-2*MX,H-2*MX)
G.draw_text(img,0,11,"Fridge",13,color=G.TEXT_DK,shadow=None,center_w=W)
d.line([(MX+6,28),(W-MX-6,28)],fill=(150,150,150,255)); d.line([(MX+6,29),(W-MX-6,29)],fill=(236,236,236,255))
xx,xy=W-20,11
for i in range(8):
    d.point((xx+i,xy+i),fill=(96,96,96,255)); d.point((xx+7-i,xy+i),fill=(96,96,96,255))

PAL={
 'w':(244,244,248,255),'W':(214,218,226,255),'o':(170,176,186,255),'k':(40,42,48,255),  # milk/mug/outline
 'c':(224,190,120,255),'C':(200,160,90,255),                                             # carton top / cheese dk
 'r':(214,72,60,255),'R':(176,48,40,255),'l':(96,180,80,255),'s':(120,86,54,255),        # apple/leaf/stem
 'y':(244,214,90,255),'Y':(252,230,130,255),                                             # cheese/soda
 'a':(70,160,230,255),'A':(150,205,250,255),                                             # soda blue
 'p':(236,180,150,255),'P':(210,140,100,255),'f':(250,250,252,255),'b':(150,100,70,255), # cake
 'i':(120,230,255,255),'I':(60,150,210,255),'n':(20,60,90,255),                          # screen cyan / snow
}
SNOW=[" n n n "," nnnnn ","nnInnnn"," nnnnn ","n nInn n"," nnnnn "," n n n "]
MILK=["  cc  "," cccc ","wwwwww","wWwwWw","wwwwww","wWwwWw","wwwwww"," wWWw "]
APPLE=["  s   "," sll  "," rrrr ","rRrrRr","rrrrrr","rRrrRr"," rrrr ","  rr  "]
CHEESE=[" yyyy ","yYyyYy","yyoyyy","yYyyoy","yyyyyy"," CCCC "]
SODA=[" AAA ","aAAAa","aAIAa","aAAAa","aAIAa","aAAAa","aAAAa"," aaa "]
CAKE=["  f   "," fff  ","ffffff","pbpbpp","pppppp","PppppP"," PPPP "]
def put(spr,x,y): G.stamp(img,x,y,spr,PAL,1)

# ---- snowflake + COLD STORAGE label ----
G.stamp(img,MX+8,33,SNOW,PAL,1)
G.draw_text(img,MX+22,34,"COLD STORAGE",8,color=G.TEXT_DK,shadow=None)

# ---- temperature screen (top right) ----
tw,th=66,18; tx,ty=W-MX-8-tw,32
d.rectangle([tx-1,ty-1,tx+tw,ty+th],fill=(16,18,22,255)); d.rectangle([tx,ty,tx+tw-1,ty+th-1],fill=(22,54,78,255))
G.draw_text(img,tx+5,ty+4,"3\u00b0C",11,color=(140,235,255,255),shadow=None)
G.draw_text(img,tx+36,ty+6,"38\u00b0F",8,color=(120,210,245,255),shadow=None)

# ---- cold-storage grid 9x2 (some stocked) ----
cols=9; slotpx=18; gridw=cols*slotpx; ox=(W-gridw)//2
stock={0:MILK,1:APPLE,2:CHEESE,4:SODA,6:CAKE,7:APPLE}
for r in range(2):
    for c in range(cols):
        x=ox+c*slotpx; y=52+r*slotpx; G.slot(d,x,y)
        if r==0 and c in stock: put(stock[c], x+6, y+5)

# ---- divider + inventory ----
d.line([(MX+6,92),(W-MX-6,92)],fill=(150,150,150,255)); d.line([(MX+6,93),(W-MX-6,93)],fill=(236,236,236,255))
G.draw_text(img,MX+8,96,"Inventory",7,color=G.TEXT_DK,shadow=None)
for r in range(3):
    for c in range(cols):
        G.slot(d,ox+c*slotpx,106+r*slotpx)
for c in range(cols):
    G.slot(d,ox+c*slotpx,166)

out=G.finalize(img,PX).convert("RGB"); out.save(os.path.join(HERE,"gui_fridge.png"))
print("fridge GUI:",out.size)
