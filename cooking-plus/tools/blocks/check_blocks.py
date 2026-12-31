#!/usr/bin/env python3
"""Check the block models of the built add-on without a game.
usage: python3 cooking-plus/tools/blocks/check_blocks.py <cooking-plus.mcaddon> [--old <older .mcaddon>] [--write-pins]

FOR A RELEASE ALWAYS GIVE --old (the add-on of the last release). Only then the rest poses, the textures
and the block files are held against what players already have. Without it the run says so in plain words.

Why: Mojang's dedicated server reads only the behaviour pack. A model that is missing, too big, cut from
the wrong place of its texture or moving the wrong way shows up only in the game - and a model that is
too big hides EVERY custom block in its 16x16x16 piece of the world. So this reads the add-on file itself:
  0. the file: one behaviour pack and one resource pack, no file name twice, every JSON file of the
     blocks and models can be read and names nothing twice, block textures are PNG files only, and none
     of the files this checker cannot read is there (FILES_NOT_READ)
  1. every model a block (or one of its states) asks for is in the resource pack, exactly once; the game's
     own models only by a name the game really has
  2. a moving machine ("cp:anim") has the states 0..15, one model per state, and a state changes nothing
     but the model
  3. size: at most 30 px along one axis and at most 14 px outside the block (turned parts included;
     measured by others on Windows 1.26.70.3: 31 px / 15 px outside are not drawn)
  4. faces and textures: every part has all six faces, each cut from inside the block's texture, not from
     a see-through corner and not with a size of 0; every texture a block or one of its states asks for
     is there; every PNG of the add-on can be read to its last pixel
  5. numbers have at most one decimal place where the generators made them (the game rounds to that)
  6. what every one of the 16 pictures of a moving machine SHOWS, against tables typed in by hand below:
     which parts move, how far, which way, and that nothing else changes
  7. how far the fastest part moves from one picture to the next (smoothness), with a limit per machine;
     the steps 0 -> 1 (a movement starts) and 14 -> 0 (it ends) are measured too
  8. with --old: picture 0 of every machine, every other block model, every block texture and every
     block file are the same as in the older add-on, apart from a short list typed in by hand below
  9. the blocks made from his models, against tables typed in by hand: model, parts, texture, way of
     drawing, box, facing, switch, how hard it is to break, the list it is in, its name in the lang file
 10. the textures that move: the list, the pictures (all different), no face cut from a see-through piece
 11. the new models and textures AS THEY WERE LOOKED AT: every part (place, size, every face's piece of
     the texture) and every dot of every new texture is held against pinned.json (check sums). A model
     that is mirrored, a part that moved, a face cut from another place, two pictures swapped, a
     recoloured texture, the pictures of a moving texture in another order: all of that shows only here.
     After a change made ON PURPOSE: draw the models, look, then write the file again with
       python3 cooking-plus/tools/blocks/check_blocks.py <addon> --write-pins
Needs Python 3 and Pillow (to read the PNG files).
"""
import copy, hashlib, io, itertools, json, math, os, sys, zipfile
try:
    from PIL import Image
except Exception:                                             # said in plain words in main()
    Image = None

LIMIT_LEN, OUTSIDE = 30.0, 14.0
MOVING = ["cp:blender", "cp:toaster", "cp:microwave", "cp:oven", "cp:teapot", "cp:fridge"]
SWING = {"cp:fridge"}          # played 0,1..15 and back (cp_main.js: animate(..., swing)); the others go 1..15,1..15,...
FACES = ["north", "south", "east", "west", "up", "down"]

# =====================================================================================================
# TABLES TYPED IN BY HAND
# Every number from here to the next line of "=" was typed in by hand, after looking at the add-on of
# v0.20.3 part by part. Nothing here is worked out from the generators (build_<machine>.py): a checker
# that takes its answers from the thing it checks proves nothing.
# If a movement, a model or a texture is changed ON PURPOSE, change its entry here in the same step -
# and look at the new pictures first (cpmodel.sheet), because this file only knows what was typed in.
# =====================================================================================================

# The game's own models a block may ask for by name. (All this add-on uses is the full cube.)
GAME_MODELS = {"minecraft:geometry.full_block", "minecraft:geometry.cross"}

# Model files: the kinds of file this checker can read. ("1.8.0" and "1.10.0" are an older layout.)
MODEL_FORMATS = {"1.12.0", "1.14.0", "1.16.0", "1.19.30", "1.21.0"}

# Ways of drawing a block that the game knows.
RENDER_METHODS = {"opaque", "double_sided", "blend", "alpha_test", "alpha_test_single_sided",
                  "blend_to_opaque", "alpha_test_to_opaque", "alpha_test_single_sided_to_opaque"}

# What a part and a face may be made of. Anything else (inflate, mirror, a turned bone, ...) would make
# the sizes measured here wrong, so it is refused until somebody teaches this checker about it.
PART_WORDS = {"origin", "size", "uv", "pivot", "rotation"}
FACE_WORDS = {"material_instance", "uv", "uv_size"}
BONE_WORDS = {"name", "pivot", "cubes"}

# Files of the resource pack that can change how blocks look and that this add-on does not have today.
# This checker does not read them: if one is added, the checker must learn to read it first.
FILES_NOT_READ = {"blocks.json"}

# ---- v0.20.4: textures that move (textures/flipbook_textures.json). The game shows the pictures of a tall
# file one after the other in place of a block texture. Typed in from the two notes Cam's zips carry:
# the block texture that moves -> (the file with the pictures one under the other, how many, ticks a picture)
# (v0.20.5: only the dots that move are in it, 64 x 64 a picture; it was 256 x 256, and the game copies every picture)
FLIPBOOKS = {"cp_chocolate_flow": ("textures/blocks/cp_chocolate_flow_frames", 8, 2),
             "cp_slush_moving": ("textures/blocks/cp_slush_moving_frames", 16, 2)}
FLIPBOOK_SIZE = (64, 64)
# The parts of a model that carry a texture of their own (material_instance): the name -> the textures it may have.
PART_TEXTURES = {"flow": {"cp_chocolate_flow"}, "slush": {"cp_slush_still", "cp_slush_moving"}, "dish": {"cp_placed_ware_plate"},
                 "case": {"cp_vending_case_" + c for c in "white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black".split()}}

# Faces that are cut from a fully see-through piece of the texture ON PURPOSE: (part, face).
# The Vending Machine has these nine (up / down / east faces of six small parts behind its window); they
# are the same in v0.20.2. A see-through face is simply not drawn, so list one only if that is wanted.
HIDDEN_FACES = {"geometry.cp_vending": {(2, "up"), (2, "down"), (3, "east"), (6, "up"), (6, "down"), (7, "east"),
                                        (10, "up"), (10, "down"), (11, "east")}}
HIDDEN_FACES["geometry.cp_vending_colour"] = HIDDEN_FACES["geometry.cp_vending"]

# How many parts picture 0 (the machine at rest) has. Pictures 1..15 have the same number - only the
# Teapot gets parts on top: its puffs of steam.
PARTS = {"cp:blender": 15, "cp:toaster": 11, "cp:microwave": 18, "cp:oven": 1, "cp:teapot": 13, "cp:fridge": 13}

# Names for the parts that are talked about in the messages (the number is the part's place in the file).
PART_NAMES = {
    "cp:fridge": {8: "the milk", 10: "the door", 11: "the door handle", 12: "the screen on the door"},
    "cp:microwave": {0: "the back wall", 2: "the ceiling", 13: "the plate", 14: "the food", 15: "the glass door",
                     16: "the door handle", 17: "the door lip"},
    "cp:blender": {3: "the drink", 4: "the swirl on the drink", 5: "blade 1", 6: "blade 2", 7: "the lower jar",
                   8: "the upper jar", 9: "the lid", 10: "the knob"},
    "cp:toaster": {0: "the body", 6: "toast slice 1", 7: "toast slice 2", 8: "the lever", 9: "the lever knob"},
    "cp:oven": {0: "the oven"},
    "cp:teapot": {4: "the lid", 5: "the dome of the lid", 6: "the knob", 9: "the spout tip"},
}

# ---- Fridge: how far the door stands open in each picture (degrees around the hinge; 0 = shut,
#      below 0 = opening OUT of the fridge). Door, handle and screen turn together around one hinge.
FRIDGE_DOOR = [0, -1, -4, -9, -16, -24, -33, -43, -53, -63, -72, -80, -87, -92, -95, -96]
FRIDGE_HINGE = [-6, 14, 6]

# ---- Microwave and Blender: a full turn per round, 24 degrees per picture (picture 15 is back at 0).
TURN_24 = [0, 24, 48, 72, 96, 120, 144, 168, 192, 216, 240, 264, 288, 312, 336, 0]
# ---- Blender: the square swirl on the drink does half a turn per round, 12 degrees per picture.
TURN_12 = [0, 12, 24, 36, 48, 60, 72, 84, 96, 108, 120, 132, 144, 156, 168, 180]
MICROWAVE_PLATE_CENTRE = [-1, 1.25, -2.5]
BLENDER_BLADE_CENTRE = [0, 11.65, 0]

# ---- Microwave: the light inside (the inner face of the back wall and the under side of the ceiling).
#      Three tiles of the texture: dim, middle, bright - one slow pulse per round, dim at rest.
_DIM, _MID, _BRIGHT = [32.5, 32.5], [48.5, 32.5], [0.5, 48.5]
MICROWAVE_LIGHT = [_DIM, _DIM, _DIM, _MID, _MID, _MID, _BRIGHT, _BRIGHT, _BRIGHT, _BRIGHT, _BRIGHT, _MID, _MID, _MID, _DIM, _DIM]

# ---- Blender: the drink. How high it stands, its colour (three tiles), and where the swirl on top of it
#      is (it rides on the drink: its place and the point it turns around go up and down with it).
BLENDER_DRINK_HEIGHT = [5, 5.2, 5.6, 5.9, 6, 5.8, 5.3, 5, 5, 5.3, 5.8, 6, 5.9, 5.6, 5.2, 5]
BLENDER_SWIRL_Y = [16, 16.2, 16.6, 16.9, 17, 16.8, 16.3, 16, 16, 16.3, 16.8, 17, 16.9, 16.6, 16.2, 16]
BLENDER_SWIRL_CENTRE_Y = [16.5, 16.7, 17.1, 17.4, 17.5, 17.3, 16.8, 16.5, 16.5, 16.8, 17.3, 17.5, 17.4, 17.1, 16.7, 16.5]
_PINK, _PURPLE, _VIOLET = [48.5, 0.5], [32.5, 32.5], [48.5, 32.5]
BLENDER_DRINK_COLOUR = [_PINK, _PINK, _PINK, _PURPLE, _PURPLE, _PURPLE, _VIOLET, _VIOLET, _VIOLET, _VIOLET, _VIOLET,
                        _PURPLE, _PURPLE, _PURPLE, _PINK, _PINK]

# ---- Toaster: how high the two slices, the lever and its knob stand. They rise to picture 8 and come
#      down again; picture 15 is down like picture 0. Nothing ever stands lower than at rest.
TOAST_Y = [1, 2.6, 4.1, 5.4, 6.7, 7.7, 8.4, 8.8, 9, 8.8, 8.2, 7.3, 6, 4.5, 2.8, 1]
LEVER_Y = [3, 3.8, 4.5, 5.2, 5.8, 6.3, 6.7, 6.9, 7, 6.9, 6.6, 6.2, 5.5, 4.8, 3.9, 3]
LEVER_KNOB_Y = [5, 5.8, 6.5, 7.2, 7.8, 8.3, 8.7, 8.9, 9, 8.9, 8.6, 8.2, 7.5, 6.8, 5.9, 5]

# ---- Oven: the fire. Picture 0 is off; pictures 1..15 flicker between a low and a high fire and never
#      show "off". Each look is a tile for the top and a tile for the front (the side with the door).
OVEN_FIRE = ["off", "low", "low", "low", "high", "high", "high", "high", "low", "low", "high", "high", "high", "high", "high", "low"]
OVEN_TOP_TILE = {"off": [0, 0], "low": [16, 0], "high": [32, 0]}
OVEN_FRONT_TILE = {"off": [16, 16], "low": [32, 16], "high": [48, 16]}

# ---- Teapot: the steam. A puff leaves the spout in pictures 1, 4 and 7 and rises for 9 pictures.
#      TEAPOT_PUFF: a puff by its age (0 = just out of the spout): where it stands, how big it is (a cube),
#      which steam tile it is cut from. TEAPOT_STEAM: the ages of the puffs each picture shows, oldest
#      first. Picture 0 (at rest) shows none; every other picture shows at least one.
_THICK, _THIN = [0.5, 32.5], [48.5, 16.5]
TEAPOT_PUFF = [([-9.5, 7.2, -0.6], 1.2, _THICK), ([-9.5, 7.9, -0.8], 1.6, _THICK), ([-9.4, 8.6, -0.9], 1.8, _THICK),
               ([-9.3, 9.3, -1], 2.0, _THICK), ([-9.1, 10.2, -1], 2.0, _THICK), ([-8.8, 11.1, -1], 2.0, _THIN),
               ([-8.5, 12, -0.9], 1.8, _THIN), ([-8.2, 12.9, -0.8], 1.6, _THIN), ([-7.8, 14, -0.6], 1.2, _THIN)]
TEAPOT_STEAM = [[], [0], [1], [2], [3, 0], [4, 1], [5, 2], [6, 3, 0], [7, 4, 1], [8, 5, 2], [6, 3], [7, 4], [8, 5], [6], [7], [8]]

# ---- The rules that put the tables above onto the parts: (what changes, which parts, table).
#      "turn"  = degrees around the upright axis      "centre" = the point a part turns around (all pictures)
#      "y"     = how high the part stands             "centre_y" = how high that point is
#      "height"= how tall the part is                 "tile" = which piece of the texture a face shows
#      EVERYTHING that is not named here must be exactly as in picture 0, in all 16 pictures.
MOVES = {
    "cp:fridge": [("turn", (10, 11, 12), FRIDGE_DOOR), ("centre", (10, 11, 12), FRIDGE_HINGE)],
    "cp:microwave": [("turn", (13, 14), TURN_24), ("centre", (13, 14), MICROWAVE_PLATE_CENTRE),
                     ("tile", ((0, "north"), (2, "down")), MICROWAVE_LIGHT)],
    "cp:blender": [("height", (3,), BLENDER_DRINK_HEIGHT), ("tile", tuple((3, f) for f in FACES), BLENDER_DRINK_COLOUR),
                   ("y", (4,), BLENDER_SWIRL_Y), ("centre_y", (4,), BLENDER_SWIRL_CENTRE_Y), ("turn", (4,), TURN_12),
                   ("turn", (5, 6), TURN_24), ("centre", (5, 6), BLENDER_BLADE_CENTRE)],
    "cp:toaster": [("y", (6, 7), TOAST_Y), ("y", (8,), LEVER_Y), ("y", (9,), LEVER_KNOB_Y)],
    "cp:oven": [("tile", ((0, "up"),), [OVEN_TOP_TILE[f] for f in OVEN_FIRE]),
                ("tile", ((0, "north"),), [OVEN_FRONT_TILE[f] for f in OVEN_FIRE])],
    "cp:teapot": [],               # the pot itself never moves; the steam is in TEAPOT_STEAM
}

