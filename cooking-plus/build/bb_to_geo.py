#!/usr/bin/env python3
# Convert a Blockbench .bbmodel (bedrock model_format) -> Bedrock .geo.json
import json, os, sys

def convert(bbpath, geo_id, binding=None, lift=0):
    d = json.load(open(bbpath))
    res = d.get("resolution", {}) or {}
    tw, th = int(res.get("width", 32)), int(res.get("height", 32))
    cubes = []
    xs, ys, zs = [], [], []
    for e in d.get("elements", []):
        if e.get("type", "cube") != "cube":
            continue
        frm, to = e.get("from"), e.get("to")
        if not frm or not to:
            continue
        frm, to = [frm[0], frm[1]+lift, frm[2]], [to[0], to[1]+lift, to[2]]
        size = [to[0]-frm[0], to[1]-frm[1], to[2]-frm[2]]
        cube = {"origin": list(frm), "size": size}
        inf = e.get("inflate")
        if inf:
            cube["inflate"] = inf
        rot = e.get("rotation", [0, 0, 0])
        if any(abs(r) > 1e-9 for r in rot):
            cube["pivot"] = list(e.get("origin", [0, 0, 0]))
            cube["rotation"] = rot
        uvmap = {}
        for face, fd in (e.get("faces") or {}).items():
            uv = fd.get("uv")
            if fd.get("texture", 0) is None: continue        # a face that is not drawn
            if not uv or len(uv) < 4:
                continue
            u1, v1, u2, v2 = uv
            uvmap[face] = {"uv": [u1, v1], "uv_size": [u2-u1, v2-v1]}
        if uvmap:
            cube["uv"] = uvmap
        cubes.append(cube)
        xs += [frm[0], to[0]]; ys += [frm[1], to[1]]; zs += [frm[2], to[2]]
    if xs:
        span = max(max(xs)-min(xs), max(zs)-min(zs), max(ys)-min(ys))
        vbw = round(max(2.0, span/16.0*2+0.5), 2)
        cy = round(((max(ys)+min(ys))/2)/16.0, 2)
    else:
        vbw, cy = 2, 0.5
    return {
        "format_version": "1.16.0",
        "minecraft:geometry": [{
            "description": {
                "identifier": geo_id,
                "texture_width": tw, "texture_height": th,
                "visible_bounds_width": vbw, "visible_bounds_height": vbw,
                "visible_bounds_offset": [0, cy, 0],
            },
            "bones": [dict({"name": "root", "pivot": [0, 0, 0], "cubes": cubes},
                           **({"binding": binding} if binding else {}))],
        }],
    }, len(cubes)

if __name__ == "__main__":
    src_glob, outdir, prefix = sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else "cp")
    import glob
    os.makedirs(outdir, exist_ok=True)
    tot = 0
    for f in sorted(glob.glob(src_glob)):
        name = os.path.basename(f)[:-8]  # strip .bbmodel
        geo_id = "geometry.%s_%s" % (prefix, name)
        geo, nc = convert(f, geo_id)
        json.dump(geo, open(os.path.join(outdir, "%s_%s.geo.json" % (prefix, name)), "w"))
        tot += 1
        print("  %-22s -> %s  (%d cubes)" % (name, geo_id, nc))
    print("converted %d models -> %s" % (tot, outdir))
