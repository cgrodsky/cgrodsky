#!/usr/bin/env python3
"""Convert a Blockbench .bbmodel (Bedrock, per-face UV) to a Bedrock .geo.json EXACTLY the way
Blockbench's own "Export Bedrock Geometry" does (js/formats/bedrock/bedrock.js -> compileCube):
  * X is mirrored:        origin.x = -(from.x + size.x)
  * up / down faces:      uv += uv_size ; uv_size = -uv_size
so the block looks the same in game as it does in the Blockbench window."""
import json, sys

def num(v):
    v = round(float(v), 4)
    return int(v) if v == int(v) else v

def convert(bbpath, geo_id):
    d = json.load(open(bbpath))
    res = d.get("resolution") or {}
    cubes = []
    for e in d.get("elements", []):
        if e.get("type", "cube") != "cube":
            continue
        frm, to = e["from"], e["to"]
        if any(abs(r) > 1e-9 for r in e.get("rotation", [0, 0, 0])):
            raise SystemExit("rotated cubes are not handled by this converter: " + e.get("name", "?"))
        size = [to[i] - frm[i] for i in range(3)]
        cube = {"origin": [num(-(frm[0] + size[0])), num(frm[1]), num(frm[2])], "size": [num(s) for s in size]}
        uv = {}
        for face in ("north", "east", "south", "west", "up", "down"):
            fd = (e.get("faces") or {}).get(face)
            if not fd or fd.get("texture") is None or not fd.get("uv"):
                continue
            if fd.get("rotation"):
                raise SystemExit("rotated face UVs are not handled by this converter")
            u1, v1, u2, v2 = fd["uv"]
            o, s = [u1, v1], [u2 - u1, v2 - v1]
            if face in ("up", "down"):
                o = [o[0] + s[0], o[1] + s[1]]
                s = [-s[0], -s[1]]
            uv[face] = {"uv": [num(o[0]), num(o[1])], "uv_size": [num(s[0]), num(s[1])]}
        cube["uv"] = uv
        cubes.append(cube)
    return {
        "format_version": "1.12.0",
        "minecraft:geometry": [{
            "description": {
                "identifier": geo_id,
                "texture_width": int(res.get("width", 16)), "texture_height": int(res.get("height", 16)),
                "visible_bounds_width": 2, "visible_bounds_height": 2.5, "visible_bounds_offset": [0, 0.75, 0],
            },
            "bones": [{"name": "root", "pivot": [0, 0, 0], "cubes": cubes}],
        }],
    }, len(cubes)

if __name__ == "__main__":
    geo, n = convert(sys.argv[1], sys.argv[2])
    with open(sys.argv[3], "w") as f:
        f.write("{\n \"format_version\": %s,\n \"minecraft:geometry\": [\n  {\n   \"description\": %s,\n   \"bones\": [\n    {\n     \"name\": \"root\",\n     \"pivot\": [0, 0, 0],\n     \"cubes\": [\n" % (
            json.dumps(geo["format_version"]), json.dumps(geo["minecraft:geometry"][0]["description"])))
        cs = geo["minecraft:geometry"][0]["bones"][0]["cubes"]
        for i, c in enumerate(cs):
            f.write("      {\"origin\": %s, \"size\": %s, \"uv\": {\n" % (json.dumps(c["origin"]), json.dumps(c["size"])))
            fk = list(c["uv"].items())
            for j, (k, v) in enumerate(fk):
                f.write("        %s: %s%s\n" % (json.dumps(k), json.dumps(v), "," if j < len(fk) - 1 else ""))
            f.write("      }}%s\n" % ("," if i < len(cs) - 1 else ""))
        f.write("     ]\n    }\n   ]\n  }\n ]\n}\n")
    print("wrote", sys.argv[3], "cubes:", n)
