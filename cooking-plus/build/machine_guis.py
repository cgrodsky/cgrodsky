import os
from PIL import Image, ImageDraw
import guikit as G

PX=8; W,H=200,120
OUT="/tmp/claude-0/s/072294912861/scratchpad/cp_work"

# ---------- shared small sprites ----------
P_BREAD={'t':(196,160,96,255),'T':(230,202,142,255)}
BREAD=[".ttttt.","tTTTTTt","tTTTTTt","tTTTTTt","tTTTTTt","tTTTTTt",".ttttt."]
P_TOAST={'t':(150,96,40,255),'T':(198,150,86,255),'b':(90,54,24,255)}
TOAST=[".ttttt.","tTTTTTt","tTTTbTt","tTTTTTt","tTbTTTt","tTTTTTt",".ttttt."]
P_CORN={'y':(236,206,70,255),'o':(210,170,40,255)}
CORN=["y.y.y","oyoyo",".y.y.","oyoyo","y.y.y"]
P_POP={'w':(248,246,232,255),'y':(240,214,120,255)}
POP=[".w.w.","wwyww","wywyw","wwwww",".w.w."]
P_BEAN={'b':(84,48,24,255),'B':(120,74,38,255),'s':(40,22,10,255)}
BEAN=[".bb..","bBsBb",".bBb.","..bb.","bb..b"]
P_MUG={'w':(238,238,240,255),'W':(210,210,214,255),'c':(96,56,28,255),'C':(70,40,18,255)}
MUG=[".cccc.","wCCCCw","wcccCw","wCCCCw","wWWWWw",".wwww."]

# ---------- centerpieces ----------
def cp_toaster(img,d):
    # chrome body
    d.rectangle([76,48,122,62],fill=(196,200,208,255))
    d.rectangle([76,48,122,50],fill=(238,240,246,255))         # top shine
    d.rectangle([76,60,122,62],fill=(150,154,162,255))         # base shadow
    d.rectangle([76,48,78,62],fill=(230,232,238,255))          # left shine
    # two toast slots on top
    for sx in (84,104):
        d.rectangle([sx,42,sx+12,49],fill=(40,40,44,255))      # slot
        for cy in range(44,49,2): d.line([(sx+1,cy),(sx+11,cy)],fill=(230,120,40,255))  # coils glow
    # toast popping up
    G.stamp(img, 85, 34, TOAST, P_TOAST)
    G.stamp(img, 105, 36, TOAST, P_TOAST)
    # browning dial + lever
    d.ellipse([112,52,118,58],fill=(70,72,78,255)); d.point((115,54),fill=(236,236,236,255))
    d.rectangle([122,50,125,53],fill=(90,92,98,255))           # lever knob
    d.rectangle([123,53,124,60],fill=(150,154,162,255))

def cp_microwave(img,d):
    d.rectangle([72,38,126,64],fill=(206,208,214,255))         # body
    d.rectangle([72,38,126,40],fill=(240,242,246,255))
    d.rectangle([72,62,126,64],fill=(150,152,158,255))
    # door window (left)
    d.rectangle([75,41,106,61],fill=(30,32,36,255))
    d.rectangle([77,43,104,59],fill=(74,66,40,255))            # lit interior tint (warm)
    # interior glow
    d.rectangle([80,46,101,57],fill=(236,206,120,255))
    # plate + food (spinning)
    d.ellipse([84,52,100,58],fill=(228,228,232,255))           # plate
    d.ellipse([88,51,96,56],fill=(210,150,90,255))             # food
    # grid on glass
    for gx in range(78,104,5): d.line([(gx,43),(gx,59)],fill=(44,48,52,120))
    for gy in range(45,59,5): d.line([(77,gy),(103,gy)],fill=(44,48,52,120))
    # control panel (right)
    d.rectangle([109,41,123,61],fill=(70,72,78,255))
    d.rectangle([111,43,121,47],fill=(40,70,60,255))           # display
    d.rectangle([112,44,118,46],fill=(120,230,160,255))        # time
    for by in (50,54,58):
        for bx in (112,116,120): d.rectangle([bx,by,bx+2,by+2],fill=(150,152,158,255))
    d.rectangle([107,44,109,58],fill=(150,152,158,255))        # handle

def cp_coffee(img,d):
    # machine body
    d.rectangle([80,36,118,58],fill=(58,60,66,255))
    d.rectangle([80,36,118,38],fill=(96,98,104,255))
    # water/bean tank on top
    d.rectangle([84,32,100,38],fill=(150,186,214,180))
    d.rectangle([100,32,114,38],fill=(70,50,34,255))           # bean hopper
    # group head
    d.rectangle([92,46,106,50],fill=(150,152,158,255))
    d.rectangle([97,50,101,54],fill=(60,62,68,255))            # spout
    # coffee stream
    d.line([(99,54),(99,60)],fill=(96,56,28,255))
    # cup + tray
    d.rectangle([84,60,114,62],fill=(120,122,128,255))         # tray
    d.rectangle([92,55,106,61],fill=(236,236,240,255))         # cup
    d.rectangle([94,57,104,61],fill=(96,56,28,255))            # coffee fill
    d.rectangle([106,56,108,59],fill=(236,236,240,255))        # handle
    # buttons
    for i,c in enumerate([(120,220,120,255),(230,200,70,255)]):
        d.rectangle([82+i*4,42,84+i*4,44],fill=c)
    # steam
    P_SM={'s':(210,210,212,170),'S':(234,234,236,120)}
    G.stamp(img, 95, 26, ["S.s","s.S",".s.","S.."], P_SM)
    G.stamp(img, 101, 24, [".s","s.",".s","s."], P_SM)

MACHINES=[
 ("Toaster", BREAD,P_BREAD, TOAST,P_TOAST, cp_toaster, "Toasting...", [(255,210,120,255),(240,150,40,255),(180,90,30,255)], "toaster_gui.png"),
 ("Microwave", CORN,P_CORN, POP,P_POP, cp_microwave, "Heating...", [(255,236,120,255),(255,200,60,255),(240,160,40,255)], "microwave_gui.png"),
 ("Coffee Machine", BEAN,P_BEAN, MUG,P_MUG, cp_coffee, "Brewing...", [(150,96,50,255),(110,66,34,255),(80,46,22,255)], "coffee_gui.png"),
]
sizes=[]
for title,insp,inpal,outsp,outpal,cp,label,cols,fn in MACHINES:
    img,d,MX=G.frame(title)
    G.io_slots(img,d, insp,inpal, outsp,outpal, cp)
    sz=G.finish(img,d,label,0.6,cols, os.path.join(OUT,fn))
    sizes.append((fn,sz))
# contact sheet
ims=[Image.open(os.path.join(OUT,fn)).convert("RGB") for fn,_ in sizes]
cw=max(i.width for i in ims); ch=sum(i.height for i in ims)+20*(len(ims)+1)
sheet=Image.new("RGB",(cw+40,ch),(60,60,64)); y=20
for i in ims: sheet.paste(i,(20,y)); y+=i.height+20
sheet.save(os.path.join(OUT,"machine_guis_sheet.png"))
print("built:",[fn for fn,_ in sizes]); print("sheet:",sheet.size)
