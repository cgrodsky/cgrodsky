#!/usr/bin/env python3
"""Cooking Plus - turns the block models Cam sent (v0.20.4) into the files the build packs.

    python3 cooking-plus/build/import_models.py [--check]

Reads (his files, untouched, in cooking-plus/assets/uploads/):
    water_filter.bbmodel, knife_block.bbmodel, waffle_iron.bbmodel   Blockbench projects with the texture inside
    Cooking_Plus_Chocolate_Fountain_Assets.zip                two Blockbench projects (off / on), 8 pictures of
                                                              flowing chocolate, 7 item pictures
    cooking_plus_assets_and_recipes.zip                       Java block models + flat 16 x 16 textures
                                                              (coffee_machine, air_fryer, air_fryer_active)
    Cooking_Plus_Slushy_Animation.zip                         two Blockbench projects (empty / running), 16 pictures
                                                              of moving ice
    cooking_plus_blockbench_complete.zip                      Java block models + textures of five more machines
                                                              (deep fryer, stand mixer, pasta press,
                                                              popcorn maker)
    cooking_plus_all_placeable_models.zip                     the NAMES of the 170 placeable foods. (Its models were
                                                              eight plain box shapes with flat squares on them; Cam:
                                                              "None of these look accurate", "can u fix bbmodels".)
Reads as well:
    cooking-plus/food-bbmodels/<name>.bbmodel                 the 170 foods sculpted anew (build/foods/make_foods.py)
Writes into cooking-plus/build/ (kept in git, so the build itself needs none of the above):
    cp_<block>.geo.json, cp_<block>*.png, imported_blocks.json (sizes for the block files)
and the fountain's item pictures into cooking-plus/items/ (cp_<name>.png).
--check writes nothing and says whether the files in build/ are what this script would write.

WHAT IS DONE TO HIS MODELS (nothing is redrawn, no part is added or left out):
  * A Blockbench model is written the way Blockbench's own "Export Bedrock Geometry" writes it
    (X mirrored, the up / down faces turned) - so it looks in the game as it does in his Blockbench window.
    (The .geo.json files inside the fountain zip were NOT made that way: they are left-right mirrored
    against his Blockbench model, so the Blockbench projects are used.)
  * The game rounds every number of a block model to one decimal place. His models have parts thinner
    than that (a rivet 0.045 thick, a strip 0.03 thick) and faces that lie a few hundredths in front of
    one another. So every number is rounded HERE, all faces of a model together (snap_boxes): no part ends
    up without thickness, and a face that lies in front of another stays in front, a tenth apart.
  * Blocks are drawn "opaque" (alpha_test is cut off at a distance and leaves pinholes at face edges, see
    CLAUDE.md). For that the unused, see-through part of a texture is filled with the colours next to it.
    Every pixel a face shows is left as he painted it (checked below). The one exception is the Coffee
    Machine: he painted its pot as glass (partly see-through), so that block is drawn "blend" and its
    picture keeps his alpha - like the Blender jar and the Microwave door.
  * A Java model has one flat texture per face. Bedrock wants one picture per block: his 16 x 16 textures
    are laid side by side, unchanged, and every face is pointed at its own tile.
"""
import glob, io, json, os, sys, zipfile, base64, hashlib
from decimal import Decimal, ROUND_HALF_UP, ROUND_FLOOR
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
UP = os.path.normpath(os.path.join(HERE, "..", "assets", "uploads"))
FOODS = os.path.normpath(os.path.join(HERE, "..", "food-bbmodels"))
ITEMS = os.path.normpath(os.path.join(HERE, "..", "items"))
FACES = ("north", "east", "south", "west", "up", "down")
TENTH = Decimal("0.1")
LIMIT_MOVED = Decimal("0.25")       # the furthest a face may be moved by the rounding (a quarter of a pixel; looked at below)
# How far it really is (a review measured it against his exact numbers): 83 - 87 of 100 faces within 0.05, the
# furthest 0.11 (the fountain's coatings and falling sheets, the Slushy Maker's tank posts). A face that must
# stay in front of another is pushed OUTWARD, so parts that are equal in his file can end 0.1 apart in size:
# the fountain's top-tier sheets are 0.3 thick and those of the two lower tiers 0.2 (his: 0.18), the Slushy
# Maker's outer tank posts 0.4 wide and the inner ones 0.3 (his: 0.38). No part is lost and none changes sides.

# ---------------------------------------------------------------- numbers
def tenth(v):
    """v rounded to one decimal place (halves away from zero), as a Decimal."""
    d = Decimal(repr(float(v)))
    return d.quantize(TENTH, rounding=ROUND_HALF_UP) if d >= 0 else -((-d).quantize(TENTH, rounding=ROUND_HALF_UP))

def exact(v):
    return Decimal(repr(float(v)))

def snap_boxes(boxes, centred=(True, False, True)):
    """One model: see snap_models."""
    (snapped,), moved = snap_models([boxes], centred)
    return snapped, moved

