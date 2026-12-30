#!/usr/bin/env python3
"""Cooking Plus - Cam's Filtered Water Bucket sprite, read out of the screenshot he sent.

    python3 cooking-plus/tools/sprites/filtered_water_from_screenshot.py

Reads  cooking-plus/assets/uploads/filtered_water_bucket_screenshot.jpg   (his file, untouched)
Writes cooking-plus/items/cp_filtered_water_bucket.png                     (16 x 16, becomes cp:filtered_water_bucket)

He sent the sprite as a JPEG screenshot of his editor: every sprite pixel is an 8 x 8 square there, on a
black canvas. Nothing is redrawn: each sprite pixel gets the colour of the middle of its square. JPEG
changes a colour by one or two steps, so squares that are clearly the same colour are given one common
colour (the middle value of the group). Black canvas = see-through. If he sends the real PNG, use that.
"""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.normpath(os.path.join(HERE, "..", "..", "assets", "uploads", "filtered_water_bucket_screenshot.jpg"))
DST = os.path.normpath(os.path.join(HERE, "..", "..", "items", "cp_filtered_water_bucket.png"))
X0, Y0, CELL = 99, 22, 8          # the square of sprite column 2 / row 1 starts here in the screenshot
COLS, ROWS = range(2, 14), range(1, 15)   # the bucket fills these sprite columns / rows (as in Minecraft's own bucket)

def median(v):
    v = sorted(v); return v[len(v) // 2]

def main():
    shot = Image.open(SRC).convert("RGB")
    cells = {}
    for r in ROWS:
        for c in COLS:
            x, y = X0 + (c - 2) * CELL, Y0 + (r - 1) * CELL
            px = [shot.getpixel((x + i, y + j)) for j in range(2, 6) for i in range(2, 6)]     # the middle 4 x 4
            cells[(c, r)] = tuple(median([p[k] for p in px]) for k in range(3))
    solid = {k: v for k, v in cells.items() if sum(v) >= 60}                                  # the rest is black canvas
    # group near-equal colours: start a group at the most common colour, take everything within 12 steps
    left = dict(solid); groups = []
    while left:
        counts = {}
        for v in left.values(): counts[v] = counts.get(v, 0) + 1
        seed = max(sorted(counts), key=lambda v: counts[v])
        members = [k for k, v in left.items() if max(abs(v[i] - seed[i]) for i in range(3)) <= 12]
        colour = tuple(median([left[k][i] for k in members]) for i in range(3))
        groups.append((colour, members))
        for k in members: del left[k]
    out = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for colour, members in groups:
        for k in members: out.putpixel(k, colour + (255,))
    out.save(DST)
    print("wrote", DST)
    for colour, members in sorted(groups, key=lambda g: -len(g[1])):
        print("  #%02x%02x%02x  %3d pixels" % (colour + (len(members),)))

if __name__ == "__main__":
    main()
