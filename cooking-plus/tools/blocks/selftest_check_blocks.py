#!/usr/bin/env python3
"""Does check_blocks.py notice broken block models? Each case copies the add-on with ONE thing broken
(a model missing, a door that reaches too far, toast that jumps, steam in mid-air, a door that opens into
the fridge, a damaged texture, ...) and runs the checker on the copy. The checker must fail on every one
of them - with the words that belong to that fault - and pass on the file as it is.
usage: python3 cooking-plus/tools/blocks/selftest_check_blocks.py <cooking-plus.mcaddon> <a folder for the broken copies> [--old <older .mcaddon>]

--old is passed on to the checker (the release check). A few faults change the machine at rest in all 16
pictures alike; only the comparison with the older add-on can notice those, so without --old they are
left out and the last lines say so.
"""
import io, json, os, re, subprocess, sys, zipfile
args = sys.argv[1:]; OLD = None
if "--old" in args:
    i = args.index("--old"); OLD = args[i + 1] if i + 1 < len(args) else None; del args[i:i + 2]
    if not OLD: sys.exit("--old needs the name of the older add-on")
if len(args) != 2: sys.exit(__doc__)
SRC, OUT = args
CHECK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "check_blocks.py")
os.makedirs(OUT, exist_ok=True)
ZSRC = zipfile.ZipFile(SRC)
RP = [n for n in ZSRC.namelist() if "_RP/" in n][0].split("_RP/")[0] + "_RP/"       # the resource pack's folder inside the add-on
ok = []; left_out = []

def variant(name, edit, expect=None, needs_old=False, add=None):
    """One broken copy. expect = words that one of the checker's FAIL lines must hold for this fault.
    add = files to put into the copy on top: {name inside the add-on: content}."""
    if needs_old and not OLD:
        left_out.append(name); print("%-36s left out: only the comparison with the older add-on can notice it (give --old)" % name); return
    dst = os.path.join(OUT, name + ".mcaddon")
    zin = zipfile.ZipFile(SRC); zout = zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED)
    for item in zin.infolist():
        data = zin.read(item.filename)
        res = edit(item.filename, data)
        if res is None: continue
        zout.writestr(item, res)
    for n, data in (add or {}).items(): zout.writestr(n, data)
    zout.close()
    r = subprocess.run([sys.executable, CHECK, dst] + (["--old", OLD] if OLD else []), capture_output=True, text=True)
    lines = r.stdout.strip().splitlines()
    fails = [l.strip() for l in lines if "FAIL" in l]
    crashed = "Traceback" in r.stderr or r.returncode not in (0, 1) or not lines or not lines[-1].startswith("RESULT:")
    if name.startswith("ok_"):
        good = r.returncode == 0 and not fails and not crashed and lines[-1] == "RESULT: ALL CHECKS PASSED"
        # a run without --old must say in plain words that it is not the release check; a run with --old must not
        if any(l.startswith("NOTE: no --old given") for l in lines) != (OLD is None): good = False
        print("%-36s exit %d, %d problem line(s)%s" % (name, r.returncode, len(fails), ("   (the file as it is: passes, as it must)" if name == "ok_unchanged" else "   (nothing that shows was changed: passes, as it must)") if good else "   <-- THIS MUST PASS, BUT IT FAILS: " + (fails[0][:150] if fails else r.stderr.strip()[-150:])))
    else:
        hit = [l for l in fails if expect is None or expect in l]
        good = r.returncode == 1 and bool(hit) and not crashed
        why = "" if good else ("   <-- THE CHECKER STOPPED WITH A PYTHON ERROR" if crashed else "   <-- NOT NOTICED" if not fails else "   <-- noticed, but no line says '%s'" % expect)
        print("%-36s exit %d, %d problem line(s)%s%s" % (name, r.returncode, len(fails), (": " + (hit or fails)[0][5:165]) if fails else "", why))
    ok.append(good)

