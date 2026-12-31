"""Fruit and vegetables, second half: dragonfruit ... apple core. Shapes and colours follow his item pictures."""
from ware import *

# ------------------------------------------------------------------ helpers of this group
def lathe(rs, y0=0, cx=0, cz=0, p=2.4, rz=1.0):
    """upright round body: rs = half width of every px layer from y0 up; rz = depth / width"""
    a = np.array(list(rs) + [0.0])
    def f(X, Y, Z):
        i = np.floor(Y - y0).astype(int); r = np.where((i >= 0) & (i < len(rs)), a[np.clip(i, 0, len(rs))], 0.0); q = np.maximum(r, 1e-6)
        return (r > 0) & (np.abs((X - cx) / q) ** p + np.abs((Z - cz) / (q * rz)) ** p <= 1)
    return f
def soft(colours, c, r, grain=.12, k=1.0, light=(.42, .8, -.42), seed=3, fn=None, fine=False):
    """clean round shading in whole px: light comes from above, the viewer's left and a little from the front.
    c, r = middle and half widths of the body; fn(X, Y, Z, colours) paints a pattern on it afterwards"""
    C = np.array([rgb(v) for v in colours], float); n = len(C) - 1; L = np.array(light) / np.linalg.norm(light)
    def g(X, Y, Z, out):
        d = np.stack([(P - c[i]) / r[i] for i, P in enumerate((X, Y, Z) if fine else (CX, CY, CZ))]); d /= np.maximum(np.sqrt((d ** 2).sum(0)), .35)
        v = .5 + .5 * k * (d[0] * L[0] + d[1] * L[1] + d[2] * L[2]) + (noise(seed, 2) - .5) * grain
        out = C[np.clip(np.round(v * n), 0, n).astype(int)]
        return fn(X, Y, Z, out) if fn else out
    return Mat([colours[0]], grain=0, light=0, fn=g)
def stem(m, pts, r=.6, c=((74, 44, 26), (104, 64, 36), (134, 88, 50))): m.add(tube(pts, r), mat(list(c), light=.8, grain=0))
GREEN = [(32, 84, 34), (48, 112, 42), (74, 146, 52), (112, 180, 70)]
def leaf(m, x, y, z, s=-1, w=(1, 3, 3, 2, 1), h=(0, .5, 1, 1, .5), c=GREEN):
    """leaf in 1 px steps going sideways (s = -1: to the viewer's right), light rib in the middle"""
    for i, (a, b) in enumerate(zip(w, h)):
        x0, x1 = sorted((x + s * i, x + s * (i + 1)))
        m.add(box((x0, y + b, z - a / 2), (x1, y + b + 1, z + a / 2)), mat([c[1], c[2]], grain=0, light=0, fn=lambda X, Y, Z, k: np.where((np.abs(Z - z) < .5)[..., None], np.array(c[3], float), k)))
def calyx(m, body, y0, n, reach, wide, c=GREEN, cx=0, cz=0, turn0=0, t=.5):
    """little leaves that lie on the body like a star: n tips, reach = how far out, wide = half width at the middle"""
    skin = minus(union(*[move(body, a, b, e) for a, b, e in ((0, t, 0), (t, t, 0), (-t, t, 0), (0, t, t), (0, t, -t), (t, 0, 0), (-t, 0, 0), (0, 0, t), (0, 0, -t))]), body)
    def star(X, Y, Z):
        out = np.zeros(X.shape, bool)
        for i in range(n):
            a = math.radians(turn0 + 360 * i / n); u = (X - cx) * math.cos(a) + (Z - cz) * math.sin(a); v = -(X - cx) * math.sin(a) + (Z - cz) * math.cos(a)
            out |= (u > -.5) & (u < reach) & (np.abs(v) <= np.maximum(wide * (1 - np.maximum(u, 0) / reach), .3) + .25)
        return out & (Y > y0)
    m.add(inter(skin, star), mat(c[1:], light=.5, grain=.3, size=2))
def ang(X, Z, cx=0, cz=0): return np.degrees(np.arctan2(Z - cz, X - cx)) % 360
def mixin(k, where, c): return np.where(where[..., None], np.array(rgb(c), float), k)
def dark(k, where, f): return np.where(where[..., None], k * f, k)

