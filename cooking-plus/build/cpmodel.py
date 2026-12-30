"""Cooking Plus model helpers: Bedrock geo + Blockbench .bbmodel + iso preview.
A 'cube' dict: {origin:[x,y,z], size:[w,h,d], faces:{face:{uv:[u,v],uv_size:[w,h]}}, name:str}
Faces use Bedrock names: north(-z) south(+z) east(+x) west(-x) up(+y) down(-y).
Coordinates are Bedrock block space: block center x,z = 0, y from 0 up; 16 units = 1 block.
MIND: that line about east / west is what these helpers (and the six machine generators) ASSUME. The mcbe-dev wiki
says the game does it the other way round for a block model: x+ is WEST, and the face called "east" is the one on a
cube's LOWER x - so the game would show a mirror image of render()'s default picture. Nobody has looked at it on a
game client yet. It only matters where east and west differ: the Fridge's two side walls (bright inside colour on
one face) and which side a hinge is on. render(..., game=True) draws the model by the wiki's rule.
"""
import json, base64, uuid, math, os
from PIL import Image, ImageDraw

# ---------- pictures of a moving machine ----------
# A machine block moves by showing one model after another; the block state "cp:anim" picks the model.
# A block state holds at most 16 values: 0 = the machine at rest, 1..15 = one round of its movement.
NF = 16

def num(v):
    """One decimal place (the game rounds block model coordinates to that), whole numbers as ints."""
    v = round(v, 1)
    return int(v) if v == int(v) else v

def anim_states():
    return {"cp:anim": list(range(NF))}

def anim_permutations(name):
    return [{"condition": "q.block_state('cp:anim')==%d" % i,
             "components": {"minecraft:geometry": "geometry.%s_%d" % (name, i)}} for i in range(1, NF)]