# A part that looks the same again after part of a turn (degrees). The Blender's swirl is a plain square.
LOOKS_THE_SAME_EVERY = {("cp:blender", 4): 90}

# How far (px) a part may move between two pictures that follow each other - a little above what each
# machine does today (blender 1.27, toaster 1.80, microwave 1.25, teapot steam 1.19, fridge 2.10; the Oven
# is one cube that never moves, only its fire tiles change).
MAX_STEP = {"cp:blender": 1.3, "cp:toaster": 1.9, "cp:microwave": 1.3, "cp:oven": 0.0, "cp:teapot": 1.2, "cp:fridge": 2.2}

# Parts that come and go. Teapot: the pot is the first 13 parts, every part after that is a puff of steam.
# A puff may only appear at the spout tip and only vanish at the top of its way ("top_y"). When a movement
# ends (picture 14, then the rest pose) the one puff that is left is a step below the top ("end_y").
STEAM = {"cp:teapot": {"from": 13, "spout": (-8.9, 7.8, 0.0), "top_y": 14.0, "end_y": 13.7}}

# ---- Compared with the OLDER add-on (--old). Everything not listed here must be the same as before.
# Picture 0 (the rest pose): (part, face) -> what the face must be cut from NOW.
# One entry: the Microwave's light moved from the outside of its back wall (south) to the inside (north).
REST_CHANGED = {"cp:microwave": {(0, "north"): {"uv": [32.5, 32.5], "uv_size": [15, 15]},
                                 (0, "south"): {"uv": [0.5, 0.5], "uv_size": [15, 15]}}}
# (A texture counts as the same when its file is the same, byte for byte - or, if it was only stored in
# another way, when every dot of the picture is the same.)
# Block files: the pieces that may differ. The six machines went from 5 to 16 values of "cp:anim"; what
# these two pieces must hold now is checked exactly in step 2.
BLOCK_PIECES_CHANGED = {bid: ("states", "permutations") for bid in MOVING}
TEXTURES_CHANGED = {}              # "textures/blocks/<name>.png" -> the sha256 the file must have now
# (TEXTURE_KEYS_CHANGED = keys of terrain_texture.json that may differ or be new, NEW_BLOCKS = blocks the older
#  add-on did not have, NEW_TEXTURES = "textures/blocks/<name>.png" files it did not have: all three follow
#  from the table of v0.20.4's blocks below.)

# ---- v0.20.4: the blocks made from the models Cam sent. Typed in from his files, part counts counted there.
# A block turns to face the player who puts it down. Microsoft's table (the model's front looks north):
FACING = {"north": 180, "south": 0, "east": 90, "west": 270}
# block -> (model, its parts, texture, how it is drawn, the look while switched on = (model, its parts, texture)
#           or None, the box a player bumps into and points at = the outline of the model: corner, size)
MODEL_BLOCKS = {
    "cp:coffee":             ("geometry.cp_coffee", 4, "cp_coffee", "blend", None, [-6, 0, -6], [12, 14, 12]),
    "cp:water_filter":       ("geometry.cp_water_filter", 44, "cp_water_filter", "opaque", None, [-7, 0, -7.3], [14, 15.3, 13.4]),
    # five machines of an older zip (v0.20.5); sizes from his files (his handles reach a pixel out of the block: the box stops at its edge)
    "cp:deep_fryer":        ("geometry.cp_deep_fryer", 8, "cp_deep_fryer", "opaque", None, [-7, 0, -8], [14, 12, 15]),
    "cp:stand_mixer":       ("geometry.cp_stand_mixer", 6, "cp_stand_mixer", "opaque", None, [-6, 0, -7], [12, 15, 14]),
    "cp:pasta_press":       ("geometry.cp_pasta_press", 6, "cp_pasta_press", "opaque", None, [-7, 0, -6], [13, 15, 12]),
    "cp:waffle_iron":       ("geometry.cp_waffle_iron", 5, "cp_waffle_iron", "opaque", None, [-7, 0, -8], [14, 7.5, 16]),
    "cp:popcorn_maker":     ("geometry.cp_popcorn_maker", 5, "cp_popcorn_maker", "blend", None, [-7, 0, -7], [14, 16, 14]),
    "cp:knife_block":        ("geometry.cp_knife_block", 35, "cp_knife_block", "opaque", None, [-5.7, 0, -4.8], [11.4, 13.4, 9.6]),
    "cp:air_fryer":          ("geometry.cp_air_fryer", 3, "cp_air_fryer", "opaque", ("geometry.cp_air_fryer", 3, "cp_air_fryer_on"), [-6, 0, -7.5], [12, 14, 13.5]),
    "cp:chocolate_fountain": ("geometry.cp_chocolate_fountain_off", 61, "cp_chocolate_fountain_off", "opaque",
                              ("geometry.cp_chocolate_fountain_on", 110, "cp_chocolate_fountain_on"), [-7.4, 0, -7.4], [14.8, 15.2, 14.8]),
    # the dishes (v0.20.5: open ones, the same the foods stand in; closed boxes before)
    "cp:plate":              ("geometry.cp_food_ware_plate", None, "cp_placed_ware_plate", "opaque", None, None, None),
    "cp:bowl":               ("geometry.cp_food_ware_bowl", None, "cp_placed_ware_bowl", "opaque", None, None, None),
    "cp:mug":                ("geometry.cp_food_ware_mug", None, "cp_placed_ware_mug", "opaque", None, None, None),
    "cp:drinking_glass":     ("geometry.cp_food_ware_drinking_glass", None, "cp_placed_ware_drinking_glass", "blend", None, None, None),
}
# His 170 placeable foods: since v0.20.5 each has its own model (geometry.cp_food_<name>, from food-bbmodels/), so the
# table says None for its parts and its box: 5 to FOOD_PARTS parts, and the box must be the model's outline. What
# each looks like is held by the pins (step 11). The block is cp:placed_<name>, its texture cp_placed_<name>.
FOOD_PARTS = 110
# The foods in clear glass (drawn "blend"); all others are solid ("opaque").
GLASS_FOODS = set("""bubble_tea cold_brew dirty_matcha_latte frappuccino horchata iced_coffee iced_latte iced_tea kombucha
        lemonade_pitcher milkshake nitro_cold_brew smoothie americano apple_cider cafe_mocha caramel_macchiato double_espresso
        irish_coffee macchiato red_eye honey_jar jam_jar maple_syrup olive_oil pesto pickle_jar soy_sauce vinegar""".split())
# v0.20.5: which dish a food goes on or in (all that are not named go on a plate; "" = stands on its own)
DISH = {n: d for d, names in {
    "cp:bowl": """creme_brulee trail_mix bibimbap cereal curry fried_rice guacamole hummus_bowl kimchi marinara olive_bowl pho ramen ranch
        salsa sauerkraut smoothie_bowl soup stew""",
    "cp:mug": """americano apple_cider black_coffee cafe_au_lait cafe_mocha cappuccino caramel_macchiato chai_tea double_espresso espresso flat_white
        hot_chocolate irish_coffee latte macchiato matcha_latte pumpkin_spice_latte red_eye turkish_coffee vienna_coffee""",
    "cp:drinking_glass": "bubble_tea cold_brew dirty_matcha_latte frappuccino horchata iced_coffee iced_latte iced_tea milkshake nitro_cold_brew smoothie",
    "cp:serving_tray": "dumplings jerky mochi prosciutto salami_slices mozzarella_ball pickled_ginger",
    "": "bbq_sauce honey_jar jam_jar maple_syrup mustard olive_oil pesto pickle_jar soy_sauce sriracha teriyaki vinegar kombucha lemonade_pitcher"}.items() for n in names.split()}
COLOURS = "white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black".split()    # the wool colours
# The Vending Machines: his model as it always was (its numbers have more than one decimal, the game rounds them), one
# picture for the case per colour. (block: model, texture, texture of the case)
VENDING = {"cp:vending": ("geometry.cp_vending", "cp_vending", None), **{"cp:vending_" + c: ("geometry.cp_vending_colour", "cp_vending", "cp_vending_case_" + c) for c in COLOURS}}
VENDING_BOX = {"origin": [-8, 0, -6], "size": [16, 16, 12]}
SPILLS = "amber blue coffee green orange pink red tan water white yellow".split()     # the colours of a plate with a spilled drink
# (grouped as in his zip; the groups mean nothing to the checker)
PLACED = {
    "plate": """alfajor arepa bacon baklava brownie burger burrito cannoli cheesecake churros creme_brulee donut dumplings
        eclair empanada falafel french_fries fudge_square granola_bar gyro hot_dog jalapeno_poppers jerky macaron mochi
        mozzarella_sticks muffin nachos_supreme omelette onion_rings pad_thai pancakes panna_cotta pavlova pie_slice
        pizza_slice potato_skins prosciutto rice_cake salami_slices samosa shawarma sushi taco tiramisu toast_butter
        trail_mix truffle_chocolate waffle""".split(),
    "bowl": """alfredo bibimbap cereal curry edamame fried_rice guacamole hummus_bowl kimchi marinara olive_bowl pho
        pickled_ginger ramen ranch salsa sauerkraut smoothie_bowl soup stew""".split(),
    "cup": """americano apple_cider black_coffee cafe_au_lait cafe_mocha cappuccino caramel_macchiato chai_tea
        double_espresso espresso flat_white hot_chocolate irish_coffee latte macchiato matcha_latte pumpkin_spice_latte
        red_eye turkish_coffee vienna_coffee""".split(),
    "fruit": """avocado banana_1 banana_2 banana_3 banana_4 banana_peeled bell_pepper blackberry blueberry broccoli cabbage
        cauliflower cherry cocoa_pod cocoa_pod_cut coconut corn cranberry cucumber dragonfruit eggplant garlic kiwi lemon
        lime mango onion orange peach pear pineapple plum pomegranate radish raspberry strawberry tomato""".split(),
    "bread": """bagel brioche challah ciabatta cinnamon_roll corn_bread croissant english_muffin focaccia garlic_bread naan
        pita pretzel sourdough_boule""".split(),
    "jar": "bbq_sauce honey_jar jam_jar maple_syrup mustard olive_oil pesto pickle_jar soy_sauce sriracha teriyaki vinegar".split(),
    "cheese": "blue_cheese brie_wheel butter_block cheese_wheel mozzarella_ball".split(),
    "glass": """bubble_tea cold_brew dirty_matcha_latte frappuccino horchata iced_coffee iced_latte iced_tea kombucha
        lemonade_pitcher milkshake nitro_cold_brew smoothie""".split(),
}
for _shape, _names in PLACED.items():
    for _n in _names: MODEL_BLOCKS["cp:placed_" + _n] = ("geometry.cp_food_" + _n, None, "cp_placed_" + _n, "blend" if _n in GLASS_FOODS else "opaque", None, None, None)
for _c in SPILLS: MODEL_BLOCKS["cp:spilled_plate_" + _c] = ("geometry.cp_food_spill_" + _c, None, "cp_placed_spill_" + _c, "opaque", None, None, None)
# The Slushy Maker (v0.20.5) has a table of its own: 25 models, geometry.cp_slushy_r<red>b<blue>, 0..4 cups in each
# tank; the machine is 75 parts (as counted in his file), and a tank adds, by its level:
SLUSHY_BODY, SLUSHY_TANK, SLUSHY_BOX = 75, {0: 5, 1: 11, 2: 17, 3: 12, 4: 12}, {"origin": [-7.6, 0, -7], "size": [15.2, 15.2, 14]}
SLUSH_TOP = {0: None, 1: 8.6, 2: 9.6, 3: 10.6, 4: 12.1}                  # how high the slush stands (px); full = as in his model
# How long a block takes to break by hand (seconds), and what every block file of the table must say besides.
HARDNESS = {"cp:coffee": 0.8, "cp:water_filter": 0.8, "cp:knife_block": 0.6, "cp:air_fryer": 0.9, "cp:chocolate_fountain": 0.9, "cp:slushy_maker": 0.9,
            "cp:deep_fryer": 0.9, "cp:stand_mixer": 0.9, "cp:pasta_press": 0.9, "cp:waffle_iron": 0.9, "cp:popcorn_maker": 0.9,
            "cp:plate": 0.4, "cp:bowl": 0.4, "cp:mug": 0.4, "cp:drinking_glass": 0.4, **{"cp:spilled_plate_" + c: 0.4 for c in SPILLS}}
HARDNESS_PLACED = 0.3
BLOCK_FORMAT = "1.21.80"
MENU = {"category": "items"}
# The still and the running model of one block: so many parts of the still one stand at exactly the same place
# in the running one (counted in his Blockbench files) - they must not move when the block is switched.
SAME_PARTS = {"geometry.cp_chocolate_fountain_off": ("geometry.cp_chocolate_fountain_on", 61)}
PINS_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "pinned.json")
# Compared with v0.20.5: the Vending Machine turns to face the player now and has 16 coloured sisters; everything else
# must be what it was.
OVERHANG = {"cp:deep_fryer", "cp:stand_mixer", "cp:pasta_press", "cp:waffle_iron", "cp:popcorn_maker"}     # models that reach past their block: the box stops at it
BLOCKS_REDONE = {"cp:vending"}
NEW_BLOCKS = {"cp:vending_" + c for c in COLOURS}
_tx = lambda *n: {"textures/blocks/%s.png" % x for x in n}
SLUSH_TEX = {"cp_slushy_maker_on", "cp_slushy_maker_off", "cp_slush_still", "cp_slush_moving", "cp_chocolate_flow"}
NEW_TEXTURES = _tx(*("cp_vending_case_" + c for c in COLOURS))
TEXTURES_REDONE = set()
GONE_ON_PURPOSE = set()
TEXTURE_KEYS_CHANGED = {"cp_vending_case_" + c for c in COLOURS}
PINNED_TEXTURES = (_tx(*(t for v in MODEL_BLOCKS.values() for t in [v[2]] + ([v[4][2]] if v[4] else [])), *SLUSH_TEX, "cp_vending", *("cp_vending_case_" + c for c in COLOURS)) | {f + ".png" for f, n, ticks in FLIPBOOKS.values()})
MORE_PINNED_MODELS = ["geometry.cp_slushy_r%db%d" % (r, b) for r in range(5) for b in range(5)] + ["geometry.cp_slush_%s_%d" % (f, h) for f in ("red", "blue") for h in (1, 2, 3)] + ["geometry.cp_vending", "geometry.cp_vending_colour"]
SAME_LOOK = {"cp:vending"}     # only the way it stands is new: every face must show the very dots it showed before
# =====================================================================================================
# END OF THE HAND-TYPED TABLES
# =====================================================================================================


