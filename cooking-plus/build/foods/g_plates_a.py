"""Foods for plates, first half: pastries, sweets, snacks and hand food (alfajor ... mochi)."""
from ware import *

# ---------------------------------------------------------------- small helpers
BUN = [(150, 84, 34), (186, 112, 46), (214, 142, 62), (232, 166, 82), (244, 190, 108)]
CRUST = [(142, 82, 34), (178, 110, 48), (206, 138, 64), (226, 164, 86), (240, 188, 112)]
CHOC = [(48, 26, 18), (66, 37, 25), (86, 50, 33), (108, 66, 44), (132, 84, 58)]
CREAMY = [(222, 206, 176), (238, 226, 200), (248, 240, 220), (255, 250, 238)]
LEAF = [(52, 112, 34), (78, 148, 42), (110, 180, 58), (150, 208, 86)]
def soft(c, light=.7, grain=.22, size=2, seed=1, fn=None):
    """clean shading: lighter on top, quiet clusters, no speckle"""
    return mat(c, light=light, grain=grain, size=size, seed=seed, fn=fn)
def still(c, seed=1): return mat(c, light=0, grain=.35, size=2, seed=seed)
def dots(at, c, s=.5):
    """small square spots: at = [(x, y, z)] (lowest corner), painted where something is solid"""
    return lambda m: [m.paint(box((x, y, z), (x + s, y + s, z + s)), flat(k)) for (x, y, z), k in zip(at, [c[i % len(c)] for i in range(len(at))])]
def lie(cx, cz, deg):
    """cells -> (along, across) of something lying in the direction deg (0 = along x)"""
    c, k = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return lambda X, Z: (c * (X - cx) + k * (Z - cz), -k * (X - cx) + c * (Z - cz))
def on_top(m, x, z):
    """height of the topmost solid cell at x, z"""
    c = np.where(m.solid[int((x + 8) * 2), :, int((z + 8) * 2)])[0]; return (c[-1] + 1) / 2 if len(c) else 0
def bits(m, spots, c, h=.5, w=1, d=1):
    """crumbs lying on what is there: spots = [(x, z)]"""
    for i, (x, z) in enumerate(spots):
        y = on_top(m, x + .25, z + .25); m.add(box((x, y - .5, z), (x + w, y + h, z + d)), flat(c[i % len(c)]))
def berry(m, x, y, z, r=1.5, leaf=True):
    m.add(ellipsoid((x, y + r * .9, z), (r, r * 1.05, r)), soft([(140, 14, 36), (184, 26, 50), (214, 48, 70), (236, 96, 112)], size=1, grain=.4))
    if leaf: m.add(box((x - 1, y + r * 1.8, z - .5), (x + 1, y + r * 1.8 + .5, z + .5)), flat(LEAF[1])); m.add(box((x - .5, y + r * 1.8, z - 1), (x + .5, y + r * 1.8 + 1, z)), flat(LEAF[2]))

def slab(m, w=13, d=10, c=WOOD):
    """wooden board with quiet planks; food stands on y = 1"""
    m.add(box((-w / 2, 0, -d / 2), (w / 2, 1, d / 2)), mat(c[2], light=0, grain=0, fn=lambda X, Y, Z, k: np.array(c, float)[np.where(np.floor((Z + d / 2) * 2) % 5 == 4, 1, 2 + (np.floor((Z + d / 2) / 2.5) % 2 == 0))])); return 1.0

# ---------------------------------------------------------------- the foods
def alfajor(m):
    cookie = [(204, 158, 104), (226, 186, 132), (240, 206, 156), (248, 222, 180)]; dulce = [(112, 56, 20), (140, 74, 28), (166, 94, 38), (190, 118, 52)]
    y = plate(m)
    def one(cx, cz, y, seed):
        m.add(cyl(cx, cz, 4.5, y, y + 1), soft(cookie[:3], light=.2, grain=.1), coarse=True)
        m.add(cyl(cx, cz, 5, y + 1, y + 2), soft(dulce, light=.4, seed=seed), coarse=True); side = minus(cyl(cx, cz, 6, y + 1, y + 2), cyl(cx, cz, 4.2, 0, 16))
        m.paint(inter(side, lambda X, Y, Z: noise(seed, 1) > .84), flat((250, 246, 236)))
        m.add(cyl(cx, cz, 4.5, y + 2, y + 3), soft(cookie, light=.2, grain=.1), coarse=True)
    one(-.7, .7, y, 3); one(.7, -.7, y + 3, 5)
    m.add(cyl(.7, -.7, 3.2, y + 6, y + 6.5), still([(240, 232, 216), (250, 245, 236), (255, 253, 248)]))