def cubes(g): return g["bones"][0]["cubes"]
def geo_edit(target, fn):
    """an edit of ONE model file (target = the end of its name)"""
    def e(name, data):
        if name.endswith(target):
            g = json.loads(data); fn(g["minecraft:geometry"][0]); return json.dumps(g).encode()
        return data
    return e
def pictures(machine, which, fn):
    """an edit of several pictures of one machine: fn(parts, picture number, the model)"""
    pat = re.compile(r"/cp_%s_(\d+)\.geo\.json$" % machine)
    def e(name, data):
        m = pat.search(name)
        if m and int(m.group(1)) in which:
            g = json.loads(data); fn(cubes(g["minecraft:geometry"][0]), int(m.group(1)), g["minecraft:geometry"][0]); return json.dumps(g).encode()
        return data
    return e
def parts_of(machine, i):
    """the parts of one picture of the add-on as it is"""
    n = [x for x in ZSRC.namelist() if x.endswith("/cp_%s_%d.geo.json" % (machine, i))][0]
    return cubes(json.loads(ZSRC.read(n))["minecraft:geometry"][0])
def block_file(machine, fn):
    def e(name, data):
        if name.endswith("blocks/cp_%s.json" % machine) and "_BP/" in name:
            b = json.loads(data); fn(b["minecraft:block"]); return json.dumps(b).encode()
        return data
    return e
ALL, MOVING_PICTURES = range(16), range(1, 16)

# ---------------------------------------------------------------- the file as it is
variant("ok_unchanged", lambda n, d: d)

# ---------------------------------------------------------------- models there, sizes, numbers (as before)
variant("missing_model", lambda n, d: None if n.endswith("cp_fridge_7.geo.json") else d, "not in the resource pack")
variant("wrong_model_name", geo_edit("cp_oven_9.geo.json", lambda g: g["description"].__setitem__("identifier", "geometry.cp_oven_x")), "not in the resource pack")
variant("door_too_far_out", geo_edit("cp_fridge_15.geo.json", lambda g: [c.__setitem__("size", [c["size"][0] + 9, c["size"][1], c["size"][2]]) for c in cubes(g) if c.get("rotation")]), "reaches")
variant("model_too_tall", geo_edit("cp_blender_3.geo.json", lambda g: cubes(g)[0].__setitem__("size", [12, 31, 12])), "px long along y")
variant("toast_jumps", geo_edit("cp_toaster_6.geo.json", lambda g: [c.__setitem__("origin", [c["origin"][0], 1, c["origin"][2]]) for c in cubes(g) if c["size"] == [3, 7, 5]]), "a part jumps")
variant("plate_jumps", geo_edit("cp_microwave_4.geo.json", lambda g: [c.__setitem__("rotation", [0, 240, 0]) for c in cubes(g) if c.get("rotation")]), "a part jumps")
variant("steam_in_mid_air", geo_edit("cp_teapot_2.geo.json", lambda g: cubes(g)[-1].__setitem__("origin", [-9.7, 12.0, -0.8])), "away from the spout")
variant("uv_outside_texture", geo_edit("cp_teapot_5.geo.json", lambda g: cubes(g)[0]["uv"]["up"].__setitem__("uv", [60, 60])), "outside the texture")
variant("two_decimals", geo_edit("cp_toaster_3.geo.json", lambda g: [c.__setitem__("origin", [c["origin"][0], 5.43, c["origin"][2]]) for c in cubes(g) if c["size"] == [3, 7, 5]]), "more than one decimal place")
variant("a_state_without_model", block_file("teapot", lambda b: b.__setitem__("permutations", b["permutations"][:-1])), "do not pick the models")
variant("texture_missing", lambda n, d: None if n.endswith("textures/blocks/cp_toaster.png") else d, "cp_toaster.png is missing")
variant("model_named_twice", geo_edit("cp_oven_11.geo.json", lambda g: g["description"].__setitem__("identifier", "geometry.cp_oven_10")), "is defined twice")
variant("seventeen_values", block_file("teapot", lambda b: b["description"]["states"].__setitem__("cp:anim", list(range(17)))), "not 0..15")
variant("one_more_state", block_file("teapot", lambda b: b["description"]["states"].__setitem__("cp:on", [False, True])), "more states than cp:anim")