def rot(p, piv, r, sign=1):
    x, y, z = (p[i] - piv[i] for i in range(3))
    rx, ry, rz = (math.radians(a) * sign for a in r)
    x, z = x * math.cos(ry) + z * math.sin(ry), -x * math.sin(ry) + z * math.cos(ry)
    y, z = y * math.cos(rx) - z * math.sin(rx), y * math.sin(rx) + z * math.cos(rx)
    x, y = x * math.cos(rz) - y * math.sin(rz), x * math.sin(rz) + y * math.cos(rz)
    return (x + piv[0], y + piv[1], z + piv[2])

def corners(c, sign=1):
    o, s = c["origin"], c["size"]
    r = c.get("rotation"); piv = c.get("pivot", [o[i] + s[i] / 2 for i in range(3)])
    pts = [tuple(o[i] + d[i] * s[i] for i in range(3)) for d in itertools.product((0, 1), repeat=3)]
    return [rot(p, piv, r, sign) for p in pts] if r and any(r) else pts

def numbers(v, n):
    """is v a list of n plain numbers?"""
    return isinstance(v, list) and len(v) == n and all(isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) for x in v)

def same(a, b):
    """the same value? (24 and 24.0 are the same; so are two numbers a hair apart)"""
    if isinstance(a, bool) or isinstance(b, bool): return a is b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)): return abs(a - b) < 1e-6
    if isinstance(a, list) and isinstance(b, list): return len(a) == len(b) and all(same(x, y) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict): return set(a) == set(b) and all(same(a[k], b[k]) for k in a)
    return type(a) is type(b) and a == b

def short(v):
    s = json.dumps(v, sort_keys=True) if not isinstance(v, str) else '"%s"' % v
    return s if len(s) <= 90 else s[:87] + "..."

def tree_diff(new, old, path=""):
    """every place where two pieces of JSON differ, in words (new = this add-on, old = the older one)"""
    if isinstance(new, dict) and isinstance(old, dict):
        out = []
        for k in sorted(set(new) | set(old), key=str):
            p = (path + " / " if path else "") + str(k)
            if k not in old: out.append("'%s' is new: %s" % (p, short(new[k])))
            elif k not in new: out.append("'%s' is gone (the older add-on has %s)" % (p, short(old[k])))
            else: out += tree_diff(new[k], old[k], p)
        return out
    if isinstance(new, list) and isinstance(old, list) and len(new) == len(old) and any(isinstance(x, (dict, list)) for x in new + old):
        out = []
        for i, (x, y) in enumerate(zip(new, old)): out += tree_diff(x, y, "%s [%d]" % (path, i))
        return out
    return [] if same(new, old) else ["'%s' is %s, the older add-on has %s" % (path, short(new), short(old))]

def hidden_face(cubes, k, f):
    """is this face of part k wholly against or inside other parts? (asked every quarter pixel, a hair outside the face)"""
    c = cubes[k]; o, s = c["origin"], c["size"]; ax, up = {"west": (0, 1), "east": (0, 0), "down": (1, 0), "up": (1, 1), "north": (2, 0), "south": (2, 1)}[f]
    at = o[ax] + s[ax] + 0.03 if up else o[ax] - 0.03; u, v = [i for i in range(3) if i != ax]
    near = [b for i, b in enumerate(cubes) if i != k and b["origin"][ax] <= at <= b["origin"][ax] + b["size"][ax]]
    nu, nv = max(1, math.ceil(s[u] * 4)), max(1, math.ceil(s[v] * 4))
    for i in range(nu):
        for j in range(nv):
            p, q = o[u] + s[u] * (i + .5) / nu, o[v] + s[v] * (j + .5) / nv
            if not any(b["origin"][u] <= p <= b["origin"][u] + b["size"][u] and b["origin"][v] <= q <= b["origin"][v] + b["size"][v] for b in near): return False
    return True

def part_problem(c):
    """None if this checker can read the part, else what is wrong with it"""
    if not isinstance(c, dict): return "is not a part"
    if not numbers(c.get("origin"), 3) or not numbers(c.get("size"), 3): return "has no place or size that can be read (three numbers each)"
    if "rotation" in c and not numbers(c["rotation"], 3): return "has a turn that is not three numbers"
    if "pivot" in c and not numbers(c["pivot"], 3): return "has a turning point that is not three numbers"
    more = sorted(set(c) - PART_WORDS)
    if more: return "has '%s', which this checker does not know (its measurements would be wrong)" % "', '".join(more)
    uv = c.get("uv")
    if not isinstance(uv, dict): return "has no list of faces (or one written in a way this checker cannot read)"
    for f in sorted(uv):
        v = uv[f]
        if f not in FACES: return "has a face called '%s'" % f
        if not isinstance(v, dict) or not numbers(v.get("uv"), 2) or not numbers(v.get("uv_size"), 2): return "has a %s face that cannot be read" % f
        more = sorted(set(v) - FACE_WORDS)
        if more: return "has a %s face with '%s', which this checker does not know" % (f, "', '".join(more))
    return None

def read_png(data):
    """-> (the picture as RGBA, None) or (None, what is wrong). The WHOLE file is read, to the last pixel."""
    try:
        if data[:8] != b"\x89PNG\r\n\x1a\n": return None, "is not a PNG file"
        Image.open(io.BytesIO(data)).verify()                  # every piece of the file and its check sums
        im = Image.open(io.BytesIO(data)); im.load()            # every pixel
        return im.convert("RGBA"), None
    except Exception as e:
        return None, "is damaged: it cannot be read as a picture (%s)" % (str(e).split(" <")[0] or type(e).__name__)

class Pack:
    def __init__(self, path):
        self.problems = []                                     # things that could not be read at all
        self.z = zipfile.ZipFile(path); self.names = self.z.namelist()
        self.bp = [n for n in self.names if "_BP/" in n]; self.rp = [n for n in self.names if "_RP/" in n]
        self.geo = {}; self.dups = []; self.broken = {}        # broken: model name -> why it cannot be read
        for n in self.rp:
            if "/models/" in n and n.endswith(".json"):
                doc = self.json(n)
                if not isinstance(doc, dict): continue
                gs = doc.get("minecraft:geometry")
                if not isinstance(gs, list): self.problems.append("model file %s has no 'minecraft:geometry' list" % n); continue
                for g in gs:
                    ident = g.get("description", {}).get("identifier") if isinstance(g, dict) and isinstance(g.get("description"), dict) else None
                    if not isinstance(ident, str): self.problems.append("model file %s holds a model without a name" % n); continue
                    if ident in self.geo: self.dups.append(ident)
                    self.geo[ident] = (n, g, doc.get("format_version"))
                    bones = g.get("bones", [])
                    if not isinstance(bones, list) or any(not isinstance(b, dict) or not isinstance(b.get("cubes", []), list) for b in bones):
                        self.broken[ident] = "its list of parts cannot be read"
        self.blocks = {}; self.block_docs = {}
        for n in self.bp:
            if "/blocks/" in n and n.endswith(".json"):
                doc = self.json(n)
                b = doc.get("minecraft:block") if isinstance(doc, dict) else None
                bid = b.get("description", {}).get("identifier") if isinstance(b, dict) and isinstance(b.get("description"), dict) else None
                if not isinstance(bid, str): self.problems.append("block file %s cannot be read as a block" % n); continue
                if not isinstance(b.get("components", {}), dict) or not isinstance(b.get("permutations", []), list) or \
                   any(not isinstance(p, dict) or not isinstance(p.get("components", {}), dict) for p in b.get("permutations", [])):
                    self.problems.append("block file %s: its components or states cannot be read" % n); continue
                if bid in self.blocks: self.problems.append("the block %s is in two files" % bid)
                self.blocks[bid] = b; self.block_docs[bid] = doc
        tt = [n for n in self.rp if n.endswith("textures/terrain_texture.json")]
        doc = self.json(tt[0]) if tt else {}
        self.terrain_doc = doc if isinstance(doc, dict) else {}
        self.terrain = doc.get("texture_data") if isinstance(doc, dict) and isinstance(doc.get("texture_data"), dict) else {}
        if not self.terrain: self.problems.append("textures/terrain_texture.json (the list of block textures) is missing or cannot be read")
        self.rp_root = self.rp[0].split("_RP/")[0] + "_RP/" if self.rp else ""
        self.pngs = {}

    def has_item(self, iid):
        """is there an item with this id?"""
        if not hasattr(self, "items"):
            docs = [self.json(n) for n in self.bp if "/items/" in n and n.endswith(".json")]
            self.items = {d["minecraft:item"]["description"]["identifier"] for d in docs if isinstance(d, dict)}
        return iid in self.items

    def loot(self, path):
        """what a loot table gives, sorted (one of each, always) - or None if it cannot be read like that"""
        n = (self.bp[0].split("_BP/")[0] + "_BP/" + path) if isinstance(path, str) and self.bp else None
        doc = self.json(n) if n in self.names else None
        if not isinstance(doc, dict) or set(doc) != {"pools"}: return None
        out = []
        for pool in doc["pools"]:
            e = pool.get("entries", [])
            if set(pool) != {"rolls", "entries"} or pool["rolls"] != 1 or len(e) != 1 or e[0].get("type") != "item" or not set(e[0]) <= {"type", "name", "weight"}: return None
            out.append(e[0]["name"])
        return sorted(out)

    def json(self, n):
        def once(pairs):                                       # a file that names one thing twice: which one counts?
            d = {}
            for k, v in pairs:
                if k in d: raise ValueError("it holds '%s' twice" % k)
                d[k] = v
            return d
        try: return json.loads(self.z.read(n), object_pairs_hook=once)
        except Exception as e: self.problems.append("%s cannot be read (%s)" % (n, str(e)[:80])); return None

    def models_of(self, b):
        """[(state value or None, geometry identifier)] - the base model and one per permutation"""
        def ident(v): return v if isinstance(v, str) else (v.get("identifier") if isinstance(v, dict) else None)
        out = []
        g = b.get("components", {}).get("minecraft:geometry")
        if g is not None: out.append((None, ident(g)))
        for p in b.get("permutations", []):
            g = p.get("components", {}).get("minecraft:geometry")
            if g is not None: out.append((p.get("condition") if isinstance(p.get("condition"), str) else None, ident(g)))
        return out

    def cubes(self, ident):
        if ident in self.broken: return []
        return [c for bone in self.geo[ident][1].get("bones", []) for c in bone.get("cubes", [])]

    def frame(self, ident):
        """everything of a model file but its parts and its name (to see that 16 pictures differ in nothing else)"""
        n, g, fmt = self.geo[ident]; g = copy.deepcopy(g)
        if isinstance(g.get("description"), dict): g["description"].pop("identifier", None)
        for b in g.get("bones", []) if isinstance(g.get("bones"), list) else []:
            if isinstance(b, dict): b.pop("cubes", None)
        return {"format_version": fmt, "model": g}

    def texture_file(self, key):
        """-> (file name inside the add-on, None) or (None, what is wrong) for a key of terrain_texture.json"""
        t = self.terrain.get(key) if isinstance(key, str) else None
        if not isinstance(t, dict): return None, "texture key %s is not in terrain_texture.json" % short(key)
        f = t.get("textures")
        if isinstance(f, list) and f: f = f[0]
        if isinstance(f, dict): f = f.get("path")
        if not isinstance(f, str): return None, "texture key %s has no file name in terrain_texture.json" % key
        fn = self.rp_root + f + ".png"
        if fn not in self.names: return None, "texture file %s is missing" % fn
        return fn, None

    def png(self, fn):
        if fn not in self.pngs:
            try: self.pngs[fn] = read_png(self.z.read(fn))
            except Exception as e: self.pngs[fn] = (None, "cannot be taken out of the add-on file (%s)" % (str(e)[:80] or type(e).__name__))
        return self.pngs[fn]

    def version(self):
        """the version number in the behaviour pack's manifest as text ("0.20.3"), or None if it cannot be read"""
        try:
            v = json.loads(self.z.read([n for n in self.bp if n.endswith("_BP/manifest.json")][0]))["header"]["version"]
            return ".".join(str(x) for x in v) if isinstance(v, list) and v else (v if isinstance(v, str) and v else None)
        except Exception: return None

def play_steps(bid):
    """the pairs of pictures the game shows one after the other. The Fridge goes 0,1..15 and back the same way.
    The others start 0 -> 1, play 1..15 round after round (15 -> 1) and end 14 -> 0."""
    up = [(i, i + 1) for i in range(15)]
    return up if bid in SWING else up + [(15, 1), (14, 0)]

def apart(x, y):
    """How far two parts are apart: every corner of the one to the nearest corner of the other, the largest
    of those. A square that has turned half a turn is the same picture again, and counts as not moved."""
    cx, cy = corners(x), corners(y)
    return max(max(min(math.dist(p, q) for q in cy) for p in cx), max(min(math.dist(p, q) for q in cx) for p in cy))

def centre(c):
    return [c["origin"][i] + c["size"][i] / 2 for i in range(3)]

def biggest_step(cubes_of, bid, steps):
    """-> (largest move of one part between two pictures that follow each other, where, list of problems)"""
    worst = (0.0, None); problems = []
    st = STEAM.get(bid); limit = MAX_STEP[bid]
    for a, b in steps:
        ca, cb = cubes_of(a), cubes_of(b)
        if st:
            sa, sb = ca[st["from"]:], cb[st["from"]:]; ca, cb = ca[:st["from"]], cb[:st["from"]]
            top = st["end_y"] if (a, b) == (14, 0) else st["top_y"]
            # which puff of picture a is which puff of picture b: the nearest pairs first (a puff only rises a little)
            pairs = sorted((apart(x, y), i, k) for i, x in enumerate(sa) for k, y in enumerate(sb))
            gone, used = set(range(len(sa))), set()
            for d, i, k in pairs:
                if d > limit: break
                if i in gone and k not in used:
                    gone.discard(i); used.add(k)
                    if centre(sb[k])[1] < centre(sa[i])[1]: problems.append("%d->%d: a puff of steam sinks" % (a, b))
                    if d > worst[0]: worst = (d, "%d->%d steam" % (a, b))
            for i in sorted(gone):                            # a puff that is no longer there must have been at the top
                if centre(sa[i])[1] < top - 1e-6: problems.append("%d->%d: a puff of steam vanishes in mid-air (at height %.1f)" % (a, b, centre(sa[i])[1]))
            for i, y in enumerate(sb):                        # every puff that is new in picture b starts at the spout
                if i not in used and math.dist(centre(y), st["spout"]) > 1.0:
                    problems.append("%d->%d: a puff of steam appears away from the spout (at %s)" % (a, b, [round(v, 1) for v in centre(y)]))
        if len(ca) != len(cb): problems.append("%d->%d: the number of parts changes (%d, %d)" % (a, b, len(ca), len(cb))); continue
        for i, (x, y) in enumerate(zip(ca, cb)):
            if x["size"] != y["size"]:                        # a part that changes size (the drink's level): its far corner moves
                d = max(abs(x["size"][k] - y["size"][k]) + abs(x["origin"][k] - y["origin"][k]) for k in range(3))
            else: d = apart(x, y)
            if d > worst[0]: worst = (d, "%d->%d part %d" % (a, b, i))
    return worst[0], worst[1], problems

