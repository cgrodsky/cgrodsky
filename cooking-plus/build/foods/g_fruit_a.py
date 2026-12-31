from ware import *
# ------------------------------------------------ small helpers of this group: soft light from the top left front
_L = np.array((.42, .78, -.46))
def _px(A): return np.floor(A) + .5
def _pick(cols, v):
    c = np.array([rgb(k) for k in cols], float); return c[np.clip(np.floor(v * len(c)), 0, len(c) - 1).astype(int)]
def _soft(cols, normal, grain=.12, size=2, seed=1, coarse=True, bias=0.0):
    """colour of every cell by the way it faces (normal(X, Y, Z) -> three arrays)"""
    def f(X, Y, Z, k):
        if coarse: X, Y, Z = _px(X), _px(Y), _px(Z)
        n = normal(X, Y, Z); return _pick(cols, .5 + bias + .5 * (n[0] * _L[0] + n[1] * _L[1] + n[2] * _L[2]) + (noise(seed, size) - .5) * grain)
    return Mat(cols, grain=0, light=0, fn=f)
def _orb(m, c, r, cols, coarse=True, p=2, **k):
    """ball / egg with soft light"""
    r = r if isinstance(r, tuple) else (r, r, r)
    m.add(ellipsoid(c, r) if p == 2 else superell(c, r, p), _soft(cols, lambda X, Y, Z: ((X - c[0]) / r[0], (Y - c[1]) / r[1], (Z - c[2]) / r[2]), coarse=coarse, **k), coarse=coarse)
def _axis(pts, X, Y, Z):
    """nearest point of a line through pts -> (offset x, y, z, place along the line 0..1)"""
    best = np.full(X.shape, 1e9); out = [np.zeros(X.shape) for _ in range(4)]; n = len(pts) - 1
    for i, (a, b) in enumerate(zip(pts, pts[1:])):
        a, b = np.array(a, float), np.array(b, float); d = b - a; t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1] + (Z - a[2]) * d[2]) / max(d @ d, 1e-9), 0, 1)
        o = (X - a[0] - t * d[0], Y - a[1] - t * d[1], Z - a[2] - t * d[2]); q = o[0] ** 2 + o[1] ** 2 + o[2] ** 2; w = q < best; best = np.where(w, q, best)
        for k, v in enumerate((*o, (i + t) / n)): out[k] = np.where(w, v, out[k])
    return out
def _leaf(m, pts, w, cols, rib, y=.5, thick=.5):
    """flat leaf along a line on the ground plan: pts = (x, z) from stalk to tip, y = height or (stalk, tip)"""
    y = y if isinstance(y, tuple) else (y, y); (ax, az), (bx, bz) = pts; L = math.hypot(bx - ax, bz - az)
    def uv(X, Z): return ((X - ax) * (bx - ax) + (Z - az) * (bz - az)) / L ** 2, np.abs((X - ax) * (bz - az) - (Z - az) * (bx - ax)) / L
    def s(X, Y, Z):
        t, d = uv(X, Z); h = y[0] + (y[1] - y[0]) * np.clip(np.round(t * 3) / 3, 0, 1); return (t > 0) & (t < 1) & (d <= w * np.sin(np.pi * np.clip(t, 0, 1) ** .8) + .15) & (Y > h) & (Y < h + thick)
    m.add(s, Mat(cols, grain=.5, size=2, light=0, fn=lambda X, Y, Z, k: np.where((uv(X, Z)[1] < .36)[..., None], np.array(rgb(rib), float), k)))

# ------------------------------------------------ bananas: his picture (stalk at the top right, the belly on the ground)
YEL = [(176, 118, 20), (214, 158, 28), (238, 190, 40), (250, 212, 62), (255, 230, 104)]
def _bez(a, b, c, n=9): return [tuple((1 - t) ** 2 * a[i] + 2 * t * (1 - t) * b[i] + t * t * c[i] for i in range(3)) for t in [k / n for k in range(n + 1)]]
def _banana(m, a, b, c, r=1.8, seed=1):
    p = _bez(a, b, c); m.add(tube(p, [.7, .8, 1.25, r, r + .15, r + .15, r + .1, r, r * .8, .7]), _soft(YEL, lambda X, Y, Z: [v / r for v in _axis(p, X, Y, Z)[:3]], seed=seed, grain=.04, bias=.1), coarse=True)