# ---------------------------------------------------------------- the machine at rest (picture 0)
def door_forward(cs, i, g): cs[15]["origin"] = [cs[15]["origin"][0], cs[15]["origin"][1], cs[15]["origin"][2] - 2]
variant("rest_pose_changed", pictures("microwave", ALL, door_forward), "as in the older add-on", needs_old=True)     # the glass door 2 px further out, in all 16 pictures alike
def light_outside(cs, i, g): u = cs[0]["uv"]; u["north"], u["south"] = u["south"], u["north"]
variant("light_back_on_the_outside", pictures("microwave", ALL, light_outside), "(the back wall) its north face is cut from")
variant("steam_at_rest", pictures("teapot", [0], lambda cs, i, g: cs.extend(json.loads(json.dumps(parts_of("teapot", 5)[13:])))), "a pot at rest must not steam")
variant("fire_at_rest", pictures("oven", [0], lambda cs, i, g: cs.__setitem__(0, json.loads(json.dumps(parts_of("oven", 5)[0])))), "does not show the oven OFF")
variant("light_back_where_it_was", pictures("microwave", ALL, light_outside), "the list REST_CHANGED says what this face must be now", needs_old=True)
variant("rest_door_ajar", pictures("fridge", [0], lambda cs, i, g: [c.__setitem__("rotation", [0, -5, 0]) for c in cs if "rotation" in c]), "picture 0, part 10 (the door) is turned by")
variant("rest_part_gone", pictures("blender", [0], lambda cs, i, g: [cs.pop(k) for k in (10, 9, 8, 7)]), "picture 0 (the rest pose) has 11 parts")

# ---------------------------------------------------------------- what must stay still, what must move and how
variant("still_part_moves", pictures("teapot", MOVING_PICTURES, lambda cs, i, g: cs[4].__setitem__("origin", [-4, 9.5, -4])), "this must never change")     # the lid half a px up while it steams
def shift(cs, i, g):
    for c in cs:
        c["origin"] = [c["origin"][0] + 3, c["origin"][1], c["origin"][2]]
        if "pivot" in c: c["pivot"] = [c["pivot"][0] + 3, c["pivot"][1], c["pivot"][2]]
