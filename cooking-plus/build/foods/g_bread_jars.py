"""Breads, cheeses and the jars and bottles of the pantry."""
from ware import *

# ---------------------------------------------------------------- helpers of this group
BREAD = [(142, 78, 32), (176, 104, 46), (204, 134, 64), (224, 162, 88), (240, 190, 118)]
CRUMB = [(222, 188, 132), (238, 210, 158), (248, 226, 180)]
CREAMY = [(226, 208, 164), (240, 226, 188), (250, 240, 210)]
RED = [(120, 14, 18), (168, 24, 26), (206, 42, 36), (232, 82, 66)]
CORK = [(128, 84, 46), (164, 114, 66), (194, 146, 92)]
PAPER = [(226, 206, 166), (242, 228, 194)]
def soft(c, light=.9, grain=.3, size=2, **k): return mat(c, light=light, grain=grain, size=size, **k)
def calm(c, grain=.25, size=2, **k): return mat(c, light=0, grain=grain, size=size, **k)
def C(s): return lambda X, Y, Z: s(np.floor(X) + .5, np.floor(Y) + .5, np.floor(Z) + .5)      # the body in whole px
def inset(s, d=.5): return inter(*[move(s, *v) for v in ((d, 0, 0), (-d, 0, 0), (0, d, 0), (0, -d, 0), (0, 0, d), (0, 0, -d))])
def below(y): return box((-9, -1, -9), (9, y, 9))
def above(y): return box((-9, y, -9), (9, 17, 9))
def spots(share, seed, size=1): return lambda X, Y, Z: noise(seed, size) > 1 - share
def lathe(*p, cut=1.45): return union(*[octa(a, y0, y1, r1=b, cut=cut) for y0, y1, a, b in p])
def pic(m, rows, x, y, cols, z=0):
    """little picture on the front (all the way in to z), x = middle, y = foot; cols = {letter: colour}"""
    w = max(len(r) for r in rows) / 2
    for ch, c in cols.items(): m.paint(art(rows, (x - w / 2, y, -8), axis="z", thick=8 + z, chars=ch), flat(c))
def vessel(m, outer, content, fill, tint=GLASS, shine=None):
    """glass of the shape `outer`, filled up to `fill`, with a light streak on the viewer's left"""
    m.add(inter(inset(outer), below(fill)), content); m.glass(outer, tint)
    if shine: m.glass_paint(box((shine[0], shine[1], -8), (shine[0] + .5, shine[2], 0)), (255, 255, 255, 130))
def band(m, outer, y0, y1, c=PAPER, back=8, edge=None):
    """paper label that goes round the front of the vessel"""
    m.add(inter(minus(outer, inset(outer)), box((-8, y0, -8), (8, y1, back))), calm(c, grain=.2))
    if edge: [m.paint(inter(outer, box((-8, a, -8), (8, a + .5, back))), flat(edge)) for a in (y0, y1 - .5)]

# ---------------------------------------------------------------- breads
def bagel(m):
    p = palette("bagel", 6)[1:]
    m.add(C(torus((0, 2, 0), 4.35, 2.35, .92)), soft(p, light=.9)); m.cut(below(0)); m.paint(cyl(0, 0, 3, 0, 3), calm(p[:2]))
    m.paint(inter(above(2.5), torus((0, 2, 0), 4.3, 2.8), spots(.07, 5)), flat((252, 226, 170)))
def brioche(m):
    p = [(150, 78, 26), (186, 104, 36), (214, 134, 52), (234, 164, 76), (248, 196, 112)]
    def flutes(X, Y, Z, k):
        a = np.degrees(np.arctan2(np.floor(Z) + .5, np.floor(X) + .5)) % 36; return np.where((a < 13)[..., None], k * (.84, .76, .66), k)
    m.add(C(cyl(0, 0, 3.6, 0, 5, r1=5.8)), soft(p[1:4], grain=.15, fn=flutes)); m.add(C(cyl(0, 0, 4.6, 5, 6)), calm(p[2:]))
    m.paint(cyl(0, 0, 4, 5, 6.1), flat(p[0])); m.add(C(superell((0, 7.5, 0), (3.4, 3.4, 3.4), 2.3)), soft(p[1:], light=1))
    m.paint(box((0, 10, -2), (2, 11.5, 0)), flat((255, 230, 170)))
def challah(m):
    """a long loaf; on top the plait: strands that cross left over right in turn, with poppy seeds"""
    p = [(150, 80, 30), (190, 114, 46), (218, 146, 68), (238, 176, 96)]; dark = (142, 74, 28)
    m.add(C(superell((0, 1.5, 0), (7.6, 2.6, 3.6), 3.2)), calm(p[:2]))
    for i in range(7):
        x = -6 + i * 2; s = 1 if i % 2 else -1; w = 3.6 - .5 * (abs(x) > 5)
        for half in (0, 1):                                                                       # each strand: an arm from the side up to the middle, one px further along the higher it is
            for k in range(int(w)):
                z = s * (k + .5) if half == 0 else -s * (k + .5); top = 6 - (k > 1) - (k > 2) - (abs(x) > 5) - (0 if half == 0 else 1); xx = x + (k if half == 0 else 1 + k) * (.5)
                m.add(box((np.floor(xx) - .5, 2, z - .5), (np.floor(xx) + 1.5, top, z + .5)), flat(p[3 - (half == 1) - (k > 1)] if (k + half) % 2 == 0 else p[2]))
                m.paint(box((np.floor(xx) + 1, 2, z - .5), (np.floor(xx) + 1.5, top, z + .5)), flat(dark))
    m.cut(minus(above(0), C(superell((0, 1.5, 0), (7.9, 5, 3.9), 3)))); m.paint(inter(above(3.4), spots(.05, 31)), flat((60, 44, 36)))
