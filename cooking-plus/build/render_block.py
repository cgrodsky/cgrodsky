#!/usr/bin/env python3
# Dimetric "inventory block" renderer — shows a Java/Bedrock cube model the way
# Minecraft renders a block icon (yaw 45, pitch 30, ortho), with per-face textures,
# UVs and MC-style face shading. Used to preview converted models before packing.
import json, os, math, sys
import numpy as np
from PIL import Image

YAW = math.radians(45); PITCH = math.radians(30)
SHADE = {"up":1.0, "down":0.5, "north":0.8, "south":0.8, "east":0.6, "west":0.6}

def rot(verts):
    cy,sy=math.cos(YAW),math.sin(YAW); cx,sx=math.cos(PITCH),math.sin(PITCH)
    Ry=np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])
    Rx=np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])
    return verts@ (Rx@Ry).T

# cube face -> (corner offsets in order TL,TR,BR,BL as seen on the texture), outward normal
def face_defs(a, b):
    x0,y0,z0=a; x1,y1,z1=b
    V=lambda x,y,z:[x,y,z]
    return {
      "up":    ([V(x0,y1,z0),V(x1,y1,z0),V(x1,y1,z1),V(x0,y1,z1)], [0,1,0]),
      "down":  ([V(x0,y0,z1),V(x1,y0,z1),V(x1,y0,z0),V(x0,y0,z0)], [0,-1,0]),
      "north": ([V(x1,y1,z0),V(x0,y1,z0),V(x0,y0,z0),V(x1,y0,z0)], [0,0,-1]),
      "south": ([V(x0,y1,z1),V(x1,y1,z1),V(x1,y0,z1),V(x0,y0,z1)], [0,0,1]),
      "west":  ([V(x0,y1,z0),V(x0,y1,z1),V(x0,y0,z1),V(x0,y0,z0)], [-1,0,0]),
      "east":  ([V(x1,y1,z1),V(x1,y1,z0),V(x1,y0,z0),V(x1,y0,z1)], [1,0,0]),
    }

def find_coeffs(dst, src):
    # coeffs so PIL maps each OUTPUT (dst) pixel -> INPUT (src) texture coord
    M=[]; B=[]
    for (x,y),(X,Y) in zip(dst,src):
        M.append([x,y,1,0,0,0,-x*X,-y*X]); B.append(X)
        M.append([0,0,0,x,y,1,-x*Y,-y*Y]); B.append(Y)
    return np.linalg.solve(np.array(M,dtype=float), np.array(B,dtype=float))

def paste_quad(canvas, tex, quad):
    # warp tex (full image) so its corners (TL,TR,BR,BL) land on quad points
    w,h=tex.size
    src=[(0,0),(w,0),(w,h),(0,h)]
    coeffs=find_coeffs(quad, src)
    warped=tex.transform(canvas.size, Image.PERSPECTIVE, coeffs, Image.NEAREST)
    canvas.alpha_composite(warped)

def load_tex(texname, texdir):
    p=os.path.join(texdir, texname.split("/")[-1]+".png")
    return Image.open(p).convert("RGBA")

def synth_full_cube(model):
    # elements=0 but a vanilla parent -> make one 0..16 cube with per-face texture keys
    p=model.get("parent","")
    t=model.get("textures",{})
    def key(*cands):
        for c in cands:
            if c in t: return "#"+c
        return "#"+next(iter(t)) if t else "#missing"
    if "cube_column" in p:
        faces={d:{"uv":[0,0,16,16],"texture":key("side")} for d in ["north","south","east","west"]}
        faces["up"]=faces["down"]={"uv":[0,0,16,16],"texture":key("end","side")}
    else:  # leaves / cube_all / default
        faces={d:{"uv":[0,0,16,16],"texture":key("all","particle")} for d in ["north","south","east","west","up","down"]}
    return [{"from":[0,0,0],"to":[16,16,16],"faces":faces}]