def _hand(m, n):
    H = 11 if n < 3 else 12; top = (-4.5, H, .5)
    B = [((-2.6, -3.4, -1), (6.5, 4.5, -2.5)), ((-3.4, .2, .5), (6.5, 7.5, .5)), ((-3.4, 4, 2), (5.5, 10.5, 2.5)), ((-3, 8.4, 4), (4.5, 13.5, 4.5))]
    for i in range(n)[::-1]: _banana(m, top, *B[i], r=1.8 if n < 3 else 1.6, seed=i)
    for i in range(n): e = [math.floor(v) for v in B[i][1]]; m.add(box(tuple(e), tuple(v + 1 for v in e)), flat((92, 62, 26)))
    k = 0 if n == 1 else 1
    m.add(box((-5, H - 1.5, -k), (-4 + k, H + 1, 1)), mat([(168, 136, 38), (192, 160, 46)], light=0, size=2), coarse=True); m.add(box((-5, H + 1, -k), (-4 + k, H + 2, 1)), flat((104, 72, 30)), coarse=True)
def banana_1(m): _hand(m, 1)
def banana_2(m): _hand(m, 2)
def banana_3(m): _hand(m, 3)
def banana_4(m): _hand(m, 4)
def banana_peeled(m):
    CR = [(222, 188, 112), (240, 214, 146), (250, 232, 178), (255, 244, 206)]
    m.add(union(octa(2, 6, 13), octa(1.2, 13, 14, cut=2)), mat(CR, light=.35, grain=.0, fn=lambda X, Y, Z, k: np.where((np.abs(X + .5) < .5)[..., None], k * .94, k)), coarse=True)
    low = [(1.5, .5, 0), (.8, 3, 0), (0, 6, 0)]
    m.add(tube(low, [.9, 1.8, 2.3]), _soft(YEL, lambda X, Y, Z: [v / 2.2 for v in _axis(low, X, Y, Z)[:3]], grain=.05, bias=.08), coarse=True)
    m.add(box((1, 0, -1), (2, 1, 1)), flat((104, 72, 30)), coarse=True)
    def strip(dx, dz, *steps):                                           # a strip of peel: (from, to, foot, top); pale inside, yellow outside
        for a, b, y0, y1, pale in steps:
            t = box((min(dx * a, dx * b) - abs(dz), y0, min(dz * a, dz * b) - abs(dx)), (max(dx * a, dx * b) + abs(dz), y1, max(dz * a, dz * b) + abs(dx))); m.add(t, flat(YEL[2] if y1 > 4 else YEL[1]))
            if pale: m.paint(inter(t, box((-8, y1 - pale, -8), (8, y1, 8))), flat(CR[2]))
    strip(1, 0, (1, 3, 7, 8.5, .5), (3, 4, 6.5, 8, .5), (4, 5, 4, 7.5, .5), (4.5, 5.5, 2, 5, 0)); strip(-1, 0, (1, 3, 7, 8.5, .5), (3, 4, 6.5, 8, .5), (4, 5, 4.5, 7.5, .5), (4.5, 5.5, 3, 5, 0))
    strip(0, 1, (1, 3, 7, 8.5, .5), (3, 4, 5.5, 8, .5), (4, 5, 3, 6.5, .5)); strip(0, -1, (1, 3, 6.5, 8, .5), (2.5, 3.5, 5.5, 7, .5))

# ------------------------------------------------ fruit and vegetables
def avocado(m):
    SK = [(24, 42, 20), (36, 60, 26), (50, 80, 34), (68, 102, 44)]
    def egg(cx, y0, k=1.0):
        def w(Y): t = (Y - y0) / (11 * k); return np.where((t > 0) & (t < 1), k * np.where(t < .38, 4.5 * np.sqrt(np.clip(1 - ((.38 - t) / .38) ** 2, 0, 1)), 2.1 + 2.4 * (.5 + .5 * np.cos(np.pi * np.clip((t - .38) / .5, 0, 1)))) * np.where(t > .9, .72, 1), 0)
        return w
    w = egg(0, 0)
    def half(d, z1): return lambda X, Y, Z: (np.clip(X * X, 0, None) / np.maximum(w(Y) - d, .01) ** 2 + (Z / z1) ** 2 <= 1) & (Z > -.01) & (w(Y) > d + .3)
    m.add(half(0, 4.5), _soft(SK, lambda X, Y, Z: (X / 4.5, (Y - 5) / 5.5, -.5 + Z * 0), grain=.4, seed=4), coarse=True)
    m.cut(box((-8, 0, -1), (8, 16, 1))); m.add(lambda X, Y, Z: (np.abs(X) < w(Y)) & (Z > 0) & (Z < 1), flat(SK[1]))
    face = lambda d: lambda X, Y, Z: (np.abs(X) < w(Y) - d) & (w(Y - d) > 0) & (w(Y + d) > 0) & (Z < 1)
    m.paint(face(.5), flat((126, 166, 50))); m.paint(face(1.1), flat((176, 200, 84))); m.paint(face(1.8), mat([(222, 220, 124), (234, 230, 146)], size=2, light=0))
    P = [(84, 46, 22), (112, 64, 32), (142, 86, 46), (186, 128, 80)]; m.add(superell((0, 4, 0), (2.1, 2.1, 1.6), 2.6), _soft(P, lambda X, Y, Z: (X / 2, (Y - 4) / 2, Z / 1.6), grain=0, coarse=False))