def ciabatta(m):
    p = [(170, 112, 60), (200, 144, 84), (222, 174, 114), (238, 204, 152)]; fl = [(236, 214, 178), (250, 238, 214)]
    m.add(C(union(rbox((-5, 0, -4), (7, 4, 4), 1.6), rbox((-5, 0, -3), (6, 5, 3), 1.5))), soft(p, light=.8))
    m.paint(inter(above(4), spots(.6, 8, 4)), calm(fl)); m.paint(inter(box((-9, 2, -9), (9, 4, 9)), spots(.25, 3, 4)), calm(fl))
    m.cut(box((-9, -1, -9), (-3, 9, 9))); inside = box((-3, .5, -3.5), (-2.5, 4.5, 3.5)); hole = flat((186, 140, 84)); m.paint(inside, calm(CRUMB))
    for y, z, a, b in ((2, -2, .5, .8), (3.2, .3, .6, .9), (1.4, .6, .5, .9), (2.6, 2.4, .7, .6), (3.6, -1.6, .4, .6), (1, -1, .3, .4)): m.paint(inter(inside, ellipsoid((-3, y, z), (1, a, b))), hole)
    m.add(C(rbox((-7.6, 0, -4), (-4, 1, 4), .4)), calm(p[1:3])); m.paint(box((-7.5, .5, -3.5), (-4.5, 1, 3.5)), calm(CRUMB))
    for x, z, a, b in ((-6.6, -2.4, .5, .6), (-5.4, -1.2, .6, .8), (-6.7, .3, .5, .8), (-5.2, 1.3, .5, .5), (-6.3, 2.5, .8, .5), (-5, 3, .3, .4)): m.paint(cyl(x, z, a, .5, 1, rz=b), hole)
def cinnamon_roll(m):
    p = palette("cinnamon_roll", 5, near=(214, 140, 70)); ice = [(238, 216, 196), (250, 236, 222), (255, 248, 240)]
    m.add(C(cyl(0, 0, 6, 0, 5)), soft(p, light=.8)); m.add(C(cyl(0, 0, 4.4, 5, 6)), calm(p)); m.add(C(cyl(0, 0, 2.3, 6, 7)), calm(p))
    def swirl(X, Y, Z):
        r = np.sqrt((X + .1) ** 2 + (Z + .1) ** 2); a = (np.arctan2(Z, X) / (2 * math.pi)) % 1; return ((r / 2.05 - a) % 1) < .62
    skin = union(minus(cyl(0, 0, 9, 4.5, 5), cyl(0, 0, 4, 0, 9)), minus(cyl(0, 0, 9, 5.5, 6), cyl(0, 0, 2, 0, 9)), above(6.5))
    m.paint(union(above(5), box((-9, 4.5, -9), (9, 5, 9))), calm([(140, 72, 30), (160, 86, 38)])); m.paint(inter(swirl, above(4.5)), calm(ice))
    def drips(X, Y, Z):
        a = np.degrees(np.arctan2(Z, X)) % 360; low = np.full(X.shape, 4.0)
        for c, w, y in ((292, 9, 1.5), (262, 8, 2.5), (238, 8, 1), (205, 9, 2.5), (170, 10, 1.5), (130, 11, 2), (90, 9, 1), (50, 10, 2.5), (15, 9, 1.5), (325, 8, 2.5)): low = np.where(np.abs((a - c + 180) % 360 - 180) < w, y, low)
        return (Y > low) & (np.sqrt(X * X + Z * Z) > 4.6)
    m.paint(drips, calm(ice))
def corn_bread(m):
    plate(m); g = [(222, 168, 54), (236, 186, 72), (246, 206, 94), (252, 222, 122)]
    m.add(C(box((-4, 1, -4), (4, 6, 4))), calm(g)); m.paint(inter(box((-4, 1, -4), (4, 5, 4)), spots(.06, 21)), flat((204, 146, 42)))
    m.paint(box((-4, 5, -4), (4, 6, 4)), calm([(170, 98, 34), (194, 120, 44), (214, 142, 58)], grain=.7)); m.paint(box((-4, 4.5, -4), (4, 5, 4)), calm([(214, 150, 54), (226, 166, 66)]))
    m.paint(union(ellipsoid((.2, 6, -.4), (2.9, 1, 2.6)), box((.5, 3, -4), (1.5, 6, -1)), box((-1.5, 4, -4), (-.5, 6, -1)), box((-4, 3, -.5), (-1, 6, .5))), calm([(250, 220, 112), (255, 234, 144)]))
    m.add(box((-1.5, 6, -1.5), (1.5, 7, 1.5)), calm([(255, 238, 160), (255, 247, 190)]))
