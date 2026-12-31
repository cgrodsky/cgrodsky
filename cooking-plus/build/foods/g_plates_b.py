"""Plates and snacks, second half: mozzarella sticks ... waffle."""
from ware import *
CRUMB = [(168, 96, 30), (198, 124, 44), (220, 150, 62), (236, 176, 88)]
CHEESE = [(232, 160, 36), (246, 188, 54), (255, 212, 88)]
LEAF = [(52, 112, 34), (82, 150, 46), (124, 188, 70)]
RED = [(150, 22, 20), (188, 34, 28), (216, 58, 42)]

def bits(m, spots, c, w=1.0, h=.5, d=None):
    """small blocks (x, y, z = lowest corner)"""
    m.add(scatter(lambda x, y, z: box((x, y, z), (x + w, y + h, z + (d or w))), spots), c if isinstance(c, Mat) else mat(c, light=0))

def mozzarella_sticks(m):
    y = plate(m); k = lambda s: mat([(176, 98, 28), (210, 134, 46), (234, 162, 66), (246, 190, 96)], light=.6, size=2, grain=.6, seed=s)
    white = mat([(240, 226, 184), (254, 248, 226)], light=.3, size=2)
    def stick(x, a, z0, z1, s, open_=False):
        m.add(rbox((x - 1.25, a, z0), (x + 1.25, a + 2.5, z1), .8), k(s))
        if open_: m.add(box((x - .75, a + .5, z0 - .5), (x + .75, a + 2, z0 + .5)), white)
    stick(-3.8, y, -.5, 5.5, 1, True); stick(-.8, y, -3.5, 5, 2); stick(2.2, y, -2, 5, 3); stick(-2.3, y + 2.5, 0, 5.3, 4); stick(.7, y + 2.5, -2, 4.8, 5, True)
    m.add(rbox((-5, y, -5.8), (-2.6, y + 2.5, -3.6), .8), k(6)); m.add(box((-4.5, y + .5, -4), (-3.1, y + 2, -3)), white); m.add(box((-4.3, y + .5, -3.5), (-3.3, y + 1.5, -.5)), white)   # one pulled apart
    m.add(box((.4, y + 2, -3), (1, y + 3.5, -2.5)), white)
    m.add(octa(1.8, y, y + 2.5, cx=4.2, cz=-3.8), mat(WHITE, light=.3, grain=.2)); m.paint(octa(1.3, y + 2, y + 2.5, cx=4.2, cz=-3.8), mat(RED, light=0))

def muffin(m):
    top = palette("muffin", 6, (2, 2, 28, 14), near=(206, 140, 70)); cup = [(196, 142, 88), (222, 172, 116)]
    pl = lambda X, Y, Z, k: np.where(((np.floor(np.where(np.abs(Z) > np.abs(X), X, Z)) % 2) == 0)[..., None], np.array((160, 104, 58.)), k)
    m.add(octa(3.2, 0, 5, r1=4), mat(cup, light=.3, grain=0, fn=pl))
    m.add(union(octa(5, 5, 7), octa(4.6, 7, 8), octa(3.6, 8, 9), octa(2.2, 9, 10)), mat(top, light=.9, grain=.35, size=2), coarse=True)
    for p in ((1, 8, -4), (-2, 8, -4), (3, 6, -5), (-3, 6, -5), (0, 6, -5), (-5, 7, -1), (-5, 6, 2), (0, 9, -1), (2, 9, -2), (-2, 9, 1), (4, 7, 0), (-4, 8, -1), (2, 8, 3)): m.paint(box(p, (p[0] + 1, p[1] + 1, p[2] + 1)), flat((74, 38, 20)))