def part_name(bid, k):
    n = PART_NAMES.get(bid, {}).get(k)
    if n is None and bid in STEAM and k >= STEAM[bid]["from"]: n = "a puff of steam"
    return "part %d (%s)" % (k, n) if n else "part %d" % k

def expected_picture(bid, rest, i):
    """What picture i of a machine must hold: the parts of picture 0 with the changes the hand tables name.
    -> (parts, the set of things that came from a table - everything else is 'as in picture 0')"""
    parts = copy.deepcopy(rest); table = set()
    for what, where, values in MOVES[bid]:
        v = values if what == "centre" else values[i]
        for w in where:
            if what == "tile": k, face = w; parts[k]["uv"][face]["uv"] = list(v); table.add((k, "uv", face))
            elif what == "turn": parts[w]["rotation"] = [0, v, 0]; table.add((w, "rotation"))
            elif what == "centre": parts[w]["pivot"] = list(v); table.add((w, "pivot"))
            elif what == "centre_y": parts[w]["pivot"] = [parts[w]["pivot"][0], v, parts[w]["pivot"][2]]; table.add((w, "pivot"))
            elif what == "y": parts[w]["origin"] = [parts[w]["origin"][0], v, parts[w]["origin"][2]]; table.add((w, "origin"))
            elif what == "height": parts[w]["size"] = [parts[w]["size"][0], v, parts[w]["size"][2]]; table.add((w, "size"))
    if bid == "cp:teapot":
        for age in TEAPOT_STEAM[i]:
            place, size, tile = TEAPOT_PUFF[age]
            table.add((len(parts),))
            parts.append({"origin": list(place), "size": [size, size, size],
                          "uv": {f: {"uv": list(tile), "uv_size": [15, 15]} for f in FACES}})
    return parts, table

WORDS = {"origin": "stands at", "size": "has the size", "pivot": "turns around the point", "rotation": "is turned by"}
def differences(a, e):
    """every way the part a (as it is in the add-on) is not the part e (as it must be): [(what, words)]"""
    out = []
    for key in sorted(set(a) | set(e)):
        if key == "uv": continue
        if key not in a: out.append(((key,), "has no '%s' (it must be %s)" % (key, short(e[key]))))
        elif key not in e: out.append(((key,), "has '%s' %s, which it must not have" % (key, short(a[key]))))
        elif not same(a[key], e[key]): out.append(((key,), "%s %s, it must be %s" % (WORDS.get(key, "has '%s'" % key), short(a[key]), short(e[key]))))
    ua, ue = a.get("uv"), e.get("uv")
    if isinstance(ua, dict) and isinstance(ue, dict):
        for f in FACES + sorted((set(ua) | set(ue)) - set(FACES)):
            if f in ue and f not in ua: out.append((("uv", f), "has no %s face" % f))
            elif f in ua and f not in ue: out.append((("uv", f), "has a %s face it must not have" % f))
            elif f in ua and not same(ua[f], ue[f]):
                out.append((("uv", f), "its %s face is cut from %s (size %s), it must be cut from %s (size %s)" % (
                    f, short(ua[f].get("uv")), short(ua[f].get("uv_size")), short(ue[f].get("uv")), short(ue[f].get("uv_size")))
                    if isinstance(ua[f], dict) and isinstance(ue[f], dict) else "its %s face is %s, it must be %s" % (f, short(ua[f]), short(ue[f]))))
    elif not same(ua, ue): out.append((("uv",), "its faces are not as they must be"))
    return out

def turn_of(c):
    r = c.get("rotation")
    return r[1] if numbers(r, 3) else 0

def what_it_means(bid, pics):
    """Rules in plain words about what each movement must BE (on top of the exact tables): [problem]"""
    out = []
    def has(i, *ks): return all(k < len(pics[i]) for k in ks)
    if bid == "cp:fridge":
        for i in range(16):
            if not has(i, 10, 11, 12): continue
            door = [pics[i][k] for k in (10, 11, 12)]
            if any(not same(c.get("rotation"), door[0].get("rotation")) for c in door):
                out.append("picture %d: door, handle and screen are not turned by the same angle (%s) - they must move as one" % (i, ", ".join(short(c.get("rotation")) for c in door)))
            if any(not same(c.get("pivot"), FRIDGE_HINGE) for c in door):
                out.append("picture %d: door, handle and screen must all turn around the hinge %s, they turn around %s" % (i, FRIDGE_HINGE, ", ".join(short(c.get("pivot")) for c in door)))
            if turn_of(door[0]) > 1e-6: out.append("picture %d: the door is turned by +%g degrees - that is INTO the fridge; it may only open outward (0 or below)" % (i, turn_of(door[0])))
            if i and has(i - 1, 10) and turn_of(door[0]) >= turn_of(pics[i - 1][10]) - 1e-6:
                out.append("picture %d: the door is not further open than in picture %d (picture %d: %g degrees, picture %d: %g degrees) - it must open a bit more with every picture" % (
                    i, i - 1, i, turn_of(door[0]), i - 1, turn_of(pics[i - 1][10])))
    if bid == "cp:toaster":
        for k in (6, 7, 8, 9):
            if not all(has(i, k) for i in range(16)): continue
            ys = [pics[i][k]["origin"][1] for i in range(16)]; name = part_name(bid, k)
            low = [i for i in range(16) if ys[i] < ys[0] - 1e-6]
            if low: out.append("%s stands LOWER than at rest in picture(s) %s (%s, at rest %g) - it must only go up" % (name, low, [ys[i] for i in low], ys[0]))
            if all(abs(y - ys[0]) < 1e-6 for y in ys): out.append("%s never moves" % name)
            elif any(ys[i + 1] <= ys[i] + 1e-6 for i in range(8)) or any(ys[i + 1] >= ys[i] - 1e-6 for i in range(8, 15)):
                out.append("%s must rise from picture 0 to picture 8 and come down from there to picture 15; its heights are %s" % (name, ys))
            if abs(ys[15] - ys[0]) > 1e-6: out.append("%s is not down again in picture 15 (%g, at rest %g): round after round would not join up" % (name, ys[15], ys[0]))
        for i in range(16):
            if has(i, 6, 7) and abs(pics[i][6]["origin"][1] - pics[i][7]["origin"][1]) > 1e-6:
                out.append("picture %d: the two slices of toast are not at the same height (%g and %g)" % (i, pics[i][6]["origin"][1], pics[i][7]["origin"][1]))
    if bid == "cp:teapot":
        n = STEAM[bid]["from"]
        if len(pics[0]) > n: out.append("picture 0 (the rest pose) shows %d puff(s) of steam - a pot at rest must not steam" % (len(pics[0]) - n))
        dry = [i for i in range(1, 16) if len(pics[i]) <= n]
        if dry: out.append("picture(s) %s show no steam at all - every picture of a brewing pot must show at least one puff" % dry)
    if bid == "cp:oven":
        def look(i):
            uv = pics[i][0].get("uv", {}) if pics[i] else {}
            return [uv.get(f, {}).get("uv") for f in ("up", "north")]
        off = [OVEN_TOP_TILE["off"], OVEN_FRONT_TILE["off"]]
        if pics[0] and not same(look(0), off): out.append("picture 0 (the rest pose) does not show the oven OFF (top and front are cut from %s, 'off' is %s)" % (look(0), off))
        cold = [i for i in range(1, 16) if pics[i] and (same(look(i)[0], off[0]) or same(look(i)[1], off[1]))]
        if cold: out.append("picture(s) %s show the oven OFF - while it bakes the fire must never go out" % cold)
    if bid in ("cp:microwave", "cp:blender"):
        a, b = (13, 14) if bid == "cp:microwave" else (5, 6)
        apartp = [i for i in range(16) if has(i, a, b) and not same(turn_of(pics[i][a]), turn_of(pics[i][b]))]
        if apartp: out.append("picture(s) %s: %s and %s are not turned by the same angle - they must turn together" % (apartp, part_name(bid, a), part_name(bid, b)))
    if bid == "cp:microwave" and all(has(i, 0, 2) for i in range(16)):
        for k, f in ((0, "north"), (2, "down")):
            tiles = [pics[i][k].get("uv", {}).get(f, {}).get("uv") for i in range(1, 16)]
            if all(same(t, tiles[0]) for t in tiles): out.append("the light on the %s face of %s is the same in all of the pictures 1..15 - it must pulse" % (f, part_name(bid, k)))
    # parts that turn round and round: the same step every picture, and the round must join up (15 -> 1)
    if bid not in SWING:
        for what, where, values in MOVES[bid]:
            if what != "turn": continue
            for k in where:
                if not all(has(i, k) for i in range(16)): continue
                every = LOOKS_THE_SAME_EVERY.get((bid, k), 360)
                steps = {(i, j): (turn_of(pics[j][k]) - turn_of(pics[i][k])) % every for i, j in [(n, n + 1) for n in range(15)] + [(15, 1)]}
                usual = steps[(1, 2)]
                if abs(usual) < 1e-6 or abs(usual - every) < 1e-6: out.append("%s does not turn at all between pictures 1 and 2" % part_name(bid, k)); continue
                odd = ["%d->%d: %g" % (i, j, d) for (i, j), d in steps.items() if abs(d - usual) > 1e-6]
                if odd: out.append("%s must turn by the same angle with every picture (%g degrees from picture 1 to 2), but: %s degrees%s" % (
                    part_name(bid, k), usual, ", ".join(odd), " - the round does not join up" if any(o.startswith("15->1") for o in odd) else ""))
    return out

def check_pictures(P, bid, fail):
    """step 6: the 16 pictures of one machine against the hand tables. -> lines for the log"""
    name = bid.replace(":", "_"); idents = ["geometry.%s_%d" % (name, i) for i in range(16)]
    if any(x not in P.geo for x in idents): return "not checked (a picture is missing, see above)"
    if any(x in P.unreadable for x in idents):
        for i, x in enumerate(idents):
            if x in P.unreadable and x not in P.said: fail("%s picture %d (model %s) has a part or a bone this checker cannot read" % (bid, i, x))
        return "not checked (a picture has parts that cannot be read, see above)"
    pics = [P.cubes(x) for x in idents]; rest = pics[0]; probs = []
    if len(rest) != PARTS[bid]: probs.append("picture 0 (the rest pose) has %d parts, it must have %d" % (len(rest), PARTS[bid]))
    frame0 = P.frame(idents[0])
    for i in range(1, 16):
        d = tree_diff(P.frame(idents[i]), frame0)
        if d: probs.append("picture %d differs from picture 0 in more than its parts: %s" % (i, d[0].replace("the older add-on has", "picture 0 has")))
    probs += what_it_means(bid, pics)
    for i in range(16):
        try: want, table = expected_picture(bid, rest, i)
        except (LookupError, TypeError, ValueError, AttributeError):
            probs.append("picture %d cannot be compared: picture 0 lacks a part or a face that the tables talk about" % i); continue
        got = pics[i]
        if len(got) != len(want):
            probs.append("picture %d has %d parts, it must have %d%s" % (i, len(got), len(want),
                         " (%d of the pot and %d puff(s) of steam)" % (STEAM[bid]["from"], len(TEAPOT_STEAM[i])) if bid in STEAM else " like picture 0"))
        for k, (a, e) in enumerate(zip(got, want)):
            for key, words in differences(a, e):
                why = "the hand table for this picture says so" if ((k,) + key in table or (k,) in table) else "as in picture 0: this must never change"
                probs.append("picture %d, %s %s (%s)" % (i, part_name(bid, k), words, why))
    for a, b in play_steps(bid):                              # two pictures in a row that are the same = a tick of standstill
        if same(pics[a], pics[b]) and not (bid == "cp:oven" and OVEN_FIRE[a] == OVEN_FIRE[b]):
            probs.append("pictures %d and %d are the same - the machine would stand still for a tick and then jump" % (a, b))
    for p in probs[:10]: fail("%s %s" % (bid, p))
    if len(probs) > 10: fail("%s ... and %d more problem(s) with its pictures" % (bid, len(probs) - 10))
    return "%d pictures, %d part%s at rest: %s" % (16, len(rest), "" if len(rest) == 1 else "s", "as the tables say" if not probs else "%d problem(s)" % len(probs))

