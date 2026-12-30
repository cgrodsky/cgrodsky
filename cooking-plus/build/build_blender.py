import json, os, math
from PIL import Image, ImageDraw
import cpmodel as M

HERE=os.path.dirname(os.path.abspath(__file__))
CELL=16; ATW=ATH=64
MATS={"metal":(0,0),"dmetal":(1,0),"glass":(2,0),"liquid0":(3,0),
      "lid":(0,1),"blade":(1,1),"panel":(2,1),"accent":(3,1),
      "knob":(0,2),"spout":(1,2),"liquid1":(2,2),"liquid2":(3,2),"swirl":(0,3)}

def build_atlas():
    a=Image.new("RGBA",(ATW,ATH),(0,0,0,0)); d=ImageDraw.Draw(a)
    def fill(m,c):
        cx,cy=MATS[m]; d.rectangle([cx*CELL,cy*CELL,cx*CELL+CELL-1,cy*CELL+CELL-1],fill=c)
    fill("metal",(178,180,186,255)); fill("dmetal",(92,94,100,255))
    fill("liquid0",(202,84,150,255)); fill("liquid1",(178,72,172,255)); fill("liquid2",(150,82,200,255))
    fill("swirl",(236,150,202,255))
    fill("lid",(46,47,53,255))
    fill("blade",(214,216,224,255)); fill("accent",(120,124,132,255))
    fill("knob",(62,64,70,255)); fill("spout",(152,154,160,255))
    # glass: translucent light blue + diagonal highlight
    gx,gy=MATS["glass"]; d.rectangle([gx*CELL,gy*CELL,gx*CELL+15,gy*CELL+15],fill=(176,210,232,96))
    for i in range(16): d.point((gx*CELL+i, gy*CELL+i//2), fill=(244,250,255,150))
    for i in range(16): d.point((gx*CELL+i, gy*CELL+15-(i//3)), fill=(150,186,214,120))
    # control panel
    px,py=MATS["panel"]; bx,by=px*CELL,py*CELL
    d.rectangle([bx,by,bx+15,by+15],fill=(74,76,82,255))
    d.rectangle([bx+2,by+2,bx+13,by+5],fill=(38,66,56,255))          # screen
    d.rectangle([bx+3,by+3,bx+7,by+4],fill=(120,230,160,255))        # readout
    for i,c in enumerate([(96,206,96,255),(234,204,74,255),(224,84,64,255)]):
        d.rectangle([bx+2+i*4,by+8,bx+4+i*4,by+11],fill=c)           # LOW/MED/HIGH
    d.ellipse([bx+11,by+8,bx+15,by+12],fill=(182,184,190,255))       # knob
    a.save(os.path.join(HERE,"cp_blender.png"))
    return a

def cube(origin,size,mat,faces_mat=None,name="",rot=None,piv=None):
    fm={f:mat for f in ["north","south","east","west","up","down"]}
    if faces_mat: fm.update(faces_mat)
    faces={}
    for f,m in fm.items():
        cx,cy=MATS[m]; faces[f]={"uv":[cx*CELL+0.5,cy*CELL+0.5],"uv_size":[CELL-1,CELL-1]}
    c={"origin":origin,"size":size,"faces":faces,"name":name or mat}
    if rot: c["rotation"]=rot
    if piv: c["pivot"]=piv
    return c

# per picture: 0 = at rest; 1..15 = one round. The drink changes through its three colours once and rises
# and falls twice (5 .. 6, as before, now in small steps); blades and swirl are back where they started
# when the round ends.
LIQ=["liquid0"]+["liquid0"]*2+["liquid1"]*3+["liquid2"]*5+["liquid1"]*3+["liquid0"]*2
LH=[M.num(5+0.5*(1-math.cos(4*math.pi*f/15))) for f in range(M.NF)]

def parts(frame):
    P=[]
    P.append(cube([-6,0,-6],[12,8,12],"metal",{"north":"panel"},"base"))
    P.append(cube([-5,8,-5],[10,2,10],"dmetal",name="motor"))
    P.append(cube([-4,10,-4],[8,2,8],"dmetal",name="jar_collar"))
    # liquid: color swirl + height wobble per frame (visible through glass)
    lmat=LIQ[frame]
    lh=LH[frame]
    P.append(cube([-3,12,-3],[6,lh,6],lmat,name="liquid"))
    # rotating surface swirl (vortex) on top of the liquid
    sang=frame*12.0          # the square swirl: half a turn per round (it looks the same every quarter turn)
    P.append(cube([-2.5,M.num(12+lh-1),-2.5],[5,1,5],"swirl",name="swirlcube",rot=[0,sang,0],piv=[0,M.num(12+lh-0.5),0]))
    # spinning blades at the bottom (peek through when liquid is low)
    ang=(frame*24.0)%360     # the blades: one full turn per round, 24 degrees per picture
    P.append(cube([-3,11.3,-0.6],[6,0.7,1.2],"blade",name="blade1",rot=[0,ang,0],piv=[0,11.65,0]))
    P.append(cube([-0.6,11.3,-3],[1.2,0.7,6],"blade",name="blade2",rot=[0,ang,0],piv=[0,11.65,0]))
    # glass jar (translucent) over liquid/blades
    P.append(cube([-4,12,-4],[8,6,8],"glass",name="jar_lo"))
    P.append(cube([-5,18,-5],[10,4,10],"glass",name="jar_hi"))
    # lid + knob
    P.append(cube([-5,22,-5],[10,2,10],"lid",name="lid"))
    P.append(cube([-1,24,-1],[2,2,2],"knob",name="knob"))
    # handle (right side)
    P.append(cube([5,13,-1.5],[2,8,3],"dmetal",name="handle"))
    P.append(cube([4,13,-1.5],[1,1,3],"dmetal",name="handle_top"))
    P.append(cube([4,20,-1.5],[1,1,3],"dmetal",name="handle_bot"))
    # spout (left)
    P.append(cube([-6,20,-1],[1,2,2],"spout",name="spout"))
    return P

def main():
    atlas=build_atlas()
    frames=[parts(f) for f in range(M.NF)]
    # geometries per frame
    for f in range(M.NF):
        g=M.geo(f"cp_blender_{f}", frames[f], ATW, ATH, vis_w=2.5, vis_h=3.0, vis_off=(0,1.4,0))
        json.dump(g, open(os.path.join(HERE,f"cp_blender_{f}.geo.json"),"w"), indent=1)
    # bbmodel (frame 0, editable in Blockbench)
    bb=M.bbmodel("cp_blender", frames[0], ATW, ATH, os.path.join(HERE,"cp_blender.png"))
    json.dump(bb, open(os.path.join(HERE,"cp_blender.bbmodel"),"w"))
    # block JSON
    block={"format_version":"1.21.80","minecraft:block":{
        "description":{"identifier":"cp:blender","states":M.anim_states(),
            "menu_category":{"category":"items","group":"itemGroup.name.anvil"}},
        "components":{
            "minecraft:geometry":"geometry.cp_blender_0",
            "minecraft:material_instances":{"*":{"texture":"cp_blender","render_method":"blend","face_dimming":True,"ambient_occlusion":True}},
            "minecraft:collision_box":{"origin":[-6,0,-6],"size":[12,16,12]},
            "minecraft:selection_box":{"origin":[-6,0,-6],"size":[12,16,12]},
            "minecraft:destructible_by_mining":{"seconds_to_destroy":0.6},
            "minecraft:placement_direction":{"enabled_states":["minecraft:cardinal_direction"]}},
        "permutations":M.anim_permutations("cp_blender")}}
    json.dump(block, open(os.path.join(HERE,"cp_blender.block.json"),"w"), indent=1)
    # previews: strip of all 5 frames
    M.sheet(frames, atlas.convert("RGBA"), os.path.join(HERE,"preview_blender_frames.png"), scale=10)
    # upscale atlas as UV reference
    atlas.resize((ATW*8,ATH*8),Image.NEAREST).save(os.path.join(HERE,"cp_blender_atlas_x8.png"))
    print("blender:",M.NF,"geos, bbmodel, block json, atlas, preview sheet written")
    print("texture:",ATW,"x",ATH,"| parts:",len(frames[0]))

main()
