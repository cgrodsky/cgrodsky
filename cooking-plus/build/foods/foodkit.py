#!/usr/bin/env python3
"""Small sculpting kit for the foods that can be put down (cp:placed_<name>).

A food is built from simple bodies (ellipsoid, box, cylinder, tube, ring, ...) in a grid of half-pixel cells
(a block is 16 px = 32 cells wide). Every cell has one colour, so a food looks like voxel art. The kit then
covers the solid with as few boxes as it can, cuts every box face its own piece of ONE texture and writes a
normal Blockbench project (.bbmodel, Bedrock format, texture inside) that opens in Blockbench.

Directions: y = up; the FRONT of a food looks to north = -z (that side turns to the player who puts it down).
Seen from the front +x is on the LEFT and -x on the RIGHT. x and z run -8..8, y 0..16, in px.

    m = Model("burger")
    m.add(cyl(0, 0, r=5, y0=1, y1=3), mat("bun"))          # later bodies win where they overlap
    m.paint(ellipsoid((0, 6, 0), (5, 1, 5)), SEEDS)        # recolours what is there, adds nothing
    m.cut(box((2, 0, -8), (8, 16, 0)))                     # takes away
    m.glass(cyl(0, 0, 3, 0, 10), (190, 215, 230, 90))      # see-through cells (only where nothing solid is)
"""
import base64, colorsys, hashlib, io, json, math, os, uuid
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ITEMS = os.path.join(HERE, "..", "..", "items")
N = 32                                             # cells per side; a cell is half a px
_c = (np.arange(N) + 0.5) / 2
GX, GY, GZ = np.meshgrid(_c - 8, _c, _c - 8, indexing="ij")
_c1 = np.floor(np.arange(N) / 2) + 0.5             # the same, but two cells share one px (coarse bodies)
CX, CY, CZ = np.meshgrid(_c1 - 8, _c1, _c1 - 8, indexing="ij")

# ---------------------------------------------------------------- bodies: functions (X, Y, Z) -> True where solid
def box(lo, hi): return lambda X, Y, Z: (X > lo[0]) & (X < hi[0]) & (Y > lo[1]) & (Y < hi[1]) & (Z > lo[2]) & (Z < hi[2])
def rbox(lo, hi, r=1.0):
    """box with rounded edges and corners"""
    def f(X, Y, Z):
        d = [np.maximum(np.maximum(lo[i] + r - P, P - (hi[i] - r)), 0) for i, P in enumerate((X, Y, Z))]
        return d[0] ** 2 + d[1] ** 2 + d[2] ** 2 <= r * r + 1e-6
    return f
def ellipsoid(c, r): return lambda X, Y, Z: ((X - c[0]) / r[0]) ** 2 + ((Y - c[1]) / r[1]) ** 2 + ((Z - c[2]) / r[2]) ** 2 <= 1
def superell(c, r, p=2.6):
    """between an ellipsoid (p=2) and a box (p large): plump shapes"""
    return lambda X, Y, Z: np.abs((X - c[0]) / r[0]) ** p + np.abs((Y - c[1]) / r[1]) ** p + np.abs((Z - c[2]) / r[2]) ** p <= 1
def cyl(cx, cz, r, y0, y1, rz=None, r1=None):
    """upright cylinder; rz = other radius along z (oval); r1 = radius at the top (cone / cup)"""
    def f(X, Y, Z):
        t = np.clip((Y - y0) / max(y1 - y0, 1e-6), 0, 1); a = r + ((r1 if r1 is not None else r) - r) * t; b = a * ((rz or r) / r)
        return (Y > y0) & (Y < y1) & (((X - cx) / np.maximum(a, 1e-6)) ** 2 + ((Z - cz) / np.maximum(b, 1e-6)) ** 2 <= 1)
    return f
def octa(r, y0, y1, r1=None, cx=0, cz=0, rz=None, cut=1.45):
    """upright eight-sided body (square with cut corners), the shape of the dishes on his poster; r1 = half width at the top"""
    def f(X, Y, Z):
        t = np.clip((Y - y0) / max(y1 - y0, 1e-6), 0, 1); a = r + ((r1 if r1 is not None else r) - r) * t; b = a * ((rz or r) / r)
        u, v = np.abs(X - cx) / np.maximum(a, 1e-6), np.abs(Z - cz) / np.maximum(b, 1e-6); return (Y > y0) & (Y < y1) & (u <= 1) & (v <= 1) & (u + v <= cut)
    return f
