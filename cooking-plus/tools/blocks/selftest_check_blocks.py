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
import concurrent.futures, io, json, os, re, subprocess, sys, zipfile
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
ok = []; left_out = []; waiting = []
POOL = concurrent.futures.ThreadPoolExecutor(3)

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
        item.compress_type = zipfile.ZIP_STORED              # (a throw-away copy: quick to write, quick to read)
        zout.writestr(item, res)
    for n, data in (add or {}).items(): zout.writestr(n, data)
    zout.close()
    waiting.append(POOL.submit(judge, name, dst, expect))

def judge(name, dst, expect):
    """runs the checker on one copy (three at a time) -> (as it must be?, the line to print)"""
    r = subprocess.run([sys.executable, CHECK, dst] + (["--old", OLD] if OLD else []), capture_output=True, text=True)
    lines = r.stdout.strip().splitlines()
    fails = [l.strip() for l in lines if "FAIL" in l]
    crashed = "Traceback" in r.stderr or r.returncode not in (0, 1) or not lines or not lines[-1].startswith("RESULT:")
    if name.startswith("ok_"):
        good = r.returncode == 0 and not fails and not crashed and lines[-1] == "RESULT: ALL CHECKS PASSED"
        # a run without --old must say in plain words that it is not the release check; a run with --old must not
        if any(l.startswith("NOTE: no --old given") for l in lines) != (OLD is None): good = False
        line = ("%-36s exit %d, %d problem line(s)%s" % (name, r.returncode, len(fails), ("   (the file as it is: passes, as it must)" if name == "ok_unchanged" else "   (nothing that shows was changed: passes, as it must)") if good else "   <-- THIS MUST PASS, BUT IT FAILS: " + (fails[0][:150] if fails else r.stderr.strip()[-150:])))
    else:
        hit = [l for l in fails if expect is None or expect in l]
        good = r.returncode == 1 and bool(hit) and not crashed
        why = "" if good else ("   <-- THE CHECKER STOPPED WITH A PYTHON ERROR" if crashed else "   <-- NOT NOTICED" if not fails else "   <-- noticed, but no line says '%s'" % expect)
        line = ("%-36s exit %d, %d problem line(s)%s%s" % (name, r.returncode, len(fails), (": " + (hit or fails)[0][5:165]) if fails else "", why))
    os.remove(dst)
    return good, line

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
        "cp:vending: its parts are not where they were", needs_old=True)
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

# ---------------------------------------------------------------- v0.20.4: the blocks made from his models, the textures that move
FLIP = "textures/flipbook_textures.json"
def flip_edit(fn):
    def e(name, data):
        if name.endswith(FLIP): d = json.loads(data); fn(d); return json.dumps(d).encode()
        return data
    return e
def png_edit(target, fn):
    def e(name, data):
        if not name.endswith("textures/blocks/" + target): return data
        from PIL import Image
        im = fn(Image.open(io.BytesIO(data)).convert("RGBA")); out = io.BytesIO(); im.save(out, "PNG"); return out.getvalue()
    return e
def paste(im, src, dst):                       # one picture of a tall file (64 wide) put over another
    im.paste(im.crop((0, 64 * src, 64, 64 * src + 64)), (0, 64 * dst)); return im
