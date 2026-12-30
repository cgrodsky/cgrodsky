#!/usr/bin/env python3
"""Check the block models of the built add-on without a game.
usage: python3 cooking-plus/tools/blocks/check_blocks.py [cooking-plus.mcaddon] [--old <older .mcaddon>]

Why: Mojang's dedicated server reads only the behaviour pack. A model that is missing, too big or cut from
outside its texture shows up only in the game - and a model that is too big hides EVERY custom block in
its 16x16x16 piece of the world. So this reads the add-on file itself and checks, for every block:
  1. every model the block (or one of its states) asks for is in the resource pack, exactly once
  2. a moving machine ("cp:anim") has the states 0..15 and one model per state
  3. size: at most 30 px along one axis and at most 14 px outside the block (turned parts included;
     measured by others on Windows 1.26.70.3: 31 px / 15 px outside are not drawn)
  4. every face is cut from inside the block's texture, and the texture is there
  5. numbers have at most one decimal place where the generators made them (the game rounds to that)
  6. how far the fastest part moves from one picture to the next (smoothness), next to the older file
     if one is given with --old
"""
import io, itertools, json, math, struct, sys, zipfile

LIMIT_LEN, OUTSIDE = 30.0, 14.0
MOVING = ["cp:blender", "cp:toaster", "cp:microwave", "cp:oven", "cp:teapot", "cp:fridge"]
SWING = {"cp:fridge"}          # played 0,1..15 and back (cp_main.js: animate(..., swing)); the others go 1..15,1..15,...
MAX_STEP = 2.5                 # px a part may move between two pictures that follow each other

def rot(p, piv, r, sign=1):
    x, y, z = (p[i] - piv[i] for i in range(3))
    rx, ry, rz = (math.radians(a) * sign for a in r)
    x, z = x * math.cos(ry) + z * math.sin(ry), -x * math.sin(ry) + z * math.cos(ry)
    y, z = y * math.cos(rx) - z * math.sin(rx), y * math.sin(rx) + z * math.cos(rx)
    x, y = x * math.cos(rz) - y * math.sin(rz), x * math.sin(rz) + y * math.cos(rz)
    return (x + piv[0], y + piv[1], z + piv[2])

def corners(c, sign=1):
    o, s = c["origin"], c["size"]
    r = c.get("rotation"); piv = c.get("pivot", [o[i] + s[i] / 2 for i in range(3)])
    pts = [tuple(o[i] + d[i] * s[i] for i in range(3)) for d in itertools.product((0, 1), repeat=3)]
    return [rot(p, piv, r, sign) for p in pts] if r and any(r) else pts

def png_size(data):
    assert data[:8] == b"\x89PNG\r\n\x1a\n", "not a PNG"
    return struct.unpack(">II", data[16:24])

class Pack:
    def __init__(self, path):
        self.z = zipfile.ZipFile(path); self.names = self.z.namelist()
        self.bp = [n for n in self.names if "_BP/" in n]; self.rp = [n for n in self.names if "_RP/" in n]
        self.geo = {}; self.dups = []
        for n in self.rp:
            if "/models/" in n and n.endswith(".json"):
                for g in json.loads(self.z.read(n)).get("minecraft:geometry", []):
                    ident = g["description"]["identifier"]
                    if ident in self.geo: self.dups.append(ident)
                    self.geo[ident] = (n, g)
        self.blocks = {}
        for n in self.bp:
            if "/blocks/" in n and n.endswith(".json"):
                b = json.loads(self.z.read(n))["minecraft:block"]; self.blocks[b["description"]["identifier"]] = b
        tt = [n for n in self.rp if n.endswith("textures/terrain_texture.json")]
        self.terrain = json.loads(self.z.read(tt[0]))["texture_data"] if tt else {}
        self.rp_root = self.rp[0].split("_RP/")[0] + "_RP/" if self.rp else ""

    def models_of(self, b):
        """[(state value or None, geometry identifier)] - the base model and one per permutation"""
        def ident(v): return v if isinstance(v, str) else v.get("identifier")
        out = []
        g = b.get("components", {}).get("minecraft:geometry")
        if g is not None: out.append((None, ident(g)))
        for p in b.get("permutations", []):
            g = p.get("components", {}).get("minecraft:geometry")
            if g is not None: out.append((p.get("condition"), ident(g)))
        return out

    def cubes(self, ident):
        return [c for bone in self.geo[ident][1].get("bones", []) for c in bone.get("cubes", [])]

def frame_order(bid):
    return list(range(0, 16)) if bid in SWING else list(range(1, 16)) + [1]

def apart(x, y):
    """How far two parts are apart: every corner of the one to the nearest corner of the other, the largest
    of those. A square that has turned half a turn is the same picture again, and counts as not moved."""
    cx, cy = corners(x), corners(y)
    return max(max(min(math.dist(p, q) for q in cy) for p in cx), max(min(math.dist(p, q) for q in cx) for p in cy))

def centre(c):
    return [c["origin"][i] + c["size"][i] / 2 for i in range(3)]