variant("hops_when_it_starts", pictures("blender", MOVING_PICTURES, shift), "(0->1 part")                 # the step 0 -> 1 is measured
variant("part_gone_while_moving", pictures("microwave", MOVING_PICTURES, lambda cs, i, g: cs.__delitem__(slice(15, None))), "has 15 parts, it must have 18")
variant("door_turns_inward", pictures("fridge", MOVING_PICTURES, lambda cs, i, g: [c.__setitem__("rotation", [0, -c["rotation"][1], 0]) for c in cs if "rotation" in c]), "INTO the fridge")
variant("door_opens_too_wide", pictures("fridge", MOVING_PICTURES, lambda cs, i, g: [c.__setitem__("rotation", [0, round(c["rotation"][1] * 105 / 96), 0]) for c in cs if "rotation" in c]), "the hand table for this picture says so")
variant("handle_stays_behind", pictures("fridge", MOVING_PICTURES, lambda cs, i, g: cs[11].__setitem__("rotation", [0, 0, 0])), "they must move as one")
variant("hinge_on_the_other_side", pictures("fridge", MOVING_PICTURES, lambda cs, i, g: [c.__setitem__("pivot", [6, 14, 6]) for c in cs if "rotation" in c]), "must all turn around the hinge")
variant("round_does_not_join_up", pictures("microwave", MOVING_PICTURES, lambda cs, i, g: [c.__setitem__("rotation", [0, (i * 20) % 360, 0]) for c in cs if "rotation" in c]), "the round does not join up")
variant("plate_turns_the_other_way", pictures("microwave", MOVING_PICTURES, lambda cs, i, g: [c.__setitem__("rotation", [0, (-c["rotation"][1]) % 360, 0]) for c in cs if "rotation" in c]), "the hand table for this picture says so")
variant("food_not_on_the_plate", pictures("microwave", MOVING_PICTURES, lambda cs, i, g: cs[14].__setitem__("rotation", [0, 0, 0])), "they must turn together")
variant("light_never_changes", pictures("microwave", MOVING_PICTURES, lambda cs, i, g: (cs[0]["uv"]["north"].__setitem__("uv", [32.5, 32.5]), cs[2]["uv"]["down"].__setitem__("uv", [32.5, 32.5]))), "it must pulse")
variant("blades_stand_still", pictures("blender", MOVING_PICTURES, lambda cs, i, g: [cs[k].__setitem__("rotation", [0, 0, 0]) for k in (5, 6)]), "does not turn at all")
variant("toast_sinks", pictures("toaster", MOVING_PICTURES, lambda cs, i, g: [cs[k].__setitem__("origin", [cs[k]["origin"][0], round(2 - cs[k]["origin"][1], 1), cs[k]["origin"][2]]) for k in (6, 7)]), "LOWER than at rest")
variant("second_toast_stays_down", pictures("toaster", MOVING_PICTURES, lambda cs, i, g: cs[7].__setitem__("origin", [1.5, 1, -2.5])), "never moves")
variant("toast_not_down_at_the_end", pictures("toaster", [15], lambda cs, i, g: [cs[k].__setitem__("origin", [cs[k]["origin"][0], 2.8, cs[k]["origin"][2]]) for k in (6, 7)]), "is not down again in picture 15")
variant("no_steam", pictures("teapot", MOVING_PICTURES, lambda cs, i, g: cs.__delitem__(slice(13, None))), "show no steam at all")
variant("puff_a_little_off", pictures("teapot", [6], lambda cs, i, g: cs[13].__setitem__("origin", [cs[13]["origin"][0], cs[13]["origin"][1], cs[13]["origin"][2] + 0.5])), "(a puff of steam) stands at")
variant("puff_sinks", pictures("teapot", [6], lambda cs, i, g: cs[13].__setitem__("origin", [cs[13]["origin"][0], 9.9, cs[13]["origin"][2]])), "a puff of steam sinks")
variant("picture_with_other_bounds", pictures("toaster", [9], lambda cs, i, g: g["description"].__setitem__("visible_bounds_width", 9)), "differs from picture 0 in more than its parts")
variant("fire_goes_out", pictures("oven", [8], lambda cs, i, g: cs.__setitem__(0, json.loads(json.dumps(parts_of("oven", 0)[0])))), "the fire must never go out")
variant("two_pictures_the_same", pictures("fridge", [2], lambda cs, i, g: cs.__setitem__(slice(None), json.loads(json.dumps(parts_of("fridge", 1))))), "are the same")
variant("pictures_swapped", lambda n, d: (ZSRC.read(n.replace("cp_microwave_4.", "cp_microwave_5.")).replace(b"cp_microwave_5", b"cp_microwave_4") if n.endswith("/cp_microwave_4.geo.json") else
                                          ZSRC.read(n.replace("cp_microwave_5.", "cp_microwave_4.")).replace(b"cp_microwave_4", b"cp_microwave_5") if n.endswith("/cp_microwave_5.geo.json") else d), "must turn by the same angle with every picture")