def nachos_supreme(m):
    y = plate(m); c = [(228, 156, 42), (244, 182, 60), (252, 202, 84), (255, 218, 112)]; k = lambda s: mat(c, light=.3, size=2, grain=.5, seed=s); rim = mat([(200, 124, 28), (218, 142, 38)], light=0, size=2)
    def tri_up(cx, cz, a, w, h, yaw=0, roll=0, s=1):                                    # corn chip standing in the pile, darker rim
        t = lambda e: (lambda X, Y, Z: (np.abs(X) <= (w / 2) * (1 - Y / h) - e) & (Y > e) & (Y < h) & (np.abs(Z) < .5)); T = lambda f: move(turn(turn(f, roll, "z"), yaw), cx, a, cz)
        m.add(T(t(0)), rim); m.paint(T(t(.6)), k(s))
    tri_up(0, 3.6, y + 1, 9, 8, s=1); tri_up(3.6, 2.4, y, 7, 7, 0, -14, 2); tri_up(-3.6, 2.4, y, 7, 7, 0, 14, 3)
    m.add(union(octa(4.5, y, y + 1, cz=-.5), octa(4, y + 1, y + 2), octa(3, y + 2, y + 3)), k(5), coarse=True)
    def flat_chip(t, a, s): q = np.array(t, float); g = q.mean(0); m.add(prism(t, a, a + 1, "y"), rim); m.paint(prism([tuple(g + (p - g) * .72) for p in q], a + .5, a + 1, "y"), k(s))
    flat_chip([(6.5, .5), (1, -1), (5, -6)], y + .5, 6); flat_chip([(-6.5, .5), (-1, -1), (-5, -6)], y + .5, 7); flat_chip([(3, -2), (-3, -2), (0, -6.8)], y + 1, 8)
    m.add(union(box((-3.5, y + 2, -2.5), (3.5, y + 3, 2)), box((-2.5, y + 3, -2), (2.5, y + 4, 2)), box((1, y + 1.5, -4), (2, y + 2.5, -2.5)), box((-3, y + 1.5, -3.5), (-2, y + 2.5, -2.5))), mat([(246, 150, 26), (255, 176, 40)], light=.3, size=2))
    bits(m, [(-2, y + 4, .5), (1.5, y + 4, .5), (2, y + 3, -2.5), (-1, y + 3, -2.5), (-3.5, y + 3, -.5)], RED, 1, .5); bits(m, [(-3, y + 3, -2.5), (.3, y + 3, -2.5), (2.5, y + 3, 0)], [(60, 30, 16), (92, 50, 28)], 1, .5, 1)
    m.add(octa(1.5, y + 4, y + 5, cz=-.5), mat(WHITE[2:], light=0)); m.add(octa(.8, y + 5, y + 5.5, cz=-.5), flat(WHITE[3]))
    for x, z in ((3.6, -2), (-3.4, -3), (0, -4)): m.add(octa(1, y + 1.5, y + 2.5, cx=x, cz=z), flat((62, 132, 38))); m.paint(octa(.5, y + 1.5, y + 2.5, cx=x, cz=z), flat((206, 226, 150)))

def omelette(m):
    y = plate(m); c = palette("omelette", 6, near=(248, 206, 70)); D = lambda r, a, b, z=2.5, rz=None: inter(cyl(0, z, r, a, b, rz=rz), box((-8, 0, -8), (8, 16, z + 1)))
    m.add(D(6, y, y + 1, 3, 7), mat(c, light=0, size=2)); m.add(D(5.5, y + 1, y + 2, 3, 6), mat([(214, 150, 40), (236, 180, 60)], light=0))
    n = noise(5, 2); m.paint(box((-8, y + 1, -8), (8, y + 2, 2)), mat([(1, 1, 1)], fn=lambda X, Y, Z, k: np.where((n > .72)[..., None], (74, 140, 44), np.where((n > .32)[..., None], (206, 50, 36), (238, 190, 80)))))
    m.add(union(D(5.6, y + 2, y + 3, 3, 5.4), D(5, y + 3, y + 4, 3, 4.6), box((-5, y, 3), (5, y + 3, 4))), mat(c, light=.6, size=2, grain=.4), coarse=True)
    m.paint(inter(box((-8, y + 2, -8), (8, 16, 8)), lambda X, Y, Z: noise(3, 2) > .86), flat((232, 158, 44)))
    bits(m, [(-1, y + 4, .5), (0, y + 4, 0), (.5, y + 4, 1), (-.5, y + 4.5, .5)], LEAF, 1, .5)

def onion_rings(m):
    c = palette("onion_rings", 6, near=(226, 140, 44)); k = lambda s: mat(c, light=.8, grain=.4, size=2, seed=s)
    def r(x, z, a, s): m.add(union(ring(x, z, 3.5, 2.2, a, a + 1.5), ring(x, z, 3.2, 1.7, a, a + 2)), k(s))
    r(3.5, -1.5, 0, 1); r(-3.5, -1, 0, 2); r(.2, -2.6, 2, 3)
    st = lambda R, r_, z0, z1: (lambda X, Y, Z: ((X + .5) ** 2 + (Y - 4) ** 2 <= R * R) & ((X + .5) ** 2 + (Y - 4) ** 2 >= r_ * r_) & (Z > z0) & (Z < z1))
    m.add(st(4, 2.3, 2.5, 4.5), k(5))

