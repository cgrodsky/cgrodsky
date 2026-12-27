import os
from PIL import Image, ImageDraw
import guikit as G
OUT="/tmp/claude-0/s/072294912861/scratchpad/cp_work"

# ---- slot sprites ----
P_DOUGH={'d':(224,206,160,255),'e':(200,178,128,255)}
DOUGH=[".ddd.","dddde","deddd","ddedd","dddde",".ddd."]
P_PIZZA={'c':(214,170,92,255),'r':(206,66,52,255),'y':(240,214,120,255),'g':(80,150,70,255)}
PIZZA=[".ccc.","cryrc","cygrc","crygc","cyrrc",".ccc."]
P_FRUIT={'r':(200,60,70,255),'R':(230,90,100,255),'g':(80,160,70,255)}
FRUIT=["..g..",".rRr.","rRRRr","rRRRr",".rRr.","..r.."]
P_SMOO={'w':(236,236,238,255),'p':(220,110,160,255),'P':(200,84,150,255)}
SMOO=[".www.","wpPpw","wPpPw","wpPPw","wWWWw"[0:5],".www."]
P_COIN={'g':(236,200,70,255),'o':(200,160,40,255),'d':(170,130,30,255)}
COIN=[".ggg.","gogog","godog","gogog",".ggg."]
P_SNACK={'r':(210,70,60,255),'y':(240,210,90,255),'w':(240,240,240,255)}
SNACK=["rrrrr","rwyrw","ryrwr","rwrwr","rrrrr"]
P_JUNK={'k':(110,100,92,255),'g':(80,72,66,255),'d':(60,54,50,255)}
JUNK=["kkkkk","kgkgk","kkdkk","kgkgk","kkkkk"]
P_POOF={'s':(220,220,224,160),'S':(240,240,244,110)}
POOF=[".s.s.","s.S.s",".sSs.","s.S.s",".s.s."]
P_DWATER={'g':(150,120,80,255),'b':(120,96,60,255),'m':(90,70,44,255)}
DWATER=[".ggg.","gbgbg","gmbmg","gbgbg","gmbmg",".ggg."]
P_CWATER={'b':(90,160,220,255),'B':(130,190,240,255),'w':(230,240,250,255)}
CWATER=[".bBb.","bBwBb","bBBBb","bBwBb","bBBBb",".bbb."]

# ---- centerpieces ----
def cp_oven(img,d):
    d.rectangle([74,40,124,64],fill=(200,202,208,255))
    d.rectangle([74,40,124,42],fill=(238,240,246,255))
    d.rectangle([74,62,124,64],fill=(150,152,158,255))
    # control strip
    d.rectangle([78,43,120,46],fill=(60,62,68,255))
    d.rectangle([80,44,90,45],fill=(120,230,160,255))          # clock
    for kx in (104,110,116): d.ellipse([kx,43,kx+3,46],fill=(180,182,188,255))
    # handle
    d.rectangle([80,48,118,50],fill=(120,122,128,255))
    # door + window (glow + dish)
    d.rectangle([80,51,118,62],fill=(150,152,158,255))
    d.rectangle([86,52,112,60],fill=(40,30,24,255))
    d.rectangle([88,54,110,59],fill=(240,150,40,255))          # oven glow
    d.ellipse([92,55,106,59],fill=(150,90,40,255))             # dish
    for gx in range(90,110,4): d.line([(gx,58),(gx,59)],fill=(90,54,24,255))

def cp_blender(img,d):
    # lid
    d.rectangle([86,36,116,40],fill=(46,47,53,255))
    d.rectangle([99,34,103,36],fill=(60,62,68,255))            # knob
    # glass jar (taper: wider top)
    d.polygon([(88,54),(90,40),(112,40),(114,54)],fill=(176,210,232,180))
    # liquid swirl
    d.polygon([(90,53),(91,46),(111,46),(112,53)],fill=(200,84,150,255))
    d.rectangle([95,45,107,47],fill=(236,150,202,255))         # swirl top
    # blades
    d.line([(96,52),(106,52)],fill=(210,212,220,255)); d.line([(101,50),(101,53)],fill=(210,212,220,255))
    # base + buttons
    d.rectangle([90,54,112,64],fill=(92,94,100,255))
    d.rectangle([90,54,112,55],fill=(140,142,148,255))
    for i,c in enumerate([(96,206,96,255),(234,204,74,255),(224,84,64,255)]):
        d.rectangle([94+i*5,58,98+i*5,61],fill=c)
    # spout
    d.polygon([(88,41),(85,43),(88,44)],fill=(176,210,232,200))

