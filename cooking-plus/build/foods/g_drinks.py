"""Coffees, teas and cold drinks: every one has its own cup or glass, its own surface and its own extras."""
from ware import *

# ---------------------------------------------------------------- colours
COFFEE = [(38, 20, 12), (52, 28, 16), (68, 38, 22)]
BLACK = [(24, 14, 10), (34, 20, 14), (46, 28, 18)]
CREMA = [(168, 100, 44), (194, 124, 60), (214, 148, 80)]
MILKY = [(176, 122, 76), (196, 144, 96), (212, 164, 118)]
FOAM = [(224, 206, 178), (242, 230, 210), (252, 246, 234)]
MILK = [(226, 218, 204), (242, 236, 226), (252, 249, 243)]
CREAMY = [(214, 202, 184), (236, 228, 214), (250, 246, 238), (255, 253, 249)]
CHOC = [(58, 30, 18), (84, 46, 28), (110, 64, 40)]
CARAMEL = [(186, 104, 20), (216, 134, 34), (238, 166, 62)]
CINNAMON = [(104, 54, 26), (142, 80, 42), (174, 108, 62)]
GREEN = [(104, 142, 56), (130, 168, 74), (156, 190, 98)]
ICE = [(188, 216, 230), (214, 234, 243), (238, 248, 252)]
STEEL = METAL
CLEAR = (210, 230, 242, 34)

# ---------------------------------------------------------------- shared parts
def soft(c, **k): k = {"light": 0, "grain": .35, "size": 4, **k}; return mat(c, **k)
def china(c, light=0):
    """glazed: soft tiles, the same on all four sides (so the sides share their piece of the texture)"""
    return mat(c, light=light, grain=0, fn=lambda X, Y, Z, k: np.where(((np.floor(np.abs(X) / 1.5) + np.floor(np.abs(Z) / 1.5) + np.floor(Y / 2)) % 3 == 0)[..., None], k * .965, k))
def saucer(m, r=5.5, c=WHITE, cx=0, cz=0):
    m.add(octa(r - 1.5, 0, .5, cx=cx, cz=cz), china(c[1:])); m.add(octa(r - .5, .5, 1, cx=cx, cz=cz), china(c[:-1])); m.add(minus(octa(r, 1, 1.5, cx=cx, cz=cz), octa(r - 1, 0, 3, cx=cx, cz=cz)), china(c[1:])); return 1.0
def handle(m, x, y0, y1, c, w=2.5, t=1.0, z=0, glass=None):
    """square handle on the viewer's right, starting at x (the wall), with cut corners"""
    f = minus(box((x - w, y0, z - .5), (x + .5, y1, z + .5)), box((x - w + t, y0 + t, z - 1), (x, y1 - t, z + 1)), box((x - w - 1, y0 - 1, z - 1), (x - w + .5, y0 + .5, z + 1)), box((x - w - 1, y1 - .5, z - 1), (x - w + .5, y1 + 1, z + 1)))
    if glass: m.glass(f, glass)
    else: m.add(f, soft(c))
def cup(m, drink, r0, r1, h, y=0, c=WHITE, wall=.5, fill=None, cx=0, cz=0, foot=True):
    """china cup, wider toward the top; returns the height of the drink"""
    if foot: m.add(octa(r0 - .5, y, y + .5, cx=cx, cz=cz), soft(c[:-1]))
    f = y + h - 1 if fill is None else fill
    m.add(union(octa(r0, y + (.5 if foot else 0), f - 1, r1=r1, cx=cx, cz=cz), octa(r1, f - 1, y + h, cx=cx, cz=cz)), china(c, .5))
    m.cut(octa(r1 - wall, f, y + h + 1, cx=cx, cz=cz)); m.paint(octa(r1 - wall, f - .5, f, cx=cx, cz=cz), drink); return f
def glassy(m, r0, r1, h, fill, layers, y=0, wall=.5, base=1.0, tint=CLEAR, cx=0, cz=0):
    """see-through glass; layers = [(up to this height, colours)] from the bottom; bright rim, foot and edges like on his poster"""
    at = lambda Y: (r0 + (r1 - r0) * (Y - y) / h) - wall; lo = y + base
    for top, c in layers: m.add(octa(at(lo), lo, top, r1=at(top), cx=cx, cz=cz), soft(c)); lo = top
    m.glass(minus(octa(r0, y, y + h, r1=r1, cx=cx, cz=cz), octa(at(fill), fill, y + h + 1, r1=at(y + h + 1), cx=cx, cz=cz)), tint)
    m.glass_paint(box((-8, y, -8), (8, y + base, 8)), (214, 232, 242, 150)); m.glass_paint(box((-8, y + h - .5, -8), (8, y + h, 8)), (232, 244, 250, 150))
    m.glass_paint(box((cx + r0 * .35, y + base, cz - 8), (cx + r0 * .35 + .5, y + h - .5, cz)), (246, 252, 255, 118)); m.glass_paint(box((cx - 8, y + base, cz + r0 * .35), (cx, y + h - .5, cz + r0 * .35 + .5)), (246, 252, 255, 90)); return fill