# ------------------------------------------------------------------ apples
RED = [(120, 14, 18), (156, 18, 24), (190, 22, 28), (216, 32, 34), (236, 60, 52), (248, 112, 92)]
FLESH = [(226, 206, 142), (242, 228, 172), (250, 242, 204)]
APPLE = [2.2, 3.2, 4.2, 5, 5, 5, 5, 5, 4.2]
def _apple(m):
    m.add(lathe(APPLE), soft(RED, (0, 4.5, 0), (5, 4.5, 5)), coarse=True)
    m.cut(box((-1, 8, -1), (1, 10, 1))); m.paint(box((-1, 7, -1), (1, 8, 1)), flat(RED[0])); m.paint(box((2, 6, -8), (3, 7, -3)), flat((255, 176, 158)))
def apple(m):
    _apple(m); stem(m, [(0, 7.5, 0), (0, 9.5, 0), (-1, 11.3, 0)], .7)
def apple_bitten(m):
    """same apple, a bite taken out of the viewer's right side (three tooth rows), leaf on the left"""
    _apple(m); stem(m, [(0, 7.5, 0), (0, 9.5, 0), (-1, 11, 0)], .7); leaf(m, .5, 8.8, 0, s=1, w=(1, 2, 3, 2, 1))
    bite = lambda g: inter(union(*[lambda X, Y, Z, y=y, x=x: (X - x) ** 2 + (Y - y) ** 2 <= (1.9 + g) ** 2 for x, y in ((-4.6, 6.6), (-4.2, 4.6), (-4.8, 2.8))]), box((-8, .9, -8), (-1, 8, 2.6 + g)))
    m.cut(bite(0)); m.paint(inter(bite(.75), lathe([0] + [r - .4 for r in APPLE[1:-1]])), mat(FLESH, light=.5, grain=0))
def apple_core(m):
    m.add(lathe([4.2, 5, 4.2, 3.2, 3, 3, 3.2, 4.2, 5, 5, 4.2]), mat(FLESH, light=.3, grain=.2, size=2), coarse=True)
    red = soft(RED, (0, 5.5, 0), (5, 5.5, 5)); m.paint(box((-8, 0, -8), (8, 2, 8)), red); m.paint(box((-8, 8.5, -8), (8, 11, 8)), red); m.paint(lathe([4.2, 0, 0, 0], y0=1.5), flat(FLESH[1]))
    m.cut(box((-1, 10, -1), (1, 11, 1))); m.paint(box((-1, 9, -1), (1, 10, 1)), flat(RED[0]))
    for t in (-1, 1): m.paint(box((t - .5, 4, -8), (t + .5, 5.5, 8)), flat((74, 40, 24))); m.paint(box((-8, 4, t - .5), (8, 5.5, t + .5)), flat((74, 40, 24)))
    stem(m, [(0, 9.5, 0), (0, 11.5, 0), (-1, 13.3, 0)], .7)

# ------------------------------------------------------------------ round fruit
def orange(m):
    c = [(196, 90, 18), (222, 110, 20), (242, 132, 24), (250, 152, 34), (254, 174, 62), (255, 202, 112)]
    m.add(lathe([3.2, 4.2, 5, 5, 5, 5, 5, 5, 4.2, 3.2]), soft(c, (0, 5, 0), (5, 5, 5)), coarse=True)
    m.paint(lambda X, Y, Z: (noise(12, 1) > .97) & (Y < 9), flat(c[2])); m.add(union(box((-1.5, 9.5, -.5), (1.5, 10.5, .5)), box((-.5, 9.5, -1.5), (.5, 10.5, 1.5))), mat(GREEN[:2], light=0)); stem(m, [(0, 10, 0), (0, 11.2, 0)], .6, c=GREEN[:3]); leaf(m, -.5, 9.8, 0, w=(1, 3, 3, 3, 2, 1), h=(0, .5, 1, 1, .5, 0))
