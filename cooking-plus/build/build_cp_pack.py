import base64, json, os, re, shutil, zipfile

HERE=os.path.dirname(os.path.abspath(__file__))
import sys; sys.path.insert(0, HERE); import bb_to_geo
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
# Step only the THIRD number from now on (0.20.1 -> 0.20.2 ...). A world whose saved pack version is gone finds a
# higher third number by itself, but never a higher second number: it then runs without the mod and the mod's
# items vanish from chests (measured on a real 1.26.71 server, see CLAUDE.md).
VER=[0,20,7]; ENG=[1,21,80]
VTXT="v%d.%d"%(VER[0],VER[1])+(".%d"%VER[2] if VER[2] else "")   # in both pack names: two installed versions must be easy to tell apart

# ---- BP manifest ----
bp_manifest={"format_version":2,
 "header":{"name":"Cooking Plus "+VTXT,"description":"Cooking Plus — animated kitchen machines (beta).","uuid":BP_HEADER,"version":VER,"min_engine_version":ENG},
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
 "header":{"name":"Cooking Plus Resources "+VTXT,"description":"Cooking Plus — block models & textures.","uuid":RP_HEADER,"version":VER,"min_engine_version":ENG},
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

# ---- hot plate (Cam's EXACT Java model + textures, converted to Bedrock via java_block_to_geo) ----
# Tap the knob -> burner glows on/off (cp:on state swaps to his _on textures). Mirrors the proven
# teapot states+permutations structure; only standard components so the block can't fail to load.
def _hp_mat(tex):
    return {"*":{"texture":tex,"render_method":"alpha_test","face_dimming":True,"ambient_occlusion":True}}
hotplate={"format_version":"1.21.80","minecraft:block":{
  "description":{"identifier":"cp:hot_plate","states":{"cp:on":[False,True]},"menu_category":{"category":"items"}},
  "components":{
    "minecraft:geometry":"geometry.cp_hot_plate",
    "minecraft:material_instances":_hp_mat("cp_hot_plate"),
    "minecraft:collision_box":{"origin":[-7,0,-7],"size":[14,5,14]},
    "minecraft:selection_box":{"origin":[-7,0,-7],"size":[14,5,14]},
    "minecraft:destructible_by_mining":{"seconds_to_destroy":0.9}},
  "permutations":[
    {"condition":"q.block_state('cp:on')==true","components":{
        "minecraft:material_instances":_hp_mat("cp_hot_plate_on"),
        "minecraft:light_emission":9}}]}}   # burner actually glows when on (plain vanilla component, safe at 1.21.80)
json.dump(hotplate, open(os.path.join(OUT_BP,"blocks","cp_hot_plate.json"),"w"), indent=1)

# NOTE: fruit trees/bushes, the cutting board, and the fruit basket were REMOVED at Cam's request
# (v0.3) — they relied on generated art (the 2D tree, chef knife, basket wicker), not Cam's own
# images. Do NOT regenerate these without being asked + given art. Their code is in git history
# (commit 3f252fe and earlier) and can be restored verbatim if Cam sends textures.

def simple_block(ident, tex):
    return {"format_version":"1.21.80","minecraft:block":{
      "description":{"identifier":ident,"menu_category":{"category":"items"}},
      "components":{
        "minecraft:geometry":"minecraft:geometry.full_block",
        "minecraft:material_instances":{"*":{"texture":tex}},
        "minecraft:destructible_by_mining":{"seconds_to_destroy":0.8}}}}

# ---- v0.20.4: the block models Cam sent (Water Filter, Knife Block, Coffee Machine, Air Fryer, Chocolate Fountain) ----
# import_models.py turned his files (assets/uploads/) into the cp_<name>.geo.json / .png files here and wrote
# imported_blocks.json (the outline of each model = the box a player bumps into and points at).
# Up to v0.20.3 the Coffee Machine and the Water Filter were plain cubes. Their ids stay (cp:coffee,
# cp:water_filter), so the ones standing in a world simply get the new look.
# All five turn to face the player who puts them down. The table is Microsoft's (model front = north):
# a block that was placed before has the state "south" = not turned, as it stood.
IMPORTED=json.load(open(os.path.join(HERE,"imported_blocks.json")))
FACING=[("north",180),("south",0),("east",90),("west",270)]
def _facing_perms():
    return [{"condition":"q.block_state('minecraft:cardinal_direction') == '%s'"%d,
             "components":{"minecraft:transformation":{"rotation":[0,r,0]}}} for d,r in FACING]
def _mat(tex, how="opaque"):
    return {"*":{"texture":tex,"render_method":how,"face_dimming":True,"ambient_occlusion":True}}
def model_block(ident, key, tex, seconds, on=None):
    """A block with one of his models. on = (model key, texture, light) for the look while it is switched on."""
    m=IMPORTED[key]; how=m.get("render","opaque")
    desc={"identifier":ident,"menu_category":{"category":"items"},
          "traits":{"minecraft:placement_direction":{"enabled_states":["minecraft:cardinal_direction"]}}}
    perms=_facing_perms()
    if on:
        desc["states"]={"cp:on":[False,True]}
        okey,otex,light=on
        assert IMPORTED[okey]["box"]==m["box"], (key,okey)       # one outline, on or off
        oc={"minecraft:material_instances":_mat(otex,how)}
        if okey!=key: oc["minecraft:geometry"]="geometry.cp_"+okey
        if light: oc["minecraft:light_emission"]=light
        perms.append({"condition":"q.block_state('cp:on') == true","components":oc})
    return {"format_version":"1.21.80","minecraft:block":{
      "description":desc,
      "components":{
        "minecraft:geometry":"geometry.cp_"+key,
        "minecraft:material_instances":_mat(tex,how),
        "minecraft:collision_box":m["box"],
        "minecraft:selection_box":m["box"],
        "minecraft:destructible_by_mining":{"seconds_to_destroy":seconds}},
      "permutations":perms}}
NEW_BLOCKS={   # file name -> block
 "cp_coffee":            model_block("cp:coffee","coffee","cp_coffee",0.8),
 "cp_water_filter":      model_block("cp:water_filter","water_filter","cp_water_filter",0.8),
 # Five machines from an older zip of his (v0.20.5). They stand there and turn; a tap does nothing yet.
 "cp_deep_fryer":        model_block("cp:deep_fryer","deep_fryer","cp_deep_fryer",0.9),
 "cp_stand_mixer":       model_block("cp:stand_mixer","stand_mixer","cp_stand_mixer",0.9),
 "cp_pasta_press":       model_block("cp:pasta_press","pasta_press","cp_pasta_press",0.9),
 "cp_waffle_iron":       model_block("cp:waffle_iron","waffle_iron","cp_waffle_iron",0.9),
 "cp_popcorn_maker":     model_block("cp:popcorn_maker","popcorn_maker","cp_popcorn_maker",0.9),
 "cp_knife_block":       model_block("cp:knife_block","knife_block","cp_knife_block",0.6),
 # Air Fryer: his two models are one shape with two fronts (idle / active). A tap switches between them.
 "cp_air_fryer":         model_block("cp:air_fryer","air_fryer","cp_air_fryer",0.9,on=("air_fryer","cp_air_fryer_on",0)),
 # Chocolate Fountain: off = his still model; on = his model with the chocolate, whose texture is 8 pictures
 # that the game plays one after another (textures/flipbook_textures.json, as in his zip: 2 ticks a picture).
 "cp_chocolate_fountain":model_block("cp:chocolate_fountain","chocolate_fountain_off","cp_chocolate_fountain_off",0.9,
                                     on=("chocolate_fountain_on","cp_chocolate_fountain_on",0)),
}
# Only the faces with the chocolate carry the moving texture ("flow"); see import_models.py.
for _p in NEW_BLOCKS["cp_chocolate_fountain"]["minecraft:block"]["permutations"]:
    if "minecraft:material_instances" in _p["components"]:
        _p["components"]["minecraft:material_instances"]["flow"]=_mat("cp_chocolate_flow")["*"]
# Slushy Maker (v0.20.5): cp:on = power, cp:red / cp:blue = how many cups of each slush are left (0..4). One
# model for each pair of levels. On = his lights and his moving slush; off = his lights off, the slush stands still.
def slushy_block():
    b=model_block("cp:slushy_maker","slushy_r0b0","cp_slushy_maker_off",0.9)["minecraft:block"]
    look=lambda on:{**_mat("cp_slushy_maker_on" if on else "cp_slushy_maker_off"),"slush":_mat("cp_slush_moving" if on else "cp_slush_still")["*"]}
    b["description"]["states"]={"cp:on":[False,True],"cp:red":[0,1,2,3,4],"cp:blue":[0,1,2,3,4]}
    b["components"]["minecraft:material_instances"]=look(False)
    b["permutations"]+=[{"condition":"q.block_state('cp:red') == %d && q.block_state('cp:blue') == %d"%(r,l),
                         "components":{"minecraft:geometry":"geometry.cp_slushy_r%db%d"%(r,l)}} for r in range(5) for l in range(5)]
    b["permutations"].append({"condition":"q.block_state('cp:on') == true","components":{"minecraft:material_instances":look(True)}})
    return {"format_version":"1.21.80","minecraft:block":b}
NEW_BLOCKS["cp_slushy_maker"]=slushy_block()
# Vending Machine: his, and one for every wool colour (v0.20.6, make_vending_colours.py). They are one machine to the
# script. The outside of the case has its own small texture per colour, everything else is shared.
from make_vending_colours import WOOL
def vending_block(ident, colour=None):
    m={"texture":"cp_vending","render_method":"alpha_test","face_dimming":True,"ambient_occlusion":True}
    box={"origin":[-8,0,-6],"size":[16,16,12]}
    return {"format_version":"1.21.80","minecraft:block":{
      "description":{"identifier":ident,"menu_category":{"category":"items"},
        "traits":{"minecraft:placement_direction":{"enabled_states":["minecraft:cardinal_direction"]}}},
      "components":{
        "minecraft:geometry":"geometry.cp_vending_colour" if colour else "geometry.cp_vending",
        "minecraft:material_instances":{"*":m,"case":{**m,"texture":"cp_vending_case_"+colour}} if colour else {"*":m},
        "minecraft:collision_box":box,"minecraft:selection_box":box,
        "minecraft:destructible_by_mining":{"seconds_to_destroy":0.9}},
      "permutations":_facing_perms()}}
NEW_BLOCKS["cp_vending"]=vending_block("cp:vending")
for _c in WOOL: NEW_BLOCKS["cp_vending_"+_c]=vending_block("cp:vending_"+_c,_c)
# What runs out of a broken machine: a flat piece of slush, 3, 2 or 1 px high. Walked through, not pointed at, drops
# nothing, not in the creative list; the script puts it down and takes it away after a few seconds.
NEW_BLOCKS["cp_slush_spill"]={"format_version":"1.21.80","minecraft:block":{
  "description":{"identifier":"cp:slush_spill","states":{"cp:height":[3,2,1],"cp:flavor":["red","blue"]}},
  "components":{"minecraft:geometry":"geometry.cp_slush_red_3","minecraft:material_instances":_mat("cp_slush_moving"),
    "minecraft:collision_box":False,"minecraft:selection_box":False,"minecraft:light_dampening":0,
    "minecraft:loot":"loot_tables/cp_nothing.json","minecraft:destructible_by_mining":{"seconds_to_destroy":0.1}},
  "permutations":[{"condition":"q.block_state('cp:flavor') == '%s' && q.block_state('cp:height') == %d"%(f,h),
                   "components":{"minecraft:geometry":"geometry.cp_slush_%s_%d"%(f,h)}} for f in ("red","blue") for h in (3,2,1)]}}
os.makedirs(os.path.join(OUT_BP,"loot_tables"),exist_ok=True)
json.dump({"pools":[]}, open(os.path.join(OUT_BP,"loot_tables","cp_nothing.json"),"w"))
# His 170 placeable foods: each has its own model since v0.20.5 (food-bbmodels/, made by foods/make_foods.py;
# up to v0.20.4 the eight box shapes of his zip). 63 of them share their name with an item of the mod, and a block may not have an item's
# id - so every one is cp:placed_<name>, shown as "<Name> (Block)". They are for putting down and looking at:
# no tap, no eating (nothing he asked for is left out; nothing is made up).
PLACED=IMPORTED["foods"]                     # the names
# v0.20.5 (Cam: "you have to put a plate down or whatever you put that on or in"): which dish each food goes on or
# in. The script turns the empty dish into the food's block (all of them show the dish); on the bare ground only the
# FREE ones can stand, they are bottles and jars.
WARE={}
for _w,_names in {
  "bowl":"creme_brulee trail_mix bibimbap cereal curry fried_rice guacamole hummus_bowl kimchi marinara olive_bowl pho ramen ranch salsa sauerkraut smoothie_bowl soup stew",
  "mug":"americano apple_cider black_coffee cafe_au_lait cafe_mocha cappuccino caramel_macchiato chai_tea double_espresso espresso flat_white hot_chocolate irish_coffee latte macchiato matcha_latte pumpkin_spice_latte red_eye turkish_coffee vienna_coffee",
  "drinking_glass":"bubble_tea cold_brew dirty_matcha_latte frappuccino horchata iced_coffee iced_latte iced_tea milkshake nitro_cold_brew smoothie",
  "serving_tray":"dumplings jerky mochi prosciutto salami_slices mozzarella_ball pickled_ginger",
  "":"bbq_sauce honey_jar jam_jar maple_syrup mustard olive_oil pesto pickle_jar soy_sauce sriracha teriyaki vinegar kombucha lemonade_pitcher"}.items():
    for _n in _names.split(): assert _n in PLACED and _n not in WARE, _n; WARE[_n]=_w
for _n in PLACED: WARE.setdefault(_n,"plate")
assert all(WARE[_n]=="plate" for _n in PLACED if IMPORTED["food_"+_n].get("dish"))
TWINS=sorted(n for n in PLACED if os.path.exists(os.path.join(HERE,"items","cp_"+n+".png")))    # foods that are an item of the mod too: that item can be put on the dish as well
# the colour a drink or a runny dish has when it is spilled over a plate: food block / item -> colour (build/foods/g_ware.py)
SPILL={}
for _c,_names in {
  "coffee":"americano black_coffee double_espresso espresso red_eye turkish_coffee cold_brew nitro_cold_brew vienna_coffee irish_coffee macchiato cafe_mocha soy_sauce teriyaki bbq_sauce @coffee_cup @cola @hot_chocolate hot_chocolate @liquid_chocolate",
  "tan":"cafe_au_lait cappuccino caramel_macchiato chai_tea flat_white latte pumpkin_spice_latte bubble_tea frappuccino horchata iced_coffee iced_latte @pumpkin_shake",
  "amber":"apple_cider iced_tea kombucha maple_syrup honey_jar pho ramen stew @tea @bone_broth @beef_stew @apple_juice @chicken_noodle_soup @bamboo_ramen @fruit_syrup",
  "red":"marinara salsa sriracha jam_jar @tomato_soup @chili @fruit_punch @red_slushy @hot_sauce @tomato_sauce @nether_stew",
  "orange":"soup curry @volcanic_curry","yellow":"lemonade_pitcher mustard olive_oil vinegar @lemonade @cooking_oil",
  "green":"matcha_latte dirty_matcha_latte pesto @limeade @cactus_tea","pink":"milkshake smoothie smoothie_bowl","blue":"@blue_slushy @stardust_shake @squid_noodles",
  "white":"ranch cereal @minecraft:milk_bucket","water":"@filtered_water_bucket @minecraft:water_bucket @liquid_sugar"}.items():
    assert _c in IMPORTED["spills"]
    for _n in _names.split():
        _ids=[_n[1:] if ":" in _n else "cp:"+_n[1:]] if _n[0]=="@" else ["cp:placed_"+_n]+(["cp:"+_n] if _n in TWINS else [])
        for _i in _ids:
            assert SPILL.get(_i,_c)==_c,_i
            assert _i.startswith("minecraft:") or _i[3:].startswith("placed_") or os.path.exists(os.path.join(HERE,"items","cp_"+_i[3:]+".png")),_i
            SPILL[_i]=_c
os.makedirs(os.path.join(OUT_BP,"loot_tables","cp"),exist_ok=True)
def loot(name,*items):
    json.dump({"pools":[{"rolls":1,"entries":[{"type":"item","name":i,"weight":1}]} for i in items]}, open(os.path.join(OUT_BP,"loot_tables","cp",name+".json"),"w"))
    return "loot_tables/cp/"+name+".json"
for _n in PLACED:
    _b=NEW_BLOCKS["cp_placed_"+_n]=model_block("cp:placed_"+_n,"food_"+_n,"cp_placed_"+_n,0.3)
    _b=_b["minecraft:block"]; _w=WARE[_n]
    if IMPORTED["food_"+_n].get("dish"): _b["components"]["minecraft:material_instances"]["dish"]=_mat("cp_placed_ware_plate")["*"]
    if _w:      # cp:dish: 0 = put down before v0.20.5 or by command (drops itself), 1 = the food block was put on a dish, 2 = the food item was
        _b["description"]["states"]={"cp:dish":[0,1,2] if _n in TWINS else [0,1]}
        _b["permutations"].append({"condition":"q.block_state('cp:dish') == 1","components":{"minecraft:loot":loot(_n+"_1","cp:placed_"+_n,"cp:"+_w)}})
        if _n in TWINS: _b["permutations"].append({"condition":"q.block_state('cp:dish') == 2","components":{"minecraft:loot":loot(_n+"_2","cp:"+_n,"cp:"+_w)}})
# a plate with a drink spilled over it: one block for each colour (only the script puts it down); broken it drops the plate
for _c in IMPORTED["spills"]:
    _b=NEW_BLOCKS["cp_spilled_plate_"+_c]=model_block("cp:spilled_plate_"+_c,"food_spill_"+_c,"cp_placed_spill_"+_c,0.4)
    del _b["minecraft:block"]["description"]["menu_category"]; _b["minecraft:block"]["components"]["minecraft:loot"]=loot("spilled_plate","cp:plate")
WARE_NEW={"plate","bowl","mug","drinking_glass"}            # the dishes with a new model: the same ones the foods stand in
for _n in WARE_NEW: NEW_BLOCKS["cp_"+_n]=model_block("cp:"+_n,"food_ware_"+_n,"cp_placed_ware_"+_n,0.4)
with open(os.path.join(OUT_BP,"scripts","cp_plates.js"),"w") as _f:      # the same tables for the script
    _f.write("// made by build_cp_pack.py: which dish a food goes on or in, and the colour of a spilled drink\n")
    _f.write("export const WARE = %s;\n"%json.dumps({"cp:placed_"+k:"cp:"+v for k,v in sorted(WARE.items()) if v},indent=1))
    _f.write("export const TWINS = %s;\n"%json.dumps({"cp:"+n:"cp:placed_"+n for n in TWINS},indent=1))
    _f.write("export const SPILL = %s;\n"%json.dumps(dict(sorted(SPILL.items())),indent=1))
SPILL_NICE={"coffee":"Coffee","tan":"Milky Coffee","amber":"Tea","red":"Red Drink","orange":"Orange Soup","yellow":"Lemonade","green":"Green Drink","pink":"Smoothie","blue":"Blue Drink","white":"Milk","water":"Water"}
for _fn,_blk in NEW_BLOCKS.items():
    json.dump(_blk, open(os.path.join(OUT_BP,"blocks",_fn+".json"),"w"), indent=1)
NEW_GEOS=(["vending_colour","coffee","water_filter","knife_block","air_fryer","chocolate_fountain_off","chocolate_fountain_on",
           ]+["slushy_r%db%d"%(r,b) for r in range(5) for b in range(5)]+["slush_%s_%d"%(f,h) for f in ("red","blue") for h in (1,2,3)]+["deep_fryer","stand_mixer","pasta_press","waffle_iron","popcorn_maker"]+["food_"+_n for _n in PLACED]+["food_ware_"+_n for _n in sorted(WARE_NEW)]+["food_spill_"+_c for _c in IMPORTED["spills"]])
NEW_TEX=(["cp_deep_fryer","cp_stand_mixer","cp_pasta_press","cp_waffle_iron","cp_popcorn_maker","cp_coffee","cp_water_filter","cp_knife_block","cp_air_fryer","cp_air_fryer_on",
          "cp_chocolate_fountain_off","cp_chocolate_fountain_on","cp_chocolate_flow","cp_slushy_maker_on","cp_slushy_maker_off","cp_slush_still","cp_slush_moving"]+["cp_vending_case_"+_c for _c in WOOL]
         +["cp_placed_"+_n for _n in sorted(PLACED)]+["cp_placed_ware_"+_n for _n in sorted(WARE_NEW)]+["cp_placed_spill_"+_c for _c in IMPORTED["spills"]])
# The textures that move: (the block texture it replaces, the file with the pictures one under the other, how many)
FLIPBOOKS=[("cp_chocolate_flow","cp_chocolate_flow_frames",8),("cp_slush_moving","cp_slush_moving_frames",16)]
for _tile,_strip,_n in FLIPBOOKS: assert IMPORTED["moving_"+_tile[3:]]["frames"]==_n, _tile

# ---- crafting recipes from his "assets and recipes" pack (v0.20.4) ----
# Of its 11 recipes four are made at the crafting table from things the mod has: Hot Plate, Machete, Garlic
# Bread and Tiramisu. Pattern and ingredients are his; the Bedrock layout needs "tags" and - from 1.20.10
# on - "unlock", or the game refuses the recipe. In his pack a food that can be put down IS the food (one id),
# so his "ciabatta", "brioche", "espresso" and "tiramisu" are the blocks cp:placed_<name> here.
# Left out: Nachos Supreme (crafting, but there is no Tortilla Chips) and the six that belong to a machine
# (coffee_brewing: Bubble Tea needs Tapioca Pearls, Matcha Latte needs Matcha Powder; stand_mixing: Churro
# Dough; deep_frying: Churros - the Stand Mixer and the Deep Fryer do nothing yet; air_frying: Onion Rings need Sliced Onion,
# Mozzarella Sticks have everything - but nothing says yet how the Air Fryer is filled and emptied).
def shaped(name, pattern, key, result):
    return {"format_version":"1.20.10","minecraft:recipe_shaped":{
      "description":{"identifier":"cp:"+name},"tags":["crafting_table"],
      "pattern":pattern,"key":{k:{"item":v} for k,v in key.items()},
      "unlock":{"context":"AlwaysUnlocked"},
      "result":{"item":result,"count":1}}}
def shaped_n(name, pattern, key, result, n): r=shaped(name,pattern,key,result); r["minecraft:recipe_shaped"]["result"]["count"]=n; return r
def shapeless(name, ingredients, result):
    return {"format_version":"1.20.10","minecraft:recipe_shapeless":{
      "description":{"identifier":"cp:"+name},"tags":["crafting_table"],
      "ingredients":[{"item":i} for i in ingredients],
      "unlock":{"context":"AlwaysUnlocked"},
      "result":result}}
os.makedirs(os.path.join(OUT_BP,"recipes"),exist_ok=True)
json.dump(shapeless("garlic_bread",["cp:placed_ciabatta","cp:butter","cp:garlic"],{"item":"cp:garlic_bread","count":2}),
          open(os.path.join(OUT_BP,"recipes","cp_garlic_bread.json"),"w"), indent=1)
# (his file says "in any order" - shapeless. The milk bucket is used up: a real 1.26.71 server refuses a shapeless
#  recipe that lists the empty bucket as a second result - "unsupported multiple output types for result list
#  in shapeless" - and without that line nothing comes back. Only a shaped recipe can hand a bucket back.)
json.dump(shapeless("tiramisu",["cp:placed_brioche","cp:placed_espresso","minecraft:milk_bucket","minecraft:cocoa_beans","minecraft:sugar"],
                    {"item":"cp:placed_tiramisu","count":1}),
          open(os.path.join(OUT_BP,"recipes","cp_tiramisu.json"),"w"), indent=1)
json.dump(shaped("hot_plate",["III","IRI","CCC"],{"I":"minecraft:iron_ingot","R":"minecraft:redstone","C":"minecraft:cobblestone"},"cp:hot_plate"),
          open(os.path.join(OUT_BP,"recipes","cp_hot_plate.json"),"w"), indent=1)
json.dump(shaped("machete",["  I"," I ","S  "],{"I":"minecraft:iron_ingot","S":"minecraft:stick"},"cp:machete"),
          open(os.path.join(OUT_BP,"recipes","cp_machete.json"),"w"), indent=1)

# The plastic cup (Cam's picture IMG_1868): a glass bottle over three quartz slabs gives 16. (Smooth quartz slabs look
# nearly the same in the picture, so they work too.)
for _rn,_slab in (("empty_slushy_cup","minecraft:quartz_slab"),("empty_slushy_cup_smooth","minecraft:smooth_quartz_slab")):
    json.dump(shaped_n(_rn,[" B ","SSS"],{"B":"minecraft:glass_bottle","S":_slab},"cp:empty_slushy_cup",16),
              open(os.path.join(OUT_BP,"recipes","cp_"+_rn+".json"),"w"), indent=1)

# The Vending Machine (Cam's picture IMG_1870: "different color wool means different color machine, which trap door
# doesn't matter"). The picture shows concrete, his words say wool: both work. The game has no tag for "any trapdoor"
# (asked on a real 1.26.71 server), so every kind has recipes of its own: 16 colours x 2 x 22 trapdoors.
TRAPDOORS=["trapdoor"]+[w+"_trapdoor" for w in ("spruce","birch","jungle","acacia","dark_oak","mangrove","cherry","pale_oak","bamboo","poplar",
  "crimson","warped","iron","copper","exposed_copper","weathered_copper","oxidized_copper","waxed_copper","waxed_exposed_copper","waxed_weathered_copper","waxed_oxidized_copper")]
for _c in WOOL:
    for _m in ("wool","concrete"):
        for _t in TRAPDOORS:
            _rn="vending_%s_%s_%s"%(_c,_m,_t)
            json.dump(shaped(_rn,["WCI","RGR","ITW"],{"W":"minecraft:%s_%s"%(_c,_m),"C":"minecraft:chest","I":"minecraft:iron_ingot",
                      "R":"minecraft:redstone","G":"minecraft:glass","T":"minecraft:"+_t},"cp:vending_"+_c),
                      open(os.path.join(OUT_BP,"recipes","cp_"+_rn+".json"),"w"), separators=(",",":"))

# ---- cocoa tree set (Cam's EXACT Java models + textures) ----
# log = full block (all faces cocoa_bark); leaves = full block, cutout; hanging pod = converted geo.
json.dump(simple_block("cp:cocoa_log","cp_cocoa_bark"), open(os.path.join(OUT_BP,"blocks","cp_cocoa_log.json"),"w"), indent=1)
cocoa_leaves={"format_version":"1.21.80","minecraft:block":{
  "description":{"identifier":"cp:cocoa_leaves","menu_category":{"category":"items"}},
  "components":{
    "minecraft:geometry":"minecraft:geometry.full_block",
    "minecraft:material_instances":{"*":{"texture":"cp_cocoa_leaves","render_method":"alpha_test","ambient_occlusion":True}},
    "minecraft:destructible_by_mining":{"seconds_to_destroy":0.3}}}}
json.dump(cocoa_leaves, open(os.path.join(OUT_BP,"blocks","cp_cocoa_leaves.json"),"w"), indent=1)
cocoa_pod_blk={"format_version":"1.21.80","minecraft:block":{
  "description":{"identifier":"cp:cocoa_pod_block","menu_category":{"category":"items"}},
  "components":{
    "minecraft:geometry":"geometry.cp_cocoa_pod_block",
    "minecraft:material_instances":{"*":{"texture":"cp_cocoa_pod_block","render_method":"alpha_test","face_dimming":True,"ambient_occlusion":True}},
    "minecraft:collision_box":{"origin":[-4,0,-4],"size":[8,16,8]},
    "minecraft:selection_box":{"origin":[-4,0,-4],"size":[8,16,8]},
    "minecraft:destructible_by_mining":{"seconds_to_destroy":0.6}}}}
json.dump(cocoa_pod_blk, open(os.path.join(OUT_BP,"blocks","cp_cocoa_pod_block.json"),"w"), indent=1)

# ---- NEW v0.6: placeable 3D dining pieces (converted from Cam's v2 Blockbench pack) ----
# Real 3D custom-block geometry (same proven pipeline as cp_vending). Geometry + collision
# were pre-generated by bb_to_geo.py (shifted to sit on the block floor); meta holds the boxes.
DINING={"plate":"Plate","bowl":"Bowl","serving_tray":"Serving Tray","sauce_boat":"Sauce Boat","mug":"Mug","drinking_glass":"Drinking Glass"}
_dine_meta=json.load(open(os.path.join(HERE,"dining_blocks_meta.json")))
dine_terrain={}; dine_lang=[]
for _dn,_nice in DINING.items():
    if _dn in WARE_NEW: dine_lang.append("tile.cp:%s.name=%s"%(_dn,_nice)); continue
    _m=_dine_meta[_dn]; _tex="cp_dine_"+_dn
    blk={"format_version":"1.21.80","minecraft:block":{
      "description":{"identifier":"cp:"+_dn,"menu_category":{"category":"items"}},
      "components":{
        "minecraft:geometry":"geometry.cp_dine_"+_dn,
        "minecraft:material_instances":{"*":{"texture":_tex,"render_method":"alpha_test","face_dimming":True,"ambient_occlusion":True}},
        "minecraft:collision_box":{"origin":_m["cb"],"size":_m["cs"]},
        "minecraft:selection_box":{"origin":_m["cb"],"size":_m["cs"]},
        "minecraft:destructible_by_mining":{"seconds_to_destroy":0.4}}}}
    json.dump(blk, open(os.path.join(OUT_BP,"blocks","cp_"+_dn+".json"),"w"), indent=1)
    shutil.copy(os.path.join(HERE,"cp_dine_"+_dn+".geo.json"), os.path.join(OUT_RP,"models","blocks","cp_dine_"+_dn+".geo.json"))
    shutil.copy(os.path.join(HERE,_tex+".png"), os.path.join(OUT_RP,"textures","blocks",_tex+".png"))
    dine_terrain[_tex]={"textures":"textures/blocks/"+_tex}
    dine_lang.append("tile.cp:%s.name=%s"%(_dn,_nice))
print("dining 3D blocks:",len(DINING))

# ---- NEW v0.7: 3D food IN HAND (attachables) — prototype on the apple family ----
# Each food item (2D icon in inventory) also gets an attachable that renders its v2 3D
# model when HELD. The geometry root bone binds to the hand slot; one shared hold pose
# (tuned from Cam's screenshot) positions every food. Inventory icon stays 2D (Bedrock limit).
# Up to v0.20.4 the models came from Cam's "Minecraft-style asset pack V2" (cooking-plus/assets/uploads/
# cooking_plus_minecraft_style_v2_complete.zip, folder cp/). The ones the build uses are copied,
# unchanged, into build/food3d/ - add the files there when FOOD3D grows.
BBV2=os.path.join(HERE,"..","food-bbmodels")   # (v0.20.5: the new apples; up to v0.20.4 the three red boxes of the V2 pack. Lowered by 4: held where those were)
FOOD3D=["apple","apple_bitten","apple_core"]      # prototype; expands to all 281 once the pose is confirmed
os.makedirs(os.path.join(OUT_RP,"attachables"),exist_ok=True)
os.makedirs(os.path.join(OUT_RP,"animations"),exist_ok=True)
os.makedirs(os.path.join(OUT_RP,"models","entity","cpf"),exist_ok=True)
os.makedirs(os.path.join(OUT_RP,"textures","cpf"),exist_ok=True)
HAND_BIND="q.item_slot_to_bone_name(context.item_slot)"
f3d=0
FOOD3D+=["spilled_plate_"+_c for _c in IMPORTED["spills"]]      # the plate with a drink on it, in the hand; while it is drunk it comes up to the mouth
for _nm in FOOD3D:
    _plate=_nm.startswith("spilled_plate_")
    _bb=os.path.join(BBV2,_nm.replace("spilled_plate_","spill_")+".bbmodel")
    _geo,_=bb_to_geo.convert(_bb,"geometry.cpf_"+_nm,binding=HAND_BIND,lift=0 if _plate else -4)
    json.dump(_geo, open(os.path.join(OUT_RP,"models","entity","cpf","cpf_"+_nm+".geo.json"),"w"))
    open(os.path.join(OUT_RP,"textures","cpf",_nm+".png"),"wb").write(base64.b64decode(json.load(open(_bb))["textures"][0]["source"].split(",",1)[1]))
    _att={"format_version":"1.10.0","minecraft:attachable":{"description":{
        "identifier":"cp:"+_nm,
        "materials":{"default":"entity_alphatest","enchanted":"entity_alphatest_glint"},
        "textures":{"default":"textures/cpf/"+_nm,"enchanted":"textures/misc/enchanted_item_glint"},
        "geometry":{"default":"geometry.cpf_"+_nm},
        "animations":{"hold_first_person":"animation.cpf.hold_first_person","hold_third_person":"animation.cpf.hold_third_person"},
        "scripts":{"animate":[{"hold_first_person":"context.is_first_person == 1.0"},{"hold_third_person":"context.is_first_person == 0.0"}]},
        "render_controllers":["controller.render.item_default"]}}}
    if _plate:
        _d=_att["minecraft:attachable"]["description"]
        _d["animations"].update({"hold_first_person":"animation.cpf.plate_first_person","hold_third_person":"animation.cpf.plate_third_person","sip_first_person":"animation.cpf.sip_first_person","sip_third_person":"animation.cpf.sip_third_person"})
        _d["scripts"]={"pre_animation":["v.sip = math.clamp((v.sip ?? 0.0) + (query.main_hand_item_use_duration > 0.0 ? 5.0 : -5.0) * query.delta_time, 0.0, 1.0);"],
                       "animate":_d["scripts"]["animate"]+[{"sip_first_person":"context.is_first_person == 1.0 ? v.sip : 0.0"},{"sip_third_person":"context.is_first_person == 0.0 ? v.sip : 0.0"}]}
    json.dump(_att, open(os.path.join(OUT_RP,"attachables","cpf_"+_nm+".json"),"w"), indent=1)
    f3d+=1
# one shared hold pose for every 3D food (tune these numbers once from an in-game screenshot)
hold_anim={"format_version":"1.8.0","animations":{
  "animation.cpf.hold_third_person":{"loop":True,"bones":{"root":{"rotation":[-20,0,0],"position":[0,3,1],"scale":0.7}}},
  "animation.cpf.hold_first_person":{"loop":True,"bones":{"root":{"rotation":[-10,-8,0],"position":[1,2,1],"scale":0.85}}},
  # the spilled plate: held flat; "sip" is added on top while the player drinks: up and towards the face, the near edge tipped to the mouth
  "animation.cpf.plate_third_person":{"loop":True,"bones":{"root":{"rotation":[0,0,0],"position":[0,3,-2],"scale":0.6}}},
  "animation.cpf.plate_first_person":{"loop":True,"bones":{"root":{"rotation":[-5,-8,0],"position":[0,2,0],"scale":0.8}}},
  "animation.cpf.sip_third_person":{"loop":True,"bones":{"root":{"rotation":[-30,0,0],"position":[0,1,1]}}},
  "animation.cpf.sip_first_person":{"loop":True,"bones":{"root":{"rotation":[-35,0,0],"position":[-4,5,3]}}}}}
json.dump(hold_anim, open(os.path.join(OUT_RP,"animations","cpf_hold.animation.json"),"w"), indent=1)
print("3D-in-hand foods:",f3d)

# ---- RP models ----
for i in range(16):   # 0 = at rest, 1..15 = one round of the movement
    shutil.copy(os.path.join(HERE,f"cp_blender_{i}.geo.json"), os.path.join(OUT_RP,"models","blocks",f"cp_blender_{i}.geo.json"))
for i in range(16):   # 0 = at rest, 1..15 = one round of the movement
    shutil.copy(os.path.join(HERE,f"cp_toaster_{i}.geo.json"), os.path.join(OUT_RP,"models","blocks",f"cp_toaster_{i}.geo.json"))
for i in range(16):   # 0 = at rest, 1..15 = one round of the movement
    shutil.copy(os.path.join(HERE,f"cp_microwave_{i}.geo.json"), os.path.join(OUT_RP,"models","blocks",f"cp_microwave_{i}.geo.json"))
for i in range(16):   # 0 = at rest, 1..15 = one round of the movement
    shutil.copy(os.path.join(HERE,f"cp_oven_{i}.geo.json"), os.path.join(OUT_RP,"models","blocks",f"cp_oven_{i}.geo.json"))
for i in range(16):   # 0 = at rest, 1..15 = one round of the movement
    shutil.copy(os.path.join(HERE,f"cp_teapot_{i}.geo.json"), os.path.join(OUT_RP,"models","blocks",f"cp_teapot_{i}.geo.json"))
for i in range(16):   # 0 = at rest, 1..15 = one round of the movement
    shutil.copy(os.path.join(HERE,f"cp_fridge_{i}.geo.json"), os.path.join(OUT_RP,"models","blocks",f"cp_fridge_{i}.geo.json"))
shutil.copy(os.path.join(HERE,"cp_vending.geo.json"), os.path.join(OUT_RP,"models","blocks","cp_vending.geo.json"))
shutil.copy(os.path.join(HERE,"hot_plate.geo.json"), os.path.join(OUT_RP,"models","blocks","cp_hot_plate.geo.json"))
shutil.copy(os.path.join(HERE,"cocoa_pod_block.geo.json"), os.path.join(OUT_RP,"models","blocks","cp_cocoa_pod_block.geo.json"))
for _g in NEW_GEOS:   # Cam's models (v0.20.4), written by import_models.py
    shutil.copy(os.path.join(HERE,"cp_%s.geo.json"%_g), os.path.join(OUT_RP,"models","blocks","cp_%s.geo.json"%_g))

# ---- RP textures ----
shutil.copy(os.path.join(HERE,"cp_blender.png"), os.path.join(OUT_RP,"textures","blocks","cp_blender.png"))
shutil.copy(os.path.join(HERE,"cp_toaster.png"), os.path.join(OUT_RP,"textures","blocks","cp_toaster.png"))
shutil.copy(os.path.join(HERE,"cp_microwave.png"), os.path.join(OUT_RP,"textures","blocks","cp_microwave.png"))
shutil.copy(os.path.join(HERE,"cp_oven.png"), os.path.join(OUT_RP,"textures","blocks","cp_oven.png"))
shutil.copy(os.path.join(HERE,"cp_teapot.png"), os.path.join(OUT_RP,"textures","blocks","cp_teapot.png"))
shutil.copy(os.path.join(HERE,"cp_fridge.png"), os.path.join(OUT_RP,"textures","blocks","cp_fridge.png"))
shutil.copy(os.path.join(HERE,"cp_vending.png"), os.path.join(OUT_RP,"textures","blocks","cp_vending.png"))
shutil.copy(os.path.join(HERE,"cp_hot_plate.png"), os.path.join(OUT_RP,"textures","blocks","cp_hot_plate.png"))
shutil.copy(os.path.join(HERE,"cp_hot_plate_on.png"), os.path.join(OUT_RP,"textures","blocks","cp_hot_plate_on.png"))
for t in ["cp_cocoa_bark","cp_cocoa_leaves","cp_cocoa_pod_block"]:
    shutil.copy(os.path.join(HERE,t+".png"), os.path.join(OUT_RP,"textures","blocks",t+".png"))
# the textures of Cam's models (v0.20.4), the 8 pictures of flowing chocolate and the 16 of moving ice
for t in NEW_TEX+[_strip for _tile,_strip,_n in FLIPBOOKS]:
    shutil.copy(os.path.join(HERE,t+".png"), os.path.join(OUT_RP,"textures","blocks",t+".png"))
# What moves, as in the flipbook_textures.json of his two zips (only the names are the mod's): 2 ticks a picture.
json.dump([{"flipbook_texture":"textures/blocks/"+_strip,"atlas_tile":_tile,
            "ticks_per_frame":2,"frames":list(range(_n)),"blend_frames":False} for _tile,_strip,_n in FLIPBOOKS],
          open(os.path.join(OUT_RP,"textures","flipbook_textures.json"),"w"), indent=1)
terrain={"resource_pack_name":"cooking_plus","texture_name":"atlas.terrain","texture_data":{
  "cp_blender":{"textures":"textures/blocks/cp_blender"},
  "cp_toaster":{"textures":"textures/blocks/cp_toaster"},
  "cp_microwave":{"textures":"textures/blocks/cp_microwave"},
  "cp_oven":{"textures":"textures/blocks/cp_oven"},
  "cp_teapot":{"textures":"textures/blocks/cp_teapot"},
  "cp_fridge":{"textures":"textures/blocks/cp_fridge"},
  "cp_vending":{"textures":"textures/blocks/cp_vending"},
  "cp_hot_plate":{"textures":"textures/blocks/cp_hot_plate"},
  "cp_hot_plate_on":{"textures":"textures/blocks/cp_hot_plate_on"},
  "cp_cocoa_bark":{"textures":"textures/blocks/cp_cocoa_bark"},
  "cp_cocoa_leaves":{"textures":"textures/blocks/cp_cocoa_leaves"},
  "cp_cocoa_pod_block":{"textures":"textures/blocks/cp_cocoa_pod_block"}}}
for t in NEW_TEX: terrain["texture_data"][t]={"textures":"textures/blocks/"+t}
terrain["texture_data"].update(dine_terrain)
json.dump(terrain, open(os.path.join(OUT_RP,"textures","terrain_texture.json"),"w"), indent=1)

# ---- painted machine screens: Cam's GUI pictures as the menus, with tap spots on what he drew ----
# Everything about them (where the spots are, which button is which) is in cp_ui.py.
sys.path.insert(0, HERE)
import cp_ui
_ui_doc, _ui_sizes = cp_ui.build_ui(HERE, OUT_RP, OUT_BP)
print("painted screens:", len(cp_ui.SCREENS), {k: "%dx%d" % v for k, v in _ui_sizes.items()})

# ---- sounds: the four sound files Cam sent (stock sounds he picked; see assets/uploads/sounds/SOURCES.md) ----
# The .ogg files in build/sounds are made from those .mp3 files by tools/sounds/make_sounds.py - the game
# cannot play .mp3. Names here = the names the script plays.
SOUNDS={
 "cp.microwave_run":   (["microwave_run"], 0.7, 16.0),    # 15 s of hum, then the beeps of the same recording (the Microwave cooks 15 s)
 "cp.microwave_button":(["microwave_button"], 1.0, 16.0),
 "cp.coffee_pour":     (["coffee_pour"], 1.0, 16.0),
 "cp.knife_cut":       (["knife_cut_%d"%i for i in range(1,7)], 1.0, 16.0),   # one of the six chops of the recording, picked by the game
}
# The distances are written with a decimal point on purpose: under this format_version the game silently drops a
# whole number (Mojang bug MCPE-154378; Mojang's own file writes 16.0). 16 blocks is also the most a sound played
# at volume 1 is heard at all, so a larger number here would change nothing.
assert all(isinstance(v[2], float) for v in SOUNDS.values())
os.makedirs(os.path.join(OUT_RP,"sounds","cp"))
_sdef={}
for _sid,(_files,_vol,_dist) in sorted(SOUNDS.items()):
    for _f in _files: shutil.copy(os.path.join(HERE,"sounds",_f+".ogg"), os.path.join(OUT_RP,"sounds","cp",_f+".ogg"))
    _sdef[_sid]={"category":"block","max_distance":_dist,"sounds":[{"name":"sounds/cp/"+_f,"volume":_vol} for _f in _files]}
json.dump({"format_version":"1.14.0","sound_definitions":_sdef}, open(os.path.join(OUT_RP,"sounds","sound_definitions.json"),"w"), indent=1)
_used=set(re.findall(r'"(cp\.[a-z_]+)"', open(os.path.join(HERE,"cp_main.js"),encoding="utf-8").read()))
assert _used==set(SOUNDS), ("sounds the script plays and sounds in the pack differ", sorted(_used ^ set(SOUNDS)))
print("sounds:", len(SOUNDS), "names,", sum(len(v[0]) for v in SOUNDS.values()), "files")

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
      "pear":"Pear",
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
 # teas are drinkable (their FOOD_FX effects were defined but never fired without a food component):
 "green_tea":(2,0.6),"black_tea":(2,0.6),"chai_tea":(2,0.6),"chamomile_tea":(2,0.6),"citrus_tea":(2,0.6),
 "berry_tea":(2,0.6),"lavender_tea":(2,0.6),"matcha_tea":(2,0.6),"mint_tea":(2,0.6),
 # sweet finished consumables that had no way to be eaten:
 "honey":(4,0.6),"maple_syrup":(4,0.6),"sugar_cube":(1,0.3),
 # v0.18: Cam's roast chicken sprite (creative inventory only for now, no recipe yet)
 "roast_chicken":(10,0.8),
 # v0.20.4: from his Chocolate Fountain pack. A dipped food fills 2 more than the plain one
 # (strawberry 2, vanilla apple 4, vanilla cookie 2, marshmallow 1).
 "marshmallow":(1,0.3),"chocolate_dipped_strawberry":(4,0.6),"chocolate_dipped_marshmallow":(3,0.3),
 "chocolate_dipped_apple":(6,0.6),"chocolate_dipped_cookie":(4,0.3),
}
# v0.20.3: Cam's Filtered Water Bucket (what the Water Filter gives). Made like the one in his own Water
# Filter add-on: a drink that fills nothing, can always be drunk, hands the empty bucket back, does not stack.
FOOD["filtered_water_bucket"]=(0,0.0,True)
FOOD.update({"red_slushy":(3,0.3,True),"blue_slushy":(3,0.3,True)})   # v0.20.5: a filled cup; the empty cup comes back
CONVERTS_TO={"filtered_water_bucket":"minecraft:bucket","red_slushy":"cp:empty_slushy_cup","blue_slushy":"cp:empty_slushy_cup"}     # what is left after eating / drinking (the soups' bowl is added below)
STACK={"filtered_water_bucket":1}
NO_FOOD_TAG={"filtered_water_bucket"}                        # a bucket of water is not "food" for anything that asks
NICE["filtered_water_bucket"]="Filtered Water Bucket"
HIDDEN_ITEMS=set()                                          # items only the game hands out, not in the creative list
# drinks use the drinking animation instead of eating
# v0.20.6: the five things of his vending picture (lifted out of it by extract_vend_items.py)
FOOD.update({"soda_can":(2,0.3,True),"bottled_water":(1,0.3,True),"chips":(4,0.6),"chocolate_bar":(5,0.6),"energy_drink":(3,0.6,True)})
DRINKS={"soda_can","bottled_water","energy_drink","red_slushy","blue_slushy","cola","limeade","fruit_punch","hot_chocolate","filtered_water_bucket",
 "stardust_shake","pumpkin_shake","cactus_tea",
 "green_tea","black_tea","chai_tea","chamomile_tea","citrus_tea",
 "berry_tea","lavender_tea","matcha_tea","mint_tea"}