def croissant(m):
    p = [(134, 66, 22)] + palette("croissant", 6)[1:]
    for i in sorted(range(9), key=lambda i: -abs(i - 4)):                   # from the horns to the fat middle, each roll over the last
        t = (i - 4) / 4; a = math.radians(90 + 112 * t); x, z = 5 * math.cos(a), 3.7 * math.sin(a) - .5; r = 1.25 + 1.65 * (1 - abs(t) ** 1.4); h = r * .93; at = (x, 0, z); d = 90 - math.degrees(a)
        b = C(inter(turn(superell((x, h * .92, z), (1.35 if i != 4 else 2.1, h, r), 2.8), d, at=at), above(0))); m.add(b, soft(p, light=1.1, grain=.25))
        for s in ((-1,) if t > 0 else (1,) if t < 0 else (-1, 1)):
            u = s * (1.6 if i == 4 else 1.2); m.paint(inter(b, turn(box((x + u - .45, 0, z - 5), (x + u + .45, 9, z + 5)), d, at=at)), soft(p[:3], light=1))
def english_muffin(m):
    pale = [(224, 196, 146), (240, 218, 174), (250, 234, 200)]; top = [(186, 118, 54), (206, 140, 70), (222, 164, 94)]
    x, z = 2.7, 2.9; o = lambda r, a, b: C(cyl(x, z, r, a, b)); m.add(o(4.6, 0, 5), calm(pale)); m.add(o(4.1, 5, 6), calm(top)); m.paint(union(box((-9, 0, -9), (9, 1, 9)), box((-9, 4.5, -9), (9, 5, 9))), calm(top)); m.paint(box((-9, 2.5, -9), (9, 3, 9)), flat((198, 160, 106))); m.paint(inter(above(5), spots(.08, 4)), flat((250, 230, 180)))
    x, z = -3, -3; h = o(4.6, 0, 3); m.add(h, calm(pale)); m.paint(inter(h, below(1)), calm(top)); f = inter(cyl(x, z, 4.2, 2.5, 3)); m.paint(inter(h, above(2.5)), calm(top[2:])); m.paint(f, calm(pale[1:]))
    m.paint(inter(f, spots(.2, 11, 2)), flat((226, 184, 116))); m.paint(inter(f, spots(.14, 19)), flat((192, 142, 78))); m.add(box((-4, 3, -4), (-1.5, 4, -1.5)), calm([(252, 220, 110), (255, 236, 150)])); m.paint(cyl(-3.4, -3.4, 2.2, 2.5, 3), calm([(250, 214, 110), (253, 226, 140)]))
def focaccia(m):
    p = [(180, 108, 40), (208, 138, 56), (228, 166, 78), (242, 192, 106)]
    m.add(C(rbox((-7, 0, -5), (7, 3, 5), 1)), calm(p[1:])); m.paint(box((-9, 0, -9), (9, .5, 9)), calm(p[:2])); m.paint(box((-9, .5, -9), (9, 2, 9)), calm(CRUMB)); m.paint(inter(box((-9, .5, -9), (9, 2, 9)), spots(.09, 5)), flat((206, 164, 104)))
    pit = [(4.5, 2.5), (1, 3), (-3.5, 2.5), (2.5, -.5), (-1.5, .5), (-5, -.5), (5, -3), (.5, -3), (-3.5, -3)]
    for i, (x, z) in enumerate(pit):
        x, z = round(x), round(z); b = lambda k, y0, y1: box((x - k, y0, z - k), (x + k, y1, z + k)); m.paint(b(1.5, 2, 3), flat(p[1]))
        if i in (0, 4, 8): m.add(b(1, 2, 3.5), calm([(196, 38, 28), (218, 54, 38)])); m.paint(inter(b(1, 3, 3.5), box((x, 0, -9), (x + .5, 9, z - .5))), flat((255, 150, 110)))
        elif i in (2, 3, 6): m.add(b(1, 2, 3.5), calm([(54, 44, 58), (74, 62, 80)])); m.cut(b(.5, 3, 4)); m.paint(b(.5, 2, 3), flat((26, 20, 30)))
        else: m.cut(b(1, 2.5, 4)); m.paint(b(1, 2, 2.5), flat((214, 164, 52)))
    for x, z, a in ((2.2, 1.5, 30), (-1, 2.8, -40), (-5.4, 1.4, 70), (0, -1.4, 20), (-1.4, -3.2, 80), (3, -3.4, -50), (5.6, -.6, 80)): m.add(turn(box((x - 1.2, 3, z - .25), (x + 1.2, 3.5, z + .25)), a, at=(x, 0, z)), calm([(50, 96, 40), (80, 132, 56)], size=1))
    m.paint(inter(box((-7, 2.5, -5), (7, 3, 5)), spots(.05, 77)), flat((255, 250, 236)))
def garlic_bread(m):
    cr = palette("garlic_bread", 5, near=(196, 130, 50)); bt = [(240, 212, 120), (247, 224, 140), (252, 236, 166)]
    for x, z, seed in ((-1, 3.4, 3), (1, -3.2, 13)):
        m.add(C(superell((x, 1.5, z), (6.1, 4.5, 3.1), 2.6)), soft(cr, light=.5)); m.cut(union(below(0), above(3)))
        f = lambda k, y0, y1: superell((x, 3, z), (6.1 - k, 9, 3.1 - k), 2.6); g = inter(f(.7, 0, 0), box((-9, 2.5, -9), (9, 3, 9)))
        m.paint(inter(f(0, 0, 0), box((-9, 2.5, -9), (9, 3, 9))), calm(cr[:2])); m.paint(g, calm(bt))
        for s, c in ((.12, (86, 142, 46)), (.06, (56, 106, 34)), (.05, (255, 252, 230))): m.paint(inter(g, spots(s, seed)), flat(c)); seed += 1
