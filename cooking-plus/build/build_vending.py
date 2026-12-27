import json, os
from PIL import Image
import cpmodel as M

HERE=os.path.dirname(os.path.abspath(__file__))
D=json.load(open(os.path.join(HERE,"vending_cubes.json")))
cubes=D["cubes"]; (amin,amax)=D["bbox"]
cx=(amin[0]+amax[0])/2.0; cz=(amin[2]+amax[2])/2.0; my=amin[1]
# Bedrock caps custom-block geometry at 30px on each axis. The GLB is ~2 blocks tall,
# so cap the scale to keep height <=29px (height is the binding dimension).
SC=min(16.0, 29.0/(amax[1]-amin[1]))
print("scale factor:", round(SC,3))

# ---- atlas: body (mat0) 1024 + snacks (mat1) 512 ----
body=Image.open(os.path.join(HERE,"vending_tex0.png")).convert("RGBA").resize((1024,1024))
snacks=Image.open(os.path.join(HERE,"vending_tex1.png")).convert("RGBA").resize((512,512))
TEXW,TEXH=2048,1024    # pad width to power-of-two (was 1536); content stays in left 1536px
atlas=Image.new("RGBA",(TEXW,TEXH),(0,0,0,0))
atlas.paste(body,(0,0)); atlas.paste(snacks,(1024,0))
atlas.convert("RGBA").save(os.path.join(HERE,"cp_vending.png"))

FMAP={"x+":"east","x-":"west","y+":"up","y-":"down","z+":"south","z-":"north"}
def remap_uv(mat,uvmin,uvmax):
    if mat==0:  # body region 0..1024
        s=1024.0; ox=0.0
    else:       # snacks region x 1024..1536 (512), y 0..512
        s=512.0; ox=1024.0
    u=ox+uvmin[0]*s; v=uvmin[1]*s
    uw=(uvmax[0]-uvmin[0])*s; vh=(uvmax[1]-uvmin[1])*s
    return [u,v],[uw,vh]

out=[]
for i,c in enumerate(cubes):
    mn,mx=c["min"],c["max"]; mat=c["mat"] or 0
    origin=[(mn[0]-cx)*SC,(mn[1]-my)*SC,(mn[2]-cz)*SC]
    size=[(mx[0]-mn[0])*SC,(mx[1]-mn[1])*SC,(mx[2]-mn[2])*SC]
    faces={}
    for fk,fd in c["faces"].items():
        bf=FMAP[fk]; uv,uvs=remap_uv(mat,fd["uvmin"],fd["uvmax"])
        faces[bf]={"uv":uv,"uv_size":uvs}
    out.append({"origin":origin,"size":size,"faces":faces,"name":f"part{i}_m{mat}"})

# dims report
import numpy as np
allo=np.array([o["origin"] for o in out]); alls=np.array([o["size"] for o in out])
lo=allo.min(0); hi=(allo+alls).max(0)
print("bedrock bbox lo:",[round(x,2) for x in lo],"hi:",[round(x,2) for x in hi])
print("model size (units):",[round(hi[i]-lo[i],2) for i in range(3)])

g=M.geo("cp_vending",out,TEXW,TEXH,vis_w=3,vis_h=3.5,vis_off=(0,1.2,0))
json.dump(g,open(os.path.join(HERE,"cp_vending.geo.json"),"w"),indent=1)
bb=M.bbmodel("cp_vending",out,TEXW,TEXH,os.path.join(HERE,"cp_vending.png"))
json.dump(bb,open(os.path.join(HERE,"cp_vending.bbmodel"),"w"))
sz=M.render(out, atlas, os.path.join(HERE,"preview_vending.png"), scale=8)
print("wrote geo, bbmodel, atlas, preview",sz,"| cubes:",len(out))