# Parts that come and go. Teapot: the pot is the first 13 parts, every part after that is a puff of steam.
# A puff may only appear at the spout tip and only vanish at the top of its way.
STEAM = {"cp:teapot": {"from": 13, "spout": (-8.9, 7.8, 0.0), "top_y": 14.0}}

def biggest_step(cubes_of, bid, order):
    """-> (largest move of one part between two pictures that follow each other, where, list of problems)"""
    worst = (0.0, None); problems = []
    st = STEAM.get(bid)
    for a, b in zip(order, order[1:]):
        ca, cb = cubes_of(a), cubes_of(b)
        if st:
            sa, sb = ca[st["from"]:], cb[st["from"]:]; ca, cb = ca[:st["from"]], cb[:st["from"]]
            # which puff of picture a is which puff of picture b: the nearest pairs first (a puff only rises a little)
            pairs = sorted((apart(x, y), i, k) for i, x in enumerate(sa) for k, y in enumerate(sb))
            gone, used = set(range(len(sa))), set()
            for d, i, k in pairs:
                if d > MAX_STEP: break
                if i in gone and k not in used:
                    gone.discard(i); used.add(k)
                    if centre(sb[k])[1] < centre(sa[i])[1]: problems.append("%d->%d: a puff of steam sinks" % (a, b))
                    if d > worst[0]: worst = (d, "%d->%d steam" % (a, b))
            for i in sorted(gone):                            # a puff that is no longer there must have been at the top
                if centre(sa[i])[1] < st["top_y"]: problems.append("%d->%d: a puff of steam vanishes in mid-air (at height %.1f)" % (a, b, centre(sa[i])[1]))
            for i, y in enumerate(sb):                        # every puff that is new in picture b starts at the spout
                if i not in used and math.dist(centre(y), st["spout"]) > 1.0:
                    problems.append("%d->%d: a puff of steam appears away from the spout (at %s)" % (a, b, [round(v, 1) for v in centre(y)]))
        if len(ca) != len(cb): problems.append("%d->%d: the number of parts changes (%d, %d)" % (a, b, len(ca), len(cb))); continue
        for i, (x, y) in enumerate(zip(ca, cb)):
            if x["size"] != y["size"]:                        # a part that changes size (the drink's level): its far corner moves
                d = max(abs(x["size"][k] - y["size"][k]) + abs(x["origin"][k] - y["origin"][k]) for k in range(3))
            else: d = apart(x, y)
            if d > worst[0]: worst = (d, "%d->%d part %d" % (a, b, i))
    return worst[0], worst[1], problems

