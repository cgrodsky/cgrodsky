#!/usr/bin/env python3
"""Check the block models of the built add-on without a game.
usage: python3 cooking-plus/tools/blocks/check_blocks.py <cooking-plus.mcaddon> [--old <older .mcaddon>]

FOR A RELEASE ALWAYS GIVE --old (the add-on of the last release). Only then the rest poses, the textures
and the block files are held against what players already have. Without it the run says so in plain words.

Why: Mojang's dedicated server reads only the behaviour pack. A model that is missing, too big, cut from
the wrong place of its texture or moving the wrong way shows up only in the game - and a model that is
too big hides EVERY custom block in its 16x16x16 piece of the world. So this reads the add-on file itself:
  0. the file: one behaviour pack and one resource pack, no file name twice, every JSON file of the
     blocks and models can be read and names nothing twice, block textures are PNG files only, and none
     of the files this checker cannot read is there (FILES_NOT_READ)
  1. every model a block (or one of its states) asks for is in the resource pack, exactly once; the game's
     own models only by a name the game really has
  2. a moving machine ("cp:anim") has the states 0..15, one model per state, and a state changes nothing
     but the model
  3. size: at most 30 px along one axis and at most 14 px outside the block (turned parts included;
     measured by others on Windows 1.26.70.3: 31 px / 15 px outside are not drawn)
  4. faces and textures: every part has all six faces, each cut from inside the block's texture, not from
     a see-through corner and not with a size of 0; every texture a block or one of its states asks for
     is there; every PNG of the add-on can be read to its last pixel
  5. numbers have at most one decimal place where the generators made them (the game rounds to that)
  6. what every one of the 16 pictures of a moving machine SHOWS, against tables typed in by hand below:
     which parts move, how far, which way, and that nothing else changes
  7. how far the fastest part moves from one picture to the next (smoothness), with a limit per machine;
     the steps 0 -> 1 (a movement starts) and 14 -> 0 (it ends) are measured too
  8. with --old: picture 0 of every machine, every other block model, every block texture and every
     block file are the same as in the older add-on, apart from a short list typed in by hand below
Needs Python 3 and Pillow (to read the PNG files).
"""
import copy, hashlib, io, itertools, json, math, sys, zipfile
try:
    from PIL import Image
except Exception:                                             # said in plain words in main()
    Image = None

LIMIT_LEN, OUTSIDE = 30.0, 14.0
MOVING = ["cp:blender", "cp:toaster", "cp:microwave", "cp:oven", "cp:teapot", "cp:fridge"]
SWING = {"cp:fridge"}          # played 0,1..15 and back (cp_main.js: animate(..., swing)); the others go 1..15,1..15,...
FACES = ["north", "south", "east", "west", "up", "down"]

# =====================================================================================================
# TABLES TYPED IN BY HAND
# Every number from here to the next line of "=" was typed in by hand, after looking at the add-on of
# v0.20.3 part by part. Nothing here is worked out from the generators (build_<machine>.py): a checker
# that takes its answers from the thing it checks proves nothing.
# If a movement, a model or a texture is changed ON PURPOSE, change its entry here in the same step -
# and look at the new pictures first (cpmodel.sheet), because this file only knows what was typed in.
# =====================================================================================================

# The game's own models a block may ask for by name. (All this add-on uses is the full cube.)
GAME_MODELS = {"minecraft:geometry.full_block", "minecraft:geometry.cross"}

# Model files: the kinds of file this checker can read. ("1.8.0" and "1.10.0" are an older layout.)
MODEL_FORMATS = {"1.12.0", "1.14.0", "1.16.0", "1.19.30", "1.21.0"}

# Ways of drawing a block that the game knows.
RENDER_METHODS = {"opaque", "double_sided", "blend", "alpha_test", "alpha_test_single_sided",
                  "blend_to_opaque", "alpha_test_to_opaque", "alpha_test_single_sided_to_opaque"}

# What a part and a face may be made of. Anything else (inflate, mirror, a turned bone, ...) would make
# the sizes measured here wrong, so it is refused until somebody teaches this checker about it.
PART_WORDS = {"origin", "size", "uv", "pivot", "rotation"}
FACE_WORDS = {"uv", "uv_size"}
BONE_WORDS = {"name", "pivot", "cubes"}

# Files of the resource pack that can change how blocks look and that this add-on does not have today.
# This checker does not read them: if one is added, the checker must learn to read it first.
FILES_NOT_READ = {"blocks.json", "textures/flipbook_textures.json"}

# Faces that are cut from a fully see-through piece of the texture ON PURPOSE: (part, face).
# The Vending Machine has these nine (up / down / east faces of six small parts behind its window); they
# are the same in v0.20.2. A see-through face is simply not drawn, so list one only if that is wanted.
HIDDEN_FACES = {"geometry.cp_vending": {(2, "up"), (2, "down"), (3, "east"), (6, "up"), (6, "down"), (7, "east"),
                                        (10, "up"), (10, "down"), (11, "east")}}

# How many parts picture 0 (the machine at rest) has. Pictures 1..15 have the same number - only the
# Teapot gets parts on top: its puffs of steam.
PARTS = {"cp:blender": 15, "cp:toaster": 11, "cp:microwave": 18, "cp:oven": 1, "cp:teapot": 13, "cp:fridge": 13}

# Names for the parts that are talked about in the messages (the number is the part's place in the file).
PART_NAMES = {
    "cp:fridge": {8: "the milk", 10: "the door", 11: "the door handle", 12: "the screen on the door"},
    "cp:microwave": {0: "the back wall", 2: "the ceiling", 13: "the plate", 14: "the food", 15: "the glass door",
                     16: "the door handle", 17: "the door lip"},
    "cp:blender": {3: "the drink", 4: "the swirl on the drink", 5: "blade 1", 6: "blade 2", 7: "the lower jar",
                   8: "the upper jar", 9: "the lid", 10: "the knob"},
    "cp:toaster": {0: "the body", 6: "toast slice 1", 7: "toast slice 2", 8: "the lever", 9: "the lever knob"},
    "cp:oven": {0: "the oven"},
    "cp:teapot": {4: "the lid", 5: "the dome of the lid", 6: "the knob", 9: "the spout tip"},
}

# ---- Fridge: how far the door stands open in each picture (degrees around the hinge; 0 = shut,
#      below 0 = opening OUT of the fridge). Door, handle and screen turn together around one hinge.
FRIDGE_DOOR = [0, -1, -4, -9, -16, -24, -33, -43, -53, -63, -72, -80, -87, -92, -95, -96]
FRIDGE_HINGE = [-6, 14, 6]

# ---- Microwave and Blender: a full turn per round, 24 degrees per picture (picture 15 is back at 0).
TURN_24 = [0, 24, 48, 72, 96, 120, 144, 168, 192, 216, 240, 264, 288, 312, 336, 0]
# ---- Blender: the square swirl on the drink does half a turn per round, 12 degrees per picture.
TURN_12 = [0, 12, 24, 36, 48, 60, 72, 84, 96, 108, 120, 132, 144, 156, 168, 180]
MICROWAVE_PLATE_CENTRE = [-1, 1.25, -2.5]
BLENDER_BLADE_CENTRE = [0, 11.65, 0]

# ---- Microwave: the light inside (the inner face of the back wall and the under side of the ceiling).
#      Three tiles of the texture: dim, middle, bright - one slow pulse per round, dim at rest.
_DIM, _MID, _BRIGHT = [32.5, 32.5], [48.5, 32.5], [0.5, 48.5]
MICROWAVE_LIGHT = [_DIM, _DIM, _DIM, _MID, _MID, _MID, _BRIGHT, _BRIGHT, _BRIGHT, _BRIGHT, _BRIGHT, _MID, _MID, _MID, _DIM, _DIM]

