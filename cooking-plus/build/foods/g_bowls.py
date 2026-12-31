"""Foods served in bowls, dips and little dishes. Surfaces are painted (free), only what stands up costs parts."""
from ware import *
HERB = [(34, 92, 30), (56, 130, 40), (92, 172, 60), (134, 204, 84)]
RED = [(120, 18, 14), (164, 30, 20), (200, 48, 30), (224, 80, 48)]
CARROT = [(196, 84, 16), (232, 116, 28), (248, 150, 52)]
POTATO = [(196, 140, 44), (232, 184, 76), (250, 216, 120)]
BEEF = [(70, 34, 22), (100, 52, 32), (132, 72, 44)]
DARK = [(34, 34, 40), (50, 50, 58), (68, 68, 78), (92, 92, 104)]
BROWN = [(70, 40, 28), (96, 58, 40), (124, 78, 54), (152, 102, 74)]
TERRA = [(126, 60, 32), (160, 80, 44), (190, 102, 60), (214, 130, 84)]
STONE = [(62, 62, 64), (84, 84, 86), (106, 106, 108), (130, 130, 132)]
CHIP = [(206, 142, 48), (232, 176, 72), (248, 208, 110)]
def bowl(m, food, r=6, h=5, c=WHITE, fill=None, stripe=None):
    """the bowl of ware.py cut into whole px (chunkier, like the poster, and it leaves room for what is in it)"""
    fill = h - 1 if fill is None else fill
    m.add(union(octa(r - 2, 0, 1), octa(r - 1, 1, h - 2), octa(r, h - 2, h)), mat(c, light=.5, grain=.12, size=2), coarse=True)
    if stripe is not None: m.paint(box((-8, h - 2, -8), (8, h - 1, 8)), flat(stripe))
    m.cut(octa(r - 1, fill, h + 1), coarse=True); m.paint(octa(r - 1, fill - 1, fill), food, coarse=True); return fill
def chunk(m, x, z, y, w, h, d, c, deg=0, seed=1):
    """a piece (meat, potato ...) with its middle at x, z; the foot sits half a px in what is below"""
    b = box((x - w / 2, y - .5, z - d / 2), (x + w / 2, y + h, z + d / 2)); m.add(turn(b, deg, at=(x, 0, z)) if deg else b, mat(c, light=.7, grain=.4, size=2, seed=seed))
def herb(m, x, z, y, n=4, seed=3):
    """a few green leaves in a heap"""
    for i, (a, b, h, w) in enumerate([(0, 0, 1.5, 1.5), (1.25, .5, 1, 1), (-1, .75, .5, 1.5), (.5, -1.25, .5, 1), (-1, -.75, 1, 1), (1.5, -.5, .5, 1)][:n]): chunk(m, x + a, z + b, y, w, h, w, HERB[i % 2:i % 2 + 3], seed=seed + i)
def dots(m, spots, y, c, w=1.0, d=None):
    """flat little pieces painted on the surface that ends at y"""
    for x, z in spots: m.paint(box((x - w / 2, y - .5, z - (d or w) / 2), (x + w / 2, y + .01, z + (d or w) / 2)), flat(c))
def spoon(m, x, z, y, c=METAL, out=(-7, 4), up=4.5, r=.5):
    """a spoon or stick leaning out of the bowl: from x, z on the food to `out`"""
    m.add(tube([(x, y, z), (out[0], y + up, out[1])], r), mat(c, light=.5, grain=.2))
def strands(c, k=1.0, bend=1.2, ang=0.0, seed=1):
    """noodles lying side by side in waves"""
    c = np.array([rgb(v) for v in c], float); a = math.radians(ang)
    def f(X, Y, Z, col):
        u, v = X * math.cos(a) + Z * math.sin(a), Z * math.cos(a) - X * math.sin(a)
        return c[(np.floor((u + bend * np.sin(v * .9 + .6)) * 2 * k).astype(int)) % len(c)]
    return Mat([tuple(v) for v in c], grain=0, light=0, fn=f)
def dome(m, r, y, c, top=2, **k):
    """heaped food in a bowl"""
    m.add(union(*[octa(r - i * 1.1 - .2 * i * i, y - .5, y + 1 + i) for i in range(top)]), mat(c, **k), coarse=False)