def main():
    args = sys.argv[1:]; old = None
    if "--old" in args: i = args.index("--old"); old = args[i + 1]; del args[i:i + 2]
    path = args[0] if args else "cooking-plus.mcaddon"
    P = Pack(path); bad = []
    def fail(s): bad.append(s); print("  FAIL " + s)
    print("add-on:", path, "| blocks:", len(P.blocks), "| models in the resource pack:", len(P.geo))
    for d in P.dups: fail("model %s is defined twice" % d)

    print("1-5. every block: models there, size, texture")
    seen_models = 0
    for bid in sorted(P.blocks):
        b = P.blocks[bid]; models = P.models_of(b)
        mi = b.get("components", {}).get("minecraft:material_instances", {})
        tex_keys = sorted({v.get("texture") for v in mi.values() if isinstance(v, dict) and v.get("texture")})
        tex_size = None
        for key in tex_keys:
            t = P.terrain.get(key)
            if not t: fail("%s: texture key %s is not in terrain_texture.json" % (bid, key)); continue
            f = t["textures"] if isinstance(t["textures"], str) else t["textures"][0]
            fn = P.rp_root + f + ".png"
            if fn not in P.names: fail("%s: texture file %s is missing" % (bid, fn)); continue
            tex_size = png_size(P.z.read(fn))
        worst_len = 0.0; worst_out = 0.0; own = 0
        for cond, ident in models:
            if ident.startswith("minecraft:"): continue       # one of the game's own models
            if ident not in P.geo: fail("%s asks for the model %s, which is not in the resource pack" % (bid, ident)); continue
            seen_models += 1; own += 1
            g = P.geo[ident][1]; desc = g["description"]; cubes = P.cubes(ident)
            if not cubes: fail("%s: model %s has no parts" % (bid, ident)); continue
            lo = [1e9] * 3; hi = [-1e9] * 3
            for c in cubes:
                for sign in (1, -1):                          # both turning directions: the answer must not depend on it
                    for p in corners(c, sign):
                        for i in range(3): lo[i] = min(lo[i], p[i]); hi[i] = max(hi[i], p[i])
                for face, uv in (c.get("uv") or {}).items() if isinstance(c.get("uv"), dict) else []:
                    u0, v0 = uv["uv"]; u1, v1 = u0 + uv["uv_size"][0], v0 + uv["uv_size"][1]
                    tw, th = desc.get("texture_width", 16), desc.get("texture_height", 16)
                    if min(u0, u1) < -1e-6 or min(v0, v1) < -1e-6 or max(u0, u1) > tw + 1e-6 or max(v0, v1) > th + 1e-6:
                        fail("%s: model %s, a %s face is cut from outside the texture (%s)" % (bid, ident, face, uv))
                if any(sz < 0 for sz in c["size"]): fail("%s: model %s has a part with a size below 0" % (bid, ident))
            for i, ax in enumerate("xyz"):
                length = hi[i] - lo[i]; worst_len = max(worst_len, length)
                b0, b1 = ((0, 16) if ax == "y" else (-8, 8))       # the block itself
                a, z = b0 - OUTSIDE, b1 + OUTSIDE              # how far a model may reach
                worst_out = max(worst_out, b0 - lo[i], hi[i] - b1)
                if length > LIMIT_LEN + 1e-6: fail("%s: model %s is %.2f px long along %s (more than %g)" % (bid, ident, length, ax, LIMIT_LEN))
                if lo[i] < a - 1e-6 or hi[i] > z + 1e-6: fail("%s: model %s reaches %.2f..%.2f along %s (allowed %g..%g)" % (bid, ident, lo[i], hi[i], ax, a, z))
            if tex_size and (desc.get("texture_width"), desc.get("texture_height")) != tuple(tex_size):
                fail("%s: model %s is made for a %sx%s texture, the file is %sx%s" % (bid, ident, desc.get("texture_width"), desc.get("texture_height"), tex_size[0], tex_size[1]))
        if own: print("  %-22s %2d model(s)  longest side %5.2f px (max %g)  furthest outside the block %5.2f px (max %g)  texture %s" % (
            bid, own, worst_len, LIMIT_LEN, worst_out, OUTSIDE, "x".join(map(str, tex_size)) if tex_size else "-"))
        else: print("  %-22s the game's own cube model (%s)  texture %s" % (bid, ", ".join(sorted({m[1] for m in models})) or "none", "x".join(map(str, tex_size)) if tex_size else "-"))

    print("2. the moving machines: 16 pictures each")
    for bid in MOVING:
        b = P.blocks.get(bid)
        if not b: fail("%s is not in the add-on" % bid); continue
        states = b["description"].get("states", {}).get("cp:anim")
        if states != list(range(16)): fail("%s: cp:anim is %s, not 0..15" % (bid, states))
        name = bid.replace(":", "_")
        want = {None: "geometry.%s_0" % name}
        for i in range(1, 16): want["q.block_state('cp:anim')==%d" % i] = "geometry.%s_%d" % (name, i)
        got = dict(P.models_of(b))
        if got != want: fail("%s: its states do not pick the models %s_0 .. %s_15 one by one: %s" % (bid, name, name, got))
        rest = "geometry.%s_0" % name
        at_rest = {v for c in P.cubes(rest) for v in c["origin"] + c["size"]} if rest in P.geo else set()
        for i in range(1, 16):
            ident = "geometry.%s_%d" % (name, i)
            if ident not in P.geo: continue
            for c in P.cubes(ident):
                for v in c["origin"] + c["size"]:             # (numbers the resting model has too are left as they always were)
                    if v not in at_rest and abs(v * 10 - round(v * 10)) > 1e-6: fail("%s picture %d: %s has more than one decimal place" % (bid, i, v))

    print("6. how far the fastest part moves between two pictures (px; one picture = one tick):")
    O = Pack(old) if old else None
    for bid in MOVING:
        name = bid.replace(":", "_")
        if any("geometry.%s_%d" % (name, i) not in P.geo for i in range(16)): continue      # (reported above)
        d, where, problems = biggest_step(lambda i: P.cubes("geometry.%s_%d" % (name, i)), bid, frame_order(bid))
        for pr in problems: fail("%s %s" % (bid, pr))
        line = "  %-14s %5.2f px (%s)" % (bid, d, where)
        if d > MAX_STEP + 1e-6: fail("%s: a part jumps %.2f px between two pictures (%s; more than %g)" % (bid, d, where, MAX_STEP))
        if O:
            n = 0
            while "geometry.%s_%d" % (name, n) in O.geo: n += 1
            od = 0.0
            for a, b in zip(list(range(n)), list(range(1, n)) + [0]):         # the older file played 0,1,..,n-1,0,...
                ca, cb = O.cubes("geometry.%s_%d" % (name, a)), O.cubes("geometry.%s_%d" % (name, b))
                st = STEAM.get(bid)
                if st: ca, cb = ca[:st["from"]], cb[:st["from"]]
                for x, y in zip(ca, cb):
                    if x["size"] == y["size"]: od = max(od, apart(x, y))
            line += "   | older file: %d pictures, up to %5.2f px from one to the next (one picture = 3 ticks)" % (n, od)
        print(line)
    print("models checked:", seen_models)
    print("RESULT: " + ("ALL CHECKS PASSED" if not bad else "%d PROBLEM(S)" % len(bad)))
    sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main()