# ---- Blender: the drink. How high it stands, its colour (three tiles), and where the swirl on top of it
#      is (it rides on the drink: its place and the point it turns around go up and down with it).
BLENDER_DRINK_HEIGHT = [5, 5.2, 5.6, 5.9, 6, 5.8, 5.3, 5, 5, 5.3, 5.8, 6, 5.9, 5.6, 5.2, 5]
BLENDER_SWIRL_Y = [16, 16.2, 16.6, 16.9, 17, 16.8, 16.3, 16, 16, 16.3, 16.8, 17, 16.9, 16.6, 16.2, 16]
BLENDER_SWIRL_CENTRE_Y = [16.5, 16.7, 17.1, 17.4, 17.5, 17.3, 16.8, 16.5, 16.5, 16.8, 17.3, 17.5, 17.4, 17.1, 16.7, 16.5]
_PINK, _PURPLE, _VIOLET = [48.5, 0.5], [32.5, 32.5], [48.5, 32.5]
BLENDER_DRINK_COLOUR = [_PINK, _PINK, _PINK, _PURPLE, _PURPLE, _PURPLE, _VIOLET, _VIOLET, _VIOLET, _VIOLET, _VIOLET,
                        _PURPLE, _PURPLE, _PURPLE, _PINK, _PINK]

# ---- Toaster: how high the two slices, the lever and its knob stand. They rise to picture 8 and come
#      down again; picture 15 is down like picture 0. Nothing ever stands lower than at rest.
TOAST_Y = [1, 2.6, 4.1, 5.4, 6.7, 7.7, 8.4, 8.8, 9, 8.8, 8.2, 7.3, 6, 4.5, 2.8, 1]
LEVER_Y = [3, 3.8, 4.5, 5.2, 5.8, 6.3, 6.7, 6.9, 7, 6.9, 6.6, 6.2, 5.5, 4.8, 3.9, 3]
LEVER_KNOB_Y = [5, 5.8, 6.5, 7.2, 7.8, 8.3, 8.7, 8.9, 9, 8.9, 8.6, 8.2, 7.5, 6.8, 5.9, 5]

# ---- Oven: the fire. Picture 0 is off; pictures 1..15 flicker between a low and a high fire and never
#      show "off". Each look is a tile for the top and a tile for the front (the side with the door).
OVEN_FIRE = ["off", "low", "low", "low", "high", "high", "high", "high", "low", "low", "high", "high", "high", "high", "high", "low"]
OVEN_TOP_TILE = {"off": [0, 0], "low": [16, 0], "high": [32, 0]}
OVEN_FRONT_TILE = {"off": [16, 16], "low": [32, 16], "high": [48, 16]}

# ---- Teapot: the steam. A puff leaves the spout in pictures 1, 4 and 7 and rises for 9 pictures.
#      TEAPOT_PUFF: a puff by its age (0 = just out of the spout): where it stands, how big it is (a cube),
#      which steam tile it is cut from. TEAPOT_STEAM: the ages of the puffs each picture shows, oldest
#      first. Picture 0 (at rest) shows none; every other picture shows at least one.
_THICK, _THIN = [0.5, 32.5], [48.5, 16.5]
TEAPOT_PUFF = [([-9.5, 7.2, -0.6], 1.2, _THICK), ([-9.5, 7.9, -0.8], 1.6, _THICK), ([-9.4, 8.6, -0.9], 1.8, _THICK),
               ([-9.3, 9.3, -1], 2.0, _THICK), ([-9.1, 10.2, -1], 2.0, _THICK), ([-8.8, 11.1, -1], 2.0, _THIN),
               ([-8.5, 12, -0.9], 1.8, _THIN), ([-8.2, 12.9, -0.8], 1.6, _THIN), ([-7.8, 14, -0.6], 1.2, _THIN)]
TEAPOT_STEAM = [[], [0], [1], [2], [3, 0], [4, 1], [5, 2], [6, 3, 0], [7, 4, 1], [8, 5, 2], [6, 3], [7, 4], [8, 5], [6], [7], [8]]

# ---- The rules that put the tables above onto the parts: (what changes, which parts, table).
#      "turn"  = degrees around the upright axis      "centre" = the point a part turns around (all pictures)
#      "y"     = how high the part stands             "centre_y" = how high that point is
#      "height"= how tall the part is                 "tile" = which piece of the texture a face shows
#      EVERYTHING that is not named here must be exactly as in picture 0, in all 16 pictures.
MOVES = {
    "cp:fridge": [("turn", (10, 11, 12), FRIDGE_DOOR), ("centre", (10, 11, 12), FRIDGE_HINGE)],
    "cp:microwave": [("turn", (13, 14), TURN_24), ("centre", (13, 14), MICROWAVE_PLATE_CENTRE),
                     ("tile", ((0, "north"), (2, "down")), MICROWAVE_LIGHT)],
    "cp:blender": [("height", (3,), BLENDER_DRINK_HEIGHT), ("tile", tuple((3, f) for f in FACES), BLENDER_DRINK_COLOUR),
                   ("y", (4,), BLENDER_SWIRL_Y), ("centre_y", (4,), BLENDER_SWIRL_CENTRE_Y), ("turn", (4,), TURN_12),
                   ("turn", (5, 6), TURN_24), ("centre", (5, 6), BLENDER_BLADE_CENTRE)],
    "cp:toaster": [("y", (6, 7), TOAST_Y), ("y", (8,), LEVER_Y), ("y", (9,), LEVER_KNOB_Y)],
    "cp:oven": [("tile", ((0, "up"),), [OVEN_TOP_TILE[f] for f in OVEN_FIRE]),
                ("tile", ((0, "north"),), [OVEN_FRONT_TILE[f] for f in OVEN_FIRE])],
    "cp:teapot": [],               # the pot itself never moves; the steam is in TEAPOT_STEAM
}

# A part that looks the same again after part of a turn (degrees). The Blender's swirl is a plain square.
LOOKS_THE_SAME_EVERY = {("cp:blender", 4): 90}

# How far (px) a part may move between two pictures that follow each other - a little above what each
# machine does today (blender 1.27, toaster 1.80, microwave 1.25, teapot steam 1.19, fridge 2.10; the Oven
# is one cube that never moves, only its fire tiles change).
MAX_STEP = {"cp:blender": 1.3, "cp:toaster": 1.9, "cp:microwave": 1.3, "cp:oven": 0.0, "cp:teapot": 1.2, "cp:fridge": 2.2}

# Parts that come and go. Teapot: the pot is the first 13 parts, every part after that is a puff of steam.
# A puff may only appear at the spout tip and only vanish at the top of its way ("top_y"). When a movement
# ends (picture 14, then the rest pose) the one puff that is left is a step below the top ("end_y").
STEAM = {"cp:teapot": {"from": 13, "spout": (-8.9, 7.8, 0.0), "top_y": 14.0, "end_y": 13.7}}

# ---- Compared with the OLDER add-on (--old). Everything not listed here must be the same as before.
# Picture 0 (the rest pose): (part, face) -> what the face must be cut from NOW.
# One entry: the Microwave's light moved from the outside of its back wall (south) to the inside (north).
REST_CHANGED = {"cp:microwave": {(0, "north"): {"uv": [32.5, 32.5], "uv_size": [15, 15]},
                                 (0, "south"): {"uv": [0.5, 0.5], "uv_size": [15, 15]}}}
# (A texture counts as the same when its file is the same, byte for byte - or, if it was only stored in
# another way, when every dot of the picture is the same.)
# Block files: the pieces that may differ. The six machines went from 5 to 16 values of "cp:anim"; what
# these two pieces must hold now is checked exactly in step 2.
BLOCK_PIECES_CHANGED = {bid: ("states", "permutations") for bid in MOVING}
TEXTURES_CHANGED = {}              # "textures/blocks/<name>.png" -> the sha256 the file must have now
TEXTURE_KEYS_CHANGED = set()       # keys of terrain_texture.json that may differ or be new
NEW_BLOCKS = set()                 # blocks the older add-on did not have
NEW_TEXTURES = set()               # "textures/blocks/<name>.png" files the older add-on did not have
GONE_ON_PURPOSE = set()            # blocks or texture files of the older add-on that were taken out
# =====================================================================================================
# END OF THE HAND-TYPED TABLES
# =====================================================================================================


def rot(p, piv, r, sign=1):
    x, y, z = (p[i] - piv[i] for i in range(3))
    rx, ry, rz = (math.radians(a) * sign for a in r)
    x, z = x * math.cos(ry) + z * math.sin(ry), -x * math.sin(ry) + z * math.cos(ry)
    y, z = y * math.cos(rx) - z * math.sin(rx), y * math.sin(rx) + z * math.cos(rx)
    x, y = x * math.cos(rz) - y * math.sin(rz), x * math.sin(rz) + y * math.cos(rz)
    return (x + piv[0], y + piv[1], z + piv[2])

