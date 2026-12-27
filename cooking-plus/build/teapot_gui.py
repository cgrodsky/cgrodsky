import os
from PIL import Image, ImageDraw
import guikit as G

HERE=os.path.dirname(os.path.abspath(__file__))
W,H,PX=224,170,6
img=G.canvas(W,H,(28,28,30,255)); d=ImageDraw.Draw(img)
MX=6; G.panel(d,MX,MX,W-2*MX,H-2*MX)
G.draw_text(img,0,11,"Teapot",13,color=G.TEXT_DK,shadow=None,center_w=W)
d.line([(MX+6,28),(W-MX-6,28)],fill=(150,150,150,255)); d.line([(MX+6,29),(W-MX-6,29)],fill=(236,236,236,255))
# close x
xx,xy=W-20,11
for i in range(8):
    d.point((xx+i,xy+i),fill=(96,96,96,255)); d.point((xx+7-i,xy+i),fill=(96,96,96,255))

# ---- small sprites ----
PAL={
 'K':(28,24,20,255),'b':(120,86,54,255),'B':(150,110,72,255),'t':(236,228,210,255),'s':(210,205,195,255),  # teabag
 'g':(60,150,64,255),'G':(96,196,96,255),'v':(40,110,46,255),                                             # mint
 'w':(248,248,250,255),'W':(210,214,222,255),'o':(170,176,186,255),                                       # sugar/mug
 'y':(240,206,70,255),'Y':(252,228,120,255),'p':(236,190,60,255),                                         # lemon
 'r':(214,120,60,255),'e':(176,90,40,255),                                                                # tea liquid
 'f':(255,180,40,255),'F':(255,120,30,255),'h':(255,232,150,255),                                         # flame
 'd':(90,170,240,255),'D':(160,210,250,255),                                                              # water drop
}
DROP=["  d  "," ddd ","dddDd","ddddd"," ddd ","  d  "]
TEABAG=["  ss  ","  s   "," ttt  "," tBt  "," BbB  "," bBb  "," bbb  ","  bb  "]
MINT=["  v   "," vGv  ","vGGGv ","vGGGGv"," vGGv ","vGv g ","  v G ","   gg "]
SUGAR=[" WWWW "," wwwW ","wwwwW ","wwwwW ","wwwwW "," WWWW "]
LEMON=[" pppp ","pYYYYp","pYyYYp","pYYyYp","pYYYYp"," pppp "]
MUG=["       ","WWWWW  ","WwwwWo ","Wwww Wo","WwwwWo ","WWWWW  ","       "]
TEACUP=["  h h  "," h h h ","WWWWW  ","WrrrWo ","Weee Wo","WeeeWo ","WWWWW  "]
FLAME=["  h  "," hFh "," FfF ","hFfFh","hfffh"," hFh "]

def put(spr,x,y):
    G.stamp(img,x,y,spr,PAL,1)

# ---- WATER gauge (vertical) with drop icon on top ----
gx,gy,gw,gh=14,42,10,44
G.stamp(img,gx+2,34,DROP,PAL,1)
d.rectangle([gx-1,gy-1,gx+gw,gy+gh],fill=(20,20,22,255)); d.rectangle([gx,gy,gx+gw-1,gy+gh-1],fill=(60,64,70,255))
frac=0.72; fh=int(gh*frac)
for i in range(fh):
    yy=gy+gh-1-i; c=(70,150,230,255) if i%4 else (120,190,250,255)
    d.line([(gx,yy),(gx+gw-1,yy)],fill=c)

# ---- ingredient slots + labels ----
labels=["BASE","FLAVOR","SWEET","EXTRA"]; sprites=[TEABAG,MINT,SUGAR,LEMON]
xs=[32,56,80,104]
for i,x in enumerate(xs):
    G.slot(d,x,42)
    put(sprites[i], x+6 if i!=1 else x+6, 47)
# labels centered under each 18px slot
for i,x in enumerate(xs):
    G.draw_text(img,x-4,62,labels[i],6,color=G.TEXT_DK,shadow=None,center_w=26)

# ---- arrow to brew ----
G.arrow(d,126,46,w=16,h=12)

# ---- mug -> tea ----
G.slot(d,148,42); put(MUG,152,47)
G.draw_text(img,144,62,"MUG",6,color=G.TEXT_DK,shadow=None,center_w=26)
G.arrow(d,170,46,w=12,h=12)
G.slot(d,188,42); put(TEACUP,192,47)
G.draw_text(img,184,62,"TEA",6,color=G.TEXT_DK,shadow=None,center_w=26)

# ---- heat selector ----
pills=[("LOW",(150,120,70)),("MED",(220,130,40)),("HOT",(230,70,30))]
px=42
sel=1
for i,(lab,col) in enumerate(pills):
    w=30
    on = i==sel
    d.rectangle([px,74,px+w-1,86],fill=(20,20,22,255))
    d.rectangle([px+1,75,px+w-2,85],fill=(col[0],col[1],col[2],255) if on else (70,70,74,255))
    G.draw_text(img,px,77,lab,6,color=(255,255,255,255) if on else (200,200,200,255),shadow=None,center_w=w)
    # flame icon scaled by heat
    px+=w+4
# little flames under the pot showing it's lit
for i,fx in enumerate([150,160,170]):
    put(FLAME,fx,74)

# ---- brew progress ----
G.draw_text(img,188,76,"",6,color=G.TEXT_DK,shadow=None)

# ---- divider before inventory ----
d.line([(MX+6,92),(W-MX-6,92)],fill=(150,150,150,255)); d.line([(MX+6,93),(W-MX-6,93)],fill=(236,236,236,255))
G.draw_text(img,MX+8,96,"Inventory",7,color=G.TEXT_DK,shadow=None)

# ---- inventory grid 9x2 + hotbar ----
cols=9; slotpx=18; gridw=cols*slotpx; ox=(W-gridw)//2
for r in range(2):
    for c in range(cols):
        G.slot(d,ox+c*slotpx,106+r*slotpx)
for c in range(cols):
    G.slot(d,ox+c*slotpx,150)

out=G.finalize(img,PX).convert("RGB")
out.save(os.path.join(HERE,"gui_teapot.png"))
print("teapot GUI:",out.size)
