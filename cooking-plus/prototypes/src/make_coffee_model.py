#!/usr/bin/env python3
# Coffee machine Blockbench model (model_format "bedrock", same schema as the other cp_*.bbmodel
# files) with a painted texture embedded in the file. Standalone: nothing is wired into the pack.
import json, base64, uuid, os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "model")
TEX, PAD, AW = 3, 4, 256          # texels per unit, gutter between faces, atlas width
BLEED = 2                         # every face is extended this many pixels into the gutter

BLACK, BLACK_HI, BLACK_LO = (34, 34, 38), (62, 62, 69), (18, 18, 22)
STEEL, STEEL_HI, STEEL_LO = (128, 132, 138), (174, 178, 184), (86, 90, 96)
WALL, WALL_HI = (24, 24, 28), (32, 32, 37)
TRAY, NOZ = (52, 54, 60), (56, 58, 64)
CREAM, CREAM_HI, CREAM_LO = (226, 218, 200), (245, 240, 226), (186, 176, 156)
COFFEE, COFFEE_HI = (92, 54, 28), (136, 86, 48)
ORANGE, ORANGE_HI, SILVER = (240, 150, 50), (255, 208, 124), (208, 211, 217)

# name, from, to, base colour.  Centered on x/z = 0, y up, front = north (-z).
BOXES = [
    ("base",         [-7, 0, -7],        [7, 3, 7],          BLACK),
    ("drip_tray",    [-4.5, 3, -6.5],    [4.5, 3.5, 4],      TRAY),
    ("pillar_left",  [4.5, 3, -5],       [6.5, 11, 7],       STEEL),
    ("pillar_right", [-6.5, 3, -5],      [-4.5, 11, 7],      STEEL),
    ("back_wall",    [-4.5, 3, 4],       [4.5, 11, 7],       WALL),
    ("head",         [-7, 11, -7],       [7, 16, 7],         BLACK),
    ("nozzle",       [-1.5, 9.5, -3.5],  [1.5, 11, -0.5],    NOZ),
    ("mug",          [-2, 3.5, -4],      [2, 7, 0],          CREAM),
    ("mug_handle",   [-3, 4.5, -2.5],    [-2, 6.5, -1.5],    CREAM),
]
FACES = ["north", "south", "east", "west", "up", "down"]
LIGHT = {"up": 1.08, "down": 0.75, "north": 1.0, "south": 0.94, "east": 0.97, "west": 0.97}

def mul(c, m): return tuple(max(0, min(255, int(round(ch * m)))) for ch in c)

def face_size(frm, to, f):
    dx, dy, dz = to[0] - frm[0], to[1] - frm[1], to[2] - frm[2]
    return (dx, dy) if f in ("north", "south") else (dz, dy) if f in ("east", "west") else (dx, dz)

# ---- pack every face into the atlas (shelf packer) ----
todo = []
for name, frm, to, col in BOXES:
    for f in FACES:
        w, h = face_size(frm, to, f)
        todo.append((name, f, max(2, int(round(w * TEX))), max(2, int(round(h * TEX)))))
todo.sort(key=lambda t: -t[3])
regions, x, y, rowh = {}, PAD, PAD, 0
for name, f, pw, ph in todo:
    if x + pw + PAD > AW:
        x, y, rowh = PAD, y + rowh + PAD, 0
    regions[(name, f)] = (x, y, pw, ph)
    x += pw + PAD
    rowh = max(rowh, ph)
AH = 16
while AH < y + rowh + PAD:
    AH *= 2