def cp_vending(img,d):
    d.rectangle([80,36,118,64],fill=(96,110,128,255))          # body (blue-gray)
    d.rectangle([80,36,118,38],fill=(140,154,172,255))
    d.rectangle([80,62,118,64],fill=(60,72,88,255))
    # glass window with snack rows
    d.rectangle([83,40,104,59],fill=(40,48,58,255))
    d.rectangle([84,41,103,58],fill=(70,86,102,180))
    cols=[(230,80,70),(240,210,90),(240,240,240),(120,200,120)]
    for r in range(4):
        for cc in range(3):
            d.rectangle([86+cc*6,42+r*4,90+cc*6,44+r*4],fill=cols[(r+cc)%4]+(255,))
    # keypad + coin slot
    d.rectangle([107,40,115,52],fill=(60,64,72,255))
    for by in (42,46):
        for bx in (108,111,114): d.rectangle([bx,by,bx+1,by+1],fill=(150,152,158,255))
    d.rectangle([108,49,114,50],fill=(220,200,80,255))         # coin slot
    # dispense tray
    d.rectangle([84,59,104,62],fill=(26,30,36,255))

def cp_trash(img,d):
    # open lid (tilted above)
    d.polygon([(86,40),(114,40),(112,36),(88,36)],fill=(110,112,118,255))
    d.rectangle([98,32,104,36],fill=(90,92,98,255))            # lid handle
    # can body
    d.rectangle([88,44,112,64],fill=(130,132,138,255))
    d.rectangle([88,44,112,46],fill=(160,162,168,255))
    for vx in range(92,112,5): d.line([(vx,47),(vx,63)],fill=(104,106,112,255))
    d.rectangle([88,44,90,64],fill=(150,152,158,255))
    # item dropping in
    G.stamp(img, 97, 40, ["kkk","kgk","kkk"], {'k':(96,88,80,255),'g':(70,64,58,255)})
    # motion lines
    for mx in (93,109): d.line([(mx,41),(mx,44)],fill=(180,180,186,255))

def cp_waterfilter(img,d):
    # end caps
    d.rectangle([92,36,108,39],fill=(120,122,128,255))
    d.rectangle([92,61,108,64],fill=(120,122,128,255))
    d.rectangle([98,33,102,36],fill=(100,102,108,255))         # inlet
    d.rectangle([98,64,102,67],fill=(100,102,108,255))         # outlet
    # housing with layers (carbon / sand / gravel)
    d.rectangle([92,39,108,61],fill=(40,42,46,255))            # carbon top
    d.rectangle([93,46,107,52],fill=(214,196,150,255))         # sand
    d.rectangle([93,52,107,60],fill=(58,58,62,255))            # gravel
    # speckle
    for yy in range(40,46):
        for xx in range(94,107,3): d.point((xx,yy),fill=(90,92,96,255))
    # water drips
    for dx in (97,101): d.line([(dx,34),(dx,36)],fill=(110,180,230,255)); d.line([(dx,61),(dx,64)],fill=(110,180,230,255))

MACHINES=[
 ("Oven", DOUGH,P_DOUGH, PIZZA,P_PIZZA, cp_oven, "Baking...", [(255,210,120,255),(240,150,40,255),(200,90,40,255)], "oven_gui.png"),
 ("Blender", FRUIT,P_FRUIT, SMOO,P_SMOO, cp_blender, "Blending...", [(236,150,202,255),(216,110,170,255),(190,80,150,255)], "blender_gui.png"),
 ("Vending Machine", COIN,P_COIN, SNACK,P_SNACK, cp_vending, "Dispensing...", [(130,200,230,255),(90,170,210,255),(70,140,190,255)], "vending_gui.png"),
 ("Trash Can", JUNK,P_JUNK, POOF,P_POOF, cp_trash, "Deleting...", [(200,90,90,255),(170,70,70,255),(130,54,54,255)], "trashcan_gui.png"),
 ("Water Filter", DWATER,P_DWATER, CWATER,P_CWATER, cp_waterfilter, "Filtering...", [(130,200,240,255),(90,160,220,255),(60,130,200,255)], "waterfilter_gui_v2.png"),
]
for title,insp,inpal,outsp,outpal,cp,label,cols,fn in MACHINES:
    img,d,MX=G.frame(title)
    G.io_slots(img,d, insp,inpal, outsp,outpal, cp)
    G.finish(img,d,label,0.6,cols, os.path.join(OUT,fn))
ims=[Image.open(os.path.join(OUT,m[-1])).convert("RGB") for m in MACHINES]
cw=max(i.width for i in ims); ch=sum(i.height for i in ims)+20*(len(ims)+1)
sheet=Image.new("RGB",(cw+40,ch),(60,60,64)); y=20
for i in ims: sheet.paste(i,(20,y)); y+=i.height+20
sheet.save(os.path.join(OUT,"machine_guis_sheet2.png"))
print("built:",[m[-1] for m in MACHINES]); print("sheet2:",sheet.size)
