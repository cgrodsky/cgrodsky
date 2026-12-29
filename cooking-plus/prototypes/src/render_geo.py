#!/usr/bin/env python3
"""Render a Bedrock block .geo.json + texture the way the game shows it.
Reads the geo with the inverse of Blockbench's exporter (X mirrored, up/down UVs reversed),
then draws with Blockbench's face/UV layout. usage: render_geo.py geo.json texture.png out.png"""
import json, math, sys
import numpy as np
from PIL import Image, ImageDraw

geo = json.load(open(sys.argv[1]))["minecraft:geometry"][0]
tex = np.asarray(Image.open(sys.argv[2]).convert("RGBA")).astype(np.float32)
TH, TW = tex.shape[:2]
assert (TW, TH) == (geo["description"]["texture_width"], geo["description"]["texture_height"]), "texture size != geo texture size"

SHADE = {"up": 1.0, "north": 0.8, "south": 0.8, "east": 0.6, "west": 0.6, "down": 0.5}
quads = []
for bone in geo["bones"]:
    for c in bone.get("cubes", []):
        o, s = c["origin"], c["size"]
        f = [-(o[0] + s[0]), o[1], o[2]]                     # back to Blockbench/world space
        t = [f[0] + s[0], f[1] + s[1], f[2] + s[2]]
        corners = {
            "east":  [(t[0], t[1], t[2]), (t[0], t[1], f[2]), (t[0], f[1], t[2]), (t[0], f[1], f[2])],
            "west":  [(f[0], t[1], f[2]), (f[0], t[1], t[2]), (f[0], f[1], f[2]), (f[0], f[1], t[2])],
            "up":    [(f[0], t[1], f[2]), (t[0], t[1], f[2]), (f[0], t[1], t[2]), (t[0], t[1], t[2])],
            "down":  [(f[0], f[1], t[2]), (t[0], f[1], t[2]), (f[0], f[1], f[2]), (t[0], f[1], f[2])],
            "south": [(f[0], t[1], t[2]), (t[0], t[1], t[2]), (f[0], f[1], t[2]), (t[0], f[1], t[2])],
            "north": [(t[0], t[1], f[2]), (f[0], t[1], f[2]), (t[0], f[1], f[2]), (f[0], f[1], f[2])],
        }
        for face, fd in c["uv"].items():
            u, v = fd["uv"]; w, h = fd["uv_size"]
            if face in ("up", "down"):
                u, v, w, h = u + w, v + h, -w, -h
            uvs = [(u, v), (u + w, v), (u, v + h), (u + w, v + h)]
            quads.append((face, corners[face], uvs))

def render(yaw, pitch, size=300, scale=13.0, rot=0):
    yaw, pitch = math.radians(yaw), math.radians(pitch)
    cam = np.array([math.sin(yaw) * math.cos(pitch), math.sin(pitch), -math.cos(yaw) * math.cos(pitch)])
    fwd = -cam
    right = np.cross(fwd, [0, 1, 0]); right = right / (np.linalg.norm(right) or 1)
    if np.linalg.norm(np.cross(fwd, [0, 1, 0])) < 1e-6: right = np.array([-1.0, 0, 0])
    up = np.cross(right, fwd)
    img = np.zeros((size, size, 4), np.float32); img[..., :3] = (150, 160, 175); img[..., 3] = 255
    zbuf = np.full((size, size), 1e9, np.float32)
    ctr = np.array([0, 8, 0])
    for face, pts, uvs in quads:
        P = np.array(pts, np.float32) - ctr
        sx = P @ right * scale + size / 2; sy = -(P @ up) * scale + size / 2; sz = P @ fwd
        for tri in ((0, 1, 2), (1, 3, 2)):
            x, y, z = sx[list(tri)], sy[list(tri)], sz[list(tri)]
            uu = np.array([uvs[i][0] for i in tri], np.float32); vv = np.array([uvs[i][1] for i in tri], np.float32)
            x0, x1 = int(max(0, math.floor(x.min()))), int(min(size - 1, math.ceil(x.max())))
            y0, y1 = int(max(0, math.floor(y.min()))), int(min(size - 1, math.ceil(y.max())))
            if x1 < x0 or y1 < y0: continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            den = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
            if abs(den) < 1e-9: continue
            a = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / den
            b = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / den
            c = 1 - a - b
            inside = (a >= -1e-6) & (b >= -1e-6) & (c >= -1e-6)
            depth = a * z[0] + b * z[1] + c * z[2]
            sub = zbuf[y0:y1 + 1, x0:x1 + 1]
            m = inside & (depth < sub - 1e-4)
            if not m.any(): continue
            tu = np.clip(np.floor(a * uu[0] + b * uu[1] + c * uu[2]), 0, TW - 1).astype(int)
            tv = np.clip(np.floor(a * vv[0] + b * vv[1] + c * vv[2]), 0, TH - 1).astype(int)
            col = tex[tv, tu].copy(); col[..., :3] *= SHADE[face]
            m &= col[..., 3] > 127
            sub[m] = depth[m]
            img[y0:y1 + 1, x0:x1 + 1][m] = col[m]
    return Image.fromarray(img.astype(np.uint8))

views = [("FRONT (north side)", 0, 0), ("front + viewer's right", -35, 25), ("front + viewer's left", 35, 25),
         ("BACK", 180, 15), ("back corner", 145, 25), ("TOP (front at bottom)", 0, 89.9), ("from below (front at top)", 0, -89.9), ("east side", 90, 0)]
S = 300
sheet = Image.new("RGB", (S * 4, (S + 22) * 2), (30, 30, 34))
d = ImageDraw.Draw(sheet)
for i, (name, yaw, pitch) in enumerate(views):
    im = render(yaw, pitch, S)
    x, y = (i % 4) * S, (i // 4) * (S + 22)
    sheet.paste(im.convert("RGB"), (x, y + 22))
    d.text((x + 6, y + 5), name, fill=(235, 235, 235))
sheet.save(sys.argv[3])
print("saved", sys.argv[3], sheet.size)
