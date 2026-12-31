#!/usr/bin/env python3
"""Draws blocks of the built add-on, normal look above, Bare Bones look below:
    python3 cooking-plus/tools/barebones/draw.py <out.png> [per row] [size] <block id> [<block id>[=<look number>] ...]      ("foods:<from>:<to>" = those of the placeable foods)"""
import base64, io, os, sys, zipfile
import numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); B = os.path.join(HERE, "..", "..", "build"); sys.path[:0] = [B, os.path.join(B, "foods")]
import foodkit, make_bare_bones as mb

def as_bb(geo, look, files, tex):
    keys = sorted({k for k, *_ in mb.faces(geo, look)}); ims = [Image.fromarray(tex(os.path.basename(files[k]))).convert("RGBA") for k in keys]
    W, H = max(i.size[0] for i in ims), sum(i.size[1] for i in ims); big = Image.new("RGBA", (W, H)); y = 0; at = {}
    for k, i in zip(keys, ims): big.paste(i, (0, y)); at[k] = (y, i.size); y += i.size[1]
    el = {}; order = []
    for k, u0, v0, u1, v1, _, _, c, f in mb.faces(geo, look):
        y, (w, h) = at[k]; uv = [u0 * w, v0 * h + y, u1 * w, v1 * h + y]
        if c is None: c = CUBE; fs = foodkit_faces
        else: fs = (f,)
        i = id(c)
        if i not in el: el[i] = (c, {}); order.append(i)
        for q in fs: el[i][1][q] = {"uv": uv, "texture": 0}
    out = []
    for i in order:
        c, F = el[i]; o, s = c["origin"], c["size"]
        for f in foodkit_faces: F.setdefault(f, {"uv": [0, 0, 0, 0], "texture": None})
        lo = [-(o[0] + s[0]), o[1], o[2]]; out.append({"name": "x", "from": lo, "to": [lo[q] + s[q] for q in range(3)], "faces": F})
    buf = io.BytesIO(); big.save(buf, "PNG")
    return {"meta": {"model_format": "bedrock"}, "resolution": {"width": W, "height": H}, "elements": out, "textures": [{"source": "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()}]}
CUBE = {"origin": [-8, 0, -8], "size": [16, 16, 16]}; foodkit_faces = ("north", "east", "south", "west", "up", "down")

def main(a):
    out = a.pop(0); per = int(a.pop(0)) if a[0].isdigit() else 6; size = int(a.pop(0)) if a[0].isdigit() else 220
    z = zipfile.ZipFile(mb.SRC); n = zipfile.ZipFile(mb.DST); geo, files, shows = mb.read(z); ids = []
    load = lambda zf, pre: (lambda k: np.array(Image.open(io.BytesIO(zf.read(pre + k + ".png"))).convert("RGBA")))
    foods = sorted(i for i in shows if i.startswith("cp:placed_"))
    for i in a: ids += foods[int(i.split(":")[1]):int(i.split(":")[2])] if i.startswith("foods:") else [i]
    rows = (len(ids) + per - 1) // per; sh = Image.new("RGB", (per * size, rows * (2 * size + 16)), (40, 40, 40)); d = ImageDraw.Draw(sh)
    for q, i in enumerate(ids):
        i, _, no = i.partition("="); x, y = q % per * size, q // per * (2 * size + 16); look = shows[i][int(no or 0)]
        for r, t in enumerate((load(z, "CookingPlus_RP/textures/blocks/"), load(n, "textures/blocks/"))):
            sh.paste(foodkit.draw(as_bb(geo, look, files, t), size, 205, 28).convert("RGB"), (x, y + r * size))
        d.text((x + 4, y + 2 * size + 2), i[3:], fill=(255, 255, 255))
    sh.save(out)
if __name__ == "__main__": main(sys.argv[1:])