def arepa(m):
    corn = [(214, 170, 94), (230, 192, 118), (243, 214, 148), (250, 228, 172)]; char = (178, 116, 56)
    m.add(union(cyl(0, 0, 5.5, 0, 1), cyl(0, 0, 6, 1, 2)), soft(corn, light=.5), coarse=True)
    m.add(cyl(0, 0, 5, 2, 3), mat([(92, 48, 28), (120, 66, 38), (148, 86, 52)], light=0, grain=.8, size=2), coarse=True)          # shredded beef
    cs = [[(246, 196, 60), (255, 222, 100)], [(96, 158, 52), (140, 196, 84)], [(44, 32, 38), (62, 46, 52)], [(200, 52, 34), (226, 84, 56)], [(120, 66, 38), (148, 86, 52)]]
    for x, z, w, d, c in ((-5.5, -4, 1.5, 2, 1), (-4, -5, 2, 2, 0), (-2, -6, 1.5, 2, 3), (-.5, -6.5, 2.5, 2, 1), (2, -6, 1.5, 2, 0), (3.5, -5, 1.5, 2, 3), (5, -3.5, 1, 2, 1), (-6.5, -2, 1, 2, 3), (-6.5, 0, 1, 2, 0), (5.5, -1, 1, 2, 4)):
        m.add(box((x, 2, z), (x + w, 3.5, z + d)), mat(cs[c], light=.6, grain=0))
    for x, z in ((-3, -5.5), (2, -6.5), (4, -5.5), (-6.5, -.5)): m.add(box((x, 2, z), (x + 1, 2.5, z + 1)), flat(cs[2][0]))       # beans
    top = turn(union(cyl(0, 0, 6, 3, 5), cyl(0, 0, 5, 5, 5.5)), 9, "x", (0, 3, 5.5)); m.add(top, soft(corn, light=.7, grain=.12))
    for x, z, a, b in ((-3, -2, 2, 1), (1, -3, 2, 1), (-1, 0, 2, 1.5), (2, 1, 1.5, 1), (-4, 1, 1, 1.5), (-2, 3, 2, 1)): m.paint(inter(box((x, 5, z), (x + a, 16, z + b)), top), flat(char))
def bacon(m):
    y = plate(m, 7); R, O, F = (186, 52, 30), (222, 98, 56), (248, 200, 150); bands = [R, O, F, F, O, R, R, F, F, O]; dz = [0, 0, .5, 1, 1, 1, .5, 0]; du = [0, .5, 1, 1, .5, 0, 0, 0]
    def strip(z0, ph, x0, x1):
        i = lambda X: (np.floor(X) + 24 + ph).astype(int) % 8; zc = lambda X: z0 + np.array(dz)[i(X)]; up = lambda X: np.array(du)[i(X)]
        m.add(lambda X, Y, Z: (X > x0) & (X < x1) & (Z > zc(X)) & (Z < zc(X) + 5) & (Y > y + up(X) * .5) & (Y < y + 1 + up(X)),
              mat(R, fn=lambda X, Y, Z, k: np.array(bands, float)[np.clip(np.floor((Z - zc(X)) * 2), 0, 9).astype(int)] * (.9 + .12 * up(X))[..., None]))
    strip(-6.2, 0, -6, 6); strip(.4, 4, -6, 5)
def baklava(m):
    y = plate(m); fil = [(196, 126, 48), (244, 200, 112), (170, 98, 36), (238, 184, 94), (150, 84, 32), (244, 200, 112), (190, 118, 46), (248, 208, 122)]
    def dia(cx, cz, y, sx=3, sz=5, h=4):
        s = lambda X, Y, Z: (abs(X - cx) / sx + abs(Z - cz) / sz <= 1.0) & (Y > y) & (Y < y + h)
        m.add(s, mat((220, 160, 80), fn=lambda X, Y, Z, k: np.array(fil, float)[np.clip(np.floor((Y - y) * 2), 0, 7).astype(int)]))
        m.paint(inter(s, box((-9, y + h - .5, -9), (9, y + h, 9))), flat((246, 196, 106)))
        m.add(box((cx - 1, y + h, cz - 1), (cx + 1, y + h + .5, cz + 1)), flat((112, 158, 50))); m.add(box((cx - .5, y + h, cz - 2), (cx + .5, y + h + .5, cz + 2)), flat((140, 184, 72))); m.add(box((cx - .5, y + h, cz - .5), (cx + .5, y + h + 1, cz + .5)), flat((168, 206, 98)))
    dia(3.2, 0, y, 3.2); dia(-3.2, 0, y, 3.2); dia(0, 0, y + 4, 3.2)
def brownie(m):
    b = palette("brownie", 6)
    m.add(box((-4.5, 0, -4.5), (4.5, 4, 4.5)), soft(b[:5], light=.35, grain=.5))
    m.add(box((-4.5, 4, -4.5), (4.5, 5, 4.5)), mat([b[3], b[4], b[5], shade(b[5], 1.1)], light=0, grain=.7, size=3, seed=2))
    crack = ["  #       #       ", "  #      ##       ", "  ##     #        ", "   ##   ##    ####", "    #####    ##   ", "   ##   #   ##    ", " ###    #####     ", "##      #   #     ", "       ##   ##    ", "       #     #    ", "       ##    ##   ", "   #####      ####", " ###    ##        ", " #       #        ", "##       ##       ", "          ###     ", "            #     ", "            #     "]
    m.cut(art(crack, (-4.5, 4.5, -4.5), thick=1)); m.paint(art(crack, (-4.5, 4, -4.5), thick=.5), flat(b[1]))
    for x, y, c in ((-3, 1.5, 0), (1, 2.5, 0), (3, 1, 0), (-1, .5, 0)):                                                       # chocolate pieces inside
        m.paint(box((x, y, -5), (x + 1, y + 1, -4)), flat(b[0])); m.paint(box((-5, y, x), (-4, y + 1, x + 1)), flat(b[0]))