def surface(m, y, r, c, cx=0, cz=0): m.paint(octa(r, y - .5, y, cx=cx, cz=cz), soft(c))
def pour(m, rows, y, colours, cx=0):
    """picture painted on the surface (half px per letter), middle of the cup"""
    W, H = max(map(len, rows)), len(rows)
    for ch, c in colours.items(): m.paint(art(rows, (cx - (W // 2) / 2, y - .5, -(H // 2) / 2), thick=.5, chars=ch), flat(c))
def whipped(m, y, r=3, turns=3, c=CREAMY, cx=0, cz=0):
    """piped cream: rings that get smaller, each turned a little, with a tip"""
    t = y
    for i in range(turns):
        q = r - i * (r - .8) / max(turns - .4, 1); dx, dz = ((.25, 0), (-.25, .25), (.25, -.25), (0, 0))[i % 4]
        m.add(octa(q, t, t + 1, cx=cx + dx, cz=cz + dz, cut=1.4), soft(c[1:3])); m.add(octa(max(q - .5, .5), t + 1, t + 1.5, cx=cx + dx, cz=cz + dz, cut=1.4), soft(c[2:]))
        m.paint(minus(octa(q + .1, t, t + .5, cx=cx + dx, cz=cz + dz), octa(q - .6, t - 1, t + 2, cx=cx + dx, cz=cz + dz)), flat(c[0])); t += 1.5
    m.add(box((cx - .5, t, cz - .5), (cx + .5, t + .5, cz + .5)), flat(c[2])); m.add(box((cx - .5, t + .5, cz - .5), (cx, t + 1, cz)), flat(c[3])); return t + 1
def ice(m, y, spots, c=ICE, s=2):
    """cubes that stick out of the drink; spots = (x, z, how high, turn)"""
    for i, (x, z, up, deg) in enumerate(spots):
        b = turn(box((x - s / 2, y - 1, z - s / 2), (x + s / 2, y + up, z + s / 2)), deg, at=(x, 0, z)); m.add(b, flat(c[1])); m.paint(inter(b, box((-8, y + up - .5, -8), (8, y + up, 8))), flat(c[2])); m.paint(inter(b, box((x, 0, z - s / 2), (x + s / 2, y + up - .5, z - s / 2 + .5))), flat(c[0]))
def sunken(m, r, spots, c, edge):
    """cubes seen through the glass: squares with a light corner, spots = (side n/w/s/e, place along the side, y)"""
    for side, u, y in spots:
        def sq(a, b, d, e):
            lo, hi = {"n": ((a, d, -8), (b, e, -r + 1)), "s": ((a, d, r - 1), (b, e, 8)), "w": ((-8, d, a), (-r + 1, e, b)), "e": ((r - 1, d, a), (8, e, b))}[side]; return box(lo, hi)
        m.paint(sq(u, u + 1.5, y, y + 1.5), flat(c)); m.paint(union(sq(u, u + 1.5, y + 1, y + 1.5), sq(u + 1, u + 1.5, y, y + 1.5)), flat(edge))
ROUND = [("n", -1.5, 2), ("n", 0, 4), ("n", -1.5, 6), ("w", -1, 3), ("w", 0, 5.5), ("e", -1, 2.5), ("e", 0, 5), ("s", -1, 3), ("s", 0, 5.5)]
def straw(m, x, z, y0, y1, c, c2=None, lean=0, w=1):
    """straight straw; c2 = stripes; lean = px it goes to the viewer's right over its height, in steps"""
    n = 1 if not lean else int(abs(lean) * 2) + 1
    for i in range(n):
        a, b = y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n; a, b = round(a * 2) / 2, round(b * 2) / 2; o = -.5 * i * (1 if lean > 0 else -1)
        m.add(box((x + o, a, z), (x + o + w, b, z + w)), mat([c], grain=0, light=0, fn=lambda X, Y, Z, k: np.where((np.floor(Y) % 2 == 0)[..., None], np.array(rgb(c2 or c), float), k)))
    m.paint(box((x - 3, y1 - .5, z), (x + 3, y1, z + w)), flat(shade(c2 or c, 1.15)))
def stick(m, a, b, t=.5): m.add(tube([a, b], t), mat(CINNAMON, light=0, size=2, grain=.8))
def citrus(m, x, y, z, r=2, c=((206, 150, 20), (246, 200, 40), (252, 220, 84), (255, 248, 206)), cut=True):
    """round slice standing on the rim, seen from the front"""
    d = lambda q: lambda X, Y, Z: ((X - x) ** 2 + (Y - y) ** 2 <= q * q) & (Z > z) & (Z < z + 1)
    m.add(d(r), flat(c[1])); m.paint(d(r - .5), flat(c[3])); m.paint(d(r - .75), flat(c[2])); m.paint(inter(d(r - .5), lambda X, Y, Z: (np.abs(Y - y) < .2) | (np.abs(X - x) < .2)), flat(c[3]))
def drizzle(m, y0, y1, c, seed=0):
    """sauce lines over the cream"""
    m.paint(lambda X, Y, Z: (Y > y0) & (Y < y1) & (np.floor((X + Z * .5 + Y) * 1 + seed) % 3 == 0) & (np.abs(X) + np.abs(Z) < 9), flat(c))

# ---------------------------------------------------------------- hot
def black_coffee(m):
    c = palette("coffee_cup", 5, near=(236, 226, 206)); y = cup(m, soft(BLACK), 3.5, 3.5, 7.5, c=c, wall=.5, fill=6.5, foot=False); m.paint(minus(octa(3, y - .5, y), octa(2.5, 0, 9)), flat((74, 44, 26))); handle(m, -3.5, 1.5, 6, c[1:])
def americano(m):
    glassy(m, 3.5, 3.5, 7.5, 6.5, [(5.5, [(48, 22, 12), (62, 30, 16)]), (6.5, CREMA[1:])]); surface(m, 6.5, 3, COFFEE[:2]); m.paint(minus(octa(3, 6, 6.5), octa(2.4, 0, 9)), soft(CREMA[1:])); handle(m, -3.5, 1.5, 6.5, None, glass=(222, 238, 246, 140))
    pour(m, ["  a   ", "    a ", " a    "], 6.5, {"a": CREMA[1]})
def red_eye(m):
    red = [(130, 22, 20), (172, 32, 28), (204, 50, 40), (226, 84, 66)]; y = cup(m, soft(BLACK), 3.5, 3.5, 7, c=red, fill=6, foot=False, cx=1.5, cz=.5)
    m.paint(octa(1.6, y - .5, y, cx=1.5, cz=.5), soft(CREMA)); m.paint(octa(.8, y - .5, y, cx=1.5, cz=.5), flat(CREMA[2]))
    m.add(minus(box((4.5, 1.5, 0), (7.5, 6, 1)), box((4, 2.5, -1), (6.5, 5, 2))), soft(red[1:]))
    glassy(m, 1.5, 2, 4, 3.5, [(2.5, COFFEE), (3.5, CREMA)], cx=-4, cz=-2.5, base=.5)
def espresso(m):
    y = saucer(m, 5); f = cup(m, soft(CREMA), 2, 2.5, 4, y=y, fill=y + 3.5); m.paint(octa(1.2, f - .5, f), soft([(140, 78, 32), (170, 100, 46)], grain=1, size=1)); handle(m, -2.5, y + 1, y + 3.5, WHITE[1:], w=1.5, t=.5)
    m.add(box((1, 1.5, -4), (4, 2, -3.5)), flat(STEEL[1])); m.add(box((-1, 1.5, -4.5), (1, 2, -3)), flat(STEEL[2])); m.paint(box((-.5, 1.5, -4), (.5, 2, -3.5)), flat(STEEL[1])); m.add(box((3, 1, .5), (4.5, 2.5, 2)), soft([(170, 108, 52), (194, 132, 72)], size=1, grain=.8))
def double_espresso(m):
    m.add(minus(box((-6, 0, -3.5), (6, 1, 3.5)), *[box((a, -1, b), (a + .5, 2, b + .5)) for a in (-6, 5.5) for b in (-3.5, 3)]), mat(WOOD[1:], light=0, size=8, grain=.4, fn=lambda X, Y, Z, k: np.where((np.floor(Z * 2) % 4 == 0)[..., None], k * .86, k)))
    for x in (-2.8, 2.8):
        x = 3 if x > 0 else -3; glassy(m, 2.5, 2.5, 5.5, 5.5, [(4, COFFEE), (4.5, CREMA[:2]), (5.5, CREMA[1:])], y=1, cx=x, base=.5); m.paint(octa(.9, 5, 5.5, cx=x), flat(CREMA[0]))
def macchiato(m):
    y = saucer(m, 5, c=STEEL); glassy(m, 2.5, 3, 5.5, y + 4.5, [(y + 3, COFFEE), (y + 3.5, CREMA), (y + 4.5, FOAM)], y=y, base=.5); surface(m, y + 4.5, 2.5, CREMA[:2]); m.add(octa(1.5, y + 4.5, y + 5), soft(FOAM[1:])); m.add(box((-.5, y + 5, -.5), (1, y + 5.5, .5)), flat(FOAM[2])); handle(m, -2.8, y + 1.5, y + 4.5, None, w=1.5, t=.5, glass=(222, 238, 246, 150))
def cappuccino(m):
    y = saucer(m, 6); f = cup(m, soft(CREMA), 2.5, 4, 5, y=y, fill=y + 4.5); m.add(octa(3.5, f, f + .5), soft(FOAM[1:])); m.add(octa(3, f + .5, f + 1), soft(FOAM[1:])); m.paint(minus(octa(3.6, f - .5, f + .5), octa(3, 0, 16)), soft(CREMA[1:]))
    pour(m, [" cc   cc ", "cccc cccc", "ccccccccc", "ccccccccc", " ccccccc ", "  ccccc  ", "   ccc   ", "    c    "], f + 1, {"c": (150, 88, 46)}); handle(m, -3.5, y + 1.5, y + 4.5, WHITE[1:], w=2.5, t=1)
def flat_white(m):
    c = [(70, 92, 104), (92, 118, 130), (116, 144, 156), (150, 176, 186)]; y = saucer(m, 5.5, c=c); f = cup(m, soft(MILKY[:2]), 2.5, 3.5, 4, y=y, c=c, fill=y + 3.5); handle(m, -3.2, y + 1, y + 3.5, c[1:], w=2, t=.5)
    m.paint(octa(3, f - .5, f), soft([(158, 98, 54), (172, 112, 66)])); pour(m, [" ww  ww ", "wwwwwwww", "wwwwwwww", "wwwwwwww", " wwwwww ", "  wwww  ", "   ww   ", "   ww   "], f, {"w": FOAM[2]})
def latte(m):
    y = saucer(m, 5.5); f = cup(m, soft([(164, 104, 58), (180, 120, 72)]), 3, 4.5, 5, y=y, fill=y + 4.5); handle(m, -4, y + 1.5, y + 4.5, WHITE[1:], w=2.5, t=1)
    pour(m, ["      w      ", "     www     ", "   w  w  w   ", "  www w www  ", "    wwwww    ", " ww   w   ww ", "  wwwwwwwww  ", "      w      ", "  www w www  ", "    wwwww    ", "      w      ", "      w      "], f, {"w": FOAM[2]})
def cafe_au_lait(m):
    f = cup(m, soft(MILKY[1:]), 3.5, 5, 5.5, c=WHITE, fill=4.5); m.paint(octa(5, 0, 2.5), flat(WHITE[1])); m.paint(minus(octa(5.1, 2.5, 5), octa(4.5, 4.5, 9)), flat(WHITE[2])); m.paint(box((-8, 3.5, -8), (8, 4, 8)), flat((44, 86, 160))); m.paint(box((-8, 2.5, -8), (8, 3, 8)), flat((44, 86, 160)))
    surface(m, f, 4.5, [(204, 156, 108), (216, 172, 126)]); m.paint(minus(octa(4.5, f - .5, f), octa(3.9, 0, 16)), soft(FOAM[:2])); pour(m, ["    wwww    ", "  ww    ww  ", " w        w ", " w  www   w ", "w  w   w  w ", "w  w ww  w  ", " w  w    w  ", " w   wwww   ", "  w         ", "   www  ww  ", "      ww    "], f, {"w": FOAM[1]})
def cafe_mocha(m):
    glassy(m, 3, 3.5, 9, 8.5, [(3, CHOC), (4.5, [(116, 66, 40), (130, 78, 50)]), (6.5, MILKY[:2]), (8.5, FOAM)]); handle(m, -3.2, 2.5, 7.5, None, glass=(222, 238, 246, 140)); t = whipped(m, 8.5, 3, 3); drizzle(m, 9, t, CHOC[0]); m.add(box((1, 10.5, -1.5), (2.5, 13, -1)), soft(CHOC)); m.add(box((.5, 10.5, 0), (2, 14, .5)), soft(CHOC))
def caramel_macchiato(m):
    glassy(m, 3.5, 3.5, 9.5, 8.5, [(3, CARAMEL[:2]), (5, MILK), (5.5, [(222, 190, 152), (232, 206, 174)]), (7, MILKY[:2]), (7.5, CREMA), (8.5, FOAM)]); m.add(octa(3, 8.5, 9), soft(FOAM[1:])); m.add(octa(2.5, 9, 9.5), soft(FOAM[1:]))
    m.paint(lambda X, Y, Z: (Y > 8.5) & ((np.floor(X * 2) % 4 == 0) | (np.floor(Z * 2) % 4 == 0)), flat(CARAMEL[1])); handle(m, -3.5, 2.5, 7.5, None, glass=(222, 238, 246, 140))
def vienna_coffee(m):
    y = saucer(m, 5.5); gold = (214, 168, 62); f = cup(m, soft(COFFEE), 2.5, 3.5, 6, y=y, fill=y + 5); m.paint(minus(octa(4, y + 5.5, y + 6), octa(3, 0, 16)), flat(gold)); m.paint(box((-8, y + 1, -8), (8, y + 1.5, 8)), flat(gold)); handle(m, -3.2, y + 2, y + 5.5, WHITE[1:], w=2, t=.5)
    m.add(octa(2.4, f, f + 1), soft(CREAMY[1:3])); t = whipped(m, f + 1, 2.8, 3); m.paint(lambda X, Y, Z: (Y > f + 2) & (noise("vienna", 1) > .8), flat((150, 96, 60)))
def irish_coffee(m):
    m.glass(octa(2.5, 0, .5), (214, 232, 242, 170)); m.glass(octa(1.5, .5, 1), (214, 232, 242, 150)); m.glass(box((-.5, 1, -.5), (.5, 3, .5)), (226, 240, 247, 170))
    glassy(m, 2, 3, 8.5, 11, [(5, BLACK), (9, COFFEE), (11, MILK)], y=3, base=.5); m.paint(octa(1.2, 10.5, 11), soft(MILK[2:])); m.add(box((-.5, 11, -.5), (1, 11.5, .5)), flat((74, 40, 22))); m.paint(box((-.5, 11, -.25), (1, 11.5, .25)), flat((40, 20, 12))); handle(m, -2.6, 5, 10, None, w=2, t=.5, glass=(222, 238, 246, 150))
def turkish_coffee(m):
    cop = [(122, 58, 28), (166, 86, 44), (200, 116, 66), (232, 158, 104)]; blue = (40, 78, 168)
    m.add(octa(2.8, 0, 4, r1=2, cx=2.5, cz=1), mat(cop, size=2, grain=.5, light=.3)); m.add(octa(2, 4, 6, r1=2.6, cx=2.5, cz=1), mat(cop, light=.3, grain=.3, size=2)); m.cut(octa(2, 5.5, 7, cx=2.5, cz=1)); m.paint(octa(2, 5, 5.5, cx=2.5, cz=1), soft([(120, 74, 40), (150, 98, 58)], size=1, grain=1)); m.paint(minus(octa(3, 4, 4.5, cx=2.5, cz=1), octa(1, 0, 9, cx=2.5, cz=1)), flat(cop[0]))
    m.add(tube([(4.8, 5.3, 1), (7.6, 8.6, 1)], .6), mat([WOOD[0], WOOD[1]], light=0)); m.add(box((4, 4.5, .5), (5.5, 5.5, 1.5)), flat(cop[2]))
    m.add(octa(3, 0, .5, cx=-4, cz=-2), soft(WHITE[1:])); m.paint(minus(octa(3, 0, .5, cx=-4, cz=-2), octa(2.4, -1, 1, cx=-4, cz=-2)), flat(blue)); f = cup(m, soft([(96, 58, 32), (124, 78, 44)]), 1.5, 2, 3.5, y=.5, cx=-4, cz=-2, fill=3.5); m.paint(octa(.9, 3, 3.5, cx=-4, cz=-2), flat(BLACK[1]))
    m.paint(lambda X, Y, Z: (Y > 1.5) & (Y < 3) & (X < -1.5) & (Z < 1) & (Y > 1.5) & ((np.floor(X * 2) + np.floor(Y * 2) + np.floor(Z * 2)) % 2 == 0) & ~octa(1.4, 0, 9, cx=-4, cz=-2)(X, Y, Z), flat(blue)); m.add(box((-6.5, 1.5, -2.5), (-5.5, 2.5, -2)), flat(blue))
def hot_chocolate(m):
    c = [(150, 150, 154), (182, 182, 186), (208, 208, 212), (232, 232, 236)]; f = cup(m, soft(CHOC), 4, 4, 7.5, c=c, wall=.5, fill=7, foot=False); handle(m, -4, 1.5, 6.5, c[:3], w=2.5); pink = [(232, 160, 172), (246, 190, 198), (252, 214, 220)]
    for i, (x, z, _, up) in enumerate([(-1.5, -2, 0, 1), (1.5, -1.5, 0, .5), (1, 2, 0, 1), (-2, 1, 0, .5)]): b = turn(box((x - 1, f, z - 1), (x + 1, f + up + .5, z + 1)), 0); m.add(b, soft([(236, 226, 222), (252, 247, 243)] if i != 1 and i != 3 else pink[1:], light=.6))
def chai_tea(m):
    c = palette("tea", 5, near=(232, 226, 214)); y = saucer(m, 6, c=c[1:]); f = cup(m, soft([(190, 116, 58), (206, 134, 74)]), 3, 4, 5.5, y=y, c=c, fill=y + 4.5); handle(m, -3.6, y + 1.5, y + 5, c[1:], w=2, t=.5); m.paint(minus(octa(3.5, f - .5, f), octa(3, 0, 16)), flat((226, 172, 116)))
    pour(m, ["  s  ", "s s s", " sss ", "sssss", " sss ", "s   s"], f, {"s": (92, 44, 20)}); m.paint(box((-.25, f - .5, -.25), (.25, f, .25)), flat((190, 110, 50)))
    m.add(box((1, y + 5.5, -4), (1.5, y + 6, -3)), flat((240, 232, 214))); m.add(box((1, y + 2.5, -4.5), (1.5, y + 6, -4)), flat((240, 232, 214))); m.add(box((0, y + .5, -4.5), (2.5, y + 3, -4)), flat((216, 116, 40))); m.paint(box((.5, y + 1, -5), (2, y + 2.5, -4)), flat((250, 226, 180)))
    m.add(box((-4.5, 1, -4), (-1, 2, -3)), mat(CINNAMON, light=0, size=2)); m.paint(box((-4.5, 1.5, -3.75), (-1, 2, -3.25)), flat(CINNAMON[0]))
def matcha_latte(m):
    c = [(150, 136, 118), (184, 170, 150), (212, 200, 180), (232, 222, 206)]; x = 1.5; f = cup(m, soft(GREEN[:2]), 3, 4.5, 5.5, c=c, fill=5, cx=x)
    pour(m, ["   www   www   ", "  wwwww wwwww  ", "  wwwwwwwwwww  ", "   wwwwwwwww   ", " w  wwwwwww  w ", " ww  wwwww  ww ", "  ww  www  ww  ", "   ww  w  ww   ", "    ww   ww    ", "     wwwww     ", "       w       "], f, {"w": (244, 246, 222)}, cx=x)
    b = [(176, 136, 78), (204, 166, 104), (226, 192, 134)]; tine = mat(b, light=0, grain=0, fn=lambda X, Y, Z, k: np.where(((np.floor(X * 2) + np.floor(Z * 2)) % 2 == 0)[..., None], np.array(b[0], float), np.array(b[2], float)))
    m.add(octa(1.5, 0, 3, cx=-5.5, cz=-2), tine); m.add(octa(1, 3, 6.5, cx=-5.5, cz=-2), soft(b[1:])); m.paint(box((-8, 3, -4), (-4, 3.5, 0)), flat((92, 60, 40)))
def pumpkin_spice_latte(m):
    o = [(176, 80, 14), (212, 104, 22), (238, 134, 38), (250, 166, 72)]
    m.add(octa(3, 0, .5), soft(o[:2])); m.add(octa(4, .5, 5.5), mat(o[1:], light=.4, grain=0)); m.add(octa(3.5, 5.5, 7), flat(o[2]))
    m.paint(lambda X, Y, Z: (Y < 6) & (((np.abs(np.abs(X) - 1.75) < .3) & (np.abs(Z) > 3)) | ((np.abs(np.abs(Z) - 1.75) < .3) & (np.abs(X) > 3))), flat(o[0]))
    m.cut(octa(3, 6, 8)); m.paint(octa(3, 5.5, 6), soft(MILKY)); m.add(minus(box((-6.5, 1.5, -.5), (-3.5, 5.5, .5)), box((-5.5, 2.5, -1), (-4, 4.5, 1)), box((-8, 5, -1), (-6, 6, 1)), box((-8, 1, -1), (-6, 2, 1))), soft([(70, 112, 40), (92, 138, 54)]))
    t = whipped(m, 6, 3, 3); m.paint(lambda X, Y, Z: (Y > 7) & (np.abs(X) + np.abs(Z) < 4) & (noise("psl", 1) > .76), flat((186, 100, 44))); m.add(box((2, 7, .5), (3, 12.5, 1.5)), mat(CINNAMON, light=0, size=2, grain=.8)); m.paint(box((2.25, 12, .5), (2.75, 12.5, 1.25)), flat(CINNAMON[0]))
def apple_cider(m):
    am = [(172, 84, 16), (198, 106, 24), (220, 134, 42)]; glassy(m, 3.5, 3.5, 8.5, 7.5, [(3, am[:2]), (7.5, am[1:])]); surface(m, 7.5, 3, [(214, 128, 40), (228, 150, 60)]); handle(m, -3.5, 2, 7, None, glass=(222, 238, 246, 150))
    stick(m, (-1, 7, 1), (-2.5, 13, 1.5), .75)
    a = lambda q, z0, z1: (lambda X, Y, Z: ((X - 1.7) ** 2 + ((Y - 9) * 1.05) ** 2 <= q * q) & (Z > z0) & (Z < z1)); m.add(a(2.6, -3.5, -2.5), flat((198, 34, 30))); m.paint(a(2.1, -4, -2), soft([(250, 236, 190), (255, 246, 212)])); m.paint(box((1.2, 8.5, -4), (1.7, 9.5, -2)), flat((90, 48, 22))); m.paint(box((2.1, 8.5, -4), (2.6, 9.5, -2)), flat((90, 48, 22))); m.add(box((1.5, 11.5, -3.5), (2, 12.5, -3)), flat((96, 62, 30)))
    m.paint(ellipsoid((-1, 7.5, -.5), (.6, 1, .6)), flat((250, 200, 120)))

# ---------------------------------------------------------------- cold
def bubble_tea(m):
    tea = [(196, 146, 104), (208, 160, 118), (218, 174, 132)]; glassy(m, 2.5, 3.5, 10, 9, [(4, tea[:2]), (9, tea[1:])], base=.5)
    row = np.floor((GY - .5) / 1.5); u = np.where(np.abs(GZ) > np.abs(GX), GX, GZ) + 6 + row * .5; pearl = lambda X, Y, Z: (Y < 5) & (u % 1.5 < 1) & ((Y - .5) % 1.5 < 1)
    m.paint(pearl, flat((40, 21, 18))); m.paint(lambda X, Y, Z: pearl(X, Y, Z) & (u % 1.5 > .5) & ((Y - .5) % 1.5 > .5), flat((112, 78, 66)))
    m.paint(scatter(lambda x, y, z: box((x, y, z), (x + 1, y + 1, z + 1)), [(-1, 6, -3.5), (1, 7, -3.5), (-3.5, 6.5, 0), (2.5, 6, -1)]), flat((40, 22, 20)))
    m.add(minus(octa(4, 9.5, 10.5), box((-1, 9, -1), (.5, 11, .5))), soft([(232, 150, 176), (244, 176, 196)])); m.paint(octa(3, 10, 10.5), soft([(250, 216, 226), (254, 230, 237)])); straw(m, -1, -1, 9, 15.5, (120, 70, 170), (150, 98, 200), w=1.5)
def cold_brew(m):
    m.glass(octa(3.5, 0, 8), CLEAR); m.add(octa(3, .5, 7.5), soft(BLACK)); m.glass(octa(3, 8, 9.5), CLEAR); m.glass(octa(3.2, 8.5, 9), (232, 244, 250, 150)); m.cut(octa(2.5, 7.5, 11)); ice(m, 7.5, [(-1.2, -1, 1.5, 10), (1.2, .4, 2.5, 25), (-1, 1.4, 1, 0)]); m.glass_paint(box((-8, 0, -8), (8, .5, 8)), (214, 232, 242, 150)); m.glass_paint(box((-8, 9, -8), (8, 9.5, 8)), (232, 244, 250, 150)); m.glass_paint(box((1.5, .5, -8), (2, 8, 0)), (246, 252, 255, 100))
    sunken(m, 3, [("n", -1.5, 5), ("n", .5, 3), ("w", -1, 4.5), ("w", 0, 2), ("e", -1, 4), ("s", 0, 5)], (76, 50, 38), (116, 86, 70)); handle(m, -3.5, 1.5, 7, None, glass=(222, 238, 246, 150)); straw(m, 1, 1.5, 7, 14, (196, 160, 104), (178, 140, 86))
def nitro_cold_brew(m):
    g = [BLACK[0], (50, 28, 18), (80, 48, 30), (118, 76, 48), (158, 112, 76)]; glassy(m, 2.5, 3.5, 11, 11, [(8.5, [g[0]]), (11, FOAM[1:])], base=.5); n = noise("cascade", 2)[:, :1, :]
    for i, y in enumerate((3, 5, 6.5, 7.5)): m.paint(lambda X, Y, Z: (Y < 8.5) & (Y > y + (n - .5) * 3), flat(g[i + 1]))
    m.add(octa(3, 11, 11.5), soft(FOAM[1:])); m.add(octa(2.5, 11.5, 12), soft(FOAM[2:]))
def iced_coffee(m):
    c = [(92, 52, 28), (112, 66, 38), (134, 84, 50)]; glassy(m, 2.8, 3.5, 10, 8.5, [(8.5, c)], base=.5); m.paint(lambda X, Y, Z: (Y > 4) & (Y < 8.5) & (np.sin(X * 1.7 + Y * 1.1 + Z) > .9), flat((158, 108, 70))); surface(m, 8.5, 3, [(150, 98, 60), (170, 118, 78)]); sunken(m, 2.4, ROUND, (142, 96, 64), (184, 142, 110)); ice(m, 8.5, [(-1.3, -1, 1.5, 10), (1.2, -1, 1, -15), (0, 1.3, 2, 30)]); m.paint(minus(octa(3.5, 7, 8.5), octa(1.5, 0, 9)), soft([(206, 164, 122), (226, 192, 154)])); straw(m, -2, .5, 8, 14.5, (44, 34, 30), (44, 34, 30))
def iced_latte(m):
    glassy(m, 3.5, 3.5, 9, 7.5, [(2.5, MILK), (3.5, [(230, 208, 180), (222, 196, 164)]), (4.5, [(204, 164, 122), (190, 146, 102)]), (5.5, [(160, 110, 70), (146, 96, 58)]), (7.5, [(98, 54, 30), (116, 68, 40)])], base=.5)
    m.paint(scatter(lambda x, y, z: box((x, y, z), (x + 1, y + 1.5, z + 1)), [(-2, 3.5, -3), (0, 4.5, -3), (1, 3, -3), (-3, 3.5, 0), (-3, 4.5, -1.5), (2, 3.5, 0)]), flat((226, 198, 166)))
    sunken(m, 3, [("n", -2, 5.5), ("n", .5, 5.5), ("w", -1, 5.5), ("e", -1, 5.5), ("s", 0, 5.5)], (158, 114, 82), (204, 170, 140)); ice(m, 7.5, [(-1.4, -1.3, 1.5, 10), (1.4, -.8, 2, -12), (-.6, 1.6, 1, 30)])
def dirty_matcha_latte(m):
    glassy(m, 2.8, 3.5, 11, 9.5, [(4, GREEN), (4.5, [(182, 204, 140), (170, 196, 122)]), (6.5, MILK), (7, [(206, 172, 132), (218, 188, 152)]), (9.5, COFFEE)], base=.5)
    m.paint(scatter(lambda x, y, z: box((x, y, z), (x + 1, y + 1.5, z + 1)), [(-2, 6, -3), (0, 5, -3), (0, 6, -3.5), (-3, 5.5, 0), (-3.5, 6, 0), (2, 6, -1)]), flat((176, 126, 82)))
    m.paint(scatter(lambda x, y, z: box((x, y, z), (x + 1, y + 1, z + 1)), [(-1, 4, -3), (1, 4, -3), (-3, 4, -1), (2, 4, 0)]), flat(GREEN[2])); sunken(m, 2.4, [("n", -1.5, 7.5), ("n", .5, 7), ("w", -1, 7.5), ("e", 0, 7.5)], (104, 72, 54), (150, 116, 94)); ice(m, 9.5, [(-1.3, -1, 1.5, 10), (1.2, .2, 2, 25)]); straw(m, -1, 1.5, 9, 15, (236, 232, 220), (120, 160, 70))
def frappuccino(m):
    b = [(172, 118, 74), (190, 138, 92), (206, 158, 114)]; glassy(m, 2.5, 3.5, 9, 9, [(9, b)], base=.5); m.paint(lambda X, Y, Z: (Y < 9) & (noise("frap", 2) > .8), flat((222, 184, 144))); m.paint(lambda X, Y, Z: (Y < 9) & (noise("frap2", 1) > .94), flat(CHOC[0])); m.glass_paint(box((-8, 8.5, -8), (8, 9, 8)), (232, 244, 250, 170))
    m.paint(lambda X, Y, Z: (Y > 6) & (Y < 9) & (np.floor(X * 1 + Z) % 3 == 0) & (Y > 6 + (np.floor(X + Z) % 2)), flat(CARAMEL[1])); t = whipped(m, 9, 3, 3); drizzle(m, 9.5, t, CARAMEL[1]); straw(m, -2, .5, 9.5, 15.5, (232, 110, 150), (246, 214, 224))
def horchata(m):
    h = [(222, 204, 178), (236, 222, 200), (246, 236, 220)]; glassy(m, 3.5, 4, 8.5, 7.5, [(7.5, h)], base=1); m.paint(lambda X, Y, Z: (Y < 7) & (noise("horch", 1) > .92), flat((190, 140, 96))); ice(m, 7.5, [(1.7, -1.4, 1, 10), (-1, -1.8, 1.5, -15), (1.4, 1.6, 1, 0)], c=[(206, 216, 220), (228, 236, 238), (246, 250, 250)])
    m.paint(lambda X, Y, Z: (Y > 6.5) & (Y < 9) & (np.abs(X) < 3.5) & (np.abs(Z) < 3.5) & (noise("horchtop", 1) > .82), flat((168, 98, 52))); stick(m, (-1.5, 6.5, .5), (-4, 14, 1), .8); stick(m, (-.2, 6.5, 1), (-1, 13.5, 1.6), .8)
    for y, c in ((2, (206, 60, 44)), (3, (240, 178, 50)), (4, (46, 140, 130))): m.glass_paint(box((-8, y, -8), (8, y + .5, 8)), (*c, 235))
def iced_tea(m):
    t = [(166, 72, 18), (190, 92, 26), (212, 118, 42)]; glassy(m, 2.8, 3.5, 11, 9.5, [(3.5, t[:2]), (9.5, t[1:])], base=.5); sunken(m, 2.4, ROUND + [("n", .5, 7.5), ("w", -1, 7.5), ("e", 0, 7.5)], (222, 146, 80), (244, 190, 136)); ice(m, 9.5, [(-1.3, -.8, 1.5, 10), (.8, 1, 1, 25)]); citrus(m, 1.75, 11.25, -3.5, 2.9)
    g = [(52, 128, 50), (82, 164, 72)]; m.add(box((-1, 10.5, 1), (-.5, 13, 1.5)), flat(g[0])); m.add(box((-2.5, 12.5, .5), (-.5, 13, 2)), flat(g[1])); m.add(box((-1, 13, 0), (.5, 13.5, 1.5)), flat(g[1])); m.add(box((-1.5, 11.5, -.5), (0, 12, 1)), flat(g[0]))
def kombucha(m):
    am = [(186, 92, 22), (208, 118, 36), (228, 150, 62)]; m.add(octa(3, .5, 7), soft(am)); m.add(octa(2, 7, 8.5), soft([(236, 200, 140), (244, 214, 164)])); m.add(octa(1, 8.5, 11), soft([(236, 200, 140), (244, 214, 164)])); m.glass(union(octa(3.5, 0, 7.5), octa(3, 7.5, 8.5), octa(2, 8.5, 9.5), octa(1.5, 9.5, 12.5)), (226, 192, 142, 100)); m.glass_paint(box((-8, 0, -8), (8, .5, 8)), (236, 210, 170, 150))
    m.paint(lambda X, Y, Z: (Y < 7) & (noise("kom", 1) > .93), flat((250, 212, 140))); m.glass_paint(box((1.5, .5, -8), (2, 7.5, 0)), (255, 248, 232, 120)); m.paint(octa(3, 6, 7), soft([(236, 200, 140), (244, 214, 164)]))
    m.add(octa(1.8, 12, 13), soft(WHITE[1:])); m.add(octa(1, 13, 14), soft(WHITE[2:])); m.paint(octa(2, 12, 12.5), flat((196, 60, 40))); s = STEEL[1]
    for x in (1.5, -2): m.add(box((x, 10, -.25), (x + .5, 13, .25)), flat(s))
    m.add(minus(octa(2, 10, 10.5), octa(1.5, 9, 11)), flat(s)); label(m, (-2, 1.5, -4), (2, 5.5, -3), c=(246, 240, 222)); m.paint(art(["    gg", "  gggg", " gggdg", " ggdgg", " gdgg ", " d    "], (-1.5, 2, -4), axis="z", thick=.5, chars="g"), flat((74, 150, 70))); m.paint(art(["    gg", "  gggg", " gggdg", " ggdgg", " gdgg ", " d    "], (-1.5, 2, -4), axis="z", thick=.5, chars="d"), flat((38, 92, 44)))
def lemonade_pitcher(m):
    l = palette("lemonade", 5, near=(240, 220, 90))[1:]; m.add(octa(4, 1, 6), soft(l)); m.add(octa(3.5, 6, 8), soft(l)); m.glass(minus(union(octa(4.5, 0, 6), octa(4, 6, 8.5), octa(3.5, 8.5, 12), box((3, 11, -1), (5, 12, 1))), octa(3, 8, 13), box((2, 11.5, -.5), (4.5, 13, .5))), CLEAR)
    m.glass_paint(box((-8, 0, -8), (8, 1, 8)), (226, 236, 226, 150)); m.glass_paint(box((-8, 11.5, -8), (8, 12, 8)), (232, 244, 250, 170)); m.glass_paint(box((2, 1, -8), (2.5, 11.5, 0)), (248, 253, 255, 125)); m.glass_paint(box((-8, 1, 1.5), (0, 11.5, 2)), (248, 253, 255, 90)); handle(m, -3.5, 4, 11, None, w=3.5, glass=(222, 238, 246, 165))
    def sl(X, Y, Z, x, y, q): return ((X - x) ** 2 + (Y - y) ** 2 <= q * q) & (Z < -2)
    m.cut(octa(3, 8, 9)); slices = ((0, 4.25),)
    for x, y in slices:
        m.paint(lambda X, Y, Z: sl(X, Y, Z, x, y, 2.1), flat((236, 170, 16))); m.paint(lambda X, Y, Z: sl(X, Y, Z, x, y, 1.65), flat((255, 252, 226))); m.paint(lambda X, Y, Z: sl(X, Y, Z, x, y, 1.5) & (np.abs(X - x) > .2) & (np.abs(Y - y) > .2), flat((250, 206, 40)))
    ice(m, 8, [(-1, -.8, 1, 10), (1.2, .9, 1.5, 20)])
def milkshake(m):
    p = [(228, 132, 160), (240, 154, 178), (248, 176, 196)]; b = (150, 206, 230, 190); m.glass(octa(2.5, 0, 1), b); m.glass(octa(1, 1, 2.5), b)
    glassy(m, 2.5, 3.5, 7.5, 10, [(5, p[:2]), (10, p[1:])], y=2.5, base=.5, tint=(190, 222, 238, 56)); t = whipped(m, 10, 3, 2); m.add(octa(1.5, t - 1.5, t + 1, cx=1), mat([(168, 18, 28), (200, 30, 38), (222, 50, 54)], grain=0, light=.9)); t -= .5; m.paint(box((1, t + .5, -2), (1.5, t + 1, -.5)), flat((252, 190, 190))); m.add(box((.5, t + 1.5, 0), (1, t + 2.5, .5)), flat((84, 120, 48))); m.add(box((0, t + 2, 0), (.5, t + 3, .5)), flat((84, 120, 48)))
    straw(m, -2.5, .5, 10, 15.5, (214, 40, 48), (252, 246, 240))
def smoothie(m):
    p = [(236, 132, 160), (244, 156, 180), (250, 180, 198), (255, 216, 226)]; glassy(m, 3, 4, 10, 8.5, [(4, p[:2]), (7, p[1:3]), (8.5, p[2:])], tint=(200, 226, 242, 30)); surface(m, 8.5, 3.4, p[2:])
    m.add(octa(3, 8.5, 9.5), soft([(255, 226, 234), (255, 240, 244)])); straw(m, -1, .5, 8, 14, (58, 160, 60), (86, 190, 80))
FOODS = {k.__name__: k for k in (americano, apple_cider, black_coffee, cafe_au_lait, cafe_mocha, cappuccino, caramel_macchiato, chai_tea, double_espresso, espresso, flat_white, hot_chocolate, irish_coffee, latte, macchiato, matcha_latte, pumpkin_spice_latte,
    red_eye, turkish_coffee, vienna_coffee, bubble_tea, cold_brew, dirty_matcha_latte, frappuccino, horchata, iced_coffee, iced_latte, iced_tea, kombucha, lemonade_pitcher, milkshake, nitro_cold_brew, smoothie)}
