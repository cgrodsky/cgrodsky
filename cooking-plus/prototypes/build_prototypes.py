#!/usr/bin/env python3
"""Rebuild the two fixed prototype add-ons from the files Cam uploaded.

    python3 cooking-plus/prototypes/build_prototypes.py

  uploads/Cooking_Plus_Coffee_Machine_V1_3.mcaddon  ->  Cooking_Plus_Coffee_Machine_V1_4_1.mcaddon
  uploads/Cooking_Plus_Water_Filter_V1.mcaddon      ->  Cooking_Plus_Water_Filter_V1_2.mcaddon

Everything that is not changed below is copied through untouched (all of Cam's items and art).
After building:  python3 -I src/validate_pack.py <addon> src/vanilla_items.json   and the Node
tests in tests/ (see README.md).
"""
import io, json, os, shutil, tempfile, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC, UP = os.path.join(HERE, "src"), os.path.join(HERE, "uploads")


def jdump(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", newline="\n") as f:
        json.dump(obj, f, indent=2)
        f.write("\n")


def jload(path):
    with open(path, encoding="utf-8-sig") as f:
        return json.load(f)


def extract(addon, dest):
    """Unpack an .mcaddon whose entries are .mcpack files. Returns {inner name: folder}."""
    out = {}
    with zipfile.ZipFile(addon) as z:
        for name in z.namelist():
            folder = os.path.join(dest, name.replace(".mcpack", ""))
            with zipfile.ZipFile(io.BytesIO(z.read(name))) as inner:
                for info in inner.infolist():
                    target = os.path.normpath(os.path.join(folder, info.filename))
                    if not target.startswith(folder + os.sep) or info.filename.endswith("/"):
                        continue                      # never write outside the folder
                    os.makedirs(os.path.dirname(target), exist_ok=True)
                    with open(target, "wb") as f:
                        f.write(inner.read(info))
            out[name] = folder
    return out


def zip_dir(root):
    """Zip a pack folder into bytes (manifest first, fixed dates so rebuilds are identical)."""
    files = []
    for d, _, fs in os.walk(root):
        for f in fs:
            p = os.path.join(d, f)
            files.append((os.path.relpath(p, root).replace(os.sep, "/"), p))
    files.sort(key=lambda t: (t[0] != "manifest.json", t[0]))
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for arc, p in files:
            info = zipfile.ZipInfo(arc, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            with open(p, "rb") as f:
                z.writestr(info, f.read())
    return buf.getvalue()


def write_addon(dest, packs):
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as z:
        for name, folder in packs:
            info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, zip_dir(folder))
    print("built", os.path.relpath(dest, HERE), os.path.getsize(dest), "bytes")


def bump(root, version, name):
    """Same UUIDs, new version everywhere (header, modules, and the BP's dependency on the RP)."""
    p = os.path.join(root, "manifest.json")
    m = jload(p)
    m["header"]["version"] = version
    m["header"]["name"] = name
    for mod in m["modules"]:
        mod["version"] = version
    for dep in m.get("dependencies", []):
        if "uuid" in dep:
            dep["version"] = version
    jdump(p, m)
    return m


# =============================================================== Coffee Machine V1.3 -> V1.4.1
def build_coffee(tmp):
    packs = extract(os.path.join(UP, "Cooking_Plus_Coffee_Machine_V1_3.mcaddon"), os.path.join(tmp, "coffee"))
    BP, RP = packs["Coffee_BP.mcpack"], packs["Coffee_RP.mcpack"]

    # script: full rewrite, see src/coffee_main.js
    shutil.copyfile(os.path.join(SRC, "coffee_main.js"), os.path.join(BP, "scripts", "main.js"))

    # block: turns to face the player, solid (not cut-out) rendering, no dark shadow.
    # cardinal_direction = the way the player is looking when placing. The model's front is its north
    # side, so looking north needs a half turn. Same table as Microsoft's "fabricator" sample block.
    # "south" is the default, so a machine placed with V1.3 gets it and keeps rotation 0
    # (checked on a real 1.26.71 dedicated server; how it is drawn was not seen).
    ROT = {"north": [0, 180, 0], "south": [0, 0, 0], "east": [0, 90, 0], "west": [0, 270, 0]}
    blk = jload(os.path.join(BP, "blocks", "coffee.json"))
    b = blk["minecraft:block"]
    b["description"]["traits"] = {
        "minecraft:placement_direction": {"enabled_states": ["minecraft:cardinal_direction"]}
    }
    c = b["components"]
    c["minecraft:material_instances"] = {"*": {"texture": "cp_coffee", "render_method": "opaque"}}
    c["minecraft:light_dampening"] = 0
    b["permutations"] = [
        {"condition": "q.block_state('minecraft:cardinal_direction') == '%s'" % d,
         "components": {"minecraft:transformation": {"rotation": r}}}
        for d, r in ROT.items()
    ]
    jdump(os.path.join(BP, "blocks", "coffee.json"), blk)

    # model + texture: same model, exported the way Blockbench exports it (src/bb_to_geo_exact.py),
    # texture repacked with wide filled-in gaps and no transparent pixels (src/make_coffee_model.py)
    shutil.copyfile(os.path.join(SRC, "model", "coffee.geo.json"), os.path.join(RP, "models", "blocks", "coffee.geo.json"))
    shutil.copyfile(os.path.join(SRC, "model", "cp_coffee.png"), os.path.join(RP, "textures", "blocks", "cp_coffee.png"))

    # a name for the block itself (pick-block / /give showed "tile.cp:coffee_machine.name")
    os.makedirs(os.path.join(RP, "texts"), exist_ok=True)
    with open(os.path.join(RP, "texts", "en_US.lang"), "w", newline="\n") as f:
        f.write("tile.cp:coffee_machine.name=Coffee Machine\n")
    with open(os.path.join(RP, "texts", "languages.json"), "w", newline="\n") as f:
        f.write('["en_US"]\n')

    # recipes. Recipes at format 1.20.10+ MUST have "unlock" or the game rejects them
    # ("1.20+ Recipes require unlock data") - the V1.3 machine recipe had none.
    ALWAYS = {"context": "AlwaysUnlocked"}
    jdump(os.path.join(BP, "recipes", "coffee_machine.json"), {
        "format_version": "1.20.10",
        "minecraft:recipe_shaped": {
            "description": {"identifier": "cp:coffee_machine_recipe"},
            "tags": ["crafting_table"],
            "pattern": [" W ", "MH ", "RGR"],
            "key": {
                "W": {"item": "minecraft:water_bucket"},
                "M": {"item": "minecraft:milk_bucket"},
                "H": {"item": "minecraft:hopper"},
                "R": {"item": "minecraft:redstone"},
                "G": {"item": "minecraft:glass"},
            },
            "unlock": ALWAYS,
            "result": [
                {"item": "cp:coffee_machine_item", "count": 1},
                {"item": "minecraft:bucket", "count": 2, "data": 0},   # empty buckets come back, like the vanilla cake recipe
            ],
        },
    })
    jdump(os.path.join(BP, "recipes", "baguette_from_wheat.json"), {
        "format_version": "1.20.10",
        "minecraft:recipe_shaped": {
            "description": {"identifier": "cp:baguette_from_wheat"},
            "tags": ["crafting_table"],
            "pattern": ["  W", " W ", "W  "],
            "key": {"W": {"item": "minecraft:wheat"}},
            "unlock": ALWAYS,
            "result": {"item": "cp:baguette", "count": 1},
        },
    })
    jdump(os.path.join(BP, "recipes", "baguette_from_bread.json"), {
        "format_version": "1.20.10",
        "minecraft:recipe_shapeless": {
            "description": {"identifier": "cp:baguette_from_bread"},
            "tags": ["crafting_table"],
            "ingredients": [{"item": "minecraft:bread"}],
            "unlock": ALWAYS,
            "result": {"item": "cp:baguette", "count": 1},
        },
    })

    # new foods. Art = the exact PNG files Cam sent (uploads/baguette.png, uploads/roast_chicken.png).
    # Same ids and same numbers as the main Cooking Plus pack, so it does not matter which pack wins if both are on.
    def food(ident, name, icon, stack, nutrition, saturation):
        return {
            "format_version": "1.21.80",
            "minecraft:item": {
                "description": {"identifier": ident, "menu_category": {"category": "items"}},
                "components": {
                    "minecraft:icon": {"textures": {"default": icon}},
                    "minecraft:display_name": {"value": name},
                    "minecraft:max_stack_size": stack,
                    "minecraft:use_animation": "eat",
                    "minecraft:use_modifiers": {"use_duration": 1.6, "movement_modifier": 0.35},
                    "minecraft:food": {"nutrition": nutrition, "saturation_modifier": saturation, "can_always_eat": False},
                    "minecraft:tags": {"tags": ["minecraft:is_food"]},
                },
            },
        }
    jdump(os.path.join(BP, "items", "baguette.json"), food("cp:baguette", "Baguette", "baguette", 64, 5, 0.6))
    jdump(os.path.join(BP, "items", "roast_chicken.json"), food("cp:roast_chicken", "Roast Chicken", "roast_chicken", 64, 10, 0.8))
    shutil.copyfile(os.path.join(UP, "baguette.png"), os.path.join(RP, "textures", "items", "baguette.png"))
    shutil.copyfile(os.path.join(UP, "roast_chicken.png"), os.path.join(RP, "textures", "items", "roast_chicken.png"))
    it = jload(os.path.join(RP, "textures", "item_texture.json"))
    it["texture_data"]["baguette"] = {"textures": "textures/items/baguette"}
    it["texture_data"]["roast_chicken"] = {"textures": "textures/items/roast_chicken"}
    jdump(os.path.join(RP, "textures", "item_texture.json"), it)

    for root, label in ((BP, "BP"), (RP, "RP")):
        m = bump(root, [1, 4, 1], "Cooking Plus Coffee %s v1.4.1" % label)
        m["header"]["description"] = "Coffee machine test v1.4.1"
        jdump(os.path.join(root, "manifest.json"), m)
    write_addon(os.path.join(HERE, "Cooking_Plus_Coffee_Machine_V1_4_1.mcaddon"),
                [("Coffee_BP.mcpack", BP), ("Coffee_RP.mcpack", RP)])


# =============================================================== Water Filter V1 -> V1.2
def build_water(tmp):
    packs = extract(os.path.join(UP, "Cooking_Plus_Water_Filter_V1.mcaddon"), os.path.join(tmp, "water"))
    BP, RP = packs["Water_Filter_BP.mcpack"], packs["Water_Filter_RP.mcpack"]
    shutil.copyfile(os.path.join(SRC, "water_main.js"), os.path.join(BP, "scripts", "main.js"))
    for root, label in ((BP, "BP"), (RP, "RP")):
        bump(root, [1, 2, 0], "Cooking Plus Water Filter %s v1.2" % label)
    write_addon(os.path.join(HERE, "Cooking_Plus_Water_Filter_V1_2.mcaddon"),
                [("Water_Filter_BP.mcpack", BP), ("Water_Filter_RP.mcpack", RP)])


if __name__ == "__main__":
    tmp = tempfile.mkdtemp(prefix="cp_proto_")
    try:
        build_coffee(tmp)
        build_water(tmp)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