# ---------------------------------------------------------------- soups
def soup(m):
    blue = [(92, 104, 132), (120, 134, 164), (148, 162, 190), (182, 194, 216)]
    y = bowl(m, mat([(204, 146, 48), (220, 166, 66), (234, 186, 90)], size=3, light=0, grain=.8), r=6, h=5, c=blue, fill=4)
    for i, (x, z) in enumerate([(3, -2), (-1.5, -3.5), (-3.5, 0), (2.5, 3)]):
        m.add(octa(1.25, y - .5, y + .5, cx=x, cz=z), mat(CARROT, light=0, grain=0)); dots(m, [(x, z)], y + .5, (252, 186, 96))
    for x, z in [(0, -1.5), (4.5, .5), (-3.5, -2), (-1, 2)]: chunk(m, x, z, y, 1, .5, 1, HERB[1:], seed=int(x * 3))
    chunk(m, .5, .5, y, 1.5, 1, 1.5, POTATO); chunk(m, -.5, 4, y, 1.5, .5, 1.5, POTATO); herb(m, 1, 1.5, y + .5, 2)
    m.add(ellipsoid((-3.5, y, 3), (1.5, .8, 1.5)), mat(METAL)); spoon(m, -4, 3, y + .5)
def stew(m):
    y = bowl(m, mat([(142, 58, 20), (160, 72, 26), (178, 88, 34)], size=3, light=0, grain=.8), r=6, h=5, c=BROWN, fill=4)
    for i, (x, z, c, w, h, a) in enumerate([(3, -2.5, BEEF, 2.5, 1.5, 0), (0, -3.5, CARROT, 2, 1, 30), (-3, -2, POTATO, 2.5, 1.5, 0), (-3.5, 1.5, BEEF, 2.5, 1.5, 20), (.5, 0, BEEF, 3, 2, 0), (4, 1, CARROT, 2, 1.5, 0), (2, 3.5, POTATO, 2.5, 1.5, 25), (-1.5, 3.5, CARROT, 2, 1.5, 0)]): chunk(m, x, z, y, w, h, w, c, a, i)
    herb(m, .5, 0, y + 2, 3); dots(m, [(1.5, -2), (-1.5, -1.5), (-1, 1.5), (2.5, 1)], y, (232, 150, 60), .5)
def curry(m):
    y = bowl(m, mat([(178, 66, 10), (204, 86, 14), (226, 112, 24)], size=3, light=0, grain=.9), r=6, h=5, fill=4)
    m.paint(minus(octa(5, y - .5, y), octa(4.5, y - 1, y + 1)), flat((170, 58, 8)))
    yel = [(214, 128, 16), (240, 164, 32), (252, 200, 84)]
    for i, (x, z, w, h) in enumerate([(3.5, -1, 2.5, 1.5), (-3, -2, 2.5, 1.5), (0, -3.5, 2, 1), (-3, 2.5, 2.5, 1.5), (2.5, 3.5, 2, 1)]): m.add(superell((x, y, z), (w / 2 + .25, h, w / 2 + .25), 4), mat(yel, light=.8, grain=.3, size=2, seed=i))
    herb(m, .5, 0, y, 5); dots(m, [(1.5, -2.5), (-1.5, -1.5), (4, 1.5), (-1, 3.5), (-4.5, .5)], y, HERB[2]); dots(m, [(2, -4), (-4.5, -.5), (1.5, 2)], y, (246, 160, 50))
NOOD = [(214, 156, 74), (240, 200, 120), (250, 222, 156), (232, 184, 100)]
def egg_half(m, x, z, y):
    m.add(octa(1.75, y - .5, y + 1, cx=x, cz=z), mat([(236, 232, 220), (255, 253, 246)], light=.5, grain=0)); m.paint(octa(1, y + .5, y + 1, cx=x, cz=z), flat((250, 178, 34))); dots(m, [(x + .25, z + .25)], y + 1, (255, 212, 90), .5)
def ramen(m):
    w = [(178, 170, 166), (214, 208, 204), (236, 232, 228), (252, 250, 248)]
    y = bowl(m, mat([(196, 120, 48), (214, 142, 64), (228, 164, 86)], size=3, light=0), r=6, h=5, c=w, fill=4)
    m.paint(box((-8, 2, -8), (8, 4, 8)), mat(RED, light=0, grain=0, fn=lambda X, Y, Z, k: np.where((((np.floor(X) + np.floor(Z)) % 2 == 0) & (Y < 3))[..., None], np.array((232, 224, 218.)), np.array((200, 52, 46.)))))
    m.add(minus(octa(4, y - .5, y + .5, cut=1.4), box((1, 0, -8), (8, 16, -1))), strands(NOOD, bend=.8)); m.add(box((-.5, y, 0), (2.5, 12, 2)), strands([NOOD[0], NOOD[2], NOOD[1]], bend=0))
    m.add(box((-.5, 12, -.5), (2.5, 12.5, 2.5)), strands([NOOD[0], NOOD[2], NOOD[1]], bend=0)); m.add(box((-.5, 10, -.5), (2.5, 12, 0)), strands([NOOD[0], NOOD[2], NOOD[1]], bend=0))
    st = [(84, 44, 24), (112, 62, 34), (140, 84, 48)]
    for z in (0.5, 2): m.add(union(*[box((3.5 - i * 2.75, 10.5 + i * .5, z - .5), (6.25 - i * 2.75 - 2 + .25, 11.5 + i * .5, z + .5)) for i in range(0)] + [box((-7.5, 11, z - .5), (3.5, 12, z + .5))]), mat(st, light=.8, grain=.2))
    egg_half(m, -3, -2.5, y + .5); nor = [(18, 52, 34), (28, 76, 46), (48, 106, 62)]
    chunk(m, 3.5, -2, y, 2.5, 1, 3, nor, seed=4); chunk(m, 4, -1.5, y + 1, 1.5, .5, 1.5, nor[1:]); chunk(m, .5, -3.5, y, 2.5, 1, 1.5, [(176, 104, 72), (214, 150, 112), (236, 188, 150)]); dots(m, [(-3, 2), (-2, 3), (-4, .5), (3.5, 3), (0, -1.5)], y + .5, HERB[2])