def ring(cx, cz, r_out, r_in, y0, y1): return minus(cyl(cx, cz, r_out, y0, y1), cyl(cx, cz, r_in, y0 - 1, y1 + 1))
def torus(c, R, r, squash=1.0):
    """lying ring (doughnut): R = to the middle of the tube, r = tube, squash < 1 = flatter"""
    return lambda X, Y, Z: (np.sqrt((X - c[0]) ** 2 + (Z - c[2]) ** 2) - R) ** 2 + ((Y - c[1]) / squash) ** 2 <= r * r
def tube(pts, r):
    """thick line through points; r = one radius or one per point (banana, sausage, noodle, handle)"""
    rs = list(r) if isinstance(r, (list, tuple)) else [r] * len(pts)
    def f(X, Y, Z):
        out = np.zeros(X.shape, bool)
        for (a, b, ra, rb) in zip(pts, pts[1:], rs, rs[1:]):
            a, b = np.array(a, float), np.array(b, float); d = b - a; L = max(d @ d, 1e-9)
            t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1] + (Z - a[2]) * d[2]) / L, 0, 1)
            out |= (X - a[0] - t * d[0]) ** 2 + (Y - a[1] - t * d[1]) ** 2 + (Z - a[2] - t * d[2]) ** 2 <= (ra + (rb - ra) * t) ** 2
        return out
    return f
def arc(c, R, a0, a1, n=8, plane="xz", lift=0.0):
    """points of an arc (degrees) for tube(); plane xz lies flat, xy stands facing front; lift = rise at both ends"""
    out = []
    for i in range(n + 1):
        t = i / n; a = math.radians(a0 + (a1 - a0) * t); u, v = R * math.cos(a), R * math.sin(a); up = lift * (2 * t - 1) ** 2
        out.append((c[0] + u, c[1] + up, c[2] + v) if plane == "xz" else (c[0] + u, c[1] + v, c[2]) if plane == "xy" else (c[0], c[1] + v, c[2] + u))
    return out
def wedge(cx, cz, r, y0, y1, a0, a1):
    """slice of a round cake: angles in degrees, 0 = +x, 90 = +z, -90 = front"""
    def f(X, Y, Z):
        a = (np.degrees(np.arctan2(Z - cz, X - cx)) - a0) % 360
        return (Y > y0) & (Y < y1) & ((X - cx) ** 2 + (Z - cz) ** 2 <= r * r) & (a <= (a1 - a0))
    return f
def prism(tri, z0, z1, axis="z"):
    """a flat polygon (points (u, v)) pushed along an axis: axis z -> (x, y), x -> (z, y), y -> (x, z)"""
    def f(X, Y, Z):
        U, V, W = {"z": (X, Y, Z), "x": (Z, Y, X), "y": (X, Z, Y)}[axis]; ins = np.zeros(X.shape, bool); k = len(tri)
        for i in range(k):
            (x1, y1), (x2, y2) = tri[i], tri[(i + 1) % k]
            if y1 == y2: continue
            ins ^= ((y1 > V) != (y2 > V)) & (U < (x2 - x1) * (V - y1) / (y2 - y1) + x1)
        return ins & (W > z0) & (W < z1)
    return f
def art(rows, at, axis="y", thick=1.0, px=0.5, chars=None):
    """pixel art as a flat body. rows: strings, first row = far edge (axis y, lying) or top (axis z, standing at the
    front). at = corner (lowest x, y, z). ' ' and '.' are empty; chars = only these letters."""
    H, W = len(rows), max(len(r) for r in rows)
    M = np.array([[(ch not in " .") and (chars is None or ch in chars) for ch in r.ljust(W)] for r in rows])
    def f(X, Y, Z):
        i = W - 1 - np.floor((X - at[0]) / px).astype(int)              # seen from the front the first letter is on the left (= +x)
        j, w = (np.floor((Z - at[2]) / px).astype(int), Y - at[1]) if axis == "y" else (H - 1 - np.floor((Y - at[1]) / px).astype(int), Z - at[2])
        if axis == "y": j = H - 1 - j                                  # first row = far from the player (+z)
        ok = (i >= 0) & (i < W) & (j >= 0) & (j < H) & (w > 0) & (w < thick)
        return ok & M[np.clip(j, 0, H - 1), np.clip(i, 0, W - 1)]
    return f