def pad_thai(m):
    y = plate(m); a, b, d = (np.array(v, float) for v in ((192, 120, 52), (228, 170, 90), (244, 200, 126)))
    def strands(X, Y, Z, k):
        q = np.floor((np.sqrt((X - 1) ** 2 + Z ** 2) + np.floor(np.arctan2(Z, X - 1) * 2) * .7) * 2) % 3; return np.where((q == 0)[..., None], a, np.where((q == 1)[..., None], b, d))
    m.add(union(octa(5, y, y + 1, cx=.6), octa(4.3, y + 1, y + 2, cx=.6), octa(3, y + 2, y + 3, cx=.6)), mat([(1, 1, 1)], fn=strands))
    for i, p in enumerate((arc((1.4, y + 1.4, -1), 4, -120, 0, 4), arc((0, y + 1.6, 0), 4, 60, 200, 4))): m.add(tube(p, .5), mat([b, d], light=0, size=2, seed=i))
    S = ["  OOWOO  ", " OWOOWOO ", "OWO   OWO", "OO     OO", "OW     RR", " O    RRR"]                          # two curled shrimps standing in the noodles, tail red
    for x, z, yy, rows in ((.9, -3, y + 1.5, S), (-2.4, -1.4, y + 2, [q[::-1] for q in S])):
        m.add(art(rows, (x, yy, z), axis="z", thick=1.5), flat((244, 130, 84))); m.paint(art(rows, (x, yy, z), axis="z", thick=1.5, chars="W"), flat((255, 204, 172))); m.paint(art(rows, (x, yy, z), axis="z", thick=1.5, chars="R"), flat((204, 54, 36)))
    bits(m, [(3.4, y + 3, 1), (0, y + 3, 1.6), (4, y + 2, -1.5), (-1, y + 3, .8), (0, y + 1, -4.6), (2, y + 3, .4)], LEAF, 1, .5)
    bits(m, [(1.2, y + 3, 1.4), (-1.2, y + 3, 1.8), (-3, y + 2, 1), (4.4, y + 1, -2.8)], [(176, 116, 56), (206, 152, 84)], 1, .5); bits(m, [(2.4, y + 3, 1.8), (-2.6, y + 2, 2.8)], [(250, 246, 226)], 2, .5, .5)
    half = lambda r: (lambda X, Y, Z: ((X - 3.6) ** 2 + (Y - y) ** 2 <= r * r) & (Y > y) & (np.abs(Z + 5) < .6)); m.add(half(2.2), mat([(66, 140, 34), (96, 172, 48)], light=0)); m.paint(half(1.6), flat((206, 230, 120))); m.paint(inter(half(1.6), box((3.5, y, -9), (4, 9, 9))), flat((240, 248, 196)))
    for x in (-5.5, -6.5): m.add(box((x, y + .5, -7.5), (x + .5, y + 1, 7)), mat([(150, 82, 34), (176, 104, 48)], light=0, size=2)); m.paint(box((x, y, -8), (x + .5, y + 1, -5.5)), flat((226, 178, 96)))   # chopsticks

def pancakes(m):
    y = plate(m); side = [(226, 170, 96), (240, 196, 124)]; top = [(190, 112, 40), (212, 136, 54)]
    for i in range(4):
        dx, dz = ((0, 0), (.5, 0), (0, .5), (0, 0))[i]; a = y + 2 * i; m.add(octa(4.7, a, a + 1.5, cx=dx, cz=dz), mat(side, light=0, size=4, grain=.5)); m.add(octa(4.7, a + 1.5, a + 2, cx=dx, cz=dz), mat(top, light=0, size=4)); m.paint(octa(5, a, a + .5, cx=dx, cz=dz), mat(top, light=0, size=4))
    h = y + 8; sy = mat([(160, 74, 14), (188, 96, 22), (212, 122, 36)], light=0, size=2, grain=.6); m.paint(octa(4, h - .5, h), sy)
    for x, z, d, w in ((2, -5.5, 4, 1), (-1, -5.5, 6, 1), (-3, -5.5, 2.5, 1), (-5.5, -2, 5, 1), (-5.5, 1, 3, 1), (3.7, 0, 4, 1.4)): m.add(box((x + .3 * (x < -5), h - d, z + .3 * (z < -5)), (x + w, h, z + 1)), sy); m.paint(box((min(x, x + (3 if x < -5 else 0)), h - .5, z), (x + (3 if x < -5 else 1), h, z + (1 if x < -5 else 3))), sy)
    m.add(rbox((-1.5, h, -1.5), (1.5, h + 1.5, 1.5), .3), mat([(246, 216, 110), (254, 236, 160)], light=.4, grain=.2))

def panna_cotta(m):
    y = plate(m); w = [(226, 210, 184), (242, 230, 208), (252, 246, 232)]; r = [(150, 14, 34), (186, 24, 44), (214, 52, 66)]
    m.paint(octa(4.8, y - .5, y), mat(r, light=0, size=2, grain=.5)); m.add(union(octa(4, y, y + 2), octa(3.5, y + 2, y + 4.5), octa(3, y + 4.5, y + 6)), mat(w, light=.4, grain=.2, size=2))
    h = y + 6; s = mat(r, light=.3, size=2); m.add(octa(3, h, h + .5), s)
    for x, d in ((-1.5, 2.5), (1.5, 4)): m.add(box((x - .5, h - d, -3.5 if d < 3 else -4), (x + .5, h + .5, -2.5)), s)
    m.add(box((-4, h - 3, 0), (-2.5, h + .5, 1)), s)
    m.add(ellipsoid((.8, h + 1.4, 0), (1.3, 1.3, 1.3)), mat([(170, 20, 50), (214, 44, 74), (236, 90, 110)], light=.6)); m.add(ellipsoid((-1.2, h + 1.2, .6), (1, 1, 1)), mat([(40, 40, 96), (66, 72, 150)], light=.6))
    m.add(union(box((-1.5, h + .5, -1.5), (0, h + 1, -.5)), box((-.5, h + .5, -2), (.5, h + 1, -1))), mat(LEAF, light=0))