def compare_with_old(P, O, fail):
    """step 8: what must not have changed since the older add-on"""
    # --- the models: picture 0 of the machines and the model of every other block
    n_models = 0
    for bid in sorted(P.blocks):
        g = P.blocks[bid].get("components", {}).get("minecraft:geometry")
        ident = g if isinstance(g, str) else (g.get("identifier") if isinstance(g, dict) else None)
        if not isinstance(ident, str) or ident.startswith("minecraft:") or ident not in P.geo: continue      # (said in step 1)
        if bid not in O.blocks or bid in BLOCKS_REDONE or bid in SAME_LOOK: continue      # (said below, with the block files / held against the table of step 9)
        what = "%s picture 0 (the rest pose, %s)" % (bid, ident) if bid in MOVING else "%s (model %s)" % (bid, ident)
        if ident not in O.geo: fail("%s: the older add-on has no model of that name to compare with" % what); continue
        if ident in P.unreadable or ident in O.broken: fail("%s: cannot be compared with the older add-on (parts that cannot be read)" % what); continue
        n_models += 1; probs = []
        probs += [d for d in tree_diff(P.frame(ident), O.frame(ident))]
        new, old = P.cubes(ident), copy.deepcopy(O.cubes(ident))
        allowed = REST_CHANGED.get(bid, {})
        for (k, face), now in allowed.items():
            if k < len(old) and isinstance(old[k], dict) and isinstance(old[k].get("uv"), dict): old[k]["uv"][face] = copy.deepcopy(now)
        if len(new) != len(old): probs.append("it has %d parts, the older add-on has %d" % (len(new), len(old)))
        for k, (a, e) in enumerate(zip(new, old)):
            if not isinstance(a, dict) or not isinstance(e, dict): continue
            for key, words in differences(a, e):
                listed = key[0] == "uv" and len(key) == 2 and (k, key[1]) in allowed
                probs.append("%s %s (%s)" % (part_name(bid, k), words,
                             "the list REST_CHANGED says what this face must be now" if listed else "as in the older add-on: nothing but the listed changes may differ at rest"))
        for p in probs[:8]: fail("%s: %s" % (what, p))
        if len(probs) > 8: fail("%s: ... and %d more difference(s) from the older add-on" % (what, len(probs) - 8))
    # --- the textures
    def tex(pack): return {n.split("_RP/", 1)[1]: n for n in pack.rp if "/textures/blocks/" in n and n.lower().endswith(".png")}
    tn, to = tex(P), tex(O); n_tex = 0
    for t in sorted(set(tn) | set(to)):
        if t not in tn:
            if t not in GONE_ON_PURPOSE: fail("texture %s of the older add-on is gone" % t)
            continue
        if t not in to:
            if t not in NEW_TEXTURES: fail("texture %s is new (the older add-on does not have it, and the list NEW_TEXTURES does not name it)" % t)
            continue
        n_tex += 1
        h_new = hashlib.sha256(P.z.read(tn[t])).hexdigest(); h_old = hashlib.sha256(O.z.read(to[t])).hexdigest()
        if t in TEXTURES_REDONE: continue                     # (another picture on purpose: the pins of step 11 hold it)
        if t in TEXTURES_CHANGED:
            if h_new != TEXTURES_CHANGED[t]: fail("texture %s is not the file the list TEXTURES_CHANGED names (sha256 %s...)" % (t, h_new[:16]))
        elif h_new != h_old:
            a, b = P.png(tn[t])[0], O.png(to[t])[0]            # other bytes: is it still the same picture, dot for dot?
            if a is not None and b is not None and a.size == b.size and a.tobytes() == b.tobytes():
                print("  note: texture %s is stored in another way than in the older add-on, but every dot of the picture is the same" % t)
            else: fail("texture %s is not the same file as in the older add-on (sha256 %s... now, %s... before) - every placed block would change its look" % (t, h_new[:16], h_old[:16]))
    for key in sorted(set(P.terrain) | set(O.terrain), key=str):
        if key in TEXTURE_KEYS_CHANGED or same(P.terrain.get(key), O.terrain.get(key)): continue
        fail("terrain_texture.json: the texture key %s is %s, the older add-on has %s" % (key, short(P.terrain.get(key)), short(O.terrain.get(key))))
    for d in tree_diff({k: v for k, v in P.terrain_doc.items() if k != "texture_data"}, {k: v for k, v in O.terrain_doc.items() if k != "texture_data"}): fail("terrain_texture.json: %s" % d)
    # --- the block files
    n_blocks = 0
    for bid in sorted(set(P.blocks) | set(O.blocks)):
        if bid not in P.blocks:
            if bid not in GONE_ON_PURPOSE: fail("the block %s of the older add-on is gone - worlds would lose every one that is placed" % bid)
            continue
        if bid not in O.blocks:
            if bid not in NEW_BLOCKS: fail("the block %s is new (the older add-on does not have it, and the list NEW_BLOCKS does not name it)" % bid)
            continue
        if bid in BLOCKS_REDONE: continue                     # (a cube before, his model now: step 9 says what it must be)
        n_blocks += 1
        new, old = copy.deepcopy(P.block_docs[bid]), copy.deepcopy(O.block_docs[bid])
        for doc in (new, old):
            for piece in BLOCK_PIECES_CHANGED.get(bid, ()):
                b = doc.get("minecraft:block", {})
                if piece == "states" and isinstance(b.get("description"), dict): b["description"].pop("states", None)
                else: b.pop(piece, None)
        probs = tree_diff(new, old)
        for p in probs[:6]:
            fail("block file of %s: %s%s" % (bid, p, " - the way the block is drawn must stay as it was" if "render_method" in p else ""))
        if len(probs) > 6: fail("block file of %s: ... and %d more difference(s) from the older add-on" % (bid, len(probs) - 6))
    return n_models, n_tex, n_blocks

def check_model_blocks(P, fail):
    """step 9: the blocks made from his models, against the table MODEL_BLOCKS"""
    n = 0
    for bid in sorted(MODEL_BLOCKS):
        model, parts, tex, how, on, corner, size = MODEL_BLOCKS[bid]
        if corner is None and model in P.geo and model not in P.unreadable and P.cubes(model):      # a food: the box is the outline of its own model
            cs = P.cubes(model); corner = [min(cu["origin"][i] for cu in cs) for i in range(3)]; size = [max(cu["origin"][i] + cu["size"][i] for cu in cs) - corner[i] for i in range(3)]
            size[1] = min(size[1], 16 - corner[1])             # (a leaf may stand out of the block, the box may not)
        if corner is None: corner, size = [0, 0, 0], [0, 0, 0]
        b = P.blocks.get(bid)
        if not b: fail("%s is not in the add-on (the table MODEL_BLOCKS names it)" % bid); continue
        n += 1; d = b.get("description", {}); c = b.get("components", {})
        fmt = P.block_docs[bid].get("format_version")
        if fmt != BLOCK_FORMAT: fail("%s: its block file says format_version %s - it must be \"%s\" (older: the game refuses the facing; newer: a game that is not up to date refuses the block)" % (bid, short(fmt), BLOCK_FORMAT))
        spilled = bid.startswith("cp:spilled_plate_"); dish = DISH.get(bid[10:], "cp:plate") if bid.startswith("cp:placed_") else ""; twin = "cp:" + bid[10:] if P.has_item("cp:" + bid[10:]) and dish else None
        if not same(d.get("menu_category"), None if spilled else MENU): fail("%s: menu_category is %s, it must be %s - or the block is not in the creative list" % (bid, short(d.get("menu_category")), short(MENU)))
        hard = HARDNESS.get(bid, HARDNESS_PLACED)
        if not same(c.get("minecraft:destructible_by_mining"), {"seconds_to_destroy": hard}):
            fail("%s: breaking it by hand (minecraft:destructible_by_mining) is %s, the table says %s" % (bid, short(c.get("minecraft:destructible_by_mining")), short({"seconds_to_destroy": hard})))
        for key in [tex] + ([on[2]] if on else []):
            if key in P.terrain and not same(P.terrain[key], {"textures": "textures/blocks/" + key}):
                fail("%s: terrain_texture.json must give the texture %s the file textures/blocks/%s, it says %s" % (bid, key, key, short(P.terrain[key])))
        more = sorted(set(d) - {"identifier", "menu_category", "states", "traits"})
        if more: fail("%s: its description holds %s - the table does not know that" % (bid, ", ".join(more)))
        if dish:
            if not same(d.get("states"), {"cp:dish": [0, 1, 2] if twin else [0, 1]}): fail("%s: its states are %s - a food on a dish has cp:dish 0, 1%s" % (bid, short(d.get("states")), ", 2" if twin else ""))
        elif not same(d.get("states"), {"cp:on": [False, True]} if on else None):
            fail("%s: its states are %s - it must have %s" % (bid, short(d.get("states")), "the one state cp:on (off, on)" if on else "none"))
        if not same(d.get("traits"), {"minecraft:placement_direction": {"enabled_states": ["minecraft:cardinal_direction"]}}):
            fail("%s: it must turn to face the player who puts it down (traits: minecraft:placement_direction with minecraft:cardinal_direction), found %s" % (bid, short(d.get("traits"))))
        want = ["minecraft:collision_box", "minecraft:destructible_by_mining", "minecraft:geometry", "minecraft:material_instances", "minecraft:selection_box"]
        if spilled:
            want = sorted(want + ["minecraft:loot"])
            if P.loot(c.get("minecraft:loot")) != ["cp:plate"]: fail("%s: broken it must drop the plate, it drops %s" % (bid, short(P.loot(c.get("minecraft:loot")))))
        if sorted(c) != want: fail("%s: its components are %s - the table knows exactly %s" % (bid, ", ".join(sorted(c)), ", ".join(want)))
        if c.get("minecraft:geometry") != model: fail("%s: its model is %s, the table says %s" % (bid, short(c.get("minecraft:geometry")), model))
        inst_of = {cu["uv"][f]["material_instance"] for ident in [model] + ([on[0]] if on else []) if ident in P.geo and ident not in P.unreadable for cu in P.cubes(ident) for f in cu["uv"] if "material_instance" in cu["uv"][f]}
        if inst_of - {"flow", "dish"}: fail("%s: its model has parts with a texture of their own that the table does not know (%s)" % (bid, ", ".join(sorted(inst_of))))
        def look(t):
            one = lambda x: {"texture": x, "render_method": how, "face_dimming": True, "ambient_occlusion": True}
            return {"*": one(t), **({"dish": one("cp_placed_ware_plate")} if "dish" in inst_of else {}), **({"flow": one("cp_chocolate_flow")} if on and t == on[2] and "flow" in inst_of else {})}
        if not same(c.get("minecraft:material_instances"), look(tex)):
            fail("%s: it must be drawn with the texture %s, \"%s\" (found %s)" % (bid, tex, how, short(c.get("minecraft:material_instances"))))
        box = {"origin": corner, "size": size}
        for w, words in (("minecraft:collision_box", "the box a player bumps into"), ("minecraft:selection_box", "the box a player points at")):
            if not same(c.get(w), box): fail("%s: %s is %s, the table says %s" % (bid, words, short(c.get(w)), short(box)))
        if corner[0] < -8 or corner[2] < -8 or corner[1] < 0 or corner[0] + size[0] > 8 or corner[2] + size[2] > 8 or corner[1] + size[1] > 16:
            fail("%s: its box %s reaches outside the block" % (bid, short(box)))
        perms = b.get("permutations", [])
        wanted = [{"condition": "q.block_state('minecraft:cardinal_direction') == '%s'" % way, "components": {"minecraft:transformation": {"rotation": [0, turn, 0]}}}
                  for way, turn in FACING.items()]
        if on:
            oc = {"minecraft:material_instances": look(on[2])}
            if on[0] != model: oc["minecraft:geometry"] = on[0]
            wanted.append({"condition": "q.block_state('cp:on') == true", "components": oc})
        if dish:
            for k, food in ((1, bid), (2, twin)):
                if not food: continue
                lt = [p.get("components", {}).get("minecraft:loot") for p in perms if p.get("condition") == "q.block_state('cp:dish') == %d" % k]
                if len(lt) != 1 or P.loot(lt[0]) != sorted([food, dish]): fail("%s: put on its dish (cp:dish %d) and broken it must drop %s and %s, it drops %s" % (bid, k, food, dish, short(P.loot(lt[0]) if lt else None)))
                else: wanted.append({"condition": "q.block_state('cp:dish') == %d" % k, "components": {"minecraft:loot": lt[0]}})
        for w in wanted:
            if not any(same(p, w) for p in perms):
                got = [p for p in perms if isinstance(p, dict) and p.get("condition") == w["condition"]]
                fail("%s: the state entry %s must be %s%s" % (bid, short(w["condition"]), short(w["components"]), (", found " + short(got[0].get("components"))) if got else " - it is missing"))
        if len(perms) != len(wanted): fail("%s has %d state entries (permutations), the table knows %d (four ways to face%s)" % (bid, len(perms), len(wanted), ", switched on" if on else ""))
        # the model(s): the number of parts, no turned part, and the outline = the box
        for ident, count in [(model, parts)] + ([(on[0], on[1])] if on and on[0] != model else []):
            if ident not in P.geo or ident in P.unreadable: continue          # (said in step 1)
            cubes = P.cubes(ident)
            if count is None:
                own = [cu for cu in cubes if not any("material_instance" in v for v in cu["uv"].values())]
                if not 3 <= len(own) <= FOOD_PARTS: fail("%s: model %s has %d parts, a food must have 3 to %d (without the plate)" % (bid, ident, len(cubes), FOOD_PARTS))
            elif len(cubes) != count: fail("%s: model %s has %d parts, the table says %d" % (bid, ident, len(cubes), count))
            if any(cu.get("rotation") and any(cu["rotation"]) for cu in cubes): fail("%s: model %s has a turned part - his models have none" % (bid, ident)); continue
            if not cubes: continue
            lo = [min(cu["origin"][i] for cu in cubes) for i in range(3)]; hi = [max(cu["origin"][i] + cu["size"][i] for cu in cubes) for i in range(3)]
            if bid in OVERHANG or count is None: lo = [max(-8, lo[0]), max(0, lo[1]), max(-8, lo[2])]; hi = [min(8, hi[0]), min(16, hi[1]), min(8, hi[2])]
            if not same(lo, corner) or not same([hi[i] - lo[i] for i in range(3)], size):
                fail("%s: model %s reaches from %s to %s - its box (%s, size %s) must be the model's outline" % (bid, ident, short(lo), short(hi), short(corner), short(size)))
            for k, cu in enumerate(cubes):
                for v in cu["origin"] + cu["size"]:
                    if not min((abs(v) * 10) % 1, 1 - (abs(v) * 10) % 1) <= 1e-6: fail("%s: model %s, part %d: %s has more than one decimal place (the game rounds it)" % (bid, ident, k, v)); break
                if min(cu["size"]) < 0.1 - 1e-6: fail("%s: model %s, part %d is thinner than 0.1 (%s) - the game would round it to nothing" % (bid, ident, k, short(cu["size"])))
        if model in SAME_PARTS and on and model in P.geo and on[0] in P.geo and model not in P.unreadable and on[0] not in P.unreadable:
            other, count = SAME_PARTS[model]
            there = {(tuple(cu["origin"]), tuple(cu["size"])) for cu in P.cubes(other)}
            got = sum((tuple(cu["origin"]), tuple(cu["size"])) in there for cu in P.cubes(model))
            if got != count: fail("%s: %d parts of the model %s stand at the same place in %s, the table SAME_PARTS says %d - a part would jump when the block is switched" % (bid, got, model, other, count))
        # the texture(s): solid when drawn "opaque"; partly see-through (and nowhere fully) when drawn "blend"
        for key in [tex] + ([on[2]] if on else []):
            files = []
            fn, wrong = P.texture_file(key)
            if not wrong: files.append(fn)
            if key in FLIPBOOKS and P.rp_root + FLIPBOOKS[key][0] + ".png" in P.names: files.append(P.rp_root + FLIPBOOKS[key][0] + ".png")
            for fn in files:
                im = P.png(fn)[0]
                if im is None: continue
                a_lo, a_hi = im.getchannel("A").getextrema()
                if how == "opaque" and a_lo < 255: fail("%s is drawn \"opaque\", but its texture %s has see-through dots (alpha down to %d) - they would show their hidden colour" % (bid, fn.split("_RP/")[-1], a_lo))
                if how == "blend" and (a_lo == 255 or a_lo == 0): fail("%s is drawn \"blend\" for its glass: its texture %s must have glass that is partly see-through and nothing fully see-through (alpha %d..%d)" % (bid, fn.split("_RP/")[-1], a_lo, a_hi))
    return n