# ---------------------------------------------------------------- faces and textures
variant("face_left_out", pictures("fridge", ALL, lambda cs, i, g: cs[10]["uv"].__delitem__("south")), "has no south face")
variant("face_left_out_in_one_picture", pictures("blender", [9], lambda cs, i, g: cs[7]["uv"].__delitem__("north")), "picture 9, part 7 (the lower jar) has no north face")
variant("face_from_another_tile", pictures("teapot", MOVING_PICTURES, lambda cs, i, g: [f.__setitem__("uv", [16.5, 0.5]) for c in cs[13:] for f in c["uv"].values()]), "(a puff of steam) its north face is cut from")
variant("face_from_a_see_through_tile", pictures("fridge", ALL, lambda cs, i, g: [f.__setitem__("uv", [48.5, 48.5]) for f in cs[10]["uv"].values()]), "fully see-through")
variant("face_size_zero", pictures("toaster", ALL, lambda cs, i, g: cs[0]["uv"]["north"].__setitem__("uv_size", [0, 0])), "smears one dot")
variant("png_damaged", lambda n, d: d[:33] + b"\x00" * 64 if n.endswith("textures/blocks/cp_toaster.png") else d, "is damaged")
variant("state_texture_missing", lambda n, d: None if n.endswith("textures/blocks/cp_hot_plate_on.png") else d, "cp_hot_plate_on.png is missing")
def one_dot(n, d):
    if not n.endswith("textures/blocks/cp_fridge.png"): return d
    from PIL import Image
    im = Image.open(io.BytesIO(d)).convert("RGBA"); im.putpixel((50, 5), (255, 0, 0, 255)); out = io.BytesIO(); im.save(out, "PNG"); return out.getvalue()
variant("texture_one_dot_recoloured", one_dot, "is not the same file as in the older add-on", needs_old=True)
variant("new_texture_nobody_listed", lambda n, d: d, "is new (the older add-on does not have it", needs_old=True, add={RP + "textures/blocks/cp_new.png": ZSRC.read(RP + "textures/blocks/cp_oven.png")})
variant("texture_list_points_elsewhere", lambda n, d: d.replace(b'"textures/blocks/cp_toaster"', b'"textures/blocks/cp_fridge"') if n.endswith("textures/terrain_texture.json") else d,
        "terrain_texture.json: the texture key cp_toaster", needs_old=True)
variant("texture_list_with_another_name", lambda n, d: d.replace(b"atlas.terrain", b"atlas.items") if n.endswith("textures/terrain_texture.json") else d, "atlas.terrain")
variant("texture_key_not_listed", block_file("plate", lambda b: b["components"]["minecraft:material_instances"]["*"].__setitem__("texture", "cp_dine_dish")), "is not in terrain_texture.json")
variant("render_method_not_known", block_file("plate", lambda b: b["components"]["minecraft:material_instances"]["*"].__setitem__("render_method", "glass")), "is not a way of drawing the game knows")
variant("a_file_the_checker_does_not_read", lambda n, d: d, "this checker does not read it yet", add={RP + "blocks.json": b'{"format_version": "1.21.40", "cp:fridge": {"textures": "cp_oven", "sound": "stone"}}'})
variant("texture_of_another_kind_beside_it", lambda n, d: d, "block textures must be PNG files", add={RP + "textures/blocks/cp_fridge.tga": b"\x00" * 64})
variant("a_second_resource_pack", lambda n, d: d, "exactly one resource pack", add={"Other_RP/textures/blocks/cp_fridge.png": ZSRC.read(RP + "textures/blocks/cp_oven.png")})
def stored_another_way(n, d):
    if not n.endswith("textures/blocks/cp_fridge.png"): return d
    from PIL import Image
    im = Image.open(io.BytesIO(d)).convert("RGBA"); out = io.BytesIO(); im.save(out, "PNG", compress_level=1); return out.getvalue()
variant("ok_texture_stored_another_way", stored_another_way)       # the same picture, dot for dot, in other bytes: that is no change
variant("texture_of_another_machine", lambda n, d: ZSRC.read(n.replace("cp_fridge.png", "cp_teapot.png")) if n.endswith("textures/blocks/cp_fridge.png") else d, "fully see-through")