def burger(m):
    y = plate(m); cheese = [(236, 168, 36), (250, 192, 48), (255, 208, 76)]
    m.add(octa(4, y, y + 2), soft(BUN[:-1], light=.6), coarse=True)
    m.add(octa(5, y + 2, y + 4), mat([(62, 32, 20), (86, 48, 28), (112, 64, 38)], light=.4, grain=.6, size=2), coarse=True)
    m.add(octa(4.5, y + 3.5, y + 4), flat(cheese[1]))
    for a, b, c, d, h in ((-2, -5.5, 2, -5, 3), (-1, -5.5, 1, -5, 2), (-5.5, -2, -5, 2, 3), (-5.5, -1, -5, 1, 2), (5, -2, 5.5, 2, 3), (-2, 5, 2, 5.5, 3)): m.add(box((a, y + h, b), (c, y + 4, d)), flat(cheese[1]))
    m.add(octa(4.5, y + 4, y + 5), mat([(186, 38, 26), (214, 58, 38)], light=.3, grain=.4, size=2), coarse=True)
    m.add(octa(5, y + 5, y + 6), mat(LEAF, light=0, grain=.9, size=2, seed=3), coarse=True)
    for i, (a, b, c, d, h) in enumerate(((-4, -6, -2, -5, 0), (0, -6, 1, -5, -1), (3, -6, 4, -4, 0), (-6, -3, -5, -1, 0), (-6, 1, -5, 3, -1), (5, -3, 6, -1, -1), (5, 1, 6, 3, 0), (-2, 5, 1, 6, 0))): m.add(box((a, y + 5 + h, b), (c, y + 6 + h * .5, d)), flat(LEAF[1 + i % 2]))
    m.add(union(octa(4.5, y + 6, y + 8), octa(4, y + 8, y + 9), octa(3, y + 9, y + 10)), soft(BUN[1:], light=1), coarse=True)
    for x, z in ((-2, -1), (0, -2.5), (1.5, -.5), (-.5, 1), (2, 2)): m.paint(box((x, y + 9.5, z), (x + 1, 16, z + .5)), flat((255, 246, 214)))
    for x, h in ((-3, 6.8), (-1, 7.4), (1, 6.8), (3, 7.2)): m.paint(box((x, y + h, -5), (x + 1, y + h + .5, -4)), flat((255, 246, 214))); m.paint(box((-5, y + h, x), (-4, y + h + .5, x + 1)), flat((255, 246, 214)))
def burrito(m):
    t = [(202, 170, 122), (224, 196, 152), (239, 218, 180), (248, 232, 202)]; L = lie(0, 0, 28)
    def roll(r, lo, hi): return lambda X, Y, Z: ((lambda u, v: (u > lo) & (u < hi) & (v ** 2 + ((Y - 3.5) * 1.02) ** 2 <= r * r))(*L(X, Z)))
    m.add(roll(3.6, -6, 6), soft(t, light=.9, grain=.1), coarse=True); m.add(roll(2.7, 5.5, 7), soft(t, light=.5, grain=.1), coarse=True)
    m.add(roll(2.6, -7, -4), mat([(120, 50, 26), (150, 66, 34)], light=0, grain=.4, size=2), coarse=True)
    fil = [(206, 44, 30), (112, 168, 52), (252, 210, 70), (142, 74, 40), (248, 238, 206), (74, 40, 34)]
    m.paint(roll(2.6, -8, -5.5), mat(fil[0], fn=lambda X, Y, Z, k: np.array(fil, float)[(noise(14, 2) * 5.99).astype(int)]))
    m.paint(lambda X, Y, Z: (lambda u, v: (abs(u - .9 * v - .6) < .5) & (Y > 3))(*L(CX, CZ)), flat((196, 158, 108)))       # edge of the wrap
    for x, z, a in ((-4, -2, 1), (3, 1, 2), (4, 3, 1), (-3, 0, 1), (1, -2, 1)): m.paint(box((x, 5.5, z), (x + a, 16, z + 1)), flat((212, 166, 102)))
def cannoli(m):
    y = plate(m); sh = [(156, 90, 40), (188, 116, 54), (212, 144, 72), (232, 172, 98)]
    def disc(cx, cz, c, r, lo, hi): return lambda X, Y, Z: (X - cx > lo) & (X - cx < hi) & ((Y - c) ** 2 + (Z - cz) ** 2 <= r * r)
    def one(cx, cz, y0, tip, ln=4.5):
        c = y0 + 2
        m.add(union(disc(cx, cz, c, 1.6, -ln - 1, ln + 1), disc(cx, cz, c, 1.1, -ln - 1.5, ln + 1.5)), soft(CREAMY[1:], light=.4, grain=0))
        body = disc(cx, cz, c, 2.3, -ln, ln); m.add(body, soft(sh, light=.9, grain=.12, seed=int(cz + 20)), coarse=True)
        m.paint(inter(body, lambda X, Y, Z: (abs(np.floor(X) - cx + np.floor(Z - cz) + .5) < 1)), flat(sh[0]))                # the overlapping edge of the shell
        for a, b in ((-3.5, -1), (2, 0), (3, -1), (-2, 0)): m.paint(box((cx + a, y0 + 3.5, cz + b), (cx + a + 1, y0 + 4, cz + b + 1)), flat((250, 244, 234)))            # sugar
        for sg in (1, -1):
            for dy, dz, k in ((1, -1, 0), (2, .5, 1), (2.5, -1, 0), (1, .5, 1), (3, 0, 1)): m.paint(box((cx + sg * (ln + .75) - .9, y0 + dy, cz + dz), (cx + sg * (ln + .75) + .9, y0 + dy + .5, cz + dz + .5)), flat(tip[k]))
    ch = [(70, 38, 26), (96, 54, 36)]; pi = [(98, 146, 44), (136, 178, 66)]
    one(0, -2.5, y, ch); one(0, 2.5, y, ch); one(0, 0, y + 3.5, pi)