def corners(c, sign=1):
    o, s = c["origin"], c["size"]
    r = c.get("rotation"); piv = c.get("pivot", [o[i] + s[i] / 2 for i in range(3)])
    pts = [tuple(o[i] + d[i] * s[i] for i in range(3)) for d in itertools.product((0, 1), repeat=3)]
    return [rot(p, piv, r, sign) for p in pts] if r and any(r) else pts

def numbers(v, n):
    """is v a list of n plain numbers?"""
    return isinstance(v, list) and len(v) == n and all(isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) for x in v)

def same(a, b):
    """the same value? (24 and 24.0 are the same; so are two numbers a hair apart)"""
    if isinstance(a, bool) or isinstance(b, bool): return a is b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)): return abs(a - b) < 1e-6
    if isinstance(a, list) and isinstance(b, list): return len(a) == len(b) and all(same(x, y) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict): return set(a) == set(b) and all(same(a[k], b[k]) for k in a)
    return type(a) is type(b) and a == b

def short(v):
    s = json.dumps(v, sort_keys=True) if not isinstance(v, str) else '"%s"' % v
    return s if len(s) <= 90 else s[:87] + "..."

def tree_diff(new, old, path=""):
    """every place where two pieces of JSON differ, in words (new = this add-on, old = the older one)"""
    if isinstance(new, dict) and isinstance(old, dict):
        out = []
        for k in sorted(set(new) | set(old), key=str):
            p = (path + " / " if path else "") + str(k)
            if k not in old: out.append("'%s' is new: %s" % (p, short(new[k])))
            elif k not in new: out.append("'%s' is gone (the older add-on has %s)" % (p, short(old[k])))
            else: out += tree_diff(new[k], old[k], p)
        return out
    if isinstance(new, list) and isinstance(old, list) and len(new) == len(old) and any(isinstance(x, (dict, list)) for x in new + old):
        out = []
        for i, (x, y) in enumerate(zip(new, old)): out += tree_diff(x, y, "%s [%d]" % (path, i))
        return out
    return [] if same(new, old) else ["'%s' is %s, the older add-on has %s" % (path, short(new), short(old))]

def part_problem(c):
    """None if this checker can read the part, else what is wrong with it"""
    if not isinstance(c, dict): return "is not a part"
    if not numbers(c.get("origin"), 3) or not numbers(c.get("size"), 3): return "has no place or size that can be read (three numbers each)"
    if "rotation" in c and not numbers(c["rotation"], 3): return "has a turn that is not three numbers"
    if "pivot" in c and not numbers(c["pivot"], 3): return "has a turning point that is not three numbers"
    more = sorted(set(c) - PART_WORDS)
    if more: return "has '%s', which this checker does not know (its measurements would be wrong)" % "', '".join(more)
    uv = c.get("uv")
    if not isinstance(uv, dict): return "has no list of faces (or one written in a way this checker cannot read)"
    for f in sorted(uv):
        v = uv[f]
        if f not in FACES: return "has a face called '%s'" % f
        if not isinstance(v, dict) or not numbers(v.get("uv"), 2) or not numbers(v.get("uv_size"), 2): return "has a %s face that cannot be read" % f
        more = sorted(set(v) - FACE_WORDS)
        if more: return "has a %s face with '%s', which this checker does not know" % (f, "', '".join(more))
    return None

def read_png(data):
    """-> (the picture as RGBA, None) or (None, what is wrong). The WHOLE file is read, to the last pixel."""
    try:
        if data[:8] != b"\x89PNG\r\n\x1a\n": return None, "is not a PNG file"
        Image.open(io.BytesIO(data)).verify()                  # every piece of the file and its check sums
        im = Image.open(io.BytesIO(data)); im.load()            # every pixel
        return im.convert("RGBA"), None
    except Exception as e:
        return None, "is damaged: it cannot be read as a picture (%s)" % (str(e).split(" <")[0] or type(e).__name__)

class Pack:
    def __init__(self, path):
        self.problems = []                                     # things that could not be read at all
        self.z = zipfile.ZipFile(path); self.names = self.z.namelist()
        self.bp = [n for n in self.names if "_BP/" in n]; self.rp = [n for n in self.names if "_RP/" in n]
        self.geo = {}; self.dups = []; self.broken = {}        # broken: model name -> why it cannot be read
        for n in self.rp:
            if "/models/" in n and n.endswith(".json"):
                doc = self.json(n)
                if not isinstance(doc, dict): continue
                gs = doc.get("minecraft:geometry")
                if not isinstance(gs, list): self.problems.append("model file %s has no 'minecraft:geometry' list" % n); continue
                for g in gs:
                    ident = g.get("description", {}).get("identifier") if isinstance(g, dict) and isinstance(g.get("description"), dict) else None
                    if not isinstance(ident, str): self.problems.append("model file %s holds a model without a name" % n); continue
                    if ident in self.geo: self.dups.append(ident)
                    self.geo[ident] = (n, g, doc.get("format_version"))
                    bones = g.get("bones", [])
                    if not isinstance(bones, list) or any(not isinstance(b, dict) or not isinstance(b.get("cubes", []), list) for b in bones):
                        self.broken[ident] = "its list of parts cannot be read"
        self.blocks = {}; self.block_docs = {}
        for n in self.bp:
            if "/blocks/" in n and n.endswith(".json"):
                doc = self.json(n)
                b = doc.get("minecraft:block") if isinstance(doc, dict) else None
                bid = b.get("description", {}).get("identifier") if isinstance(b, dict) and isinstance(b.get("description"), dict) else None
                if not isinstance(bid, str): self.problems.append("block file %s cannot be read as a block" % n); continue
                if not isinstance(b.get("components", {}), dict) or not isinstance(b.get("permutations", []), list) or \
                   any(not isinstance(p, dict) or not isinstance(p.get("components", {}), dict) for p in b.get("permutations", [])):
                    self.problems.append("block file %s: its components or states cannot be read" % n); continue
                if bid in self.blocks: self.problems.append("the block %s is in two files" % bid)
                self.blocks[bid] = b; self.block_docs[bid] = doc
        tt = [n for n in self.rp if n.endswith("textures/terrain_texture.json")]
        doc = self.json(tt[0]) if tt else {}
        self.terrain_doc = doc if isinstance(doc, dict) else {}
        self.terrain = doc.get("texture_data") if isinstance(doc, dict) and isinstance(doc.get("texture_data"), dict) else {}
        if not self.terrain: self.problems.append("textures/terrain_texture.json (the list of block textures) is missing or cannot be read")
        self.rp_root = self.rp[0].split("_RP/")[0] + "_RP/" if self.rp else ""
        self.pngs = {}

    def json(self, n):
        def once(pairs):                                       # a file that names one thing twice: which one counts?
            d = {}
            for k, v in pairs:
                if k in d: raise ValueError("it holds '%s' twice" % k)
                d[k] = v
            return d
        try: return json.loads(self.z.read(n), object_pairs_hook=once)
        except Exception as e: self.problems.append("%s cannot be read (%s)" % (n, str(e)[:80])); return None

    def models_of(self, b):
        """[(state value or None, geometry identifier)] - the base model and one per permutation"""
        def ident(v): return v if isinstance(v, str) else (v.get("identifier") if isinstance(v, dict) else None)
        out = []
        g = b.get("components", {}).get("minecraft:geometry")
        if g is not None: out.append((None, ident(g)))
        for p in b.get("permutations", []):
            g = p.get("components", {}).get("minecraft:geometry")
            if g is not None: out.append((p.get("condition") if isinstance(p.get("condition"), str) else None, ident(g)))
        return out

    def cubes(self, ident):
        if ident in self.broken: return []
        return [c for bone in self.geo[ident][1].get("bones", []) for c in bone.get("cubes", [])]

    def frame(self, ident):
        """everything of a model file but its parts and its name (to see that 16 pictures differ in nothing else)"""
        n, g, fmt = self.geo[ident]; g = copy.deepcopy(g)
        if isinstance(g.get("description"), dict): g["description"].pop("identifier", None)
        for b in g.get("bones", []) if isinstance(g.get("bones"), list) else []:
            if isinstance(b, dict): b.pop("cubes", None)
        return {"format_version": fmt, "model": g}

    def texture_file(self, key):
        """-> (file name inside the add-on, None) or (None, what is wrong) for a key of terrain_texture.json"""
        t = self.terrain.get(key) if isinstance(key, str) else None
        if not isinstance(t, dict): return None, "texture key %s is not in terrain_texture.json" % short(key)
        f = t.get("textures")
        if isinstance(f, list) and f: f = f[0]
        if isinstance(f, dict): f = f.get("path")
        if not isinstance(f, str): return None, "texture key %s has no file name in terrain_texture.json" % key
        fn = self.rp_root + f + ".png"
        if fn not in self.names: return None, "texture file %s is missing" % fn
        return fn, None

    def png(self, fn):
        if fn not in self.pngs:
            try: self.pngs[fn] = read_png(self.z.read(fn))
            except Exception as e: self.pngs[fn] = (None, "cannot be taken out of the add-on file (%s)" % (str(e)[:80] or type(e).__name__))
        return self.pngs[fn]

    def version(self):
        """the version number in the behaviour pack's manifest as text ("0.20.3"), or None if it cannot be read"""
        try:
            v = json.loads(self.z.read([n for n in self.bp if n.endswith("_BP/manifest.json")][0]))["header"]["version"]
            return ".".join(str(x) for x in v) if isinstance(v, list) and v else (v if isinstance(v, str) and v else None)
        except Exception: return None

