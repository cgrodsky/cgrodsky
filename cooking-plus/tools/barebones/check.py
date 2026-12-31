#!/usr/bin/env python3
"""Holds cooking-plus-bare-bones.mcpack against the built add-on: python3 cooking-plus/tools/barebones/check.py
Nothing but block textures, every one a block shows is there, same size, every dot as see-through as before, simpler."""
import io, json, os, re, sys, zipfile
import numpy as np
from PIL import Image
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..")
a = zipfile.ZipFile(os.path.join(R, "cooking-plus.mcaddon")); b = zipfile.ZipFile(os.path.join(R, "cooking-plus-bare-bones.mcpack")); bad = []
P = "CookingPlus_RP/"; want = {n[len(P):] for n in a.namelist() if n.startswith(P + "textures/blocks/") and n.endswith(".png")}; have = set(b.namelist())
if have - want - {"manifest.json"}: bad.append("not in the add-on: %s" % sorted(have - want - {"manifest.json"}))
if want - have: bad.append("no simple version of: %s" % sorted(want - have))
m = json.loads(b.read("manifest.json")); ids = [m["header"]["uuid"], m["modules"][0]["uuid"]]
used = set(re.findall(r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}", "".join(a.read(n).decode() for n in a.namelist() if n.endswith("manifest.json"))))
for i in ids:
    if not re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}", i) or i in used: bad.append("bad or used id " + i)
if len(set(ids)) != 2 or m["format_version"] != 2 or m["modules"][0]["type"] != "resources": bad.append("manifest")
A = B = same = 0
for n in sorted(want & have):
    x, y = (np.array(Image.open(io.BytesIO(z.read(k))).convert("RGBA")) for z, k in ((a, P + n), (b, n)))
    if x.shape != y.shape: bad.append(n + ": size"); continue
    if (x[..., 3] != y[..., 3]).any(): bad.append(n + ": see-through dots differ")
    p, q = (len(np.unique(v[v[..., 3] > 0][:, :3], axis=0)) for v in (x, y)); A += p; B += q; same += (x == y).all()
    if q > p: bad.append("%s: more colours than before" % n)
print("%d textures | colours together: %d before, %d now | untouched: %d" % (len(want & have), A, B, same)); print("\n".join("FAIL " + t for t in bad) or "ALL CHECKS PASSED"); sys.exit(bool(bad))