def peach(m):
    c = [(206, 84, 84), (228, 108, 94), (242, 136, 106), (250, 164, 118), (254, 190, 136), (255, 214, 164)]
    m.add(lathe([3.2, 4.2, 5, 5, 5, 5, 5, 4.2, 3.2]), soft(c, (0, 4.5, 0), (5.4, 4.5, 5.4), fn=lambda X, Y, Z, k: np.where((X < -2)[..., None], k * (.98, .86, .86), k)), coarse=True)
    groove = union(box((1, 1, -8), (2, 10, 0)), box((1, 8, -8), (2, 10, 1))); shell = minus(groove, move(lathe([0, 3.7, 4.5, 4.5, 4.5, 4.5, 4.5, 3.7, 0])))
    m.paint(union(box((1, 4, -8), (2, 10, 0)), box((1.5, 2, -8), (2.5, 4, 0))), flat((222, 112, 92))); stem(m, [(0, 8, 0), (0, 10.4, 0)], .7); leaf(m, -.5, 8.8, 0, w=(1, 3, 3, 3, 2, 1), h=(0, .5, .5, .5, 0, -.5))
def plum(m):
    c = [(38, 22, 62), (54, 30, 82), (72, 40, 104), (94, 54, 128), (122, 80, 156), (160, 124, 192)]
    m.add(lathe([2.2, 3.2, 4.2, 4.2, 4.2, 4.2, 4.2, 4.2, 3.2, 2.2]), soft(c, (0, 5, 0), (4.4, 5, 4.4)), coarse=True)
    groove = union(box((1, 1, -8), (2, 10, 0)), box((1, 9, -8), (2, 10, 1)))
    m.cut(minus(groove, lathe([0, 2.7, 3.5, 3.7, 3.7, 3.7, 3.7, 3.5, 2.7, 0]))); m.paint(groove, flat((44, 22, 68))); stem(m, [(0, 9, 0), (0, 11, 0), (-.6, 12.4, 0)], .65); leaf(m, -.5, 10, 0, w=(1, 3, 3, 3, 2, 1), h=(0, 0, -.5, -1, -2, -3))
def tomato(m):
    c = [(140, 20, 18), (172, 28, 22), (202, 36, 26), (224, 54, 34), (240, 84, 52), (250, 132, 100)]; b = lathe([3.2, 4.2, 5, 5, 5, 5, 4.2, 3.2])
    m.add(b, soft(c, (0, 4, 0), (6, 4, 6)), coarse=True); calyx(m, b, 5, 5, 5, 1.1, turn0=-90, t=.5); stem(m, [(0, 7.5, 0), (0, 9.4, 0), (-.7, 10.4, 0)], .7, c=GREEN[:3])
def pear(m):
    c = [(112, 138, 30), (138, 166, 38), (164, 192, 46), (188, 212, 60), (210, 228, 92), (234, 244, 150)]
    m.add(lathe([3.2, 4.2, 5, 5, 5, 5, 4.2, 3.2, 3.2, 2.2, 2.2, 1.2]), soft(c, (0, 4.5, 0), (4.6, 5.5, 4.6)), coarse=True); stem(m, [(0, 11.5, 0), (0, 12.8, 0), (-1, 14.6, 0)], .65)
def mango(m):
    c = [(190, 48, 34), (216, 64, 34), (234, 90, 36), (244, 122, 40), (250, 160, 74)]; g = [(150, 146, 34), (180, 168, 36), (206, 178, 36), (232, 188, 44), (246, 212, 90)]
    def f(X, Y, Z, k):
        t = (3 - CX) * .75 + CY * .75; n = np.array([rgb(v) for v in g], float); i = np.abs(k[..., None, :] - np.array([rgb(v) for v in c], float)).sum(-1).argmin(-1); w = np.clip((t - 2.2) / 4, 0, 1)
        low = n[i]; gr = np.clip((1.6 - t) / 2, 0, 1)[..., None] * .55; low = low * (1 - gr) + np.array((112, 146, 40), float) * gr; return low * (1 - w[..., None]) + k * w[..., None]
    m.add(tube([(2.8, 3.4, 0), (-.8, 5.2, 0)], [3.4, 4.8]), soft(c, (0, 4.5, 0), (6, 5, 5), fn=f, grain=.05), coarse=True)
    stem(m, [(-2, 9.5, 0), (-2.4, 11.4, 0)], .65); leaf(m, -2.8, 9.5, 0, w=(1, 3, 3, 3, 2, 1), h=(0, 0, -.8, -2, -3, -4.2))