def pavlova(m):
    y = plate(m); w = [(226, 212, 190), (243, 234, 216), (253, 249, 240)]
    m.add(union(octa(5, y, y + 1), octa(5.5, y + 1, y + 3), octa(5, y + 3, y + 4)), mat(w, light=.5, grain=.3, size=2), coarse=True)
    for i in range(8):                                                                    # piped waves round the edge
        a = math.radians(i * 45); m.add(ellipsoid((5 * math.cos(a), y + 3.4, 5 * math.sin(a)), (1.5, 1.6, 1.5)), mat(w, light=.7, grain=.2), coarse=True)
    m.add(union(octa(4, y + 4, y + 5), octa(2.5, y + 5, y + 6)), flat((255, 253, 248)), coarse=True); h = y + 5
    def straw(x, yy, z): m.add(union(box((x - 1, yy, z - 1), (x + 1, yy + 1.5, z + 1)), box((x - .5, yy + 1.5, z - .5), (x + .5, yy + 2, z + .5))), mat([(186, 22, 30), (220, 40, 44), (240, 84, 76)], light=.5))
    for p in ((2.5, h, -2), (-2, h, -2.6), (0, h + 1, .6), (-2.8, h, 1.6)): straw(*p)
    bl = mat([(38, 46, 110), (62, 78, 160), (100, 118, 196)], light=.7)
    for x, yy, z in ((.4, h, -3), (3, h, .6), (-3.2, h, -.4), (1, h, 2.8), (-1.4, h + 1, -.7)): m.add(rbox((x - .8, yy, z - .8), (x + .8, yy + 1.5, z + .8), .3), bl)
    bits(m, [(1.3, h + 1, -.8), (-.8, h + 1, 2), (-1, h, -4)], LEAF, 1.5, .5, 1)

def tri(z0, z1, w0, w1): return lambda X, Y, Z: (Z > z0) & (Z < z1) & (np.abs(X) <= w0 + (w1 - w0) * (Z - z0) / (z1 - z0))

def lay(f, a, b): return lambda X, Y, Z: f(X, Y, Z) & (Y > a) & (Y < b)

def pie_slice(m):
    y = plate(m); c = [(186, 112, 44), (210, 140, 64), (228, 168, 90), (242, 194, 120)]; T = lambda e=0: [(6 - e * 2, -2), (-3.5, -4.5 + e), (-3.5, 4.5 - e)]; f = lambda a, b, e=0: prism(T(e), a, b, "y")
    m.add(f(y, y + 1), mat(c[:3], light=0, size=2)); m.add(f(y + 1, y + 4), mat([(146, 16, 26), (184, 30, 34), (220, 62, 52)], light=.2, size=2, grain=1))
    lat = lambda X, Y, Z: ((np.floor(X + 20) % 3 == 0) | (np.floor(Z + 20.5) % 3 == 0)); m.paint(f(y + 3.5, y + 4), flat((170, 26, 32)))
    m.add(inter(f(y + 4, y + 5), lat), mat(c[1:], light=0, size=2, grain=.5))
    m.add(box((-5, y, -4.5), (-3.5, y + 4, 4.5)), mat(c, light=.5, size=2)); m.add(box((-5.5, y + 4, -5), (-3, y + 5, 5)), mat(c[1:], light=0, size=2)); m.add(scatter(lambda z: box((-5.5, y + 5, z), (-3, y + 5.5, z + 1)), [(z,) for z in (-5, -3, -1, 1, 3)]), mat(c[2:], light=0))
    ch = mat([(170, 18, 28), (206, 36, 40), (232, 80, 72)], light=.7)
    m.add(rbox((3.6, y, -5.6), (5.4, y + 1.5, -3.8), .4), ch)

def pizza_slice(m):
    ch = palette("pizza_slice", 5, (8, 8, 22, 22), near=(248, 210, 100)); cr = palette("pizza_slice", 5, (10, 1, 28, 8), near=(220, 150, 80)); f = tri(-7, 4, .6, 5.5)
    m.add(lay(f, 0, 1), mat(cr[:4], light=0, size=2), coarse=True); m.add(lay(f, 1, 2), mat(ch, light=0, size=2, grain=.5), coarse=True); m.paint(inter(lay(f, 1, 2), box((-8, 0, 3), (8, 9, 4))), flat((196, 52, 28)))
    m.add(union(rbox((-6, 0, 4), (6, 3, 7), 1), box((-5, 0, 4), (5, 3, 7))), mat(cr, light=.6, size=2, grain=.5), coarse=True)
    for x, z in ((-2, 1.5), (1.8, .5), (0, -3)): m.add(octa(1.5, 2, 2.5, cx=x, cz=z), mat([(176, 34, 24), (204, 52, 36), (222, 82, 58)], light=0, size=2))
    bits(m, [(-.5, 2, 2), (-1, 2, -1), (3, 2, 2.5), (.5, 2, -1.5), (-3.5, 2, 2.5)], [(70, 134, 46), (98, 164, 62)], 1, .5)
    for x, z, d in ((3, -2.5, 0), (-2, -4, 0)): m.add(box((x - .5, d, z), (x + .5, 2, z + 1)), mat(ch, light=.3))

