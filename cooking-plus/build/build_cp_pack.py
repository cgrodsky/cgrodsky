import json, os, shutil, zipfile

HERE=os.path.dirname(os.path.abspath(__file__))
OUT_BP=os.path.join(HERE,"CookingPlus_BP")
OUT_RP=os.path.join(HERE,"CookingPlus_RP")
for d in (OUT_BP,OUT_RP):
    if os.path.exists(d): shutil.rmtree(d)
os.makedirs(os.path.join(OUT_BP,"blocks")); os.makedirs(os.path.join(OUT_BP,"scripts"))
os.makedirs(os.path.join(OUT_RP,"models","blocks")); os.makedirs(os.path.join(OUT_RP,"textures","blocks")); os.makedirs(os.path.join(OUT_RP,"texts"))

BP_HEADER="c0face01-0001-4a10-9b00-c00000000001"
BP_DATA  ="c0face01-0002-4a10-9b00-c00000000002"
BP_SCRIPT="c0face01-0003-4a10-9b00-c00000000003"
RP_HEADER="c0face01-0004-4a10-9b00-c00000000004"
RP_MOD   ="c0face01-0005-4a10-9b00-c00000000005"
VER=[0,1,0]; ENG=[1,21,80]

# ---- BP manifest ----
bp_manifest={"format_version":2,
 "header":{"name":"Cooking Plus","description":"Cooking Plus — animated kitchen machines (beta).","uuid":BP_HEADER,"version":VER,"min_engine_version":ENG},
 "modules":[
   {"type":"data","uuid":BP_DATA,"version":VER},
   {"type":"script","language":"javascript","uuid":BP_SCRIPT,"version":VER,"entry":"scripts/main.js"}],
 "dependencies":[
   {"module_name":"@minecraft/server","version":"beta"},
   {"module_name":"@minecraft/server-ui","version":"beta"},
   {"uuid":RP_HEADER,"version":VER}]}
json.dump(bp_manifest, open(os.path.join(OUT_BP,"manifest.json"),"w"), indent=1)

# ---- RP manifest ----
rp_manifest={"format_version":2,
 "header":{"name":"Cooking Plus Resources","description":"Cooking Plus — block models & textures.","uuid":RP_HEADER,"version":VER,"min_engine_version":ENG},
 "modules":[{"type":"resources","uuid":RP_MOD,"version":VER}]}
json.dump(rp_manifest, open(os.path.join(OUT_RP,"manifest.json"),"w"), indent=1)

# ---- script ----
shutil.copy(os.path.join(HERE,"cp_main.js"), os.path.join(OUT_BP,"scripts","main.js"))

# ---- blender block (strip placement_direction, simple menu_category) ----
bl=json.load(open(os.path.join(HERE,"cp_blender.block.json")))
comp=bl["minecraft:block"]["components"]
comp.pop("minecraft:placement_direction",None)
bl["minecraft:block"]["description"]["menu_category"]={"category":"items"}
json.dump(bl, open(os.path.join(OUT_BP,"blocks","cp_blender.json"),"w"), indent=1)

# ---- toaster block (animated, cp:anim 0..4) ----
tb=json.load(open(os.path.join(HERE,"cp_toaster.block.json")))
tb["minecraft:block"]["description"]["menu_category"]={"category":"items"}
json.dump(tb, open(os.path.join(OUT_BP,"blocks","cp_toaster.json"),"w"), indent=1)

# ---- microwave block (animated, cp:anim 0..4) ----
mb=json.load(open(os.path.join(HERE,"cp_microwave.block.json")))
mb["minecraft:block"]["description"]["menu_category"]={"category":"items"}
json.dump(mb, open(os.path.join(OUT_BP,"blocks","cp_microwave.json"),"w"), indent=1)

# ---- oven/stove block (animated, cp:anim 0..4: off->low->high->high->low) ----
ob=json.load(open(os.path.join(HERE,"cp_oven.block.json")))
ob["minecraft:block"]["description"]["menu_category"]={"category":"items"}
json.dump(ob, open(os.path.join(OUT_BP,"blocks","cp_oven.json"),"w"), indent=1)

# ---- teapot block (animated, cp:anim 0..4: steam rises as it brews) ----
tp=json.load(open(os.path.join(HERE,"cp_teapot.block.json")))
tp["minecraft:block"]["description"]["menu_category"]={"category":"items"}
json.dump(tp, open(os.path.join(OUT_BP,"blocks","cp_teapot.json"),"w"), indent=1)