def bell_pepper(m):
    C = [(122, 14, 12), (164, 20, 16), (204, 32, 22), (230, 48, 32), (248, 92, 70)]
    for sx, sz in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
        c = (2.2 * sx, 5, 2.2 * sz); r = (2.8, 5, 2.8)
        m.add(lambda X, Y, Z: superell(c, r, 2.8)(X, Y, Z) & ((np.abs(X) > 0)), _soft(C, lambda X, Y, Z: ((X - c[0]) / 2.8, (Y - 5) / 5.5, (Z - c[2]) / 2.8), grain=.06), coarse=True)
    m.cut(union(box((-1, 0, -8), (1, 16, -4)), box((-1, 0, 4), (1, 16, 8)), box((-8, 0, -1), (-4, 16, 1)), box((4, 0, -1), (8, 16, 1)))); m.paint(union(box((-1, 0, -8), (1, 9, 8)), box((-8, 0, -1), (8, 9, 1))), mat(C[1:4], light=1, grain=0)); g = [(40, 92, 28), (58, 122, 36), (84, 156, 50), (120, 190, 76)]
    m.add(union(box((-1, 8, -2), (1, 9.5, 2)), box((-2, 8, -1), (2, 9.5, 1))), mat(g[:3], light=0, size=2)); m.add(union(box((-.5, 9, -.5), (.5, 12, .5)), box((-1.5, 11.5, -.5), (.5, 12.5, .5))), mat(g[1:], light=.6))
def _grain_berry(m, c, h, r, cols, seed=1):
    """berry made of little balls, narrow at the foot"""
    n = int(h / 1.5); spots = []
    for j in range(n):
        y = c[1] + 1 + 1.5 * j; t = (y - c[1]) / h; R = (r - 1) * min(1, (t / .55) ** .5 if t < .55 else (1 - ((t - .55) / .75) ** 2) ** .5); k = max(int(round(2 * math.pi * R / 2.1)), 1)
        spots += [(c[0] + R * math.cos(2 * math.pi * (i + (j % 2) / 2) / k), y, c[2] + R * math.sin(2 * math.pi * (i + (j % 2) / 2) / k)) for i in range(k)]
    m.add(ellipsoid((c[0], c[1] + h * .55, c[2]), (r - .8, h * .42, r - .8)), flat(cols[0]))
    for x, y, z in spots:
        x, y, z = [round(v * 2) / 2 for v in (x, y, z)]; b = superell((x, y, z), (1.08,) * 3, 3.2)
        m.add(b, _soft(cols[:3], lambda X, Y, Z: (X - x, Y - y, Z - z), grain=0, coarse=False)); m.paint(box((x, y, z - 1), (x + .5, y + .5, z - .5)), flat(cols[3])); m.paint(box((x, y + .5, z - .5), (x + .5, y + 1, z)), flat(cols[3]))
LF = [(44, 96, 36), (62, 124, 46), (88, 154, 60)]
def blackberry(m):
    C = [(18, 14, 34), (36, 28, 62), (48, 40, 80), (134, 126, 186)]
    _grain_berry(m, (0, 0, 0), 8, 4.3, C)
    m.add(union(box((-2, 8, -1), (2, 8.5, 1)), box((-1, 8, -2), (1, 8.5, 2)), box((2, 8, -.5), (3.5, 9, .5)), box((-3.5, 8, -.5), (-2, 9, .5)), box((-.5, 8, -3.5), (.5, 9, -2)), box((-.5, 8, 2), (.5, 9, 3.5))), mat(LF, light=0, size=2)); m.add(box((-.5, 8, -.5), (.5, 10.5, .5)), mat(LF[1:], light=.6))
