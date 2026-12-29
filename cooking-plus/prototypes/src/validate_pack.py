#!/usr/bin/env python3
"""Static checks on a built .mcaddon: every file parses and every reference points at something real.
usage: validate_pack.py <file.mcaddon> <vanilla_items.json>"""
import io, json, re, struct, sys, zipfile

path, vanilla = sys.argv[1], set(json.load(open(sys.argv[2])))
problems, notes = [], []
def bad(m): problems.append(m)

outer = zipfile.ZipFile(path)
packs = {}
for n in outer.namelist():
    if not n.endswith(".mcpack"): bad("unexpected entry in mcaddon: " + n); continue
    z = zipfile.ZipFile(io.BytesIO(outer.read(n)))
    if z.testzip(): bad("corrupt zip: " + n)
    files = {i.filename: z.read(i) for i in z.infolist() if not i.filename.endswith("/")}
    if "manifest.json" not in files: bad(n + ": manifest.json is not at the top level"); continue
    packs[n] = files
def J(files, name):
    try: return json.loads(files[name].decode("utf-8-sig"))
    except Exception as e: bad("%s does not parse: %s" % (name, e)); return None

bp = rp = None
for n, files in packs.items():
    m = J(files, "manifest.json")
    types = {mod["type"] for mod in m["modules"]}
    if "resources" in types: rp = (n, files, m)
    else: bp = (n, files, m)
    for f in files:
        if f.endswith(".json"): J(files, f)
        if f != f.lower() and not f.startswith("texts/"): notes.append("upper-case in path: " + f)
if not bp or not rp: bad("need exactly one behavior pack and one resource pack"); print(problems); sys.exit(1)
bn, bf, bm = bp; rn, rf, rm = rp

# manifests
uu = [bm["header"]["uuid"], rm["header"]["uuid"]] + [m["uuid"] for m in bm["modules"] + rm["modules"]]
if len(set(uu)) != len(uu): bad("duplicate UUIDs")
for u in uu:
    if not re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", u): bad("bad uuid " + u)
dep = [d for d in bm.get("dependencies", []) if "uuid" in d]
if not dep or dep[0]["uuid"] != rm["header"]["uuid"] or dep[0]["version"] != rm["header"]["version"]:
    bad("behavior pack does not depend on this resource pack at its exact version")
mods = {d["module_name"]: d["version"] for d in bm.get("dependencies", []) if "module_name" in d}
for mod in bm["modules"]:
    if mod["type"] == "script" and mod["entry"] not in bf: bad("script entry missing: " + mod["entry"])
print("BP %s v%s | RP %s v%s | script modules %s" % (bm["header"]["name"], bm["header"]["version"], rm["header"]["name"], rm["header"]["version"], mods))

# resource pack tables
def png_size(b):
    if b[:8] != b"\x89PNG\r\n\x1a\n": return None
    return struct.unpack(">II", b[16:24])
items_tex = (J(rf, "textures/item_texture.json") or {}).get("texture_data", {}) if "textures/item_texture.json" in rf else {}
terrain = (J(rf, "textures/terrain_texture.json") or {}).get("texture_data", {}) if "textures/terrain_texture.json" in rf else {}
for table, name in ((items_tex, "item_texture"), (terrain, "terrain_texture")):
    for k, v in table.items():
        t = v["textures"]
        if (t + ".png") not in rf: bad("%s: %s -> %s.png missing" % (name, k, t))
        elif not png_size(rf[t + ".png"]): bad(t + ".png is not a PNG")
used_png = {v["textures"] + ".png" for v in list(items_tex.values()) + list(terrain.values())}
for f in rf:
    if f.endswith(".png") and f not in used_png and f != "pack_icon.png": notes.append("texture not referenced: " + f)
geos = {}
for f in rf:
    if f.startswith("models/") and f.endswith(".json"):
        g = J(rf, f)
        for e in g.get("minecraft:geometry", []): geos[e["description"]["identifier"]] = e["description"]

# behavior pack content
my_items, my_blocks = {}, {}
for f in bf:
    if f.startswith("items/"):
        j = J(bf, f); my_items[j["minecraft:item"]["description"]["identifier"]] = (f, j)
    if f.startswith("blocks/"):
        j = J(bf, f); my_blocks[j["minecraft:block"]["description"]["identifier"]] = (f, j)