# ---------------------------------------------------------------- block files and the shape of the files
variant("state_sets_more_than_the_model", block_file("blender", lambda b: b["permutations"][8]["components"].__setitem__("minecraft:transformation", {"rotation": [0, 90, 0]})), "may change nothing but the model")
variant("state_swaps_the_texture", block_file("microwave", lambda b: b["permutations"][8]["components"].__setitem__("minecraft:material_instances", {"*": {"texture": "cp_oven", "render_method": "blend"}})), "may change nothing but the model")
variant("drawn_another_way", block_file("microwave", lambda b: b["components"]["minecraft:material_instances"]["*"].__setitem__("render_method", "opaque")), "the way the block is drawn must stay as it was", needs_old=True)
variant("texture_key_of_another_machine", block_file("oven", lambda b: b["components"]["minecraft:material_instances"]["*"].__setitem__("texture", "cp_toaster")), "is made for a 64x32 texture")
variant("box_of_a_block_changed", block_file("fridge", lambda b: b["components"]["minecraft:selection_box"].__setitem__("size", [12, 28, 12])), "minecraft:selection_box", needs_old=True)
variant("block_taken_out", lambda n, d: None if n.endswith("_BP/blocks/cp_mug.json") else d, "is gone - worlds would lose", needs_old=True)
variant("block_renamed", block_file("mug", lambda b: b["description"].__setitem__("identifier", "cp:cup")), "is new (the older add-on does not have it", needs_old=True)
variant("another_block_model_changed", geo_edit("cp_vending.geo.json", lambda g: cubes(g)[0].__setitem__("origin", [cubes(g)[0]["origin"][0], cubes(g)[0]["origin"][1] + 1, cubes(g)[0]["origin"][2]])),
        "cp:vending (model geometry.cp_vending)", needs_old=True)
variant("whole_block_tipped", block_file("vending", lambda b: b["components"].__setitem__("minecraft:transformation", {"rotation": [90, 0, 0]})), "moves, tips or resizes the whole block")
variant("model_asked_for_with_extras", block_file("vending", lambda b: b["components"].__setitem__("minecraft:geometry", {"identifier": "geometry.cp_vending", "bone_visibility": {"root": False}})), "by its plain name")
variant("game_model_name_typo", block_file("coffee", lambda b: b["components"].__setitem__("minecraft:geometry", "minecraft:geometry.full_blok")), "the game has no model of that name")
variant("bone_turned", pictures("teapot", MOVING_PICTURES, lambda cs, i, g: g["bones"][0].__setitem__("rotation", [0, 45, 0])), "has a bone with 'rotation'")
variant("part_with_a_word_not_known", pictures("teapot", [2], lambda cs, i, g: cs[1].__setitem__("inflate", 0.5)), "which this checker does not know")
def old_kind(n, d):
    if re.search(r"/cp_oven_\d+\.geo\.json$", n): g = json.loads(d); g["format_version"] = "1.8.0"; return json.dumps(g).encode()
    return d
variant("old_kind_of_model_file", old_kind, "format_version")
variant("model_file_names_its_parts_twice", lambda n, d: d.replace(b'"cubes":', b'"cubes": [], "cubes":', 1) if n.endswith("/cp_fridge_3.geo.json") else d, "it holds 'cubes' twice")
variant("model_file_is_not_json", lambda n, d: b"not json {" if n.endswith("/cp_fridge_3.geo.json") else d, "cannot be read")
variant("block_file_is_not_json", lambda n, d: b"not json {" if n.endswith("_BP/blocks/cp_teapot.json") else d, "cannot be read")

print("cases: %d | as they must be: %d%s" % (len(ok), sum(ok), " | left out (they need --old): %d" % len(left_out) if left_out else ""))
if left_out: print("NOTE: without --old this is not the whole self-test: " + ", ".join(left_out))
print("all noticed:", all(ok))
sys.exit(0 if all(ok) else 1)
