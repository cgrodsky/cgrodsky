#!/usr/bin/env python3
"""Cooking Plus - Bare Bones look: a second, optional resource pack that lies over Cooking Plus and gives every block
and every food that can be put down flat, bright, simple colours (the look of the trailers).

    python3 cooking-plus/build/make_bare_bones.py          (after build_cp_pack.py; needs numpy + scipy)

Cam asked for it ("Make a bare bones version to every single block and every single placeable thing"). Every texture
is made out of the one in the built cooking-plus.mcaddon - nothing comes from anybody else's texture pack. Models,
menus, item pictures and the script stay as they are: the pack holds nothing but textures/blocks/*.png with the same
names and the same sizes, so taking it off gives the normal look back.

How a texture gets simple:
  1. close colours become one (nearest first; a difference in brightness counts less than one in colour, so shading
     and grain go and the parts stay). Textures the game swaps in one place share their colours (GROUPS).
  2. inside each face of the model, specks smaller than SPECK model dots go into what is around them - unless they
     stand out strongly (a button, a light, an eye).
  3. what is left gets a little brighter and stronger. See-through stays exactly as see-through as it was.
"""
import io, json, os, sys, zipfile
import numpy as np
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
SRC = os.path.join(ROOT, "cooking-plus.mcaddon"); DST = os.path.join(ROOT, "cooking-plus-bare-bones.mcpack")
VER = [1, 0, 0]
MERGE = 14.0            # colours closer than this become one
GENTLE = {"cp_oven": 6.0, "cp_air_fryer": 6.0, "cp_hot_plate": 5.0, "cp_microwave": 8.0, "cp_cocoa_bark": 7.0, "cp_teapot": 7.0, "cp_placed_blackberry": 8.0}      # dark things: their parts are close in colour
DARK = 0.80             # how much a difference in brightness counts
SPECK, STANDS_OUT, TINY = 1.6, 30.0, 0.30
SMALL_PARTS = {"cp_placed_dragonfruit": 30, "cp_placed_coconut": 14, "cp_placed_salami_slices": 30, "cp_placed_strawberry": 30, "cp_placed_bubble_tea": 30}      # seeds, a face, spots: one dot each, and they belong there
SATURATION, BRIGHT = 1.22, 1.07
GROUPS = [["cp_chocolate_fountain_off", "cp_chocolate_fountain_on", "cp_chocolate_flow", "cp_chocolate_flow_frames"],
          ["cp_slushy_maker_off", "cp_slushy_maker_on", "cp_slush_still", "cp_slush_moving", "cp_slush_moving_frames"],
          ["cp_hot_plate", "cp_hot_plate_on"], ["cp_air_fryer", "cp_air_fryer_on"]]

def lab(rgb):
    c = np.asarray(rgb, float) / 255; c = np.where(c > .04045, ((c + .055) / 1.055) ** 2.4, c / 12.92)
    x = c @ np.array([[.4124, .2126, .0193], [.3576, .7152, .1192], [.1805, .0722, .9505]]) / [.9505, 1, 1.089]
    f = np.where(x > .008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)

