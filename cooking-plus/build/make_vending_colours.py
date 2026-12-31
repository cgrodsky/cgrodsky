"""The 16 coloured Vending Machines (Cam: "different color wool means different color machine").

One model for all of them, cp_vending_colour.geo.json = his machine; the faces of the case that can be seen from
outside use a second texture ("case"). So a colour costs one small picture (256 x 192, half his size: his dots are 8 px
wide in the big texture, 4 px here) and not a second copy of the whole 1024 x 512 one.
The colour: his own pixels, each as light or dark as he painted it, in the colour of the wool.
Writes cp_vending_colour.geo.json and cp_vending_case_<colour>.png. Run it after a change to cp_vending."""
import copy, json, os
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
WOOL = {"white": (236, 238, 240), "orange": (240, 118, 19), "magenta": (189, 68, 179), "light_blue": (58, 175, 217), "yellow": (248, 197, 39),
        "lime": (112, 185, 25), "pink": (237, 141, 172), "gray": (74, 80, 84), "light_gray": (160, 160, 153), "cyan": (21, 137, 145),
        "purple": (121, 42, 172), "blue": (53, 57, 157), "brown": (114, 71, 40), "green": (84, 109, 27), "red": (161, 39, 34), "black": (34, 34, 39)}
CASE = {12: "north", 13: "north east south west down", 14: "north", 16: "north east south west up down", 17: "north east south", 18: "south west", 19: "north south west"}
W, H = 256, 192
def main():
    big = Image.open(os.path.join(HERE, "cp_vending.png")).convert("RGBA"); doc = json.load(open(os.path.join(HERE, "cp_vending.geo.json")))
    doc = copy.deepcopy(doc); g = doc["minecraft:geometry"][0]; g["description"]["identifier"] = "geometry.cp_vending_colour"
    TW, TH = g["description"]["texture_width"], g["description"]["texture_height"]
    cubes = [c for b in g["bones"] for c in b.get("cubes", [])]; want = []
    for i, faces in CASE.items():
        for f in faces.split():
            u = cubes[i]["uv"][f]; x, y = u["uv"]; w, h = u["uv_size"]
            want.append((abs(h) / 2, abs(w) / 2, i, f, (min(x, x + w), min(y, y + h), abs(w), abs(h))))
    want.sort(key=lambda t: (-t[0], -t[1], t[2], t[3])); case = Image.new("RGBA", (W, H), (96, 133, 141, 255)); x = y = row = 0
    for h, w, i, f, (sx, sy, sw, sh) in want:
        w, h = int(w), int(h)
        if x + w > W: x, y, row = 0, y + row, 0
        assert y + h <= H, "the case does not fit"
        px = big.crop((int(sx), int(sy), int(sx + sw), int(sy + sh))); case.paste(px.resize((w, h), Image.NEAREST), (x, y))
        u = cubes[i]["uv"][f]; ox, oy = u["uv_size"]
        kx, ky = TW / W, TH / H                                      # a model counts every texture in its own size
        nw, nh = w * kx, h * ky; u["uv"] = [x * kx + (nw if ox < 0 else 0), y * ky + (nh if oy < 0 else 0)]; u["uv_size"] = [nw if ox > 0 else -nw, nh if oy > 0 else -nh]
        u["material_instance"] = "case"; x += w; row = max(row, h)
    json.dump(doc, open(os.path.join(HERE, "cp_vending_colour.geo.json"), "w"), indent=1)
    print("case: used down to", y + row, "of", H)
    for name, wool in WOOL.items():
        out = case.copy(); p = out.load()
        for j in range(H):
            for i in range(W):
                r, gg, b, a = p[i, j]; lum = (0.3 * r + 0.59 * gg + 0.11 * b) / 125.0
                q = tuple(int(round(min(255, c * min(lum, 1.0) + (255 - c) * max(0.0, lum - 1.0) * 0.6 + (14 * lum if sum(wool) < 260 else 0)))) for c in wool); p[i, j] = q + (255,)
        out.convert("RGB").save(os.path.join(HERE, "cp_vending_case_%s.png" % name), optimize=True)
if __name__ == "__main__": main()