def union(*s): return lambda X, Y, Z: np.logical_or.reduce([f(X, Y, Z) for f in s])
def inter(*s): return lambda X, Y, Z: np.logical_and.reduce([f(X, Y, Z) for f in s])
def minus(a, *s): return lambda X, Y, Z: a(X, Y, Z) & ~np.logical_or.reduce([f(X, Y, Z) for f in s])
def move(s, dx=0, dy=0, dz=0): return lambda X, Y, Z: s(X - dx, Y - dy, Z - dz)
def turn(s, deg, axis="y", at=(0, 0, 0)):
    """a body turned about an axis through `at` (any angle: it is cut into cells afterwards)"""
    c, k = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    def f(X, Y, Z):
        x, y, z = X - at[0], Y - at[1], Z - at[2]
        if axis == "y": x, z = c * x + k * z, -k * x + c * z
        elif axis == "x": y, z = c * y + k * z, -k * y + c * z
        else: x, y = c * x + k * y, -k * x + c * y
        return s(x + at[0], y + at[1], z + at[2])
    return f
def scatter(shape_at, spots): return union(*[shape_at(*s) for s in spots])

# ---------------------------------------------------------------- colours
def rgb(h):
    if isinstance(h, str): h = h.lstrip("#"); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
    return tuple(int(v) for v in h[:3])
def shade(c, k):
    """k < 1 darker, k > 1 lighter; a little warmer when lighter and cooler when darker, like painted pixel art"""
    c = np.array(rgb(c), float); t = np.array((255, 250, 235) if k > 1 else (30, 16, 34), float); a = min(abs(k - 1), 1)
    return tuple(int(round(v)) for v in c * (1 - a) + t * a)
