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
VER=[0,2,0]; ENG=[1,21,80]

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

# ---- fruit trees & bushes: 2D cross-plane plant; grows via cp:stage 0=baby,1=unripe,2=ripe ----
# baby/unripe show the plain 2D tree (cp_tree2d); ripe shows that plant's fruit (cp_<key>_r), spaced out.
PLANTS=[("apple_tree","Apple Tree"),("lemon_tree","Lemon Tree"),("orange_tree","Orange Tree"),
        ("cherry_tree","Cherry Tree"),("banana_tree","Banana Tree"),("berry_bush","Berry Bush"),
        ("grape_vine","Grape Vine"),("pineapple_plant","Pineapple Plant"),("watermelon_plant","Watermelon Plant")]
def fruit_tree(ident, ripe_tex):
    def mi(t): return {"*":{"texture":t,"render_method":"alpha_test"}}
    return {"format_version":"1.21.80","minecraft:block":{
      "description":{"identifier":ident,"menu_category":{"category":"nature"},"states":{"cp:stage":[0,1,2]}},
      "permutations":[
        {"condition":"query.block_state('cp:stage') == 2","components":{"minecraft:material_instances":mi(ripe_tex)}}],
      "components":{
        "minecraft:geometry":"geometry.cp_plant2d",
        "minecraft:material_instances":mi("cp_tree2d"),
        "minecraft:collision_box":False,
        "minecraft:selection_box":{"origin":[-6,0,-6],"size":[12,16,12]},
        "minecraft:light_dampening":0,
        "minecraft:destructible_by_mining":{"seconds_to_destroy":0.3}}}}
for key,_ in PLANTS:
    json.dump(fruit_tree(f"cp:{key}", f"cp_{key}_r"), open(os.path.join(OUT_BP,"blocks",f"cp_{key}.json"),"w"), indent=1)

# ---- cutting board: wood block; right-click opens prep menu (needs a knife) ----
def simple_cube(ident, tex, cat="items", secs=0.8):
    return {"format_version":"1.21.80","minecraft:block":{
      "description":{"identifier":ident,"menu_category":{"category":cat}},
      "components":{
        "minecraft:geometry":"minecraft:geometry.full_block",
        "minecraft:material_instances":{"*":{"texture":tex}},
        "minecraft:destructible_by_mining":{"seconds_to_destroy":secs}}}}
json.dump(simple_cube("cp:cutting_board","cp_cutting_board"), open(os.path.join(OUT_BP,"blocks","cp_cutting_board.json"),"w"), indent=1)

# ---- fruit basket: holds ONE fruit type at an amount (cp:bfruit index x cp:bamt 0-3) ----
# This is how Bedrock does "different fruits and amounts": block states + one permutation each
# (a single item can't change picture). Top face shows the fruit pile; sides are wicker.
BFRUITS=["apple","lemon","orange","cherries","banana","strawberry","grapes","pineapple","watermelon",
         "pear"]
def basket_mi(up): return {"up":{"texture":up},"*":{"texture":"cp_basket_wicker"}}
basket_perms=[]
for fi,fn in enumerate(BFRUITS):
    for amt in (1,2,3):
        basket_perms.append({"condition":f"query.block_state('cp:bfruit') == {fi} && query.block_state('cp:bamt') == {amt}",
                             "components":{"minecraft:material_instances":basket_mi(f"cp_bask_{fn}_{amt}")}})
basket={"format_version":"1.21.80","minecraft:block":{
  "description":{"identifier":"cp:fruit_basket","menu_category":{"category":"items"},
    "states":{"cp:bfruit":list(range(len(BFRUITS))),"cp:bamt":[0,1,2,3]}},
  "permutations":basket_perms,
  "components":{
    "minecraft:geometry":"minecraft:geometry.full_block",
    "minecraft:material_instances":basket_mi("cp_basket_wicker"),
    "minecraft:destructible_by_mining":{"seconds_to_destroy":0.5}}}}
json.dump(basket, open(os.path.join(OUT_BP,"blocks","cp_fruit_basket.json"),"w"), indent=1)

# ---- coffee + water filter: simple cube blocks (no custom model) so their GUIs are reachable ----
def simple_block(ident, tex):
    return {"format_version":"1.21.80","minecraft:block":{
      "description":{"identifier":ident,"menu_category":{"category":"items"}},
      "components":{
        "minecraft:geometry":"minecraft:geometry.full_block",
        "minecraft:material_instances":{"*":{"texture":tex}},
        "minecraft:destructible_by_mining":{"seconds_to_destroy":0.8}}}}