def check_slushy(P, fail):
    """step 9, the Slushy Maker and what runs out of it: 25 models by the two levels, two looks by the switch"""
    b = P.blocks.get("cp:slushy_maker"); q = P.blocks.get("cp:slush_spill")
    if not b or not q: fail("cp:slushy_maker or cp:slush_spill is not in the add-on"); return
    one = lambda x: {"texture": x, "render_method": "opaque", "face_dimming": True, "ambient_occlusion": True}
    look = lambda on: {"*": one("cp_slushy_maker_on" if on else "cp_slushy_maker_off"), "slush": one("cp_slush_moving" if on else "cp_slush_still")}
    want = {"description": {"identifier": "cp:slushy_maker", "menu_category": MENU, "traits": {"minecraft:placement_direction": {"enabled_states": ["minecraft:cardinal_direction"]}},
                            "states": {"cp:on": [False, True], "cp:red": [0, 1, 2, 3, 4], "cp:blue": [0, 1, 2, 3, 4]}},
            "components": {"minecraft:geometry": "geometry.cp_slushy_r0b0", "minecraft:material_instances": look(False), "minecraft:collision_box": SLUSHY_BOX, "minecraft:selection_box": SLUSHY_BOX,
                           "minecraft:destructible_by_mining": {"seconds_to_destroy": 0.9}},
            "permutations": [{"condition": "q.block_state('minecraft:cardinal_direction') == '%s'" % w, "components": {"minecraft:transformation": {"rotation": [0, t, 0]}}} for w, t in FACING.items()]
            + [{"condition": "q.block_state('cp:red') == %d && q.block_state('cp:blue') == %d" % (r, l), "components": {"minecraft:geometry": "geometry.cp_slushy_r%db%d" % (r, l)}} for r in range(5) for l in range(5)]
            + [{"condition": "q.block_state('cp:on') == true", "components": {"minecraft:material_instances": look(True)}}]}
    for d in tree_diff(b, want)[:6]: fail("cp:slushy_maker: %s" % d.replace("the older add-on has", "the table says"))
    body = None
    for r in range(5):
        for l in range(5):
            ident = "geometry.cp_slushy_r%db%d" % (r, l)
            if ident not in P.geo or ident in P.unreadable: fail("the model %s is missing" % ident); continue
            cu = P.cubes(ident); n = SLUSHY_BODY + SLUSHY_TANK[r] + SLUSHY_TANK[l]
            if len(cu) != n: fail("model %s has %d parts, the table says %d" % (ident, len(cu), n))
            here = [(c["origin"], c["size"]) for c in cu[:SLUSHY_BODY]]; body = body or here
            if here != body: fail("model %s: the machine itself is not the same as in the other levels" % ident)
            for name, level, side in (("red", r, -1), ("blue", l, 1)):          # (file x is mirrored: red = his left from the front)
                wet = [c for c in cu if any(v.get("material_instance") == "slush" for v in c["uv"].values()) and (c["origin"][0] + c["size"][0] / 2) * side > 0]
                top = max(c["origin"][1] + c["size"][1] for c in wet) if wet else None
                if (top is None) != (SLUSH_TOP[level] is None) or (top is not None and abs(top - SLUSH_TOP[level]) > 0.01): fail("model %s: the %s slush stands %s high, the table says %s" % (ident, name, top, SLUSH_TOP[level]))
                for c in wet:
                    for f, v in c["uv"].items():
                        im = P.png(P.texture_file("cp_slush_still")[0])[0].convert("RGB"); g = P.geo[ident][1]["description"]; x = (v["uv"][0] + v["uv_size"][0] / 2) * im.size[0] / g["texture_width"]; y = (v["uv"][1] + v["uv_size"][1] / 2) * im.size[1] / g["texture_height"]
                        p = im.getpixel((int(x), int(y)))
                        if (p[0] > p[2]) != (name == "red"): fail("model %s: a %s part of the slush shows the other colour (%s)" % (ident, name, p)); break
    c = q.get("components", {}); st = q.get("description", {})
    if st != {"identifier": "cp:slush_spill", "states": {"cp:height": [3, 2, 1], "cp:flavor": ["red", "blue"]}}: fail("cp:slush_spill: its description is %s" % short(st))
    if c.get("minecraft:collision_box") is not False or c.get("minecraft:selection_box") is not False: fail("cp:slush_spill must be walked through and not pointed at")
    if P.loot(c.get("minecraft:loot")) != []: fail("cp:slush_spill must drop nothing")
    got = {p.get("condition"): p.get("components") for p in q.get("permutations", [])}
    if got != {"q.block_state('cp:flavor') == '%s' && q.block_state('cp:height') == %d" % (f, h): {"minecraft:geometry": "geometry.cp_slush_%s_%d" % (f, h)} for f in ("red", "blue") for h in (3, 2, 1)}: fail("cp:slush_spill: its states do not pick its six models")

def check_vending(P, fail):
    """step 9, the Vending Machines: one machine in 17 looks; a colour changes nothing but the picture of its case"""
    for bid, (model, tex, case) in sorted(VENDING.items()):
        b = P.blocks.get(bid)
        if not b: fail("%s is not in the add-on" % bid); continue
        one = lambda x: {"texture": x, "render_method": "alpha_test", "face_dimming": True, "ambient_occlusion": True}
        want = {"description": {"identifier": bid, "menu_category": MENU, "traits": {"minecraft:placement_direction": {"enabled_states": ["minecraft:cardinal_direction"]}}},
                "components": {"minecraft:geometry": model, "minecraft:material_instances": {"*": one(tex), **({"case": one(case)} if case else {})},
                               "minecraft:collision_box": VENDING_BOX, "minecraft:selection_box": VENDING_BOX, "minecraft:destructible_by_mining": {"seconds_to_destroy": 0.9}},
                "permutations": [{"condition": "q.block_state('minecraft:cardinal_direction') == '%s'" % w, "components": {"minecraft:transformation": {"rotation": [0, t, 0]}}} for w, t in FACING.items()]}
        for d in tree_diff(b, want)[:6]: fail("%s: %s" % (bid, d.replace("the older add-on has", "the table says")))
    a, c = P.cubes("geometry.cp_vending"), P.cubes("geometry.cp_vending_colour")
    if [(x["origin"], x["size"], sorted(x["uv"])) for x in a] != [(x["origin"], x["size"], sorted(x["uv"])) for x in c]: fail("the coloured Vending Machine does not have the parts of his machine")
    n = 0
    for x, y in zip(a, c):
        for f in x["uv"]:
            if "material_instance" in y["uv"][f]: n += 1
            elif x["uv"][f] != y["uv"][f]: fail("the coloured Vending Machine shows another piece of his texture on a %s face" % f)
    if n != 21: fail("%d faces of the coloured Vending Machine take the colour, the table says 21" % n)

def check_same_look(P, O, fail):
    """step 8, SAME_LOOK: the texture is packed in another way, but every face shows the same dots as in the older add-on"""
    for bid in sorted(SAME_LOOK):
        ident = P.blocks[bid]["components"]["minecraft:geometry"]; key = P.blocks[bid]["components"]["minecraft:material_instances"]["*"]["texture"]
        a, b = P.png(P.texture_file(key)[0])[0], O.png(O.texture_file(key)[0])[0]; ca, cb = P.cubes(ident), O.cubes(ident); bad = 0
        if [(c["origin"], c["size"], sorted(c["uv"])) for c in ca] != [(c["origin"], c["size"], sorted(c["uv"])) for c in cb]: fail("%s: its parts are not where they were" % bid); continue
        def shown(im, u):
            x0, y0 = u["uv"]; x1, y1 = x0 + u["uv_size"][0], y0 + u["uv_size"][1]
            return (u["uv_size"], im.crop((int(min(x0, x1)), int(min(y0, y1)), int(max(x0, x1)), int(max(y0, y1)))).tobytes())
        for x, y in zip(ca, cb): bad += sum(shown(a, x["uv"][f]) != shown(b, y["uv"][f]) for f in x["uv"])
        if bad: fail("%s: %d of its faces do not show the same dots as in the older add-on" % (bid, bad))

def check_names(P, fail):
    """step 9, the names: every block of the add-on has its line in texts/en_US.lang, once"""
    name = P.rp_root + "texts/en_US.lang"
    if name not in P.names: fail("texts/en_US.lang is missing - no block would have a name"); return 0
    lines = {}; twice = set()
    for line in P.z.read(name).decode("utf-8", "replace").splitlines():
        if "=" not in line or line.lstrip().startswith("#"): continue
        k, v = line.split("=", 1)
        if k in lines: twice.add(k)
        lines[k] = v
    for k in sorted(twice)[:5]: fail("texts/en_US.lang holds the line %s twice" % k)
    n = 0
    for bid in sorted(P.blocks):
        v = lines.get("tile.%s.name" % bid)
        if v is None or not v.strip(): fail("%s has no name: texts/en_US.lang needs the line tile.%s.name=<its name> (the game would show the bare id)" % (bid, bid))
        else: n += 1
    return n

def part_sum(cu):
    faces = [[f] + [("%.3f" % float(v)) for v in cu["uv"][f]["uv"] + cu["uv"][f]["uv_size"]] + ([cu["uv"][f]["material_instance"]] if "material_instance" in cu["uv"][f] else []) for f in FACES if f in cu["uv"]]
    return hashlib.sha256(json.dumps([[("%.3f" % float(v)) for v in cu["origin"] + cu["size"]], faces]).encode()).hexdigest()[:12]
def dots_sum(im): return hashlib.sha256(("%dx%d " % im.size).encode() + im.tobytes()).hexdigest()[:24]
def pinned_things(P):
    """({model: [one sum per part]}, {texture file: sum or [one per picture]}) of this add-on, for everything the tables name"""
    models = {}; textures = {}
    for bid in sorted(MODEL_BLOCKS):
        v = MODEL_BLOCKS[bid]
        for ident in [v[0]] + ([v[4][0]] if v[4] else []):
            if ident in models or ident not in P.geo or ident in P.unreadable: continue
            g = P.geo[ident][1]["description"]
            models[ident] = ["%sx%s" % (g.get("texture_width"), g.get("texture_height"))] + [part_sum(cu) for cu in P.cubes(ident)]
    for ident in MORE_PINNED_MODELS:
        if ident in P.geo and ident not in P.unreadable:
            g = P.geo[ident][1]["description"]; models[ident] = ["%sx%s" % (g.get("texture_width"), g.get("texture_height"))] + [part_sum(cu) for cu in P.cubes(ident)]
    strips = {f + ".png": n for f, n, ticks in FLIPBOOKS.values()}
    for t in sorted(PINNED_TEXTURES):
        im = P.png(P.rp_root + t)[0] if P.rp_root + t in P.names else None
        if im is None: continue
        if t in strips and im.size[1] % strips[t] == 0:
            h = im.size[1] // strips[t]
            textures[t] = [dots_sum(im.crop((0, h * k, im.size[0], h * (k + 1)))) for k in range(strips[t])]
        else: textures[t] = dots_sum(im)
    return models, textures

def check_pins(P, fail):
    """step 11: the new models and textures as they were looked at (pinned.json)"""
    try: pins = json.load(open(PINS_FILE))
    except Exception as e: fail("pinned.json (the check sums of the models and textures that were looked at) cannot be read (%s)" % str(e)[:80]); return 0, 0
    models, textures = pinned_things(P)
    for ident in sorted(pins.get("models", {})):
        want, got = pins["models"][ident], models.get(ident)
        if got is None: fail("model %s is pinned, and the add-on does not have it (or it cannot be read)" % ident); continue
        if got[0] != want[0]: fail("model %s: its texture size is %s, as it was looked at: %s" % (ident, got[0], want[0]))
        wrong = [k for k in range(min(len(got), len(want)) - 1) if got[k + 1] != want[k + 1]]
        if len(got) != len(want): fail("model %s has %d parts, as it was looked at: %d" % (ident, len(got) - 1, len(want) - 1))
        elif wrong: fail("model %s is not the model that was looked at: %d of its %d parts differ in place, size or the piece of the texture on a face (part %s) - if that is on purpose: draw it, look, then --write-pins" % (
            ident, len(wrong), len(got) - 1, ", ".join(str(k) for k in wrong[:6]) + (" ..." if len(wrong) > 6 else "")))
    for ident in sorted(set(models) - set(pins.get("models", {}))): fail("model %s is not pinned (pinned.json does not know it)" % ident)
    for t in sorted(pins.get("textures", {})):
        want, got = pins["textures"][t], textures.get(t)
        if got is None: fail("texture %s is pinned, and the add-on does not have it (or it cannot be read)" % t); continue
        if isinstance(want, list):
            if not isinstance(got, list) or len(got) != len(want): fail("%s does not hold the %d pictures that were looked at" % (t, len(want))); continue
            wrong = [k for k in range(len(want)) if got[k] != want[k]]
            if wrong:
                moved = [k for k in wrong if got[k] in want]
                fail("%s: picture %s %s not the picture that was looked at%s" % (t, ", ".join(str(k) for k in wrong[:8]) + (" ..." if len(wrong) > 8 else ""), "is" if len(wrong) == 1 else "are",
                     " (picture %d is the one that belongs at place %d: the order is wrong)" % (moved[0], want.index(got[moved[0]])) if moved else ""))
        elif got != want:
            twin = [o for o, v in pins["textures"].items() if v == got and o != t]
            fail("%s is not the picture that was looked at: its dots differ%s - if that is on purpose: look, then --write-pins" % (t, " (it is the picture of %s)" % twin[0] if twin else ""))
    for t in sorted(set(textures) - set(pins.get("textures", {}))): fail("texture %s is not pinned (pinned.json does not know it)" % t)
    return len(pins.get("models", {})), len(pins.get("textures", {}))