def naan(m):
    p = [(212, 164, 98), (230, 190, 126), (242, 210, 152), (250, 226, 178)]
    tear = lambda k, y0, y1: union(cyl(2, .3, 5.4 - k, y0, y1), cyl(-1.6, 0, 4 - k, y0, y1), cyl(-4.6, -.4, 2.6 - k, y0, y1))
    m.add(C(tear(0, 0, 1)), calm(p[:2])); m.add(tear(.7, 1, 1.5), calm(p[1:3])); sp = ((4, 2, 1.8), (1, -2.4, 1.7), (.2, 2.3, 1.4), (-3, -.4, 1.6))
    for x, z, r in sp: m.add(cyl(x, z, r, 1.5, 2), calm(p[2:]))
    for x, z, a, b in ((4.2, 2.1, 1.2, .9), (1, -2.4, .9, 1.1), (-3, -.4, 1, .7), (4.9, -1.8, .9, .7), (-5.6, -.8, .7, .5), (.3, 2.6, .7, .6), (-1, 1.2, .5, .4)): m.paint(cyl(x, z, a + .5, 1, 4, rz=b + .5), flat((222, 166, 96))); m.paint(cyl(x, z, a - .1, 1, 4, rz=b - .1), flat((150, 92, 44)))
    m.paint(inter(above(1), box((-6, 0, -4), (6, 9, 4)), spots(.035, 9)), flat((78, 132, 48)))
def pita(m):
    p = [(206, 164, 106), (228, 192, 134), (242, 214, 162), (250, 230, 188)]; br = (196, 140, 78)
    for i, (x, z) in enumerate(((1, 1), (.5, 0))): m.add(C(cyl(x, z, 6, 2 * i, 2 * i + 1)), calm(p[:2])); m.add(C(cyl(x, z, 5.6, 2 * i + 1, 2 * i + 2)), calm(p[1:]))
    m.paint(inter(box((-9, 3.5, -9), (9, 4, 9)), spots(.12, 25, 4)), flat(br))
    for lo, hi, y, c in ((0, 1, 4, p[2]), (0, 1, 5, p[1]), (0, 1, 6, p[3])):                          # half a pita on top, its straight cut side with the open pocket to the front
        r = 5 if y == 5 else 4.6; m.add(C(inter(cyl(0, -1.5, r, y, y + 1), box((-9, 0, -1.5), (9, 9, 9)))), calm([c, shade(c, 1.03)]))
    m.cut(box((-3.5, 5, -2), (3.5, 6, 0))); m.paint(box((-4, 5, -2), (4, 6, .5)), flat((150, 98, 52))); m.paint(inter(box((-9, 6.5, -9), (9, 7, 9)), spots(.14, 23, 4)), flat(br))
def pretzel(m):
    p = palette("pretzel", 6)[1:]; top = [(192, 116, 48), (208, 132, 58), (224, 152, 76)]
    rows = ["...####..####...", "..############..", ".###...##...###.", ".##....##....##.", ".##....##....##.", ".##....##....##.", ".##...####...##.", ".###.##..##.###.", "..####....####..", "..####....####..", "..############..", "...##########..."]
    over = ["................", "................", "................", "................", "................", ".......oo.......", "......oooo......", ".....oo..oo.....", "....oo....oo....", "...oo......oo...", "..oo........oo..", "..o..........o.."]
    at = (-8, 0, -6); m.add(art(rows, at, thick=1.5, px=1), calm(p[1:3])); m.add(art(rows, at, thick=1, px=1), calm(p[:2])); m.paint(inter(art(rows, at, thick=9, px=1), box((-9, 1, -9), (9, 1.5, 9))), calm(top[:2]))
    m.add(art(over, (-8, 1, -6), thick=1.5, px=1), calm(p[1:3])); m.paint(above(2), calm(top[1:]))
    m.paint(inter(above(1), spots(.07, 43)), flat((255, 250, 240)))
def sourdough_boule(m):
    p = [(112, 60, 28), (144, 84, 40), (172, 106, 52), (196, 130, 70), (212, 150, 90)]; fl = [(222, 192, 150), (238, 218, 188)]
    m.add(C(inter(superell((0, .5, 0), (6.2, 6.3, 6.2), 2.7), above(0))), soft(p, light=1)); near = lambda k: union(box((-k, 0, -9), (k, 9, 9)), box((-9, 0, -k), (9, 9, k)))
    m.paint(minus(inter(above(3), spots(.34, 12, 4)), near(2)), calm(fl))
    arms = lambda w, l: inter(above(3.5), union(box((-w, 0, -l), (w, 9, l)), box((-l, 0, -w), (l, 9, w)))); m.paint(arms(1.5, 5.5), flat(p[0])); m.paint(arms(1, 5), calm([(236, 192, 126), (248, 218, 162)]))