def cheesecake(m):
    y = plate(m); fill = [(228, 206, 140), (240, 222, 160), (248, 236, 186), (253, 246, 212)]; cr = [(132, 78, 34), (166, 104, 48), (196, 132, 66)]
    tri = lambda k: [(6 - k, -3.5 + k * .3), (-5, -4.5 + k), (-3, 5.5 - k)]; s = prism(tri(0), y, y + 5.5, "y"); m.add(s, soft(fill, light=.35, grain=.12), coarse=True)
    crisp = mat(cr, light=0, grain=.5, size=2); m.paint(lambda X, Y, Z: (abs(X) < 6) & (abs(Z) < 6) & (abs(X) + abs(Z) < 10.3) & (Y > y) & (Y < y + 1.5), crisp)
    m.paint(box((-8, y + 5, -8), (8, 16, 8)), flat(fill[3]))
    m.paint(lambda X, Y, Z: (CX < -3.4 + (CZ + 5) * .2) & (Y > y) & (abs(X) < 5.2) & (abs(Z) < 5.4), crisp)
    berry(m, -1, y + 5, -1.5, 1.8)
def churros(m):
    y = plate(m); g, d, l = (164, 98, 40), (220, 156, 76), (240, 186, 108)
    def one(x0, x1, cz, y0, sd):
        v = lambda Y, Z: (abs(Z - cz), abs(Y - y0 - 1.5)); n = noise(sd, 1)
        s = lambda X, Y, Z: (X > x0) & (X < x1) & (lambda a, b: (np.maximum(a, b) < 1.5) & ~((np.maximum(a, b) > 1) & (np.minimum(a, b) < .5)) & (a + b < 2.4))(*v(Y, Z))
        def col(X, Y, Z, k):
            a, b = v(Y, Z); k[:] = d; k[Y > y0 + 2.5] = l; k[(n > .86)] = (255, 244, 222); k[(np.minimum(a, b) < .5)] = g; k[(np.maximum(a, b) < .5)] = (250, 214, 150); return k
        m.add(s, mat(d, fn=col))
    one(-6, 3, -3, y, 3); one(-5.5, 2, 0, y, 5); one(-6, 2.5, 3, y, 7); one(-5, 3.5, -1.5, y + 2.5, 9); one(-6, 2, 1.5, y + 2.5, 11)
    m.add(octa(2, y, y + 3.5, cx=4.5, cz=2, r1=2.5), mat(WHITE[1:], light=.3, grain=0)); m.cut(octa(2, y + 3, 9, cx=4.5, cz=2)); m.paint(octa(2, y + 2.5, y + 3, cx=4.5, cz=2), flat(CHOC[2])); m.paint(box((4, y + 2.5, 1.5), (5.5, y + 3, 2)), flat(CHOC[4]))
def creme_brulee(m):
    dish = [(196, 196, 194), (222, 222, 219), (240, 240, 237), (252, 252, 250)]
    m.add(octa(5.5, 0, 4.5), mat(dish, light=.2, grain=0, fn=lambda X, Y, Z, k: np.where(((np.floor(X + 8) + np.floor(Z + 8)) % 2 == 0)[..., None] & (Y < 3.5)[..., None], k * .88, k)))
    m.add(octa(6, 3.5, 4.5), flat(dish[3])); m.cut(octa(5, 4, 9))
    m.paint(octa(5, 3.5, 4), mat([(150, 72, 20), (190, 104, 30), (216, 134, 44), (238, 170, 70)], light=0, grain=1, size=3, seed=8))
    m.paint(octa(5, 3.5, 4), mat([(238, 170, 70)] * 2, grain=0, fn=lambda X, Y, Z, k: m.col))
    m.cut(prism([(1, -5), (5, -2), (3, 1), (0, -1), (-2, -4)], 3.5, 5, "y")); m.paint(prism([(1, -5), (5, -2), (3, 1), (0, -1), (-2, -4)], 3, 3.5, "y"), still([(244, 220, 140), (252, 234, 166), (255, 244, 190)]))
    berry(m, -1.5, 4, 2, 1.4)
    m.add(box((1, 4, 1.5), (3, 4.5, 2.5)), flat(LEAF[2])); m.add(box((.5, 4, 2.5), (1.5, 4.5, 4)), flat(LEAF[1]))
def donut(m):
    pink = [(196, 62, 128), (226, 92, 156), (242, 126, 182), (250, 164, 206)]
    m.add(torus((0, 2.5, 0), 4.3, 2.4), soft(BUN, light=.7), coarse=True)
    drip = lambda X, Y, Z: Y > 3 + (np.floor((np.degrees(np.arctan2(CZ, CX)) + 180) / 20).astype(int) % 3 == 0) * 1.0
    m.add(inter(torus((0, 3, 0), 4.3, 2.45), drip), soft(pink, light=.6, grain=.15), coarse=True); m.cut(cyl(0, 0, 2.2, -1, 16), coarse=True)
    cs = [(255, 255, 255), (250, 214, 60), (90, 190, 236), (120, 206, 90), (232, 60, 60)]
    for i, a in enumerate(range(8, 360, 24)):
        r = (3.4, 5.4, 4.3)[i % 3]; x, z = round(r * math.cos(math.radians(a)) * 2) / 2, round(r * math.sin(math.radians(a)) * 2) / 2; w = (1, .5) if i % 2 else (.5, 1)
        m.paint(box((x, on_top(m, x + .2, z + .2) - .5, z), (x + w[0], 9, z + w[1])), flat(cs[i % 5]))