# ------------------------------------------------------------------ citrus with a wedge
def _citrus(m, c, rind, pith, fl, line, tips):
    m.add(union(ellipsoid((1, 4, 2), (4.6, 4.1, 4.1)), *[ellipsoid((1 + s * 4.4, 4, 2), (2.7, 1.7, 1.7)) for s in tips]), soft(c, (1, 4, 2), (5, 4, 4)), coarse=True)
    cx, cy, z0, z1 = -2.75, 4, -5, -2
    half = lambda r: inter(lambda X, Y, Z: ((X - cx) / r) ** 2 + ((Y - cy) / r) ** 2 <= 1, box((-8, 0, z0), (8, cy, z1)))
    m.add(half(4.4), mat(rind, light=.4, grain=0)); m.paint(half(3.8), flat(pith)); m.paint(minus(half(3.2), box((-8, cy - .5, -8), (8, 8, 8))), mat(fl, light=.6, grain=0))
    for a in (225, 270, 315): p = (cx + 3.4 * math.cos(math.radians(a)), cy + 3.4 * math.sin(math.radians(a))); m.paint(inter(half(3.6), tube([(cx, cy, z0), (p[0], p[1], z0)], .34), box((-8, 0, z0), (8, 8, z0 + .5))), flat(line))
    m.paint(box((cx - 3, cy - .5, z0 + .5), (cx + 3, cy, z1 - .5)), flat(fl[1])); m.paint(box((cx - .25, cy - .5, z0), (cx + .25, cy, z1)), flat(line))
def lemon(m): _citrus(m, [(196, 140, 20), (226, 176, 28), (244, 206, 36), (252, 226, 56), (254, 238, 104), (255, 248, 172)], [(226, 176, 28), (246, 208, 40)], (255, 250, 220), [(244, 214, 60), (250, 228, 92)], (255, 250, 214), (-1, 1))
def lime(m): _citrus(m, [(24, 98, 30), (40, 130, 34), (66, 160, 38), (96, 188, 48), (136, 212, 78), (184, 234, 136)], [(40, 130, 34), (76, 168, 44)], (232, 248, 206), [(136, 204, 66), (168, 224, 98)], (236, 250, 210), (1,))

# ------------------------------------------------------------------ cut fruit that shows its inside to the front
def kiwi(m):
    b = [(82, 50, 24), (104, 66, 32), (126, 82, 40), (148, 100, 52)]; o = lambda rx, ry, z0, z1: lambda X, Y, Z: ((X / rx) ** 2 + ((Y - 5) / ry) ** 2 <= 1) & (Z > z0) & (Z < z1)
    m.add(inter(ellipsoid((0, 5, -2.5), (5.4, 5.2, 6)), box((-8, 0, -3), (8, 16, 8))), mat(b, light=.5, grain=.5, size=2), coarse=True)
    f = lambda rx, ry: o(rx, ry, -8, -2.5)
    m.paint(f(4.6, 4.5), mat([(136, 186, 44), (152, 202, 56), (172, 216, 76)], light=.5, grain=.2, size=2)); m.paint(f(3.3, 3.2), flat((112, 164, 40)))
    m.paint(inter(f(3.3, 3.2), lambda X, Y, Z: (np.floor((ang(X, Y, 0, 5) + 11) / 22.5) % 2 == 0) & (X ** 2 + (Y - 5) ** 2 > 4.4)), flat((38, 40, 22))); m.paint(f(2, 2), flat((152, 196, 66))); m.paint(f(1.6, 1.6), flat((238, 240, 188)))
