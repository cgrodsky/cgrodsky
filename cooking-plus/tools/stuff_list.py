#!/usr/bin/env python3
"""Cooking Plus - writes cooking-plus/STUFF_LIST.md (everything the mod adds) from the built add-on.

    python3 cooking-plus/tools/stuff_list.py [cooking-plus.mcaddon]

Names are the ones the game shows (the resource pack's texts/en_US.lang); a food is an item with
"minecraft:food". Which blocks count as machines is typed in below.
"""
import json, os, sys, zipfile
HERE = os.path.dirname(os.path.abspath(__file__))
ADDON = sys.argv[1] if len(sys.argv) > 1 else os.path.normpath(os.path.join(HERE, "..", "..", "cooking-plus.mcaddon"))
OUT = os.path.normpath(os.path.join(HERE, "..", "STUFF_LIST.md"))
MACHINES = {"cp:blender", "cp:coffee", "cp:fridge", "cp:hot_plate", "cp:microwave", "cp:oven", "cp:teapot", "cp:toaster", "cp:vending",
            "cp:water_filter", "cp:air_fryer", "cp:chocolate_fountain", "cp:slushy_maker",
            "cp:deep_fryer", "cp:stand_mixer", "cp:pasta_press", "cp:waffle_iron", "cp:popcorn_maker"}
z = zipfile.ZipFile(ADDON); names = z.namelist()
lang = {}
for line in z.read([n for n in names if n.endswith("_RP/texts/en_US.lang")][0]).decode("utf-8").splitlines():
    if "=" in line: k, v = line.split("=", 1); lang[k] = v
blocks = []; items = []; foods = []
for n in sorted(names):
    if "_BP/blocks/" in n and n.endswith(".json"):
        bid = json.loads(z.read(n))["minecraft:block"]["description"]["identifier"]
        blocks.append((lang["tile.%s.name" % bid], bid))
    if "_BP/items/" in n and n.endswith(".json"):
        it = json.loads(z.read(n))["minecraft:item"]; iid = it["description"]["identifier"]
        (foods if "minecraft:food" in it["components"] else items).append((lang["item." + iid], iid))
placed = [b for b in blocks if b[1].startswith("cp:placed_")]
machines = [b for b in blocks if b[1] in MACHINES]
other = [b for b in blocks if b not in placed and b not in machines]
assert len(machines) == len(MACHINES), sorted(MACHINES - {b[1] for b in machines})
v = json.loads(z.read([n for n in names if n.endswith("_BP/manifest.json")][0]))["header"]["version"]
def part(title, rows): return ["## %s (%d)" % (title, len(rows)), ""] + ["- %s - `%s`" % r for r in sorted(rows, key=lambda r: (r[0].lower(), r[1]))] + [""]
text = ["# Cooking Plus - everything the mod adds", "",
        "Everything here is NOT vanilla Minecraft. Taken straight from the mod file, v%s (%d blocks + %d items = %d things)." % (
            ".".join(map(str, v)), len(blocks), len(items) + len(foods), len(blocks) + len(items) + len(foods)),
        "The name after the dash is what you type in commands, like `/give @s cp:taco`.", ""]
text += part("Machines (blocks you place and tap)", machines) + part("Other blocks", other)
text += part("Foods you can put down (blocks to look at; they are not eaten)", placed)
text += part("Ingredients, sauces and tools (not eaten)", items) + part("Foods and drinks (you can eat or drink these)", foods)
open(OUT, "w").write("\n".join(text).rstrip("\n") + "\n")
print("wrote", OUT, "|", len(machines), "machines,", len(other), "other blocks,", len(placed), "placeable foods,", len(items), "items,", len(foods), "foods")