def dumplings(m):
    bam = [(150, 104, 52), (178, 128, 68), (206, 156, 90), (226, 182, 116)]
    m.add(octa(7, 0, 1), mat(bam, light=0, fn=lambda X, Y, Z, k: np.where((np.floor(X + 8) % 3 == 0)[..., None], np.array(bam[0], float), np.array(bam[1], float))), coarse=True)
    m.add(minus(octa(8, 0, 2), octa(7, 1, 9)), mat(bam, light=0, fn=lambda X, Y, Z, k: np.array([bam[2], bam[1], bam[2], bam[3]], float)[np.clip(np.floor(Y * 2), 0, 3).astype(int)]), coarse=True)
    d = [(196, 170, 124), (218, 198, 156), (236, 220, 184), (250, 240, 214), (255, 252, 240)]
    def one(cx, cz):
        a = lambda X: abs(X - cx)
        m.add(lambda X, Y, Z: ((a(X) / 4.8) ** 2.3 + ((Z - cz) / 2.4) ** 2 + (abs(Y - 1) / 4) ** 2.2 <= 1) & (Y > 1), soft(d[:4], light=.9, grain=0))
        m.paint(lambda X, Y, Z: (Y > 1) & (Y < 1.5) & (abs(Z - cz) < 2.5) & (a(X) < 5), flat((206, 158, 92)))                                # browned foot
        m.paint(lambda X, Y, Z: (a(X) < 3.2) & (abs(Z - cz) < 2.4) & (Y > 2.6) & (np.floor((X - cx + 20.25) * 2) % 3 == 0), flat(d[0]))     # folds under the seam
        m.add(lambda X, Y, Z: (abs(Z - cz) < .5) & (Y > 1) & ((a(X) / 5.5) ** 2.3 + (abs(Y - 1) / (5.4 - .5 * (np.floor(X - cx + 20) % 2))) ** 2.2 <= 1), mat(d[3:], light=.3, grain=0))
    one(-.5, -3.2); one(.5, 3.3)
def eclair(m):
    y = plate(m)
    ch = [(158, 94, 40), (190, 122, 56), (214, 148, 76), (234, 178, 104)]
    pill = lambda r, lo, hi, ln: (lambda X, Y, Z: ((np.maximum(abs(X) - (ln - r), 0)) ** 2 + Z ** 2 <= r * r) & (Y > lo) & (Y < hi))
    m.add(union(pill(2, y, y + 1, 6), pill(2.6, y + 1, y + 2, 6.6)), soft(ch, light=.3, grain=.15), coarse=True)
    m.add(pill(2.6, y + 2, y + 3, 6.6), flat(CREAMY[3])); m.paint(lambda X, Y, Z: (Y > y + 2) & (Y < y + 3) & (np.floor(X + 20) % 2 == 0), flat(CREAMY[1]))
    m.add(pill(2.6, y + 3, y + 4, 6.6), soft(ch, light=.3, grain=.15), coarse=True)
    m.add(union(pill(2.6, y + 4, y + 5, 6.6), pill(1.6, y + 5, y + 5.5, 5.6)), soft(CHOC[1:], light=.6, grain=.1), coarse=False)
    for x, w in ((-5, 1), (-2.5, 2), (1, 1), (3.5, 1.5)): m.add(box((x, y + 3, -3), (x + w, y + 4.5, 3)), flat(CHOC[2]))
    m.paint(lambda X, Y, Z: (Y > y + 4.5) & (abs(((X + Z * .5 + 20) % 2.5) - .75) < .3) & (abs(Z) < 2.1) & (abs(X) < 5.5), flat((250, 238, 214)))
def empanada(m):
    c = palette("empanada", 6)[1:]; R = lambda X, Z: np.sqrt(X ** 2 + (Z - 4) ** 2)
    m.add(lambda X, Y, Z: (Z < 4) & (R(X, Z) <= 6.8) & (Y < 1), soft(c, light=0), coarse=True)
    m.add(lambda X, Y, Z: (Z < 4) & ((R(X, Z) / 6) ** 2.6 + (Y / 4.6) ** 2.2 + (np.maximum(Z - 1, 0) / 4) ** 3 <= 1.0), soft(c, light=.9, grain=.1), coarse=False)
    for i in range(13):                                                                                              # the crimped edge
        a = math.radians(180 + 7 + i * 13.8); x, z = np.round((6.6 * math.cos(a)) * 2) / 2, np.round((4 + 6.6 * math.sin(a)) * 2) / 2
        m.add(box((x - .5, 0, z - .5), (x + .5, 2, z + .5)), mat([c[3], c[4]], light=.5, grain=0))
def falafel(m):
    c = [(98, 56, 24), (124, 74, 34), (148, 94, 46), (170, 116, 60)]
    def ball(x, y, z, r, s):
        b = ellipsoid((x, y, z), (r, r, r)); m.add(b, soft(c, light=.8, grain=.3, seed=s))
        m.paint(inter(b, lambda X, Y, Z: noise(s, 2) > .94), flat((118, 122, 50))); m.paint(inter(b, lambda X, Y, Z: noise(s + 1, 2) > .95), flat(c[0]))
    ball(3.5, 3, 2, 3.05, 2); ball(-3.5, 3, 3, 3.05, 5); ball(-1, 3, -2.5, 3.3, 9)
    m.cut(box((-8, 0, -8), (8, 16, -3.5))); m.paint(inter(lambda X, Y, Z: (X + 1) ** 2 + (Y - 3) ** 2 <= 2.5 ** 2, box((-8, 0, -4), (8, 16, -3))), mat([(104, 148, 44), (128, 174, 56), (160, 200, 84)], light=.3, grain=.8, size=2, seed=4))