def check_flipbooks(P, fail):
    """step 10: the textures that move, against the table FLIPBOOKS"""
    name = P.rp_root + "textures/flipbook_textures.json"
    if name not in P.names:
        if FLIPBOOKS: fail("textures/flipbook_textures.json is missing - the table FLIPBOOKS names %d texture(s) that must move" % len(FLIPBOOKS))
        return 0
    doc = P.json(name)
    if not isinstance(doc, list) or any(not isinstance(e, dict) for e in doc): fail("textures/flipbook_textures.json is not a list of entries"); return 0
    seen = {}
    for e in doc:
        tile = e.get("atlas_tile")
        if not isinstance(tile, str) or tile not in FLIPBOOKS: fail("flipbook_textures.json makes the texture %s move - the table FLIPBOOKS does not name it" % short(tile)); continue
        if tile in seen: fail("flipbook_textures.json names the texture %s twice" % tile); continue
        seen[tile] = e
    users = {}                                                   # texture key -> [(block, model)] that are drawn with it
    for bid, b in P.blocks.items():
        base = b.get("components", {})
        for comp in [base] + [p.get("components", {}) for p in b.get("permutations", [])]:
            mi = comp.get("minecraft:material_instances")
            for m in mi.values() if isinstance(mi, dict) else ():
                if isinstance(m, dict) and isinstance(m.get("texture"), str): users.setdefault(m["texture"], []).append(bid)
    for tile in sorted(FLIPBOOKS):
        strip, count, ticks = FLIPBOOKS[tile]
        e = seen.get(tile)
        if e is None: fail("flipbook_textures.json does not make the texture %s move (the table FLIPBOOKS says: %d pictures from %s)" % (tile, count, strip)); continue
        want = {"flipbook_texture": strip, "atlas_tile": tile, "ticks_per_frame": ticks, "frames": list(range(count)), "blend_frames": False}
        for d in tree_diff(e, want): fail("flipbook_textures.json, %s: %s" % (tile, d.replace("the older add-on has", "the table FLIPBOOKS says").replace("is new:", "is there, and the table does not know it:")))
        if tile not in users: fail("the moving texture %s is not the texture of any block" % tile); continue
        fn, wrong = P.texture_file(tile)
        if wrong: fail("the moving texture: %s" % wrong); continue
        still = P.png(fn)[0]; sn = P.rp_root + strip + ".png"
        if sn not in P.names: fail("the file %s.png with the %d pictures of %s is missing" % (strip, count, tile)); continue
        tall = P.png(sn)[0]
        if still is None or tall is None: continue                # (said in step 0)
        w, h = still.size
        if tall.size != (w, h * count): fail("%s.png is %dx%d - %d pictures of %dx%d one under the other are %dx%d" % (strip, tall.size[0], tall.size[1], count, w, h, w, h * count)); continue
        frames = [tall.crop((0, h * k, w, h * (k + 1))) for k in range(count)]
        if frames[0].tobytes() != still.tobytes(): fail("the first picture of %s.png is not the block texture %s (the block would change its look when the movement starts)" % (strip, tile))
        for k in range(count):
            if frames[k].tobytes() == frames[(k + 1) % count].tobytes(): fail("%s.png: picture %d and picture %d are the same - nothing would move there" % (strip, k, (k + 1) % count))
        raw = [f.tobytes() for f in frames]
        for k in range(count):
            for m in range(k + 2, count):
                if raw[k] == raw[m] and not (k == 0 and m == count - 1): fail("%s.png: picture %d is picture %d again - all %d pictures of his movement are different" % (strip, m, k, count))
        if (w, h) != FLIPBOOK_SIZE: fail("the moving texture %s is %dx%d, not %dx%d - the game copies every picture of it, all the time: keep it small" % (tile, w, h, *FLIPBOOK_SIZE))
        if tall.getchannel("A").getextrema()[0] < 255: fail("%s.png has see-through dots" % strip)
    return len(seen)