def potato_skins(m):
    y = plate(m); sk = [(110, 66, 32), (140, 88, 46), (168, 110, 60), (190, 134, 80)]
    for i, (x, z) in enumerate(((4.3, .5), (0, -.5), (-4.3, .5))):
        o = lambda r, a, b, l: octa(r, a, b, rz=l, cx=x, cz=z, cut=1.3)
        m.add(union(o(1.3, y, y + 1, 3.4), o(2, y + 1, y + 2.5, 4.8)), mat(sk, light=.6, size=2, grain=.4, seed=i)); m.paint(o(2, y + 2, y + 2.5, 4.8), mat([(236, 200, 128), (250, 222, 158)], light=0, size=2))
        m.add(o(1.5, y + 2.5, y + 3, 3.8), mat(CHEESE, light=0, size=2, grain=.7)); e = x + (1.6 if i % 2 else -2.4); m.add(box((e, y + 1, z - 2), (e + .8, y + 3, z - 1)), mat(CHEESE, light=0))
        m.add(octa(1, y + 3, y + 4, cx=x, cz=z), mat(WHITE[2:], light=0)); m.add(box((x - .5, y + 4, z - .5), (x + .5, y + 4.5, z + .5)), flat((86, 160, 50)))
        bits(m, [(x - 1, y + 3, z - 2.3), (x + .2, y + 3, z + 1.8), (x + .1, y + 3, z - 3.3)], [(140, 34, 26), (184, 62, 44)], 1, .5); bits(m, [(x + .5, y + 3, z - 1.8), (x - 1, y + 3, z + 1.6), (x - .5, y + 3, z + 3)], LEAF, .5, .5)

def prosciutto(m):
    y = board(m, 14, 11); W = (253, 234, 222); c = [(178, 52, 58), (204, 78, 78), (226, 114, 108)]
    for i, (z, s) in enumerate(((3.6, 0), (1.2, 1.5))):                                             # two ruffled slices, standing on their edge
        f = lambda e, z=z, s=s: (lambda X, Y, Z: (np.abs(Z - z - np.round(np.sin((X + s) * 1.55) * .9 * 2) / 2) < .8) & (np.abs(X) < 5.5 - i * .5) & (Y > y) & (Y < y + 3 - e))
        m.add(f(0), mat([(244, 214, 200), W], light=0, size=2)); m.paint(f(.5), mat(c, light=.5, size=2, grain=.7, seed=i))
    for i, (x, h, a) in enumerate(((3.6, 0, 14), (-.2, .5, 0), (-3.9, 0, -12))):                   # thin flat slices in front, fat along one side
        el = lambda r, l, dx=0, x=x, a=a: move(turn(octa(r, 0, 16, rz=l, cx=dx), a), x, 0, -2.7)
        lv = lambda f, h=h: (lambda X, Y, Z: f(X, Y, Z) & (Y > y + h) & (Y < y + h + .5))
        m.add(lv(el(2.3, 2.7)), flat(W)); m.paint(lv(inter(el(2.3, 2.7), el(2.3, 2.6, -.8))), mat(c, light=0, size=2, grain=.8, seed=i + 4))
        m.paint(lv(turn(box((x - .4, 0, -4.5), (x, 9, -1.4)), a, at=(x, 0, -2.7))), flat((240, 196, 184)))

def rice_cake(m):
    """two round discs of puffed rice, the upper one shifted a little"""
    hi = [(240, 228, 200), (252, 246, 228)]
    for x, a, z, s in ((.5, 0, 0, 1), (-.5, 3, .5, 3)):
        m.add(octa(5, a, a + 2.5, cx=x, cz=z), mat(hi, light=0, size=2, grain=1, seed=s))
        m.add(lambda X, Y, Z: octa(4.5, a, a + 3, cx=x, cz=z)(X, Y, Z) & ((np.floor(X) + np.floor(Z)) % 2 == 0), flat((255, 252, 240))); m.paint(lambda X, Y, Z: (Y > a) & (noise(s + 7, 2) > .95), flat((222, 180, 112)))
    m.add(octa(4, 2.5, 3), flat((168, 134, 86)))
def salami_slices(m):
    y = board(m, 14, 11); c = [(166, 40, 38), (190, 58, 50), (208, 80, 66)]; case = [(96, 26, 26), (124, 38, 34)]; F = flat((250, 216, 200))
    rd = lambda r: (lambda X, Y, Z: ((Y - y - 2.75) ** 2 + (Z - 2.6) ** 2 <= r * r) & (X > -2.5) & (X < 6.5))                        # the rest of the sausage
    m.add(inter(rd(2.75), box((-2.5, y, -8), (6, 16, 8))), mat(case + [(150, 58, 50)], light=.8, size=2)); e = box((-2.5, y, -8), (-2, 16, 8)); m.paint(inter(rd(2.3), e), mat(c, light=0))
    m.paint(scatter(lambda a, b, w=.5: box((-2.5, y + a, 2.6 + b), (-2, y + a + w, 2.6 + b + .5)), [(4, -1), (3, .5, 1), (3, -1.5), (2, -.5), (1.5, 1), (1, -1), (4, .5), (2, -2)]), F)
    m.add(box((6, y + 2, 1.9), (7, y + 3.5, 3.4)), mat([(214, 190, 150), (236, 216, 180)], light=0))
    dots = [(-1.5, -.5), (-1, 1), (0, -1.5), (.5, .5), (1, -1), (-.5, 0), (1.5, 0), (-1, -1.5), (.5, 1.5), (-1.5, .5)]
    for i, (x, z, h) in enumerate(((4.5, -3, 0), (-1.5, -3, 0), (1.5, -2.6, .5), (-4.5, -2.6, .5))):
        m.add(octa(2.4, y + h, y + h + .5, cx=x, cz=z), mat(case, light=0)); m.paint(octa(1.9, y + h, y + h + .5, cx=x, cz=z), mat(c, light=0, size=2, seed=i))
        q = [(a, b) if i % 2 else (b, -a - .5) for a, b in dots]; m.paint(scatter(lambda a, b: box((x + a, y + h, z + b), (x + a + .5, y + h + .5, z + b + .5)), q), F); m.paint(box((x - .5, y + h, z), (x + .5, y + h + .5, z + .5)), F)