def ramp(c, dark=0.68, light=1.28, n=5):
    """n colours from dark to light around one colour"""
    ks = np.linspace(dark, 1, n // 2 + 1)[:-1].tolist() + [1] + np.linspace(1, light, n - n // 2)[1:].tolist()
    return [shade(c, k) for k in ks]
def _hash(a, b, c, seed):
    h = (a * 73856093) ^ (b * 19349663) ^ (c * 83492791) ^ (seed * 2654435761); h = (h ^ (h >> 13)) * 1274126177
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0
def noise(seed=1, size=1):
    """0..1 per cell; size = how many cells share one value (clusters)"""
    s = int(hashlib.md5(str(seed).encode()).hexdigest()[:6], 16); I = np.arange(N) // size
    a, b, c = np.meshgrid(I, I, I, indexing="ij"); return _hash(a.astype(np.int64), b.astype(np.int64), c.astype(np.int64), s)
class Mat:
    """colours of a body. colours: one colour (gets a ramp) or a list dark -> light.
    grain = how much the cells differ (0 = flat), size = size of the clusters, light = lighter toward the top of the
    body and darker toward its foot (0 = off), edge = the lowest layer darker."""
    def __init__(self, colours, grain=0.5, size=1, light=0.5, seed=1, fn=None):
        self.c = np.array([rgb(c) for c in (colours if isinstance(colours, list) else ramp(colours))], float)
        self.grain, self.size, self.light, self.seed, self.fn = grain, size, light, seed, fn
    def colours(self, mask):
        k = len(self.c) - 1; out = np.zeros(mask.shape + (3,))
        if not mask.any(): return out
        ys = np.where(mask.any(axis=(0, 2)))[0]; t = (np.arange(N) - ys[0]) / max(ys[-1] - ys[0], 1)
        v = 0.5 + (noise(self.seed, self.size) - 0.5) * self.grain + self.light * (t[None, :, None] - 0.55)
        out = self.c[np.clip(np.round(v * k), 0, k).astype(int)]
        if self.fn is not None:                                          # fn(X, Y, Z, colours) -> colours: stripes, spots ...
            r = self.fn(GX, GY, GZ, out.copy()); out = r if r is not None else out
        return out
def mat(colours, **k): return Mat(colours, **k)
def flat(c): return Mat([c], grain=0, light=0)
_pics = {}
def picture(name):
    """his own item picture (items/cp_<name>.png) as RGBA array"""
    if name not in _pics: _pics[name] = np.asarray(Image.open(os.path.join(ITEMS, "cp_%s.png" % name)).convert("RGBA"))
    return _pics[name]
def palette(name, n=6, box=None, near=None):
    """n colours of his item picture `name`, dark -> light. box = (x0, y0, x1, y1) only that part of the picture;
    near = only colours of about this colour (picks the bun out of a burger)."""
    a = picture(name); a = a if box is None else a[box[1]:box[3], box[0]:box[2]]; p = a[a[..., 3] > 200][:, :3].astype(float)
    if near is not None:
        d = np.abs(p - np.array(rgb(near))).sum(axis=1); p = p[d <= max(np.percentile(d, 25), 60)]
    if not len(p): raise ValueError("no colours: %s" % name)
    p = p[np.argsort(p @ (0.3, 0.59, 0.11))]; i = np.linspace(0.06, 0.94, n) * (len(p) - 1)
    return [tuple(int(v) for v in np.median(p[max(0, int(j - len(p) / (2 * n))):int(j + len(p) / (2 * n)) + 1], axis=0)) for j in i]

# ---------------------------------------------------------------- the model
class Model:
    def __init__(self, name): self.name = name; self.solid = np.zeros((N, N, N), bool); self.col = np.zeros((N, N, N, 3)); self.gl = np.zeros((N, N, N), bool); self.gcol = np.zeros((N, N, N, 4))
    def mask(self, shape, coarse=False): return shape(CX, CY, CZ) if coarse else shape(GX, GY, GZ)
    def add(self, shape, m, coarse=False):
        """coarse=True: the body is cut into whole px instead of half px (fewer boxes, chunkier)"""
        k = self.mask(shape, coarse); m = m if isinstance(m, Mat) else mat(m); self.col[k] = m.colours(k)[k]; self.solid |= k; self.gl &= ~k; return self
    def paint(self, shape, m, coarse=False):
        k = self.mask(shape, coarse) & self.solid; m = m if isinstance(m, Mat) else mat(m); self.col[k] = m.colours(k)[k]; return self
    def cut(self, shape, coarse=False): k = self.mask(shape, coarse); self.solid &= ~k; self.gl &= ~k; return self
    def glass(self, shape, rgba=(196, 220, 232, 95)):
        k = self.mask(shape) & ~self.solid; self.gl |= k; self.gcol[k] = rgba; return self
    def glass_paint(self, shape, rgba): k = self.mask(shape) & self.gl; self.gcol[k] = rgba; return self

DIRS = {"west": (0, -1), "east": (0, 1), "down": (1, -1), "up": (1, 1), "north": (2, -1), "south": (2, 1)}
def _shift(a, ax, s):
    out = np.zeros_like(a); src = [slice(None)] * 3; dst = [slice(None)] * 3
    if s > 0: src[ax] = slice(1, None); dst[ax] = slice(0, -1)
    else: src[ax] = slice(0, -1); dst[ax] = slice(1, None)
    out[tuple(dst)] = a[tuple(src)]; return out
def cover(solid, block, share):
    """boxes [(lo, hi)] in cells that together show every open face. share=True: boxes may overlap (same colours, so
    nothing can flicker); False: every cell in one box only (glass)."""
    if not solid.any(): return []
    todo = {f: solid & ~_shift(solid | block, ax, s) for f, (ax, s) in DIRS.items()}
    free = solid.copy(); out = []; left = sum(int(t.sum()) for t in todo.values()); cells_left = solid.copy()
    def integral(a): return np.pad(a.astype(np.int32), ((1, 0),) * 3).cumsum(0).cumsum(1).cumsum(2)
    def total(I, lo, hi):
        (a, b, c), (d, e, f) = lo, hi
        return int(I[d, e, f] - I[a, e, f] - I[d, b, f] - I[d, e, c] + I[a, b, f] + I[a, e, c] + I[d, b, c] - I[a, b, c])
    I = integral(free); rnd = np.random.RandomState(7)
    orders = [(0, 2, 1), (2, 0, 1), (0, 1, 2), (1, 0, 2), (2, 1, 0), (1, 2, 0)]
    while left > 0:
        T = {f: integral(t) for f, t in todo.items()}; openc = np.argwhere(np.logical_or.reduce(list(todo.values())))
        pick = openc[rnd.choice(len(openc), min(26, len(openc)), replace=False)]; best = None; seen = set()
        for p in pick:
            for o in orders:
                lo, hi = [int(v) for v in p], [int(v) + 1 for v in p]
                for ax in o:
                    for s in (1, -1):
                        while True:
                            l2, h2 = lo[:], hi[:]
                            if s > 0: h2[ax] += 1
                            else: l2[ax] -= 1
                            if l2[ax] < 0 or h2[ax] > N: break
                            q0, q1 = l2[:], h2[:]
                            if s > 0: q0[ax] = hi[ax]
                            else: q1[ax] = lo[ax]
                            if total(I, q0, q1) != (q1[0] - q0[0]) * (q1[1] - q0[1]) * (q1[2] - q0[2]): break
                            lo, hi = l2, h2
                key = (*lo, *hi)
                if key in seen: continue
                seen.add(key); gain = 0
                for f, (ax, s) in DIRS.items():
                    a, b = lo[:], hi[:]
                    if s > 0: a[ax] = hi[ax] - 1
                    else: b[ax] = lo[ax] + 1
                    gain += total(T[f], a, b)
                if best is None or gain > best[0]: best = (gain, lo, hi)
        _, lo, hi = best; out.append((lo, hi))
        for f, (ax, s) in DIRS.items():
            a, b = lo[:], hi[:]
            if s > 0: a[ax] = hi[ax] - 1
            else: b[ax] = lo[ax] + 1
            todo[f][a[0]:b[0], a[1]:b[1], a[2]:b[2]] = False
        if not share: free[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]] = False; I = integral(free)
        left = sum(int(t.sum()) for t in todo.values())
    return out