def pho(m):
    broth = mat([(190, 128, 58), (208, 146, 72)], size=4, light=0); y = bowl(m, broth, r=6, h=5, c=WHITE, fill=3.5); blue = (44, 84, 176)
    m.paint(box((-8, 4, -8), (8, 5, 8)), flat(blue)); m.paint(inter(box((-8, 1.5, -8), (8, 2.5, 8)), lambda X, Y, Z: np.floor(np.where(np.abs(X) > np.abs(Z), Z, X)) % 3 == 0), flat(blue))
    no = [(255, 253, 244), (236, 226, 200)]
    for i, (x0, z0, x1, z1, h) in enumerate(((-3.5, -1, 2, -.5, .5), (-3, .5, 2.5, 1, .5), (-3.5, 2, 1, 2.5, .5), (-2, -2, 3, -1.5, .5), (-2.5, -.5, -2, 3, 1), (-1, -2, -.5, 2.5, 1), (.5, -1.5, 1, 3, 1), (-3, 1.25, 2, 1.75, 1.5))): m.add(box((x0, y - .5, z0), (x1, y + h, z1)), flat(no[i % 2]))
    for i, z in enumerate((-2.5, -.75, 1)): m.add(box((1.5 + .5 * (i % 2), y, z), (4.5, y + 1 + .5 * (i % 2), z + 1.5)), flat([(150, 84, 66), (176, 104, 84)][i % 2])); m.paint(box((1.5, y + 1, z), (2.5, 9, z + .5)), flat((240, 206, 190)))
    m.add(wedge(-2.5, -2.5, 2, y, y + 1.5, 90, 270), mat([(112, 180, 56)], light=0, grain=0)); m.paint(wedge(-2.5, -2.5, 1.5, y + 1, y + 1.5, 90, 270), flat((214, 236, 140)))
    for x, z in ((-1, .5), (-3, 1), (0, 3), (0, -3)): m.add(minus(box((x - .75, y, z - .75), (x + .75, y + 1.75, z + .75)), box((x - .25, y + 1.25, z - .25), (x + .25, 9, z + .25))), flat((92, 172, 60)))
    m.add(box((-1.5, y, 1.5), (0, y + 2, 2.5)), flat((40, 110, 40))); m.add(box((1, y, -3.5), (2, y + 1.5, -2.5)), flat((214, 40, 30)))
    for z in (3, 4.25): m.add(box((-7.5, 5, z), (7.5, 5.5, z + .5)), flat((120, 62, 34)))
def cereal(m):
    y = bowl(m, mat([(226, 226, 222), (246, 246, 242), (255, 255, 252)], size=4, light=0, grain=.4), r=6, h=5, c=[(58, 110, 178), (78, 138, 206), (104, 164, 226), (146, 196, 240)], fill=4)
    oat = [(166, 98, 32), (206, 138, 54), (232, 172, 84), (246, 200, 120)]
    for i, (x, z, h) in enumerate([(3.25, -1.75, 1), (0, -3.5, 1), (-3.25, -2.25, 1), (0, 0, 1.5), (3.25, 2, 1), (0, 3.5, 1), (-3.5, 1, 1)]):
        m.add(minus(union(box((x - 1.5, y, z - 1), (x + 1.5, y + h, z + 1)), box((x - 1, y, z - 1.5), (x + 1, y + h, z + 1.5))), box((x - .5, y, z - .5), (x + .5, 9, z + .5))), mat(oat, light=.9, grain=.3, seed=i))
    m.add(ellipsoid((-3, y, 3.25), (1.2, .8, 1.2)), mat(METAL)); spoon(m, -3, 3.5, y + .5, out=(-6.5, 5))