def samosa(m):
    c = palette("samosa", 6, (6, 6, 26, 26))
    def f(X, Y, Z):
        y = np.floor(Y / 2) * 2 + 1; w = 6.6 * (1 - Y / 11.5) + .3; e = w - np.abs(X); d = np.minimum(4.6 * (1 - y / 12) + .3, .9 + np.floor(np.maximum(e, 0)) * 1.0); return (Y < 11) & (e >= 0) & (np.abs(Z) <= np.floor(d * 2) / 2)
    cut = lambda X, Y: -1 - (11 - Y) * .2
    m.add(f, mat(c[1:], light=.5, size=2, grain=.15, fn=lambda X, Y, Z, k: np.where((X < cut(X, Y))[..., None], k * .92, k * 1.03))); m.paint(lambda X, Y, Z: np.abs(X - cut(X, Y)) < .3, mat(c[:2], light=0))
    m.paint(minus(f, lambda X, Y, Z: (np.abs(X) < 6.6 * (1 - Y / 11.5) - .6)), mat(c[1:4], light=.2, size=2))

def shawarma(m):
    br = [(204, 150, 88), (226, 178, 116), (240, 202, 148), (248, 220, 174)]; pa = [(214, 212, 206), (238, 237, 232), (252, 251, 248)]
    char = lambda X, Y, Z, k: np.where((noise(6, 2) > .84)[..., None], np.array((162, 100, 50.)), k)
    m.add(octa(2.6, 0, 11, r1=3.9), mat(br, light=.3, size=2, grain=.5, fn=char)); m.cut(octa(3, 10, 12)); m.cut(lambda X, Y, Z: (Y > 9.5 + np.floor((X + 4) / 2) * .5))
    lay_ = lambda X, Y, Z: (np.abs(X - (Y - 9) * .45 + 1) < .3) & (Z < 0); m.paint(lay_, flat((176, 116, 62)))                                      # where the bread overlaps
    zig = lambda X, Y, Z: Y < 5.5 + np.abs((np.floor((X - Z) * 1) % 4) - 2) * .5; m.add(inter(octa(3.1, 0, 7.5, r1=3.9), zig), mat(pa, light=.4, grain=.3, size=2)); m.paint(inter(octa(4.2, 0, 9), zig, lambda X, Y, Z: (np.floor(Y * 1) % 3 == 1)), flat((206, 52, 44)))
    meat = [(92, 48, 24), (128, 70, 36), (160, 94, 52), (190, 122, 74)]; m.add(octa(3.2, 8, 10.5), mat(meat, light=0, size=2))
    for i, (x, z, h, a) in enumerate(((1.6, -1.6, 12.5, 15), (-.6, -2, 12, -20), (.6, .6, 13.5, 40), (-1.8, .4, 12.5, 80), (2, 1.4, 13, 70))): m.add(move(turn(box((-1.2, 9, -.6), (1.2, h, .6)), a), x, 0, z), mat(meat, light=.5, size=2, grain=.9, seed=i))
    m.add(union(box((-3.5, 9.5, -2.5), (-2, 12, -1)), box((2.5, 9.5, -1), (3.5, 12.5, .5)), box((-1, 10, 1.5), (.5, 13, 2.5)), box((0, 10, -3.2), (1, 11.5, -2.5))), mat(LEAF, light=.4, size=2)); bits(m, [(-2.8, 11, -.8), (1, 11.5, -3), (0, 12, -1)], RED, 1.5, 1, 1.5)
    m.add(union(box((-1.6, 12, -2.6), (-.4, 12.5, -.6)), box((-1.6, 11, -3), (-1, 12.5, -2)), box((.4, 13.5, 0), (1.4, 14, 1)), box((1, 12.5, -2), (2, 13, 0))), mat(WHITE[2:], light=0))

def sushi(m):
    nori = [(20, 34, 28), (30, 48, 38), (44, 64, 50)]; rice = [(226, 224, 214), (246, 245, 238), (255, 255, 252)]
    for x, z, s in ((3, -2, 1), (-3, 2.2, 2)):
        m.add(octa(3.5, 0, 6, cx=x, cz=z), mat(nori, light=.5, size=2, grain=.5, seed=s), coarse=False); m.paint(octa(3, 5.5, 6, cx=x, cz=z), mat(rice, light=0, size=1, grain=.8, seed=s)); m.add(octa(3, 6, 6.5, cx=x, cz=z), mat(rice, light=0, grain=.8, seed=s))
        m.paint(box((x - .5, 6, z - 1), (x + 1.5, 6.5, z + 1)), mat([(236, 110, 76), (250, 148, 112)], light=0)); m.paint(box((x - 1.5, 6, z - 1), (x - .5, 6.5, z + 1)), mat([(80, 150, 44), (120, 184, 70)], light=0)); m.paint(box((x - .5, 6, z - .5), (x, 6.5, z + .5)), flat((246, 204, 80)))