def sheet(frames, atlas, out_path, scale, skip_mats=None, cols=8, gap=16, **how):
    """All pictures side by side in rows of `cols`, to look at (not part of the pack). `how`: render()'s view / game."""
    ims = []
    for f, cubes in enumerate(frames):
        tmp = out_path + ".f%d.png" % f
        render(cubes, atlas, tmp, scale=scale, skip_mats=skip_mats, **how)
        ims.append(Image.open(tmp).convert("RGBA")); os.remove(tmp)
    w = max(i.width for i in ims); h = max(i.height for i in ims)
    rows = (len(ims) + cols - 1) // cols
    out = Image.new("RGBA", (cols * (w + gap) + gap, rows * (h + gap) + gap), (238, 240, 244, 255))
    for n, im in enumerate(ims):
        out.paste(im, (gap + (n % cols) * (w + gap), gap + (n // cols) * (h + gap)), im)
    out.convert("RGB").save(out_path)

# ---------- Bedrock geometry ----------
def geo(identifier, cubes, texW, texH, vis_w=2.5, vis_h=3.0, vis_off=(0,1.2,0)):
    bcubes=[]
    for c in cubes:
        uvd={}
        for f,fd in c["faces"].items():
            uvd[f]={"uv":[round(fd["uv"][0],3),round(fd["uv"][1],3)],
                    "uv_size":[round(fd["uv_size"][0],3),round(fd["uv_size"][1],3)]}
        bc={"origin":[round(x,4) for x in c["origin"]],
            "size":[round(x,4) for x in c["size"]],
            "uv":uvd}
        if "rotation" in c: bc["rotation"]=[round(x,3) for x in c["rotation"]]
        if "pivot" in c: bc["pivot"]=[round(x,3) for x in c["pivot"]]
        if "inflate" in c: bc["inflate"]=c["inflate"]
        bcubes.append(bc)
    return {"format_version":"1.16.0","minecraft:geometry":[{
        "description":{"identifier":"geometry."+identifier,"texture_width":texW,"texture_height":texH,
            "visible_bounds_width":vis_w,"visible_bounds_height":vis_h,"visible_bounds_offset":list(vis_off)},
        "bones":[{"name":"root","pivot":[0,0,0],"cubes":bcubes}]}]}

# ---------- Blockbench .bbmodel ----------
def bbmodel(name, cubes, texW, texH, tex_png_path):
    with open(tex_png_path,"rb") as fh:
        b64=base64.b64encode(fh.read()).decode()
    tex_uuid=str(uuid.uuid4())
    elements=[]; outliner=[]
    for i,c in enumerate(cubes):
        ox,oy,oz=c["origin"]; sx,sy,sz=c["size"]
        faces={}
        for f,fd in c["faces"].items():
            u,v=fd["uv"]; uw,vh=fd["uv_size"]
            faces[f]={"uv":[round(u,3),round(v,3),round(u+uw,3),round(v+vh,3)],"texture":0}
        for f in ["north","south","east","west","up","down"]:
            faces.setdefault(f,{"uv":[0,0,0,0],"texture":0})
        eu=str(uuid.uuid4())
        el={"name":c.get("name",f"cube{i}"),"box_uv":False,"rescale":False,
            "type":"cube","uuid":eu,
            "from":[round(ox,4),round(oy,4),round(oz,4)],
            "to":[round(ox+sx,4),round(oy+sy,4),round(oz+sz,4)],
            "faces":faces}
        if "rotation" in c: el["rotation"]=[round(x,3) for x in c["rotation"]]
        if "pivot" in c: el["origin"]=[round(x,3) for x in c["pivot"]]
        if "inflate" in c: el["inflate"]=c["inflate"]
        elements.append(el)
        outliner.append(eu)
    return {"meta":{"format_version":"4.9","model_format":"bedrock","box_uv":False},
        "name":name,"geometry_name":name,
        "resolution":{"width":texW,"height":texH},
        "elements":elements,"outliner":outliner,
        "textures":[{"path":"","name":name+".png","folder":"","namespace":"","id":"0",
            "particle":False,"render_mode":"default","visible":True,"mode":"bitmap","uuid":tex_uuid,
            "source":"data:image/png;base64,"+b64}]}

# ---------- iso preview (texture-sampled per-face avg color) ----------
def _avg(atlas, u, v, uw, vh):
    W,H=atlas.size
    x0=max(0,int(min(u,u+uw))); x1=min(W,int(max(u,u+uw))+1)
    y0=max(0,int(min(v,v+vh))); y1=min(H,int(max(v,v+vh))+1)
    if x1<=x0 or y1<=y0: return (150,150,150)
    crop=atlas.crop((x0,y0,x1,y1)).convert("RGB").resize((8,8))
    px=list(crop.getdata()); n=len(px)
    return tuple(sum(p[i] for p in px)//n for i in range(3))

_SHADE={"up":1.0,"south":0.93,"east":0.82,"west":0.72,"north":0.66,"down":0.55}
# cube face corner offsets (unit)
_FACES={
 "up":   [(0,1,0),(1,1,0),(1,1,1),(0,1,1)],
 "down": [(0,0,1),(1,0,1),(1,0,0),(0,0,0)],
 "south":[(0,0,1),(1,0,1),(1,1,1),(0,1,1)],
 "north":[(1,0,0),(0,0,0),(0,1,0),(1,1,0)],
 "east": [(1,0,1),(1,0,0),(1,1,0),(1,1,1)],
 "west": [(0,0,0),(0,0,1),(0,1,1),(0,1,0)],
}
def _rot(x,y,z,piv,rot):
    rx,ry,rz=[math.radians(a) for a in rot]; px,py,pz=piv
    x-=px; y-=py; z-=pz
    x,z = x*math.cos(ry)+z*math.sin(ry), -x*math.sin(ry)+z*math.cos(ry)   # Y
    y,z = y*math.cos(rx)-z*math.sin(rx), y*math.sin(rx)+z*math.cos(rx)     # X
    x,y = x*math.cos(rz)-y*math.sin(rz), x*math.sin(rz)+y*math.cos(rz)     # Z
    return x+px, y+py, z+pz

_VIEWS={"se":lambda x,z:(x,z), "nw":lambda x,z:(-x,-z), "ne":lambda x,z:(-z,x), "sw":lambda x,z:(z,-x)}
def render(cubes, atlas, out_path, scale=9, pad=28, bg=(238,240,244), skip_mats=None, view="se", game=False):
    """A simple picture of the model from above one corner, to look at (not part of the pack).
    view: the corner it is seen from - "se" (the default: nothing on the north side shows), "sw", "ne", "nw".
    game: False = as the first lines of this file assume (x+ is east); True = by the mcbe-dev wiki's rule for
          block models (x+ is west, "east" = the face on the lower x) - see MIND at the top of this file."""
    C=math.cos(math.radians(30)); S=math.sin(math.radians(30))
    turn=_VIEWS[view]
    def flat(x,z): return turn(-x if game else x, z)
    def proj(x,y,z): a,b=flat(x,z); return ((a-b)*C, (a+b)*S - y)
    polys=[]
    for c in cubes:
        if skip_mats and c.get("name","").split("_")[0] in skip_mats: continue
        ox,oy,oz=c["origin"]; sx,sy,sz=c["size"]
        rot=c.get("rotation"); piv=c.get("pivot",[ox+sx/2,oy+sy/2,oz+sz/2])
        for f in _FACES:
            corners=_FACES[{"east":"west","west":"east"}.get(f,f) if game else f]
            pts=[]; cx=cy=cz=0
            for (dx,dy,dz) in corners:
                X=ox+dx*sx; Y=oy+dy*sy; Z=oz+dz*sz
                if rot: X,Y,Z=_rot(X,Y,Z,piv,rot)
                pts.append(proj(X,Y,Z)); cx+=X; cy+=Y; cz+=Z
            cx/=4; cy/=4; cz/=4
            fd=c["faces"].get(f)
            if fd: col=_avg(atlas, fd["uv"][0],fd["uv"][1],fd["uv_size"][0],fd["uv_size"][1])
            else: col=(160,160,160)
            sh=_SHADE[f]; col=tuple(int(x*sh) for x in col)
            depth=sum(flat(cx,cz))+cy*0.5
            polys.append((depth,pts,col))
    polys.sort(key=lambda p:p[0])
    xs=[p[0] for _,pts,_ in polys for p in pts]; ys=[p[1] for _,pts,_ in polys for p in pts]
    minx,maxx=min(xs),max(xs); miny,maxy=min(ys),max(ys)
    W=int((maxx-minx)*scale)+pad*2; H=int((maxy-miny)*scale)+pad*2
    img=Image.new("RGB",(W,H),bg); d=ImageDraw.Draw(img)
    for depth,pts,col in polys:
        sp=[((x-minx)*scale+pad,(y-miny)*scale+pad) for x,y in pts]
        d.polygon(sp,fill=col,outline=(40,40,48))
    img.save(out_path)
    return img.size