known = lambda i: i in my_items or i in my_blocks or i in vanilla
for ident, (f, j) in my_items.items():
    c = j["minecraft:item"]["components"]
    icon = c.get("minecraft:icon")
    key = icon if isinstance(icon, str) else (icon or {}).get("textures", {}).get("default") or (icon or {}).get("texture")
    if not key: bad(f + ": no icon")
    elif key not in items_tex: bad("%s: icon '%s' is not in item_texture.json" % (f, key))
    food = c.get("minecraft:food") or {}
    if food.get("using_converts_to") and not known(food["using_converts_to"]): bad(f + ": using_converts_to unknown item " + food["using_converts_to"])
    bpz = c.get("minecraft:block_placer")
    if bpz and bpz["block"] not in my_blocks: bad(f + ": block_placer points at unknown block " + bpz["block"])
    if "menu_category" not in j["minecraft:item"]["description"]: notes.append(f + ": not in creative inventory")
    if not (1 <= c.get("minecraft:max_stack_size", 64) <= 64): bad(f + ": bad stack size")
for ident, (f, j) in my_blocks.items():
    b = j["minecraft:block"]; c = b["components"]
    g = c.get("minecraft:geometry"); g = g if isinstance(g, str) else (g or {}).get("identifier")
    if g and g not in geos: bad("%s: geometry %s not found in the resource pack" % (f, g))
    for inst, mi in c.get("minecraft:material_instances", {}).items():
        if isinstance(mi, dict) and mi.get("texture") not in terrain: bad("%s: texture %s not in terrain_texture.json" % (f, mi.get("texture")))
        if isinstance(mi, dict) and g in geos:
            t = terrain.get(mi.get("texture"), {}).get("textures")
            sz = png_size(rf.get((t or "") + ".png", b""))
            if sz and tuple(sz) != (geos[g]["texture_width"], geos[g]["texture_height"]): bad("%s: texture is %s but the model expects %sx%s" % (f, sz, geos[g]["texture_width"], geos[g]["texture_height"]))
    loot = c.get("minecraft:loot")
    if loot:
        if loot not in bf: bad(f + ": loot table missing " + loot)
        else:
            for pool in J(bf, loot)["pools"]:
                for e in pool["entries"]:
                    if e.get("type") == "item" and not known(e["name"]): bad(loot + ": unknown item " + e["name"])
    states = set()
    for tr in (b["description"].get("traits") or {}).values(): states |= set(tr.get("enabled_states", []))
    states |= set((b["description"].get("states") or {}).keys())
    for p in b.get("permutations", []):
        for s in re.findall(r"q\.block_state\('([^']+)'\)", p["condition"]):
            if s not in states: bad("%s: permutation uses state %s that the block does not have" % (f, s))
rec_ids = set()
for f in bf:
    if not f.startswith("recipes/"): continue
    j = J(bf, f)
    for kind, r in j.items():
        if not kind.startswith("minecraft:recipe_"): continue
        rid = r["description"]["identifier"]
        if rid in rec_ids: bad("duplicate recipe id " + rid)
        rec_ids.add(rid)
        ing = list(r.get("key", {}).values()) + list(r.get("ingredients", []))
        res = r["result"] if isinstance(r["result"], list) else [r["result"]]
        for x in ing + res:
            if "item" in x and not known(x["item"]): bad("%s: unknown item %s" % (f, x["item"]))
        if kind.endswith("shaped"):
            rows = r["pattern"]
            if len({len(x) for x in rows}) != 1 or len(rows) > 3 or len(rows[0]) > 3: bad(f + ": bad pattern shape")
            letters = set("".join(rows)) - {" "}
            if letters != set(r["key"]): bad("%s: pattern letters %s do not match key %s" % (f, sorted(letters), sorted(r["key"])))
        if "unlock" not in r: bad(f + ": no unlock (recipe would never show in the recipe book)")
        print("  recipe %-26s %s -> %s" % (rid, [x.get("item") for x in ing], [(x["item"], x.get("count", 1)) for x in res]))

print("items: %d | blocks: %d | recipes: %d | item textures: %d | geometries: %s" % (len(my_items), len(my_blocks), len(rec_ids), len(items_tex), list(geos)))
for n in notes: print("  note:", n)
print("PROBLEMS: %d" % len(problems))
for p in problems: print("  !!", p)
sys.exit(1 if problems else 0)