def taco(m):
    c = palette("taco", 5, (12, 8, 28, 24), near=(236, 184, 72)); D = lambda r, z0, z1, y0=0: lambda X, Y, Z: (X ** 2 + Y ** 2 * .8 <= r * r) & (Z > z0) & (Z < z1) & (Y > y0)
    m.add(D(5.6, -1, 2, 1), mat([(74, 38, 20), (104, 58, 32), (132, 80, 46)], light=.2, size=2, grain=.9), coarse=True)
    n = noise(4, 2); m.add(minus(D(6.9, -1, 2, 3), lambda X, Y, Z: (n < .35) & (X ** 2 + Y ** 2 * .8 > 38)), mat([(1, 1, 1)], fn=lambda X, Y, Z, k: np.where((n > .84)[..., None], (250, 200, 70), np.where((n > .68)[..., None], (206, 44, 34), np.where((n > .5)[..., None], (128, 192, 72), (82, 152, 48))))))
    rim = lambda X, Y, Z, k: np.where((X ** 2 + Y ** 2 * .8 > 29)[..., None], np.minimum(k * 1.1, 255), np.where((noise(9, 1) > .93)[..., None], k * .84, k))
    m.add(union(D(6.2, -2, -1), D(6.5, 2, 3), inter(D(5, -1, 2), box((-8, 0, -8), (8, 1, 8)))), mat(c, light=.5, size=2, grain=.4, fn=rim), coarse=True); m.cut(union(box((-9, 0, -9), (-5.5, 1, 9)), box((5.5, 0, -9), (9, 1, 9))))

def tiramisu(m):
    y = plate(m); cr = [(236, 218, 180), (248, 236, 206), (254, 246, 226)]; sp = [(140, 86, 44), (170, 112, 62), (196, 140, 84)]; co = [(64, 36, 22), (82, 48, 30), (102, 64, 42)]
    B = lambda a, b, e=0: box((-4 - e, a, -3 - e), (4 + e, b, 3 + e))
    m.add(B(y, y + 2), mat(sp, light=0, size=2, grain=.9)); m.add(B(y + 2, y + 3.5), mat(cr, light=0, size=2)); m.add(B(y + 3.5, y + 5.5), mat(sp, light=0, size=2, grain=.9, seed=2)); m.add(B(y + 5.5, y + 7), mat(cr, light=0, size=2)); m.add(B(y + 7, y + 7.5), mat(co, light=0, size=2, grain=.8))
    h = y + 7.5; m.add(union(octa(1.5, h, h + 1), octa(1, h + 1, h + 2)), mat(cr[1:], light=.4)); m.add(box((-.5, h + 2, -.5), (.5, h + 2.5, 1)), flat((58, 30, 18)))

def toast_butter(m):
    y = plate(m); inn = [(226, 164, 90), (240, 188, 116), (248, 206, 140)]; cr = [(134, 74, 28), (160, 92, 38), (184, 112, 52)]
    s = lambda e, lo, hi, dx=0, dz=0: move(union(box((-4.5 + e, lo, -5 + e), (4.5 - e, hi, 4)), octa(5.5 - e, lo, hi, cz=2.5, rz=2.5 - e, cut=1.7)), dx, 0, dz)
    m.add(s(0, y, y + 2, 0, .2), mat(cr, light=.3, size=2)); m.paint(s(1, y + 1.5, y + 2, 0, .2), mat(inn, light=0, size=2, grain=.6)); m.paint(s(1.6, y + 1.5, y + 2, 0, .2), mat([(214, 148, 74), (232, 172, 98)], light=0, size=2, grain=.6))
    h = y + 2; bu = mat([(246, 206, 70), (252, 222, 100)], light=0, size=2); m.add(union(octa(2.7, h, h + .5), box((-3.5, h, -1.5), (-1, h + .5, 0)), box((.5, h, -3.5), (1.5, h + .5, -1))), bu)
    m.add(turn(box((-1.6, h, -1.4), (1.6, h + 2, 1.4)), 0), mat([(250, 226, 120), (255, 240, 164)], light=.5, grain=.2))