def dot(im, at, colour): im.putpixel(at, colour); return im
def perm(b, cond): return [p for p in b["permutations"] if cond in p["condition"]][0]
variant("moving_texture_list_gone", lambda n, d: None if n.endswith(FLIP) else d, "is missing - the table FLIPBOOKS")
variant("moving_texture_slower", flip_edit(lambda d: d[1].__setitem__("ticks_per_frame", 20)), "'ticks_per_frame' is")
variant("moving_texture_fewer_pictures", flip_edit(lambda d: d[1].__setitem__("frames", [0, 1, 2, 3])), "'frames' is")
variant("moving_texture_blended", flip_edit(lambda d: d[0].__setitem__("blend_frames", True)), "'blend_frames' is")
variant("moving_texture_one_left_out", flip_edit(lambda d: d.pop(0)), "does not make the texture cp_chocolate_flow move")
variant("a_third_texture_moves", flip_edit(lambda d: d.append(dict(d[0], atlas_tile="cp_fridge"))), "the table FLIPBOOKS does not name it")
variant("moving_texture_from_another_file", flip_edit(lambda d: d[0].__setitem__("flipbook_texture", "textures/blocks/cp_slush_moving_frames")), "'flipbook_texture' is")
variant("ice_pictures_cut_short", png_edit("cp_slush_moving_frames.png", lambda im: im.crop((0, 0, 64, 64 * 15))), "one under the other")
variant("ice_first_picture_differs", png_edit("cp_slush_moving_frames.png", lambda im: dot(im, (3, 3), (255, 0, 0, 255))), "the first picture of")
variant("ice_two_pictures_the_same", png_edit("cp_slush_moving_frames.png", lambda im: paste(im, 3, 4)), "are the same")
variant("chocolate_picture_with_a_hole", png_edit("cp_chocolate_flow_frames.png", lambda im: (im.paste((0, 0, 0, 0), (0, 64 * 5, 64, 64 * 6)), im)[1]), "see-through")
variant("fountain_never_switches_on", block_file("chocolate_fountain", lambda b: b["permutations"].remove(perm(b, "cp:on"))), "the state entry \"q.block_state('cp:on') == true\"")
variant("fountain_on_with_the_still_texture", block_file("chocolate_fountain", lambda b: perm(b, "cp:on")["components"]["minecraft:material_instances"]["*"].__setitem__("texture", "cp_chocolate_fountain_off")),
        "the state entry \"q.block_state('cp:on') == true\"")
variant("slushy_level_shows_another", block_file("slushy_maker", lambda b: perm(b, "cp:red') == 2 && q.block_state('cp:blue') == 3")["components"].__setitem__("minecraft:geometry", "geometry.cp_slushy_r3b2")), "cp:slushy_maker: 'permutations")
variant("air_fryer_without_its_switch", block_file("air_fryer", lambda b: b["description"].pop("states")), "it must have the one state cp:on")
variant("knife_block_faces_the_wrong_way", block_file("knife_block", lambda b: perm(b, "'north'")["components"]["minecraft:transformation"].__setitem__("rotation", [0, 0, 0])), "'north'")
variant("slushy_maker_does_not_turn", block_file("slushy_maker", lambda b: b["description"].pop("traits")), "cp:slushy_maker: 'description / traits' is gone")
variant("box_is_not_the_outline", block_file("water_filter", lambda b: b["components"]["minecraft:collision_box"].__setitem__("size", [16, 16, 16])), "the box a player bumps into")
variant("light_nobody_asked_for", block_file("air_fryer", lambda b: b["components"].__setitem__("minecraft:light_emission", 15)), "its components are")
variant("coffee_machine_a_cube_again", block_file("coffee", lambda b: b["components"].__setitem__("minecraft:geometry", "minecraft:geometry.full_block")), "its model is")
variant("food_with_another_foods_texture", block_file("placed_burger", lambda b: b["components"]["minecraft:material_instances"]["*"].__setitem__("texture", "cp_placed_taco")), "it must be drawn with the texture cp_placed_burger")
variant("food_of_another_shape", block_file("placed_burger", lambda b: b["components"].__setitem__("minecraft:geometry", "geometry.cp_food_ramen")), "its model is")
variant("glass_drawn_solid", block_file("placed_smoothie", lambda b: b["components"]["minecraft:material_instances"]["*"].__setitem__("render_method", "opaque")), "it must be drawn with the texture cp_placed_smoothie, \"blend\"")
variant("food_drawn_see_through", block_file("placed_taco", lambda b: b["components"]["minecraft:material_instances"]["*"].__setitem__("render_method", "alpha_test")), "it must be drawn with the texture cp_placed_taco, \"opaque\"")
variant("food_block_gone", lambda n, d: None if n.endswith("_BP/blocks/cp_placed_taco.json") else d, "cp:placed_taco is not in the add-on")
variant("food_nobody_listed", lambda n, d: d, "no table of this checker names it",
        add={[x for x in ZSRC.namelist() if x.endswith("_BP/blocks/cp_placed_taco.json")][0].replace("taco", "new"): ZSRC.read([x for x in ZSRC.namelist() if x.endswith("_BP/blocks/cp_placed_taco.json")][0]).replace(b"cp:placed_taco", b"cp:placed_new")})