def snap_models(models, centred=(True, False, True)):
    """models: one list of boxes [(from, to)] in his numbers per model. Returns (per model [(lo, hi)] on the grid of
    tenths, the furthest a face moved). Several models are given together when the game shows one in place of the
    other (the fountain switched off / on): a position that both have then lands on the same tenth in both, so
    no part moves when the block is switched. Which faces must stay apart is asked of each model by itself.

    Plain rounding is not enough: his models are built from faces that lie a few hundredths in front of, or
    behind, one another (a rivet 0.045 proud of a handle, a sheet of chocolate 0.05 in front of a tier). Rounded
    one by one such faces land in the SAME plane - the game then draws now one, now the other (flicker) - or a
    thin part gets no thickness at all. So along each axis all the face positions of the model are rounded
    TOGETHER, keeping their order, and two positions that must not meet stay a tenth apart:
      * the two sides of one part (no part without thickness);
      * two faces that look the same way and lie over each other, where the front one can be seen
        (the front one stays in front).
    Worked from the middle of the block outwards (x, z) and from the floor upwards (y), so a model that is
    the same left and right stays so. Faces that he put in ONE plane stay in one plane (the rounding adds no
    such pair and takes none of his away on purpose)."""
    outs = [[[[None, None] for _ in range(3)] for _ in boxes] for boxes in models]; moved = Decimal(0)
    for ax in range(3):
        o1, o2 = [i for i in range(3) if i != ax]
        apart = set(); allvals = set()                        # (smaller, larger): must end at least a tenth apart
        for boxes in models: _apart(boxes, ax, o1, o2, apart, allvals)
        vals = sorted(allvals); x = {}
        before = {v: [a for a, b in apart if b == v] for v in vals}; after = {v: [b for a, b in apart if a == v] for v in vals}
        if centred[ax]: up = [v for v in vals if v >= 0]; down = [v for v in reversed(vals) if v < 0]
        else: up = vals; down = []
        prev = None
        for v in up:
            t = tenth(v)
            if prev is not None: t = max(t, x[prev])
            for a in before[v]:
                if a in x: t = max(t, x[a] + TENTH)
            x[v] = t; prev = v
        prev = up[0] if up else None
        for v in down:
            t = tenth(v)
            if prev is not None: t = min(t, x[prev])
            for b in after[v]: t = min(t, x[b] - TENTH)
            x[v] = t; prev = v
        for a, b in apart: assert x[b] - x[a] >= TENTH, (ax, a, b, x[a], x[b])
        for a, b in zip(vals, vals[1:]): assert x[a] <= x[b]
        for v in vals: moved = max(moved, abs(x[v] - v))
        for boxes, out in zip(models, outs):
            for i, (f, t) in enumerate(boxes): out[i][ax] = [x[exact(f[ax])], x[exact(t[ax])]]
    return [[([c[0][0], c[1][0], c[2][0]], [c[0][1], c[1][1], c[2][1]]) for c in out] for out in outs], moved

def _apart(boxes, ax, o1, o2, apart, allvals):
    """Adds to `apart` the pairs of positions of ONE model along axis `ax` that must stay a tenth apart, and to
    `allvals` all its positions."""
    n = len(boxes)
    lo = [exact(f[ax]) for f, t in boxes]; hi = [exact(t[ax]) for f, t in boxes]
    allvals.update(lo); allvals.update(hi)
    for i in range(n):
        assert hi[i] > lo[i], (i, ax)
        apart.add((lo[i], hi[i]))
    def over(i, j):
        return all(boxes[i][0][o] < boxes[j][1][o] and boxes[j][0][o] < boxes[i][1][o] for o in (o1, o2))
    fb = [([float(v) for v in f], [float(v) for v in t]) for f, t in boxes]
    def seen(owner, plane, sign, i, j):
        """Can the face of part `owner` at `plane` be seen where parts i and j lie over each other?
        (Not if that piece of it is inside a third part - then nothing can flicker there.)"""
        r = [(max(fb[i][0][o], fb[j][0][o]), min(fb[i][1][o], fb[j][1][o])) for o in (o1, o2)]
        for u in range(5):
            for w in range(5):
                q = [0.0, 0.0, 0.0]; q[ax] = plane + sign * 1e-4
                q[o1] = r[0][0] + (r[0][1] - r[0][0]) * (u + 0.5) / 5; q[o2] = r[1][0] + (r[1][1] - r[1][0]) * (w + 0.5) / 5
                if not any(k != owner and all(fb[k][0][d] < q[d] < fb[k][1][d] for d in range(3)) for k in range(n)): return True
        return False
    for i in range(n):
        for j in range(i + 1, n):
            if not over(i, j): continue
            if lo[i] != lo[j]:                            # two faces looking down the axis: the outer one is the smaller
                if seen(i if lo[i] < lo[j] else j, float(min(lo[i], lo[j])), -1, i, j): apart.add((min(lo[i], lo[j]), max(lo[i], lo[j])))
            if hi[i] != hi[j]:
                if seen(i if hi[i] > hi[j] else j, float(max(hi[i], hi[j])), 1, i, j): apart.add((min(hi[i], hi[j]), max(hi[i], hi[j])))

def num(d):
    f = float(d)
    return int(f) if f == int(f) else round(f, 1)

# ---------------------------------------------------------------- Blockbench (Bedrock, per-face UV)
def bb_boxes(bb): return [(e["from"], e["to"]) for e in bb["elements"]]

def bb_cubes(bb, name, snapped=None, open_faces=False):
    """(cubes, how far the furthest face was moved by the rounding). Cubes as a Bedrock geometry file wants them.
    `snapped` = (boxes, moved) when the model was rounded together with another one (snap_models)."""
    assert bb["meta"]["model_format"] == "bedrock" and bb["meta"].get("box_uv") is False, name
    for e in bb["elements"]:
        assert e.get("type", "cube") == "cube", (name, e.get("name"))
        assert not any(abs(r) > 1e-9 for r in e.get("rotation", [0, 0, 0])), (name, e.get("name"), "a turned part")
        assert not e.get("inflate"), (name, e.get("name"), "inflate")
    snapped, moved = snapped if snapped is not None else snap_boxes(bb_boxes(bb))
    cubes = []
    for e, (lo, hi) in zip(bb["elements"], snapped):
        size = [hi[i] - lo[i] for i in range(3)]
        cube = {"origin": [num(-(lo[0] + size[0])), num(lo[1]), num(lo[2])], "size": [num(s) for s in size], "uv": {}}
        for f in FACES:
            fd = e["faces"][f]
            if open_faces and fd.get("texture") is None: continue            # a side nobody can see
            assert fd.get("texture") is not None and not fd.get("rotation"), (name, e.get("name"), f)
            u1, v1, u2, v2 = fd["uv"]
            assert all(float(v) == int(v) for v in fd["uv"]) and u2 > u1 and v2 > v1, (name, e.get("name"), f, fd["uv"])
            o, s = [int(u1), int(v1)], [int(u2 - u1), int(v2 - v1)]
            if f in ("up", "down"): o, s = [o[0] + s[0], o[1] + s[1]], [-s[0], -s[1]]
            cube["uv"][f] = {"uv": o, "uv_size": s}
        cubes.append(cube)
    return cubes, moved

def bb_texture(bb):
    assert len(bb["textures"]) == 1
    return Image.open(io.BytesIO(base64.b64decode(bb["textures"][0]["source"].split(",", 1)[1]))).convert("RGBA")