def trail_mix(m):
    y = bowl(m, mat([(104, 62, 32), (140, 88, 48)], size=2, light=0), r=5.5, h=4.5, c=CREAM, fill=3.5) + .5; dk = flat((104, 62, 32))
    al = [(150, 86, 42), (180, 110, 58), (204, 138, 82)]; rai = [(48, 24, 40), (78, 42, 58)]; cas = [(232, 204, 154), (248, 228, 186)]
    m.add(octa(4.5, y - .5, y), dk); m.add(octa(3.5, y, y + 1), dk)
    B = lambda x, h, z, w, d, c_, t=1: m.add(box((x - w / 2, y + h, z - d / 2), (x + w / 2, y + h + t, z + d / 2)), mat(c_, light=.5, grain=.4))
    def almond(x, z, h, a): B(x, h, z, *((3, 1) if a else (1, 3)), al); B(x, h, z, 2, 2, al)
    def candy(x, z, h, c): m.add(box((x - 1, y + h, z - 1), (x + 1, y + h + 1, z + 1)), mat(ramp(c, .8, 1.35, 4), light=.6, grain=.1))
    def cashew(x, z, h): B(x, h, z, 3, 1, cas); B(x - 1, h, z - .5, 1, 2, cas); B(x + 1, h, z - .5, 1, 2, cas)
    almond(2.5, -2.5, 1, 1); almond(-3, 1, 1, 0); almond(-.5, 3, 1, 1); almond(-3, -3.5, 0, 1); almond(4, 2, 0, 0); almond(.5, .5, 2, 1)
    R, BL, Y, G, O = (220, 44, 38), (44, 116, 214), (250, 200, 44), (66, 168, 58), (244, 132, 32)
    for x, z, h, c in ((0, -4, 0, R), (-1.5, -1.5, 1, BL), (2, 2, 1, Y), (4, -1, 0, G), (-4, -1, 0, O), (-2.5, 3, 1, R), (2.5, 4, 0, BL), (-1, 1, 2, Y)): candy(x, z, h, c)
    cashew(.5, -2, 1)
    for x, z, h in ((2.75, 0, 1), (-1.5, -4, 0), (2.5, -4, 0), (.5, 4.5, 0)): B(x, h, z, 1.5, 1, rai)

def truffle_chocolate(m):
    y = plate(m); st = lambda x, z: lambda X, Y, Z, k: np.where(((np.floor(np.where(np.abs(Z - z) > np.abs(X - x), X, Z) * 2) % 2) == 0)[..., None], k * .78, k)
    dark = [(56, 28, 16), (76, 40, 24), (100, 56, 34), (130, 82, 54)]; co = [(116, 70, 40), (140, 90, 54), (166, 112, 72), (184, 132, 90)]; wh = [(226, 206, 168), (244, 230, 200), (254, 246, 226)]
    for x, z, c, s in ((3, -2.7, dark, 1), (-3, -2.7, co, 2), (3, 3, wh, 3), (-3, 3, dark, 4)):                      # in little golden paper cups
        m.add(octa(2.5, y, y + 1.5, cx=x, cz=z), mat([(222, 174, 66), (240, 198, 92)], light=0, grain=0, fn=st(x, z))); q = lambda r, a, b: octa(r, y + a, y + b, cx=x, cz=z)
        m.add(union(q(2.5, 2, 3.5), q(2.2, 1.5, 4.5), q(1.5, 4.5, 5)), mat(c, light=.7, grain=.9 if s == 2 else .25, size=2 if s != 2 else 1, seed=s))
    zz = lambda X, Y, Z: (np.floor(X * 2 + Z * 2) % 4 == 0); m.paint(inter(box((.4, y + 3.5, -6), (6, 16, 0)), zz), flat((252, 242, 222))); m.paint(inter(box((.4, y + 3.5, .4), (6, 16, 6)), zz), flat((110, 62, 38)))
    m.paint(inter(box((-6, y + 2.5, .4), (0, 16, 6)), lambda X, Y, Z: noise(12, 1) > .74), flat((226, 174, 108)))

def waffle(m):
    c = palette("waffle", 6, near=(222, 140, 56)); pit = lambda X, Y, Z: ((X + 5.5) % 2.5 > 1) & ((Z + 5.5) % 2.5 > 1)
    m.add(box((-5.5, 0, -5.5), (5.5, 1.5, 5.5)), mat([(150, 78, 24), (172, 94, 32)], light=0, size=2)); m.add(minus(box((-5.5, .5, -5.5), (5.5, 2.5, 5.5)), pit), mat(c[1:], light=.7, size=2, grain=.3)); m.paint(box((-6, 0, -6), (6, .5, 6)), mat(c[:3], light=0, size=2))
    sy = mat([(132, 58, 12), (166, 80, 18)], light=0, size=2); m.add(inter(pit, union(box((-3.5, 1, -3.5), (3.5, 2, 3.5)))), sy); m.paint(inter(octa(3, 2, 2.5), lambda X, Y, Z: noise(2, 2) > .35), sy)
    m.add(union(box((.5, 0, -6), (1.5, 2.5, -5.5)), box((-6, 1, -1), (-5.5, 2.5, 0)), box((.5, 2, -6), (1.5, 2.5, -3)), box((-6, 2, -1), (-3, 2.5, 0))), sy)
    m.add(rbox((-1.5, 2.5, -1.5), (1.5, 4, 1.5), .3), mat([(248, 218, 112), (255, 238, 162)], light=.5, grain=.2))

FOODS = {f.__name__: f for f in (mozzarella_sticks, muffin, nachos_supreme, omelette, onion_rings, pad_thai, pancakes, panna_cotta, pavlova, pie_slice, pizza_slice, potato_skins, prosciutto, rice_cake,
    salami_slices, samosa, shawarma, sushi, taco, tiramisu, toast_butter, trail_mix, truffle_chocolate, waffle)}