def smaller(p):
    """the same picture with as few dots as it takes (a face of one colour = one dot; 1 px voxels = one dot a px)"""
    for ax in (0, 1):
        n = p.shape[ax]
        for k in range(n, 1, -1):
            if n % k: continue
            q = p.take(range(0, n, k), axis=ax)
            if (np.repeat(q, k, axis=ax) == p).all(): p = q; break
    return p
def faces_of(boxes, solid, block, colour):
    """per box {face: RGBA picture as Blockbench shows it from outside}, only the faces that can be seen"""
    res = []
    for lo, hi in boxes:
        fs = {}
        for f, (ax, s) in DIRS.items():
            layer = hi[ax] - 1 if s > 0 else lo[ax]; nxt = layer + s; sl = [slice(lo[i], hi[i]) for i in range(3)]; sl[ax] = layer; me = colour[tuple(sl)]
            if 0 <= nxt < N:
                sn = sl[:]; sn[ax] = nxt
                if (solid | block)[tuple(sn)].all(): continue
            # me[a, b] with the two other axes in order; turned so that row 0 is the top and column 0 the left of the picture
            if f == "north": p = me.transpose(1, 0, 2)[::-1, ::-1]      # (x, y): seen from -z, x runs right to left
            elif f == "south": p = me.transpose(1, 0, 2)[::-1]
            elif f == "west": p = me[::-1]                              # (y, z): seen from -x, z runs left to right
            elif f == "east": p = me[::-1, ::-1]
            elif f == "up": p = me.transpose(1, 0, 2)                   # (x, z): seen from above, z runs downward
            else: p = me.transpose(1, 0, 2)[::-1]
            fs[f] = smaller(np.clip(np.round(p), 0, 255).astype(np.uint8))
        res.append(fs)
    return res

def pack(pics):
    """places the pieces in one picture; identical pieces share a place -> (image, [(x, y)])"""
    uniq = {}; order = []
    for p in pics:
        k = (p.shape, p.tobytes())
        if k not in uniq: uniq[k] = p
        order.append(k)
    keys = sorted(uniq, key=lambda k: (-k[0][0], -k[0][1], k[1]))
    for W, H in ((32, 32), (64, 32), (64, 64), (128, 64), (128, 128), (256, 128)):
        free = np.ones((H, W), bool); at = {}; ok = True
        for k in keys:
            h, w = k[0][:2]; found = None
            if h <= H and w <= W:
                J = np.pad((~free).astype(np.int32), ((1, 0), (1, 0))).cumsum(0).cumsum(1)
                s = J[h:, w:] - J[:-h, w:] - J[h:, :-w] + J[:-h, :-w] if h <= H and w <= W else None
                z = np.argwhere(s == 0)
                if len(z): found = z[0]
            if found is None: ok = False; break
            free[found[0]:found[0] + h, found[1]:found[1] + w] = False; at[k] = (int(found[1]), int(found[0]))
        if ok:
            im = np.zeros((H, W, 4), np.uint8)
            for k, (x, y) in at.items(): im[y:y + k[0][0], x:x + k[0][1]] = uniq[k]
            return Image.fromarray(im, "RGBA"), [at[k] for k in order]
    raise ValueError("the faces do not fit into 256 x 128: smaller or coarser bodies (coarse=True)")