BLU = [(26, 40, 92), (38, 60, 128), (54, 84, 164), (78, 112, 194), (126, 158, 226)]
def _berries(m, spots, r, cols, crown, star):
    """round berries (x, y, z, side where the little crown sits); crown = half width of it"""
    for x, y, z, face in spots:
        m.add(superell((x, y, z), (r + .1,) * 3, 2.7), _soft(cols, lambda X, Y, Z: ((X - x) / r, (Y - y) / r, (Z - z) / r), grain=.05, coarse=False))
        q = lambda a, b, c: box((x - a, y + r - .5, z - b), (x + a, y + r, z + b)) if face == "up" else box((x - a, y + .5 - b, z - r), (x + a, y + .5 + b, z - r + .5))
        m.paint(q(crown, crown, 0) if crown > 1 else union(q(1, .5, 0), q(.5, 1, 0)), flat(cols[0] if crown > 1 else cols[1])); m.paint(q(.5, .5, 0) if crown > 1 else q(.5, .5, 0), flat(star))
def blueberry(m):
    _leaf(m, ((-.5, 2), (-7, 5)), 2, LF, (128, 180, 84), y=(5, 5.5), thick=1); _leaf(m, ((0, 3), (4, 7.5)), 1.7, LF, (128, 180, 84), y=(5, 4.5), thick=1)
    _berries(m, [(3.5, 2.5, 1, "up"), (-3.5, 2.5, 1, "front"), (0, 2.5, -3, "front"), (0, 6.5, .5, "up"), (0, 2.5, 4, "up")], 2.5, BLU, 1.5, BLU[2])
def cranberry(m):
    C = [(92, 6, 22), (136, 12, 30), (172, 20, 38), (194, 30, 46), (216, 60, 72)]; G = [(30, 88, 54), (44, 114, 66), (64, 140, 80)]
    _leaf(m, ((-1, 1), (-7, 4)), 1.7, G, (120, 184, 122), y=(5, 5.5), thick=1); _leaf(m, ((-2, 0), (-7.5, -2.5)), 1.5, G, (120, 184, 122), y=(3.5, 3), thick=1)
    _berries(m, [(3, 2, 1, "up"), (-2, 2, 2.5, "up"), (1.5, 2, -3, "front"), (-3, 2, -2, "front"), (0, 5.5, 0, "front")], 2, C, 1, (70, 10, 22))
def broccoli(m):
    D = [(20, 62, 30), (30, 86, 36), (42, 110, 42), (60, 136, 52), (88, 164, 68)]; S = [(112, 158, 64), (142, 188, 80), (168, 208, 102), (196, 224, 134)]
    m.add(octa(2, 0, 6), mat(S, light=.2, size=2, grain=.3), coarse=True)
    for x, z in ((4, -1.5), (-4, -1.5), (3, 3), (-3, 3), (0, -4)): m.add(tube([(0, 2.5, 0), (x * .9, 6.5, z * .9)], 1.1), mat(S[1:], light=-.4, grain=.2), coarse=True)
    for i, (x, y, z, r) in enumerate(((0, 8.5, 0, 3), (4.3, 8, -1, 2.7), (-4.3, 8, -1, 2.7), (3, 8, 3.8, 2.6), (-3, 8, 3.8, 2.6), (0, 7, -4, 2.7), (2.4, 10.4, .6, 2.6), (-2.4, 10.4, .8, 2.6), (0, 10.4, -2, 2.6))): _orb(m, (x, y, z), r, D, grain=0)