def play_steps(bid):
    """the pairs of pictures the game shows one after the other. The Fridge goes 0,1..15 and back the same way.
    The others start 0 -> 1, play 1..15 round after round (15 -> 1) and end 14 -> 0."""
    up = [(i, i + 1) for i in range(15)]
    return up if bid in SWING else up + [(15, 1), (14, 0)]

def apart(x, y):
    """How far two parts are apart: every corner of the one to the nearest corner of the other, the largest
    of those. A square that has turned half a turn is the same picture again, and counts as not moved."""
    cx, cy = corners(x), corners(y)
    return max(max(min(math.dist(p, q) for q in cy) for p in cx), max(min(math.dist(p, q) for q in cx) for p in cy))

def centre(c):
    return [c["origin"][i] + c["size"][i] / 2 for i in range(3)]

def biggest_step(cubes_of, bid, steps):
    """-> (largest move of one part between two pictures that follow each other, where, list of problems)"""
    worst = (0.0, None); problems = []
    st = STEAM.get(bid); limit = MAX_STEP[bid]
    for a, b in steps:
        ca, cb = cubes_of(a), cubes_of(b)
        if st:
            sa, sb = ca[st["from"]:], cb[st["from"]:]; ca, cb = ca[:st["from"]], cb[:st["from"]]
            top = st["end_y"] if (a, b) == (14, 0) else st["top_y"]
            # which puff of picture a is which puff of picture b: the nearest pairs first (a puff only rises a little)
            pairs = sorted((apart(x, y), i, k) for i, x in enumerate(sa) for k, y in enumerate(sb))
            gone, used = set(range(len(sa))), set()
            for d, i, k in pairs:
                if d > limit: break
                if i in gone and k not in used:
                    gone.discard(i); used.add(k)
                    if centre(sb[k])[1] < centre(sa[i])[1]: problems.append("%d->%d: a puff of steam sinks" % (a, b))
                    if d > worst[0]: worst = (d, "%d->%d steam" % (a, b))
            for i in sorted(gone):                            # a puff that is no longer there must have been at the top
                if centre(sa[i])[1] < top - 1e-6: problems.append("%d->%d: a puff of steam vanishes in mid-air (at height %.1f)" % (a, b, centre(sa[i])[1]))
            for i, y in enumerate(sb):                        # every puff that is new in picture b starts at the spout
                if i not in used and math.dist(centre(y), st["spout"]) > 1.0:
                    problems.append("%d->%d: a puff of steam appears away from the spout (at %s)" % (a, b, [round(v, 1) for v in centre(y)]))
        if len(ca) != len(cb): problems.append("%d->%d: the number of parts changes (%d, %d)" % (a, b, len(ca), len(cb))); continue
        for i, (x, y) in enumerate(zip(ca, cb)):
            if x["size"] != y["size"]:                        # a part that changes size (the drink's level): its far corner moves
                d = max(abs(x["size"][k] - y["size"][k]) + abs(x["origin"][k] - y["origin"][k]) for k in range(3))
            else: d = apart(x, y)
            if d > worst[0]: worst = (d, "%d->%d part %d" % (a, b, i))
    return worst[0], worst[1], problems

def part_name(bid, k):
    n = PART_NAMES.get(bid, {}).get(k)
    if n is None and bid in STEAM and k >= STEAM[bid]["from"]: n = "a puff of steam"
    return "part %d (%s)" % (k, n) if n else "part %d" % k

def expected_picture(bid, rest, i):
    """What picture i of a machine must hold: the parts of picture 0 with the changes the hand tables name.
    -> (parts, the set of things that came from a table - everything else is 'as in picture 0')"""
    parts = copy.deepcopy(rest); table = set()
    for what, where, values in MOVES[bid]:
        v = values if what == "centre" else values[i]
        for w in where:
            if what == "tile": k, face = w; parts[k]["uv"][face]["uv"] = list(v); table.add((k, "uv", face))
            elif what == "turn": parts[w]["rotation"] = [0, v, 0]; table.add((w, "rotation"))
            elif what == "centre": parts[w]["pivot"] = list(v); table.add((w, "pivot"))
            elif what == "centre_y": parts[w]["pivot"] = [parts[w]["pivot"][0], v, parts[w]["pivot"][2]]; table.add((w, "pivot"))
            elif what == "y": parts[w]["origin"] = [parts[w]["origin"][0], v, parts[w]["origin"][2]]; table.add((w, "origin"))
            elif what == "height": parts[w]["size"] = [parts[w]["size"][0], v, parts[w]["size"][2]]; table.add((w, "size"))
    if bid == "cp:teapot":
        for age in TEAPOT_STEAM[i]:
            place, size, tile = TEAPOT_PUFF[age]
            table.add((len(parts),))
            parts.append({"origin": list(place), "size": [size, size, size],
                          "uv": {f: {"uv": list(tile), "uv_size": [15, 15]} for f in FACES}})
    return parts, table

WORDS = {"origin": "stands at", "size": "has the size", "pivot": "turns around the point", "rotation": "is turned by"}
def differences(a, e):
    """every way the part a (as it is in the add-on) is not the part e (as it must be): [(what, words)]"""
    out = []
    for key in sorted(set(a) | set(e)):
        if key == "uv": continue
        if key not in a: out.append(((key,), "has no '%s' (it must be %s)" % (key, short(e[key]))))
        elif key not in e: out.append(((key,), "has '%s' %s, which it must not have" % (key, short(a[key]))))
        elif not same(a[key], e[key]): out.append(((key,), "%s %s, it must be %s" % (WORDS.get(key, "has '%s'" % key), short(a[key]), short(e[key]))))
    ua, ue = a.get("uv"), e.get("uv")
    if isinstance(ua, dict) and isinstance(ue, dict):
        for f in FACES + sorted((set(ua) | set(ue)) - set(FACES)):
            if f in ue and f not in ua: out.append((("uv", f), "has no %s face" % f))
            elif f in ua and f not in ue: out.append((("uv", f), "has a %s face it must not have" % f))
            elif f in ua and not same(ua[f], ue[f]):
                out.append((("uv", f), "its %s face is cut from %s (size %s), it must be cut from %s (size %s)" % (
                    f, short(ua[f].get("uv")), short(ua[f].get("uv_size")), short(ue[f].get("uv")), short(ue[f].get("uv_size")))
                    if isinstance(ua[f], dict) and isinstance(ue[f], dict) else "its %s face is %s, it must be %s" % (f, short(ua[f]), short(ue[f]))))
    elif not same(ua, ue): out.append((("uv",), "its faces are not as they must be"))
    return out

def turn_of(c):
    r = c.get("rotation")
    return r[1] if numbers(r, 3) else 0

