import json, os
from PIL import Image, ImageDraw
import cpmodel as M

HERE=os.path.dirname(os.path.abspath(__file__))
CELL=16; ATW=ATH=64
MATS={"iron_d":(0,0),"iron":(1,0),"iron_l":(2,0),"iron_hl":(3,0),
      "lid":(0,1),"knob":(1,1),"spout":(2,1),"steamA":(3,1),"steamB":(0,2)}

def build_atlas():
    a=Image.new("RGBA",(ATW,ATH),(0,0,0,0)); d=ImageDraw.Draw(a)
    def fill(m,c):
        cx,cy=MATS[m]; d.rectangle([cx*CELL,cy*CELL,cx*CELL+CELL-1,cy*CELL+CELL-1],fill=c)
    fill("iron_d",(40,42,48,255)); fill("iron",(60,63,71,255)); fill("iron_l",(92,96,106,255)); fill("iron_hl",(128,133,145,255))
    fill("lid",(52,55,63,255)); fill("knob",(76,79,89,255)); fill("spout",(58,61,69,255))
    fill("steamA",(238,240,246,110)); fill("steamB",(240,242,248,165))
    # cast-iron speckle + sheen
    ix,iy=MATS["iron"]
    for (ox,oy) in [(3,4),(9,6),(12,10),(5,12),(7,8)]: d.point((ix*CELL+ox,iy*CELL+oy),fill=(80,84,94,255))
    for oy in range(16): d.point((ix*CELL+2,iy*CELL+oy),fill=(104,108,120,255))   # sheen stripe
    a.save(os.path.join(HERE,"cp_teapot.png")); return a

def cube(origin,size,mat,fm=None,name="",rot=None,piv=None):
    faces={}; base={f:mat for f in ["north","south","east","west","up","down"]}
    if fm: base.update(fm)
    for f,m in base.items():
        cx,cy=MATS[m]; faces[f]={"uv":[cx*CELL+0.5,cy*CELL+0.5],"uv_size":[CELL-1,CELL-1]}
    c={"origin":origin,"size":size,"faces":faces,"name":name or mat}
    if rot: c["rotation"]=rot
    if piv: c["pivot"]=piv
    return c

# steam puffs rising from the spout tip (~x -9, y 6), per frame
STEAM={
 0: [],
 1: [([-9.7,7.0,-0.8],[1.6,1.6,1.6],"steamB")],
 2: [([-9.6,7.0,-0.8],[1.6,1.6,1.6],"steamA"),([-9.2,9.4,-0.8],[1.8,1.8,1.8],"steamB")],
 3: [([-9.2,9.2,-0.8],[1.8,1.8,1.8],"steamA"),([-8.6,11.6,-0.8],[2.0,2.0,2.0],"steamB")],
 4: [([-8.6,11.4,-0.8],[2.0,2.0,2.0],"steamA"),([-8.0,13.8,-0.8],[1.6,1.6,1.6],"steamA")],
}
def parts(frame):
    P=[]
    # body (rounded via stacked boxes)
    P.append(cube([-5,0,-5],[10,2,10],"iron_d",{"up":"iron"},"base"))
    P.append(cube([-6,2,-6],[12,5,12],"iron",name="body"))
    P.append(cube([-5,7,-5],[10,1,10],"iron",name="shoulder"))
    P.append(cube([-4,8,-4],[8,1,8],"iron_l",name="rim"))
    # lid + knob
    P.append(cube([-4,9,-4],[8,1,8],"lid",name="lid"))
    P.append(cube([-2.5,10,-2.5],[5,1,5],"lid",name="dome"))
    P.append(cube([-1,11,-1],[2,1.5,2],"knob",name="knob"))
    # spout (curves up to the left)
    P.append(cube([-7,3,-1],[2,3,2],"spout",name="spout1"))
    P.append(cube([-8.5,5,-1],[2,2,2],"spout",name="spout2"))
    P.append(cube([-9.7,6.4,-0.7],[1.6,1.6,1.6],"spout",name="spout_tip"))
    # bail handle arching over the top
    P.append(cube([3.4,8,-0.5],[1,5,1],"iron_l",name="h_right"))
    P.append(cube([-4.4,8,-0.5],[1,5,1],"iron_l",name="h_left"))
    P.append(cube([-4.4,12.5,-0.5],[8.8,1,1],"iron_l",name="h_top"))
    # steam (frame-dependent)
    for i,(o,s,m) in enumerate(STEAM[frame]):
        P.append(cube(o,s,m,name=f"steam{i}"))
    return P

def main():
    atlas=build_atlas()
    frames=[parts(f) for f in range(5)]
    for f in range(5):
        g=M.geo(f"cp_teapot_{f}", frames[f], ATW, ATH, vis_w=1.6, vis_h=1.8, vis_off=(0,0.8,0))
        json.dump(g, open(os.path.join(HERE,f"cp_teapot_{f}.geo.json"),"w"), indent=1)
    bb=M.bbmodel("cp_teapot", frames[0], ATW, ATH, os.path.join(HERE,"cp_teapot.png"))
    json.dump(bb, open(os.path.join(HERE,"cp_teapot.bbmodel"),"w"))
    block={"format_version":"1.21.80","minecraft:block":{
        "description":{"identifier":"cp:teapot","states":{"cp:anim":[0,1,2,3,4]},"menu_category":{"category":"items"}},
        "components":{
            "minecraft:geometry":"geometry.cp_teapot_0",
            "minecraft:material_instances":{"*":{"texture":"cp_teapot","render_method":"blend","face_dimming":True,"ambient_occlusion":True}},
            "minecraft:collision_box":{"origin":[-6,0,-6],"size":[12,13,12]},
            "minecraft:selection_box":{"origin":[-6,0,-6],"size":[12,14,12]},
            "minecraft:destructible_by_mining":{"seconds_to_destroy":0.8}},
        "permutations":[{"condition":f"q.block_state('cp:anim')=={i}","components":{"minecraft:geometry":f"geometry.cp_teapot_{i}"}} for i in range(1,5)]}}
    json.dump(block, open(os.path.join(HERE,"cp_teapot.block.json"),"w"), indent=1)
    # iso preview strip
    ims=[]
    for f in range(5):
        M.render(frames[f], atlas.convert("RGBA"), os.path.join(HERE,f"_tp{f}.png"), scale=12)
        ims.append(Image.open(os.path.join(HERE,f"_tp{f}.png")).convert("RGBA"))
    hh=max(i.height for i in ims); tot=sum(i.width for i in ims)+16*(len(ims)+1)
    strip=Image.new("RGBA",(tot,hh+16),(238,240,244,255)); x=16
    for i in ims: strip.paste(i,(x,8),i); x+=i.width+16
    strip.convert("RGB").save(os.path.join(HERE,"preview_teapot_frames.png"))
    mh=max(c["origin"][1]+c["size"][1] for c in frames[4]); print("teapot max height (incl steam):",mh,"(<=30 req)")
    print("teapot: 5 geos, bbmodel, block json, preview |", len(frames[0]),"parts base")

main()
