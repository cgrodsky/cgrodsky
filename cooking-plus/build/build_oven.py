import json, os
from PIL import Image, ImageDraw
import cpmodel as M

HERE=os.path.dirname(os.path.abspath(__file__))
ATW,ATH=64,32   # 4 cols x 2 rows of 16px tiles (power-of-two)
TILES={"top_off":(0,0),"top_low":(1,0),"top_high":(2,0),"bottom":(3,0),
       "side":(0,1),"front_off":(1,1),"front_on1":(2,1),"front_on2":(3,1)}

MD=(44,45,49,255); M_=(66,68,74,255); ML=(92,95,103,255); MH=(120,124,134,255)
GD=(26,26,30,255); WIN=(22,20,24,255)
EMB=(206,74,22,255); FO=(255,146,40,255); FY=(255,214,96,255); FW=(255,246,206,255); FB=(120,182,255,255)
KN=(150,152,160,255); KM=(220,72,60,255); LTR=(228,72,60,255); LTG=(120,230,150,255)

def tile(name):
    t=Image.new("RGBA",(16,16),(0,0,0,0)); d=ImageDraw.Draw(t); return t,d

def grate(d, backlit=False):
    base=(34,34,38,255) if backlit else MD
    d.rectangle([0,0,15,15],fill=base)
    for a,b in [((8,1),(8,14)),((1,8),(14,8)),((2,2),(13,13)),((13,2),(2,13))]:
        d.line([a,b],fill=ML)            # grate spokes
    d.ellipse([2,2,13,13],outline=MH)    # burner ring
    d.ellipse([5,5,10,10],outline=M_)    # inner ring

def draw(name):
    t,d=tile(name)
    if name=="top_off":
        grate(d); d.ellipse([6,6,9,9],fill=GD)
    elif name=="top_low":
        grate(d); d.ellipse([6,6,9,9],fill=EMB); d.point((7,7),fill=FO); d.point((8,8),fill=FO)
        for p in [(4,8),(11,7),(8,4),(7,11)]: d.point(p,fill=EMB)
    elif name=="top_high":
        grate(d,backlit=True)
        d.ellipse([4,4,11,11],fill=FO); d.ellipse([5,6,10,11],fill=FY); d.ellipse([6,7,9,10],fill=FW)
        for p in [(8,2),(7,3),(9,3),(6,4),(10,4)]: d.point(p,fill=FO)   # flame tips
        for p in [(7,12),(8,12),(9,12)]: d.point(p,fill=FB)             # blue base
    elif name=="bottom":
        d.rectangle([0,0,15,15],fill=MD); d.line([(1,5),(14,5)],fill=(34,34,38,255)); d.line([(1,10),(14,10)],fill=(34,34,38,255))
        for p in [(1,1),(14,1),(1,14),(14,14)]: d.point(p,fill=ML)
    elif name=="side":
        d.rectangle([0,0,15,15],fill=M_)
        d.rectangle([2,2,13,6],fill=MD,outline=ML); d.rectangle([2,9,13,13],fill=MD,outline=ML)
        for p in [(1,1),(14,1),(1,14),(14,14)]: d.point(p,fill=MH)
    elif name in ("front_off","front_on1","front_on2"):
        d.rectangle([0,0,15,15],fill=M_)
        # control strip
        d.rectangle([0,0,15,3],fill=MD)
        for kx in (2,6,10): d.ellipse([kx,1,kx+2,3],fill=KN); d.point((kx+1,2),fill=KM)
        d.point((13,1),fill=LTR if name!="front_off" else LTG); d.point((14,1),fill=LTG)
        # door + handle
        d.line([(2,5),(13,5)],fill=MH)
        d.rectangle([2,7,13,14],fill=(52,53,58,255),outline=ML)   # door panel
        d.rectangle([4,8,11,13],fill=WIN)                          # window
        if name=="front_on1":
            d.rectangle([5,10,10,13],fill=EMB); d.point((7,11),fill=FO)
        elif name=="front_on2":
            d.rectangle([5,9,10,13],fill=FO); d.rectangle([6,11,9,13],fill=FY)
            for p in [(7,8),(8,8)]: d.point(p,fill=FO)
    return t