# ---------------------------------------------------------------- cheeses and butter
def blue_cheese(m):
    p = [(226, 215, 184), (240, 232, 208), (249, 244, 226)]
    m.add(C(prism([(7, -5), (-7.4, -5), (-7.4, -4), (7, 5)], 0, 6, "y")), calm(p)); m.paint(box((6, 0, -9), (9, 9, 9)), calm([(190, 170, 132), (210, 192, 156)]))
    blue = lambda X, Y, Z: ((noise(17, 2) > .86) | (np.abs(np.sin(X * .75 + Y * .8 + 1.2 * np.sin(Z * .8 + Y)) + .55 * np.sin(Z * 1.1 - Y * .7 + X * .4)) < .2)) & (X < 5.5)
    drops = union(*[ellipsoid((x, y, z), (a, b, 1.6)) for x, y, z, a, b in ((2.5, 2, -5, 1.6, .8), (.5, 4, -5, 1.2, .9), (-1.5, 1.5, -5, .8, 1.2), (-2.6, 3.6, -5, 1.2, .6), (3.6, 4.6, -5, .8, .8), (-4.6, 2.2, -5, .8, .9))])
    m.paint(union(C(blue), drops), calm([(58, 88, 116), (84, 118, 140), (112, 146, 152)], grain=1, size=1))
def brie_wheel(m):
    w = [(222, 216, 200), (238, 234, 222), (250, 248, 240)]; inn = [(240, 212, 126), (248, 224, 146), (252, 234, 170)]
    m.add(C(minus(cyl(0, 0, 6.6, 0, 4), box((-9, -1, -9), (0, 9, 0)))), calm(w, grain=.35)); m.paint(cyl(0, 0, 5.7, .5, 3.5), calm(inn))
    m.add(C(box((-3, 0, -1), (-1, 1, 0))), calm(inn[1:])); m.add(box((-1, 0, -4), (0, 1, -1)), calm(inn[1:])); m.add(box((-3, 0, -2.5), (-1, .5, -1)), calm(inn[1:]))
    m.paint(inter(above(3.5), spots(.1, 61, 4)), flat((228, 220, 202))); m.paint(minus(box((-9, 3.5, -9), (9, 4, 9)), cyl(0, 0, 5.6, 0, 9)), flat((255, 253, 247)))
def butter_block(m):
    y = 1; dish = [(176, 196, 214), (206, 220, 232), (232, 240, 246)]
    m.add(C(rbox((-7, 0, -4), (7, 1, 4), .5)), calm(dish)); m.add(minus(box((-7.5, .5, -4.5), (7.5, 1.5, 4.5)), box((-6.5, 0, -3.5), (6.5, 2, 3.5))), calm(dish[1:]))
    for x in (-7.5, 7): 
        for z in (-4.5, 4): m.cut(box((x, 0, z), (x + .5, 2, z + .5)))
    b = palette("butter", 6, near=(246, 224, 120)); m.add(C(box((-2, y, -2), (6, 6, 2))), soft([(232, 192, 76), (244, 212, 100), (252, 228, 124)], light=.4, grain=.15))
    m.paint(box((-9, 5.5, -9), (9, 6, 9)), calm([(255, 240, 158), (255, 247, 184)])); m.paint(box((-9, 1.5, -2), (6, 6, -1.5)), calm([(250, 224, 116), (253, 234, 138)])); m.paint(union(box((-2, 5.5, -2), (6, 6, -1.5)), box((-2, 5.5, -2), (-1.5, 6, 2))), flat((255, 252, 214)))
    for x in (0, 2, 4): m.paint(box((x, 1.5, -2), (x + .5, 6, -1.5)), flat((238, 202, 92)))
    m.add(box((-5.5, 1, -2), (-2.5, 2, 2)), calm([(246, 216, 104), (252, 230, 130)])); m.paint(box((-5.5, 1.5, -2), (-2.5, 2, 2)), calm([(255, 240, 158), (255, 247, 184)]))
def cheese_wheel(m):
    p = palette("cheese_wheel", 6); inn = [(238, 178, 62), (246, 196, 84), (252, 214, 110)]
    cutw = box((-9, -1, -9), (-0, 9, 0)); m.add(C(minus(cyl(0, 0, 6.6, 0, 7), cutw)), soft(p[1:5], light=.7)); m.paint(cyl(0, 0, 5.6, .5, 6), calm(inn)); m.paint(box((-9, 6, -9), (9, 7, 9)), calm([(250, 206, 76), (255, 218, 98)]))
    m.paint(minus(box((-9, 6.5, -9), (9, 7, 9)), cyl(0, 0, 5.7, 0, 9)), flat((255, 232, 134)))
    for c in ((-3, 4.2, 0), (-1.2, 1.8, 0), (-4.8, 1.7, 0), (0, 4, -2.2), (0, 2, -4.4), (0, 1.2, -1.4)): m.paint(ellipsoid(c, (.9, .9, .9)), flat((206, 134, 34))); m.paint(ellipsoid((c[0], c[1] + .3, c[2]), (.55, .5, .55)), flat((178, 106, 26)))
