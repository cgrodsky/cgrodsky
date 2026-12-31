"""Empty dishes (v0.20.5) - the same plate, bowl, mug and glass the foods are served in - and the plate with a drink
spilled over it, once per colour. Up to v0.20.4 these four blocks were closed boxes without an inside."""
from foodkit import *
from ware import *
from g_drinks import china, handle, glassy, CLEAR
import g_bowls
def plate_(m): plate(m)
def bowl_(m):
    w = [(206, 206, 202), (232, 232, 229), (246, 246, 243)]
    m.add(octa(3, 0, 1), mat(w[:2], light=0, grain=0)); m.add(octa(5, 1, 3), mat(w[1:], light=0, grain=.2, size=4)); m.add(octa(6, 3, 5), mat(w[1:], light=0, grain=.2, size=4))
    m.cut(octa(5, 3, 6)); m.cut(octa(4, 2, 4)); m.paint(octa(4, 1.5, 2), flat(w[0])); m.paint(minus(octa(5, 2.5, 5), octa(4, 0, 9)), flat(w[1]))
def mug_(m):
    b = [(176, 112, 74), (196, 130, 90), (214, 150, 108)]                    # the brown of his mug
    m.add(octa(3.5, 0, 7), china(b[1:])); m.paint(octa(4, 0, 1), flat((122, 72, 42))); m.paint(minus(octa(4, 6.5, 7), octa(3, 0, 9)), flat((232, 184, 146))); m.cut(octa(3, 1, 8)); m.paint(octa(3, .5, 1), flat(b[0])); handle(m, -3.5, 1.5, 6, [(122, 72, 42)] + b)
def drinking_glass_(m):
    t = (150, 206, 222, 80); m.add(octa(2.5, .5, 1), flat((110, 172, 190))); m.glass(minus(octa(3, 0, 10, r1=3.5), octa(2.5, 1, 11, r1=3)), t); m.glass_paint(box((-8, 0, -8), (8, 1, 8)), (110, 172, 190, 170)); m.glass_paint(box((-8, 9.5, -8), (8, 10, 8)), (214, 240, 248, 190))
    m.glass_paint(box((1, 1, -8), (1.5, 9.5, 0)), (246, 252, 255, 140))
SPILLS = {"coffee": [(46, 26, 16), (66, 38, 24), (104, 66, 42)], "tan": [(164, 118, 78), (190, 144, 100), (224, 188, 148)], "amber": [(166, 78, 20), (196, 102, 30), (232, 152, 70)],
          "red": [(150, 26, 22), (190, 40, 30), (232, 96, 72)], "orange": [(206, 104, 22), (232, 134, 36), (252, 186, 92)], "yellow": [(222, 186, 50), (240, 212, 84), (253, 240, 160)],
          "green": [(88, 134, 50), (116, 164, 66), (168, 206, 112)], "pink": [(214, 92, 134), (238, 128, 162), (252, 188, 206)], "blue": [(38, 112, 176), (54, 148, 202), (128, 206, 236)],
          "white": [(222, 220, 212), (240, 238, 230), (255, 255, 252)], "water": [(70, 136, 202), (96, 164, 222), (170, 214, 244)]}
def spill(c):
    def f(m):
        """a pool that fills the plate, runs over the rim in three places and lies on the table there"""
        plate(m); liquid = mat([c[1]], light=0, grain=0, fn=lambda X, Y, Z, k: np.where((noise(5, 3) > .8)[..., None], np.array(c[0], float), np.where(((noise(8, 2) > .93) & (Y > 1))[..., None], np.array(c[2], float), k)))
        m.add(C2(octa(6, 1, 1.5, cut=1.75)), liquid)
        for lo, hi in (((-3, 1, -7), (1, 2, -5)), ((5, 1, -1), (7, 2, 3)), ((-7, 1, 2), (-5, 2, 4))): m.add(box(lo, hi), liquid)
        for lo, hi in (((-3, 0, -8), (1, 1.5, -7)), ((7, 0, -1), (8, 1.5, 3)), ((-8, 0, 2), (-7, 1.5, 4)), ((-5, 0, -8), (3, .5, -7)), ((-4, 0, -7.5), (2, .5, -6)), ((7, 0, -3), (8, .5, 5)), ((-8, 0, 1), (-7, .5, 5)), ((4, 0, -8), (5, .5, -7))): m.add(box(lo, hi), liquid)
    return f
def C2(s): return lambda X, Y, Z: s(np.floor(X) + .5, Y, np.floor(Z) + .5)
FOODS = {"ware_plate": plate_, "ware_bowl": bowl_, "ware_mug": mug_, "ware_drinking_glass": drinking_glass_, **{"spill_" + n: spill(c) for n, c in SPILLS.items()}}