variant("slushy_part_gone", geo_edit("cp_slushy_r4b4.geo.json", lambda g: cubes(g).pop(40)), "parts, the table says 99")
variant("knife_too_thin", geo_edit("cp_knife_block.geo.json", lambda g: cubes(g)[20].__setitem__("size", [cubes(g)[20]["size"][0], 0.04, cubes(g)[20]["size"][2]])), "thinner than 0.1")
variant("fountain_two_decimals", geo_edit("cp_chocolate_fountain_off.geo.json", lambda g: cubes(g)[30].__setitem__("origin", [cubes(g)[30]["origin"][0], 4.23, cubes(g)[30]["origin"][2]])), "more than one decimal place")
variant("burger_box_is_a_whole_block", block_file("placed_burger", lambda b: b["components"]["minecraft:selection_box"].update(origin=[-8, 0, -8], size=[16, 16, 16])), "the box a player points at")
variant("taco_has_no_parts_but_two", geo_edit("cp_food_taco.geo.json", lambda g: cubes(g).__delitem__(slice(2, None))), "a food must have 3 to")
variant("deep_fryer_without_its_basket", geo_edit("cp_deep_fryer.geo.json", lambda g: cubes(g).pop(6)), "parts, the table says 8")
variant("solid_texture_with_a_hole", png_edit("cp_water_filter.png", lambda im: dot(im, (255, 127), (0, 0, 0, 0))), "has see-through dots")
variant("glass_texture_made_solid", png_edit("cp_placed_smoothie.png", lambda im: (im.putalpha(255), im)[1]), "must have glass that is partly see-through")
variant("food_texture_missing", lambda n, d: None if n.endswith("textures/blocks/cp_placed_taco.png") else d, "cp_placed_taco.png is missing")
# ---- what only the pins (step 11) and the stricter tables notice: a review made these and the checker of that day let them through
LOOKED = "is not the model that was looked at"
def mirror(axis):
    def fn(g):
        for c in cubes(g): c["origin"][axis] = round(-(c["origin"][axis] + c["size"][axis]), 1)
    return fn
def one_face(g, fn):
    c = [c for c in cubes(g) if c["uv"]][0]; fn(c["uv"][sorted(c["uv"])[0]])
def unturn_up_down(g):
    for c in cubes(g):
        for f in ("up", "down"):
            if f not in c["uv"]: continue                     # (left out: hidden by another part)
            u = c["uv"][f]; u["uv"] = [u["uv"][0] + u["uv_size"][0], u["uv"][1] + u["uv_size"][1]]; u["uv_size"] = [-u["uv_size"][0], -u["uv_size"][1]]
variant("knife_block_mirrored", geo_edit("cp_knife_block.geo.json", mirror(0)), LOOKED)
variant("water_filter_mirrored", geo_edit("cp_water_filter.geo.json", mirror(0)), LOOKED)
variant("slushy_front_and_back_swapped", geo_edit("cp_slushy_r4b4.geo.json", mirror(2)), LOOKED)
variant("cup_handle_on_the_other_side", geo_edit("cp_food_cappuccino.geo.json", mirror(0)), LOOKED)
variant("fountain_inner_part_moved", geo_edit("cp_chocolate_fountain_on.geo.json", lambda g: cubes(g)[4]["origin"].__setitem__(0, round(cubes(g)[4]["origin"][0] + 0.3, 1))), LOOKED)
variant("fryer_handle_moved", geo_edit("cp_air_fryer.geo.json", lambda g: cubes(g)[2]["origin"].__setitem__(0, 2)), LOOKED)
variant("burger_part_bigger", geo_edit("cp_food_burger.geo.json", lambda g: cubes(g)[5]["size"].__setitem__(1, cubes(g)[5]["size"][1] + 0.5)), LOOKED)
variant("coffee_pot_lower", geo_edit("cp_coffee.geo.json", lambda g: cubes(g)[3]["size"].__setitem__(1, 2)), LOOKED)
variant("fountain_one_part_twice", geo_edit("cp_chocolate_fountain_on.geo.json", lambda g: cubes(g).__setitem__(60, json.loads(json.dumps(cubes(g)[61])))), LOOKED)
variant("fountain_part_jumps_when_switched", geo_edit("cp_chocolate_fountain_off.geo.json", lambda g: cubes(g)[38]["size"].__setitem__(2, round(cubes(g)[38]["size"][2] + 0.1, 1))), "a part would jump when the block is switched")
variant("face_from_another_place", geo_edit("cp_slushy_r4b4.geo.json", lambda g: one_face(g, lambda u: u.__setitem__("uv", [20, 150]))), LOOKED)
variant("tank_face_shifted", geo_edit("cp_water_filter.geo.json", lambda g: cubes(g)[6]["uv"]["north"].__setitem__("uv", [cubes(g)[6]["uv"]["north"]["uv"][0] + 3, cubes(g)[6]["uv"]["north"]["uv"][1] + 3])), LOOKED)
variant("burger_shows_another_place", geo_edit("cp_food_burger.geo.json", lambda g: one_face(g, lambda u: u.__setitem__("uv", [u["uv"][0] + (1 if u["uv"][0] < 9 else -1), u["uv"][1]]))), LOOKED)
variant("fruit_face_part_of_the_picture", geo_edit("cp_food_strawberry.geo.json", lambda g: one_face(g, lambda u: u.__setitem__("uv_size", [v / 2 for v in u["uv_size"]]))), LOOKED)
def swap_faces(g):
    c = cubes(g); a, b = json.loads(json.dumps(c[3]["uv"])), json.loads(json.dumps(c[6]["uv"])); c[3]["uv"], c[6]["uv"] = b, a
