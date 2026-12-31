"""The changing parts of the Vending Machine's two screens, cut out of Cam's picture (cp_gui_vending.png).

Every piece is a copy of a part of his picture with some of his own pixels moved. Positions are pixels of the whole
picture. What he did not paint and how it is made from what he did:
  * a number: his letters stand on a grid (5 x 7 dots, a digit is 16-17 x 25 pixels). The digits 0 1 2 4 5 6 7 are lifted
    off their background as they are. 3 = the top of his 2 + the bottom of his 5, 9 = his 6 turned round, 8 = both.
  * another item picked: his green frame moves to its row, his grey frame of row 2 to the first row; the big picture
    is his small one enlarged on his own rays (behind the can the rays are carried on inwards from further out).
"""
from PIL import Image, ImageChops
import math

MAIN, RUN = (22, 555, 1030, 1300), (80, 1317, 947, 1812)          # the two windows
ITEMS = ["soda_can", "bottled_water", "chips", "chocolate_bar", "energy_drink"]
PRICES = [5, 4, 6, 7, 10]
ROW_Y = [(662, 772), (772, 884), (884, 995), (995, 1106), (1106, 1219)]      # each row with the dark lines around it
ROW_X = (60, 407)
ICON = [(92, 676, 146, 762), (92, 787, 146, 872), (84, 896, 154, 982), (78, 1007, 158, 1091), (92, 1119, 146, 1205)]
NAME = [(183, 686, 303, 712), (183, 797, 359, 823), (183, 907, 254, 938), (183, 1018, 367, 1044), (183, 1130, 354, 1158)]
VIEW = (516, 680, 760, 990)                                      # inside of the big picture's frame
VIEW_NAME, VIEW_CAN, VIEW_MID = (570, 692, 704, 726), (578, 748, 698, 956), (637, 848)
PRICE, PRICE_AT = (700, 1034, 752, 1076), (705, 1041)
CREDIT, CREDIT_AT = (886, 726, 950, 762), (892, 731)            # PAY WITH DIAMONDS
CHANGE, CHANGE_AT = (888, 1196, 950, 1232), (893, 1201)
PAY, PAY_AT = (222, 1462, 286, 1497), (228, 1467)               # the second window: YOU PAY
BACK, BACK_AT = (650, 1462, 714, 1497), (655, 1467)             # ... and CHANGE
RUN_TOP, RUN_TOP_MID = (396, 1396, 494, 1518), (444, 1456)
RUN_SLOT, RUN_SLOT_MID = (380, 1586, 508, 1674), (444, 1629)
RUN_BAR = (138, 1719, 723, 1740)                                 # the inside of the bar
RUN_SECS, RUN_SECS_AT = (516, 1753, 535, 1781), (521, 1758)
MSG = [(1066, 1604, 1592, 1666), (1066, 1669, 1592, 1731), (1066, 1734, 1592, 1795)]   # thank you / not enough / sold out
GW, GH, STEP = 17, 25, 20                                        # a digit, and from one digit to the next

def lum(im): return im.convert("L")

def _lift(im, box, dark=False):
    """a digit off its background: how much of the letter's colour each pixel holds (0..255)"""
    c = lum(im.crop(box)); bg = sorted([c.getpixel((x, y)) for x in range(c.width) for y in (0, c.height - 1)])[c.width]
    top = 40 if dark else 250
    return c.point([max(0, min(255, int(round(255.0 * (v - bg) / (top - bg))))) for v in range(256)])