# ---------------------------------------------------------------- pasta and rice
def alfredo(m):
    y = plate(m, 6.5); c = [(196, 142, 58), (224, 178, 90), (244, 208, 126), (252, 226, 156)]
    m.add(union(octa(5, 1, 1.5), octa(4, 1, 2.5), octa(3, 2, 4)), mat([(176, 122, 48), (196, 142, 62)], light=0, size=2))
    for i, (x, z, yy, r) in enumerate([(2, -2, 2.5, 3), (-2, -2, 2, 3), (2, 2, 2, 3), (-2, 2, 2.5, 3), (0, -1, 3.5, 3), (0, 1, 4, 3)]):
        m.add(minus(octa(r, yy - 1, yy, cx=x, cz=z), octa(r - 1, 0, 16, cx=x, cz=z)), mat([c[2], c[1], c[3], c[2]] if i % 2 else c[1:], light=0, grain=.8, size=3, seed=i))
        if i < 4: m.add(minus(octa(1.5, yy - 1, yy + .5, cx=x, cz=z), octa(.5, 0, 16, cx=x, cz=z)), mat(c[1:], light=0, grain=.5, size=2, seed=i))
    sauce = [(236, 228, 210), (250, 246, 234), (255, 253, 246)]
    m.add(union(octa(2, 3, 5), box((-2, 3, -3), (.5, 4.5, -1)), box((1.5, 3, -1.5), (3, 4.5, .5))), mat(sauce, light=.4, grain=.2, size=2))
    m.paint(union(box((-1.5, 1.5, -5), (0, 4, -3)), box((3, 1.5, -1), (5, 4, .5)), box((-5, 1.5, 0), (-3, 4, 1.5))), mat(sauce, light=0, grain=.3, size=2)); herb(m, 0, 0, 5, 5)
def fried_rice(m):
    y = bowl(m, mat(POTATO), r=6, h=5, fill=4); c = [(222, 176, 104), (240, 204, 140), (250, 226, 172), (255, 240, 204)]
    m.add(union(octa(5, y - .5, y + 1), octa(4, y, y + 2), octa(3, y, y + 3)), mat(c, light=.5, grain=.7), coarse=True)
    n = noise(5, 2); hp = octa(5, y, 9)
    for a, b, col in ((.93, 1, (84, 160, 52)), (.87, .93, (212, 66, 42)), (.81, .87, (240, 132, 36)), (.74, .81, (252, 214, 76))): m.paint(inter(hp, lambda X, Y, Z, a=a, b=b: (n > a) & (n <= b)), flat(col))
    for i, (x, z, h, k) in enumerate([(1.5, -1.5, 3, HERB), (-1, .5, 3, CARROT), (3.5, -2.5, 2, RED), (-3, -2.5, 2, HERB), (0, -3.5, 2, [(230, 180, 50), (252, 218, 90)]), (-3.5, 1, 2, RED), (3.5, 1.5, 2, HERB)]): chunk(m, x, z, y + h, 1, .5, 1, k[-3:], seed=i)
def bibimbap(m):
    y = bowl(m, mat(WHITE), r=6, h=5, c=DARK, fill=4); m.add(octa(5, y - .5, y + .5), mat(WHITE))
    secs = [([(214, 92, 16), (240, 124, 32), (252, 158, 66)], 1), ([(30, 84, 34), (50, 116, 44), (80, 150, 60)], 1), ([(228, 214, 160), (246, 238, 200), (255, 250, 226)], 1), ([(84, 44, 28), (116, 64, 40), (146, 88, 56)], 1), ([(150, 196, 92), (190, 222, 128), (224, 240, 176)], 1), ([(118, 86, 62), (156, 120, 90), (196, 164, 130)], 1)]
    for i, (c, h) in enumerate(secs): m.add(inter(octa(5.5, y - .5, y + h), wedge(0, 0, 9, 0, 16, i * 60 - 120, i * 60 - 60)), strands(c, bend=.4, ang=i * 60 - 90))
    m.add(union(octa(3, y, y + 2, cut=1.4), box((-3.5, y, -1), (0, y + 2, 1.5)), box((-1, y, -3.5), (1.5, y + 2, 0))), mat([(232, 228, 216), (252, 250, 242)], light=.4, grain=.2, size=2)); m.add(octa(1.5, y + 1.5, y + 3), mat([(238, 146, 20), (252, 184, 40), (255, 214, 92)], light=.9, grain=0))
    m.paint(box((-2.5, y + 1.5, -2.5), (-1.5, y + 2, -.5)), flat((190, 36, 26))); 
    for i, (x, z) in enumerate([(1.75, -2.25), (2.25, .75), (-.75, 2.25), (-2.25, 1.25)]): dots(m, [(x, z)], y + 2, (212, 170, 96) if i % 2 else (60, 50, 44), .5)
# ---------------------------------------------------------------- dips and sauces
def chip(m, x, y, z, deg=0, s=5, h=5, seed=1):
    """tortilla chip (triangle, point up) standing in the dip"""
    b = union(*[box((x - (s - i) / 2, y - 1 + i * h / s, z - .5), (x + (s - i) / 2, y - 1 + (i + 1) * h / s + .01, z + .5)) for i in range(s)])
    m.add(b, mat(CHIP, light=.4, grain=.7, size=2, seed=seed))
