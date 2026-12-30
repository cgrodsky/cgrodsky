import json, os, re, shutil, zipfile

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
VER=[0,20,2]; ENG=[1,21,80]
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
# The models come from Cam's "Minecraft-style asset pack V2" (cooking-plus/assets/uploads/
# cooking_plus_minecraft_style_v2_complete.zip, folder cp/). The ones the build uses are copied,
# unchanged, into build/food3d/ - add the files there when FOOD3D grows.
BBV2=os.path.join(HERE,"food3d")
FOOD3D=["apple","apple_bitten","apple_core"]      # prototype; expands to all 281 once the pose is confirmed
os.makedirs(os.path.join(OUT_RP,"attachables"),exist_ok=True)
os.makedirs(os.path.join(OUT_RP,"animations"),exist_ok=True)
os.makedirs(os.path.join(OUT_RP,"models","entity","cpf"),exist_ok=True)
os.makedirs(os.path.join(OUT_RP,"textures","cpf"),exist_ok=True)
HAND_BIND="q.item_slot_to_bone_name(context.item_slot)"
f3d=0
for _nm in FOOD3D:
    _bb=os.path.join(BBV2,_nm+".bbmodel"); _tx=os.path.join(BBV2,_nm+".png")
    if not (os.path.exists(_bb) and os.path.exists(_tx)): raise SystemExit("missing 3D food model for "+_nm+" - expected "+_bb+" and "+_tx)
    _geo,_=bb_to_geo.convert(_bb,"geometry.cpf_"+_nm,binding=HAND_BIND)
    json.dump(_geo, open(os.path.join(OUT_RP,"models","entity","cpf","cpf_"+_nm+".geo.json"),"w"))
    shutil.copy(_tx, os.path.join(OUT_RP,"textures","cpf",_nm+".png"))
    _att={"format_version":"1.10.0","minecraft:attachable":{"description":{
        "identifier":"cp:"+_nm,
        "materials":{"default":"entity_alphatest","enchanted":"entity_alphatest_glint"},
        "textures":{"default":"textures/cpf/"+_nm,"enchanted":"textures/misc/enchanted_item_glint"},
        "geometry":{"default":"geometry.cpf_"+_nm},
        "animations":{"hold_first_person":"animation.cpf.hold_first_person","hold_third_person":"animation.cpf.hold_third_person"},
        "scripts":{"animate":[{"hold_first_person":"context.is_first_person == 1.0"},{"hold_third_person":"context.is_first_person == 0.0"}]},
        "render_controllers":["controller.render.item_default"]}}}
    json.dump(_att, open(os.path.join(OUT_RP,"attachables","cpf_"+_nm+".json"),"w"), indent=1)
    f3d+=1
# one shared hold pose for every 3D food (tune these numbers once from an in-game screenshot)
hold_anim={"format_version":"1.8.0","animations":{
  "animation.cpf.hold_third_person":{"loop":True,"bones":{"root":{"rotation":[-20,0,0],"position":[0,3,1],"scale":0.7}}},
  "animation.cpf.hold_first_person":{"loop":True,"bones":{"root":{"rotation":[-10,-8,0],"position":[1,2,1],"scale":0.85}}}}}
json.dump(hold_anim, open(os.path.join(OUT_RP,"animations","cpf_hold.animation.json"),"w"), indent=1)
print("3D-in-hand foods:",f3d)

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
shutil.copy(os.path.join(HERE,"hot_plate.geo.json"), os.path.join(OUT_RP,"models","blocks","cp_hot_plate.geo.json"))
shutil.copy(os.path.join(HERE,"cocoa_pod_block.geo.json"), os.path.join(OUT_RP,"models","blocks","cp_cocoa_pod_block.geo.json"))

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
# simple-block textures for coffee + water filter (their GUIs attach to these blocks)
for t in ["cp_coffee_block","cp_water_filter_block"]:
    shutil.copy(os.path.join(HERE,t+".png"), os.path.join(OUT_RP,"textures","blocks",t+".png"))