# ---------------------------------------------------------------- Java block model (flat textures)
def java_cubes(model, tiles, name):
    """A Java block model (0..16 in the block, one whole texture per face) as Bedrock cubes; `tiles` says where
    each of its textures lies in the one picture the Bedrock block gets: {"#key": (x, y)}."""
    for e in model["elements"]: assert not e.get("rotation"), (name, e.get("name"))
    # Java counts from the block's corner, Bedrock from its middle (x, z)
    snapped, moved = snap_boxes([([e["from"][0] - 8, e["from"][1], e["from"][2] - 8], [e["to"][0] - 8, e["to"][1], e["to"][2] - 8]) for e in model["elements"]])
    assert moved <= Decimal("0.05"), (name, moved)             # his Java models sit on halves and quarters: plain rounding at most
    cubes = []
    for e, (lo, hi) in zip(model["elements"], snapped):
        size = [hi[i] - lo[i] for i in range(3)]
        cube = {"origin": [num(-(lo[0] + size[0])), num(lo[1]), num(lo[2])], "size": [num(s) for s in size], "uv": {}}
        for f in FACES:
            fd = e["faces"][f]
            assert fd["uv"] == [0, 0, 16, 16] and not fd.get("rotation"), (name, e.get("name"), f)
            tx, ty = tiles[fd["texture"]]
            o, s = [tx, ty], [16, 16]
            if f in ("up", "down"): o, s = [o[0] + s[0], o[1] + s[1]], [-s[0], -s[1]]
            cube["uv"][f] = {"uv": o, "uv_size": s}
        cubes.append(cube)
    return cubes

# ---------------------------------------------------------------- pictures
def shown_mask(cubes, w, h):
    """Which pixels of a w x h texture some face shows."""
    m = Image.new("L", (w, h), 0)
    for c in cubes:
        for f, u in c["uv"].items():
            x0, y0 = u["uv"]; x1, y1 = x0 + u["uv_size"][0], y0 + u["uv_size"][1]
            box = (min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))
            assert 0 <= box[0] < box[2] <= w and 0 <= box[1] < box[3] <= h, (f, u, w, h)
            m.paste(255, box)
    return m

def fill_unused(tex, mask):
    """tex with its see-through pixels filled by the colour of the nearest painted pixel beside them (ring after
    ring), and fully solid. A pixel a face shows must already be solid, and is not touched."""
    w, h = tex.size; src = tex.load(); a = tex.getchannel("A").load(); mk = mask.load()
    for y in range(h):
        for x in range(w):
            assert not (mk[x, y] and a[x, y] != 255), "a face shows a see-through pixel at %d,%d" % (x, y)
    col = {(x, y): src[x, y][:3] for y in range(h) for x in range(w) if a[x, y] == 255}
    assert col, "an empty texture"
    edge = list(col)
    while edge:
        nxt = []
        for (x, y) in edge:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                p = (x + dx, y + dy)
                if 0 <= p[0] < w and 0 <= p[1] < h and p not in col:
                    col[p] = col[(x, y)]; nxt.append(p)
        edge = nxt
    out = Image.new("RGB", (w, h))
    out.putdata([col[(x, y)] for y in range(h) for x in range(w)])
    chk, o = tex.convert("RGB").load(), out.load()
    for y in range(h):
        for x in range(w):
            if mk[x, y]: assert chk[x, y] == o[x, y], (x, y)       # what a face shows is his pixel, untouched
    return out