variant("two_parts_with_each_others_faces", geo_edit("cp_chocolate_fountain_on.geo.json", swap_faces), LOOKED)
variant("up_and_down_faces_not_turned", geo_edit("cp_slushy_r4b4.geo.json", unturn_up_down), LOOKED)
NOT_LOOKED = "is not the picture that was looked at"
def swap_files(a, b):
    A = [x for x in ZSRC.namelist() if x.endswith(a)][0]; B = [x for x in ZSRC.namelist() if x.endswith(b)][0]
    return lambda n, d: ZSRC.read(B) if n == A else ZSRC.read(A) if n == B else d
def copy_of(target, source):
    S = [x for x in ZSRC.namelist() if x.endswith(source)][0]
    return lambda n, d: ZSRC.read(S) if n.endswith(target) else d
def recolour(im):
    r, g, b, a = im.split(); from PIL import Image; return Image.merge("RGBA", (b, g, r, a))
def upside_down(im): from PIL import Image; return im.transpose(Image.FLIP_TOP_BOTTOM)
def roll_rows(im, rows): from PIL import ImageChops; return ImageChops.offset(im, 0, rows)
def black_patch(im): im.paste((0, 0, 0, 255), (175, 1, 199, 24)); return im
def glass_less_clear(im):
    a = im.getchannel("A").point(lambda v: 250 if 120 <= v < 255 else v); im.putalpha(a); return im
def strip(count, order=None, each=None):
    def fn(im):
        w, h = im.size[0], im.size[1] // count
        fr = [im.crop((0, h * k, w, h * (k + 1))) for k in range(count)]
        if order: fr = [fr[k] for k in order]
        if each: fr = [each(k, f) for k, f in enumerate(fr)]
        out = im.copy()
        for k, f in enumerate(fr): out.paste(f, (0, h * k))
        return out
    return fn
variant("two_foods_with_each_others_picture", swap_files("textures/blocks/cp_placed_taco.png", "textures/blocks/cp_placed_burger.png"), "(it is the picture of textures/blocks/cp_placed_")
variant("lemon_is_a_bagel", copy_of("textures/blocks/cp_placed_lemon.png", "textures/blocks/cp_placed_bagel.png"), "(it is the picture of textures/blocks/cp_placed_bagel.png)")
variant("ramen_upside_down", png_edit("cp_placed_ramen.png", upside_down), NOT_LOOKED)
variant("coffee_tile_rows_swapped", png_edit("cp_coffee.png", lambda im: roll_rows(im, 16)), NOT_LOOKED)
variant("fryer_on_looks_switched_off", copy_of("textures/blocks/cp_air_fryer_on.png", "textures/blocks/cp_air_fryer.png"), "(it is the picture of textures/blocks/cp_air_fryer.png)")
variant("fountain_off_shows_chocolate", copy_of("textures/blocks/cp_chocolate_fountain_off.png", "textures/blocks/cp_chocolate_fountain_on.png"), NOT_LOOKED)
variant("knife_block_recoloured", png_edit("cp_knife_block.png", recolour), NOT_LOOKED)
variant("water_filter_upside_down", png_edit("cp_water_filter.png", upside_down), NOT_LOOKED)
variant("tank_front_painted_over", png_edit("cp_water_filter.png", black_patch), NOT_LOOKED)
variant("glass_nearly_solid", png_edit("cp_placed_smoothie.png", glass_less_clear), NOT_LOOKED)
def terrain_edit(fn):
    def e(name, data):
        if name.endswith("textures/terrain_texture.json"): d = json.loads(data); fn(d["texture_data"]); return json.dumps(d).encode()
        return data
    return e