# ---- fridge block (animated, cp:anim 0..4: door swings open) ----
fr=json.load(open(os.path.join(HERE,"cp_fridge.block.json")))
fr["minecraft:block"]["description"]["menu_category"]={"category":"items"}
json.dump(fr, open(os.path.join(OUT_BP,"blocks","cp_fridge.json"),"w"), indent=1)

# ---- vending block (static) ----
vend={"format_version":"1.21.80","minecraft:block":{
  "description":{"identifier":"cp:vending","menu_category":{"category":"items"}},
  "components":{
    "minecraft:geometry":"geometry.cp_vending",
    "minecraft:material_instances":{"*":{"texture":"cp_vending","render_method":"alpha_test","face_dimming":True,"ambient_occlusion":True}},
    "minecraft:collision_box":{"origin":[-8,0,-6],"size":[16,16,12]},
    "minecraft:selection_box":{"origin":[-8,0,-6],"size":[16,16,12]},
    "minecraft:destructible_by_mining":{"seconds_to_destroy":0.9}}}}
json.dump(vend, open(os.path.join(OUT_BP,"blocks","cp_vending.json"),"w"), indent=1)

# ---- RP models ----
for i in range(5):
    shutil.copy(os.path.join(HERE,f"cp_blender_{i}.geo.json"), os.path.join(OUT_RP,"models","blocks",f"cp_blender_{i}.geo.json"))
for i in range(5):
    shutil.copy(os.path.join(HERE,f"cp_toaster_{i}.geo.json"), os.path.join(OUT_RP,"models","blocks",f"cp_toaster_{i}.geo.json"))
for i in range(5):
    shutil.copy(os.path.join(HERE,f"cp_microwave_{i}.geo.json"), os.path.join(OUT_RP,"models","blocks",f"cp_microwave_{i}.geo.json"))
for i in range(5):
    shutil.copy(os.path.join(HERE,f"cp_oven_{i}.geo.json"), os.path.join(OUT_RP,"models","blocks",f"cp_oven_{i}.geo.json"))
for i in range(5):
    shutil.copy(os.path.join(HERE,f"cp_teapot_{i}.geo.json"), os.path.join(OUT_RP,"models","blocks",f"cp_teapot_{i}.geo.json"))
for i in range(5):
    shutil.copy(os.path.join(HERE,f"cp_fridge_{i}.geo.json"), os.path.join(OUT_RP,"models","blocks",f"cp_fridge_{i}.geo.json"))
shutil.copy(os.path.join(HERE,"cp_vending.geo.json"), os.path.join(OUT_RP,"models","blocks","cp_vending.geo.json"))

# ---- RP textures ----
shutil.copy(os.path.join(HERE,"cp_blender.png"), os.path.join(OUT_RP,"textures","blocks","cp_blender.png"))
shutil.copy(os.path.join(HERE,"cp_toaster.png"), os.path.join(OUT_RP,"textures","blocks","cp_toaster.png"))
shutil.copy(os.path.join(HERE,"cp_microwave.png"), os.path.join(OUT_RP,"textures","blocks","cp_microwave.png"))
shutil.copy(os.path.join(HERE,"cp_oven.png"), os.path.join(OUT_RP,"textures","blocks","cp_oven.png"))
shutil.copy(os.path.join(HERE,"cp_teapot.png"), os.path.join(OUT_RP,"textures","blocks","cp_teapot.png"))
shutil.copy(os.path.join(HERE,"cp_fridge.png"), os.path.join(OUT_RP,"textures","blocks","cp_fridge.png"))
shutil.copy(os.path.join(HERE,"cp_vending.png"), os.path.join(OUT_RP,"textures","blocks","cp_vending.png"))
terrain={"resource_pack_name":"cooking_plus","texture_name":"atlas.terrain","texture_data":{
  "cp_blender":{"textures":"textures/blocks/cp_blender"},
  "cp_toaster":{"textures":"textures/blocks/cp_toaster"},
  "cp_microwave":{"textures":"textures/blocks/cp_microwave"},
  "cp_oven":{"textures":"textures/blocks/cp_oven"},
  "cp_teapot":{"textures":"textures/blocks/cp_teapot"},
  "cp_fridge":{"textures":"textures/blocks/cp_fridge"},
  "cp_vending":{"textures":"textures/blocks/cp_vending"}}}