def palette(cols, n, merge):
    """(which group each colour is in, the colour of each group): nearest pair first, by weight"""
    own = np.arange(len(cols)); c = cols.astype(float).copy(); w = n.astype(float).copy(); alive = np.ones(len(cols), bool)
    L = lab(c) * [DARK, 1, 1]
    if len(cols) > 700:                                         # a photo-like picture: rough steps first
        k = (cols // 12).astype(int) @ [10000, 100, 1]; u, own = np.unique(k, return_inverse=True); own = own.reshape(-1)
        w = np.bincount(own, n); c = np.stack([np.bincount(own, n * cols[:, i]) / w for i in range(3)], 1); alive = np.ones(len(u), bool); L = lab(c) * [DARK, 1, 1]
    D = np.sqrt(((L[:, None] - L[None]) ** 2).sum(-1)); np.fill_diagonal(D, 1e9)
    while alive.sum() > 1:
        i, j = divmod(int(D.argmin()), len(D))
        if D[i, j] > merge: break
        if w[j] > w[i]: i, j = j, i
        c[i] = (c[i] * w[i] + c[j] * w[j]) / (w[i] + w[j]); w[i] += w[j]; alive[j] = False; own[own == j] = i; D[j] = 1e9; D[:, j] = 1e9
        L[i] = lab(c[i]) * [DARK, 1, 1]; d = np.sqrt(((L - L[i]) ** 2).sum(-1)); d[~alive] = 1e9; d[i] = 1e9; D[i] = d; D[:, i] = d
    return own, c

def lively(c):
    g = c @ [.3, .59, .11]; o = g[:, None] + (c - g[:, None]) * SATURATION
    return np.clip(o * BRIGHT + 2, 0, 255).round().astype(np.uint8)

def read(z):
    """{texture key: [(rect in dots, dots per model dot)]}, {key: file}, blocks -> what every block shows"""
    names = z.namelist(); geo = {}
    for n in names:
        if n.startswith("CookingPlus_RP/models/") and n.endswith(".json"):
            for g in json.loads(z.read(n))["minecraft:geometry"]: geo[g["description"]["identifier"]] = g
    tt = json.loads(z.read("CookingPlus_RP/textures/terrain_texture.json"))["texture_data"]; files = {}
    for k, v in tt.items():
        v = v["textures"]
        while isinstance(v, (list, dict)): v = v[0] if isinstance(v, list) else v["path"]
        files[k] = v
    shows = {}
    for n in names:
        if n.startswith("CookingPlus_BP/blocks/") and n.endswith(".json"):
            b = json.loads(z.read(n))["minecraft:block"]; base = b.get("components", {}); looks = []
            for comp in [base] + [p.get("components", {}) for p in b.get("permutations", [])]:
                g = comp.get("minecraft:geometry", base.get("minecraft:geometry")); m = comp.get("minecraft:material_instances", base.get("minecraft:material_instances"))
                if not m: continue
                if isinstance(g, dict): g = g["identifier"]
                look = (g, tuple(sorted((k, v["texture"]) for k, v in m.items() if isinstance(v, dict))))
                if look not in looks: looks.append(look)
            shows[b["description"]["identifier"]] = looks
    return geo, files, shows

def faces(geo, look):
    """every face of a look: (texture key, u0, v0, u1, v1 as parts of the texture, model dots wide, high, cube, face)"""
    g, mats = look; mats = dict(mats); G = geo.get(g)
    if G is None:                                               # a full block: each face the whole picture
        for k in set(mats.values()): yield k, 0, 0, 1, 1, 16, 16, None, None
        return
    tw, th = G["description"]["texture_width"], G["description"]["texture_height"]
    for b in G["bones"]:
        for c in b.get("cubes", []):
            s = c["size"]
            for f, u in c["uv"].items() if isinstance(c["uv"], dict) else ():
                x, y = u["uv"]; w, h = u["uv_size"]; fw, fh = (s[0], s[2]) if f in ("up", "down") else (s[2], s[1]) if f in ("east", "west") else (s[0], s[1])
                yield mats.get(u.get("material_instance", f), mats.get("*")), min(x, x + w) / tw, min(y, y + h) / th, max(x, x + w) / tw, max(y, y + h) / th, fw, fh, c, f

def simplify(pics, rects):
    """pics: {name: RGBA array}, rects: {name: [(x0, y0, x1, y1, dots per model dot)]} -> {name: RGBA array}"""
    allp = np.concatenate([p[p[..., 3] > 0][:, :3] for p in pics.values()]); cols, n = np.unique(allp, axis=0, return_counts=True)
    own, c = palette(cols, n, GENTLE.get(next(iter(pics)), MERGE)); look = {tuple(k): v for k, v in zip(cols.tolist(), own.tolist())}; L = lab(c); new = lively(c); out = {}
    for name, p in pics.items():
        h, w = p.shape[:2]; ix = np.array([look.get(tuple(q[:3]), -1) if q[3] else -1 for q in p.reshape(-1, 4).tolist()]).reshape(h, w)
        least = {}                                              # one piece on several faces: the face that shows its dots biggest counts
        for *r, d in rects.get(name, []): least[tuple(r)] = min(d, least.get(tuple(r), 1e9))
        for x0, y0, x1, y1, d in sorted([(*r, d) for r, d in least.items()], key=lambda r: -(r[2] - r[0]) * (r[3] - r[1])):
            a = ix[y0:y1, x0:x1]
            for _ in range(3):                                  # the smallest specks first, then what they left
                todo = []
                for v in np.unique(a[a >= 0]):
                    lb, k = ndimage.label(a == v)
                    if k: todo += [(s, int(v), lb, i + 1) for i, s in enumerate(ndimage.sum_labels(np.ones_like(lb), lb, range(1, k + 1))) if s < SPECK * d * d + .01]
                if not todo: break
                hit = 0
                for s, v, lb, i in sorted(todo, key=lambda t: (t[0], t[1], t[3])):
                    m = lb == i; ring = ndimage.binary_dilation(m) & ~m; r = a[ring]; r = r[(r >= 0) & (r != v)]
                    if not len(r) or (a[m] != v).any(): continue
                    to = int(np.bincount(r).argmax()); far = np.sqrt((((L[to] - L[v]) * [.8, 1, 1]) ** 2).sum())
                    if far > SMALL_PARTS.get(name, STANDS_OUT) and (s >= TINY * d * d or name in SMALL_PARTS): continue
                    a[m] = to; hit += 1
                if not hit: break
        o = p.copy(); ok = ix >= 0; o[..., :3][ok] = new[ix[ok]]; o[..., :3][~ok] = p[..., :3][~ok]; out[name] = o
    return out

def work(z):
    geo, files, shows = read(z); rects = {}; size = {}
    for bid, looks in shows.items():
        for look in looks:
            for k, u0, v0, u1, v1, fw, fh, _, _ in faces(geo, look):
                f = files[k]
                if f not in size: size[f] = Image.open(io.BytesIO(z.read("CookingPlus_RP/%s.png" % f))).size
                W, H = size[f]; r = [int(np.floor(u0 * W + 1e-6)), int(np.floor(v0 * H + 1e-6)), int(np.ceil(u1 * W - 1e-6)), int(np.ceil(v1 * H - 1e-6))]
                d = max(1.0, min((u1 - u0) * W / max(fw, .1), (v1 - v0) * H / max(fh, .1)))
                rects.setdefault(os.path.basename(f), []).append((*r, round(d, 2)))
    for f in json.loads(z.read("CookingPlus_RP/textures/flipbook_textures.json")):       # moving ones: every picture like the first
        k = os.path.basename(files[f["atlas_tile"]]); n = os.path.basename(f["flipbook_texture"]); size["textures/blocks/" + n] = None; H = size[files[f["atlas_tile"]]][1]
        rects[n] = [(a, b + H * i, c, e + H * i, d) for i in range(len(f["frames"])) for a, b, c, e, d in rects[k]]
    pics = {os.path.basename(f): np.array(Image.open(io.BytesIO(z.read("CookingPlus_RP/%s.png" % f))).convert("RGBA")) for f in sorted(size)}
    grouped = {n for g in GROUPS for n in g}; out = {}
    for g in GROUPS + [[n] for n in pics if n not in grouped]: out.update(simplify({n: pics[n] for n in g}, rects))
    return pics, out, geo, files, shows

def main():
    z = zipfile.ZipFile(SRC); pics, out, *_ = work(z)
    base = json.loads(z.read("CookingPlus_RP/manifest.json"))["header"]; v = ".".join(map(str, VER))
    man = {"format_version": 2, "header": {"name": "Cooking Plus Bare Bones v" + v, "description": "The simple look for Cooking Plus v%s. Put it ABOVE Cooking Plus in Resource Packs." % ".".join(map(str, base["version"])),
           "uuid": "c0face01-0b0e-4a10-9b00-c0000000b0e5", "version": VER, "min_engine_version": base["min_engine_version"]},
           "modules": [{"type": "resources", "uuid": "c0face01-0b0f-4a10-9b00-c0000000b0e6", "version": VER}]}
    with zipfile.ZipFile(DST, "w", zipfile.ZIP_DEFLATED) as o:
        def put(n, b): i = zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0)); i.compress_type = zipfile.ZIP_DEFLATED; i.external_attr = 0o644 << 16; o.writestr(i, b)
        put("manifest.json", json.dumps(man, indent=1))
        for n in sorted(out):
            im = Image.fromarray(out[n]); im = im if out[n][..., 3].min() < 255 else im.convert("RGB"); b = io.BytesIO(); im.save(b, "PNG", optimize=True); put("textures/blocks/%s.png" % n, b.getvalue())
    print("wrote %s: %d textures, %d bytes" % (os.path.basename(DST), len(out), os.path.getsize(DST)))
if __name__ == "__main__": main()