def guacamole(m):
    for x in (-3, 3):
        for z in (-3, 3): m.add(box((x - 1, 0, z - 1), (x + 1, 2, z + 1)), mat(STONE, light=0))
    m.add(union(octa(5, 1, 3), octa(6, 3, 5)), mat(STONE, light=.4, grain=.5, size=2), coarse=True); m.cut(octa(5, 4, 7), coarse=True); g = [(98, 136, 36), (128, 166, 50), (158, 192, 72), (190, 214, 106)]
    m.add(union(octa(5, 3.5, 5), octa(4, 5, 6, cx=0, cz=1)), mat(g, light=.5, grain=.7, size=2), coarse=True)
    for i, (x, z, h, c) in enumerate([(2.5, -2, 6, RED), (-.5, -1.5, 6, WHITE), (-3, 0, 6, RED), (.5, .5, 6, RED), (3.5, .5, 6, WHITE), (1, -3.5, 5, HERB)]): chunk(m, x, z, h, 1, .5, 1, c[-3:], seed=i)
    chunk(m, -2.5, -3.5, 5, 1, .5, 1, RED)
    o = lambda a, b, z0, z1: union(*[inter(ellipsoid((2, 8.5, 0), (a, b, 99)), box((-8, 0, z0), (8, 16, z1)))])
    m.add(o(2.6, 3.6, 2, 4), mat([(32, 66, 28), (48, 88, 36)], light=.4)); m.paint(o(2.1, 3.1, 1.5, 2.5), flat((226, 230, 130))); m.paint(o(2.4, 3.4, 1.5, 2.5), flat((150, 190, 66))); m.paint(o(1.9, 2.8, 1.5, 2.5), flat((232, 236, 150)))
    m.add(box((1, 6.5, 1.5), (3, 8.5, 2.5)), mat([(104, 58, 28), (140, 84, 44)], light=.6, grain=0)); chip(m, -2.5, 6, 2.5, 12)
def salsa(m):
    y = bowl(m, mat(RED, light=0, size=2), r=6, h=4, c=TERRA, fill=3, stripe=(240, 196, 96))
    m.add(octa(5, 2.5, 4), mat(RED[1:], light=0, grain=1, size=2), coarse=True); W = [(238, 226, 214), (255, 250, 244)]; L = RED[2:] + [(240, 104, 70)]
    for i, (x, z, c) in enumerate([(2.5, -2.5, L), (0, -3.5, W), (-2.5, -2.5, L), (1, -.5, L), (-1.5, 0, W), (3.5, .5, W), (-3.5, 1, L), (0, 2, HERB[1:]), (2.5, 2.5, L)]): chunk(m, x, z, 4, 1.5, .5 + .5 * (i % 2), 1.5, c, seed=i)
    dots(m, [(1, -2), (-1.5, -1.5), (2.5, -.5), (-3.5, -.5), (.5, .5)], 4, HERB[2]); chip(m, -2, 4, 3, s=6, h=6, seed=3); chip(m, 2.5, 4, 4, s=5, h=5, seed=6)
def marinara(m):
    c = [(96, 102, 116), (128, 134, 148), (160, 166, 180), (196, 202, 212)]
    m.add(octa(6, 0, 5), mat(c, light=.5, grain=.15, size=2), coarse=True); m.cut(octa(5, 4, 8), coarse=True); m.paint(octa(6, 4, 5), mat(c[2:], light=0, grain=0)); y = 4
    for k in (-1, 1): m.add(minus(box((min(k * 5.5, k * 7.5), 3, -1.5), (max(k * 5.5, k * 7.5), 4, 1.5)), box((min(k * 6, k * 6.75), 2, -.5), (max(k * 6, k * 6.75), 5, .5))), mat(c[:3], light=.3))
    m.paint(octa(5, y - 1, y), mat([(168, 26, 14), (196, 38, 20), (218, 60, 34)], light=0, size=3, grain=.9), coarse=True)
    for i, (x, z) in enumerate([(3.25, -2.5), (-1, -3.5), (3, 2.75), (-3.75, -.75), (.5, 3.5)]): m.add(superell((x, y, z), (1.1, .6, 1.1), 3), mat(RED[2:] + [(238, 100, 66)], light=0, seed=i))
    for x, z, a in [(1.4, .25, -25), (-1.5, -.25, 20)]:
        lf = ellipsoid((x, y + .5, z), (1.9, .55, 1.25)); m.add(turn(lf, a, at=(x, 0, z)), mat(HERB[1:3], light=0, size=2)); m.paint(turn(box((x - 1.5, y, z - .3), (x + 1.5, y + 2, z + .3)), a, at=(x, 0, z)), flat(HERB[3]))
    m.add(superell((0, y + 1, .25), (.9, .7, .9), 3), mat(HERB[1:], light=1)); m.add(tube([(-1.5, y, 2), (-5, 11, 4.5)], .75), mat(WOOD, light=.6, grain=.2), coarse=False)