def _wrap(m, R, c, h0, h1, n, off, cols, rib, ry=None, seed=1):
    """n outer leaves round a head: a shell 1 px thick with a round top edge per leaf, a pale rib and pale rim"""
    ry = ry or R; an = lambda X, Z: (np.arctan2(Z - c[2], X - c[0]) - off + np.pi / n) % (2 * np.pi / n) - np.pi / n       # angle from the middle of the leaf
    top = lambda X, Z: h0 + (h1 - h0) * np.abs(np.cos(n / 2 * an(X, Z))) ** .7
    sh = lambda R, ry: minus(ellipsoid(c, (R, ry, R)), ellipsoid(c, (R - 1.1, ry - 1.1, R - 1.1))); s = inter(sh(R, ry), lambda X, Y, Z: Y < top(X, Z))
    def f(X, Y, Z, k):
        X, Y, Z = _px(X), _px(Y), _px(Z); d = np.abs(an(X, Z)) * R; k = _pick(cols, .25 + .45 * Y / h1 + (noise(seed, 4) - .5) * .1); k[Y > top(X, Z) - 1.2] = cols[-1]
        k[d < .75] = rib; k[d > np.pi / n * R - .8] = np.array(cols[0]) * .85; return k
    m.add(s, Mat(cols, fn=f), coarse=True)
def cabbage(m):
    G = [(112, 174, 84), (138, 198, 102), (162, 214, 122), (184, 228, 144)]; c = (0, 5.8, 0); V = (206, 240, 172)
    _orb(m, c, (4.6, 4.9, 4.6), G, grain=0)
    m.paint(lambda X, Y, Z: (Y > 6) & (np.abs(X) < 1) & (Z < 3), flat(V), coarse=True); m.paint(lambda X, Y, Z: (Y > 6) & (Z < 3) & (np.abs(np.abs(X) - 1.5 - (Z + 11 - Y) % 4) < .6) & (np.abs(X) < 4), flat(V), coarse=True)   # the top leaf: rib and side veins
    m.paint(lambda X, Y, Z: (Y > 6) & (Z > 2) & (Z < 3), flat((92, 156, 72)), coarse=True)                                                       # its edge
    _wrap(m, 6.1, (0, 6, 0), 2.5, 8.6, 5, -math.pi / 2, [(44, 108, 44), (62, 132, 54), (84, 156, 66), (150, 208, 116)], (170, 218, 136), ry=6, seed=4)
def cauliflower(m):
    C = [(200, 180, 134), (224, 208, 166), (242, 230, 196), (251, 244, 222), (255, 252, 240)]
    for x, y, z, r in ((0, 6, 0, 4.2), (3.2, 7, -2, 2), (-3.2, 7, -2, 2), (0, 6.6, -4, 2.1), (3.2, 7, 2.2, 2), (-3.2, 7, 2.2, 2), (0, 7, 4, 2), (1.6, 10, -.8, 2), (-1.8, 9.6, .9, 2)): _orb(m, (x, y, z), r, C, grain=.05, bias=.06)
    _wrap(m, 6.4, (0, 6.2, 0), 2, 7.5, 5, -math.pi / 2, [(36, 92, 42), (50, 114, 50), (68, 138, 60), (96, 166, 78)], (158, 206, 122), seed=5)
def cherry(m):
    R = [(104, 6, 28), (146, 12, 36), (184, 20, 44), (204, 34, 54)]; S = [(70, 104, 34), (96, 134, 44)]
    _orb(m, (3, 3, -1), 3, R, p=2.3, grain=.04); _orb(m, (-3.5, 3, 0), 3, R, p=2.3, grain=.04)
    m.paint(union(box((4, 4, -4), (5, 5, -2)), box((-2.5, 4, -3), (-1.5, 5, -1)), box((4, 5, -3), (5, 6, -2)), box((-2.5, 5, -2), (-1.5, 6, -1))), flat((246, 150, 156))); m.add(tube([(3, 5.5, -1), (2.2, 9, -.5), (-.5, 12, 0)], .6), mat(S, light=.9, grain=0)); m.add(tube([(-3.5, 5.5, 0), (-2.4, 9, 0), (-.5, 12, 0)], .6), mat(S, light=.9, grain=0)); m.add(box((-1.5, 12, -.5), (.5, 13, .5)), flat((110, 66, 34)))
    _leaf(m, ((-1, 0), (-7.5, -1)), 1.8, LF, (136, 186, 90), y=(11.5, 9.5), thick=1)
