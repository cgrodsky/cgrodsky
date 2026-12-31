#!/usr/bin/env python3
"""Builds the food models (.bbmodel) from the group files g_*.py in this folder.
    python3 make_foods.py                                all -> cooking-plus/food-bbmodels/<name>.bbmodel
    python3 make_foods.py --check                        only says whether those files are what the group files give
    python3 make_foods.py --group g_cups --sheet a.png   builds one group, writes no model, draws it
        [--only latte,mocha] [--blind] [--per 6] [--size 220]"""
import argparse, glob, importlib, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); OUT = os.path.join(HERE, "..", "..", "food-bbmodels")
from foodkit import *
def groups(): return sorted(os.path.basename(p)[:-3] for p in glob.glob(os.path.join(HERE, "g_*.py")))
def build(group, only=None):
    out = {}
    for name, fn in importlib.import_module(group).FOODS.items():
        if only and name not in only: continue
        m = Model(name); fn(m)
        try: out[name] = to_bbmodel(m)
        except (AssertionError, ValueError) as e: print("FAULT", name + ":", e)
    return out
if __name__ == "__main__":
    a = argparse.ArgumentParser(); [a.add_argument(x) for x in ("--group", "--only", "--sheet")]; a.add_argument("--blind", action="store_true"); a.add_argument("--check", action="store_true")
    a.add_argument("--per", type=int, default=6); a.add_argument("--size", type=int, default=220); o = a.parse_args(); allm = {}
    from concurrent.futures import ProcessPoolExecutor
    gs = [o.group] if o.group else groups()
    with ProcessPoolExecutor() as ex: built = list(ex.map(build, gs, [o.only.split(",") if o.only else None] * len(gs)))
    for r in built:
        twice = set(r) & set(allm); assert not twice, ("two groups build", twice); allm.update(r)
    for n, b in allm.items() if o.group else (): print("%-22s %3d parts, texture %d x %d" % (n, len(b["elements"]), b["resolution"]["width"], b["resolution"]["height"]))
    if o.sheet: sheet(allm, o.sheet, o.size, o.per, names=not o.blind, views=((205, 32), (180, 8)))
    if not o.group and not o.only:
        os.makedirs(OUT, exist_ok=True); bad = []
        for n, b in allm.items():
            p = os.path.join(OUT, n + ".bbmodel"); t = json.dumps(b, separators=(",", ":"))
            if o.check: bad += [n] if not os.path.exists(p) or open(p).read() != t else []
            else: open(p, "w").write(t)
        print(len(allm), "models", ("different: %s" % bad if bad else "all as they should be") if o.check else "written"); sys.exit(1 if bad else 0)