def ranch(m):
    y = 4; m.add(union(octa(4, 0, 2), octa(5, 2, 5)), mat(WHITE, light=.4, grain=.1, size=2), coarse=True); m.cut(octa(4, 4, 7), coarse=True)
    cr = [(236, 226, 200), (250, 244, 224), (255, 253, 242)]; m.paint(octa(4, 3, 4), mat(cr, light=0, size=3), coarse=True); m.add(union(octa(3, 3.5, 4.5), octa(1.5, 4, 5, cx=1, cz=-1)), mat(cr, light=.4, size=3))
    dots(m, [(3.25, -2.25), (.75, -3.25), (-1.25, -3.75), (-3.75, -.75), (3.75, .75), (-2.75, -2.75)], 4, HERB[1], .5); dots(m, [(2.75, -.25), (-1.25, -1.75), (-1.75, -.25), (2.75, 1.25), (-.25, -2.25)], 4.5, HERB[1], .5); dots(m, [(.75, -1.25)], 5, HERB[2], .5)
    m.paint(box((-8, 1, -8), (8, 2, 8)), flat((92, 158, 196)))
    m.add(box((-3, 4, 1), (-1, 11, 2.5)), mat([(150, 190, 90), (178, 212, 116), (206, 230, 150)], light=.2, grain=0, fn=lambda X, Y, Z, k: np.where((np.floor(X * 2) % 2 == 0)[..., None], k * .9, k)))
    for i, (x, h, z, w) in enumerate([(-3, 11, 1.5, 1), (-1.75, 12, 2, 1), (-2.25, 11, .75, 1), (-1, 10.5, 1.25, 1)]): chunk(m, x, z, h, w, 1, w, HERB[i % 2:i % 2 + 3], seed=i)
    m.add(box((0, 4, 1.5), (1.5, 11.5, 3)), mat(CARROT, light=.3, size=2)); m.add(box((2, 4, .5), (3.5, 9.5, 2)), mat(CARROT, light=.3, size=2, seed=2))
def hummus_bowl(m):
    y = bowl(m, mat(CREAM), r=6, h=4, c=[(38, 98, 116), (52, 128, 146), (78, 158, 172), (124, 194, 202)], fill=3); h = [(206, 168, 110), (226, 194, 138), (240, 214, 164), (250, 230, 188)]
    m.add(minus(union(octa(5, 3, 4), octa(4.5, 3, 5)), minus(octa(3.5, 4.5, 6), octa(2, 4, 6))), mat(h, light=.4, grain=.3, size=2)); oil = [(196, 150, 20), (218, 176, 36), (236, 200, 70)]
    m.paint(minus(octa(3.5, 4, 4.5), octa(2, 3, 6)), mat(oil, light=0, size=2)); 
    for i, (x, z, k) in enumerate([(-1, -1, 5), (1, -.75, 5), (.25, 1.5, 5)]): m.add(superell((x * 1.2, k + .25, z * 1.2), (1.05, 1.05, 1.05), 3), mat([(190, 116, 40), (222, 156, 66), (244, 192, 104)], light=1, grain=0, seed=i))
    dots(m, [(3.75, -1.75), (2.25, -3.75), (-.75, -3.75), (-2.75, -3.75), (-3.75, -1.25), (4.25, .75), (-4.25, 1.25), (1.25, -4.25), (2.25, 3.75)], 5, (186, 52, 24), .5); dots(m, [(4, -.5), (.5, -4), (-4, .5)], 5, (206, 76, 34)); dots(m, [(-2, -4), (3.5, 2.5)], 5, HERB[2])
    pit = [(206, 150, 84), (230, 184, 118), (246, 212, 156)]
    for a, b, lx in ((-3.75, 3, 20), (-1, 4, 0)): m.add(turn(prism([(a - 2.5, 4), (a + 2.5, 4), (a + 2, 8), (a, 9.5), (a - 2, 8)], b - .5, b + .5), -lx, at=(a, 0, b)), mat(pit, light=.4, grain=.6, size=2))
