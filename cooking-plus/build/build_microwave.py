import json, os
from PIL import Image, ImageDraw
import cpmodel as M

HERE=os.path.dirname(os.path.abspath(__file__))
CELL=16; ATW=ATH=64
MATS={"body":(0,0),"top":(1,0),"glass":(2,0),"frame":(3,0),
      "panel":(0,1),"disp":(1,1),"btn":(2,1),"plate":(3,1),
      "food":(0,2),"grid":(1,2),
      "glowA":(2,2),"glowB":(3,2),"glowC":(0,3)}   # interior light levels (pulse)
GLOWSEQ=["glowA","glowB","glowC","glowB","glowA"]

def build_atlas():
    a=Image.new("RGBA",(ATW,ATH),(0,0,0,0)); d=ImageDraw.Draw(a)
    def fill(m,c):
        cx,cy=MATS[m]; d.rectangle([cx*CELL,cy*CELL,cx*CELL+CELL-1,cy*CELL+CELL-1],fill=c)
    fill("body",(232,233,236,255)); fill("top",(208,210,214,255))
    fill("glass",(54,58,66,60))      # tinted glass (clearer) -> render_method blend
    fill("frame",(58,60,66,255)); fill("panel",(48,50,56,255))
    fill("disp",(120,230,160,255)); fill("btn",(96,98,104,255))
    fill("plate",(214,216,222,255)); fill("food",(206,72,60,255))
    fill("grid",(70,74,82,255))
    fill("glowA",(150,140,112,255))   # dim
    fill("glowB",(214,196,150,255))   # mid
    fill("glowC",(255,246,206,255))   # bright
    # body shading edge
    bx,by=MATS["body"]
    for i in range(16): d.point((bx*CELL,by*CELL+i),fill=(200,201,204,255))
    # display segments
    dx,dy=MATS["disp"]; d.line([(dx*CELL+3,dy*CELL+8),(dx*CELL+12,dy*CELL+8)],fill=(60,120,80,255))
    # glass grid (microwave mesh)
    gx,gy=MATS["glass"]
    for gi in range(2,15,3):
        d.line([(gx*CELL+gi,gy*CELL+2),(gx*CELL+gi,gy*CELL+14)],fill=(30,32,38,150))
        d.line([(gx*CELL+2,gy*CELL+gi),(gx*CELL+14,gy*CELL+gi)],fill=(30,32,38,150))
    a.save(os.path.join(HERE,"cp_microwave.png")); return a

def cube(origin,size,mat,fm=None,name="",rot=None,piv=None):
    faces={}; base={f:mat for f in ["north","south","east","west","up","down"]}
    if fm: base.update(fm)
    for f,m in base.items():
        cx,cy=MATS[m]; faces[f]={"uv":[cx*CELL+0.5,cy*CELL+0.5],"uv_size":[CELL-1,CELL-1]}
    c={"origin":origin,"size":size,"faces":faces,"name":name or mat}
    if rot: c["rotation"]=rot
    if piv: c["pivot"]=piv
    return c

PIV=[-1,1.25,-2.5]   # turntable center
def parts(frame):
    ang=[0, frame*72, 0]
    gl=GLOWSEQ[frame]           # interior light level (pulses as it "cooks")
    P=[]
    # shell (cavity open at front-left)
    P.append(cube([-7,0,-2],[14,11,7],"body",{"south":gl},"back"))   # back; front face = lit interior
    P.append(cube([-7,0,-5],[14,1,3],"body",{"up":"grid"},"floor"))
    P.append(cube([-7,10,-5],[14,1,3],"body",{"down":gl},"ceiling"))
    P.append(cube([-7,11,-5],[14,1,10],"top",name="lid"))
    P.append(cube([-7,0,-5],[1.5,11,3],"body",name="leftwall"))
    # control tower (right)
    P.append(cube([3,0,-5],[4,11,10],"body",{"north":"panel"},"rightwall"))
    P.append(cube([3.6,6.5,-5.3],[2.8,2,0.4],"disp",name="display"))
    for r in range(3):
        for cc in range(2):
            P.append(cube([4+cc*1.6,1.5+r*1.4,-5.3],[1.1,1.0,0.3],"btn",name=f"btn{r}{cc}"))
    # turntable + food (food OFF-center so it orbits the pivot = visible spin)
    P.append(cube([-3.5,1,-4],[5,0.5,3],"plate",None,"plate",rot=ang,piv=PIV))
    P.append(cube([-3.6,1.5,-3],[2.2,2.2,2],"food",None,"food",rot=ang,piv=PIV))
    # glass door (front of cavity) -> blend
    P.append(cube([-5.6,0.8,-5.25],[8.7,9.4,0.4],"glass",name="door"))
    P.append(cube([-5.9,0.6,-5.4],[0.5,9.8,0.5],"frame",name="handle"))
    P.append(cube([-5.6,0.4,-5.35],[8.7,0.6,0.3],"frame",name="doorlip"))
    return P

def main():
    atlas=build_atlas()
    frames=[parts(f) for f in range(5)]
    for f in range(5):
        g=M.geo(f"cp_microwave_{f}", frames[f], ATW, ATH, vis_w=2.4, vis_h=2.0, vis_off=(0,0.8,0))
        json.dump(g, open(os.path.join(HERE,f"cp_microwave_{f}.geo.json"),"w"), indent=1)
    bb=M.bbmodel("cp_microwave", frames[0], ATW, ATH, os.path.join(HERE,"cp_microwave.png"))
    json.dump(bb, open(os.path.join(HERE,"cp_microwave.bbmodel"),"w"))
    block={"format_version":"1.21.80","minecraft:block":{
        "description":{"identifier":"cp:microwave","states":{"cp:anim":[0,1,2,3,4]},"menu_category":{"category":"items"}},
        "components":{
            "minecraft:geometry":"geometry.cp_microwave_0",
            "minecraft:material_instances":{"*":{"texture":"cp_microwave","render_method":"blend","face_dimming":True,"ambient_occlusion":True}},
            "minecraft:collision_box":{"origin":[-7,0,-5],"size":[14,12,10]},
            "minecraft:selection_box":{"origin":[-7,0,-5],"size":[14,12,10]},
            "minecraft:destructible_by_mining":{"seconds_to_destroy":0.7}},
        "permutations":[{"condition":f"q.block_state('cp:anim')=={i}","components":{"minecraft:geometry":f"geometry.cp_microwave_{i}"}} for i in range(1,5)]}}
    json.dump(block, open(os.path.join(HERE,"cp_microwave.block.json"),"w"), indent=1)
    def strip_of(skip, outname):
        ims=[]
        for f in range(5):
            M.render(frames[f], atlas.convert("RGBA"), os.path.join(HERE,f"_mf{f}.png"), scale=11, skip_mats=skip)
            ims.append(Image.open(os.path.join(HERE,f"_mf{f}.png")).convert("RGBA"))
        hh=max(i.height for i in ims); tot=sum(i.width for i in ims)+16*(len(ims)+1)
        strip=Image.new("RGBA",(tot,hh+32),(238,240,244,255)); x=16
        for i in ims: strip.paste(i,(x,16),i); x+=i.width+16
        strip.convert("RGB").save(os.path.join(HERE,outname))
    strip_of(None, "preview_microwave_frames.png")
    strip_of(["door","handle","doorlip"], "preview_microwave_interior.png")   # door hidden: verify turntable orbit
    # max height check
    mh=max(c["origin"][1]+c["size"][1] for c in frames[0]); print("microwave max height:",mh,"(<=30 req)")
    print("microwave: 5 geos, bbmodel, block json, preview |", len(frames[0]),"parts")

main()
