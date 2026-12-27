import json, os
from PIL import Image, ImageDraw
import cpmodel as M

HERE=os.path.dirname(os.path.abspath(__file__))
CELL=16; ATW=ATH=64
MATS={"chrome":(0,0),"ctop":(1,0),"slot":(2,0),"toast":(3,0),
      "coil":(0,1),"dmetal":(1,1),"dial":(2,1),"ttop":(3,1)}

def build_atlas():
    a=Image.new("RGBA",(ATW,ATH),(0,0,0,0)); d=ImageDraw.Draw(a)
    def fill(m,c):
        cx,cy=MATS[m]; d.rectangle([cx*CELL,cy*CELL,cx*CELL+CELL-1,cy*CELL+CELL-1],fill=c)
    fill("chrome",(198,202,210,255)); fill("ctop",(216,220,228,255))
    fill("slot",(34,34,38,255)); fill("toast",(190,140,80,255)); fill("ttop",(150,96,44,255))
    fill("coil",(240,120,40,255)); fill("dmetal",(96,98,104,255)); fill("dial",(70,72,78,255))
    # chrome shine stripe
    gx,gy=MATS["chrome"];
    for i in range(16): d.point((gx*CELL+2, gy*CELL+i),fill=(238,240,246,255))
    # toast texture speckle
    tx,ty=MATS["toast"]
    for (ox,oy) in [(3,4),(8,6),(11,9),(5,11),(12,3)]: d.point((tx*CELL+ox,ty*CELL+oy),fill=(150,100,50,255))
    # dial mark
    dx,dy=MATS["dial"]; d.point((dx*CELL+8,dy*CELL+4),fill=(220,220,226,255))
    a.save(os.path.join(HERE,"cp_toaster.png")); return a

def cube(origin,size,mat,fm=None,name="",rot=None,piv=None):
    faces={}; base={f:mat for f in ["north","south","east","west","up","down"]}
    if fm: base.update(fm)
    for f,m in base.items():
        cx,cy=MATS[m]; faces[f]={"uv":[cx*CELL+0.5,cy*CELL+0.5],"uv_size":[CELL-1,CELL-1]}
    c={"origin":origin,"size":size,"faces":faces,"name":name or mat}
    if rot: c["rotation"]=rot
    if piv: c["pivot"]=piv
    return c

def parts(frame):
    P=[]
    P.append(cube([-7,0,-5],[14,7,10],"chrome",{"up":"ctop"},"body"))
    P.append(cube([-7,7,-5],[14,1,10],"ctop",name="top"))
    # two slots
    P.append(cube([-5,7,-3],[4,1,6],"slot",name="slot1"))
    P.append(cube([1,7,-3],[4,1,6],"slot",name="slot2"))
    # coils (orange) just below slot openings
    P.append(cube([-5,6,-3],[4,1,6],"coil",name="coil1"))
    P.append(cube([1,6,-3],[4,1,6],"coil",name="coil2"))
    # toast rising (pop-up)
    ty=1+frame*2
    P.append(cube([-4.5,ty,-2.5],[3,7,5],"toast",{"up":"ttop"},"toast1"))
    P.append(cube([1.5,ty,-2.5],[3,7,5],"toast",{"up":"ttop"},"toast2"))
    # lever (right side) rises a touch with toast
    lev=3+frame  # lever up as toast pops
    P.append(cube([7,lev,0],[1,3,1],"dmetal",name="lever"))
    P.append(cube([7,lev+2,0],[2,1,1],"dmetal",name="lever_knob"))
    # browning dial (front)
    P.append(cube([-6,2,-5],[2,2,1],"dial",name="dial"))
    return P

def main():
    atlas=build_atlas()
    frames=[parts(f) for f in range(5)]
    for f in range(5):
        g=M.geo(f"cp_toaster_{f}", frames[f], ATW, ATH, vis_w=2.2, vis_h=2.2, vis_off=(0,1.0,0))
        json.dump(g, open(os.path.join(HERE,f"cp_toaster_{f}.geo.json"),"w"), indent=1)
    bb=M.bbmodel("cp_toaster", frames[0], ATW, ATH, os.path.join(HERE,"cp_toaster.png"))
    json.dump(bb, open(os.path.join(HERE,"cp_toaster.bbmodel"),"w"))
    block={"format_version":"1.21.80","minecraft:block":{
        "description":{"identifier":"cp:toaster","states":{"cp:anim":[0,1,2,3,4]},"menu_category":{"category":"items"}},
        "components":{
            "minecraft:geometry":"geometry.cp_toaster_0",
            "minecraft:material_instances":{"*":{"texture":"cp_toaster","render_method":"opaque","face_dimming":True,"ambient_occlusion":True}},
            "minecraft:collision_box":{"origin":[-7,0,-5],"size":[14,8,10]},
            "minecraft:selection_box":{"origin":[-7,0,-5],"size":[14,8,10]},
            "minecraft:destructible_by_mining":{"seconds_to_destroy":0.6}},
        "permutations":[{"condition":f"q.block_state('cp:anim')=={i}","components":{"minecraft:geometry":f"geometry.cp_toaster_{i}"}} for i in range(1,5)]}}
    json.dump(block, open(os.path.join(HERE,"cp_toaster.block.json"),"w"), indent=1)
    # preview strip
    ims=[]
    for f in range(5):
        M.render(frames[f], atlas.convert("RGBA"), os.path.join(HERE,f"_tf{f}.png"), scale=11)
        ims.append(Image.open(os.path.join(HERE,f"_tf{f}.png")).convert("RGBA"))
    hh=max(i.height for i in ims); tot=sum(i.width for i in ims)+16*(len(ims)+1)
    strip=Image.new("RGBA",(tot,hh+32),(238,240,244,255)); x=16
    for i in ims: strip.paste(i,(x,16),i); x+=i.width+16
    strip.convert("RGB").save(os.path.join(HERE,"preview_toaster_frames.png"))
    print("toaster: 5 geos, bbmodel, block json, preview |", len(frames[0]),"parts")

main()