def main():
    args = sys.argv[1:]; old = None
    write_pins = "--write-pins" in args
    if write_pins: args.remove("--write-pins")
    if "--old" in args:
        i = args.index("--old")
        if i + 1 >= len(args): print("usage: check_blocks.py <addon.mcaddon> [--old <older.mcaddon>]"); print("  FAIL --old needs the name of the older add-on"); print("RESULT: 1 PROBLEM(S)"); sys.exit(1)
        old = args[i + 1]; del args[i:i + 2]
    if len(args) > 1:
        print("usage: check_blocks.py <addon.mcaddon> [--old <older.mcaddon>]")
        print("  FAIL too many names: %s. The older add-on must come after --old; nothing was checked" % ", ".join(args[:4])); print("RESULT: 1 PROBLEM(S)"); sys.exit(1)
    path = args[0] if args else "cooking-plus.mcaddon"
    bad = []; notes = []
    def fail(s): bad.append(s); print("  FAIL " + s)
    def done():
        if not old: print("NOTE: no --old given. The rest poses, textures and block files were NOT compared with the last release. This is NOT the release check.")
        for s in notes: print(s)
        print("RESULT: " + ("ALL CHECKS PASSED" if not bad else "%d PROBLEM(S)" % len(bad)))
        sys.exit(1 if bad else 0)
    if Image is None: fail("Pillow is not installed (python3 -m pip install Pillow) - the PNG files cannot be read"); done()
    try: P = Pack(path)
    except Exception as e: fail("the add-on %s cannot be opened (%s)" % (path, str(e)[:100])); done()
    print("add-on:", path, "| blocks:", len(P.blocks), "| models in the resource pack:", len(P.geo))
    for s in P.problems: fail(s)
    for d in P.dups: fail("model %s is defined twice" % d)
    if not P.blocks: fail("no block files found in the add-on")
    twice = sorted({n for n in P.names if P.names.count(n) > 1}) if len(set(P.names)) != len(P.names) else []
    for n in twice[:5]: fail("the add-on holds two files called %s - the game and this checker may not read the same one" % n)
    for what, mark, files in (("behaviour pack (a folder ending in _BP)", "_BP/", P.bp), ("resource pack (a folder ending in _RP)", "_RP/", P.rp)):
        roots = sorted({n.split(mark)[0] for n in files})
        if len(roots) != 1: fail("the add-on must hold exactly one %s, it holds %d%s" % (what, len(roots), ": " + ", ".join(r + mark[:-1] for r in roots[:4]) if roots else ""))
    for n in P.rp:
        tail = n.split("_RP/", 1)[1]
        if tail.startswith("textures/blocks/") and not n.endswith("/") and not tail.lower().endswith(".png"):
            fail("the resource pack holds %s - block textures must be PNG files (the game may take a file of another kind INSTEAD of the PNG, and this checker reads only PNG)" % tail)
    for n in P.rp:
        if n.split("_RP/", 1)[1] in FILES_NOT_READ: fail("the resource pack holds %s - that file can change how blocks look, and this checker does not read it yet" % n.split("_RP/", 1)[1])
    if P.terrain and P.terrain_doc.get("texture_name") != "atlas.terrain":
        fail("terrain_texture.json: texture_name is %s - the game only uses the list of block textures when it says \"atlas.terrain\"" % short(P.terrain_doc.get("texture_name")))
    # models this checker cannot measure (a part or a bone it cannot read): said per block in step 1, skipped later
    P.unreadable = set(P.broken); P.said = set()
    for ident, (fname, g, fmt) in P.geo.items():
        if ident in P.broken: continue
        if any(set(bone) - BONE_WORDS for bone in g.get("bones", [])) or any(part_problem(c) for c in P.cubes(ident)): P.unreadable.add(ident)
        if not numbers([g["description"].get("texture_width", 16), g["description"].get("texture_height", 16)], 2): P.unreadable.add(ident)

    pngs = [n for n in P.names if n.lower().endswith(".png")]
    for n in pngs:
        im, wrong = P.png(n)
        if wrong: fail("picture file %s %s" % (n, wrong))
    print("0. every PNG file of the add-on read to its last pixel: %d files" % len(pngs))

    print("1, 3, 4. every block: models there, size, faces, textures")
    seen_models = 0; alpha_of = {}; alpha_seen = {}
    for bid in sorted(P.blocks):
        b = P.blocks[bid]; models = P.models_of(b)
        # the textures: what the block asks for, and what each of its states asks for
        looks = []; insts = {}                                # (texture key, way of drawing); part name -> its textures
        for where, comp in [("", b.get("components", {}))] + [(" (state %s)" % short(p.get("condition")), p.get("components", {})) for p in b.get("permutations", [])]:
            mi = comp.get("minecraft:material_instances")
            if mi is None:
                if not where: fail("%s has no minecraft:material_instances (no texture)" % bid)
                continue
            if isinstance(mi, dict) and isinstance(mi.get("*"), dict):
                for inst in sorted(set(mi) - {"*"}):          # a texture for some of the parts only
                    m = mi[inst] if isinstance(mi[inst], dict) else {}; t = m.get("texture")
                    if inst not in PART_TEXTURES or t not in PART_TEXTURES[inst]: fail("%s%s: the parts '%s' are drawn with %s - the table PART_TEXTURES does not know that" % (bid, where, inst, short(t))); continue
                    if {x: y for x, y in m.items() if x != "texture"} != {x: y for x, y in mi["*"].items() if x != "texture"}: fail("%s%s: the parts '%s' are drawn in another way than the rest" % (bid, where, inst))
                    insts.setdefault(inst, set()).add(t)
            if not isinstance(mi, dict) or not isinstance(mi.get("*"), dict):
                fail("%s%s: this checker only knows material_instances with an entry \"*\" (found %s)" % (bid, where, short(sorted(mi) if isinstance(mi, dict) else mi))); continue
            key, how = mi["*"].get("texture"), mi["*"].get("render_method")
            if not isinstance(key, str): fail("%s%s names no texture" % (bid, where)); continue
            if how is not None and (not isinstance(how, str) or how not in RENDER_METHODS): fail("%s%s: render_method %s is not a way of drawing the game knows" % (bid, where, short(how)))
            if (key, how) not in looks: looks.append((key, how))
        for where, comp in [("", b.get("components", {}))] + [(" (state %s)" % short(p.get("condition")), p.get("components", {})) for p in b.get("permutations", [])]:
            g = comp.get("minecraft:geometry")
            if g is not None and not isinstance(g, str): fail("%s%s does not ask for its model by its plain name (%s) - this checker does not know what else is set there" % (bid, where, short(g)))
            t = comp.get("minecraft:transformation")
            if t is not None and not (isinstance(t, dict) and set(t) <= {"rotation"} and numbers(t.get("rotation", [0, 0, 0]), 3) and t.get("rotation", [0, 0, 0])[0] == 0
                                      and t.get("rotation", [0, 0, 0])[2] == 0 and t.get("rotation", [0, 0, 0])[1] % 90 == 0):
                fail("%s%s moves, tips or resizes the whole block (minecraft:transformation %s) - the sizes measured here would be wrong; only a quarter turn around the upright axis is known" % (bid, where, short(t)))
        # which texture is drawn on which model: a state entry that sets both (a block that is switched on:
        # its own model with its own texture) pairs just those two; one that sets only the model (a picture
        # of a moving machine) or only the texture pairs with what the block or the other entries set
        def _tex(comp):
            mi = comp.get("minecraft:material_instances")
            return mi["*"].get("texture") if isinstance(mi, dict) and isinstance(mi.get("*"), dict) else None
        def _geo(comp):
            g = comp.get("minecraft:geometry"); return g if isinstance(g, str) else (g.get("identifier") if isinstance(g, dict) else None)
        base = b.get("components", {}); entries = [p.get("components", {}) for p in b.get("permutations", [])]
        only_tex = [_tex(c) for c in entries if _tex(c) and not _geo(c)]; only_geo = [_geo(c) for c in entries if _geo(c) and not _tex(c)]
        pairs = {(t, g) for t in [_tex(base)] + only_tex for g in [_geo(base)] + only_geo} | {(_tex(c), _geo(c)) for c in entries if _tex(c) and _geo(c)}
        textures = []                                         # (key, way of drawing, picture or None)
        tex_size = None
        for key, how in looks:
            fn, wrong = P.texture_file(key)
            if wrong: fail("%s: %s" % (bid, wrong)); continue
            im, wrong = P.png(fn)
            if wrong: continue                                # (said in step 0)
            tex_size = im.size; textures.append((key, how, im, fn))
            if fn not in alpha_of: alpha_of[fn] = im.getchannel("A")       # how see-through each dot is
        worst_len = 0.0; worst_out = 0.0; own = 0; face_probs = []
        if not models: fail("%s has no minecraft:geometry (no model)" % bid)
        for cond, ident in models:
            if not isinstance(ident, str): fail("%s asks for a model in a way this checker cannot read" % bid); continue
            if ident.startswith("minecraft:"):                # one of the game's own models
                if ident not in GAME_MODELS: fail("%s asks for the model %s - the game has no model of that name (known: %s)" % (bid, ident, ", ".join(sorted(GAME_MODELS))))
                continue
            if ident not in P.geo: fail("%s asks for the model %s, which is not in the resource pack" % (bid, ident)); continue
            seen_models += 1; own += 1; P.said.add(ident)
            fname, g, fmt = P.geo[ident]; desc = g["description"]
            if ident in P.broken: fail("%s: model %s: %s" % (bid, ident, P.broken[ident])); continue
            if not isinstance(fmt, str) or fmt not in MODEL_FORMATS: fail("%s: model %s says format_version %s - not one of the kinds of model file this checker knows (%s; the models of this add-on say 1.16.0)" % (bid, ident, short(fmt), ", ".join(sorted(MODEL_FORMATS))))
            for bone in g.get("bones", []):
                more = sorted(set(bone) - BONE_WORDS)
                if more: fail("%s: model %s has a bone with '%s' - this checker does not know it (a turned or moved bone would make its measurements wrong)" % (bid, ident, "', '".join(more))); P.unreadable.add(ident)
            cubes = P.cubes(ident)
            if not cubes: fail("%s: model %s has no parts" % (bid, ident)); continue
            tw, th = desc.get("texture_width", 16), desc.get("texture_height", 16)
            if not numbers([tw, th], 2) or tw <= 0 or th <= 0: fail("%s: model %s has no texture size that can be read" % (bid, ident)); P.unreadable.add(ident); continue
            lo = [1e9] * 3; hi = [-1e9] * 3
            for k, c in enumerate(cubes):
                wrong = part_problem(c)
                if wrong: fail("%s: model %s, part %d %s" % (bid, ident, k, wrong)); P.unreadable.add(ident); continue
                for sign in (1, -1):                          # both turning directions: the answer must not depend on it
                    for p in corners(c, sign):
                        for i in range(3): lo[i] = min(lo[i], p[i]); hi[i] = max(hi[i], p[i])
                missing = [f for f in FACES if f not in c["uv"]]
                if missing and not any(any(x.get("rotation") or [0]) for x in cubes):       # a face nobody can see may be left out (the bottom of a puddle lies on the floor)
                    glass = any(how == "blend" for key, how in looks) and ident.startswith("geometry.cp_food_")      # (a glass leaves out the inner side of its wall where the drink stands: the pins hold which)
                    missing = [f for f in missing if not glass and not (f == "down" and ident.startswith("geometry.cp_slush_")) and not hidden_face(cubes, k, f)]
                if missing: face_probs.append("model %s, part %d has no %s face (a part without a face shows a hole there)" % (ident, k, " / ".join(missing)))
                for face in FACES:
                    if face not in c["uv"]: continue
                    uv = c["uv"][face]
                    u0, v0 = uv["uv"]; u1, v1 = u0 + uv["uv_size"][0], v0 + uv["uv_size"][1]
                    if min(u0, u1) < -1e-6 or min(v0, v1) < -1e-6 or max(u0, u1) > tw + 1e-6 or max(v0, v1) > th + 1e-6:
                        face_probs.append("model %s, part %d: its %s face is cut from outside the texture (%s, the texture is %gx%g)" % (ident, k, face, uv, tw, th)); continue
                    if abs(uv["uv_size"][0]) < 1e-6 or abs(uv["uv_size"][1]) < 1e-6:
                        face_probs.append("model %s, part %d: its %s face has a size of %s on the texture (a size of 0 smears one dot over the whole face)" % (ident, k, face, uv["uv_size"])); continue
                    x0, y0 = max(0, math.floor(min(u0, u1) + 1e-6)), max(0, math.floor(min(v0, v1) + 1e-6))
                    box = (x0, y0, max(x0 + 1, math.ceil(max(u0, u1) - 1e-6)), max(y0 + 1, math.ceil(max(v0, v1) - 1e-6)))
                    inst = uv.get("material_instance")
                    if inst is not None:                      # this face shows a texture of its own: its piece, counted in that picture's dots
                        if inst not in insts: face_probs.append("model %s, part %d: its %s face asks for the texture '%s', which the block does not name" % (ident, k, face, inst)); continue
                        for key in sorted(insts[inst]):
                            fn, wrong = P.texture_file(key); im = None if wrong else P.png(fn)[0]
                            if im is None: fail("%s: %s" % (bid, wrong or "texture %s cannot be read" % key)); continue
                            w, h = im.size; q = [min(u0, u1) * w / tw, min(v0, v1) * h / th, max(u0, u1) * w / tw, max(v0, v1) * h / th]
                            if any(abs(x - round(x)) > 1e-3 for x in q) and im.getchannel("A").getextrema()[0] < 255: face_probs.append("model %s, part %d: its %s face is cut between the dots of %s" % (ident, k, face, key))
                            if im.getchannel("A").crop((math.floor(q[0] + 1e-3), math.floor(q[1] + 1e-3), math.ceil(q[2] - 1e-3), math.ceil(q[3] - 1e-3))).getextrema()[0] < 255: face_probs.append("model %s, part %d: its %s face shows see-through dots of %s" % (ident, k, face, key))
                        continue
                    for key, how, im, fn in textures:         # is anything of that piece of the texture not see-through?
                        if im.size != (tw, th) or (key, ident) not in pairs: continue      # (said below / never drawn together)
                        if (fn, box) not in alpha_seen: alpha_seen[(fn, box)] = alpha_of[fn].crop(box).getextrema()[1]
                        if alpha_seen[(fn, box)] == 0 and (k, face) not in HIDDEN_FACES.get(ident, ()):
                            face_probs.append("model %s, part %d: its %s face is cut from a piece of the texture %s that is fully see-through (at %s: alpha 0 everywhere) - the face would not show (or, drawn \"opaque\", show the hidden colour of those dots)" % (
                                ident, k, face, key, uv["uv"]))
                if any(sz < 0 for sz in c["size"]): fail("%s: model %s has a part with a size below 0" % (bid, ident))
            if lo[0] > hi[0]: continue                        # no part could be read
            for i, ax in enumerate("xyz"):
                length = hi[i] - lo[i]; worst_len = max(worst_len, length)
                b0, b1 = ((0, 16) if ax == "y" else (-8, 8))       # the block itself
                a, z = b0 - OUTSIDE, b1 + OUTSIDE              # how far a model may reach
                worst_out = max(worst_out, b0 - lo[i], hi[i] - b1)
                if length > LIMIT_LEN + 1e-6: fail("%s: model %s is %.2f px long along %s (more than %g)" % (bid, ident, length, ax, LIMIT_LEN))
                if lo[i] < a - 1e-6 or hi[i] > z + 1e-6: fail("%s: model %s reaches %.2f..%.2f along %s (allowed %g..%g)" % (bid, ident, lo[i], hi[i], ax, a, z))
            for key, how, im, fn in textures:
                if (key, ident) not in pairs: continue        # (never drawn together)
                if (desc.get("texture_width"), desc.get("texture_height")) != tuple(im.size):
                    fail("%s: model %s is made for a %sx%s texture, the file of %s is %sx%s" % (bid, ident, desc.get("texture_width"), desc.get("texture_height"), key, im.size[0], im.size[1]))
        for p in face_probs[:6]: fail("%s: %s" % (bid, p))
        if len(face_probs) > 6: fail("%s: ... and %d more problem(s) with the faces of its model(s)" % (bid, len(face_probs) - 6))
        if own: print("  %-22s %2d model(s)  longest side %5.2f px (max %g)  furthest outside the block %5.2f px (max %g)  texture %s" % (
            bid, own, worst_len, LIMIT_LEN, worst_out, OUTSIDE, "x".join(map(str, tex_size)) if tex_size else "-"))
        else: print("  %-22s the game's own cube model (%s)  texture %s" % (bid, ", ".join(sorted({str(m[1]) for m in models})) or "none", "x".join(map(str, tex_size)) if tex_size else "-"))

    print("2, 5. the moving machines: 16 states that pick 16 models and change nothing else; one decimal place")
    for bid in MOVING:
        b = P.blocks.get(bid)
        if not b: fail("%s is not in the add-on" % bid); continue
        states = b["description"].get("states", {})
        if not isinstance(states, dict) or states.get("cp:anim") != list(range(16)): fail("%s: cp:anim is %s, not 0..15" % (bid, short(states.get("cp:anim") if isinstance(states, dict) else states)))
        elif sorted(states) != ["cp:anim"]: fail("%s has more states than cp:anim (%s) - this checker only knows the one" % (bid, ", ".join(sorted(states))))
        name = bid.replace(":", "_")
        want = {None: "geometry.%s_0" % name}
        for i in range(1, 16): want["q.block_state('cp:anim')==%d" % i] = "geometry.%s_%d" % (name, i)
        got = dict(P.models_of(b))
        if got != want: fail("%s: its states do not pick the models %s_0 .. %s_15 one by one: %s" % (bid, name, name, got))
        if len(b.get("permutations", [])) != 15: fail("%s has %d state entries (permutations), it must have 15 (pictures 1..15)" % (bid, len(b.get("permutations", []))))
        for p in b.get("permutations", []):
            extra = sorted(set(p.get("components", {})) - {"minecraft:geometry"}) + sorted(set(p) - {"condition", "components"})
            if extra: fail("%s: the state entry %s also sets %s - a picture may change nothing but the model" % (bid, short(p.get("condition")), ", ".join(extra)))
            elif not isinstance(p.get("components", {}).get("minecraft:geometry"), str): fail("%s: the state entry %s does not name its model as plain text" % (bid, short(p.get("condition"))))
        rest = "geometry.%s_0" % name
        if any("geometry.%s_%d" % (name, i) in P.unreadable for i in range(16)): continue
        at_rest = {v for c in P.cubes(rest) for v in c["origin"] + c["size"]} if rest in P.geo else set()
        for i in range(1, 16):
            ident = "geometry.%s_%d" % (name, i)
            if ident not in P.geo: continue
            for c in P.cubes(ident):
                for v in c["origin"] + c["size"]:             # (numbers the resting model has too are left as they always were)
                    if v not in at_rest and not min((abs(v) * 10) % 1, 1 - (abs(v) * 10) % 1) <= 1e-6: fail("%s picture %d: %s has more than one decimal place" % (bid, i, v))

    print("6. the moving machines: what each of the 16 pictures shows, against the tables typed in by hand")
    for bid in MOVING:
        if bid not in P.blocks: continue
        try: line = check_pictures(P, bid, fail)
        except Exception as e: line = "could not be checked"; fail("%s: its pictures could not be checked (%s: %s)" % (bid, type(e).__name__, str(e)[:80]))
        print("  %-14s %s" % (bid, line))

    print("7. how far the fastest part moves between two pictures (px; one picture = one tick), with the limit of each machine:")
    O = None
    if old:
        try: O = Pack(old)
        except Exception as e: fail("the older add-on %s cannot be opened (%s)" % (old, str(e)[:100]))
    for bid in MOVING:
        name = bid.replace(":", "_")
        idents = ["geometry.%s_%d" % (name, i) for i in range(16)]
        if any(x not in P.geo or x in P.unreadable for x in idents): continue      # (reported above)
        try: d, where, problems = biggest_step(lambda i: P.cubes("geometry.%s_%d" % (name, i)), bid, play_steps(bid))
        except Exception as e: fail("%s: its steps could not be measured (%s: %s)" % (bid, type(e).__name__, str(e)[:80])); continue
        for pr in problems: fail("%s %s" % (bid, pr))
        line = "  %-14s %5.2f px (%s; limit %g)" % (bid, d, where or "no part moves", MAX_STEP[bid])
        if d > MAX_STEP[bid] + 1e-6: fail("%s: a part jumps %.2f px between two pictures (%s; more than its limit of %g)" % (bid, d, where, MAX_STEP[bid]))
        if O:
            try:
                n = 0
                while "geometry.%s_%d" % (name, n) in O.geo: n += 1
                od = 0.0
                for a, b in zip(list(range(n)), list(range(1, n)) + [0]):         # the older file played 0,1,..,n-1,0,...
                    ca, cb = O.cubes("geometry.%s_%d" % (name, a)), O.cubes("geometry.%s_%d" % (name, b))
                    st = STEAM.get(bid)
                    if st: ca, cb = ca[:st["from"]], cb[:st["from"]]
                    for x, y in zip(ca, cb):
                        if x["size"] == y["size"]: od = max(od, apart(x, y))
                line += "   | older file: %d pictures, up to %5.2f px from one to the next%s" % (n, od, " (one picture = 3 ticks)" if n == 5 else "")
            except Exception: line += "   | older file: its pictures could not be measured"
        print(line)

    if O:
        vn, vo = P.version(), O.version()
        print("8. compared with the older add-on %s (its version: %s; this add-on: %s): rest poses, other block models, block textures, block files" % (
            old, vo or "cannot be read", vn or "cannot be read"))
        if vn and vn == vo: notes.append("NOTE: the add-on given after --old has the same version number (%s) as this add-on. The release check needs the file of the last RELEASE there." % vn)
        for s in O.problems: fail("the older add-on: %s" % s)
        try:
            check_same_look(P, O, fail); n_models, n_tex, n_blocks = compare_with_old(P, O, fail)
            print("  compared: %d models (picture 0 of each machine, the model of every other block), %d textures, %d block files" % (n_models, n_tex, n_blocks))
        except Exception as e: fail("the comparison with the older add-on could not be finished (%s: %s)" % (type(e).__name__, str(e)[:80]))
    elif old:
        print("8. NOT DONE: the older add-on %s could not be opened, so nothing was compared with it" % old)
    else:
        print("8. NOT DONE: no older add-on was given (--old <older .mcaddon>), so nothing was compared with the last release")
    print("9. the blocks made from his models and the 170 foods, against the table typed in by hand: model, parts, texture, way of drawing, box, the four ways to face, the look while switched on")
    try: print("  held against the table: %d blocks (%d of them placeable foods)" % (check_model_blocks(P, fail), len([b for b in MODEL_BLOCKS if b.startswith("cp:placed_") and b in P.blocks])))
    except Exception as e: fail("the blocks of the table MODEL_BLOCKS could not be checked (%s: %s)" % (type(e).__name__, str(e)[:80]))
    try: print("  names in texts/en_US.lang: %d of %d blocks" % (check_names(P, fail), len(P.blocks)))
    except Exception as e: fail("the names of the blocks could not be checked (%s: %s)" % (type(e).__name__, str(e)[:80]))
    try: check_vending(P, fail)
    except Exception as e: fail("the Vending Machines could not be checked (%s: %s)" % (type(e).__name__, str(e)[:80]))
    try: check_slushy(P, fail)
    except Exception as e: fail("the Slushy Maker could not be checked (%s: %s)" % (type(e).__name__, str(e)[:80]))
    known = set(MOVING) | set(MODEL_BLOCKS) | {"cp:slushy_maker"} | set(VENDING)
    for bid in sorted(P.blocks):                                  # a block with states or a facing that no table knows
        d = P.blocks[bid].get("description", {})
        if bid not in known and (d.get("traits") or (bid.startswith("cp:placed_"))): fail("%s turns or is a placeable food, and no table of this checker names it" % bid)
    print("10. the textures that move (textures/flipbook_textures.json), against the table typed in by hand: file, number of pictures, speed, every picture")
    try: print("  held against the table: %d moving texture(s)" % check_flipbooks(P, fail))
    except Exception as e: fail("the moving textures could not be checked (%s: %s)" % (type(e).__name__, str(e)[:80]))
    if write_pins:
        models, textures = pinned_things(P)
        json.dump({"what": "check sums of the new models (one per part: place, size, the piece of the texture on each face) and of every dot of the new textures, "
                           "written from an add-on whose models and textures were drawn and looked at; see check_blocks.py step 11",
                   "version": P.version(), "models": models, "textures": textures}, open(PINS_FILE, "w"), indent=1, sort_keys=True)
        print("11. WROTE %s: %d models, %d textures - only do this after looking at them" % (os.path.basename(PINS_FILE), len(models), len(textures)))
    else:
        print("11. the new models and textures as they were looked at (pinned.json): every part, every face's piece of the texture, every dot")
        try: print("  held against the pins: %d models, %d textures" % check_pins(P, fail))
        except Exception as e: fail("the pinned models and textures could not be checked (%s: %s)" % (type(e).__name__, str(e)[:80]))
    print("models checked:", seen_models)
    done()

if __name__ == "__main__":
    try: main()
    except SystemExit: raise
    except Exception as e:                                     # last net: a broken add-on must give a FAIL line, never a Python error
        print("  FAIL this add-on could not be checked to the end: it is not built the way the checker expects (%s: %s)" % (type(e).__name__, str(e)[:120]))
        print("RESULT: PROBLEM(S) - the check stopped early")
        sys.exit(1)