PO = [(108, 52, 20), (146, 76, 28), (184, 104, 38), (208, 128, 48), (232, 160, 76)]
def _pod(Y, h=12, w=4.4): t = Y / h; return np.where((t > 0) & (t < 1), w * np.sin(np.pi * np.clip(t, 0, 1) ** .9) ** .55, 0)
def cocoa_pod(m):
    def f(X, Y, Z, k):
        X, Y, Z = _px(X), _px(Y), _px(Z); v = .5 + .5 * (X / 4.5 * .5 + (Y - 6) / 6 * .4 - Z / 4.5 * .4); k = _pick(PO, v); a = np.cos(6 * np.arctan2(Z, X)); k[a > .55] = k[a > .55] * .7; return k
    s = lambda X, Y, Z: X ** 2 + Z ** 2 <= _pod(Y, 13, 4.2) ** 2; m.add(s, Mat(PO, fn=f), coarse=True)
    m.cut(lambda X, Y, Z: (np.cos(6 * np.arctan2(_px(Z), _px(X))) > .55) & (_px(X) ** 2 + _px(Z) ** 2 > np.maximum(_pod(_px(Y), 13, 4.2) - .9, 1.2) ** 2) & (Y > 1) & (Y < 12)); m.add(box((-.5, 12, -.5), (.5, 15, .5)), flat((84, 54, 28)))
def cocoa_pod_cut(m):
    s = lambda X, Y, Z: (X ** 2 + (Z * 1.1) ** 2 <= _pod(Y) ** 2) & (Z > 0)
    m.add(s, mat(PO[:4], light=.5, size=2, grain=.2), coarse=True); W = [(224, 208, 180), (242, 232, 212), (252, 246, 232)]
    m.paint(lambda X, Y, Z: (np.abs(X) < _pod(Y) - 1) & (Y > 1) & (Y < 11) & (Z < 1), mat(W, light=.3, size=2, grain=.1), coarse=True)
    for y in (2.5, 4.5, 6.5, 8.5):
        for x in (1.5, -1.5): m.add(box((x - .5, y, -.5), (x + .5, y + 1, 1)), mat([(74, 38, 22), (104, 58, 34)], light=.8, grain=0))
def coconut(m):
    H = [(62, 36, 22), (84, 52, 30), (106, 68, 40), (130, 88, 54), (154, 110, 72)]; c = (3.5, 4, 2.5)
    def fib(c, r):                                                       # hairs run from the eyes to the other end
        def f(X, Y, Z, k):
            u = np.floor((X - c[0]) * 1.0 + (Y - c[1]) * .5).astype(int) * 3 + np.floor((Z - c[2]) - (Y - c[1]) * .3).astype(int); v = .5 + .5 * ((X - c[0]) * _L[0] + (Y - c[1]) * _L[1] + (Z - c[2]) * _L[2]) / r; return _pick(H, v + ((u * 7919) % 5 - 2) * .06)
        return Mat(H, fn=f)
    m.add(ellipsoid(c, (4.2,) * 3), fib(c, 4.2), coarse=True); m.paint(union(box((1, 6, -8), (2, 7, 2)), box((3, 6, -8), (4, 7, 2)), box((2, 4, -8), (3, 5, 2))), flat((34, 20, 12)))
    h = (-3.5, 4, -2); d = lambda r: lambda X, Y, Z: ((X - h[0]) ** 2 + (Y - h[1]) ** 2 + (Z - h[2]) ** 2 <= r * r) & (Z > h[2] - 1.5)       # the open half faces the player
    m.add(d(4.1), fib(h, 4.1), coarse=True); fz = lambda b: lambda X, Y, Z: (Z > -8) & (Z < b)
    ci = lambda r: lambda X, Y, Z: (X - h[0]) ** 2 + (Y - h[1]) ** 2 <= r * r
    m.paint(inter(ci(3), fz(h[2] - .5)), flat((250, 250, 246))); m.cut(inter(ci(2.1), fz(h[2] - 1))); m.paint(inter(ci(2.1), fz(h[2] - .4)), mat([(188, 190, 186), (206, 208, 203), (224, 226, 220)], light=-1, grain=0))