variant("taco_key_gives_the_burger", terrain_edit(lambda t: t.__setitem__("cp_placed_taco", {"textures": "textures/blocks/cp_placed_burger"})), "terrain_texture.json must give the texture cp_placed_taco")
variant("fryer_on_key_gives_off", terrain_edit(lambda t: t.__setitem__("cp_air_fryer_on", {"textures": "textures/blocks/cp_air_fryer"})), "terrain_texture.json must give the texture cp_air_fryer_on")
variant("ice_runs_backwards", png_edit("cp_slush_moving_frames.png", strip(16, order=[0] + list(range(15, 0, -1)))), "the order is wrong")
variant("ice_one_picture_again", png_edit("cp_slush_moving_frames.png", strip(16, order=[0, 1, 2, 3, 4, 5, 6, 7, 8, 4, 10, 11, 12, 13, 14, 15])), "is picture 4 again")
variant("ice_pictures_shifted", png_edit("cp_slush_moving_frames.png", strip(16, each=lambda k, f: f if k == 0 else roll_rows(f, 3))), "not the picture that was looked at")
variant("chocolate_two_pictures_swapped", png_edit("cp_chocolate_flow_frames.png", strip(8, order=[0, 1, 2, 5, 4, 3, 6, 7])), "the order is wrong")
variant("chocolate_half_a_loop", png_edit("cp_chocolate_flow_frames.png", strip(8, order=[0, 1, 2, 3, 0, 1, 2, 3])), "again - all 8 pictures")
variant("chocolate_two_pictures_only", png_edit("cp_chocolate_flow_frames.png", strip(8, order=[0, 1, 0, 1, 0, 1, 0, 1])), "again - all 8 pictures")
def lang_edit(fn):
    def e(name, data):
        if name.endswith("texts/en_US.lang"): return fn(data.decode("utf-8")).encode("utf-8")
        return data
    return e
variant("fountain_without_a_name", lang_edit(lambda t: "\n".join(l for l in t.split("\n") if not l.startswith("tile.cp:chocolate_fountain.name="))), "cp:chocolate_fountain has no name")
variant("taco_name_line_misspelt", lang_edit(lambda t: t.replace("tile.cp:placed_taco.name=", "tile.cp:placed_taco=")), "cp:placed_taco has no name")
variant("no_food_has_a_name", lang_edit(lambda t: "\n".join(l for l in t.split("\n") if not l.startswith("tile.cp:placed_"))), "has no name")
variant("a_name_twice", lang_edit(lambda t: t + "\ntile.cp:knife_block.name=Something Else\n"), "twice")
def doc_file(machine, fn):                     # the whole block file (block_file() gives only what is inside "minecraft:block")
    def e(name, data):
        if name.endswith("_BP/blocks/cp_%s.json" % machine): d = json.loads(data); fn(d); return json.dumps(d).encode()
        return data
    return e
variant("food_in_an_old_file_format", doc_file("placed_taco", lambda d: d.__setitem__("format_version", "1.19.50")), "format_version")
variant("fountain_in_a_too_new_format", doc_file("chocolate_fountain", lambda d: d.__setitem__("format_version", "1.26.80")), "format_version")
variant("pizza_slice_list_misspelt", block_file("placed_pizza_slice", lambda b: b["description"]["menu_category"].__setitem__("category", "itmes")), "menu_category is")
variant("knife_block_not_in_the_list", block_file("knife_block", lambda b: b["description"].pop("menu_category")), "menu_category is")
variant("burger_cannot_be_broken", block_file("placed_burger", lambda b: b["components"].__setitem__("minecraft:destructible_by_mining", False)), "breaking it by hand")
variant("slushy_maker_takes_ten_minutes", block_file("slushy_maker", lambda b: b["components"]["minecraft:destructible_by_mining"].__setitem__("seconds_to_destroy", 600)), "seconds_to_destroy' is 600")
def ok_other_bytes(n, d):
    if not n.endswith("textures/blocks/cp_slush_moving_frames.png"): return d
    from PIL import Image
    im = Image.open(io.BytesIO(d)); out = io.BytesIO(); im.save(out, "PNG", compress_level=1); return out.getvalue()