# merge foods cut from Cam's 225-food sheet (his pixels, deduped by integrate_sheet.py)
_sf=os.path.join(HERE,"sheet_foods.json")
if os.path.exists(_sf):
    for _id,_d in json.load(open(_sf)).items():
        NICE.setdefault(_id,_d["name"])
        if _d.get("food"): FOOD.setdefault(_id, tuple(_d["food"]))
        if _d.get("drink"): DRINKS.add(_id)
# v0.7: apple bite-state variants are edible (small bites) so the eat-chain works; nice names
for _bv,_f in {"apple_bitten":(2,0.3),"apple_core":(1,0.3)}.items(): FOOD.setdefault(_bv,_f)
NICE.setdefault("apple_bitten","Bitten Apple"); NICE.setdefault("apple_core","Apple Core")
# tools/weapons (Cam's exact textures, held like a tool). name -> extra components merged in.
# minecraft:damage is a plain int = EXTRA attack damage (verified: needs format_version>=1.20.30,
# keep well under 255). hand_equipped => rendered angled in hand like a sword.
TOOLS={
 "machete":{"minecraft:damage":4,"minecraft:hand_equipped":True,"minecraft:max_stack_size":1},
}
NICE.setdefault("machete","Machete")
NICE.setdefault("cocoa_pod","Cocoa Pod"); NICE.setdefault("cocoa_pod_cut","Cut Cocoa Pod")
# Dishes whose machine recipe uses a wooden bowl (read from the script, so the two cannot drift apart).
BOWL_DISHES={m.group(1) for m in re.finditer(r'rcp\("[^"]*",\s*"cp:([a-z0-9_]+)",\s*\[[^\n]*\["minecraft:bowl",\s*1\]', open(os.path.join(HERE,"cp_main.js"),encoding="utf-8").read())}
assert len(BOWL_DISHES)==10 and BOWL_DISHES<=set(FOOD), sorted(BOWL_DISHES)
for _c in IMPORTED["spills"]:                # the plate with a drink on it, picked up (drink it: the empty plate stays)
    _i="spilled_plate_"+_c; FOOD[_i]=(1,0.1,True); DRINKS.add(_i); STACK[_i]=1; NO_FOOD_TAG.add(_i); CONVERTS_TO[_i]="cp:plate"; NICE[_i]="Plate of "+SPILL_NICE[_c]; HIDDEN_ITEMS.add("spilled_plate_"+_c)