json.dump(terrain, open(os.path.join(OUT_RP,"textures","terrain_texture.json"),"w"), indent=1)

# ---- custom ITEMS (extracted from Cam's own sheets) ----
import glob
os.makedirs(os.path.join(OUT_RP,"textures","items"),exist_ok=True)
os.makedirs(os.path.join(OUT_BP,"items"),exist_ok=True)
NICE={"bbq_sauce":"BBQ Sauce","fries":"French Fries","mayo_jar":"Mayonnaise","fruit_punch":"Fruit Punch",
      "golden_apple":"Golden Apple","fried_egg":"Fried Egg","deviled_eggs":"Deviled Eggs","seafood_boil":"Seafood Boil",
      "pizza_whole":"Whole Pizza","pizza_bite":"Pizza (Slice Gone)","pizza_half":"Half Pizza","pizza_slice":"Pizza Slice",
      "peeled_banana":"Peeled Banana","teapot_cast_iron":"Cast Iron Teapot","teapot_copper":"Copper Teapot",
      "teapot_ceramic":"Ceramic Teapot","hot_sauce":"Hot Sauce","black_tea":"Black Tea Bag","green_tea":"Green Tea Bag",
      "matcha_tea":"Matcha Tea Bag","chamomile_tea":"Chamomile Tea Bag","berry_tea":"Berry Tea Bag",
      "lavender_tea":"Lavender Tea Bag","mint_tea":"Mint Tea Bag","chai_tea":"Chai Tea Bag","citrus_tea":"Citrus Tea Bag"}
item_tex={}; item_lang=[]
for png in sorted(glob.glob(os.path.join(HERE,"items","cp_*.png"))):
    key=os.path.splitext(os.path.basename(png))[0]          # cp_apple
    name=key[3:]                                             # apple
    shutil.copy(png, os.path.join(OUT_RP,"textures","items",key+".png"))
    item_tex[key]={"textures":f"textures/items/{key}"}
    disp=NICE.get(name, name.replace("_"," ").title())
    item={"format_version":"1.21.80","minecraft:item":{
        "description":{"identifier":f"cp:{name}","menu_category":{"category":"items"}},
        "components":{"minecraft:icon":{"texture":key},"minecraft:max_stack_size":64}}}
    json.dump(item, open(os.path.join(OUT_BP,"items",f"{key}.json"),"w"), indent=1)
    item_lang.append(f"item.cp:{name}.name={disp}")
json.dump({"resource_pack_name":"cooking_plus","texture_name":"atlas.items","texture_data":item_tex},
          open(os.path.join(OUT_RP,"textures","item_texture.json"),"w"), indent=1)
print("custom items:",len(item_tex))

# ---- RP lang ----
tile_lang="tile.cp:blender.name=Blender\ntile.cp:toaster.name=Toaster\ntile.cp:microwave.name=Microwave\ntile.cp:oven.name=Oven\ntile.cp:teapot.name=Teapot\ntile.cp:fridge.name=Fridge\ntile.cp:vending.name=Vending Machine\n"
open(os.path.join(OUT_RP,"texts","en_US.lang"),"w").write(
  tile_lang + "\n".join(item_lang) + "\npack.name=Cooking Plus\npack.description=Animated kitchen machines\n")
json.dump(["en_US"], open(os.path.join(OUT_RP,"texts","languages.json"),"w"))

# ---- zip to mcaddon ----
addon=os.path.join("/home/user/cgrodsky","cooking-plus.mcaddon")
if os.path.exists(addon): os.remove(addon)
with zipfile.ZipFile(addon,"w",zipfile.ZIP_DEFLATED) as z:
    for base,label in ((OUT_BP,"CookingPlus_BP"),(OUT_RP,"CookingPlus_RP")):
        for root,_,files in os.walk(base):
            for fn in files:
                fp=os.path.join(root,fn)
                arc=os.path.join(label, os.path.relpath(fp,base))
                z.write(fp,arc)
print("built",addon, os.path.getsize(addon),"bytes")
with zipfile.ZipFile(addon) as z:
    print("entries:",len(z.namelist()))
    for n in sorted(z.namelist()): print("  ",n)