def tile_sheet(pngs, glass=False):
    """His flat 16 x 16 textures side by side (two in a row), unchanged. Returns (picture, [(x, y) of each]).
    glass: one of them is partly see-through on purpose (the coffee pot) - then the picture keeps his alpha and
    the block is drawn "blend", like the Blender jar and the Microwave door."""
    cols = 2; rows = (len(pngs) + 1) // 2
    sheet = Image.new("RGBA", (16 * cols, 16 * rows), (0, 0, 0, 255)); at = []
    for i, im in enumerate(pngs):
        im = im.convert("RGBA"); lo = im.getchannel("A").getextrema()[0]
        assert im.size == (16, 16) and (lo == 255 or (glass and lo >= 100)), "a flat 16 x 16 texture, solid unless it is glass"
        p = (16 * (i % cols), 16 * (i // cols)); sheet.paste(im, p); at.append(p)
    if len(pngs) % cols: sheet.paste(pngs[0].convert("RGBA"), (16, 16 * (rows - 1)))   # the spare tile (no face shows it): the first texture again
    return (sheet if glass else sheet.convert("RGB")), at

# ---------------------------------------------------------------- files
def geo_text(ident, tw, th, cubes, bounds):
    w = max(bounds[3] - bounds[0], bounds[5] - bounds[2]) / 16.0; hgt = (bounds[4] - bounds[1]) / 16.0
    desc = {"identifier": ident, "texture_width": tw, "texture_height": th,
            "visible_bounds_width": max(2, int(w + 1.999)), "visible_bounds_height": max(2, int(hgt + 1.999)),
            "visible_bounds_offset": [0, round((bounds[1] + bounds[4]) / 32.0, 2), 0]}
    out = ["{", ' "format_version": "1.12.0",', ' "minecraft:geometry": [', "  {", '   "description": %s,' % json.dumps(desc),
           '   "bones": [', "    {", '     "name": "root",', '     "pivot": [0, 0, 0],', '     "cubes": [']
    for i, c in enumerate(cubes):
        uv = ", ".join("%s: %s" % (json.dumps(f), json.dumps(c["uv"][f])) for f in FACES if f in c["uv"])
        out.append('      {"origin": %s, "size": %s, "uv": {%s}}%s' % (json.dumps(c["origin"]), json.dumps(c["size"]), uv, "," if i < len(cubes) - 1 else ""))
    out += ["     ]", "    }", "   ]", "  }", " ]", "}", ""]
    return "\n".join(out)

def bounds_of(cubes):
    lo = [min(c["origin"][i] for c in cubes) for i in range(3)]
    hi = [max(c["origin"][i] + c["size"][i] for c in cubes) for i in range(3)]
    return [round(v, 1) for v in lo + hi]

def box_of(b):
    """The box a player bumps into / points at: the model's outline, kept inside the block."""
    lo = [max(-8.0, b[0]), max(0.0, b[1]), max(-8.0, b[2])]; hi = [min(8.0, b[3]), min(16.0, b[4]), min(8.0, b[5])]
    return {"origin": [num(Decimal(repr(v))) for v in lo], "size": [num(Decimal(repr(round(hi[i] - lo[i], 1)))) for i in range(3)]}

def png_bytes(im):
    buf = io.BytesIO(); im.save(buf, "PNG", optimize=False); return buf.getvalue()

MACHINES = {      # his machine models of cooking_plus_blockbench_complete.zip -> their textures; True = one of them is glass
    "deep_fryer": (("deep_fryer_side", "cooking_oil", "fryer_basket"), False), "stand_mixer": (("stand_mixer_side", "stand_mixer_bowl"), False),
    "pasta_press": (("pasta_press_iron", "pasta_press_brass"), False),
    "popcorn_maker": (("popcorn_maker_top", "popcorn_maker_glass"), True)}

# ---- moving textures (v0.20.5). The game copies EVERY picture of a moving texture into its big block picture,
# again and again, whether the block is in sight or not. Up to v0.20.4 that was 256 x 256 dots each time although
# only 4 - 5 of 100 dots move. So the faces that move get a small texture of their own; the rest stands still.
def place(sizes):
    """a small picture for pieces of these sizes (w, h): (W, H, [(x, y)]); equal pieces are the caller's business"""
    order = sorted(range(len(sizes)), key=lambda i: (-sizes[i][1], -sizes[i][0], i))
    for W, H in ((16, 16), (32, 32), (64, 32), (64, 64), (128, 64), (128, 128), (256, 128), (256, 256)):
        used = [[False] * W for _ in range(H)]; at = [None] * len(sizes)
        for i in order:
            w, h = sizes[i]
            hit = next(((x, y) for y in range(H - h + 1) for x in range(W - w + 1) if not used[y][x] and not used[y + h - 1][x + w - 1] and not any(used[b][a] for b in range(y, y + h) for a in range(x, x + w))), None)
            if hit is None: break
            at[i] = hit
            for b in range(hit[1], hit[1] + h):
                for a in range(hit[0], hit[0] + w): used[b][a] = True
        else: return W, H, at
    raise AssertionError("the pieces do not fit")
def rect(u):
    """the piece of the texture a face shows: x0, y0, x1, y1"""
    x0, y0 = u["uv"]; x1, y1 = x0 + u["uv_size"][0], y0 + u["uv_size"][1]; return min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)
def point(u, x, y, w, h, inst=None, fx=1, fy=1):
    """the same face showing the piece at x, y instead (turned the same way); fx, fy: the piece lies in a smaller texture"""
    sx, sy = (1 if v > 0 else -1 for v in u["uv_size"])
    n = {"uv": [(x if sx > 0 else x + w) * fx, (y if sy > 0 else y + h) * fy], "uv_size": [sx * w * fx, sy * h * fy]}
    if inst: n["material_instance"] = inst
    return n
def sheet_of(rects, pics):
    """the pieces `rects` of every picture in `pics` laid into small pictures: ([picture], {rect: (x, y)}, W, H)"""
    rects = sorted(set(rects)); W, H, at = place([(r[2] - r[0], r[3] - r[1]) for r in rects]); out = []
    for im in pics:
        o = Image.new("RGBA", (W, H), (0, 0, 0, 0)); [o.paste(im.crop(r), a) for r, a in zip(rects, at)]; out.append(o)
    return out, dict(zip(rects, at)), W, H
def solid(im):
    """the dots no face shows filled in, nothing see-through"""
    m = im.getchannel("A").point(lambda v: 255 if v else 0); return fill_unused(im, m)
def hide_covered(cubes):
    """takes away the faces nobody can see: those that lie wholly against or inside another (solid) part"""
    B = [([Decimal(repr(float(v))) for v in c["origin"]], [Decimal(repr(float(c["origin"][i]))) + Decimal(repr(float(c["size"][i]))) for i in range(3)]) for c in cubes]; gone = 0
    for i, c in enumerate(cubes):
        lo, hi = B[i]
        for f, (ax, up) in {"west": (0, 1), "east": (0, 0), "down": (1, 0), "up": (1, 1), "north": (2, 0), "south": (2, 1)}.items():     # (file x is mirrored: west = +x)
            if f not in c["uv"]: continue
            at = hi[ax] if up else lo[ax]
            if any(k != i and all(l[a] <= lo[a] and h[a] >= hi[a] for a in range(3) if a != ax) and (l[ax] <= at < h[ax] if up else l[ax] < at <= h[ax]) for k, (l, h) in enumerate(B)): del c["uv"][f]; gone += 1
    return gone

ON_PLATE = """arepa brownie burrito donut empanada falafel french_fries granola_bar gyro hot_dog macaron muffin onion_rings pizza_slice rice_cake
samosa shawarma sushi taco waffle edamame bagel brioche challah ciabatta cinnamon_roll croissant english_muffin focaccia garlic_bread naan pita pretzel
sourdough_boule blue_cheese brie_wheel butter_block cheese_wheel banana_1 banana_2 banana_3 banana_4 banana_peeled avocado bell_pepper blackberry
blueberry cranberry broccoli cabbage cauliflower cherry cocoa_pod cocoa_pod_cut coconut corn cucumber orange peach plum tomato pear mango lemon lime
kiwi dragonfruit pomegranate onion garlic eggplant radish strawberry raspberry pineapple""".split()
def vending():
    """The Vending Machine as it was, its texture packed tight: 2048 x 1024 dots with 79 of 100 never shown -> only what
    is shown, dot for dot. (It alone was half of all the dots in the game's block picture.)"""
    geo = json.load(open(os.path.join(HERE, "vending_source.geo.json"), encoding="utf-8")); im = Image.open(os.path.join(HERE, "vending_source.png")).convert("RGBA")
    uvs = [u for b in geo["minecraft:geometry"][0]["bones"] for c in b["cubes"] for u in c["uv"].values()]; G = 8; kinds = {}
    for u in uvs:
        r = tuple(int(v) for v in rect(u)); assert all(v % G == 0 for v in r), r; p = im.crop(r); kinds.setdefault((p.size, p.tobytes()), p)
    ks = sorted(kinds, key=lambda k: (-k[0][1], -k[0][0], k[1])); W, H, at = place([(k[0][0] // G, k[0][1] // G) for k in ks]); W, H = W * G, H * G; new = Image.new("RGBA", (W, H), (0, 0, 0, 0)); where = {}
    for k, (x, y) in zip(ks, at): new.paste(kinds[k], (x * G, y * G)); where[k] = (x * G, y * G)
    for u in uvs:
        p = im.crop(tuple(int(v) for v in rect(u))); n = point(u, *where[(p.size, p.tobytes())], *p.size); u["uv"], u["uv_size"] = n["uv"], n["uv_size"]
    geo["minecraft:geometry"][0]["description"].update(texture_width=W, texture_height=H)
    return {"cp_vending.geo.json": (json.dumps(geo, indent=1) + "\n").encode(), "cp_vending.png": png_bytes(new)}

# ---- the two filled cups (v0.20.5). He sent an empty cup only; these are HIS cup and HIS slush put together: the
# dots inside the cup are taken from the slush of his Slushy Maker, the outline and the shine stay.
CUP_ROWS = {3: (6, 11), 4: (6, 11), 5: (5, 12), 6: (6, 11), 9: (7, 12), 10: (7, 12), 11: (7, 11), 12: (7, 11), 13: (7, 11), 14: (7, 11), 15: (7, 10)}
def cups(tex, red_at, blue_at):
    out = {}; cup = Image.open(os.path.join(ITEMS, "cp_empty_slushy_cup.png")).convert("RGBA")
    for name, (x0, y0) in (("red", red_at), ("blue", blue_at)):
        im = cup.copy()
        for y, (a, b) in CUP_ROWS.items():
            for x in range(a, b + 1): im.putpixel((x, y), tex.getpixel((x0 + (x - 5), y0 + (y - 3) % 9))[:3] + (255,))
        out["items/cp_%s_slushy.png" % name] = png_bytes(im)
    return out

def fill_gaps(tex, mask):
    """like fill_unused, for a picture whose faces may be see-through (glass): the dots no face shows get the
    colour of the nearest dot a face shows"""
    w, h = tex.size; src, mk = tex.load(), mask.load(); col = {(x, y): src[x, y] for y in range(h) for x in range(w) if mk[x, y]}; edge = list(col)
    while edge:
        nxt = []
        for (x, y) in edge:
            for p in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= p[0] < w and 0 <= p[1] < h and p not in col: col[p] = col[(x, y)]; nxt.append(p)
        edge = nxt
    out = Image.new("RGBA", (w, h)); out.putdata([col[(x, y)] for y in range(h) for x in range(w)])
    return out if min(v[3] for v in col.values()) < 255 else out.convert("RGB")

def make():
    """{file name in build/ (or 'items/<name>'): bytes}"""
    out, meta = {}, {}
    def block(key, cubes, tw, th, note):
        b = bounds_of(cubes)
        assert b[3] - b[0] <= 30 and b[4] - b[1] <= 30 and b[5] - b[2] <= 30, (key, b)
        assert min(b[0], b[2]) >= -22 and max(b[3], b[5]) <= 22 and b[1] >= -14 and b[4] <= 30, (key, b)
        assert all(min(c["size"]) >= 0.1 for c in cubes), key
        out["cp_%s.geo.json" % key] = geo_text("geometry.cp_" + key, tw, th, cubes, b).encode()
        meta[key] = {"parts": len(cubes), "bounds": b, "box": box_of(b), "from": note}

    # --- his two Blockbench models
    for key in ("water_filter", "knife_block"):
        bb = json.load(open(os.path.join(UP, key + ".bbmodel"), encoding="utf-8"))
        cubes, moved = bb_cubes(bb, key); tex = bb_texture(bb)
        assert tex.size == (bb["resolution"]["width"], bb["resolution"]["height"]) and moved <= LIMIT_MOVED, (key, moved)
        hide_covered(cubes); block(key, cubes, tex.size[0], tex.size[1], key + ".bbmodel")
        meta[key]["moved"] = round(float(moved), 2)
        out["cp_%s.png" % key] = png_bytes(fill_unused(tex, shown_mask(cubes, *tex.size)))

    # --- his Waffle Iron (v0.20.7; it took the place of the one in the older zip): a Blockbench project of the kind
    #     "Java block" with several textures inside. There a face's numbers count in sixteenths of its texture, whatever
    #     the texture's size. Every piece a face shows goes dot by dot into one small picture.
    bb = json.load(open(os.path.join(UP, "waffle_iron.bbmodel"), encoding="utf-8")); assert bb["meta"]["model_format"] == "java_block"
    pics = [Image.open(io.BytesIO(base64.b64decode(t["source"].split(",", 1)[1]))).convert("RGBA") if t.get("source") else None for t in bb["textures"]]
    flat = {"meta": {"model_format": "bedrock", "box_uv": False}, "elements": []}; big = Image.new("RGBA", (max(p.size[0] for p in pics if p), sum(p.size[1] for p in pics if p)), (0, 0, 0, 0)); row = {}; y = 0
    for i, p in enumerate(pics):
        if p: big.paste(p, (0, y)); row[i] = y; y += p.size[1]
    for e in bb["elements"]:                                   # Java counts from the block's corner, Bedrock from its middle (x, z)
        n = dict(e, **{"from": [e["from"][0] - 8, e["from"][1], e["from"][2] - 8], "to": [e["to"][0] - 8, e["to"][1], e["to"][2] - 8], "faces": {}})
        for f, fd in e["faces"].items():
            i = fd["texture"]; k = pics[i].size[0] / 16.0; u = [v * k for v in fd["uv"]]
            n["faces"][f] = dict(fd, uv=[u[0], u[1] + row[i], u[2], u[3] + row[i]])
        flat["elements"].append(n)
    cubes, moved = bb_cubes(flat, "waffle_iron"); assert moved == 0; hide_covered(cubes)
    (small,), at, W, H = sheet_of([rect(u) for c in cubes for u in c["uv"].values()], [big])
    for c in cubes:
        for f, u in c["uv"].items(): r = rect(u); c["uv"][f] = point(u, *at[r], r[2] - r[0], r[3] - r[1])
    block("waffle_iron", cubes, W, H, "waffle_iron.bbmodel"); out["cp_waffle_iron.png"] = png_bytes(fill_unused(small, shown_mask(cubes, W, H)))

    # --- the Chocolate Fountain and the Slushy Maker: a still model and a running one, whose texture is
    #     several pictures one under the other (the game plays them: textures/flipbook_textures.json)
    def pair(a, b):
        """The still and the running model of one block, rounded together: what both have stays where it is
        when the block is switched."""
        (sa, sb), moved = snap_models([bb_boxes(a), bb_boxes(b)])
        return (sa, moved), (sb, moved)
    def still(key, bb, note, snapped):
        cubes, moved = bb_cubes(bb, key, snapped); tex = bb_texture(bb)
        tw, th = bb["resolution"]["width"], bb["resolution"]["height"]
        assert moved <= LIMIT_MOVED and tex.size == (tw, th), (key, moved, tex.size)
        block(key, cubes, tw, th, note); meta[key]["moved"] = round(float(moved), 2)
        hide_covered(cubes); block(key, cubes, tw, th, note); meta[key]["moved"] = round(float(moved), 2)
        out["cp_%s.png" % key] = png_bytes(fill_unused(tex, shown_mask(cubes, tw, th)))
    def running(key, bb, frames, strip_png, snapped):
        """(cubes, [picture], width, height): his running model, its long texture cut into its pictures"""
        cubes, moved = bb_cubes(bb, key, snapped); tex = bb_texture(bb); tw, th = bb["resolution"]["width"], bb["resolution"]["height"]
        assert moved <= LIMIT_MOVED and tex.size == (tw, th * frames), (key, moved, tex.size)
        assert tex.tobytes() == Image.open(io.BytesIO(strip_png)).convert("RGBA").tobytes(), key   # the strip in the zip = the one inside his Blockbench file
        return cubes, [tex.crop((0, th * k, tw, th * (k + 1))) for k in range(frames)], tw, th, moved
    def moving_faces(cubes, pics):
        """the pieces of the texture that are not the same in every picture"""
        return {r for c in cubes for u in c["uv"].values() for r in [rect(u)] if any(p.crop(r).tobytes() != pics[0].crop(r).tobytes() for p in pics[1:])}
    def strip_of(key, small, W, H):
        """writes the first picture (cp_<key>.png) and all of them one under the other (cp_<key>_frames.png)"""
        st = Image.new("RGB", (W, H * len(small)))
        for k, im in enumerate(small): st.paste(solid(im), (0, H * k))
        out["cp_%s_frames.png" % key] = png_bytes(st); out["cp_%s.png" % key] = png_bytes(st.crop((0, 0, W, H))); meta["moving_" + key] = {"frames": len(small), "size": [W, H]}
    z = zipfile.ZipFile(os.path.join(UP, "Cooking_Plus_Chocolate_Fountain_Assets.zip")); zn = "Cooking_Plus_Chocolate_Fountain_Assets.zip / "
    f_off, f_on = json.loads(z.read("chocolate_fountain_off.bbmodel").decode("utf-8")), json.loads(z.read("chocolate_fountain_on.bbmodel").decode("utf-8"))
    s_off, s_on = pair(f_off, f_on)
    still("chocolate_fountain_off", f_off, zn + "chocolate_fountain_off.bbmodel", s_off)
    cubes, pics, tw, th, moved = running("chocolate_fountain_on", f_on, 8, z.read("chocolate_fountain_on_flow.png"), s_on)
    hide_covered(cubes); move = moving_faces(cubes, pics); small, at, W, H = sheet_of(move, pics)
    for c in cubes:
        for f, u in c["uv"].items():
            r = rect(u)
            if r in move: c["uv"][f] = point(u, at[r][0], at[r][1], r[2] - r[0], r[3] - r[1], "flow", num(Decimal(tw) / W), num(Decimal(th) / H))
    block("chocolate_fountain_on", cubes, tw, th, zn + "chocolate_fountain_on.bbmodel"); meta["chocolate_fountain_on"]["moved"] = round(float(moved), 2)
    out["cp_chocolate_fountain_on.png"] = png_bytes(fill_unused(pics[0], shown_mask([{"uv": {f: u for f, u in c["uv"].items() if "material_instance" not in u}} for c in cubes], tw, th)))
    strip_of("chocolate_flow", small, W, H)
    sz = zipfile.ZipFile(os.path.join(UP, "Cooking_Plus_Slushy_Animation.zip")); sn = "Cooking_Plus_Slushy_Animation.zip / "
    m_off, m_on = json.loads(sz.read("slushy_maker_empty.bbmodel").decode("utf-8")), json.loads(sz.read("slushy_maker_animated.bbmodel").decode("utf-8"))
    s_off, s_on = pair(m_off, m_on)
    # The Slushy Maker (v0.20.5): two tanks, each 0..4 cups full, so 25 models: slushy_r<red>b<blue>. All parts and
    # all dots are his: the machine and the slush of the full model, the stirrers of the empty one (they show when the
    # slush is low), the lights of the empty one while it is switched off. Lower slush = his block of slush cut off above.
    full, pics, tw, th, moved = running("slushy_maker", m_on, 16, sz.read("resource_pack_files/textures/blocks/slushy_maker_animated.png"), s_on)
    empty, _ = bb_cubes(m_off, "slushy_maker_empty", s_off); etex = bb_texture(m_off); spot = lambda c: (tuple(c["origin"]), tuple(c["size"]))
    move = moving_faces(full, pics); of_empty = {spot(c): c for c in empty}; in_full = {spot(c) for c in full}
    wet = [c for c in full if any(rect(u) in move for u in c["uv"].values())]; body = [c for c in full if spot(c) in of_empty]; stir = [c for c in empty if spot(c) not in in_full]
    bits = [c for c in full if c not in wet and c not in body]; assert (len(body), len(wet), len(bits), len(stir)) == (75, 12, 12, 10), (len(body), len(wet), len(bits), len(stir))
    dry = []                                                    # (part, face, piece while on, piece while off)
    for c in body + bits + stir:
        for f, u in c["uv"].items():
            on = off = None
            if c in stir: on = off = etex.crop(rect(u))
            else:
                on = pics[0].crop(rect(u)); off = etex.crop(rect(of_empty[spot(c)]["uv"][f])) if c in body else on
                assert on.size == off.size, (spot(c), f)
            dry.append((c, f, on, off))
    kinds = {}
    for c, f, on, off in dry: kinds.setdefault((on.size, on.tobytes(), off.tobytes()), (on, off))
    ks = sorted(kinds); W, H, at = place([k[0] for k in ks]); where = dict(zip(ks, at)); two = [Image.new("RGBA", (W, H), (0, 0, 0, 0)) for _ in (0, 1)]
    for k in ks: [im.paste(kinds[k][i], where[k]) for i, im in enumerate(two)]
    out["cp_slushy_maker_on.png"], out["cp_slushy_maker_off.png"] = (png_bytes(solid(im)) for im in two)
    small, wat, sw, sh = sheet_of({rect(u) for c in wet for u in c["uv"].values()}, pics); fx, fy = num(Decimal(W) / sw), num(Decimal(H) / sh)
    strip_of("slush_moving", small, sw, sh); out["cp_slush_still.png"] = png_bytes(solid(small[0]))
    new_uv = {}
    for c, f, on, off in dry: new_uv[(id(c), f)] = point(c["uv"][f], *where[(on.size, on.tobytes(), off.tobytes())], *on.size)
    ROWS = {4: 10, 3: 7, 2: 5, 1: 3}                            # how many of the 10 rows of dots of his slush stand in the tank (two rows a pixel)
    def tank(red, level):
        """the parts that stand in one tank"""
        mine = lambda c: (c["origin"][0] < 0) == red            # (file x is mirrored: the red tank, left as seen from the front, is at -x)
        got = [c for c in stir if mine(c)] if level <= 2 else []
        cubes = [{"origin": c["origin"], "size": c["size"], "uv": {f: new_uv[(id(c), f)] for f in c["uv"]}} for c in got + ([c for c in bits if mine(c)] if level >= 2 else [])]
        for c in wet if level else []:
            if not mine(c): continue
            top = c["size"][1] < 1; o, s = list(c["origin"]), list(c["size"]); rows = ROWS[level]; uv = {}
            if top: o[1] = num(Decimal(repr(float(o[1]))) - Decimal(10 - rows) / 2)
            else: s[1] = num(Decimal(rows) / 2)
            for f, u in c["uv"].items():
                x, y = wat[rect(u)]; r = rect(u); w, h = r[2] - r[0], r[3] - r[1]
                if not top and f not in ("up", "down"): y, h = y + h - rows, rows
                uv[f] = point(u, x, y, w, h, "slush", fx, fy)
            cubes.append({"origin": o, "size": s, "uv": uv})
        return cubes
    for r in range(5):
        for b in range(5):
            cubes = [{"origin": c["origin"], "size": c["size"], "uv": {f: new_uv[(id(c), f)] for f in c["uv"]}} for c in body] + tank(True, r) + tank(False, b)
            hide_covered(cubes); block("slushy_r%db%d" % (r, b), cubes, W, H, sn + "slushy_maker_animated.bbmodel + slushy_maker_empty.bbmodel")
    side = {r: wat[rect([c for c in wet if (c["origin"][0] < 0) == r and c["size"][1] == 5][0]["uv"]["north"])] for r in (True, False)}
    out.update(cups(small[0], (side[True][0], side[True][1] + 1), (side[False][0], side[False][1] + 1))); out.update(vending())
    # what runs out of a broken machine: flat pieces of the same moving slush, 1 - 3 px high
    for name, red in (("red", True), ("blue", False)):
        c = [c for c in wet if (c["origin"][0] < 0) == red and c["size"][1] == 5][0]; x, y = wat[rect(c["uv"]["up"])]
        for h in (1, 2, 3):
            uv = {f: {"uv": [x, y] if f != "up" else [x + 10, y + 10], "uv_size": [10, h] if f not in ("up", "down") else [-10, -10] if f == "up" else [10, 10]} for f in FACES if f != "down"}
            block("slush_%s_%d" % (name, h), [{"origin": [-8, 0, -8], "size": [16, h, 16], "uv": uv}], sw, sh, "the slush of slushy_maker_animated.bbmodel")
    for n in sorted(x for x in z.namelist() if x.startswith("items/") and x.endswith(".png")):
        name = os.path.basename(n)[:-4]
        if name == "strawberry": continue            # the mod has had his Strawberry (cp:strawberry) since the sprite sheets: that one stays
        im = Image.open(io.BytesIO(z.read(n))); assert im.size == (16, 16), n
        out["items/cp_%s.png" % name] = z.read(n)    # byte for byte

    # --- his Java models from the assets pack
    a = zipfile.ZipFile(os.path.join(UP, "cooking_plus_assets_and_recipes.zip"))
    def jtex(n): return Image.open(io.BytesIO(a.read("assets/cookingplus/textures/block/%s.png" % n)))
    def jmodel(n): return json.loads(a.read("assets/cookingplus/models/block/%s.json" % n).decode("utf-8"))
    def tiles_for(model, at_by_name):
        return {"#" + k: at_by_name[v.split("/")[-1]] for k, v in model["textures"].items() if k != "particle"}
    # Coffee Machine: side, front, carafe
    names = ["coffee_machine_side", "coffee_machine_front", "coffee_machine_carafe"]
    sheet, at = tile_sheet([jtex(n) for n in names], glass=True); m = jmodel("coffee_machine")
    block("coffee", java_cubes(m, tiles_for(m, dict(zip(names, at))), "coffee"), sheet.size[0], sheet.size[1], "cooking_plus_assets_and_recipes.zip / coffee_machine.json")
    out["cp_coffee.png"] = png_bytes(sheet); meta["coffee"]["render"] = "blend"
    # Air Fryer: the same model twice, only the front texture differs (idle / active)
    idle, act = jmodel("air_fryer"), jmodel("air_fryer_active")
    assert idle["elements"] == act["elements"] and {k: v for k, v in idle["textures"].items() if k != "front"} == {k: v for k, v in act["textures"].items() if k != "front"}
    for suffix, model, front in (("", idle, "air_fryer_front_idle"), ("_on", act, "air_fryer_front_active")):
        names = [front, "air_fryer_side", "air_fryer_top", "air_fryer_bottom"]
        sheet, at = tile_sheet([jtex(n) for n in names])
        by = dict(zip(names, at))
        if not suffix: block("air_fryer", java_cubes(model, tiles_for(model, by), "air_fryer"), sheet.size[0], sheet.size[1], "cooking_plus_assets_and_recipes.zip / air_fryer.json + air_fryer_active.json")
        else: assert java_cubes(model, tiles_for(model, by), "air_fryer") == java_cubes(idle, tiles_for(idle, dict(zip(["air_fryer_front_idle"] + names[1:], at))), "air_fryer")
        out["cp_air_fryer%s.png" % suffix] = png_bytes(sheet)

    # --- his five other machines (sent long before, never in the mod up to v0.20.4)
    cz = zipfile.ZipFile(os.path.join(UP, "cooking_plus_blockbench_complete.zip"))
    for key, (names, glass) in MACHINES.items():
        m = json.loads(cz.read("assets/cookingplus/models/block/%s.json" % key).decode("utf-8"))
        sheet, at = tile_sheet([Image.open(io.BytesIO(cz.read("assets/cookingplus/textures/block/%s.png" % n))) for n in names], glass=glass)
        cubes = java_cubes(m, tiles_for(m, dict(zip(names, at))), key)
        if glass: cubes.sort(key=lambda c: min(sheet.convert("RGBA").getpixel((min(u["uv"][0], u["uv"][0] + u["uv_size"][0]) + 8, min(u["uv"][1], u["uv"][1] + u["uv_size"][1]) + 8))[3] for u in c["uv"].values()) < 255)   # solid parts first, then glass
        block(key, cubes, sheet.size[0], sheet.size[1], "cooking_plus_blockbench_complete.zip / %s.json" % key)
        out["cp_%s.png" % key] = png_bytes(sheet)
        if glass: meta[key]["render"] = "blend"

    # --- the 170 placeable foods: the names from his zip, the models from food-bbmodels/
    fz = zipfile.ZipFile(os.path.join(UP, "cooking_plus_all_placeable_models.zip"))
    foods = sorted(os.path.basename(n)[:-5] for n in fz.namelist() if "/models/block/" in n and n.endswith(".json")); assert len(foods) == 170
    extra = sorted(os.path.basename(p)[:-8] for p in glob.glob(os.path.join(FOODS, "*.bbmodel")) if os.path.basename(p).startswith(("ware_", "spill_"))); assert len(extra) == 15, extra   # the empty dishes and the plates with a spilled drink
    for name in foods + extra:
        bb = json.load(open(os.path.join(FOODS, name + ".bbmodel"), encoding="utf-8")); boxes = bb_boxes(bb)
        assert all(float(v) * 2 == int(float(v) * 2) for b in boxes for p in b for v in p), name          # everything lies on half pixels: nothing to round
        cubes, moved = bb_cubes(bb, name, ([[[Decimal(repr(float(v))) for v in p] for p in b] for b in boxes], 0), open_faces=True); tex = bb_texture(bb)
        assert tex.size == (bb["resolution"]["width"], bb["resolution"]["height"]), name
        block("food_" + name, cubes, tex.size[0], tex.size[1], "food-bbmodels/%s.bbmodel" % name)
        b = meta["food_" + name]["bounds"]; assert min(b[0], b[2]) >= -8 and max(b[3], b[5]) <= 8 and b[1] == 0 and b[4] <= 16, (name, b)
        pic = fill_gaps(tex, shown_mask(cubes, *tex.size)); out["cp_placed_%s.png" % name] = png_bytes(pic)
        if pic.mode == "RGBA": meta["food_" + name]["render"] = "blend"
    meta["foods"] = foods; meta["spills"] = [n[6:] for n in extra if n.startswith("spill_")]
    sys.path.insert(0, os.path.join(HERE, "foods")); import foodkit
    for c in meta["spills"]:                                    # their item pictures: the plate seen from above
        im = foodkit.draw(json.load(open(os.path.join(FOODS, "spill_%s.bbmodel" % c), encoding="utf-8")), 320, 180, 50, 18).crop((16, 50, 304, 275)).resize((32, 25), Image.NEAREST).convert("RGBA"); bg = im.getpixel((0, 0)); ic = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        [ic.putpixel((x, y + 4), im.getpixel((x, y))) for y in range(25) for x in range(32) if im.getpixel((x, y)) != bg]; out["items/cp_spilled_plate_%s.png" % c] = png_bytes(ic)
    # A food that has no dish of its own stands on the plate: the plate's parts under it, the food 1 px higher.
    pg = json.loads(out["cp_food_ware_plate.geo.json"])["minecraft:geometry"][0]; pw, ph = (pg["description"][k] for k in ("texture_width", "texture_height"))
    for name in ON_PLATE:
        g = json.loads(out["cp_food_%s.geo.json" % name])["minecraft:geometry"][0]; tw, th = (g["description"][k] for k in ("texture_width", "texture_height")); cubes = g["bones"][0]["cubes"]
        for c in cubes: c["origin"][1] = num(Decimal(repr(float(c["origin"][1]))) + 1)
        fx, fy = num(Decimal(tw) / pw), num(Decimal(th) / ph)
        for c in pg["bones"][0]["cubes"]: cubes.append({"origin": list(c["origin"]), "size": list(c["size"]), "uv": {f: {"uv": [u["uv"][0] * fx, u["uv"][1] * fy], "uv_size": [u["uv_size"][0] * fx, u["uv_size"][1] * fy], "material_instance": "dish"} for f, u in c["uv"].items()}})
        r = meta["food_" + name].get("render"); block("food_" + name, cubes, tw, th, meta["food_" + name]["from"] + " on ware_plate.bbmodel"); meta["food_" + name]["dish"] = True
        if r: meta["food_" + name]["render"] = r
    out["imported_blocks.json"] = (json.dumps(meta, indent=1, sort_keys=True) + "\n").encode()
    return out

def main():
    files = make(); check = "--check" in sys.argv[1:]; bad = 0
    for name in sorted(files):
        path = os.path.join(ITEMS, name[6:]) if name.startswith("items/") else os.path.join(HERE, name)
        if check:
            same = os.path.exists(path) and open(path, "rb").read() == files[name]
            if not same: bad += 1; print("DIFFERENT:", name)
        else:
            open(path, "wb").write(files[name])
            print("wrote %-44s %6d bytes  %s" % (name, len(files[name]), hashlib.sha256(files[name]).hexdigest()[:12]))
    if check: print("--- the files in build/ are what import_models.py writes" if not bad else "--- %d file(s) differ: run import_models.py" % bad)
    return 1 if bad else 0

if __name__ == "__main__":
    sys.exit(main())