item_tex={}; item_lang=[]; food_count=0
for png in sorted(glob.glob(os.path.join(HERE,"items","cp_*.png"))):
    key=os.path.splitext(os.path.basename(png))[0]          # cp_apple
    name=key[3:]                                             # apple
    shutil.copy(png, os.path.join(OUT_RP,"textures","items",key+".png"))
    item_tex[key]={"textures":f"textures/items/{key}"}
    disp=NICE.get(name, name.replace("_"," ").title())
    # Icon + name the way item format 1.20.60+ wants them. A real Bedrock server (1.26.71) logged
    # "minecraft:icon -> texture: ... not present in the Schema" for the old {"texture": key} form
    # (so the picture was dropped), and it reports the name key as item.cp:<name> - without ".name".
    comps={"minecraft:icon":{"textures":{"default":key}},"minecraft:display_name":{"value":disp},
           "minecraft:max_stack_size":64}
    if name in FOOD:
        nut,sat,*rest=FOOD[name]; always=bool(rest and rest[0])
        comps["minecraft:food"]={"nutrition":nut,"saturation_modifier":sat,"can_always_eat":always}
        if name in BOWL_DISHES: comps["minecraft:food"]["using_converts_to"]="minecraft:bowl"   # eaten -> empty bowl back, like vanilla stews
        if name in CONVERTS_TO: comps["minecraft:food"]["using_converts_to"]=CONVERTS_TO[name]
        comps["minecraft:use_animation"]="drink" if name in DRINKS else "eat"
        comps["minecraft:use_modifiers"]={"use_duration":1.6,"movement_modifier":0.35}
        if name not in NO_FOOD_TAG: comps["minecraft:tags"]={"tags":["minecraft:is_food"]}
        food_count+=1
    if name in STACK: comps["minecraft:max_stack_size"]=STACK[name]
    if name in TOOLS:
        comps.update(TOOLS[name])          # weapon/tool components (e.g. machete 4 dmg, stack 1)
    item={"format_version":"1.21.80","minecraft:item":{
        "description":{"identifier":f"cp:{name}","menu_category":{"category":"none" if name in HIDDEN_ITEMS else "items"}},
        "components":comps}}
    json.dump(item, open(os.path.join(OUT_BP,"items",f"{key}.json"),"w"), indent=1)
    item_lang.append(f"item.cp:{name}={disp}")         # the key the game really asks for
    item_lang.append(f"item.cp:{name}.name={disp}")    # old-style key, harmless to keep