def build_atlas():
    a=Image.new("RGBA",(ATW,ATH),(0,0,0,0))
    for name,(c,r) in TILES.items():
        a.paste(draw(name),(c*16,r*16))
    a.save(os.path.join(HERE,"cp_oven.png")); return a

def fuv(name):
    c,r=TILES[name]; return {"uv":[c*16,r*16],"uv_size":[16,16]}
def oven_cube(top,front):
    return [{"origin":[-8,0,-8],"size":[16,16,16],"name":"stove","faces":{
        "up":fuv(top),"down":fuv("bottom"),
        "north":fuv(front),"south":fuv("side"),"east":fuv("side"),"west":fuv("side")}}]

# picture 0 = off (at rest); 1..15 = one round of the fire: it flickers between its two looks (low, high)
# and no longer goes out in the middle of cooking. Only the three looks of the texture are used.
_LOW=("top_low","front_on1"); _HIGH=("top_high","front_on2")
STATES=[("top_off","front_off")]+[_LOW]*3+[_HIGH]*4+[_LOW]*2+[_HIGH]*5+[_LOW]
assert len(STATES)==M.NF

def main():
    atlas=build_atlas()
    for s in range(M.NF):
        g=M.geo(f"cp_oven_{s}", oven_cube(*STATES[s]), ATW, ATH, vis_w=1.2, vis_h=1.2, vis_off=(0,0.5,0))
        json.dump(g, open(os.path.join(HERE,f"cp_oven_{s}.geo.json"),"w"), indent=1)
    bb=M.bbmodel("cp_oven", oven_cube(*STATES[0]), ATW, ATH, os.path.join(HERE,"cp_oven.png"))
    json.dump(bb, open(os.path.join(HERE,"cp_oven.bbmodel"),"w"))
    block={"format_version":"1.21.80","minecraft:block":{
        "description":{"identifier":"cp:oven","states":M.anim_states(),"menu_category":{"category":"items"}},
        "components":{
            "minecraft:geometry":"geometry.cp_oven_0",
            "minecraft:material_instances":{"*":{"texture":"cp_oven","render_method":"opaque","face_dimming":True,"ambient_occlusion":True}},
            "minecraft:collision_box":{"origin":[-8,0,-8],"size":[16,16,16]},
            "minecraft:selection_box":{"origin":[-8,0,-8],"size":[16,16,16]},
            "minecraft:destructible_by_mining":{"seconds_to_destroy":1.0}},
        "permutations":M.anim_permutations("cp_oven")}}
    json.dump(block, open(os.path.join(HERE,"cp_oven.block.json"),"w"), indent=1)
    # face sheet (verify 16x16 art, upscaled)
    order=["top_off","top_low","top_high","bottom","side","front_off","front_on1","front_on2"]
    up=14; sheet=Image.new("RGBA",(len(order)*(16*up+12)+12, 16*up+48),(40,40,46,255)); d=ImageDraw.Draw(sheet); x=12
    for nm in order:
        im=draw(nm).resize((16*up,16*up),Image.NEAREST); sheet.paste(im,(x,12),im)
        d.text((x,16*up+18),nm,fill=(230,230,230,255)); x+=16*up+12
    sheet.convert("RGB").save(os.path.join(HERE,"preview_oven_faces.png"))
    # iso renders of a few states
    ims=[]
    for s in [0,1,4]:      # off, low, high
        M.render(oven_cube(*STATES[s]), atlas.convert("RGBA"), os.path.join(HERE,f"_ov{s}.png"), scale=12)
        ims.append(Image.open(os.path.join(HERE,f"_ov{s}.png")).convert("RGBA")); os.remove(os.path.join(HERE,f"_ov{s}.png"))
    tot=sum(i.width for i in ims)+16*(len(ims)+1); hh=max(i.height for i in ims)
    strip=Image.new("RGBA",(tot,hh+16),(238,240,244,255)); x=16
    for i in ims: strip.paste(i,(x,8),i); x+=i.width+16
    strip.convert("RGB").save(os.path.join(HERE,"preview_oven_iso.png"))
    print("oven:",M.NF,"geos, bbmodel, block json, atlas 64x32, previews")

main()
