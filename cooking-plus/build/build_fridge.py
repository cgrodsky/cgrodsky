import json, os
from PIL import Image, ImageDraw
import cpmodel as M

HERE=os.path.dirname(os.path.abspath(__file__))
CELL=16; ATW=ATH=64
MATS={"steel":(1,0),"steel_d":(0,0),"steel_hl":(2,0),"door":(3,0),
      "door_edge":(0,1),"handle":(1,1),"interior":(2,1),"back":(3,1),
      "shelf":(0,2),"screen":(1,2),"milk":(2,2),"milk_top":(3,2),
      "apple":(0,3),"seal":(1,3)}

def build_atlas():
    a=Image.new("RGBA",(ATW,ATH),(0,0,0,0)); d=ImageDraw.Draw(a)
    def fill(m,c):
        cx,cy=MATS[m]; d.rectangle([cx*CELL,cy*CELL,cx*CELL+CELL-1,cy*CELL+CELL-1],fill=c)
    fill("steel",(196,200,208,255)); fill("steel_d",(150,155,165,255)); fill("steel_hl",(226,230,238,255))
    fill("door",(210,214,222,255)); fill("door_edge",(168,173,183,255)); fill("handle",(58,61,68,255))
    fill("interior",(228,233,240,255)); fill("back",(206,213,223,255)); fill("shelf",(185,205,225,255))
    fill("screen",(32,110,190,255)); fill("milk",(242,242,246,255)); fill("milk_top",(222,190,120,255))
    fill("apple",(212,72,60,255)); fill("seal",(38,40,46,255))
    # brushed-steel vertical sheen on door + body
    for m in ("steel","door"):
        cx,cy=MATS[m]
        for ox in (3,7,11):
            for oy in range(16): d.point((cx*CELL+ox,cy*CELL+oy),fill=(230,234,240,120))
    # screen: fake cyan digits "3°"
    sx,sy=MATS["screen"]
    for (ox,oy) in [(3,6),(3,7),(3,8),(4,6),(4,8),(5,6),(5,7),(5,8),(9,5),(10,5),(9,6),(10,6)]:
        d.point((sx*CELL+ox,sy*CELL+oy),fill=(120,230,255,255))
    a.save(os.path.join(HERE,"cp_fridge.png")); return a

def cube(origin,size,mat,fm=None,name="",rot=None,piv=None):
    faces={}; base={f:mat for f in ["north","south","east","west","up","down"]}
    if fm: base.update(fm)
    for f,m in base.items():
        cx,cy=MATS[m]; faces[f]={"uv":[cx*CELL+0.5,cy*CELL+0.5],"uv_size":[CELL-1,CELL-1]}
    c={"origin":origin,"size":size,"faces":faces,"name":name or mat}
    if rot is not None: c["rotation"]=rot
    if piv is not None: c["pivot"]=piv
    return c

HINGE=[-6,14,6]            # front-left vertical edge
ANGLES=[0,-28,-56,-80,-96] # closed -> open

def parts(frame):
    ang=ANGLES[frame]; P=[]
    # ---- cabinet shell (open at the front) ----
    P.append(cube([-6,0,-6],[12,28,2],"back",{"south":"interior"},"backwall"))   # interior-facing side bright
    P.append(cube([-6,0,-4],[2,28,10],"steel",{"east":"interior"},"leftwall"))
    P.append(cube([4,0,-4],[2,28,10],"steel",{"west":"interior"},"rightwall"))
    P.append(cube([-6,26,-4],[12,2,10],"steel",{"down":"interior"},"top"))
    P.append(cube([-6,0,-4],[12,2,10],"steel",{"up":"interior"},"bottom"))
    P.append(cube([-4,13,-4],[10,1,10],"steel_d",{"up":"interior","down":"interior"},"midshelf"))  # freezer/fridge divider
    # ---- interior contents (visible when open) ----
    P.append(cube([-4,2,-3],[4,1,8],"shelf",name="shelf_lo"))
    P.append(cube([-4,20,-3],[4,1,8],"shelf",name="shelf_hi"))
    P.append(cube([-4,2,-3],[3,7,3],"milk",{"up":"milk_top"},"milk"))
    P.append(cube([1,2,-2],[2,2,2],"apple",name="apple"))
    # ---- door + handle + screen (rotate together around the hinge) ----
    P.append(cube([-6,0,5],[12,28,1.5],"door",{"west":"door_edge","east":"door_edge"},"door",rot=[0,ang,0],piv=HINGE))
    P.append(cube([2.5,7,6.3],[1,14,1],"handle",name="handle",rot=[0,ang,0],piv=HINGE))
    P.append(cube([-3,15,6.4],[7,5,0.6],"screen",name="screen",rot=[0,ang,0],piv=HINGE))
    return P

def main():
    atlas=build_atlas()
    frames=[parts(f) for f in range(5)]
    for f in range(5):
        g=M.geo(f"cp_fridge_{f}", frames[f], ATW, ATH, vis_w=0.9, vis_h=0.9, vis_off=(0,0,0))
        json.dump(g, open(os.path.join(HERE,f"cp_fridge_{f}.geo.json"),"w"), indent=1)
    bb=M.bbmodel("cp_fridge", frames[0], ATW, ATH, os.path.join(HERE,"cp_fridge.png"))
    json.dump(bb, open(os.path.join(HERE,"cp_fridge.bbmodel"),"w"))
    block={"format_version":"1.21.80","minecraft:block":{
        "description":{"identifier":"cp:fridge","states":{"cp:anim":[0,1,2,3,4]},"menu_category":{"category":"items"}},
        "components":{
            "minecraft:geometry":"geometry.cp_fridge_0",
            "minecraft:material_instances":{"*":{"texture":"cp_fridge","render_method":"opaque","face_dimming":True,"ambient_occlusion":True}},
            "minecraft:collision_box":{"origin":[-6,0,-6],"size":[12,16,12]},
            "minecraft:selection_box":{"origin":[-6,0,-6],"size":[12,16,12]},
            "minecraft:destructible_by_mining":{"seconds_to_destroy":1.2}},
        "permutations":[{"condition":f"q.block_state('cp:anim')=={i}","components":{"minecraft:geometry":f"geometry.cp_fridge_{i}"}} for i in range(1,5)]}}
    json.dump(block, open(os.path.join(HERE,"cp_fridge.block.json"),"w"), indent=1)
    ims=[]
    for f in range(5):
        M.render(frames[f], atlas.convert("RGBA"), os.path.join(HERE,f"_fr{f}.png"), scale=11)
        ims.append(Image.open(os.path.join(HERE,f"_fr{f}.png")).convert("RGBA"))
    hh=max(i.height for i in ims); tot=sum(i.width for i in ims)+16*(len(ims)+1)
    strip=Image.new("RGBA",(tot,hh+16),(238,240,244,255)); x=16
    for i in ims: strip.paste(i,(x,8),i); x+=i.width+16
    strip.convert("RGB").save(os.path.join(HERE,"preview_fridge_frames.png"))
    mh=max(c["origin"][1]+c["size"][1] for c in frames[0]); print("fridge max height:",mh,"(<=30 req) | 5 geos, bbmodel, block, preview")

main()