json.dump(simple_block("cp:coffee","cp_coffee_block"), open(os.path.join(OUT_BP,"blocks","cp_coffee.json"),"w"), indent=1)
json.dump(simple_block("cp:water_filter","cp_water_filter_block"), open(os.path.join(OUT_BP,"blocks","cp_water_filter.json"),"w"), indent=1)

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
shutil.copy(os.path.join(HERE,"cp_plant2d.geo.json"), os.path.join(OUT_RP,"models","blocks","cp_plant2d.geo.json"))

# ---- RP textures ----
shutil.copy(os.path.join(HERE,"cp_blender.png"), os.path.join(OUT_RP,"textures","blocks","cp_blender.png"))
shutil.copy(os.path.join(HERE,"cp_toaster.png"), os.path.join(OUT_RP,"textures","blocks","cp_toaster.png"))
shutil.copy(os.path.join(HERE,"cp_microwave.png"), os.path.join(OUT_RP,"textures","blocks","cp_microwave.png"))
shutil.copy(os.path.join(HERE,"cp_oven.png"), os.path.join(OUT_RP,"textures","blocks","cp_oven.png"))
shutil.copy(os.path.join(HERE,"cp_teapot.png"), os.path.join(OUT_RP,"textures","blocks","cp_teapot.png"))
shutil.copy(os.path.join(HERE,"cp_fridge.png"), os.path.join(OUT_RP,"textures","blocks","cp_fridge.png"))
shutil.copy(os.path.join(HERE,"cp_vending.png"), os.path.join(OUT_RP,"textures","blocks","cp_vending.png"))
# 2D tree/bush + simple-block textures  (cp_tree2d = baby/unripe; cp_<key>_r = ripe)
_plant_tex=["cp_tree2d"]+[f"cp_{k}_r" for k,_ in PLANTS]
for t in _plant_tex+["cp_coffee_block","cp_water_filter_block","cp_cutting_board"]:
    shutil.copy(os.path.join(HERE,t+".png"), os.path.join(OUT_RP,"textures","blocks",t+".png"))
terrain={"resource_pack_name":"cooking_plus","texture_name":"atlas.terrain","texture_data":{
  "cp_coffee_block":{"textures":"textures/blocks/cp_coffee_block"},
  "cp_water_filter_block":{"textures":"textures/blocks/cp_water_filter_block"},
  "cp_cutting_board":{"textures":"textures/blocks/cp_cutting_board"},
  "cp_tree2d":{"textures":"textures/blocks/cp_tree2d"},
  "cp_blender":{"textures":"textures/blocks/cp_blender"},
  "cp_toaster":{"textures":"textures/blocks/cp_toaster"},
  "cp_microwave":{"textures":"textures/blocks/cp_microwave"},
  "cp_oven":{"textures":"textures/blocks/cp_oven"},
  "cp_teapot":{"textures":"textures/blocks/cp_teapot"},
  "cp_fridge":{"textures":"textures/blocks/cp_fridge"},
  "cp_vending":{"textures":"textures/blocks/cp_vending"}}}
for key,_ in PLANTS:
    terrain["texture_data"][f"cp_{key}_r"]={"textures":f"textures/blocks/cp_{key}_r"}
# fruit basket: wicker + every (fruit, amount) top texture
shutil.copy(os.path.join(HERE,"cp_basket_wicker.png"), os.path.join(OUT_RP,"textures","blocks","cp_basket_wicker.png"))
terrain["texture_data"]["cp_basket_wicker"]={"textures":"textures/blocks/cp_basket_wicker"}
for fn in BFRUITS:
    for amt in (1,2,3):
        t=f"cp_bask_{fn}_{amt}"
        shutil.copy(os.path.join(HERE,t+".png"), os.path.join(OUT_RP,"textures","blocks",t+".png"))
        terrain["texture_data"][t]={"textures":f"textures/blocks/{t}"}
json.dump(terrain, open(os.path.join(OUT_RP,"textures","terrain_texture.json"),"w"), indent=1)

# ---- custom UI: Cam's GUI images as real menu backgrounds (JSON-UI server_form override) ----
os.makedirs(os.path.join(OUT_RP,"ui"),exist_ok=True)
os.makedirs(os.path.join(OUT_RP,"textures","ui","cpui"),exist_ok=True)
GUIS=[("teapot","Teapot"),("fridge","Fridge"),("water_filter","Water Filter"),("coffee","Coffee Machine")]
for key,_ in GUIS:
    shutil.copy(os.path.join(HERE,f"cp_gui_{key}.png"), os.path.join(OUT_RP,"textures","ui","cpui",f"{key}_bg.png"))