def french_fries(m):
    red = [(172, 26, 22), (202, 36, 28), (224, 50, 36), (238, 78, 58)]; fr = [(220, 156, 44), (238, 180, 60), (248, 202, 88), (255, 222, 122)]
    hs = (10, 12, 11, 13, 10.5, 11.5, 12.5, 14, 13.5, 11.5, 13, 12, 13, 11.5, 14, 12.5, 13.5, 12); i = 0
    for z in (-1.5, 0, 1.5):
        for x in (-3, -1.8, -.5, .7, 2, 3):
            h = hs[i]; i += 1; x0 = round(x * 2) / 2; dx = round(x * .22 * 2) / 2; k = mat([fr[1], fr[2], fr[3]] if i % 2 else fr[:3], light=.7, grain=0)
            m.add(box((x0 - .5, 1, z - .5), (x0 + .5, 9, z + .5)), k); m.add(box((x0 + dx - .5, 8.5, z - .5), (x0 + dx + .5, h, z + .5)), k)
    w = lambda Y: 3.5 + np.round(Y / 8 * 2) / 2
    m.add(lambda X, Y, Z: (abs(X) < w(Y)) & (abs(Z) < 2.5) & ((Y < 1) | ((Z < -2) & (Y < 5.5 + np.round((X / 4) ** 2 * 2.5 * 2) / 2)) | ((Z > 2) & (Y < 9)) | ((abs(X) > w(Y) - .5) & (Y < 8))), mat(red, light=.8, grain=0))
    m.paint(lambda X, Y, Z: (abs(X) < 2.5 - Y * .12 + 1) & (Z < -2) & (abs(X) > 2.2) & (abs(X) < 2.7) & (Y > 1) & (Y < 5), flat((240, 100, 76)))
def fudge_square(m):
    y = plate(m, 7, CREAM); f = [(64, 32, 20), (88, 46, 28), (112, 62, 38), (136, 80, 50)]; nut = [(206, 160, 100), (232, 194, 138)]
    def one(x, z, y, s):
        b = box((x - 2.5, y, z - 2.5), (x + 2.5, y + 3.5, z + 2.5)); m.add(b, soft(f, light=.4, grain=0)); m.paint(inter(b, box((-8, y + 3, -8), (8, 9, 8))), flat(f[3]))
        m.paint(box((x - 2.5, y + 3, z - 2.5), (x + 2.5, y + 3.5, z - 2)), flat((172, 112, 74))); m.paint(box((x - 2.5, y + 3, z - 2.5), (x - 2, y + 3.5, z + 2.5)), flat((172, 112, 74)))       # shiny edge
        for i, (a, c) in enumerate(s): m.add(box((x + a, y + 3, z + c), (x + a + 1, y + 4, z + c + 1)), flat(nut[i % 2]))
        for a, h in ((-1.5, 1), (.5, 2)): m.paint(inter(b, box((x + a, y + h, z - 2.5), (x + a + 1, y + h + .5, z - 2))), flat(nut[0])); m.paint(inter(b, box((x - 2.5, y + h, z + a), (x - 2, y + h + .5, z + a + 1))), flat(nut[1]))
    one(3, -1, y, [(-1.5, 1), (.5, .5), (1, -1.5)]); one(-3, -2, y, [(-1.5, -1.5), (.5, -1), (-1, 1)]); one(-.5, 3.4, y, [(1, 1)]); one(0, .4, y + 3.5, [(-1.5, -1), (0, -1.5), (-.5, .5), (1, 1), (-2, 1), (1, -.5)])
def granola_bar(m):
    oat = [(170, 116, 56), (198, 146, 78), (220, 172, 102), (236, 200, 138)]; ber, nut, cho = (164, 36, 46), (250, 230, 186), (78, 42, 28)
    b = box((-7, 0, -2.5), (4, 3, 2.5)); m.add(b, mat(oat[:3], light=.5, grain=.5, size=2, seed=21))
    for i, (x, z, c) in enumerate(((-7, -2, 3), (-6, 0, 2), (-5, -2, 2), (-4, 1, 3), (-3.5, -1, 3), (-2, 0, 2), (-1.5, -2.5, 3), (-6.5, 1.5, 3), (-1, 1.5, 3), (-2.5, 2, 2))): m.add(box((x, 3, z), (x + 1.5, 3.5, min(z + 1, 2.5))), flat(oat[c]))
    for x, z, c in ((-5.5, -1, ber), (-3, 1, ber), (-1, -.5, ber), (-4, -2.5, nut), (-6, 1, nut), (-2, -1.5, cho), (-4.5, 0, cho), (-.5, 1, cho), (-7, -1, cho)): m.add(box((x, 2.5, z), (x + 1, 4, z + 1)), flat(c))
    for x, h, c in ((-6.5, .5, nut), (-5, 1.5, cho), (-4, .5, ber), (-2.5, 1.5, nut), (-1.5, .5, cho)): m.paint(inter(b, box((x, h, -2.5), (x + 1, h + 1, -2))), flat(c))
    for z, h, c in ((-1.5, 1.5, ber), (0, .5, nut), (1.5, 1.5, cho)): m.paint(inter(b, box((-7, h, z), (-6.5, h + 1, z + 1))), flat(c))
    w = [(38, 110, 72), (52, 138, 90), (76, 166, 112)]                                                                # torn wrapper round the other half
    m.add(lambda X, Y, Z: (X > .5 + (np.floor(Z + 20 + np.floor(Y)) % 2) * .5) & (X < 5.5) & (abs(Z) < 3) & (Y < 3.5), mat(w, light=.7, grain=0))
    m.add(lambda X, Y, Z: (X > 5) & (X < 7 - .5 * (np.floor(Z + 20) % 2)) & (abs(Z) < 3) & (Y > 1) & (Y < 2), mat(w, fn=lambda X, Y, Z, k: np.where((np.floor(X * 2) % 2 == 0)[..., None], np.array(w[1], float), np.array((206, 212, 216), float))))
    m.paint(lambda X, Y, Z: (X > 1.5) & (X < 2.0) & (Y < 9), flat((240, 226, 190))); m.paint(lambda X, Y, Z: (X > 2.9) & (X < 4.6) & ((abs(Z) < 1) & (Y > 3) | (abs(Y - 1.75) < .8) & (Z < -2.4)), flat((244, 206, 110)))