def render_model(mpath, texdir, size=320):
    m=json.load(open(mpath))
    parent=m.get("parent","")
    if parent.startswith("minecraft:item/"):   # flat sprite item
        name=list(m.get("textures",{}).values())[0]
        spr=load_tex(name, texdir)
        return spr.resize((size,size), Image.NEAREST)
    els=m.get("elements") or synth_full_cube(m)
    tex=m.get("textures",{})
    canvas=Image.new("RGBA",(size,size),(0,0,0,0))
    faces=[]
    for el in els:
        a,b=el["from"],el["to"]; fd=face_defs(a,b)
        for name,face in el.get("faces",{}).items():
            if name not in fd: continue
            corners3d,normal=fd[name]
            faces.append((name,face,corners3d,normal))
    # project all, depth-sort back-to-front
    def proj(v):
        p=rot(np.array([v],dtype=float))[0]; return p
    rendered=[]
    allpts=[]
    for name,face,corners3d,normal in faces:
        pr=[proj([c[0]-8,c[1]-8,c[2]-8]) for c in corners3d]
        n=rot(np.array([normal],dtype=float))[0]
        if n[2] <= 0.01: continue    # back-face cull (normal must face camera +z)
        depth=sum(p[2] for p in pr)/4
        rendered.append((depth,name,face,pr)); allpts+=pr
    if not allpts: return canvas
    xs=[p[0] for p in allpts]; ys=[-p[1] for p in allpts]
    minx,maxx,miny,maxy=min(xs),max(xs),min(ys),max(ys)
    scale=(size*0.86)/max(maxx-minx,maxy-miny)
    ox=size/2-(minx+maxx)/2*scale; oy=size/2-(miny+maxy)/2*scale
    def screen(p): return (p[0]*scale+ox, -p[1]*scale+oy)
    for depth,name,face,pr in sorted(rendered,key=lambda r:r[0]):
        u1,v1,u2,v2=face["uv"]
        texref=face.get("texture","#missing").lstrip("#")
        texname=tex.get(texref,texref)
        try: full=load_tex(texname,texdir)
        except: continue
        crop=full.crop((min(u1,u2),min(v1,v2),max(u1,u2),max(v1,v2))).resize((64,64),Image.NEAREST)
        f=SHADE.get(name,0.75)
        arr=np.array(crop,dtype=float); arr[...,:3]*=f; crop=Image.fromarray(arr.clip(0,255).astype(np.uint8))
        quad=[screen(p) for p in pr]
        paste_quad(canvas, crop, quad)
    return canvas

if __name__=="__main__":
    base="/tmp/claude-0/s/072294912861/scratchpad/bb_cocoa/assets/cookingplus"
    MB=base+"/models/block"; MI=base+"/models/item"; TB=base+"/textures/block"; TI=base+"/textures/item"
    jobs=[("Cocoa Log",MB+"/cocoa_log.json",TB),("Cocoa Leaves",MB+"/cocoa_leaves.json",TB),
          ("Hanging Cocoa Pod",MB+"/cocoa_pod_block.json",TB),("Hot Plate (off)",MB+"/hot_plate.json",TB),
          ("Hot Plate (active)",MB+"/hot_plate_active.json",TB),
          ("Cocoa Pod (item)",MI+"/cocoa_pod.json",TI),("Cut Cocoa Pod (item)",MI+"/cocoa_pod_cut.json",TI),
          ("Machete (item)",MI+"/machete.json",TI)]
    out="/tmp/claude-0/s/072294912861/scratchpad/cp_work/renders"; os.makedirs(out,exist_ok=True)
    imgs=[]
    for label,mp,td in jobs:
        im=render_model(mp,td); im.save(os.path.join(out, label.split(" (")[0].replace(" ","_").lower()+".png")); imgs.append((label,im))
        print("rendered",label)
    # contact sheet (dark, like Cam's reference)
    cols=4; rows=(len(imgs)+cols-1)//cols; cell=340; pad=16; lh=34
    sheet=Image.new("RGBA",(cols*cell, rows*(cell+lh)+pad),(42,44,48,255))
    from PIL import ImageDraw
    d=ImageDraw.Draw(sheet)
    for i,(label,im) in enumerate(imgs):
        cx=(i%cols)*cell; cy=(i//cols)*(cell+lh)
        sheet.alpha_composite(im,(cx+10,cy+10))
        d.text((cx+cell//2, cy+cell+6), label, fill=(230,230,230,255), anchor="ma")
    sheet.save(os.path.join(out,"_contact_sheet.png"))
    print("contact sheet ->",os.path.join(out,"_contact_sheet.png"))