def mozzarella_ball(m):
    y = board(m, 14, 12); w = [(214, 212, 200), (234, 232, 222), (247, 246, 239), (255, 255, 251)]; g = [(36, 100, 36), (62, 138, 48), (104, 176, 70)]
    m.add(C(superell((1.5, y + 3, 1.5), (4.1, 3.4, 4.1), 2.3)), soft(w, light=1, grain=.2))
    m.add(C(cyl(-4, -.5, 2.2, y, y + 1)), calm([(188, 34, 26), (212, 50, 36)])); m.paint(cyl(-4, -.5, 1.6, y + .5, y + 1), calm([(232, 92, 66), (240, 116, 84)]))
    m.add(C(cyl(-2, -3, 2.6, y, y + 1)), calm(w[1:])); m.paint(cyl(-2, -3, 2, y + .5, y + 1), flat(w[3]))
    m.add(superell((4, y + .5, -4), (2.6, .7, 1.4), 1.6), calm(g[1:])); m.paint(box((2, y, -4), (6, y + 1.5, -3.5)), flat(g[0]))
    t = y + 6; m.add(box((1.5, t, .5), (4.5, t + .5, 2.5)), calm(g[1:])); m.add(box((-1.5, t, 0), (1.5, t + .5, 2)), calm(g[:2])); m.add(box((.5, t, 1), (2.5, t + 1, 3)), calm(g[1:])); m.paint(box((3, 4.5, -8), (4, 5.5, 0)), flat((255, 255, 255)))
# ---------------------------------------------------------------- jars and bottles
def bbq_sauce(m):
    o = C(lathe((0, 8, 3, 3), (8, 9, 2.1, 2.1), (9, 11, 1.1, 1.1))); m.add(o, soft([(54, 20, 14), (78, 30, 18), (104, 44, 24), (134, 62, 34)], light=.4)); m.paint(box((2, 1, -8), (2.5, 8, -1)), flat((168, 92, 56)))
    m.add(C(octa(1.1, 11, 12, cut=2)), flat((40, 34, 34))); band(m, o, 1.5, 7, PAPER, 8, edge=(170, 60, 30))
    pic(m, [".....b.", "....bb.", ".rrr...", "rrhrr..", "rhrrr..", "rrrrr..", ".rrr...", ".......", "kkkkkkk"], 0, 2, {"r": (156, 62, 26), "h": (222, 132, 74), "b": (240, 226, 196), "k": (50, 40, 38)}, z=-1)
def honey_jar(m):
    o = C(lathe((0, 7, 4, 4), (7, 8, 3, 3))); am = [(206, 118, 14), (228, 146, 24), (244, 174, 42), (252, 198, 76)]; vessel(m, o, soft(am, light=.6), 7, shine=(2.5, 5.5, 7))
    m.add(C(minus(octa(4, 8, 9), octa(3, 0, 10))), calm([(210, 156, 44), (234, 186, 74)])); m.add(C(octa(3, 7, 8)), calm(am[2:]))
    m.add(C(tube([(-.5, 9, .5), (-3.5, 14.5, .5)], .7)), calm(WOOD[1:])); m.add(C(box((-1, 8, -1), (1, 10, 1))), calm(WOOD[2:])); m.paint(union(box((-1, 9, -1), (1, 9.5, 1)), box((-1, 8, -1), (1, 8.5, 1))), flat((250, 184, 54)))
    m.add(box((2, 5.5, -4.5), (3, 9.5, -2)), calm(am[2:])); band(m, o, 1, 5.5, [(248, 232, 190), (255, 244, 214)], -3)
    pic(m, ["..www..", ".wwww..", "..www..", ".ykyky.", "kykykyk", ".ykyky."], 0, 1.75, {"w": (170, 206, 226), "y": (246, 184, 36), "k": (60, 38, 24)}, z=-1)
def jam_jar(m):
    p = palette("strawberry_jam", 6)[0:5]; o = C(lathe((0, 7, 4, 4), (7, 8, 3, 3))); vessel(m, o, soft([(120, 8, 22), (158, 16, 32), (190, 30, 44), (214, 56, 64)], light=.5), 7.5, shine=(3, 1, 7))
    ch = lambda X, Y, Z, k: np.where(((np.floor(X) + np.floor(Z)) % 2 == 0)[..., None], np.array((250, 236, 232.)), k)
    m.add(C(octa(3.6, 9, 10)), mat([(214, 54, 62)], grain=0, light=0, fn=ch)); m.add(C(octa(4, 8, 9)), mat([(214, 54, 62)], grain=0, light=0, fn=ch))
    fr = lambda X, Y, Z, k: np.where(((np.floor(X + Z)) % 2 == 0)[..., None], k * .82, k); m.add(minus(C(octa(5, 7, 8)), C(octa(3, 6, 8))), mat([(232, 86, 90)], grain=0, light=0, fn=fr)); m.add(minus(octa(4.2, 7.5, 8), C(octa(3, 6, 8))), flat((250, 236, 232)))
    band(m, o, 1, 6, [(246, 232, 206), (253, 244, 226)], -3); pic(m, ["..g.g..", ".ggggg.", "rrgggrr", "rrwrrrr", "rrrrwrr", ".rwrrr.", "..rrr..", "...r..."], 0, 1.5, {"g": (62, 140, 50), "r": (212, 34, 44), "w": (252, 200, 120)}, z=-1)