def gyro(m):
    p = [(206, 158, 92), (228, 186, 122), (242, 208, 150), (250, 226, 178)]
    U = lambda r, r2=0: (lambda X, Y, Z: (np.maximum(3.2 - Y, 0) ** 2 + Z ** 2 <= r * r) & (abs(Z) <= r) & (Y > 0))
    m.add(lambda X, Y, Z: U(3.5)(X, Y, Z) & (abs(X) < 6) & (Y < 6.5 - np.round((X / 6) ** 2 * 3) ), soft(p, light=.6, grain=.1), coarse=True); m.cut(lambda X, Y, Z: (abs(Z) < 2.5) & (Y > 2))
    m.paint(lambda X, Y, Z: (noise(6, 2) > .93) & (Y > 2) & (abs(Z) > 2), flat((192, 136, 70)))
    m.add(box((-5.5, 2, -2.5), (5.5, 5, 2.5)), mat(LEAF, light=0, grain=1, size=2, seed=2))
    meat = [(110, 58, 32), (142, 80, 46), (170, 102, 62)]
    for i, (x, z, h) in enumerate(((-4.5, -1.5, 6.5), (-2, .5, 7.5), (0, -1.5, 7), (2, 0, 7.5), (3.5, -1.5, 6.5), (-3.5, 1, 6.5))): m.add(box((x, 4, z), (x + 2.5, h, z + 1)), mat(meat, light=.7, grain=.3, size=2, seed=i))
    red = [(186, 38, 26), (220, 62, 42)]
    for x, z, h in ((-2.5, -2, 6.5), (2, -2, 6.5), (4.5, .5, 6), (0, 1, 7)): m.add(box((x, 4.5, z), (x + 1.5, h, z + 1.5)), mat(red, light=.6, grain=0))
    for x, z, h in ((-.5, -.5, 7.5), (3.5, 1, 7), (-4.5, 0, 6.5)): m.add(box((x, 5, z), (x + .5, h, z + 1.5)), flat((176, 84, 150)))
    m.add(tube([(-5, 6.5, -1), (-3, 7, 1), (-1, 7.5, -1), (1, 7.5, 1), (3, 7.5, -1), (5, 6.5, 0)], .55), flat((252, 252, 244)))
    pap = lambda X, Y, Z: U(4)(X, Y, Z) & (X < -.5 + np.floor(Y) * -.4) & (X > -7) & (Y < 5.5)
    m.add(minus(pap, lambda X, Y, Z: (abs(Z) < 3.4) & (Y > 2)), mat([(240, 240, 236)] * 2, light=0, grain=0, fn=lambda X, Y, Z, k: np.where((((np.floor(X + 20)) + np.floor(Y)) % 2 == 0)[..., None], np.array((66, 118, 190), float), k)))
def hot_dog(m):
    sa = [(150, 38, 22), (184, 54, 32), (208, 78, 46), (230, 116, 80)]
    def pill(r, ln, v0, yc): return lambda X, Y, Z: (np.maximum(abs(X) - (ln - r), 0) / r) ** 2 + ((Z - v0) / r) ** 2 + ((Y - yc) / r) ** 2 <= 1
    m.add(union(pill(2.6, 6.5, -2, 2.6), pill(2.6, 6.5, 2, 2.6), rbox((-5.5, 0, -2), (5.5, 2, 2), .5)), soft(BUN, light=1, grain=.12), coarse=True); m.cut(box((-8, 3, -1), (8, 9, 1)))
    m.add(pill(1.75, 8, 0, 4.2), soft(sa, light=.9, grain=.1))
    z = [-1.5, -.5, .5, .5, -.5, -1.5]
    for i in range(12): m.add(box((-6 + i, 5, z[i % 6]), (-5 + i, 6.5, z[i % 6] + 1)), mat([(240, 180, 30), (255, 216, 66)], light=1, grain=0))
