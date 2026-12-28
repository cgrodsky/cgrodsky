import json, os, glob, shutil
HERE=os.path.dirname(os.path.abspath(__file__))
SH="/tmp/claude-0/s/072294912861/scratchpad/sheet225"
cells=[]
for b in (0,1,2):
    cells+=json.load(open(os.path.join(SH,f"band{b}_names.json")))
existing={os.path.basename(p)[3:-4] for p in glob.glob(os.path.join(HERE,"items","cp_*.png"))}
BLOCK_IDS={"blender","toaster","microwave","oven","teapot","fridge","vending","coffee","water_filter"}

# same-food-different-name -> canonical (texture overwrites canonical; no separate new item)
ALIAS={"banana_peeled":"peeled_banana","pizza":"pizza_whole","french_fries":"fries","bacon":"bacon_cooked"}
# near-identical duplicate cells to skip entirely (keep banana + banana_bunch)
DROP={"bananas","banana_bunch_large"}
# category -> (nutrition, saturation_modifier)
NUT={"fruit":(3,0.6),"vegetable":(2,0.6),"meat_seafood":(5,0.8),"prepared":(6,0.8),
     "bakery":(5,0.6),"dessert":(4,0.6),"drink":(4,0.6),"misc":(2,0.6)}

os.makedirs(os.path.join(HERE,"items"),exist_ok=True)
processed={}; new_items={}; overwritten=[]; collapsed=[]; dropped=[]
for c in cells:
    cid=c["id"]
    if cid=="unknown": continue
    if cid in DROP: dropped.append(cid); continue
    canon=ALIAS.get(cid,cid)
    if canon in BLOCK_IDS:
        raise SystemExit(f"COLLISION with block id: {canon} (from {cid})")
    if canon in processed:
        collapsed.append((cid,canon)); continue
    src=os.path.join(SH,f"c_{c['row']:02d}_{c['col']:02d}.png")
    if not os.path.exists(src): raise SystemExit(f"missing cell texture {src}")
    processed[canon]=src
    shutil.copy(src, os.path.join(HERE,"items",f"cp_{canon}.png"))
    if canon in existing:
        overwritten.append(canon)
    else:
        food=list(NUT.get(c["category"],(2,0.6))) if c.get("edible") else None
        new_items[canon]={"name":c["name"],"food":food,"drink":c["category"]=="drink"}
json.dump(new_items, open(os.path.join(HERE,"sheet_foods.json"),"w"), indent=1)
print(f"cells in:{len(cells)}  dropped:{len(dropped)}  collapsed(dups):{len(collapsed)}")
print(f"overwritten existing:{len(overwritten)} -> {sorted(overwritten)}")
print(f"NEW items created:{len(new_items)}")
print(f"collapsed pairs: {collapsed}")
cats={}
for v in new_items.values():
    pass
import collections
catcount=collections.Counter(c['category'] for c in cells if c['id'] not in DROP)
print("by category (all cells):", dict(catcount))
print("total items after merge (existing", len(existing),"+ new", len(new_items),") =", len(existing)+len(new_items))