def maple_syrup(m):
    ob = lambda r, a, b, k=.72: octa(r, a, b, rz=max(r * k, 1), cut=1.5); o = C(union(ob(3.1, 0, 1), ob(4.1, 1, 6), ob(3.1, 6, 7), ob(2, 7, 8, 1), octa(1.1, 8, 11, cut=2)))
    vessel(m, o, soft([(140, 58, 12), (176, 82, 18), (206, 108, 32), (230, 140, 56)], light=.7), 7.5, shine=(3, 5, 6)); g = (214, 232, 240, 120)
    m.glass(minus(box((-4, 7, -.5), (-1, 11, .5)), box((-3, 8, -1), (-1, 10, 1))), g); m.glass_paint(above(8), g); m.add(C(octa(1.5, 11, 13, cut=1.7)), soft(CORK))
    m.add(inter(minus(o, inset(o)), lambda X, Y, Z: (np.abs(X) < 2.5) & (np.abs(Y - 3.5) < 2.5) & (np.abs(X) + np.abs(Y - 3.5) < 4.2) & (Z < -1)), calm([(246, 214, 160), (252, 228, 182)]))
    pic(m, ["....r....", ".r.rrr.r.", "rrrrrrrrr", ".rrrrrrr.", "..rrrrr..", ".rrrrrrr.", "....r....", "....r...."], -.25, 1.5, {"r": (196, 52, 24)}, z=-1)
def mustard(m):
    p = [(206, 150, 12), (232, 180, 20), (248, 204, 36), (255, 224, 84)]; m.add(C(lathe((0, 8, 3, 3), (8, 9, 2.1, 2.1))), soft(p, light=.3, grain=.2)); m.add(C(octa(2, 9, 10, cut=1.6)), calm(p[:2])); m.add(C(octa(1, 10, 12, cut=2)), soft(p[1:])); m.add(box((-.5, 12, -.5), (.5, 13.5, .5)), flat(p[3]))
    m.paint(box((1.5, 1.5, -8), (2, 7.5, 0)), flat((255, 240, 150))); m.paint(box((-9, 8.5, -9), (9, 9, 9)), flat(p[0])); m.paint(box((-9, 0, -9), (9, 1, 9)), flat(p[0]))
    m.paint(inter(box((-1.5, 2, -4), (1.5, 6, -2)), lambda X, Y, Z: np.abs(X) + np.abs(Y - 4) * .6 < 2.1), flat((255, 246, 200))); pic(m, ["..y..", ".yoy.", "..y..", ".gg..", "..g.."], 0, 2.75, {"y": (236, 170, 14), "o": (150, 86, 14), "g": (80, 140, 50)}, z=-1)
def olive_oil(m):
    o = C(union(octa(3.1, 0, 1), octa(4.1, 1, 5), octa(3.1, 5, 6), octa(2, 6, 7, cut=2), octa(1.1, 7, 12, cut=2))); g = (206, 236, 226, 60); g2 = (206, 236, 226, 125)
    vessel(m, o, soft([(124, 128, 10), (152, 156, 20), (180, 182, 36), (212, 212, 84)], light=.7, grain=.2), 5, tint=g, shine=(2.5, 1.5, 5))
    m.glass_paint(above(6), g2); m.glass(minus(box((-4, 6, -.5), (-1, 12, .5)), box((-3, 7, -1), (-1, 11, 1))), g2); m.glass(box((1, 11, -.5), (2, 12, .5)), g2); m.add(C(octa(1.1, 11, 14, cut=2)), soft(CORK))
    m.paint(box((-9, 4.5, -9), (9, 5, 9)), calm([(200, 202, 70), (214, 214, 92)]))
def pesto(m):
    o = C(lathe((0, 5, 4, 4), (5, 6, 3, 3))); g = [(38, 82, 20), (58, 108, 28), (82, 134, 40), (112, 160, 58)]
    vessel(m, o, calm(g, grain=1, size=2), 5.5, shine=None); m.paint(spots(.06, 71), flat((214, 206, 130))); m.paint(spots(.05, 72), flat((24, 58, 16))); m.paint(box((-9, 5, -9), (9, 5.5, 9)), calm([(150, 160, 40), (170, 178, 56)]))
    m.add(C(octa(4, 6, 8)), calm([(206, 172, 92), (226, 196, 118), (240, 214, 144)])); m.paint(box((-9, 6, -9), (9, 6.5, 9)), flat((180, 142, 68))); m.paint(minus(box((-9, 7.5, -9), (9, 8, 9)), C(octa(3, 6, 9))), flat((246, 224, 160)))
    band(m, o, .5, 4.5, [(244, 240, 220), (252, 248, 234)], -3); pic(m, ["...l...", "..lvl..", ".llvll.", "llvvvll", ".llvll.", "..lvl..", "...v..."], 0, .75, {"l": (72, 148, 52), "v": (34, 98, 34)}, z=-1)
