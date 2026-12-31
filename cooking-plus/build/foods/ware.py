"""Plates, bowls, cups, glasses, jars and bottles for the foods, so that all of them look like one set.
Each function adds the dish to the model and returns the height (px) where the food starts / its surface lies."""
from foodkit import *
WHITE = [(168, 168, 164), (206, 206, 202), (232, 232, 229), (250, 250, 248)]
CREAM = [(170, 152, 126), (206, 190, 164), (232, 220, 198), (248, 240, 224)]
WOOD = [(92, 56, 30), (122, 78, 44), (150, 100, 60), (176, 124, 78)]
METAL = [(92, 96, 104), (134, 140, 148), (176, 182, 190), (214, 220, 226)]
GLASS = (206, 228, 240, 52)
def plate(m, r=7, c=WHITE, rim=None):
    """square plate with cut corners (his poster); food stands on y = 1, inside about r - 1.5"""
    m.add(octa(r - 1, 0, 1, cut=1.75), mat(c[1:], light=0, grain=.3, size=4)); m.add(minus(octa(r, .5, 1.5, cut=1.75), octa(r - 1, 0, 2, cut=1.75)), mat(rim or c[1:], light=0, grain=.3, size=4)); return 1.0
def square_plate(m, w=12, d=12, c=WHITE):
    m.add(box((-w / 2, 0, -d / 2), (w / 2, 1, d / 2)), mat(c, light=0, grain=.3)); m.add(minus(box((-w / 2, 1, -d / 2), (w / 2, 1.5, d / 2)), box((-w / 2 + 1, 0, -d / 2 + 1), (w / 2 - 1, 2, d / 2 - 1))), mat(c[1:], light=0, grain=.2)); return 1.0
def board(m, w=13, d=9, c=WOOD):
    """wooden board; food stands on y = 1"""
    m.add(box((-w / 2, 0, -d / 2), (w / 2, 1, d / 2)), mat(c, light=0, fn=lambda X, Y, Z, k: np.where((np.floor(Z * 2) % 4 == 0)[..., None], k * .86, k))); return 1.0
def bowl(m, food, r=5.5, h=5, c=WHITE, fill=None, stripe=None):
    """round bowl filled with `food` (Mat); fill = height of the surface (default h - 1); toppings go on that height"""
    fill = h - 1 if fill is None else fill
    m.add(octa(r * .55, 0, 1), mat(c[:-1], light=0, grain=.2, size=2)); m.add(octa(r * .72, .5, h, r1=r), mat(c, light=.4, grain=.25, size=2))
    if stripe is not None: m.paint(box((-8, h - 2, -8), (8, h - 1, 8)), flat(stripe))
    m.cut(octa(r - 1, fill, h + 1)); m.paint(octa(r - 1, fill - .5, fill), food); return fill
def mug(m, drink, r=3, h=6, c=WHITE, handle=True, saucer=False, fill=None):
    """cup with a handle on the viewer's right; returns the height of the drink (foam, cream ... go on top)"""
    y = 0
    if saucer: m.add(octa(5, 0, .5), mat(c[1:], light=0, grain=0)); m.add(minus(octa(5.5, .5, 1), octa(4.5, 0, 2)), mat(c[1:], light=0, grain=0)); y = .5
    m.add(octa(r, y, y + h), mat(c, light=.35, grain=.2, size=2)); f = y + h - 1 if fill is None else fill
    m.cut(octa(r - .5, f, y + h + 1)); m.paint(octa(r - .5, f - .5, f), drink)
    if handle:
        a, b = y + h * .25, y + h * .8; m.add(minus(box((-r - 2, a, -.5), (-r + .6, b, .5)), box((-r - 1.2, a + .8, -1), (-r, b - .8, 1))), mat(c[:-1], light=0, grain=.2))
    return f
def tall_glass(m, drink, r=2.8, h=10, fill=None, r1=None, straw=None, base=.5, wall=.5, tint=GLASS):
    """see-through glass with the drink (Mat) in it; straw = colour or list of 2 colours (striped). returns the height of the drink"""
    fill = h - 1.5 if fill is None else fill; r1 = r1 or r + .5
    m.add(octa(r - wall, base, fill, r1=r - wall + (r1 - r) * fill / h), drink)
    if straw is not None:
        cs = straw if isinstance(straw, list) else [straw]
        m.add(box((-1.5, fill - .5, 0), (-.5, h + 3, 1)), mat([cs[0]], grain=0, light=0, fn=lambda X, Y, Z, k: np.where((np.floor(Y) % 2 == 0)[..., None], np.array(rgb(cs[-1]), float), k)))
    m.glass(minus(octa(r, 0, h, r1=r1), octa(r - wall, fill, h + 1, r1=r1 - wall)), tint); return fill
def jar(m, content, r=3.5, h=7, lid=METAL, label=None, label_c=(244, 238, 220), tint=GLASS, square=False):
    """glass jar with a lid; label = pixel art rows (list of strings) in colour `label_c` on the front"""
    inner = rbox((-r + .5, .5, -r + .5), (r - .5, h - 1, r - .5), .8) if square else octa(r - .5, .5, h - 1); outer = rbox((-r, 0, -r), (r, h, r), .8) if square else octa(r, 0, h)
    m.add(inner, content); m.glass(outer, tint); m.add(octa(r - .4, h - .5, h + 1.5) if not square else box((-r + .5, h - .5, -r + .5), (r - .5, h + 1.5, r - .5)), mat(lid, light=.3, grain=.2)); return h + 1.5
def bottle(m, content, r=2.5, h=7, neck=1, neck_h=3, cap=(200, 40, 36), glass=True, tint=GLASS):
    """bottle with a neck and a cap"""
    if glass: m.add(octa(r - .5, .5, h - .5), content); m.glass(union(octa(r, 0, h), octa(r, h, h + 1, r1=neck), octa(neck, h + 1, h + neck_h)), tint)
    else: m.add(union(octa(r, 0, h), octa(r, h, h + 1, r1=neck), octa(neck, h + 1, h + neck_h)), content)
    m.add(octa(neck + .3, h + neck_h - .5, h + neck_h + 1), mat(cap, light=.3)); return h + neck_h + 1
def label(m, lo, hi, c=(244, 238, 220), art_rows=None, art_c=(180, 40, 36), at=None):
    """paper label glued on: a box (half a px thick at the front) with a little picture on it"""
    m.add(box(lo, hi), mat([shade(c, .9), c], light=0, grain=.2))
    if art_rows: m.paint(art(art_rows, at or (lo[0] + .5, lo[1] + .5, lo[2]), axis="z", thick=.5), flat(art_c))