def corn(m):
    K = [(198, 124, 14), (226, 158, 24), (244, 190, 40), (253, 212, 74), (255, 228, 116)]; r = lambda X: np.where(X < -3, 2.6 * np.sqrt(np.clip(1 - ((-3 - X) / 4.6) ** 2, 0, 1)), 2.6); y0 = 3
    def f(X, Y, Z, k):
        i, j = np.floor(X).astype(int), np.floor(Y).astype(int) + np.floor(Z).astype(int); return _pick(K, .12 + .1 * Y + .2 * ((i + j) % 2) - .03 * Z)
    m.add(lambda X, Y, Z: ((Y - y0) ** 2 + (Z ** 2) <= (r(X) + .1) ** 2) & (X > -7) & (X < 5), Mat(K, fn=f), coarse=True)
    G = [(66, 122, 36), (90, 150, 46), (118, 178, 62), (150, 204, 88)]
    st = lambda X, Y, Z, k: _pick(G, .3 + .1 * Y + .22 * (np.floor(Y + Z * 2) % 2))
    R = lambda X, a: 3.3 * np.sqrt(np.clip((X - a) / 3, 0, 1)) * np.where(X > 4, 1 - (X - 4) * .2, 1)
    m.add(lambda X, Y, Z: (X > -4) & (X < 7) & ((Y - y0) ** 2 + Z ** 2 <= 3.35 ** 2) & ((Y - y0) ** 2 + Z ** 2 > 2.6 ** 2 - 40 * (X > 4)) & ((X > 4) | (Y < .2 + (X + 3.5) * .8)) & ((Y - y0) ** 2 + Z ** 2 <= (3.35 - .8 * np.clip(X - 4, 0, 3)) ** 2), Mat(G, fn=st), coarse=True)
    m.add(box((6, 2, -1), (8, 4, 1)), mat(G[2:], light=0), coarse=True)
    for z, h in ((-1, 0), (1, 2)):                                        # two long leaves bend away at the sides
        p = [(5.5, 2.5 + h / 2, z * 1.5), (3, 2 + h, z * 3.6), (0, 2 + h * 1.6, z * 4.8), (-2.5, 1 + h * 1.6, z * 5.6)]; m.add(tube(p, [1.2, 1.5, 1.2, .5]), _soft(G, lambda X, Y, Z: [v / 1.3 for v in _axis(p, X, Y, Z)[:3]], grain=.1), coarse=True)
def cucumber(m):
    D = [(20, 66, 28), (30, 88, 34), (42, 110, 42), (62, 134, 52), (96, 164, 74)]; F = [(196, 222, 150), (214, 234, 174), (228, 242, 196)]; z0 = 1.5
    r = lambda X: np.where(X > 4, 2.6 * np.sqrt(np.clip(1 - ((X - 4) / 3.4) ** 2, 0, 1)), 2.6)
    def f(X, Y, Z, k):
        y, z = _px(Y) - 2.5, _px(Z) - z0; st = (np.floor(Y) + np.floor(Z)) % 2 == 0; return _pick(D, .4 + .12 * y - .05 * z + .17 * (st & (noise(6, 4)[:, :1, :1] > .25)))
    m.add(lambda X, Y, Z: ((Y - 2.5) ** 2 + (Z - z0) ** 2 <= r(X) ** 2) & (X < 7) & (X > -5), Mat(D, fn=f), coarse=True); m.add(box((7, 2, z0 - .5), (8, 3, z0 + .5)), flat((150, 170, 80)))
    def disc(c, ax, R=2.6, th=1):                                        # a slice: dark skin, pale inside, seeds in a ring
        o = [i for i in range(3) if i != ax]
        def d(rr, a=0, b=1): return lambda X, Y, Z: (lambda P: ((P[o[0]] - c[o[0]]) ** 2 + (P[o[1]] - c[o[1]]) ** 2 <= rr * rr) & (P[ax] > c[ax] + a) & (P[ax] < c[ax] + b))((X, Y, Z))
        m.add(d(R, 0, th), flat(D[3])); m.paint(d(R - .5, 0, th), flat(F[1])); m.paint(d(R - 1.1, 0, th), flat(F[2]))
        for a, b in ((1, -.5), (1, 0), (-1.5, -.5), (-1.5, 0), (-.5, 1), (0, 1), (-.5, -1.5), (0, -1.5)):
            if (a + b) % 1: continue
            lo = [0, 0, 0]; lo[ax] = c[ax]; lo[o[0]] = c[o[0]] + a; lo[o[1]] = c[o[1]] + b; hi = [v + .5 for v in lo]; hi[ax] = c[ax] + th; m.paint(box(lo, hi), flat((158, 184, 96)))
    disc((-5.5, 2.5, z0), 0, th=.5); disc((-2.5, 2.5, -3), 2); disc((3, 0, -4.5), 1)
FOODS = {k.__name__: k for k in (avocado, banana_1, banana_2, banana_3, banana_4, banana_peeled, bell_pepper, blackberry, blueberry, broccoli, cabbage, cauliflower, cherry, cocoa_pod, cocoa_pod_cut, coconut, corn, cranberry, cucumber)}
