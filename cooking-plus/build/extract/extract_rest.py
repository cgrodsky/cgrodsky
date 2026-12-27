import numpy as np, os, sys; sys.path.insert(0,".")
import extract_lib as E
from PIL import Image
U="/root/.claude/uploads/ed15b2c2-effa-5f19-86f2-edd17c63320a"
for d in ("tea","teapot","misc"): os.makedirs(f"extracted/{d}",exist_ok=True)

# ---------- tea bags: SAME 2048x512 hotbar layout as the fruit sheet -> reuse its slot grid ----------
im=E.load(f"{U}/9b15b4e9-image.jpg")
fruit_arr=np.array(E.load(f"{U}/593755a3-image.jpg"))
grid=E.row_slots(fruit_arr,9,pad_frac=0.13)
tea_names=["black_tea","green_tea","matcha_tea","chamomile_tea","berry_tea","lavender_tea","mint_tea","chai_tea","citrus_tea"]
tea_items=[]
for nm,bx in zip(tea_names,grid):
    cut=E.extract_chroma(im.crop(bx),neutral_tol=13)   # keep cream bag + colored leaves, drop neutral gray
    ic=E.fit16(cut,16); ic.save(f"extracted/tea/{nm}.png"); tea_items.append(ic)

# ---------- teapot variants + steam frames (boxes on dark bg) ----------
tp=E.load(f"{U}/04d42dcc-image.jpg")
variants={"teapot_cast_iron":((268,150,470,345),46),
          "teapot_copper":((556,150,758,345),82),
          "teapot_ceramic":((846,150,1048,345),82)}
tp_items=[]
for nm,(box,dv) in variants.items():
    cut=E.extract_dark_slot(tp.crop(box),dark_v=dv)
    ic=E.fit16(cut,16); ic.save(f"extracted/teapot/{nm}.png"); tp_items.append(ic)
steam_boxes=[(108,490,310,685),(400,490,602,685),(693,490,895,685),(986,490,1188,685)]
steam_frames=[]
for i,box in enumerate(steam_boxes):
    cut=E.flood_bg(tp.crop(box),tol=22)       # dark kettle on slightly-lighter gray box
    ic=E.fit16(cut,16); ic.save(f"extracted/teapot/kettle_f{i+1}.png"); steam_frames.append(ic)
# animated flipbook: 16x64 (4 frames stacked) + .mcmeta
flip=Image.new("RGBA",(16,64),(0,0,0,0))
for i,fr in enumerate(steam_frames): flip.alpha_composite(fr,(0,i*16))
flip.save("extracted/teapot/teapot_kettle.png")
open("extracted/teapot/teapot_kettle.png.mcmeta","w").write('{"animation":{"frametime":6}}')

# ---------- peeled banana (white bg, 3 items) ----------
pb=E.load(f"{U}/84c9ccbc-image.jpg"); W,H=pb.size
misc_items=[]; misc_names=["strawberry_alt","banana_alt","peeled_banana"]
for i,nm in enumerate(misc_names):
    crop=pb.crop((int(W*i/3)+10,0,int(W*(i+1)/3)-10,H))
    cut=E.flood_bg(crop,tol=60)          # white bg
    ic=E.fit16(cut,16); ic.save(f"extracted/misc/{nm}.png"); misc_items.append(ic)

E.checker(tea_items,tea_names,cols=9).save("extracted/tea_sheet.png")
E.checker(tp_items+steam_frames,list(variants)+[f"kettle_f{i+1}" for i in range(4)],cols=7).save("extracted/teapot_sheet.png")
E.checker(misc_items,misc_names,cols=3).save("extracted/misc_sheet.png")
print("tea:",len(tea_items)," teapot variants:",len(tp_items)," steam:",len(steam_frames)," misc:",len(misc_items))
