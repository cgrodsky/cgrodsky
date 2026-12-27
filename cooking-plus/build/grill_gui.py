import os
from PIL import Image, ImageDraw
import guikit as G

PX=8
W,H=200,120
img=G.canvas(W,H,(28,28,30,255))
d=ImageDraw.Draw(img)

MX=6
G.panel(d, MX, MX, W-2*MX, H-2*MX)

# title + divider + close
G.draw_text(img, 0, 11, "Grill", 13, color=G.TEXT_DK, shadow=None, center_w=W)
d.line([(MX+6,28),(W-MX-6,28)], fill=(150,150,150,255))
d.line([(MX+6,29),(W-MX-6,29)], fill=(236,236,236,255))
# crisp X
xx,xy=W-20,11
for i in range(8):
    d.point((xx+i,xy+i), fill=(96,96,96,255)); d.point((xx+i+1,xy+i), fill=(96,96,96,255))
    d.point((xx+7-i,xy+i), fill=(96,96,96,255)); d.point((xx+8-i,xy+i), fill=(96,96,96,255))

# ---- palettes / sprites ----
PAL_FLAME={'w':(255,248,214,255),'y':(255,214,80,255),'o':(255,142,30,255),'r':(216,56,42,255)}
FLAME=["..y..",".yy..",".ywo.","yowo.","owro."," owwo",".oro.",".ooo.","..o.."]
PAL_RAW={'D':(120,52,52,255),'r':(200,98,98,255),'p':(216,130,130,255),'f':(230,208,188,255)}
RAW=[".DDDDDD.","DrprprpD","DprprprD","DrpfprpD","DprprprD","DrprprpD",".DDDDDD."]
PAL_COOK={'D':(58,32,16,255),'B':(132,80,42,255),'b':(160,104,56,255),'m':(44,24,12,255)}
COOK=[".DDDDDD.","DBbmBbBD","DbBbmBbD","DBmBbmBD","DbBbmBbD","DBbmBbBD",".DDDDDD."]
# bigger steak for centerpiece
PAL_ST={'D':(70,40,20,255),'B':(140,86,46,255),'b':(176,116,66,255),'m':(52,28,14,255),'f':(228,210,184,255)}
BIGSTEAK=[
 "..DDDDDDDD..",
 ".DBbBbBbBbD.",
 "DBbmBmBmBbD",
 "DbBbBbBbBbD",
 "DBmBmBmBmBD",
 "DbBbBbBbBbD",
 ".DBbBbBbfD.",
 "..DDDDDDDD..",
]
PAL_SMOKE={'s':(210,210,212,180),'S':(234,234,236,130)}
SMOKE1=["..S.",".s..","S.s.",".s..","..S."]
SMOKE2=[".s.","S.s",".s.","s..",".S."]
PAL_COAL={'k':(34,34,34,255),'g':(72,72,72,255),'o':(255,132,32,255),'r':(220,72,42,255)}
COAL=[".kgk.","kokrk","krokk",".kkk."]

# ---- input + fuel ----
sx_in=22; sy=42
G.slot(d, sx_in, sy)
G.stamp(img, sx_in+5, sy+5, RAW, PAL_RAW)
G.slot(d, sx_in, sy+24, size=16)
G.stamp(img, sx_in+5, sy+28, COAL, PAL_COAL)
G.stamp(img, sx_in+19, sy+25, FLAME, PAL_FLAME)   # fuel flame
G.arrow(d, sx_in+22, sy+2, w=20, h=14)

# ---- GRILL centerpiece ----
cx0,cy0,cx1,cy1=74,42,126,60
# soft heat glow (alpha layer)
glow=G.canvas(W,H,(0,0,0,0)); gd=ImageDraw.Draw(glow)
gd.ellipse([cx0-6,cy0-10,cx1+6,cy1+10], fill=(255,120,30,45))
gd.ellipse([cx0+2,cy0-4,cx1-2,cy1+6], fill=(255,150,40,55))
img.alpha_composite(glow)
# body (metal)
d.rectangle([cx0,cy0,cx1,cy1], fill=(52,52,58,255))
d.rectangle([cx0,cy0,cx1,cy0+2], fill=(104,104,112,255))   # top rim
d.rectangle([cx0,cy1-2,cx1,cy1], fill=(26,26,30,255))      # base shadow
d.rectangle([cx0,cy0,cx0+1,cy1], fill=(30,30,34,255))      # left edge
d.rectangle([cx1-1,cy0,cx1,cy1], fill=(30,30,34,255))      # right edge
# side handles
d.rectangle([cx0-4,cy0+6,cx0-1,cy0+9], fill=(40,40,44,255))
d.rectangle([cx1+1,cy0+6,cx1+4,cy0+9], fill=(40,40,44,255))
# legs
for lx in (cx0+6, cx1-6):
    d.line([(lx,cy1),(lx-2,cy1+9)], fill=(34,34,38,255))
    d.line([(lx+1,cy1),(lx-1,cy1+9)], fill=(34,34,38,255))
# flames inside
for fx in range(cx0+5, cx1-6, 11):
    G.stamp(img, fx, cy0+1, FLAME, PAL_FLAME)
# grate bars over flames (flames peek through)
for gy in range(cy0+4, cy0+15, 3):
    d.line([(cx0+3,gy),(cx1-3,gy)], fill=(126,126,132,255))
    d.line([(cx0+3,gy+1),(cx1-3,gy+1)], fill=(60,60,64,255))
# steak on grates
G.stamp(img, cx0+20, cy0+3, BIGSTEAK, PAL_ST)
# smoke
G.stamp(img, cx0+16, cy0-11, SMOKE1, PAL_SMOKE)
G.stamp(img, cx0+30, cy0-13, SMOKE2, PAL_SMOKE)
G.stamp(img, cx0+40, cy0-9, SMOKE1, PAL_SMOKE)

# ---- output ----
G.arrow(d, 128, sy+2, w=20, h=14)
sx_out=154
G.slot(d, sx_out, sy)
G.stamp(img, sx_out+5, sy+5, COOK, PAL_COOK)

# ---- progress label + heat bar ----
G.draw_text(img, MX+8, 92, "Grilling...", 9, color=G.TEXT_DK, shadow=None)
HEAT=[(255,226,84,255),(255,152,32,255),(232,72,42,255)]
bx,by,bw,bh=MX+8,103,W-2*MX-16,8
G.hbar(d, bx,by,bw,bh, 0.58, HEAT, empty=(74,70,66,255), border=(26,22,20,255))
fw=int((bw-2)*0.58)
G.stamp(img, bx+fw-2, by-5, FLAME, PAL_FLAME)

out=G.finalize(img, PX).convert("RGB")
op="/tmp/claude-0/s/072294912861/scratchpad/cp_work/grill_gui.png"
out.save(op); print("saved",op,out.size)