img = Image.new("RGBA", (AW, AH), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

class Reg:
    """A face's rectangle in the atlas; all drawing is clipped to it."""
    def __init__(s, x, y, w, h): s.x, s.y, s.w, s.h = x, y, w, h
    def fill(s, rx, ry, rw, rh, col):
        x0, y0, x1, y1 = max(0, rx), max(0, ry), min(s.w, rx + rw), min(s.h, ry + rh)
        if x1 > x0 and y1 > y0:
            d.rectangle([s.x + x0, s.y + y0, s.x + x1 - 1, s.y + y1 - 1], fill=col)

def paint(name, f, r, col):
    w, h = r.w, r.h
    c = mul(col, LIGHT[f])
    r.fill(0, 0, w, h, c)
    r.fill(0, 0, w, 1, mul(c, 1.22)); r.fill(0, 0, 1, h, mul(c, 1.22))            # soft bevel
    r.fill(0, h - 1, w, 1, mul(c, 0.72)); r.fill(w - 1, 0, 1, h, mul(c, 0.72))
    side = f in ("north", "south", "east", "west")
    if name == "head":
        if side:
            r.fill(0, 0, w, 2, BLACK_HI)                    # lighter top lip
            r.fill(0, h - 2, w, 1, BLACK_LO)                # shadow line under the head
        if f == "north":
            lx, ly = int(w * 0.36), h // 2
            r.fill(lx, ly - 1, 3, 3, ORANGE); r.fill(lx + 1, ly, 1, 1, ORANGE_HI)   # orange light
            bx = int(w * 0.76)
            r.fill(bx, ly - 2, 3, 5, SILVER); r.fill(bx, ly + 2, 3, 1, STEEL_LO)    # silver button
        if f == "up":
            r.fill(3, 3, w - 6, h - 6, BLACK_HI); r.fill(4, 4, w - 8, h - 8, c)     # inset top panel
    elif name == "base":
        if side:
            r.fill(0, 2, w, 1, BLACK_HI)                    # tray lip
            r.fill(5, h - 2, w - 10, 2, BLACK_LO)           # gap between the feet
    elif name == "drip_tray":
        if f == "up":
            for yy in range(2, h - 1, 3):
                r.fill(2, yy, w - 4, 1, BLACK_LO)           # grate slots
    elif name.startswith("pillar"):
        if f in ("north", "south"):
            r.fill(1, 0, 2, h, STEEL_HI); r.fill(w - 1, 0, 1, h, STEEL_LO)
        elif side:
            r.fill(3, 1, 2, h - 2, STEEL_HI); r.fill(w - 5, 1, 1, h - 2, STEEL_LO)  # brushed-steel seam
    elif name == "back_wall":
        if f == "north":
            for xx in range(3, w - 1, 4):
                r.fill(xx, 1, 1, h - 2, WALL_HI)            # ribbing
    elif name == "nozzle":
        if side:
            r.fill(0, h - 2, w, 1, STEEL_HI); r.fill(0, h - 1, w, 1, STEEL_LO)      # chrome ring
        if f == "down":
            r.fill(w // 2 - 3, h // 2 - 1, 2, 2, BLACK_LO); r.fill(w // 2 + 1, h // 2 - 1, 2, 2, BLACK_LO)
    elif name == "mug":
        if side:
            q = max(2, w // 4)
            r.fill(1, 1, q, h - 2, CREAM_HI)                # highlight
            r.fill(w - q - 1, 1, q, h - 2, CREAM_LO)        # shade
            r.fill(0, 0, w, 1, CREAM_HI); r.fill(0, h - 1, w, 1, CREAM_LO)
        if f == "up":
            r.fill(0, 0, w, h, CREAM_HI)
            d.ellipse([r.x + 1, r.y + 1, r.x + w - 2, r.y + h - 2], fill=COFFEE)
            r.fill(3, 3, 3, 1, COFFEE_HI)

for name, frm, to, col in BOXES:
    for f in FACES:
        paint(name, f, Reg(*regions[(name, f)]), col)

for (name, f), (x, y, w, h) in regions.items():
    reg = img.crop((x, y, x + w, y + h))
    for i in range(1, BLEED + 1):
        img.paste(reg.crop((0, 0, 1, h)), (x - i, y))
        img.paste(reg.crop((w - 1, 0, w, h)), (x + w - 1 + i, y))
    top = img.crop((x - BLEED, y, x + w + BLEED, y + 1))
    bot = img.crop((x - BLEED, y + h - 1, x + w + BLEED, y + h))
    for i in range(1, BLEED + 1):
        img.paste(top, (x - BLEED, y - i))
        img.paste(bot, (x - BLEED, y + h - 1 + i))
_bg = Image.new("RGBA", img.size, BLACK + (255,))
_bg.alpha_composite(img)
img = _bg

os.makedirs(OUT, exist_ok=True)
img.save(f"{OUT}/cp_coffee.png")
b64 = base64.b64encode(open(f"{OUT}/cp_coffee.png", "rb").read()).decode()

# ---- the .bbmodel ----
elements, outliner = [], []
for name, frm, to, col in BOXES:
    faces = {}
    for f in FACES:
        x, y, w, h = regions[(name, f)]
        faces[f] = {"uv": [x, y, x + w, y + h], "texture": 0}
    eid = str(uuid.uuid4())
    elements.append({"name": name, "box_uv": False, "rescale": False, "locked": False,
                     "type": "cube", "uuid": eid, "from": frm, "to": to, "autouv": 0, "color": 0,
                     "origin": [0, 0, 0], "faces": faces})
    outliner.append(eid)
model = {
    "meta": {"format_version": "4.9", "model_format": "bedrock", "box_uv": False},
    "name": "cp_coffee", "model_identifier": "", "visible_box": [2, 2, 1],
    "variable_placeholders": "", "variable_placeholder_buttons": [],
    "resolution": {"width": AW, "height": AH},
    "elements": elements, "outliner": outliner,
    "textures": [{"path": "", "name": "cp_coffee.png", "folder": "", "namespace": "", "id": "0",
                  "width": AW, "height": AH, "uv_width": AW, "uv_height": AH, "particle": False,
                  "use_as_default": True, "layers_enabled": False, "render_mode": "default",
                  "render_sides": "auto", "frame_time": 1, "frame_order_type": "loop",
                  "frame_order": "", "frame_interpolate": False, "visible": True, "internal": True,
                  "saved": False, "uuid": str(uuid.uuid4()), "mode": "bitmap",
                  "source": "data:image/png;base64," + b64}],
}
json.dump(model, open(f"{OUT}/cp_coffee.bbmodel", "w"), indent=1)

# ---- my own quick check: textured front elevation (looking at the north face, +x on the left) ----
S = 8
front = Image.new("RGBA", (16 * TEX, int(16.5 * TEX)), (150, 150, 156, 255))
for name, frm, to, col in sorted(BOXES, key=lambda b: -b[1][2]):
    x, y, w, h = regions[(name, "north")]
    front.paste(img.crop((x, y, x + w, y + h)), (int(round((8 - to[0]) * TEX)), int(round((16.5 - to[1]) * TEX))))
front.resize((front.width * S, front.height * S), Image.NEAREST).save(f"{OUT}/coffee_front_check.png")
print(f"atlas {AW}x{AH} | cubes {len(BOXES)} | faces {len(regions)} | bbmodel bytes {os.path.getsize(OUT + '/cp_coffee.bbmodel')}")