def pickle_jar(m):
    o = C(lathe((0, 10, 4, 4), (10, 11, 3, 3))); br = (196, 206, 110, 110); k = [(70, 96, 22), (92, 122, 32), (118, 148, 46), (146, 172, 66)]
    for i, (x, z, h) in enumerate(((2.2, -2.2, 8), (0, -2.6, 9), (-2.2, -2.2, 7.5), (2.6, 0, 9), (-2.6, 0, 8.5), (2.2, 2.2, 8), (0, 2.6, 8.5), (-2.2, 2.2, 9), (0, 0, 8.5))):
        s = union(cyl(x, z, 1.02, 1, h), cyl(x, z, .6, .5, h + .5)); m.add(s, soft(k, light=.35, grain=.2, seed=i)); m.paint(inter(s, spots(.12, 90 + i)), flat((176, 196, 92)))
    m.glass(o, GLASS); m.glass_paint(inter(below(9.5), o), br); m.glass_paint(box((3, 1.5, -8), (3.5, 9, 0)), (255, 255, 240, 150)); m.add(C(octa(4, 11, 13)), calm([(52, 112, 52), (70, 136, 66), (96, 160, 88)])); m.paint(box((-9, 11, -9), (9, 11.5, 9)), flat((40, 88, 42)))
    band(m, o, 3, 6.5, [(246, 242, 222), (253, 250, 236)], -2); pic(m, [".gggggg.", "gglgglgg", "glggglgg", ".gggggg."], 0, 3.75, {"g": (88, 132, 40), "l": (160, 194, 84)}, z=-1)
def soy_sauce(m):
    o = C(union(octa(4, 0, 4), octa(3.1, 4, 6), octa(2.1, 6, 8, cut=1.6), octa(1.1, 8, 10, cut=2))); vessel(m, o, soft([(24, 12, 10), (36, 18, 14), (54, 28, 20)], light=.5, grain=.2), 7, tint=(200, 216, 226, 34), shine=(2, 1, 4)); m.glass_paint(above(7), (214, 232, 242, 110))
    m.add(C(octa(2.1, 10, 11, cut=1.6)), soft(RED[:3])); m.add(C(octa(1.1, 11, 12, cut=2)), flat(RED[2])); m.add(box((1.5, 10.5, -.5), (3, 11, .5)), flat(RED[3])); m.add(box((-3, 10.5, -.5), (-1.5, 11, .5)), flat(RED[2]))
def sriracha(m):
    o = C(lathe((0, 9, 3, 3), (9, 10, 2.1, 2.1))); m.add(o, soft([(158, 18, 14), (190, 28, 20), (216, 44, 30), (236, 78, 54)], light=.35, grain=.2)); m.paint(box((2, 1, -8), (2.5, 8.5, 0)), flat((248, 122, 92)))
    g = [(28, 96, 40), (42, 126, 52), (66, 156, 70), (112, 190, 100)]; m.add(C(octa(2, 10, 12, cut=1.6)), soft(g)); m.add(C(octa(1, 12, 14, cut=2)), soft(g)); m.add(box((-.5, 14, -.5), (.5, 15.5, .5)), flat(g[3]))
    pic(m, ["....gg.", "...gg..", "..yyy..", ".yyyy..", ".yyy...", ".yyy...", "yyy....", "yy.....", ".yy...."], 0, 2.5, {"g": (120, 200, 90), "y": (255, 236, 200)}, z=-1)
def teriyaki(m):
    o = C(union(box((-3, 0, -2), (3, 9, 2)), box((-2, 9, -1), (2, 10, 1)), box((-1, 10, -1), (1, 12, 1)))); m.add(o, soft([(40, 16, 8), (58, 24, 10), (84, 38, 16)], light=.4)); m.paint(box((2, 7.5, -8), (2.5, 9, 0)), flat((176, 104, 58)))
    m.add(C(box((-1, 12, -1), (1, 14, 1))), flat((200, 34, 30))); band(m, o, .5, 7.5, [(188, 26, 28), (204, 34, 34)], 8)
    pic(m, ["........ss", ".....bbs..", "...hbbb...", "...bbb....", "..gbb.....", ".hbb......", ".bbb......", "sbb.......", "s........."], 0, 1.5, {"s": (240, 214, 160), "b": (110, 48, 18), "h": (250, 190, 110), "g": (150, 200, 80)}, z=-1)
    for x, z in ((-2, .5), (0, -2), (1.5, 1)): m.paint(box((x, 0, 1.5), (x + .5, .5, 2.5)), flat((255, 240, 200)))
def vinegar(m):
    o = C(union(octa(2.6, 0, 9, cut=1.5), octa(1.6, 9, 10, cut=1.7), box((-1, 10, -1), (1, 13, 1)))); vessel(m, o, soft([(214, 160, 70), (230, 182, 92), (242, 204, 122)], light=.5, grain=.2), 8, tint=(226, 238, 240, 50), shine=(1.5, 6.5, 9)); m.glass_paint(above(8), (216, 232, 238, 115))
    m.add(C(octa(1.6, 13, 15, cut=1.7)), calm([(226, 226, 222), (246, 246, 242)])); band(m, o, 1.5, 6.5, [(246, 240, 222), (253, 249, 236)], 8); pic(m, ["...bg..", "...b...", ".rr.rr.", "rwrrrrr", "rwrrrrr", "rrrrrrr", ".rrrrr.", "..r.r.."], 0, 2, {"b": (110, 70, 36), "g": (86, 150, 54), "r": (206, 42, 36), "w": (250, 160, 130)}, z=-1)
FOODS = {k.__name__: k for k in (bagel, brioche, challah, ciabatta, cinnamon_roll, corn_bread, croissant, english_muffin, focaccia, garlic_bread, naan, pita, pretzel, sourdough_boule, blue_cheese, brie_wheel, butter_block, cheese_wheel, mozzarella_ball, bbq_sauce, honey_jar, jam_jar, maple_syrup, mustard, olive_oil, pesto, pickle_jar, soy_sauce, sriracha, teriyaki, vinegar)}