terrain={"resource_pack_name":"cooking_plus","texture_name":"atlas.terrain","texture_data":{
  "cp_coffee_block":{"textures":"textures/blocks/cp_coffee_block"},
  "cp_water_filter_block":{"textures":"textures/blocks/cp_water_filter_block"},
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
terrain["texture_data"].update(dine_terrain)
json.dump(terrain, open(os.path.join(OUT_RP,"textures","terrain_texture.json"),"w"), indent=1)

# ---- custom UI: Cam's GUI images as real menu backgrounds (JSON-UI server_form override) ----
os.makedirs(os.path.join(OUT_RP,"ui"),exist_ok=True)
os.makedirs(os.path.join(OUT_RP,"textures","ui","cpui"),exist_ok=True)
GUIS=[("teapot","Teapot"),("fridge","Fridge"),("water_filter","Water Filter"),("coffee","Coffee Machine"),("microwave","Microwave")]
for key,_ in GUIS:
    shutil.copy(os.path.join(HERE,f"cp_gui_{key}.png"), os.path.join(OUT_RP,"textures","ui","cpui",f"{key}_bg.png"))
# v0.8 EXACT LOOK: strip Minecraft's form box/title/buttons for machine menus (show ONLY Cam's PNG)
# + an invisible, full-image, clickable tap-zone (button index 0). Research-backed JSON-UI
# (wiki.bedrock.dev modifying-server-forms; Herobrine643928/Chest-UI; Mojang bedrock-samples).
from PIL import Image as _PILImg
_PILImg.new("RGBA",(8,8),(0,0,0,0)).save(os.path.join(OUT_RP,"textures","ui","cpui","transparent.png"))
bg_controls=[]
for key,marker in GUIS:
    bg_controls.append({f"cpui_bg_{key}":{
        "type":"image","texture":f"textures/ui/cpui/{key}_bg","size":["100%","100%"],
        "keep_ratio":True,                 # undistorted + centered => looks exactly like Cam's PNG
        "anchor_from":"center","anchor_to":"center","layer":0,"$marker":marker,
        "bindings":[{"binding_type":"view","source_control_name":"cpui_long_form_bg",
                     "source_property_name":"(not ((#title_text - $marker) = #title_text))",
                     "target_property_name":"#visible"}]}})
# title contains NONE of the machine names  <->  contains ANY  (for hiding vanilla / showing tap-zone)
_names=[m for _,m in GUIS]
_notany="("+" and ".join("((#title_text - '%s') = #title_text)"%n for n in _names)+")"
_anyname="(not "+_notany+")"
tap_layer={"cpui_tap_layer":{
    "type":"panel","size":["100%","100%"],"layer":5,"collection_name":"form_buttons",
    # #collection_length is REQUIRED or collection_index:0 is an invalid index and the tap reports nothing
    "bindings":[{"binding_name":"#form_button_contents","binding_name_override":"#collection_length"},
                {"binding_name":"#title_text"},
                {"binding_type":"view","source_property_name":_anyname,"target_property_name":"#visible"}],
    "controls":[{"cpui_tap0@server_form.cpui_invis_btn":{"collection_index":0}}]}}
server_form={
  "namespace":"server_form",
  "main_screen_content":{"type":"panel","size":["100%","100%"],"controls":[
     {"cpui_bg_factory":{"type":"panel","size":["100%","100%"],"factory":{"name":"server_form_factory",
        "control_ids":{"long_form":"@server_form.cpui_long_form_bg","custom_form":"@server_form.cpui_custom_form_bg"}}}},
     {"server_form_factory":{"type":"factory",
        "control_ids":{"long_form":"@server_form.long_form","custom_form":"@server_form.custom_form"}}}]},
  # hide Minecraft's whole long_form (box+title+X+buttons) ONLY when the title is a machine name
  "long_form":{"modifications":[
     {"array_name":"bindings","operation":"insert_back","value":[
        {"binding_name":"#title_text"},
        {"binding_type":"view","source_property_name":_notany,"target_property_name":"#visible"}]}]},
  "cpui_long_form_bg":{"type":"panel","size":["100%","100%"],"layer":0,
     "bindings":[{"binding_name":"#title_text"}],"controls":bg_controls+[tap_layer]},
  "cpui_custom_form_bg":{"type":"panel","size":["100%","100%"],"layer":0,"controls":[]},
  # invisible but clickable: reports ActionForm selection 0 via the vanilla form_buttons contract
  "cpui_invis_btn@common.button":{
     "size":["100%","100%"],"anchor_from":"center","anchor_to":"center",
     "$pressed_button_name":"button.form_button_click",
     # collection_details binding placed DIRECTLY on the button (vanilla form_button contract) so the press maps to the index
     "bindings":[{"binding_type":"collection_details","binding_collection_name":"form_buttons"}],
     "controls":[
        {"default":{"type":"image","texture":"textures/ui/cpui/transparent","size":["100%","100%"]}},
        {"hover":{"type":"image","texture":"textures/ui/cpui/transparent","size":["100%","100%"]}},
        {"pressed":{"type":"image","texture":"textures/ui/cpui/transparent","size":["100%","100%"]}}]}}
json.dump(server_form, open(os.path.join(OUT_RP,"ui","server_form.json"),"w"), indent=1)
print("GUI backgrounds:",len(GUIS),"| v0.8 exact-look + invisible tap-zone")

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
}
# drinks use the drinking animation instead of eating
DRINKS={"cola","limeade","fruit_punch","hot_chocolate",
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
        comps["minecraft:use_animation"]="drink" if name in DRINKS else "eat"
        comps["minecraft:use_modifiers"]={"use_duration":1.6,"movement_modifier":0.35}
        comps["minecraft:tags"]={"tags":["minecraft:is_food"]}
        food_count+=1
    if name in TOOLS:
        comps.update(TOOLS[name])          # weapon/tool components (e.g. machete 4 dmg, stack 1)
    item={"format_version":"1.21.80","minecraft:item":{
        "description":{"identifier":f"cp:{name}","menu_category":{"category":"items"}},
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
           "tile.cp:cocoa_log.name=Cocoa Log\ntile.cp:cocoa_leaves.name=Cocoa Leaves\ntile.cp:cocoa_pod_block.name=Hanging Cocoa Pod\n")
tile_lang += "\n".join(dine_lang) + "\n"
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