# ---------------------------------------------------------------- small dishes
def edamame(m):
    g = palette("edamame", 6)[1:]
    def pod(a, b, tip, seed, dy=0):
        a, b = np.array(a, float), np.array(b, float); q = [a + (b - a) * t for t in (0, .5, 1)]; e = (b - a) / np.linalg.norm(b - a)
        m.add(tube([tuple(a - e * 3.2), tuple(a - e * 1.6), tuple(a), tuple(b), tuple(b + e * 1.8 + np.array((0, tip * .3, 0))), tuple(b + e * 3.2 + np.array((0, tip, 0)))], [.4, .9, 1.2, 1.2, .8, .4]), mat(g[:3], light=.6, grain=0), coarse=True)
        for i, v in enumerate(q): m.add(superell(tuple(v), (1.9, 1.9, 1.9), 2.6), mat(g, light=1.1, grain=0, seed=seed + i))
    pod((3.8, 2, -4), (-4, 2, -2.6), 2, 1); pod((4.2, 2, 2.6), (-3, 3.2, 4), 3, 5); pod((3, 5, -1.8), (-3.4, 5, 1.6), 2.5, 9)
def olive(m, x, y, z, k, seed=1, face="up"):
    c = [[(88, 104, 24), (122, 140, 38), (156, 172, 62), (190, 202, 100)], [(36, 26, 40), (56, 42, 60), (80, 62, 84), (116, 98, 120)]][k]
    m.add(superell((x, y, z), (1.5, 1.25, 1.5), 2.5), mat(c, light=1, grain=.2, seed=seed)); h = (214, 44, 32) if k == 0 else (20, 14, 22)
    m.paint(box((x - .5, y + .5, z - .5), (x + .5, y + 2, z + .5)) if face == "up" else box((x - .5, y - .5, z - 2), (x + .5, y + .5, z - .8)), flat(h))
def olive_bowl(m):
    y = bowl(m, mat([(110, 120, 40), (140, 150, 60)], light=0), r=6, h=4.5, c=WOOD, fill=4)
    sp = [(3.5, -1.5, 0, 0), (1, -3.5, 1, 0), (-2, -3.5, 0, 0), (-3.75, -.75, 1, 0), (3.5, 1.75, 1, 0), (-3.5, 2.25, 0, 0), (0, 3.5, 0, 0), (1.5, -.75, 0, 1), (-1.25, -1, 1, 1), (.25, 1.5, 0, 1)]
    for i, (x, z, k, up) in enumerate(sp): olive(m, x, y + .75 + up * 2, z, k, i, "up" if up or i % 2 else "front")
    herb(m, -3, .5, y + 2, 1)
def kimchi(m):
    y = bowl(m, mat(RED), r=6, h=4.5, c=DARK, fill=4); m.add(octa(5, 3.5, 4.5), mat(RED, light=0, size=2))
    c = [(150, 26, 10), (190, 44, 16), (220, 72, 28), (240, 116, 56)]; pale = np.array((250, 226, 178.)); mid = np.array((244, 172, 104.))
    for i, (x, z, yy, w, d, a) in enumerate([(3, -2.5, 4.5, 3.5, 2.5, 20), (-.5, -3.25, 4.5, 3.5, 2.5, -10), (-3.25, -1, 4.5, 2.5, 3.5, 10), (3.25, 1.5, 4.5, 2.5, 3.5, -15), (-2, 3, 4.5, 3.5, 2.5, 15), (1, 3, 4.5, 3, 2.5, -10), (1.25, -.5, 6, 3.5, 2.5, -20), (-1.5, .5, 6, 3, 3, 25), (0, .5, 7.5, 3, 2, 5)]):
        def rib(X, Y, Z, k, x=x, i=i, yy=yy): u = (X - x) * (1 if i % 2 else -1); return np.where((u > .9)[..., None], pale, np.where((u > .3)[..., None] & (noise(4) > .3)[..., None], mid, k))
        m.add(turn(box((x - w / 2, yy - .5, z - d / 2), (x + w / 2, yy + 1.5 if i != 8 else yy + 1, z + d / 2)), a, at=(x, 0, z)), mat(c, light=.6, grain=.7, size=2, seed=i, fn=rib))
    for x, z, h in [(2.5, -2.5, 6), (-.5, .5, 8.5), (-3.5, -1, 6), (1.5, -.5, 7.5)]: chunk(m, x, z, h, 1.5, .5, .5, HERB[1:]); 
