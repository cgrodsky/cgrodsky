#!/usr/bin/env python3
"""Cooking Plus - turns the block models Cam sent (v0.20.4) into the files the build packs.

    python3 cooking-plus/build/import_models.py [--check]

Reads (his files, untouched, in cooking-plus/assets/uploads/):
    water_filter.bbmodel, knife_block.bbmodel                 Blockbench projects with the texture inside
    Cooking_Plus_Chocolate_Fountain_Assets.zip                two Blockbench projects (off / on), 8 pictures of
                                                              flowing chocolate, 7 item pictures
    cooking_plus_assets_and_recipes.zip                       Java block models + flat 16 x 16 textures
                                                              (coffee_machine, air_fryer, air_fryer_active)
    Cooking_Plus_Slushy_Animation.zip                         two Blockbench projects (empty / running), 16 pictures
                                                              of moving ice
    cooking_plus_all_placeable_models.zip                     170 Java block models (placeable foods, 8 shapes)
    cooking_plus_all_block_textures.zip                       their 16 x 16 textures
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
import io, json, os, sys, zipfile, base64, hashlib
from decimal import Decimal, ROUND_HALF_UP, ROUND_FLOOR
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
UP = os.path.normpath(os.path.join(HERE, "..", "assets", "uploads"))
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

def bb_cubes(bb, name, snapped=None):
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
        uv = ", ".join("%s: %s" % (json.dumps(f), json.dumps(c["uv"][f])) for f in FACES)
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

# His food models by the textures they name: (the name of the shape here, which of the textures is the food's own)
FOOD_SHAPES = {("food", "plate"): ("plate", "food"), ("bowl", "food"): ("bowl", "food"), ("cup", "liquid"): ("cup", "liquid"),
               ("fruit",): ("fruit", "fruit"), ("bread",): ("bread", "bread"), ("body", "lid"): ("jar", "body"),
               ("cheese",): ("cheese", "cheese"), ("glass", "liquid"): ("glass", "liquid")}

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
        block(key, cubes, tex.size[0], tex.size[1], key + ".bbmodel")
        meta[key]["moved"] = round(float(moved), 2)
        out["cp_%s.png" % key] = png_bytes(fill_unused(tex, shown_mask(cubes, *tex.size)))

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
        out["cp_%s.png" % key] = png_bytes(fill_unused(tex, shown_mask(cubes, tw, th)))
    def running(key, bb, note, frames, strip_png, strip_name, snapped):
        cubes, moved = bb_cubes(bb, key, snapped); tex = bb_texture(bb)
        tw, th = bb["resolution"]["width"], bb["resolution"]["height"]
        assert moved <= LIMIT_MOVED and tex.size == (tw, th * frames), (key, moved, tex.size)
        assert tex.tobytes() == Image.open(io.BytesIO(strip_png)).convert("RGBA").tobytes(), key   # the strip in the zip = the one inside his Blockbench file
        block(key, cubes, tw, th, note); meta[key]["moved"] = round(float(moved), 2); meta[key]["frames"] = frames
        mask = shown_mask(cubes, tw, th); strip = Image.new("RGB", tex.size)
        for k in range(frames):
            strip.paste(fill_unused(tex.crop((0, th * k, tw, th * (k + 1))), mask), (0, th * k))
        out["cp_%s.png" % strip_name] = png_bytes(strip)
        out["cp_%s.png" % key] = png_bytes(strip.crop((0, 0, tw, th)))      # the first picture: the block's texture until the game starts the strip
    z = zipfile.ZipFile(os.path.join(UP, "Cooking_Plus_Chocolate_Fountain_Assets.zip")); zn = "Cooking_Plus_Chocolate_Fountain_Assets.zip / "
    f_off, f_on = json.loads(z.read("chocolate_fountain_off.bbmodel").decode("utf-8")), json.loads(z.read("chocolate_fountain_on.bbmodel").decode("utf-8"))
    s_off, s_on = pair(f_off, f_on)
    still("chocolate_fountain_off", f_off, zn + "chocolate_fountain_off.bbmodel", s_off)
    running("chocolate_fountain_on", f_on, zn + "chocolate_fountain_on.bbmodel", 8, z.read("chocolate_fountain_on_flow.png"), "chocolate_fountain_on_flow", s_on)
    sz = zipfile.ZipFile(os.path.join(UP, "Cooking_Plus_Slushy_Animation.zip")); sn = "Cooking_Plus_Slushy_Animation.zip / "
    m_off, m_on = json.loads(sz.read("slushy_maker_empty.bbmodel").decode("utf-8")), json.loads(sz.read("slushy_maker_animated.bbmodel").decode("utf-8"))
    s_off, s_on = pair(m_off, m_on)
    still("slushy_maker_empty", m_off, sn + "slushy_maker_empty.bbmodel", s_off)
    running("slushy_maker", m_on, sn + "slushy_maker_animated.bbmodel", 16, sz.read("resource_pack_files/textures/blocks/slushy_maker_animated.png"), "slushy_maker_animated", s_on)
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

    # --- his 170 placeable foods: Java models in eight shapes, each with its own 16 x 16 texture (and, for five
    #     of the shapes, a second one that all foods of the shape share: plate, bowl, cup, lid, glass)
    fz = zipfile.ZipFile(os.path.join(UP, "cooking_plus_all_placeable_models.zip"))
    tz = zipfile.ZipFile(os.path.join(UP, "cooking_plus_all_block_textures.zip"))
    def ftex(n): return tz.read("assets/cookingplus/textures/block/%s.png" % n)
    shapes, foods = {}, {}
    for n in sorted(fz.namelist()):
        if "/models/block/" not in n or not n.endswith(".json"): continue
        name = os.path.basename(n)[:-5]; m = json.loads(fz.read(n).decode("utf-8"))
        keys = tuple(sorted(k for k in m["textures"] if k != "particle"))
        shape, own = FOOD_SHAPES[keys]
        assert m["textures"][own] == "cookingplus:block/" + name == m["textures"]["particle"], name
        shared = [k for k in keys if k != own]; assert len(shared) <= 1
        order = [own] + shared                                    # the food's own texture is the left tile, the shared one the right
        if shape not in shapes:
            cubes = java_cubes(m, {"#" + k: (16 * i, 0) for i, k in enumerate(order)}, name)
            shapes[shape] = (m["elements"], [m["textures"][k] for k in shared])
            block("food_" + shape, cubes, 16 * len(order), 16, "cooking_plus_all_placeable_models.zip, the %s shape" % shape)
        assert shapes[shape] == (m["elements"], [m["textures"][k] for k in shared]), (name, "not the shape of the others")
        pngs = [ftex(m["textures"][k].split("/")[-1]) for k in order]
        ims = [Image.open(io.BytesIO(b)) for b in pngs]
        glass = any(im.convert("RGBA").getchannel("A").getextrema()[0] < 255 for im in ims)
        if len(ims) == 1: out["cp_placed_%s.png" % name] = pngs[0]          # one texture: his file, byte for byte
        else:
            sheet, at = tile_sheet(ims, glass=glass); assert at == [(0, 0), (16, 0)] and sheet.size == (32, 16)
            out["cp_placed_%s.png" % name] = png_bytes(sheet)
        if glass: meta["food_" + shape]["render"] = "blend"
        foods[name] = shape
    assert len(foods) == 170 and len(shapes) == 8, (len(foods), len(shapes))
    for name, shape in foods.items(): assert (meta["food_" + shape].get("render") == "blend") == (shape == "glass"), name
    meta["foods"] = foods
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