MAX_PARTS = 110
def to_bbmodel(m):
    """-> the Blockbench project (dict)"""
    assert m.solid.any(), m.name + " is empty"
    ys = np.where((m.solid | m.gl).any(axis=(0, 2)))[0]; assert ys[0] == 0, "%s hovers: its lowest cell is at y %.1f" % (m.name, ys[0] / 2)
    rgba = np.concatenate([m.col, np.full(m.solid.shape + (1,), 255.0)], axis=3); none = np.zeros_like(m.solid)
    bs = cover(m.solid, none, True); fs = faces_of(bs, m.solid, none, rgba)
    if m.gl.any():
        # what is behind the glass is drawn (its own faces are "open" toward glass), the glass only where air is outside
        bg = cover(m.gl, m.solid, False); bs += bg; fs += faces_of(bg, m.gl, m.solid, m.gcol)
    keep = [i for i in range(len(bs)) if fs[i]]; bs = [bs[i] for i in keep]; fs = [fs[i] for i in keep]
    assert len(bs) <= MAX_PARTS, "%s needs %d boxes (at most %d): use coarse=True for its big bodies or simpler shapes" % (m.name, len(bs), MAX_PARTS)
    flatl = [(i, f) for i in range(len(bs)) for f in fs[i]]; im, at = pack([fs[i][f] for i, f in flatl]); where = dict(zip(flatl, at))
    uid = lambda s: str(uuid.UUID(hashlib.md5(("%s/%s" % (m.name, s)).encode()).hexdigest()))
    els = []
    for i, (lo, hi) in enumerate(bs):
        o = {}
        for f in ("north", "east", "south", "west", "up", "down"):
            if f in fs[i]:
                x, y = where[(i, f)]; h, w = fs[i][f].shape[:2]; o[f] = {"uv": [x, y, x + w, y + h], "texture": 0}
            else: o[f] = {"uv": [0, 0, 0, 0], "texture": None}
        g = lambda p: [p[0] / 2 - 8, p[1] / 2, p[2] / 2 - 8]
        els.append({"name": "part_%d" % (i + 1), "box_uv": False, "rescale": False, "locked": False, "from": g(lo), "to": g(hi), "autouv": 0, "color": i % 8,
                    "origin": [0, 0, 0], "faces": o, "type": "cube", "uuid": uid("part%d" % i)})
    buf = io.BytesIO(); im.save(buf, "PNG")
    return {"meta": {"format_version": "4.10", "model_format": "bedrock", "box_uv": False}, "name": m.name, "model_identifier": "cp_placed_" + m.name,
            "visible_box": [2, 2, 0.5], "resolution": {"width": im.size[0], "height": im.size[1]}, "elements": els,
            "outliner": [{"name": "root", "origin": [0, 0, 0], "color": 0, "uuid": uid("root"), "export": True, "isOpen": True, "locked": False, "visibility": True, "autouv": 0,
                          "children": [e["uuid"] for e in els]}],
            "textures": [{"name": "cp_placed_%s.png" % m.name, "folder": "", "namespace": "", "id": "0", "width": im.size[0], "height": im.size[1], "uv_width": im.size[0], "uv_height": im.size[1],
                          "particle": False, "render_mode": "default", "visible": True, "mode": "bitmap", "saved": False, "uuid": uid("tex"),
                          "source": "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()}]}

# ---------------------------------------------------------------- drawing a .bbmodel (reads the finished project, not the grid)
def draw(bb, size=220, yaw=205, pitch=32, zoom=None, mid=None, bg=(150, 160, 178)):
    """yaw 180 = straight from the front, 205 = a little from the side"""
    tx = np.asarray(Image.open(io.BytesIO(base64.b64decode(bb["textures"][0]["source"].split(",", 1)[1]))).convert("RGBA")).astype(float)
    bl = np.array([e["from"] for e in bb["elements"]], float); bh = np.array([e["to"] for e in bb["elements"]], float)
    if mid is None: mid = (bl.min(0) + bh.max(0)) / 2
    if zoom is None: zoom = size / (np.linalg.norm(bh.max(0) - bl.min(0)) * 1.0 + 0.5)
    yw, pt = math.radians(yaw), math.radians(pitch); d = np.array([-math.sin(yw) * math.cos(pt), -math.sin(pt), -math.cos(yw) * math.cos(pt)])
    right = np.cross(d, [0, 1, 0]); right /= np.linalg.norm(right); up = np.cross(right, d); ys, xs = np.mgrid[0:size, 0:size]
    o = (np.array(mid) - d * 60) + ((xs + .5 - size / 2) / zoom)[..., None] * right + ((size / 2 - ys - .5) / zoom)[..., None] * up
    layers = []
    for e, lo, hi in zip(bb["elements"], bl, bh):
        with np.errstate(divide="ignore", invalid="ignore"): t1 = (lo - o) / d; t2 = (hi - o) / d
        tn = np.minimum(t1, t2); ax = tn.argmax(2); t = tn.max(2); ok = t < np.maximum(t1, t2).min(2)
        if not ok.any(): continue
        rel = np.clip((o + t[..., None] * d - lo) / (hi - lo), 0, 0.9999); col = np.zeros((size, size, 4))
        for a, (neg, pos, k) in enumerate((("west", "east", 0.72), ("down", "up", 1.0), ("north", "south", 0.86))):
            f = pos if d[a] < 0 else neg; fd = e["faces"][f]
            if fd.get("texture") is None: continue
            u, v = {"north": (1 - rel[..., 0], 1 - rel[..., 1]), "south": (rel[..., 0], 1 - rel[..., 1]), "west": (rel[..., 2], 1 - rel[..., 1]), "east": (1 - rel[..., 2], 1 - rel[..., 1]),
                    "up": (rel[..., 0], rel[..., 2]), "down": (rel[..., 0], 1 - rel[..., 2])}[f]
            x0, y0, x1, y1 = fd["uv"]; sel = ok & (ax == a); px = tx[np.clip((y0 + v * (y1 - y0)).astype(int), 0, tx.shape[0] - 1), np.clip((x0 + u * (x1 - x0)).astype(int), 0, tx.shape[1] - 1)].copy()
            px[..., :3] *= k; col[sel] = px[sel]
        layers.append((np.where(ok & (col[..., 3] > 0), t, np.inf), col))
    img = np.zeros((size, size, 3)); img[:] = bg; T = np.stack([l[0] for l in layers]); C = np.stack([l[1] for l in layers])
    near = np.where(C[..., 3] > 250, T, np.inf).min(0); hit = np.isfinite(near); idx = np.where(C[..., 3] > 250, T, np.inf).argmin(0)
    img[hit] = np.take_along_axis(C, idx[None, ..., None], 0)[0][hit][:, :3]
    gl = [(T[i], C[i]) for i in range(len(layers)) if (C[i][..., 3] < 250).any() and np.isfinite(T[i][C[i][..., 3] < 250]).any()]
    if gl:
        GT = np.stack([np.where((c[..., 3] < 250) & (t < near), t, -1) for t, c in gl]); GC = np.stack([c for t, c in gl]); od = np.argsort(-GT, axis=0)
        for r in range(len(gl)):
            t = np.take_along_axis(GT, od[r][None], 0)[0]; c = np.take_along_axis(GC, od[r][None, ..., None], 0)[0]; a = np.where((t > 0)[..., None], c[..., 3:4] / 255, 0); img = img * (1 - a) + c[..., :3] * a
    return Image.fromarray(img.clip(0, 255).astype("uint8"))
def sheet(bbs, path, size=200, per=8, names=True, views=((205, 32),), same_scale=False):
    """one picture with every project in `bbs` ({name: project}); names=False hides the names (blind check)"""
    from PIL import ImageDraw
    h = 13; per = min(per, len(bbs)); rows = (len(bbs) + per - 1) // per; W = size * len(views)
    im = Image.new("RGB", (per * W, rows * (size + h)), (28, 28, 34)); dr = ImageDraw.Draw(im)
    for i, (n, bb) in enumerate(bbs.items()):
        x, y = (i % per) * W, (i // per) * (size + h)
        for k, (yw, pt) in enumerate(views): im.paste(draw(bb, size, yw, pt, zoom=size / 19 if same_scale else None, mid=(0, 5, 0) if same_scale else None), (x + k * size, y + h))
        dr.text((x + 3, y + 1), ("%s (%d)" % (n, len(bb["elements"]))) if names else "#%d" % (i + 1), fill=(255, 255, 255))
    im.save(path)