def what_it_means(bid, pics):
    """Rules in plain words about what each movement must BE (on top of the exact tables): [problem]"""
    out = []
    def has(i, *ks): return all(k < len(pics[i]) for k in ks)
    if bid == "cp:fridge":
        for i in range(16):
            if not has(i, 10, 11, 12): continue
            door = [pics[i][k] for k in (10, 11, 12)]
            if any(not same(c.get("rotation"), door[0].get("rotation")) for c in door):
                out.append("picture %d: door, handle and screen are not turned by the same angle (%s) - they must move as one" % (i, ", ".join(short(c.get("rotation")) for c in door)))
            if any(not same(c.get("pivot"), FRIDGE_HINGE) for c in door):
                out.append("picture %d: door, handle and screen must all turn around the hinge %s, they turn around %s" % (i, FRIDGE_HINGE, ", ".join(short(c.get("pivot")) for c in door)))
            if turn_of(door[0]) > 1e-6: out.append("picture %d: the door is turned by +%g degrees - that is INTO the fridge; it may only open outward (0 or below)" % (i, turn_of(door[0])))
            if i and has(i - 1, 10) and turn_of(door[0]) >= turn_of(pics[i - 1][10]) - 1e-6:
                out.append("picture %d: the door is not further open than in picture %d (picture %d: %g degrees, picture %d: %g degrees) - it must open a bit more with every picture" % (
                    i, i - 1, i, turn_of(door[0]), i - 1, turn_of(pics[i - 1][10])))
    if bid == "cp:toaster":
        for k in (6, 7, 8, 9):
            if not all(has(i, k) for i in range(16)): continue
            ys = [pics[i][k]["origin"][1] for i in range(16)]; name = part_name(bid, k)
            low = [i for i in range(16) if ys[i] < ys[0] - 1e-6]
            if low: out.append("%s stands LOWER than at rest in picture(s) %s (%s, at rest %g) - it must only go up" % (name, low, [ys[i] for i in low], ys[0]))
            if all(abs(y - ys[0]) < 1e-6 for y in ys): out.append("%s never moves" % name)
            elif any(ys[i + 1] <= ys[i] + 1e-6 for i in range(8)) or any(ys[i + 1] >= ys[i] - 1e-6 for i in range(8, 15)):
                out.append("%s must rise from picture 0 to picture 8 and come down from there to picture 15; its heights are %s" % (name, ys))
            if abs(ys[15] - ys[0]) > 1e-6: out.append("%s is not down again in picture 15 (%g, at rest %g): round after round would not join up" % (name, ys[15], ys[0]))
        for i in range(16):
            if has(i, 6, 7) and abs(pics[i][6]["origin"][1] - pics[i][7]["origin"][1]) > 1e-6:
                out.append("picture %d: the two slices of toast are not at the same height (%g and %g)" % (i, pics[i][6]["origin"][1], pics[i][7]["origin"][1]))
    if bid == "cp:teapot":
        n = STEAM[bid]["from"]
        if len(pics[0]) > n: out.append("picture 0 (the rest pose) shows %d puff(s) of steam - a pot at rest must not steam" % (len(pics[0]) - n))
        dry = [i for i in range(1, 16) if len(pics[i]) <= n]
        if dry: out.append("picture(s) %s show no steam at all - every picture of a brewing pot must show at least one puff" % dry)
    if bid == "cp:oven":
        def look(i):
            uv = pics[i][0].get("uv", {}) if pics[i] else {}
            return [uv.get(f, {}).get("uv") for f in ("up", "north")]
        off = [OVEN_TOP_TILE["off"], OVEN_FRONT_TILE["off"]]
        if pics[0] and not same(look(0), off): out.append("picture 0 (the rest pose) does not show the oven OFF (top and front are cut from %s, 'off' is %s)" % (look(0), off))
        cold = [i for i in range(1, 16) if pics[i] and (same(look(i)[0], off[0]) or same(look(i)[1], off[1]))]
        if cold: out.append("picture(s) %s show the oven OFF - while it bakes the fire must never go out" % cold)
    if bid in ("cp:microwave", "cp:blender"):
        a, b = (13, 14) if bid == "cp:microwave" else (5, 6)
        apartp = [i for i in range(16) if has(i, a, b) and not same(turn_of(pics[i][a]), turn_of(pics[i][b]))]
        if apartp: out.append("picture(s) %s: %s and %s are not turned by the same angle - they must turn together" % (apartp, part_name(bid, a), part_name(bid, b)))
    if bid == "cp:microwave" and all(has(i, 0, 2) for i in range(16)):
        for k, f in ((0, "north"), (2, "down")):
            tiles = [pics[i][k].get("uv", {}).get(f, {}).get("uv") for i in range(1, 16)]
            if all(same(t, tiles[0]) for t in tiles): out.append("the light on the %s face of %s is the same in all of the pictures 1..15 - it must pulse" % (f, part_name(bid, k)))
    # parts that turn round and round: the same step every picture, and the round must join up (15 -> 1)
    if bid not in SWING:
        for what, where, values in MOVES[bid]:
            if what != "turn": continue
            for k in where:
                if not all(has(i, k) for i in range(16)): continue
                every = LOOKS_THE_SAME_EVERY.get((bid, k), 360)
                steps = {(i, j): (turn_of(pics[j][k]) - turn_of(pics[i][k])) % every for i, j in [(n, n + 1) for n in range(15)] + [(15, 1)]}
                usual = steps[(1, 2)]
                if abs(usual) < 1e-6 or abs(usual - every) < 1e-6: out.append("%s does not turn at all between pictures 1 and 2" % part_name(bid, k)); continue
                odd = ["%d->%d: %g" % (i, j, d) for (i, j), d in steps.items() if abs(d - usual) > 1e-6]
                if odd: out.append("%s must turn by the same angle with every picture (%g degrees from picture 1 to 2), but: %s degrees%s" % (
                    part_name(bid, k), usual, ", ".join(odd), " - the round does not join up" if any(o.startswith("15->1") for o in odd) else ""))
    return out

def check_pictures(P, bid, fail):
    """step 6: the 16 pictures of one machine against the hand tables. -> lines for the log"""
    name = bid.replace(":", "_"); idents = ["geometry.%s_%d" % (name, i) for i in range(16)]
    if any(x not in P.geo for x in idents): return "not checked (a picture is missing, see above)"
    if any(x in P.unreadable for x in idents):
        for i, x in enumerate(idents):
            if x in P.unreadable and x not in P.said: fail("%s picture %d (model %s) has a part or a bone this checker cannot read" % (bid, i, x))
        return "not checked (a picture has parts that cannot be read, see above)"
    pics = [P.cubes(x) for x in idents]; rest = pics[0]; probs = []
    if len(rest) != PARTS[bid]: probs.append("picture 0 (the rest pose) has %d parts, it must have %d" % (len(rest), PARTS[bid]))
    frame0 = P.frame(idents[0])
    for i in range(1, 16):
        d = tree_diff(P.frame(idents[i]), frame0)
        if d: probs.append("picture %d differs from picture 0 in more than its parts: %s" % (i, d[0].replace("the older add-on has", "picture 0 has")))
    probs += what_it_means(bid, pics)
    for i in range(16):
        try: want, table = expected_picture(bid, rest, i)
        except (LookupError, TypeError, ValueError, AttributeError):
            probs.append("picture %d cannot be compared: picture 0 lacks a part or a face that the tables talk about" % i); continue
        got = pics[i]
        if len(got) != len(want):
            probs.append("picture %d has %d parts, it must have %d%s" % (i, len(got), len(want),
                         " (%d of the pot and %d puff(s) of steam)" % (STEAM[bid]["from"], len(TEAPOT_STEAM[i])) if bid in STEAM else " like picture 0"))
        for k, (a, e) in enumerate(zip(got, want)):
            for key, words in differences(a, e):
                why = "the hand table for this picture says so" if ((k,) + key in table or (k,) in table) else "as in picture 0: this must never change"
                probs.append("picture %d, %s %s (%s)" % (i, part_name(bid, k), words, why))
    for a, b in play_steps(bid):                              # two pictures in a row that are the same = a tick of standstill
        if same(pics[a], pics[b]) and not (bid == "cp:oven" and OVEN_FIRE[a] == OVEN_FIRE[b]):
            probs.append("pictures %d and %d are the same - the machine would stand still for a tick and then jump" % (a, b))
    for p in probs[:10]: fail("%s %s" % (bid, p))
    if len(probs) > 10: fail("%s ... and %d more problem(s) with its pictures" % (bid, len(probs) - 10))
    return "%d pictures, %d part%s at rest: %s" % (16, len(rest), "" if len(rest) == 1 else "s", "as the tables say" if not probs else "%d problem(s)" % len(probs))

