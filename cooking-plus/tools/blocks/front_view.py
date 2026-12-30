#!/usr/bin/env python3
"""Draws the hidden parts of the moving machines, picture by picture.

    python3 cooking-plus/tools/blocks/front_view.py cooking-plus/build <new folder for the pictures>

The generators' own preview (cpmodel.sheet) looks from one corner only, and from there the Microwave's plate,
food and light are behind its walls and the Blender's blades inside its jar. This turns the whole model by
half a turn and leaves parts out, so those can be seen: microwave_front_open.png (from the door side, door
left out), microwave_plate_only.png, blender_inside.png, blender_blades_only.png - 16 pictures each.
It reads the geo files that go into the pack (not the generators' lists), so what is drawn is what ships.
Look at these after any change to a movement: check_blocks.py checks numbers, not looks.
Like cpmodel's preview it reads the model file as it is written; the game shows it mirrored left to right."""
import json, os, sys
if len(sys.argv) != 3:
    sys.exit(__doc__)
B = sys.argv[1]; OUT = sys.argv[2]
sys.path.insert(0, B)
import cpmodel as M
from PIL import Image

def load(path):
    g = json.load(open(path))["minecraft:geometry"][0]
    cubes = []
    for bone in g["bones"]:
        for c in bone.get("cubes", []):
            cubes.append({"origin": list(c["origin"]), "size": list(c["size"]),
                          "faces": {f: {"uv": v["uv"], "uv_size": v["uv_size"]} for f, v in c["uv"].items()},
                          **({"rotation": c["rotation"]} if "rotation" in c else {}),
                          **({"pivot": c["pivot"]} if "pivot" in c else {})})
    return cubes

SWAP = {"north": "south", "south": "north", "east": "west", "west": "east", "up": "up", "down": "down"}
def half_turn(cubes):
    out = []
    for c in cubes:
        o, s = c["origin"], c["size"]
        d = {"origin": [-(o[0] + s[0]), o[1], -(o[2] + s[2])], "size": s,
             "faces": {SWAP[f]: v for f, v in c["faces"].items()}}
        if "rotation" in c: d["rotation"] = c["rotation"]
        if "pivot" in c: d["pivot"] = [-c["pivot"][0], c["pivot"][1], -c["pivot"][2]]
        elif "rotation" in c: pass
        out.append(d)
    return out

def keep(cubes, drop):
    """drop = function(cube) -> True to leave it out"""
    return [c for c in cubes if not drop(c)]

def sheet(name, frames, atlas, scale):
    M.sheet(frames, atlas, os.path.join(OUT, name), scale=scale)
    print("wrote", name)

os.makedirs(OUT, exist_ok=True)
# microwave from the front, door left out (glass + frame parts are the thin cubes in front of z = -5)
atlas = Image.open(os.path.join(B, "cp_microwave.png")).convert("RGBA")
fr = [half_turn(keep(load(os.path.join(B, "cp_microwave_%d.geo.json" % f)), lambda c: c["origin"][2] < -5.1 and c["size"][2] < 0.6 and c["size"][0] > 3 or (c["size"][0] == 0.5 and c["size"][2] == 0.5)))
      for f in range(16)]
sheet("microwave_front_open.png", fr, atlas, 11)
# microwave from above: only the plate and the food
fr = [keep(load(os.path.join(B, "cp_microwave_%d.geo.json" % f)), lambda c: "rotation" not in c) for f in range(16)]
sheet("microwave_plate_only.png", fr, atlas, 22)
# blender: only what is inside the jar (drink, swirl, blades)
atlas = Image.open(os.path.join(B, "cp_blender.png")).convert("RGBA")
def inside(c):
    o, s = c["origin"], c["size"]
    return not (abs(o[0]) <= 3 and o[0] + s[0] <= 3 and 11 <= o[1] and o[1] + s[1] <= 18.5 and o[2] + s[2] <= 3)
fr = [keep(load(os.path.join(B, "cp_blender_%d.geo.json" % f)), inside) for f in range(16)]
sheet("blender_inside.png", fr, atlas, 22)
fr = [keep(load(os.path.join(B, "cp_blender_%d.geo.json" % f)), lambda c: "rotation" not in c or c["size"][1] != 0.7) for f in range(16)]
sheet("blender_blades_only.png", fr, atlas, 22)