class Digits:
    def __init__(self, im):
        at = {0: (241, 1168), 1: (221, 1168), 2: (891, 730), 4: (221, 836), 5: (221, 725), 6: (221, 946), 7: (221, 1057)}
        g = {d: _lift(im, (x - 1, y - 1, x + GW + 1, y + GH + 2)) for d, (x, y) in at.items()}
        W, H = GW + 2, GH + 3; dot = GH / 7.0; cut = lambda k: int(round(1 + dot * k)) + 1
        six = g[6]; nine = Image.new("L", (W, H)); nine.paste(six.transpose(Image.ROTATE_180), (0, 0))
        b0, b9 = six.getbbox(), nine.getbbox()
        nine = ImageChops.offset(nine, 0, _solid(six)[0] - _solid(nine)[0]); nine = ImageChops.offset(nine, _solid_x(six)[0] - _solid_x(nine)[0], 0)
        y3, y4 = cut(3), cut(4)
        three = g[2].copy(); three.paste(g[5].crop((0, y4, W, H)), (0, y4))
        mid = six.crop((0, _solid(six)[0], W, _solid(six)[0] + (y4 - y3)))                   # one row of his: the top bar of the 6
        three.paste(0, (0, y3, W, y4)); 
        dots = lambda x0, x1: (int(round(1 + 1 + dot * x0)), int(round(1 + 1 + dot * x1)))
        bar = six.crop((dots(1, 4)[0], y4 - (y4 - y3), dots(1, 4)[1], y4)); a, b = dots(1.7, 4)
        eight = nine.copy(); eight.paste(six.crop((0, y4, W, H)), (0, y4)); eight.paste(mid, (0, y3))
        three.paste(mid.crop((a, 0, b, y4 - y3)), (a, y3))
        g[9], g[3], g[8] = nine, three, eight; self.g = g
    def put(self, pic, at, d, colour=(250, 250, 250), shadow=None):
        m = self.g[d]
        if shadow: pic.paste(shadow, (at[0] - 1 + 2, at[1] - 1 + 2), m.point(lambda v: v * 6 // 10))
        pic.paste(colour, (at[0] - 1, at[1] - 1), m)

def _solid(m):
    rows = [y for y in range(m.height) if max(m.crop((0, y, m.width, y + 1)).get_flattened_data()) > 128]; return rows[0], rows[-1]
def _solid_x(m):
    cols = [x for x in range(m.width) if max(m.crop((x, 0, x + 1, m.height)).get_flattened_data()) > 128]; return cols[0], cols[-1]

def clean(im, box, src_x):
    """a part of his picture with nothing on it: one column of his own background, repeated"""
    c = im.crop((src_x, box[1], src_x + 1, box[3])); return c.resize((box[2] - box[0], box[3] - box[1]), Image.NEAREST)

def lift_item(im, k):
    """one item of the list without its background (RGBA): everything the plain dark ground does not reach"""
    b = ICON[k]; c = im.crop(b).convert("RGB"); W, H = c.size; px = c.load(); g = [px[x, y] for x in (0, W - 1) for y in range(H)]
    bg = tuple(sorted(p[i] for p in g)[len(g) // 2] for i in range(3)); near = lambda p: max(abs(p[i] - bg[i]) for i in range(3)) <= 11
    seen = set(); q = [(x, y) for x in range(W) for y in (0, H - 1)] + [(x, y) for y in range(H) for x in (0, W - 1)]
    while q:
        x, y = q.pop()
        if (x, y) in seen or not near(px[x, y]): continue
        seen.add((x, y)); q += [(i, j) for i, j in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)) if 0 <= i < W and 0 <= j < H]
    out = c.convert("RGBA"); a = Image.new("L", (W, H), 255); ap = a.load()
    for x, y in seen: ap[x, y] = 0
    # specks that are not part of the thing
    todo = {(x, y) for x in range(W) for y in range(H) if ap[x, y]}; parts = []
    while todo:
        p = [todo.pop()]; i = 0
        while i < len(p):
            x, y = p[i]; i += 1
            for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if n in todo: todo.remove(n); p.append(n)
        parts.append(p)
    parts.sort(key=len)
    for p in parts[:-1]:
        for x, y in p: ap[x, y] = 0
    out.putalpha(a); return out.crop(a.getbbox())

def rays(im):
    """the ground of the big picture without the can and the words: his rays, carried on inwards"""
    c = im.crop(VIEW).convert("RGB"); src = c.copy(); s = src.load(); p = c.load(); ox, oy = VIEW[:2]; cx, cy = VIEW_MID[0] - ox, VIEW_MID[1] - oy
    n = (VIEW_NAME[0] - ox, VIEW_NAME[1] - oy, VIEW_NAME[2] - ox, VIEW_NAME[3] - oy); k = (VIEW_CAN[0] - ox, VIEW_CAN[1] - oy, VIEW_CAN[2] - ox, VIEW_CAN[3] - oy)
    inside = lambda x, y, b: b[0] <= x < b[2] and b[1] <= y < b[3]
    for y in range(c.height):
        for x in range(c.width):
            if inside(x, y, k):
                dx, dy = (x - cx) or 0.5, y - cy; r = math.hypot(dx, dy); f = 1.0
                while True:
                    f += 1.5 / r; X, Y = int(round(cx + dx * f)), int(round(cy + dy * f))
                    if not (0 <= X < c.width and 0 <= Y < c.height): p[x, y] = s[2, 150]; break
                    if not inside(X, Y, k) and not inside(X, Y, n): p[x, y] = s[X, Y]; break
            elif inside(x, y, n):                                    # the words: between the row above them and the row below
                t = (y - n[1] + 1.0) / (n[3] - n[1] + 1); u, v = s[x, n[1] - 1], s[x, n[3]]; p[x, y] = tuple(int(round(u[i] * (1 - t) + v[i] * t)) for i in range(3))
    return c

def _put_mid(pic, thing, mid, box):
    pic.paste(thing, (mid[0] - box[0] - thing.width // 2, mid[1] - box[1] - thing.height // 2), thing)

def _big(t, f): return t.resize((int(round(t.width * f)), int(round(t.height * f))), Image.LANCZOS)

def view(im, k):
    pic = rays(im)
    _put_mid(pic, _big(lift_item(im, k), 2.25), VIEW_MID, VIEW)
    b = NAME[k]; m = _lift(im, b).point(lambda v: 0 if v < 40 else min(255, v * 5 // 4)); x = VIEW_MID[0] - VIEW[0] - m.width // 2; pic.paste((30, 30, 30), (x, 697 - VIEW[1] - 2), m)
    return pic

def _frame(im, frm, to, new_h):
    """the frame of row `frm` (its four edges and the line beside the picture) for a row `new_h` high"""
    y0, y1 = ROW_Y[frm]; x0, x1 = ROW_X; e = 10
    top, bottom = im.crop((x0, y0, x1, y0 + e)), im.crop((x0, y1 - e, x1, y1))
    side = lambda a, b: im.crop((a, y0 + e, b, y1 - e)).resize((b - a, new_h - 2 * e), Image.NEAREST)
    return top, bottom, side(x0, x0 + 12), side(166, 172), side(x1 - 9, x1)

def row(im, k, picked):
    """row k of the list with the green frame (picked) or the grey one"""
    y0, y1 = ROW_Y[k]; x0, x1 = ROW_X; p = im.crop((x0, y0, x1, y1)); h = y1 - y0
    if picked == (k == 0): return p
    top, bottom, left, line, right = _frame(im, 0 if picked else 1, k, h); e = 10
    p.paste(top, (0, 0)); p.paste(bottom, (0, h - e)); p.paste(left, (0, e)); p.paste(line, (166 - x0, e)); p.paste(right, (x1 - 9 - x0, e))
    return p

def digit(im, D, box, at, place, d, src_x, colour=(250, 250, 250), shadow=None, pair=True):
    """one digit place (0 or 1) of a number, painted over with his plain ground and then digit d (None = nothing)"""
    x0 = box[0] if place == 0 else at[0] + STEP - 2; x1 = at[0] + STEP - 2 if place == 0 else box[2]
    b = (x0, box[1], x1, box[3]) if pair else box; p = clean(im, b, src_x)
    if d is not None: D.put(p, (at[0] + STEP * place - b[0], at[1] - b[1]), d, colour, shadow)
    return p, b

def run_item(im, k, small):
    """the second window with item k: over the arrow (his can, or the small picture 1.35 times as big) or in the slot"""
    box, mid = (RUN_SLOT, RUN_SLOT_MID) if small else (RUN_TOP, RUN_TOP_MID); pic = clean(im, box, box[0]); t = lift_item(im, k)
    _put_mid(pic, _big(t, 0.95 if small else 1.35), mid, box); return pic

def bar_fill(im):
    """the inside of the bar, all of it green: one column of his green repeated"""
    x0, y0, x1, y1 = RUN_BAR; p = clean(im, RUN_BAR, 250); p.paste(im.crop((x0, y0, x0 + 8, y1)), (0, 0)); return p

def one_second(im):
    """"1s": the 1 of his "1." in place of the 2 of his "2s" """
    p = clean(im, RUN_SECS, RUN_SECS[2] - 2); m = _lift(im, (1270, 1055, 1283, 1074), dark=True); p.paste((38, 38, 38), (RUN_SECS_AT[0] - RUN_SECS[0] - 1, RUN_SECS_AT[1] - RUN_SECS[1] - 1), m); return p

MSG_BOX = (62, 580, 942, 646)                                    # where a message lies: over the window's title, up to its X
def message(im, n):
    """one of his three messages (its picture and its two lines) on its own ground, made as wide as the title"""
    b = MSG[n - 1]; w = MSG_BOX[2] - MSG_BOX[0]; h = MSG_BOX[3] - MSG_BOX[1]
    ground = im.crop((b[2] - 14, b[1] + 3, b[2] - 13, b[3] - 3)).resize((w, h), Image.BICUBIC); t = im.crop((b[0] + 6, b[1] + 3, b[0] + 420, b[3] - 3))
    ground.paste(t, ((w - t.width) // 2, (h - t.height) // 2)); return ground

def window(im, box):
    """one of the two windows with nothing around it: the chequered ground outside its round corners is see-through"""
    c = im.crop(box).convert("RGBA"); W, H = c.size; px = c.load(); q = [(0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1)] + [(x, y) for x in range(W) for y in (0, H - 1)] + [(x, y) for y in range(H) for x in (0, W - 1)]; seen = set()
    while q:
        x, y = q.pop()
        if (x, y) in seen or min(px[x, y][:3]) < 120: continue
        seen.add((x, y)); q += [(i, j) for i, j in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)) if 0 <= i < W and 0 <= j < H]
    for x, y in seen: px[x, y] = px[x, y][:3] + (0,)
    return c