def compare_with_old(P, O, fail):
    """step 8: what must not have changed since the older add-on"""
    # --- the models: picture 0 of the machines and the model of every other block
    n_models = 0
    for bid in sorted(P.blocks):
        g = P.blocks[bid].get("components", {}).get("minecraft:geometry")
        ident = g if isinstance(g, str) else (g.get("identifier") if isinstance(g, dict) else None)
        if not isinstance(ident, str) or ident.startswith("minecraft:") or ident not in P.geo: continue      # (said in step 1)
        if bid not in O.blocks: continue                      # (said below, with the block files)
        what = "%s picture 0 (the rest pose, %s)" % (bid, ident) if bid in MOVING else "%s (model %s)" % (bid, ident)
        if ident not in O.geo: fail("%s: the older add-on has no model of that name to compare with" % what); continue
        if ident in P.unreadable or ident in O.broken: fail("%s: cannot be compared with the older add-on (parts that cannot be read)" % what); continue
        n_models += 1; probs = []
        probs += [d for d in tree_diff(P.frame(ident), O.frame(ident))]
        new, old = P.cubes(ident), copy.deepcopy(O.cubes(ident))
        allowed = REST_CHANGED.get(bid, {})
        for (k, face), now in allowed.items():
            if k < len(old) and isinstance(old[k], dict) and isinstance(old[k].get("uv"), dict): old[k]["uv"][face] = copy.deepcopy(now)
        if len(new) != len(old): probs.append("it has %d parts, the older add-on has %d" % (len(new), len(old)))
        for k, (a, e) in enumerate(zip(new, old)):
            if not isinstance(a, dict) or not isinstance(e, dict): continue
            for key, words in differences(a, e):
                listed = key[0] == "uv" and len(key) == 2 and (k, key[1]) in allowed
                probs.append("%s %s (%s)" % (part_name(bid, k), words,
                             "the list REST_CHANGED says what this face must be now" if listed else "as in the older add-on: nothing but the listed changes may differ at rest"))
        for p in probs[:8]: fail("%s: %s" % (what, p))
        if len(probs) > 8: fail("%s: ... and %d more difference(s) from the older add-on" % (what, len(probs) - 8))
    # --- the textures
    def tex(pack): return {n.split("_RP/", 1)[1]: n for n in pack.rp if "/textures/blocks/" in n and n.lower().endswith(".png")}
    tn, to = tex(P), tex(O); n_tex = 0
    for t in sorted(set(tn) | set(to)):
        if t not in tn:
            if t not in GONE_ON_PURPOSE: fail("texture %s of the older add-on is gone" % t)
            continue
        if t not in to:
            if t not in NEW_TEXTURES: fail("texture %s is new (the older add-on does not have it, and the list NEW_TEXTURES does not name it)" % t)
            continue
        n_tex += 1
        h_new = hashlib.sha256(P.z.read(tn[t])).hexdigest(); h_old = hashlib.sha256(O.z.read(to[t])).hexdigest()
        if t in TEXTURES_CHANGED:
            if h_new != TEXTURES_CHANGED[t]: fail("texture %s is not the file the list TEXTURES_CHANGED names (sha256 %s...)" % (t, h_new[:16]))
        elif h_new != h_old:
            a, b = P.png(tn[t])[0], O.png(to[t])[0]            # other bytes: is it still the same picture, dot for dot?
            if a is not None and b is not None and a.size == b.size and a.tobytes() == b.tobytes():
                print("  note: texture %s is stored in another way than in the older add-on, but every dot of the picture is the same" % t)
            else: fail("texture %s is not the same file as in the older add-on (sha256 %s... now, %s... before) - every placed block would change its look" % (t, h_new[:16], h_old[:16]))
    for key in sorted(set(P.terrain) | set(O.terrain), key=str):
        if key in TEXTURE_KEYS_CHANGED or same(P.terrain.get(key), O.terrain.get(key)): continue
        fail("terrain_texture.json: the texture key %s is %s, the older add-on has %s" % (key, short(P.terrain.get(key)), short(O.terrain.get(key))))
    for d in tree_diff({k: v for k, v in P.terrain_doc.items() if k != "texture_data"}, {k: v for k, v in O.terrain_doc.items() if k != "texture_data"}): fail("terrain_texture.json: %s" % d)
    # --- the block files
    n_blocks = 0
    for bid in sorted(set(P.blocks) | set(O.blocks)):
        if bid not in P.blocks:
            if bid not in GONE_ON_PURPOSE: fail("the block %s of the older add-on is gone - worlds would lose every one that is placed" % bid)
            continue
        if bid not in O.blocks:
            if bid not in NEW_BLOCKS: fail("the block %s is new (the older add-on does not have it, and the list NEW_BLOCKS does not name it)" % bid)
            continue
        n_blocks += 1
        new, old = copy.deepcopy(P.block_docs[bid]), copy.deepcopy(O.block_docs[bid])
        for doc in (new, old):
            for piece in BLOCK_PIECES_CHANGED.get(bid, ()):
                b = doc.get("minecraft:block", {})
                if piece == "states" and isinstance(b.get("description"), dict): b["description"].pop("states", None)
                else: b.pop(piece, None)
        probs = tree_diff(new, old)
        for p in probs[:6]:
            fail("block file of %s: %s%s" % (bid, p, " - the way the block is drawn must stay as it was" if "render_method" in p else ""))
        if len(probs) > 6: fail("block file of %s: ... and %d more difference(s) from the older add-on" % (bid, len(probs) - 6))
    return n_models, n_tex, n_blocks

