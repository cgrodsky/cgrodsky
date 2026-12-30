#!/usr/bin/env python3
"""Cooking Plus - Cam's seven slushy item pictures, read out of the sheet he sent.

    python3 cooking-plus/tools/sprites/slushy_items_from_sheet.py [--look <folder>]

Reads  cooking-plus/assets/uploads/slushy_item_textures_sheet.jpg   (his file, untouched)
Writes cooking-plus/items/cp_<name>.png for: liquid_sugar, fruit_syrup, ice, slushy_mixture,
       empty_slushy_cup, straws
       (not the sheet's Filtered Water: "Ignore textures we already have" - the mod has his Filtered Water
       Bucket, cp:filtered_water_bucket)

The sheet is a JPEG that shows each item big, in a grey slot: every painted pixel is a square of about
16 x 16 screen pixels. Nothing is redrawn: for each item the outline of the painting is found, cut into
its squares, and each square gives one pixel - the colour of its middle. JPEG changes a colour by a step
or two, so squares within 4 levels of each other get one common colour (the middle value of the
group). The slot's grey = see-through. If he sends the real PNG files, use those instead.
The Straws are the one exception: they are painted finer than the rest and not in even squares. Measured
on the sheet: six straws, each 42.4 - 43 screen dots wide and made of four stripes about 11.6 / 9.7 / 9.7 /
11.6 wide; the rows are 16.1 high like everywhere, with steps of half a row at the caps. So they are read
on their own grid: every stripe gives two dots across, every row three dots down (48 x 51 dots, the same
proportions as his painting), each dot the colour of the middle of its place on the sheet. Flat colours and
hard edges, as he painted them; a step of half a row lands on the nearest dot.
--look <folder> also writes, per item, his slot next to the result (enlarged) to compare by eye.
"""
import os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.normpath(os.path.join(HERE, "..", "..", "assets", "uploads", "slushy_item_textures_sheet.jpg"))
ITEMS = os.path.normpath(os.path.join(HERE, "..", "..", "items"))
# The inside of each slot in the sheet (left, top, right, bottom), measured: the frame is a dark line on the
# left and top and a light line on the right and bottom.
SLOTS = {
    "liquid_sugar":     (418, 443, 736, 759),
    "fruit_syrup":      (893, 443, 1209, 759),
    "filtered_water":   (1367, 443, 1683, 759),
    "ice":              (1841, 443, 2158, 759),
    "slushy_mixture":   (654, 938, 972, 1255),
    "empty_slushy_cup": (1130, 938, 1447, 1255),
    "straws":           (1604, 938, 1921, 1255),
}
SKIP = {"filtered_water"}          # the mod already has his Filtered Water (see above)
GREY = 137                        # the slot's background
CELL = 16.1                       # about how big one painted pixel is in the sheet
SIDE = 18                         # his paintings are up to 17 pixels wide and 18 tall (not 16 x 16): all seven get one
                                  # 18 x 18 picture, so they keep the sizes they have next to each other on his sheet