bg_controls=[]
for key,marker in GUIS:
    bg_controls.append({f"cpui_bg_{key}":{
        "type":"image","texture":f"textures/ui/cpui/{key}_bg","size":["100%","100%"],
        "anchor_from":"center","anchor_to":"center","layer":0,"$marker":marker,
        "bindings":[{"binding_type":"view","source_control_name":"cpui_long_form_bg",
                     "source_property_name":"(not ((#title_text - $marker) = #title_text))",
                     "target_property_name":"#visible"}]}})
server_form={
  "namespace":"server_form",
  "main_screen_content":{"type":"panel","size":["100%","100%"],"controls":[
     {"cpui_bg_factory":{"type":"panel","factory":{"name":"server_form_factory",
        "control_ids":{"long_form":"@server_form.cpui_long_form_bg","custom_form":"@server_form.cpui_custom_form_bg"}}}},
     {"server_form_factory":{"type":"factory",
        "control_ids":{"long_form":"@server_form.long_form","custom_form":"@server_form.custom_form"}}}]},
  "cpui_long_form_bg":{"type":"panel","size":["100%","100%"],"layer":0,
     "bindings":[{"binding_name":"#title_text"}],"controls":bg_controls},
  "cpui_custom_form_bg":{"type":"panel","size":["100%","100%"],"layer":0,"controls":[]}}
json.dump(server_form, open(os.path.join(OUT_RP,"ui","server_form.json"),"w"), indent=1)
print("GUI backgrounds:",len(GUIS))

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
      "lavender_tea":"Lavender Tea Bag","mint_tea":"Mint Tea Bag","chai_tea":"Chai Tea Bag","citrus_tea":"Citrus Tea Bag",
      "knife":"Chef Knife","pear":"Pear",
      "stardust_shake":"Glowing Stardust Shake","volcanic_curry":"Volcanic Curry Bowl","rainbow_sushi":"Rainbow Sushi Roll",
      "dragon_jerky":"Dragon Scale Jerky","moon_cheese":"Moon Cheese Wheel","obsidian_cake":"Obsidian Cake Slice",
      "neptunes_taco":"Neptune's Taco","aether_pie":"Aether Fruit Pie","nether_stew":"Nether Wart Stew",
      "slime_jello":"Slime Jello","tome_sandwich":"Tomed Sandwich","voidberry_jam":"Void-Berry Jam",
      "honeycomb_cracker":"Honeycomb Cracker","spider_kebab":"Spider Eye Kebab","mycelium_muffin":"Mycelium Muffin",
      "ender_doughnut":"Ender Doughnut","magma_tart":"Magma Cream Tart","lapis_lollipop":"Lapis Lollipop",
      "candy_cane":"Candy Cane","mushroom_bread":"Mushroom Bread","pumpkin_shake":"Pumpkin Spice Shake",
      "bone_broth":"Bone Broth","sea_pickle_pasta":"Sea Pickle Pasta","turtle_omelet":"Turtle Egg Omelet",
      "axolotl_gummy":"Axolotl Gummies","crimson_pastry":"Crimson Fungus Pastry","warped_tart":"Warped Fungus Tart",
      "prismarine_pretzel":"Prismarine Pretzel","coral_snack":"Coral Fruit Snack","squid_noodles":"Glow Squid Ink Noodles",
      "amethyst_truffle":"Amethyst Truffle","bamboo_ramen":"Bamboo Shoot Ramen","cactus_tea":"Cactus Flower Tea"}