def main():
    args = sys.argv[1:]; old = None
    if "--old" in args:
        i = args.index("--old")
        if i + 1 >= len(args): print("usage: check_blocks.py <addon.mcaddon> [--old <older.mcaddon>]"); print("  FAIL --old needs the name of the older add-on"); print("RESULT: 1 PROBLEM(S)"); sys.exit(1)
        old = args[i + 1]; del args[i:i + 2]
    if len(args) > 1:
        print("usage: check_blocks.py <addon.mcaddon> [--old <older.mcaddon>]")
        print("  FAIL too many names: %s. The older add-on must come after --old; nothing was checked" % ", ".join(args[:4])); print("RESULT: 1 PROBLEM(S)"); sys.exit(1)
    path = args[0] if args else "cooking-plus.mcaddon"
    bad = []; notes = []
    def fail(s): bad.append(s); print("  FAIL " + s)
    def done():
        if not old: print("NOTE: no --old given. The rest poses, textures and block files were NOT compared with the last release. This is NOT the release check.")
        for s in notes: print(s)
        print("RESULT: " + ("ALL CHECKS PASSED" if not bad else "%d PROBLEM(S)" % len(bad)))
        sys.exit(1 if bad else 0)
    if Image is None: fail("Pillow is not installed (python3 -m pip install Pillow) - the PNG files cannot be read"); done()
    try: P = Pack(path)
    except Exception as e: fail("the add-on %s cannot be opened (%s)" % (path, str(e)[:100])); done()
    print("add-on:", path, "| blocks:", len(P.blocks), "| models in the resource pack:", len(P.geo))
    for s in P.problems: fail(s)
    for d in P.dups: fail("model %s is defined twice" % d)
    if not P.blocks: fail("no block files found in the add-on")
    twice = sorted({n for n in P.names if P.names.count(n) > 1}) if len(set(P.names)) != len(P.names) else []
    for n in twice[:5]: fail("the add-on holds two files called %s - the game and this checker may not read the same one" % n)
    for what, mark, files in (("behaviour pack (a folder ending in _BP)", "_BP/", P.bp), ("resource pack (a folder ending in _RP)", "_RP/", P.rp)):
        roots = sorted({n.split(mark)[0] for n in files})
        if len(roots) != 1: fail("the add-on must hold exactly one %s, it holds %d%s" % (what, len(roots), ": " + ", ".join(r + mark[:-1] for r in roots[:4]) if roots else ""))
    for n in P.rp:
        tail = n.split("_RP/", 1)[1]
        if tail.startswith("textures/blocks/") and not n.endswith("/") and not tail.lower().endswith(".png"):
            fail("the resource pack holds %s - block textures must be PNG files (the game may take a file of another kind INSTEAD of the PNG, and this checker reads only PNG)" % tail)
    for n in P.rp:
        if n.split("_RP/", 1)[1] in FILES_NOT_READ: fail("the resource pack holds %s - that file can change how blocks look, and this checker does not read it yet" % n.split("_RP/", 1)[1])
    if P.terrain and P.terrain_doc.get("texture_name") != "atlas.terrain":
        fail("terrain_texture.json: texture_name is %s - the game only uses the list of block textures when it says \"atlas.terrain\"" % short(P.terrain_doc.get("texture_name")))
    # models this checker cannot measure (a part or a bone it cannot read): said per block in step 1, skipped later
    P.unreadable = set(P.broken); P.said = set()
    for ident, (fname, g, fmt) in P.geo.items():
        if ident in P.broken: continue
        if any(set(bone) - BONE_WORDS for bone in g.get("bones", [])) or any(part_problem(c) for c in P.cubes(ident)): P.unreadable.add(ident)
        if not numbers([g["description"].get("texture_width", 16), g["description"].get("texture_height", 16)], 2): P.unreadable.add(ident)

    pngs = [n for n in P.names if n.lower().endswith(".png")]
    for n in pngs:
        im, wrong = P.png(n)
        if wrong: fail("picture file %s %s" % (n, wrong))
    print("0. every PNG file of the add-on read to its last pixel: %d files" % len(pngs))

    print("1, 3, 4. every block: models there, size, faces, textures")
    seen_models = 0; alpha_of = {}; alpha_seen = {}
    for bid in sorted(P.blocks):
        b = P.blocks[bid]; models = P.models_of(b)
        # the textures: what the block asks for, and what each of its states asks for
        looks = []                                            # (texture key, way of drawing)
        for where, comp in [("", b.get("components", {}))] + [(" (state %s)" % short(p.get("condition")), p.get("components", {})) for p in b.get("permutations", [])]:
            mi = comp.get("minecraft:material_instances")
            if mi is None:
                if not where: fail("%s has no minecraft:material_instances (no texture)" % bid)
                continue
            if not isinstance(mi, dict) or sorted(mi) != ["*"] or not isinstance(mi["*"], dict):
                fail("%s%s: this checker only knows material_instances with the one entry \"*\" (found %s)" % (bid, where, short(sorted(mi) if isinstance(mi, dict) else mi))); continue
            key, how = mi["*"].get("texture"), mi["*"].get("render_method")
            if not isinstance(key, str): fail("%s%s names no texture" % (bid, where)); continue
            if how is not None and (not isinstance(how, str) or how not in RENDER_METHODS): fail("%s%s: render_method %s is not a way of drawing the game knows" % (bid, where, short(how)))
            if (key, how) not in looks: looks.append((key, how))
        for where, comp in [("", b.get("components", {}))] + [(" (state %s)" % short(p.get("condition")), p.get("components", {})) for p in b.get("permutations", [])]:
            g = comp.get("minecraft:geometry")
            if g is not None and not isinstance(g, str): fail("%s%s does not ask for its model by its plain name (%s) - this checker does not know what else is set there" % (bid, where, short(g)))
            t = comp.get("minecraft:transformation")
            if t is not None and not (isinstance(t, dict) and set(t) <= {"rotation"} and numbers(t.get("rotation", [0, 0, 0]), 3) and t.get("rotation", [0, 0, 0])[0] == 0
                                      and t.get("rotation", [0, 0, 0])[2] == 0 and t.get("rotation", [0, 0, 0])[1] % 90 == 0):
                fail("%s%s moves, tips or resizes the whole block (minecraft:transformation %s) - the sizes measured here would be wrong; only a quarter turn around the upright axis is known" % (bid, where, short(t)))
        textures = []                                         # (key, way of drawing, picture or None)
        tex_size = None
        for key, how in looks:
            fn, wrong = P.texture_file(key)
            if wrong: fail("%s: %s" % (bid, wrong)); continue
            im, wrong = P.png(fn)
            if wrong: continue                                # (said in step 0)
            tex_size = im.size; textures.append((key, how, im, fn))
            if fn not in alpha_of: alpha_of[fn] = im.getchannel("A")       # how see-through each dot is
        worst_len = 0.0; worst_out = 0.0; own = 0; face_probs = []
        if not models: fail("%s has no minecraft:geometry (no model)" % bid)
        for cond, ident in models:
            if not isinstance(ident, str): fail("%s asks for a model in a way this checker cannot read" % bid); continue
            if ident.startswith("minecraft:"):                # one of the game's own models
                if ident not in GAME_MODELS: fail("%s asks for the model %s - the game has no model of that name (known: %s)" % (bid, ident, ", ".join(sorted(GAME_MODELS))))
                continue
            if ident not in P.geo: fail("%s asks for the model %s, which is not in the resource pack" % (bid, ident)); continue
            seen_models += 1; own += 1; P.said.add(ident)
            fname, g, fmt = P.geo[ident]; desc = g["description"]
            if ident in P.broken: fail("%s: model %s: %s" % (bid, ident, P.broken[ident])); continue
            if not isinstance(fmt, str) or fmt not in MODEL_FORMATS: fail("%s: model %s says format_version %s - not one of the kinds of model file this checker knows (%s; the models of this add-on say 1.16.0)" % (bid, ident, short(fmt), ", ".join(sorted(MODEL_FORMATS))))
            for bone in g.get("bones", []):
                more = sorted(set(bone) - BONE_WORDS)
                if more: fail("%s: model %s has a bone with '%s' - this checker does not know it (a turned or moved bone would make its measurements wrong)" % (bid, ident, "', '".join(more))); P.unreadable.add(ident)
            cubes = P.cubes(ident)
            if not cubes: fail("%s: model %s has no parts" % (bid, ident)); continue
            tw, th = desc.get("texture_width", 16), desc.get("texture_height", 16)
            if not numbers([tw, th], 2) or tw <= 0 or th <= 0: fail("%s: model %s has no texture size that can be read" % (bid, ident)); P.unreadable.add(ident); continue
            lo = [1e9] * 3; hi = [-1e9] * 3
            for k, c in enumerate(cubes):
                wrong = part_problem(c)
                if wrong: fail("%s: model %s, part %d %s" % (bid, ident, k, wrong)); P.unreadable.add(ident); continue
                for sign in (1, -1):                          # both turning directions: the answer must not depend on it
                    for p in corners(c, sign):
                        for i in range(3): lo[i] = min(lo[i], p[i]); hi[i] = max(hi[i], p[i])
                missing = [f for f in FACES if f not in c["uv"]]
                if missing: face_probs.append("model %s, part %d has no %s face (a part without a face shows a hole there)" % (ident, k, " / ".join(missing)))
                for face in FACES:
                    if face not in c["uv"]: continue
                    uv = c["uv"][face]
                    u0, v0 = uv["uv"]; u1, v1 = u0 + uv["uv_size"][0], v0 + uv["uv_size"][1]
                    if min(u0, u1) < -1e-6 or min(v0, v1) < -1e-6 or max(u0, u1) > tw + 1e-6 or max(v0, v1) > th + 1e-6:
                        face_probs.append("model %s, part %d: its %s face is cut from outside the texture (%s, the texture is %gx%g)" % (ident, k, face, uv, tw, th)); continue
                    if abs(uv["uv_size"][0]) < 1e-6 or abs(uv["uv_size"][1]) < 1e-6:
                        face_probs.append("model %s, part %d: its %s face has a size of %s on the texture (a size of 0 smears one dot over the whole face)" % (ident, k, face, uv["uv_size"])); continue
                    x0, y0 = max(0, math.floor(min(u0, u1) + 1e-6)), max(0, math.floor(min(v0, v1) + 1e-6))
                    box = (x0, y0, max(x0 + 1, math.ceil(max(u0, u1) - 1e-6)), max(y0 + 1, math.ceil(max(v0, v1) - 1e-6)))
                    for key, how, im, fn in textures:         # is anything of that piece of the texture not see-through?
                        if im.size != (tw, th): continue      # (said below)
                        if (fn, box) not in alpha_seen: alpha_seen[(fn, box)] = alpha_of[fn].crop(box).getextrema()[1]
                        if alpha_seen[(fn, box)] == 0 and (k, face) not in HIDDEN_FACES.get(ident, ()):
                            face_probs.append("model %s, part %d: its %s face is cut from a piece of the texture %s that is fully see-through (at %s: alpha 0 everywhere) - the face would not show (or, drawn \"opaque\", show the hidden colour of those dots)" % (
                                ident, k, face, key, uv["uv"]))
                if any(sz < 0 for sz in c["size"]): fail("%s: model %s has a part with a size below 0" % (bid, ident))
            if lo[0] > hi[0]: continue                        # no part could be read
            for i, ax in enumerate("xyz"):
                length = hi[i] - lo[i]; worst_len = max(worst_len, length)
                b0, b1 = ((0, 16) if ax == "y" else (-8, 8))       # the block itself
                a, z = b0 - OUTSIDE, b1 + OUTSIDE              # how far a model may reach
                worst_out = max(worst_out, b0 - lo[i], hi[i] - b1)
                if length > LIMIT_LEN + 1e-6: fail("%s: model %s is %.2f px long along %s (more than %g)" % (bid, ident, length, ax, LIMIT_LEN))
                if lo[i] < a - 1e-6 or hi[i] > z + 1e-6: fail("%s: model %s reaches %.2f..%.2f along %s (allowed %g..%g)" % (bid, ident, lo[i], hi[i], ax, a, z))
            for key, how, im, fn in textures:
                if (desc.get("texture_width"), desc.get("texture_height")) != tuple(im.size):
                    fail("%s: model %s is made for a %sx%s texture, the file of %s is %sx%s" % (bid, ident, desc.get("texture_width"), desc.get("texture_height"), key, im.size[0], im.size[1]))
        for p in face_probs[:6]: fail("%s: %s" % (bid, p))
        if len(face_probs) > 6: fail("%s: ... and %d more problem(s) with the faces of its model(s)" % (bid, len(face_probs) - 6))
        if own: print("  %-22s %2d model(s)  longest side %5.2f px (max %g)  furthest outside the block %5.2f px (max %g)  texture %s" % (
            bid, own, worst_len, LIMIT_LEN, worst_out, OUTSIDE, "x".join(map(str, tex_size)) if tex_size else "-"))
        else: print("  %-22s the game's own cube model (%s)  texture %s" % (bid, ", ".join(sorted({str(m[1]) for m in models})) or "none", "x".join(map(str, tex_size)) if tex_size else "-"))

    print("2, 5. the moving machines: 16 states that pick 16 models and change nothing else; one decimal place")
    for bid in MOVING:
        b = P.blocks.get(bid)
        if not b: fail("%s is not in the add-on" % bid); continue
        states = b["description"].get("states", {})
        if not isinstance(states, dict) or states.get("cp:anim") != list(range(16)): fail("%s: cp:anim is %s, not 0..15" % (bid, short(states.get("cp:anim") if isinstance(states, dict) else states)))
        elif sorted(states) != ["cp:anim"]: fail("%s has more states than cp:anim (%s) - this checker only knows the one" % (bid, ", ".join(sorted(states))))
        name = bid.replace(":", "_")
        want = {None: "geometry.%s_0" % name}
        for i in range(1, 16): want["q.block_state('cp:anim')==%d" % i] = "geometry.%s_%d" % (name, i)
        got = dict(P.models_of(b))
        if got != want: fail("%s: its states do not pick the models %s_0 .. %s_15 one by one: %s" % (bid, name, name, got))
        if len(b.get("permutations", [])) != 15: fail("%s has %d state entries (permutations), it must have 15 (pictures 1..15)" % (bid, len(b.get("permutations", []))))
        for p in b.get("permutations", []):
            extra = sorted(set(p.get("components", {})) - {"minecraft:geometry"}) + sorted(set(p) - {"condition", "components"})
            if extra: fail("%s: the state entry %s also sets %s - a picture may change nothing but the model" % (bid, short(p.get("condition")), ", ".join(extra)))
            elif not isinstance(p.get("components", {}).get("minecraft:geometry"), str): fail("%s: the state entry %s does not name its model as plain text" % (bid, short(p.get("condition"))))
        rest = "geometry.%s_0" % name
        if any("geometry.%s_%d" % (name, i) in P.unreadable for i in range(16)): continue
        at_rest = {v for c in P.cubes(rest) for v in c["origin"] + c["size"]} if rest in P.geo else set()
        for i in range(1, 16):
            ident = "geometry.%s_%d" % (name, i)
            if ident not in P.geo: continue
            for c in P.cubes(ident):
                for v in c["origin"] + c["size"]:             # (numbers the resting model has too are left as they always were)
                    if v not in at_rest and not min((abs(v) * 10) % 1, 1 - (abs(v) * 10) % 1) <= 1e-6: fail("%s picture %d: %s has more than one decimal place" % (bid, i, v))

    print("6. the moving machines: what each of the 16 pictures shows, against the tables typed in by hand")
    for bid in MOVING:
        if bid not in P.blocks: continue
        try: line = check_pictures(P, bid, fail)
        except Exception as e: line = "could not be checked"; fail("%s: its pictures could not be checked (%s: %s)" % (bid, type(e).__name__, str(e)[:80]))
        print("  %-14s %s" % (bid, line))

    print("7. how far the fastest part moves between two pictures (px; one picture = one tick), with the limit of each machine:")
    O = None
    if old:
        try: O = Pack(old)
        except Exception as e: fail("the older add-on %s cannot be opened (%s)" % (old, str(e)[:100]))
    for bid in MOVING:
        name = bid.replace(":", "_")
        idents = ["geometry.%s_%d" % (name, i) for i in range(16)]
        if any(x not in P.geo or x in P.unreadable for x in idents): continue      # (reported above)
        try: d, where, problems = biggest_step(lambda i: P.cubes("geometry.%s_%d" % (name, i)), bid, play_steps(bid))
        except Exception as e: fail("%s: its steps could not be measured (%s: %s)" % (bid, type(e).__name__, str(e)[:80])); continue
        for pr in problems: fail("%s %s" % (bid, pr))
        line = "  %-14s %5.2f px (%s; limit %g)" % (bid, d, where or "no part moves", MAX_STEP[bid])
        if d > MAX_STEP[bid] + 1e-6: fail("%s: a part jumps %.2f px between two pictures (%s; more than its limit of %g)" % (bid, d, where, MAX_STEP[bid]))
        if O:
            try:
                n = 0
                while "geometry.%s_%d" % (name, n) in O.geo: n += 1
                od = 0.0
                for a, b in zip(list(range(n)), list(range(1, n)) + [0]):         # the older file played 0,1,..,n-1,0,...
                    ca, cb = O.cubes("geometry.%s_%d" % (name, a)), O.cubes("geometry.%s_%d" % (name, b))
                    st = STEAM.get(bid)
                    if st: ca, cb = ca[:st["from"]], cb[:st["from"]]
                    for x, y in zip(ca, cb):
                        if x["size"] == y["size"]: od = max(od, apart(x, y))
                line += "   | older file: %d pictures, up to %5.2f px from one to the next%s" % (n, od, " (one picture = 3 ticks)" if n == 5 else "")
            except Exception: line += "   | older file: its pictures could not be measured"
        print(line)

    if O:
        vn, vo = P.version(), O.version()
        print("8. compared with the older add-on %s (its version: %s; this add-on: %s): rest poses, other block models, block textures, block files" % (
            old, vo or "cannot be read", vn or "cannot be read"))
        if vn and vn == vo: notes.append("NOTE: the add-on given after --old has the same version number (%s) as this add-on. The release check needs the file of the last RELEASE there." % vn)
        for s in O.problems: fail("the older add-on: %s" % s)
        try:
            n_models, n_tex, n_blocks = compare_with_old(P, O, fail)
            print("  compared: %d models (picture 0 of each machine, the model of every other block), %d textures, %d block files" % (n_models, n_tex, n_blocks))
        except Exception as e: fail("the comparison with the older add-on could not be finished (%s: %s)" % (type(e).__name__, str(e)[:80]))
    elif old:
        print("8. NOT DONE: the older add-on %s could not be opened, so nothing was compared with it" % old)
    else:
        print("8. NOT DONE: no older add-on was given (--old <older .mcaddon>), so nothing was compared with the last release")
    print("models checked:", seen_models)
    done()

if __name__ == "__main__":
    try: main()
    except SystemExit: raise
    except Exception as e:                                     # last net: a broken add-on must give a FAIL line, never a Python error
        print("  FAIL this add-on could not be checked to the end: it is not built the way the checker expects (%s: %s)" % (type(e).__name__, str(e)[:120]))
        print("RESULT: PROBLEM(S) - the check stopped early")
        sys.exit(1)
