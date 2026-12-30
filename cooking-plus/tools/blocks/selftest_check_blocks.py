#!/usr/bin/env python3
"""Does check_blocks.py notice broken block models? Each case copies the add-on with ONE thing broken
(a model missing, a door that reaches too far, toast that jumps, steam in mid-air, ...) and runs the
checker on the copy: it must fail on every one of them and pass on the file as it is.
usage: python3 cooking-plus/tools/blocks/selftest_check_blocks.py <cooking-plus.mcaddon> <a folder for the broken copies>
"""
import json, os, subprocess, sys, zipfile
SRC, OUT = sys.argv[1:3]
CHECK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "check_blocks.py")
os.makedirs(OUT, exist_ok=True)
def variant(name, edit):
    dst = os.path.join(OUT, name + ".mcaddon")
    zin = zipfile.ZipFile(SRC); zout = zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED)
    for item in zin.infolist():
        data = zin.read(item.filename)
        res = edit(item.filename, data)
        if res is None: continue
        zout.writestr(item, res)
    zout.close()
    r = subprocess.run([sys.executable, CHECK, dst], capture_output=True, text=True)
    fails = [l.strip() for l in r.stdout.splitlines() if "FAIL" in l]
    if name.startswith("ok_"): print("%-34s exit %d, %d problem line(s)%s" % (name, r.returncode, len(fails), "   (the file as it is: passes, as it must)" if r.returncode == 0 else "   <-- THE UNCHANGED FILE FAILS"))
    else: print("%-34s exit %d, %d problem line(s)%s" % (name, r.returncode, len(fails), (": " + fails[0][:150]) if fails else "   <-- NOT NOTICED"))
    return r.returncode != 0
def geo_edit(target, fn):
    def e(name, data):
        if name.endswith(target):
            g = json.loads(data); fn(g["minecraft:geometry"][0]); return json.dumps(g).encode()
        return data
    return e
def cubes(g): return g["bones"][0]["cubes"]
ok = []
ok.append(variant("ok_unchanged", lambda n, d: d) is False)
ok.append(variant("missing_model", lambda n, d: None if n.endswith("cp_fridge_7.geo.json") else d))
ok.append(variant("wrong_model_name", geo_edit("cp_oven_9.geo.json", lambda g: g["description"].__setitem__("identifier", "geometry.cp_oven_x"))))
ok.append(variant("door_too_far_out", geo_edit("cp_fridge_15.geo.json", lambda g: [c.__setitem__("size", [c["size"][0] + 9, c["size"][1], c["size"][2]]) for c in cubes(g) if c.get("rotation")])))
ok.append(variant("model_too_tall", geo_edit("cp_blender_3.geo.json", lambda g: cubes(g)[0].__setitem__("size", [12, 31, 12]))))
ok.append(variant("toast_jumps", geo_edit("cp_toaster_6.geo.json", lambda g: [c.__setitem__("origin", [c["origin"][0], 1, c["origin"][2]]) for c in cubes(g) if c["size"] == [3, 7, 5]])))
ok.append(variant("plate_jumps", geo_edit("cp_microwave_4.geo.json", lambda g: [c.__setitem__("rotation", [0, 240, 0]) for c in cubes(g) if c.get("rotation")])))
ok.append(variant("steam_in_mid_air", geo_edit("cp_teapot_2.geo.json", lambda g: cubes(g)[-1].__setitem__("origin", [-9.7, 12.0, -0.8]))))
ok.append(variant("uv_outside_texture", geo_edit("cp_teapot_5.geo.json", lambda g: cubes(g)[0]["uv"]["up"].__setitem__("uv", [60, 60]))))
ok.append(variant("two_decimals", geo_edit("cp_toaster_3.geo.json", lambda g: [c.__setitem__("origin", [c["origin"][0], 5.43, c["origin"][2]]) for c in cubes(g) if c["size"] == [3, 7, 5]])))
def block_edit(n, d):
    if n.endswith("blocks/cp_teapot.json"):
        b = json.loads(d); b["minecraft:block"]["permutations"] = b["minecraft:block"]["permutations"][:-1]; return json.dumps(b).encode()
    return d
ok.append(variant("a_state_without_model", block_edit))
def tex_edit(n, d):
    return None if n.endswith("textures/blocks/cp_toaster.png") else d
ok.append(variant("texture_missing", tex_edit))
print("all noticed:", all(ok))
sys.exit(0 if all(ok) else 1)