def jalapeno_poppers(m):
    """three fat halves, wide at the stem and pointed at the front, cheese bulging out, golden crumbs"""
    y = plate(m); g = [(34, 84, 26), (52, 112, 34), (78, 142, 46)]; ch = [(246, 224, 168), (253, 240, 204)]
    W = [1, 1, 2, 2, 2, 2, 2, 1]                                                                # half width from the point (front) to the stem
    for i, (x, z0) in enumerate(((-4, -4), (0, -5), (4, -4))):
        for k, w in enumerate(W):
            z = z0 + k; m.add(box((x - w + .5, y, z), (x + w - .5, y + 1, z + 1)), flat(g[0])); m.add(box((x - w, y + 1, z), (x + w, y + 2, z + 1)), mat(g[1:], light=0, grain=.6, size=2, seed=i))
            if 0 < k < 7: m.add(box((x - w + .5, y + 1, z), (x + w - .5, y + (3 if 1 < k < 6 else 2.5), z + 1)), mat(ch, light=0, grain=.6, size=2, seed=i + 4))
        m.paint(lambda X, Y, Z: (np.abs(X - x) < 1.5) & (Y > y + 2) & (noise(i + 30, 2) > .72), flat((206, 140, 60)))
        m.add(box((x - .5, y + 1, z0 + 8), (x + .5, y + 2, z0 + 10)), flat((130, 160, 62)))
def jerky(m):
    y = slab(m, 14, 10, [(168, 122, 74), (184, 138, 88), (204, 158, 106), (216, 172, 120)]); c = [(64, 20, 16), (90, 30, 22), (116, 44, 30), (146, 64, 42)]
    def strip(x0, z0, y0, segs, sd):
        """flat dried strip out of pieces (length, shift of the front edge, width, lift)"""
        x = x0
        for i, (ln, dz, w, up) in enumerate(segs):
            b = box((x, y0, z0 + dz), (x + ln, y0 + 1 + up, z0 + dz + w)); q = [c[2], c[3], c[2], c[1], c[2], c[2], c[1], c[3], c[2]]
            m.add(b, mat(c[2], fn=lambda X, Y, Z, k: np.array(q, float)[(np.clip(np.floor((Z - z0) * 2 + (i % 2)), 0, 8)).astype(int)] * (1.06 if up else .94))); m.paint(inter(b, lambda X, Y, Z: noise(sd + i, 2) > .93), flat(c[0])); x += ln
    strip(-6.5, -4.5, y, [(1, 1, 2, 0), (3, .5, 3, .5), (3, 0, 3.5, 0), (3, .5, 3.5, .5), (2, .5, 3, 0), (1, 1.5, 1.5, 0)], 4)
    strip(-6, .5, y, [(1, .5, 2.5, 0), (2, 0, 3.5, 0), (3, .5, 3.5, .5), (3, 0, 3.5, 0), (3, .5, 3, .5), (1, 1, 1, 0)], 14)
    strip(-5.5, -2, y + 1.5, [(1, 1, 1.5, 0), (3, 0, 3.5, 0), (2, .5, 3.5, .5), (3, .5, 3, 0), (2, 0, 3, .5), (1, .5, 2, 0)], 31)
def macaron(m):
    c = [(206, 84, 112), (230, 116, 142), (245, 148, 170), (253, 180, 196)]
    m.add(cyl(0, 0, 4.5, 0, 2), soft(c[:3], light=.4, grain=.1), coarse=True); m.add(union(cyl(0, 0, 5, 5, 6), cyl(0, 0, 4.2, 6, 7)), soft(c[1:], light=.7, grain=.1), coarse=True); m.paint(box((0, 6.5, -2), (2, 7, 0)), flat((255, 212, 222)))
    ruf = inter(cyl(0, 0, 5.4, 0, 9), union(box((-8, 1.5, -8), (8, 2.5, 8)), box((-8, 4.5, -8), (8, 5.5, 8))))
    m.add(ruf, mat(c[0], fn=lambda X, Y, Z, k: np.where(((np.floor(X) + np.floor(Z)) % 2 == 0)[..., None], np.array(c[0], float), np.array(c[1], float)))); m.add(cyl(0, 0, 4.6, 2.5, 4.5), soft([(236, 210, 170), (250, 230, 196), (255, 242, 216)], light=.5, grain=0), coarse=True)
def mochi(m):
    y = slab(m, 14, 11); cols = [[(214, 210, 200), (234, 231, 223), (246, 244, 238), (254, 253, 250)], [(134, 168, 92), (160, 194, 114), (184, 212, 140), (208, 228, 170)], [(222, 138, 156), (240, 168, 182), (248, 192, 202), (254, 214, 220)]]
    for x, z, c in ((3.5, 2, cols[0]), (-3.5, 2, cols[1]), (0, -2.2, cols[2])): m.add(superell((x, y + 1.9, z), (3.1, 2.8, 3.1), 2.2), soft(c, light=.8, grain=.06))
    for x, z in ((3, 1), (4, 3), (-4, 1), (-3, 3)): m.paint(box((x, y + 4, z), (x + 1, 16, z + .5)), flat((255, 253, 250)))
    m.cut(box((-8, y, -8), (8, 16, -3)))
    f = lambda r: (lambda X, Y, Z: (X ** 2 + (Y - y - 2.2) ** 2 <= r * r) & (Z < -2.4) & (Y > y + .4))
    m.paint(f(1.9), flat((104, 40, 46))); m.paint(f(1.15), flat((226, 48, 62))); m.paint(box((-.5, y + 2, -3), (.5, y + 2.5, -2.4)), flat((250, 150, 150)))
FOODS = {k.__name__: k for k in (alfajor, arepa, bacon, baklava, brownie, burger, burrito, cannoli, cheesecake, churros, creme_brulee, donut, dumplings, eclair, empanada, falafel, french_fries, fudge_square, granola_bar, gyro, hot_dog, jalapeno_poppers, jerky, macaron, mochi)}