def dragonfruit(m):
    p = [(150, 22, 76), (186, 30, 92), (214, 44, 110), (234, 84, 140)]; T = lambda s: turn(s, 12, "z", (0, 5, 0)); G = [(84, 120, 36), (116, 154, 46), (154, 188, 66)]
    m.add(T(inter(ellipsoid((0, 5.6, -2), (4.4, 5.6, 5)), box((-9, -2, -2.1), (9, 18, 8)))), mat(p, light=.5, grain=.2, size=2), coarse=True)
    # scales: pink at the foot, green at the tip, all pointing up and away; the crown at the top
    for a, b in ((-20, 1.6), (20, 1.6), (62, 1.8), (118, 1.8), (150, 1.6), (205, 1.5)):
        for z in ((-1, 2) if 30 < a < 140 else (.5,)):
            c, k = math.cos(math.radians(a)), math.sin(math.radians(a)); q = (4 * c, 5.6 + 5 * k, z); e = (q[0] + b * c, q[1] + max(b * k, 0) + 1.6, z)
            m.add(T(tube([q, e], [1, .5])), flat(p[2])); m.add(T(tube([((q[0] + e[0]) / 2, (q[1] + e[1]) / 2 + .3, z), e], [.85, .65])), mat(G, light=.8, grain=0))
    for x, h in ((-1.4, 13), (0, 14), (1.5, 12.6)): m.add(T(tube([(x * .5, 10.5, -.5), (x, h, -.5)], [.9, .5])), mat(G, light=.8, grain=0))
    for x, y in ((-2.5, 9), (2.5, 8), (0, 6.5), (-2.5, 4.5), (2.5, 3.5)): z = -2 + 5 * math.sqrt(max(1 - (x / 4.4) ** 2 - ((y - 5.6) / 5.6) ** 2, 0)); m.add(box((round(x) - .5, round(y), z - .5), (round(x) + .5, round(y) + 1.5, z + 1)), mat([p[2], G[1]], light=1, grain=0))
    face = lambda a, b: inter(box((-9, 1, -8), (9, 18, 8)), T(inter(ellipsoid((0, 5.6, -2), (a, b, 5)), box((-9, -2, -8), (9, 18, -1.5)))))
    m.cut(inter(lambda X, Y, Z: Z < -2, box((-8, 0, -8), (8, 16, 0)))); m.paint(face(3.8, 4.9), flat((250, 200, 218))); m.paint(face(3.4, 4.5), flat((250, 250, 250)))
    m.paint(inter(face(3.2, 4.2), lambda X, Y, Z: (np.floor(X * 2) % 3 == (np.floor(Y * 2) // 2 % 2)) & (np.floor(Y * 2) % 2 == 0) & (noise(5) > .12)), flat((40, 36, 44)))
def pomegranate(m):
    c = [(98, 12, 32), (132, 18, 40), (164, 26, 48), (192, 42, 58), (216, 74, 80), (238, 128, 122)]
    m.add(ellipsoid((2.5, 4.5, 2), (4.3, 4.6, 4.3)), soft(c, (2.5, 4.5, 2.5), (4.5, 4.5, 4.5)), coarse=True)
    m.add(ring(2.5, 2, 1.6, .8, 8.5, 10), mat(c[2:5], light=.6, grain=0)); m.add(union(*[box((2.5 + 1.5 * a - .5, 9.5, 2 + 1.5 * b - .5), (2.5 + 1.5 * a + .5, 11, 2 + 1.5 * b + .5)) for a, b in ((-1, -1), (1, -1), (-1, 1), (1, 1), (0, -4 / 3), (0, 4 / 3))]), mat(c[3:], light=.8, grain=0))
    cx, cy = -3.5, 4; o = lambda r: lambda X, Y, Z: ((X - cx) ** 2 + (Y - cy) ** 2 <= r * r) & (Z > -5) & (Z < -4.5)
    m.add(inter(ellipsoid((cx, cy, -5), (4.1, 4.1, 3)), box((-8, 0, -5), (8, 16, 0))), mat(c[1:4], light=.5, grain=0)); m.add(box((cx - 1, 7.5, -5), (cx + 1, 9, -3.5)), flat(c[3])); m.add(box((cx - 1, 9, -5), (cx - .5, 9.5, -3.5)), flat(c[4])); m.add(box((cx + .5, 9, -5), (cx + 1, 9.5, -3.5)), flat(c[4]))
    m.paint(o(3.6), flat((250, 224, 180))); seed = [(196, 24, 54), (150, 12, 40)]
    m.paint(o(3.1), mat([seed[0]], grain=0, light=0, fn=lambda X, Y, Z, k: mixin(mixin(k, (np.floor(X) + np.floor(Y)) % 2 == 0, seed[1]), ((np.floor(X) + np.floor(Y)) % 2 == 1) & (np.floor(X * 2) % 2 == 1) & (np.floor(Y * 2) % 2 == 1), (244, 104, 120))))
    for pts in ([(0, 3), (0, 1), (.4, 0)], [(.4, 0), (2, -.8), (3, -1.2)], [(.4, 0), (-1, -1), (-1.6, -2.8)]): m.paint(inter(o(3.2), tube([(cx + a, cy + b, -4.75) for a, b in pts], .34)), flat((250, 224, 180)))

# ------------------------------------------------------------------ bulbs, roots, berries
def onion(m):
    c = [(168, 130, 76), (194, 160, 100), (216, 190, 130), (232, 214, 160), (242, 230, 186), (250, 244, 214)]
    lines = lambda X, Y, Z, k: dark(k, ((ang(X, Z) + 4) % 30 < 7) & (Y > 1) & (Y < 9), .87)
    m.add(lathe([1.4, 3.2, 4.2, 5, 5, 5, 5, 4.2, 3.2, 2, 1, 1]), soft(c, (0, 5, 0), (5.4, 5, 5.4), grain=0, fn=lines), coarse=True); m.paint(box((-8, 0, -8), (8, 1, 8)), mat([(130, 94, 54), (156, 116, 68)], light=0, grain=1))
    for a, b, h in ((-1.8, 0, 14), (.9, -.8, 13.6), (.4, 1, 13)): m.add(tube([(0, 11, 0), (a, h, b)], .5), mat([(170, 128, 72), (206, 170, 108)], light=.8, grain=0))
def garlic(m):
    c = [(168, 146, 150), (198, 180, 176), (222, 208, 200), (238, 228, 216), (248, 242, 232), (255, 252, 246)]
    def w(X, Y, Z, k):                                                   # the grooves between the cloves: thin lines that run together at the neck
        q = np.floor(np.maximum(np.abs(X), np.abs(Z))) + 1; u = np.minimum(np.abs(X), np.abs(Z)); g = np.floor(u * 2) == np.round(q * .7); return mixin(k, g & (Y > .5) & (Y < 8), (186, 158, 166))
    m.add(lathe([3.2, 5, 5, 5, 5, 4.2, 3.2, 2.2, 1.4, 1, 1, 1]), soft(c, (0, 4, 0), (5, 5, 5), grain=0, fn=w), coarse=True)
    m.paint(box((-8, 0, -8), (8, .5, 8)), flat((140, 106, 74))); m.paint(box((-1, 11.5, -1), (1, 12, 1)), flat((190, 162, 124))); m.cut(union(box((-1, 11, -1), (0, 12, 0))))
def eggplant(m):
    c = [(36, 16, 50), (52, 22, 70), (72, 32, 94), (96, 48, 122), (132, 82, 160), (176, 134, 200)]
    body = tube([(4.3, 3.1, 0), (2.4, 3.5, 0), (-.4, 4.4, 0), (-2.8, 6.2, 0), (-4, 7.8, 0)], [2.6, 3.4, 3.1, 2.4, 1.9]); m.add(body, soft(c, (.8, 4.2, 0), (5, 4, 4)), coarse=True)
    g = [(60, 94, 42), (84, 124, 52), (116, 156, 72)]; cap = union(*[tube([(-4.4, 8.6, 0), q], [1.6, .7]) for q in ((-1.2, 8.4, 0), (-2.4, 6.6, -2.4), (-2.4, 6.6, 2.4), (-5.2, 6.8, 0))])
    m.add(cap, mat(g, light=.6, grain=.2, size=2), coarse=True); m.add(tube([(-4.4, 9, 0), (-5, 11, 0), (-6, 12.4, 0)], .8), mat(g, light=.6, grain=0))
def radish(m):
    c = [(160, 20, 66), (190, 28, 78), (214, 44, 94), (232, 86, 124), (248, 156, 178)]
    m.add(ellipsoid((0, 4.5, 0), (3.8, 3.8, 3.8)), soft(c, (0, 4.5, 0), (3.8, 3.8, 3.8)), coarse=True); m.add(box((-.5, 0, -.5), (.5, 1, .5)), flat((248, 214, 222))); m.paint(box((-2, 0, -2), (2, 1.6, 2)), flat((250, 232, 236)))
    g = mat(GREEN[1:3], light=0, grain=.4, size=2)
    for x, z, h, s in ((-2.5, 0, 0, -1), (2.5, .5, -1, 1), (0, 1.5, 1.5, 0)):                      # a thin stem each, a rounded leaf on it
        m.add(tube([(0, 8, 0), (x * .7, 10, z), (x, 11 + h, z)], .5), flat((150, 198, 96)))
        for a, w in ((9.5, 1), (10.5, 2), (12.5, 1.5), (13.5, .5)): m.add(box((x + s * .5 - w, a + h, z - .5), (x + s * .5 + w, min(a + h + (2 if a == 10.5 else 1), 15.5), z + .5)), g)
        m.paint(box((x + s * .5 - .25, 9 + h, -8), (x + s * .5 + .25, 13 + h, 8)), flat((140, 192, 88)))
def strawberry(m):
    c = [(150, 18, 22), (184, 26, 28), (212, 38, 34), (230, 62, 50), (242, 100, 82), (250, 150, 130)]; b = lathe([1.4, 2.2, 3.2, 3.2, 4.2, 5, 5, 5, 4.2, 3.2])
    m.add(b, soft(c, (0, 5.5, 0), (5, 5.5, 5)), coarse=True)
    def seeds(X, Y, Z):                                                  # little yellow seeds in offset rows, half a px each
        y, u = np.floor(Y * 2), np.floor(np.where(np.abs(X) > np.abs(Z), Z, X) * 2); return (Y < 8) & (Y > .5) & (y % 3 == 1) & ((u + (y // 3) % 2 * 2) % 4 == 1)
    m.paint(seeds, flat((252, 220, 120))); calyx(m, b, 7, 6, 5.2, 1.2, turn0=-90, t=.5); stem(m, [(0, 9.5, 0), (0, 11.4, 0), (-.8, 12.8, 0)], .7, c=GREEN[:3])
def raspberry(m):
    c = [(112, 12, 50), (158, 22, 72), (190, 34, 90), (216, 64, 114), (242, 138, 168)]
    m.add(lathe([1.2, 1.2, 2.2, 2.2, 2.2, 2.2, 2.2, 2.2]), flat(c[0]), coarse=True)
    for y, r, n, o in ((1.5, 1, 4, -90), (3, 2.2, 6, -60), (5, 3.1, 8, -90), (7, 3.1, 8, -67), (8.5, 1.8, 5, -90)):
        for i in range(n):
            a = math.radians(o + 360 * i / n); x, z = (float(round(r * k(a))) for k in (math.cos, math.sin)); m.add(ellipsoid((x, y, z), (1.4, 1.4, 1.4)), soft(c, (x, y, z), (1.2, 1.2, 1.2), grain=0, k=1.1, light=(.45, .75, -.3), fine=True))
    for i in range(5):
        a = math.radians(-90 + 72 * i); k, q = math.cos(a), math.sin(a); m.add(tube([(0, 9.8, 0), (2.2 * k, 9.8, 2.2 * q), (4 * k, 8.9, 4 * q)], [.8, .8, .5]), mat(GREEN[1:], light=.7, grain=0))
    stem(m, [(0, 9.5, 0), (0, 11.5, 0), (-.6, 12.4, 0)], .65, c=GREEN[:3])
def pineapple(m):
    c = [(150, 92, 22), (182, 118, 26), (212, 150, 34), (232, 176, 48), (246, 204, 84)]
    def f(X, Y, Z, k):
        u = np.where(np.abs(CX) > np.abs(CZ), CZ, CX) - .5; a = (np.floor(u + CY) % 3 == 0) | (np.floor(u - CY) % 3 == 0); return np.where(a[..., None], k * (.74, .62, .5), k)
    m.add(lathe([3, 3.8, 4.2, 4.4, 4.4, 4.4, 4.2, 3.8, 3]), soft(c, (0, 4.5, 0), (4.4, 5, 4.4), fn=f, grain=0), coarse=True)
    for y, r, h, n, o in ((9, 3.6, 2.4, 6, 0), (10, 2.6, 4, 5, 30), (11, 1.2, 5, 3, 10)):
        for i in range(n): a = math.radians(o + 360 * i / n); m.add(tube([(0, y - .5, 0), (r * .6 * math.cos(a), y + h * .5, r * .6 * math.sin(a)), (r * math.cos(a), y + h - .5, r * math.sin(a))], [.9, .8, .35]), mat(GREEN, light=.7, grain=.2))

FOODS = {f.__name__: f for f in (dragonfruit, eggplant, garlic, kiwi, lemon, lime, mango, onion, orange, peach, pear, pineapple, plum, pomegranate, radish, raspberry, strawberry, tomato, apple, apple_bitten, apple_core)}