variant("ok_ice_stored_another_way", ok_other_bytes)

# ---- v0.20.5: textures of their own for some parts, faces left out, levels, dishes, spills
def drop_face(k, f): return lambda g: cubes(g)[k]["uv"].pop(f)
def add_big(name, data):                       # a moving texture as big as before v0.20.5 (the game copies every picture of it, all the time)
    from PIL import Image
    if name.endswith("textures/blocks/cp_slush_moving_frames.png") or name.endswith("textures/blocks/cp_slush_moving.png"):
        im = Image.open(io.BytesIO(data)); im = im.resize((im.size[0] * 4, im.size[1] * 4), 0); out = io.BytesIO(); im.save(out, "PNG"); return out.getvalue()
    return data
variant("ice_texture_big_again", add_big, "keep it small")
variant("ice_still_while_on", block_file("slushy_maker", lambda b: perm(b, "cp:on")["components"]["minecraft:material_instances"]["slush"].__setitem__("texture", "cp_slush_still")), "the table says")
variant("ice_moves_while_off", block_file("slushy_maker", lambda b: b["components"]["minecraft:material_instances"]["slush"].__setitem__("texture", "cp_slush_moving")), "the table says")
variant("slushy_tanks_swapped", geo_edit("cp_slushy_r1b4.geo.json", mirror(0)), "slush stands")
variant("slushy_one_cup_too_high", geo_edit("cp_slushy_r1b0.geo.json", lambda g: [c["origin"].__setitem__(1, c["origin"][1] + 1) for c in cubes(g)[75:]]), "slush stands")
variant("parts_with_an_unknown_texture", block_file("chocolate_fountain", lambda b: perm(b, "cp:on")["components"]["minecraft:material_instances"]["flow"].__setitem__("texture", "cp_vending")), "PART_TEXTURES")
variant("parts_without_their_texture", block_file("chocolate_fountain", lambda b: perm(b, "cp:on")["components"]["minecraft:material_instances"].pop("flow")), "which the block does not name")
variant("a_face_one_can_see_left_out", geo_edit("cp_chocolate_fountain_off.geo.json", drop_face(0, "north")), "shows a hole there")
variant("burger_plate_not_given_back", block_file("placed_burger", lambda b: perm(b, "cp:dish') == 1")["components"].__setitem__("minecraft:loot", "loot_tables/cp_nothing.json")), "broken it must drop")
variant("latte_gives_a_plate", block_file("placed_latte", lambda b: perm(b, "cp:dish') == 1")["components"].__setitem__("minecraft:loot", "loot_tables/cp/burger_1.json")), "broken it must drop")
variant("spilled_plate_in_the_creative_list", block_file("spilled_plate_red", lambda b: b["description"].__setitem__("menu_category", {"category": "items"})), "menu_category is")
variant("spilled_plate_gives_nothing", block_file("spilled_plate_red", lambda b: b["components"].__setitem__("minecraft:loot", "loot_tables/cp_nothing.json")), "broken it must drop the plate")
variant("puddle_stops_the_player", block_file("slush_spill", lambda b: b["components"].__setitem__("minecraft:collision_box", True)), "must be walked through")
variant("puddle_of_the_other_colour", block_file("slush_spill", lambda b: b["permutations"][0]["components"].__setitem__("minecraft:geometry", "geometry.cp_slush_blue_3")), "do not pick its six models")
variant("vending_shows_another_place", geo_edit("cp_vending.geo.json", lambda g: cubes(g)[0]["uv"]["north"]["uv"].__setitem__(0, cubes(g)[0]["uv"]["north"]["uv"][0] + 8)), "same dots as in the older add-on", needs_old=True)

for w in waiting:
    good, line = w.result(); print(line); ok.append(good)
print("cases: %d | as they must be: %d%s" % (len(ok), sum(ok), " | left out (they need --old): %d" % len(left_out) if left_out else ""))
if left_out: print("NOTE: without --old this is not the whole self-test: " + ", ".join(left_out))
print("all noticed:", all(ok))
sys.exit(0 if all(ok) else 1)