def sauerkraut(m):
    y = bowl(m, mat(WOOD), r=6, h=4, c=WOOD, fill=3); c = [(190, 172, 98), (224, 210, 144), (240, 232, 180), (252, 248, 214)]
    m.add(union(octa(5, 2.5, 4), octa(4, 4, 5)), mat(c[:2], light=.3, size=2, grain=.6), coarse=True)
    for i, (x, z, yy, w, d) in enumerate([(2, -3.5, 4, 5, 1), (-2, -4, 4.5, 4, 1), (-3.5, -1, 5, 1, 5), (3.5, 0, 5, 1, 5), (0, -2, 5.5, 5, 1), (1, 0, 5.5, 1, 4), (-1.5, .5, 6, 1, 5), (0, 2, 6, 5, 1), (1.5, -1, 6, 4, 1), (2.5, 3, 5.5, 4, 1), (-2.5, 3.5, 5, 4, 1), (.5, .5, 6.5, 3, 1), (-3, 1.5, 5.5, 3, 1)]):
        m.add(box((x - w / 2, yy - 1, z - d / 2), (x + w / 2, yy, z + d / 2)), mat(c[1:], light=.6, grain=.5, size=2, seed=i))
    dots(m, [(1.75, -.75), (-1.25, 1.75), (3.25, .25), (-.75, -1.75)], 6, (96, 66, 34), .5)
    for i in range(3): m.add(box((-4 + i, 5, 1.5), (-3.5 + i, 7.5, 2)), mat(METAL[1:], light=.3))
    m.add(union(box((-4, 7.5, 1.5), (-1.5, 9, 2)), box((-3, 9, 1.5), (-2.5, 11, 2)), box((-3.25, 11, 1.25), (-2.25, 13.5, 2.25))), mat(METAL[1:], light=.3))
def pickled_ginger(m):
    m.add(box((-6, 0, -5), (6, 1, 5)), mat(DARK, light=0, size=2)); m.add(minus(box((-6, .5, -5), (6, 1.5, 5)), box((-5, 0, -4), (5, 3, 4))), mat(DARK[1:], light=.3, size=2)); c = [(226, 118, 116), (240, 154, 146), (250, 186, 174), (255, 218, 206)]
    m.add(octa(3, 1, 1.5, cx=1), mat(c, light=0, size=2))
    for i, (cx, cz, r, h, a0, a1) in enumerate([(1, 0, 4, 3, 215, 300), (1.5, -.3, 3.7, 3.5, 310, 400), (1, .3, 4, 4, 50, 130), (.5, 0, 3.7, 3.5, 140, 205), (1, -.2, 2.6, 4.5, 180, 290), (1.2, .2, 2.6, 5, 310, 500), (1, 0, 1.3, 5.5, 20, 330)]): m.add(inter(ring(cx, cz, r, r - .75, 1, h), wedge(cx, cz, 9, 0, 16, a0, a1)), mat(c, light=1.2, grain=.1, seed=i))
    m.add(union(octa(1.5, 1, 2, cx=-3.5, cz=-1.5), box((-4, 1, -2), (-3, 3, -1))), mat([(120, 160, 60), (152, 190, 84), (184, 214, 116)], light=.8, size=2))
def smoothie_bowl(m):
    p = [(150, 48, 126), (178, 70, 150), (204, 100, 176)]; y = bowl(m, mat(p, light=0, size=3, grain=.7), r=6, h=5, c=[(64, 38, 24), (88, 54, 34), (112, 72, 46), (136, 92, 62)], fill=4)
    m.paint(box((-8, 4.5, -8), (8, 5, 8)), flat((244, 236, 220)))
    for i, (x, z) in enumerate([(3.75, 2.75), (3.25, -.25), (2.75, -3.25)]):
        m.add(octa(1.25, y - .5, y + 1, cx=x, cz=z), mat([(206, 160, 72), (250, 230, 164)], light=1, grain=0)); dots(m, [(x, z)], y + 1, (200, 150, 70), .5)
    for i, (x, z) in enumerate([(1.25, 4.25), (1, 2.25), (.75, .25), (.5, -1.75), (.25, -3.75)]): m.add(superell((x, y + .5, z), (.8, 1, .8), 4), mat([(40, 52, 116), (62, 80, 158), (96, 118, 196)], light=1, grain=0)); dots(m, [(x, z)], y + 1.5, (34, 36, 84), .5)
    for i, (x, z) in enumerate([(-1.25, 3), (-1.5, 0), (-1.75, -3)]):
        m.add(prism([(x - 1.25, z + 1.1), (x + 1.25, z + 1.1), (x + 1.1, z), (x + .3, z - 1.3), (x - .3, z - 1.3), (x - 1.1, z)], y - .5, y + 1, "y"), mat([(196, 24, 32), (226, 48, 48)], light=1, grain=0)); dots(m, [(x, z + .25)], y + 1, (252, 176, 160), .5, 1); m.add(box((x - .5, y, z + 1), (x + .5, y + 1.5, z + 1.5)), flat(HERB[2]))
    gr = [(150, 92, 40), (190, 128, 62), (222, 168, 98)]
    for i, (x, z) in enumerate([(-3.5, 3), (-4.25, 1.75), (-3.5, .75), (-4.25, -.5), (-3.5, -1.75)]): chunk(m, x, z, y, 1, .5 + .5 * (i % 2), 1, gr, seed=i)
FOODS = {k.__name__: k for k in (alfredo, bibimbap, cereal, curry, edamame, fried_rice, guacamole, hummus_bowl, kimchi, marinara, olive_bowl, pho, pickled_ginger, ramen, ranch, salsa, sauerkraut, smoothie_bowl, soup, stew)}