print("edible foods:",food_count)
json.dump({"resource_pack_name":"cooking_plus","texture_name":"atlas.items","texture_data":item_tex},
          open(os.path.join(OUT_RP,"textures","item_texture.json"),"w"), indent=1)
print("custom items:",len(item_tex))

# ---- RP lang ----
tile_lang=("tile.cp:blender.name=Blender\ntile.cp:toaster.name=Toaster\ntile.cp:microwave.name=Microwave\n"
           "tile.cp:oven.name=Oven\ntile.cp:teapot.name=Teapot\ntile.cp:fridge.name=Fridge\ntile.cp:vending.name=Vending Machine\n"
           "tile.cp:coffee.name=Coffee Machine\ntile.cp:water_filter.name=Water Filter\ntile.cp:hot_plate.name=Hot Plate\n"
           "tile.cp:cocoa_log.name=Cocoa Log\ntile.cp:cocoa_leaves.name=Cocoa Leaves\ntile.cp:cocoa_pod_block.name=Hanging Cocoa Pod\n"
           "tile.cp:deep_fryer.name=Deep Fryer\ntile.cp:stand_mixer.name=Stand Mixer\ntile.cp:pasta_press.name=Pasta Press\ntile.cp:waffle_iron.name=Waffle Iron\ntile.cp:popcorn_maker.name=Popcorn Maker\n"
           "tile.cp:knife_block.name=Knife Block\ntile.cp:air_fryer.name=Air Fryer\ntile.cp:chocolate_fountain.name=Chocolate Fountain\n"
           "tile.cp:slushy_maker.name=Slushy Maker\n")