# Edible foods: name -> (nutrition, saturation_modifier FLOAT[, can_always_eat])
# saturation floats: low 0.3, normal 0.6, good 0.8, supernatural 1.2 (verified for 1.21.80 custom items)
FOOD={
 "apple":(4,0.6),"golden_apple":(4,1.2,True),"banana":(3,0.6),"peeled_banana":(3,0.6),
 "strawberry":(2,0.6),"grapes":(2,0.6),"watermelon":(2,0.3),"orange":(3,0.6),
 "cherries":(2,0.6),"pineapple":(3,0.6),"lemon":(1,0.3),
 "pear":(3,0.6),
 "pizza_whole":(8,0.8),"pizza_half":(5,0.8),"pizza_bite":(6,0.8),"pizza_slice":(2,0.6),
 "fried_egg":(3,0.6),"pancakes":(5,0.8),"fries":(3,0.6),"deviled_eggs":(3,0.6),
 "seafood_boil":(6,0.8),"salmon":(5,0.8),"scallops":(4,0.6),"salad":(4,0.8),
 "fruit_punch":(2,0.3),"cola":(2,0.3),"limeade":(2,0.3),"hot_chocolate":(3,0.6),
 # foods cut from Cam's own food sheet (his pixels, not redrawn)
 "stardust_shake":(4,0.6),"volcanic_curry":(6,0.8),"rainbow_sushi":(5,0.6),"dragon_jerky":(6,0.8),
 "moon_cheese":(5,0.6),"obsidian_cake":(5,0.8),"neptunes_taco":(6,0.8),"aether_pie":(6,0.8),
 "nether_stew":(6,0.8),"slime_jello":(3,0.3),"tome_sandwich":(6,0.8),"voidberry_jam":(3,0.6),
 "honeycomb_cracker":(3,0.6),"spider_kebab":(4,0.6),"mycelium_muffin":(4,0.6),"ender_doughnut":(4,0.6),
 "magma_tart":(4,0.6),"lapis_lollipop":(2,0.3),"candy_cane":(2,0.3),"mushroom_bread":(5,0.6),
 "pumpkin_shake":(4,0.6),"bone_broth":(6,0.8),"sea_pickle_pasta":(6,0.8),"turtle_omelet":(5,0.8),
 "axolotl_gummy":(2,0.3),"crimson_pastry":(4,0.6),"warped_tart":(4,0.6),"prismarine_pretzel":(4,0.6),
 "coral_snack":(2,0.3),"squid_noodles":(6,0.8),"amethyst_truffle":(2,0.3),"bamboo_ramen":(6,0.8),
 "cactus_tea":(3,0.6),
}
# drinks use the drinking animation instead of eating
DRINKS={"cola","limeade","fruit_punch","hot_chocolate",
 "stardust_shake","pumpkin_shake","cactus_tea"}
item_tex={}; item_lang=[]; food_count=0
for png in sorted(glob.glob(os.path.join(HERE,"items","cp_*.png"))):
    key=os.path.splitext(os.path.basename(png))[0]          # cp_apple
    name=key[3:]                                             # apple
    shutil.copy(png, os.path.join(OUT_RP,"textures","items",key+".png"))
    item_tex[key]={"textures":f"textures/items/{key}"}
    disp=NICE.get(name, name.replace("_"," ").title())
    comps={"minecraft:icon":{"texture":key},"minecraft:max_stack_size":64}
    if name in FOOD:
        nut,sat,*rest=FOOD[name]; always=bool(rest and rest[0])
        comps["minecraft:food"]={"nutrition":nut,"saturation_modifier":sat,"can_always_eat":always}
        comps["minecraft:use_animation"]="drink" if name in DRINKS else "eat"
        comps["minecraft:use_modifiers"]={"use_duration":1.6,"movement_modifier":0.35}
        comps["minecraft:tags"]={"tags":["minecraft:is_food"]}
        food_count+=1
    item={"format_version":"1.21.80","minecraft:item":{
        "description":{"identifier":f"cp:{name}","menu_category":{"category":"items"}},
        "components":comps}}
    json.dump(item, open(os.path.join(OUT_BP,"items",f"{key}.json"),"w"), indent=1)
    item_lang.append(f"item.cp:{name}.name={disp}")
print("edible foods:",food_count)
json.dump({"resource_pack_name":"cooking_plus","texture_name":"atlas.items","texture_data":item_tex},
          open(os.path.join(OUT_RP,"textures","item_texture.json"),"w"), indent=1)
print("custom items:",len(item_tex))

# ---- RP lang ----
tile_lang=("tile.cp:blender.name=Blender\ntile.cp:toaster.name=Toaster\ntile.cp:microwave.name=Microwave\n"
           "tile.cp:oven.name=Oven\ntile.cp:teapot.name=Teapot\ntile.cp:fridge.name=Fridge\ntile.cp:vending.name=Vending Machine\n"
           "tile.cp:coffee.name=Coffee Machine\ntile.cp:water_filter.name=Water Filter\n"
           "tile.cp:cutting_board.name=Cutting Board\ntile.cp:fruit_basket.name=Fruit Basket\n")
tile_lang += "".join(f"tile.cp:{k}.name={d}\n" for k,d in PLANTS)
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