def median(v):
    v = sorted(v); return v[len(v) // 2]

def is_grey(p, tol):
    return all(abs(c - GREY) <= tol for c in p)

def read(shot, name):
    L, T, R, B = SLOTS[name]
    # the outline of the painting: rows and columns with a clear run of colour that is not the slot's grey
    def painted(x, y): return not is_grey(shot.getpixel((x, y)), 22)
    xs = [x for x in range(L + 4, R - 4) if sum(painted(x, y) for y in range(T + 4, B - 4)) >= 6]
    ys = [y for y in range(T + 4, B - 4) if sum(painted(x, y) for x in range(L + 4, R - 4)) >= 6]
    x0, x1, y0, y1 = min(xs), max(xs) + 1, min(ys), max(ys) + 1
    nx, ny = round((x1 - x0) / CELL), round((y1 - y0) / CELL)
    if "--measure" in sys.argv: print(name, "outline", x0 - L, y0 - T, R - x1, B - y1, "size", x1 - x0, y1 - y0, "squares %.2f x %.2f" % ((x1 - x0) / CELL, (y1 - y0) / CELL)); return None
    assert 1 <= nx <= SIDE and 1 <= ny <= SIDE, (name, nx, ny)
    px, py = (x1 - x0) / nx, (y1 - y0) / ny                    # the real size of a square here
    assert abs(px - CELL) < 0.9 and abs(py - CELL) < 0.9, (name, px, py)
    cells = {}
    for r in range(ny):
        for c in range(nx):
            cx, cy = x0 + (c + 0.5) * px, y0 + (r + 0.5) * py
            pts = [shot.getpixel((int(cx + i), int(cy + j))) for j in range(-3, 3) for i in range(-3, 3)]   # the middle 6 x 6
            cells[(c, r)] = tuple(median([p[k] for p in pts]) for k in range(3))
    solid = {k: v for k, v in cells.items() if not is_grey(v, 10)}
    groups = same_colours(solid)
    ox, oy = (SIDE - nx) // 2, (SIDE - ny + 1) // 2            # in the middle of the item picture
    out = Image.new("RGBA", (SIDE, SIDE), (0, 0, 0, 0))
    for colour, members in groups:
        for (c, r) in members: out.putpixel((c + ox, r + oy), colour + (255,))
    return out, (x0, y0, x1, y1), (nx, ny), (px, py), len(groups)

# The Straws' own grid, measured on the sheet (screen dots from the slot's left / top inner edge):
STRAW_STARTS = [30.7, 74.0, 116.6, 159.0, 201.5, 244.0, 287.0]       # where each of the six straws begins, and the end of the last
STRAW_STRIPES = [0, 11.6 / 42.7, 21.35 / 42.7, 31.1 / 42.7, 1]       # its four stripes, as parts of its width
STRAW_TOP, STRAW_BOTTOM, STRAW_ROWS = 29.0, 304.0, 17                # 17 rows (and a bit) of 16.1
def read_straws(shot):
    L, T, R, B = SLOTS["straws"]
    xs = []                                                           # the left and right edge of each of the 48 dot columns
    for i in range(6):
        s0, w = STRAW_STARTS[i], STRAW_STARTS[i + 1] - STRAW_STARTS[i]
        for j in range(4):
            a, b = s0 + STRAW_STRIPES[j] * w, s0 + STRAW_STRIPES[j + 1] * w
            xs += [(a, (a + b) / 2), ((a + b) / 2, b)]
    h = (STRAW_BOTTOM - STRAW_TOP) / (STRAW_ROWS * 3)                 # one dot row
    cells = {}
    for r in range(STRAW_ROWS * 3):
        ya, yb = STRAW_TOP + r * h, STRAW_TOP + (r + 1) * h
        for c, (xa, xb) in enumerate(xs):
            pts = [shot.getpixel((L + x, T + y)) for y in range(int(round(ya + 1.5)), max(int(round(ya + 1.5)) + 1, int(round(yb - 1.5))))
                   for x in range(int(round(xa + 1.5)), max(int(round(xa + 1.5)) + 1, int(round(xb - 1.5))))]       # the middle of the dot's place
            cells[(c, r)] = tuple(median([p[k] for p in pts]) for k in range(3))
    solid = {k: v for k, v in cells.items() if not is_grey(v, 14)}
    side = 52; groups = same_colours(solid)
    out = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    for colour, members in groups:
        for (c, r) in members: out.putpixel((c + (side - 48) // 2, r + (side - STRAW_ROWS * 3 + 1) // 2), colour + (255,))
    return out, len(groups)

def same_colours(solid):
    """JPEG changes a flat colour by two or three levels from square to square: squares within 4 levels of each
    other get one common colour (the middle value of the group). -> [(colour, [places])]"""
    left = dict(solid); groups = []
    while left:
        counts = {}
        for v in left.values(): counts[v] = counts.get(v, 0) + 1
        seed = max(sorted(counts), key=lambda v: counts[v])
        members = [k for k, v in left.items() if max(abs(v[i] - seed[i]) for i in range(3)) <= 4]
        groups.append((tuple(median([left[k][i] for k in members]) for i in range(3)), members))
        for k in members: del left[k]
    return groups

def main():
    shot = Image.open(SRC).convert("RGB")
    look = sys.argv[sys.argv.index("--look") + 1] if "--look" in sys.argv else None
    if look: os.makedirs(look, exist_ok=True)
    for name in SLOTS:
        if name in SKIP: continue
        if name == "straws":
            out, colours = read_straws(shot)
            print("cp_%-22s 48 x 51 painted dots on its own grid (two across per stripe, three down per row), %d colours" % (name + ".png", colours))
        else:
            out, box, n, p, colours = read(shot, name)
            print("cp_%-22s %2d x %2d painted pixels, a square is %.2f x %.2f, %d colours" % (name + ".png", n[0], n[1], p[0], p[1], colours))
        out.save(os.path.join(ITEMS, "cp_%s.png" % name))
        if look:
            L, T, R, B = SLOTS[name]; his = shot.crop((L, T, R, B)); k = 288 // out.size[0]; up = out.resize((out.size[0] * k, out.size[1] * k), Image.NEAREST)
            big = Image.new("RGB", up.size, (GREY, GREY, GREY)); big.paste(up, (0, 0), up)
            both = Image.new("RGB", (his.size[0] + up.size[0] + 30, max(his.size[1], up.size[1]) + 20), (40, 40, 40))
            both.paste(his, (10, 10)); both.paste(big, (his.size[0] + 20, 10)); both.save(os.path.join(look, name + ".png"))

if __name__ == "__main__":
    main()