tile_lang += "".join("tile.cp:vending_%s.name=%s Vending Machine\n"%(_c,_c.replace("_"," ").title()) for _c in WOOL)
# A placeable food is named like the item of that name - except where the item is another thing (the item
# cp:chai_tea is a tea bag, his block is a cup of chai; the item cp:onion is yellow, his block's onion is not).
PLACED_NICE={"chai_tea":"Chai Tea","onion":"Onion","butter_block":"Butter"}
tile_lang += "".join("tile.cp:placed_%s.name=%s (Block)\n"%(_n, PLACED_NICE.get(_n, NICE.get(_n, _n.replace("_"," ").title()))) for _n in sorted(PLACED))
tile_lang += "\n".join(dine_lang) + "\n"
tile_lang += "tile.cp:slush_spill.name=Spilled Slushy\n" + "".join("tile.cp:spilled_plate_%s.name=Plate of %s\n"%(_c,_v) for _c,_v in sorted(SPILL_NICE.items()))
open(os.path.join(OUT_RP,"texts","en_US.lang"),"w").write(
  tile_lang + "\n".join(item_lang) + "\npack.name=Cooking Plus\npack.description=Animated kitchen machines\n")
json.dump(["en_US"], open(os.path.join(OUT_RP,"texts","languages.json"),"w"))

# ---- zip to mcaddon ----
# Written next to the cooking-plus folder (the repo root). Files go in sorted, with one fixed time
# stamp, so the same sources always give the same bytes (a rebuild without changes = no git diff).
addon=os.path.normpath(os.path.join(HERE,"..","..","cooking-plus.mcaddon"))
if os.path.exists(addon): os.remove(addon)
with zipfile.ZipFile(addon,"w",zipfile.ZIP_DEFLATED) as z:
    for base,label in ((OUT_BP,"CookingPlus_BP"),(OUT_RP,"CookingPlus_RP")):
        for root,dirs,files in os.walk(base):
            dirs.sort()
            for fn in sorted(files):
                fp=os.path.join(root,fn)
                arc=os.path.join(label, os.path.relpath(fp,base)).replace(os.sep,"/")
                zi=zipfile.ZipInfo(arc,date_time=(2026,1,1,0,0,0)); zi.compress_type=zipfile.ZIP_DEFLATED; zi.external_attr=0o644<<16
                z.writestr(zi,open(fp,"rb").read())
print("built",addon, os.path.getsize(addon),"bytes")
with zipfile.ZipFile(addon) as z:
    print("entries:",len(z.namelist()))
    for n in sorted(z.namelist()): print("  ",n)
