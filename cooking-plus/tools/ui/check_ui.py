#!/usr/bin/env python3
"""Checks the painted machine screens of the built add-on without a game (there is no screen in the sandbox).

    python3 cooking-plus/tools/ui/check_ui.py <vanilla_ui_folder> [--fetch] [--png <folder>] [--states <folder>]
                                                                 [--frames <folder>] [--json <other server_form.json>]

<vanilla_ui_folder> = Mojang's own menu files (the "ui" folder of the vanilla resource pack). With --fetch the
tool downloads them there first (from Mojang's public bedrock-samples repository, about 200 small files).

What it does with cooking-plus.mcaddon's CookingPlus_RP/ui/server_form.json:
  1. every word in it is a word Mojang's own files use (property names, control types, binding names, ...)
  2. every "@namespace.element" it builds on exists, every picture it names exists, and the parts taken over
     from Mojang's own form file still say what Mojang's file says
  3. every tap spot is a real button tied to a form button the script sends; the spots on each picture are the
     ones written down by hand below (EXPECT)
  4. lays the screens out with its OWN small layout code (not the code that wrote the file) for several screen
     sizes: nothing may leave the screen, no two tap spots may overlap, the button strip must fit
  5. THE LIVE PARTS: for every title the script can send (every amount of water, heat, power, every step of a
     run, every move after a press) it works out which pieces the file shows, and compares that with what the
     machine holds; and every flag draws exactly the pieces written down by hand below (want_pieces)
  6. THE CLOCKWORK: for every running title it plays the animations forward in time and checks that the bar /
     the clock (every second of it) is never ahead of the machine and never more than a blink behind; a run
     begins as the waiting picture and ends as the finished one, pixel for pixel
  7. every small picture is drawn 1:1 on Cam's picture, and its edge is the same as his picture there; every
     digit of the clock lights exactly the bars of its number, and the digits he painted are his own pixels
  8. THE MOVES AFTER A PRESS: each one starts as the old picture and ends as the new one, pixel for pixel, and
     goes one way in between
  9. the words that keep the screen steady: every reading of a form button is "always", the form's own
     sliding in and out is off
  Also, against tables typed in by hand: only known words (1); only the pack's own top-level names, the replaced
  and the shared elements each as a whole, the frame around every picture, what may stand on a picture, and every
  list of bindings word for word (2); the script's table of the screens word for word (3a); his picture itself
  plain and under everything, nothing on it but tap spots, item pictures and pieces that hang on one flag (5);
  no two pieces that show together on one layer over each other (5b); the bars, fillings and veils against pixel
  counts and his own colours (7); the side a level glides to and the order of the switch's pictures (8).
  So: a change to build/cp_ui.py that adds a new KIND of thing fails here until its table entry is typed in.
  --png:    draws every screen with the spots marked, to look at.
  --states: draws what the file shows for a set of states (the machine pictures with their live parts).
  --frames: draws the moving parts frame by frame (one strip of pictures per run / per move), to look at.
It cannot tell how the game really draws things - only a person looking at the game can."""
import io, itertools, json, os, re, sys, zipfile, urllib.request, traceback

HERE = os.path.dirname(os.path.abspath(__file__))
ADDON = os.path.join(HERE, "..", "..", "..", "cooking-plus.mcaddon")
RAW = "https://raw.githubusercontent.com/Mojang/bedrock-samples/main/resource_pack/"
S = "\u00a7"
HEX = "0123456789abcdef"

# ---------- written down by hand (NOT read from the build): what each screen must be ----------
# pic = the form buttons that have a tap spot ON THE PICTURE, strip = the buttons in the strip below it
EXPECT = {
    "cp:fridge":       dict(n=1, name="Fridge",         buttons=30, pic=set(range(3, 30)),        strip={0, 1, 2},    pictures=27, bg="fridge_bg"),
    "cp:teapot":       dict(n=2, name="Teapot",         buttons=11, pic={1, 3, 4, 5, 6, 7, 8, 9, 10}, strip={0, 1, 2, 3}, pictures=5, bg="teapot_bg"),
    "cp:coffee":       dict(n=3, name="Coffee Machine", buttons=5,  pic={1, 3, 4},                strip={0, 1, 2, 3}, pictures=0,  bg="coffee_bg"),
    "cp:microwave":    dict(n=4, name="Microwave",      buttons=7,  pic={1, 3, 4, 5, 6},          strip={0, 1, 2, 3}, pictures=1,  bg="microwave_bg"),
    "cp:water_filter": dict(n=5, name="Water Filter",   buttons=4,  pic={3},                      strip={1, 3},       pictures=0,  bg="water_filter_bg"),   # one recipe: no "<" ">"
    "cp:vending":     dict(n=6, name="Vending Machine", buttons=16, pic={0} | set(range(2, 16)),  strip={0, 1, 2, 3}, pictures=0,  bg="vending_bg"),
    "cp:vending#run": dict(n=7, name="Purchasing",      buttons=2,  pic=set(),                    strip={1},          pictures=0,  bg="vending_run_bg"),
}
# The Vending Machine: 5 things (painted: the first), two numbers of two digits each (10 = an empty place), a message.
# What he painted: PAY WITH DIAMONDS 20, CHANGE 0; in the other window YOU PAY 10, CHANGE 5.
VEND_PRICES, VEND_SECS, VEND_STEPS = [5, 4, 6, 7, 10], 2.0, 8
VEND_PAINTED = {"cp:vending": dict(item=0, paid1=2, paid2=0, back1=0, back2=10), "cp:vending#run": dict(item=0, paid1=1, paid2=0, back1=5, back2=10)}
def vend_values(hold):
    two = lambda n: (n // 10, n % 10) if n > 9 else (n, 10)
    v = dict(item=hold["item"]); v["paid1"], v["paid2"] = two(hold["paid"]); v["back1"], v["back2"] = two(hold["back"]); return v
# What a machine can hold (the script's numbers, written down again here), and the value Cam's picture shows
# by itself - for that value there must be NO piece over the picture, for every other value exactly one.
#   Teapot: water 0-4 (painted: 4, a full tank), heat 0-9 (painted: 0, an empty LOW MED HI bar), flames 0-3 (painted: 3)
#   Coffee Machine: 0-10 power bars (painted: 5)      Microwave: the switch (painted: on)
PAINTED = {"water": 4, "heat": 0, "flames": 3, "bars": 5, "on": 1}
TEA_SECS, TEA_STEPS = {1: 9.0, 2: 6.0, 3: 3.0}, 32     # the fire: LOW / MED / HI -> seconds per tea; how finely a title says where the bar is
MW_SECS = 15                                           # the Microwave's clock starts at 00:15 and its title counts whole seconds
# The clock is a seven-bar display. Written down by hand: which bars make which digit, and where the middle of
# each bar lies inside a digit place of 84 x 136 pixels (a top, b top right, c bottom right, d bottom, e bottom
# left, f top left, g middle); where the four digit places and the two dots lie in Cam's picture.
BARS = {0: "abcdef", 1: "bc", 2: "abdeg", 3: "abcdg", 4: "bcfg", 5: "acdfg", 6: "acdefg", 7: "abc", 8: "abcdefg", 9: "abcdfg"}
BAR_AT = {"a": (42, 14), "b": (68, 40), "c": (68, 96), "d": (42, 120), "e": (15, 96), "f": (15, 40), "g": (42, 67)}
DIGIT_AT, DIGIT_SIZE, DOTS_AT = [(961, 336), (1045, 336), (1164, 336), (1249, 336)], (84, 136), [(1146, 378), (1146, 428)]
WF_SECS, WF_STEPS = 3.0, 32
GHOST = 0.4                                            # the dish in a result slot before it is ready: 40 % there
# AFTER A PRESS a gauge that changed is shown moving. Written down by hand: which gauge has which digit in the
# title, how long its move takes, and from which old values ONE press (or a run that ended) can bring it to v.
MOVE_KIND = {"water": 1, "heat": 2, "flames": 3, "bars": 4, "on": 5}
MOVE_SECS = {"water": 0.4, "heat": 0.4, "flames": 0.3, "bars": 0.3, "on": 0.18 + 0.03}    # (the switch: the last picture comes at 0.18 s and takes 0.03 s to appear)
def moves_into(what, v):
    if what == "water": return ([v + 1] if v < 4 else []) + (list(range(4)) if v == 4 else [])        # a tea took a cup | a bucket filled it
    if what == "heat": return ([v - 3] if v >= 3 else []) + ([v + 1] if v < 9 else [])               # a coal | a tea used some
    if what == "flames": return ([v - 1] if v >= 1 else []) + ([v + 1] if v < 3 else [])
    if what == "bars": return ([v + 1] if v < 10 else []) + ([v - 2] if v >= 2 else []) + ([9] if v == 10 else [])   # a drink | redstone (+2, never above 10)
    if what == "on": return [1 - v]
RANGE = {"water": range(5), "heat": range(10), "flames": range(4), "bars": range(11), "on": range(2)}
def _moves(*parts):
    return dict((w, {"kind": MOVE_KIND[w], "pairs": sorted("%d>%d" % (old, v) for v in RANGE[w] for old in moves_into(w, v))}) for w in parts)
# the table the script gets (scripts/cp_ui.js, "live"), written down again by hand
LIVE = {"cp:teapot": {"water": 4, "heat": 9, "secs": [9, 6, 3], "steps": 32, "digits": 2, "moves": _moves("water", "heat", "flames")},
        "cp:coffee": {"bars": 10, "start": 5, "moves": _moves("bars")},
        "cp:microwave": {"secs": [15], "steps": 15, "digits": 1, "moves": _moves("on")},
        "cp:water_filter": {"secs": [3], "steps": 32, "digits": 2, "moves": {}}}
LAG = 0.16                                             # how far behind the machine the clock may be: the 0.1 s a digit takes to appear
# WHAT EVERY FLAG MUST DRAW, written down by hand: flag (its letters and digits, without the paragraph signs)
# -> [(picture, how)].   how:  still = simply there      ghost = the veil over the dish, 60 % there
#   lift = that veil, lifting when the run ends          bar = uncovered from the left as the run goes on
#   late = not there at first, appears later             glide = cut away within MOVE_SECS (a level moving)
#   fade = fades away within MOVE_SECS                   clock = the digits of a running clock (check 6 reads them)
def want_pieces(mid, f):
    m = lambda pat: re.fullmatch(pat, f) is not None
    n = lambda ch: int(ch, 16)
    if mid == "cp:teapot":
        if m("g[0-3]"): return [("teapot_w" + f[1], "still")]
        if m("h[1-9]"): return [("teapot_h" + f[1], "still")]
        if m("s[0-2]"): return [("teapot_f" + f[1], "still")]
        if f == "j0": return [("teapot_veil", "ghost")]
        if f == "j2": return [("teapot_bfull", "still")]
        if m("q[123][01][0-9a-f]"): return [("teapot_fill", "bar"), ("teapot_veil", "lift")]
        if m("t1[0-4][0-4]"): return [("teapot_wm%s_%s" % (f[2], f[3]), "glide")]
        if m("t2[0-9][0-9]"): return [("teapot_hm%s_%s" % (f[2], f[3]), "glide")]
        if m("t3[0-3][0-3]"): return [("teapot_f" + f[2], "fade")]
    if mid == "cp:coffee":
        if m("m[0-9a]") and f != "m5": return [("coffee_p%d" % n(f[1]), "still")]
        if m("t4[0-9a][0-9a]"): return [("coffee_p%d" % n(f[2]), "fade")]
    if mid == "cp:microwave":
        if f == "n0": return [("microwave_dark", "still"), ("microwave_off", "still")]
        if f == "j0": return [("microwave_veil", "ghost")]
        if f == "j2": return [("microwave_d3_0", "still"), ("microwave_d4_0", "still")]
        if m("q[0-9a-e]"): return [("microwave_veil", "lift"), ("clock", "clock")]
        slide = ["microwave_sw%d" % i for i in range(6)] + ["microwave_off"]         # the knob from "on" (his picture) to "off"
        if f == "t510": return [(slide[0], "still")] + [(p, "late") for p in slide[1:]]
        if f == "t501": return [(slide[-1], "still")] + [(p, "late") for p in slide[-2::-1]]
    if mid.startswith("cp:vending"):
        key = "vending_run" if mid.endswith("#run") else "vending"; p = VEND_PAINTED[mid]
        if m("v[1-4]"): return [(key + a + f[1], "still") for a in ("_top", "_slot")] if key == "vending_run" else [("vending_row0", "still")] + [("vending_%s%s" % (a, f[1]), "still") for a in ("row", "view", "price")]
        for letter, what in (("w", "paid1"), ("x", "paid2"), ("y", "back1"), ("z", "back2")):
            if m(letter + ("[0-9a]" if what[-1] == "2" else "[0-9]")) and n(f[1]) != p[what]: return [("%s_%s_%d" % (key, what, n(f[1])), "still")]
        if key == "vending" and m("s[12]"): return [("vending_msg" + f[1], "fade")]
        if key == "vending_run" and f == "j1": return [("vending_run_empty", "still")]
        if key == "vending_run" and m("q[0-7]"): return [("vending_run_fill", "bar"), ("vending_run_one", "still" if int(f[1]) >= 4 else "late")]
    if mid == "cp:water_filter":
        if f == "j0": return [("water_filter_b0", "still"), ("water_filter_notext", "still")]
        if f == "j2": return [("water_filter_bfull", "still"), ("water_filter_notext", "still")]
        if f == "j1": return [("water_filter_b0", "still")]
        if m("q[01][0-9a-f]"): return [("water_filter_fill", "bar"), ("water_filter_notext", "late")]
    return None
# How many pixels of his picture a state picture changes (counted on the pictures as shipped; 10 % room).
CHANGED = [("cp:teapot", "teapot_w3", 1799), ("cp:teapot", "teapot_w2", 3039), ("cp:teapot", "teapot_w1", 4279), ("cp:teapot", "teapot_w0", 5559),
           ("cp:teapot", "teapot_f2", 1239), ("cp:teapot", "teapot_f1", 2260), ("cp:teapot", "teapot_f0", 3386),
           ("cp:coffee", "coffee_p6", 1293), ("cp:coffee", "coffee_p10", 5963), ("cp:coffee", "coffee_p4", 1288), ("cp:coffee", "coffee_p0", 6450)] + \
          [("cp:teapot", "teapot_h%d" % h, 112 + 105 * (h - 1)) for h in range(1, 10)]
KNOB = (1694, 864, 1763, 950)                         # his switch's knob in the Microwave picture (x0, y0, x1, y1)
SWITCH_BOX = (1680, 850, 1859, 955)                   # the whole switch (knob, track and frame)
# the form buttons that may show a picture (an item) on the painted screen
PICTURED = {"cp:fridge": set(range(3, 30)), "cp:teapot": {4, 5, 6, 7, 8}, "cp:coffee": set(), "cp:microwave": {4}, "cp:water_filter": set(), "cp:vending": set(), "cp:vending#run": set()}
RESULT_AT = {"cp:teapot": (594, 139), "cp:microwave": (1146, 706)}       # a pixel inside the result slot of the picture
# Mojang's own pictures the file may use (both looked up once in Mojang's bedrock-samples: they exist as .png).
# Any other picture must be in this pack - so a misspelt name fails here, with or without internet.
MOJANG_PICTURES = {"textures/ui/white_background", "textures/ui/focus_border_white"}
# WHAT IS PAINTED WHERE, measured by eye on Cam's pictures (pixels of the picture as shipped): a tap there must
# press this form button. (A spot wired to the wrong number would pass every other check.)
PROBES = {
    "cp:teapot": [((50, 139), 9, "the water tank"), ((116, 139), 9, "the water bucket slot"), ((113, 259), 10, "the flames"),
                  ((184, 258), 10, "the slot beside the flames"), ((268, 260), 10, "LOW MED HI"), ((385, 139), 3, "the arrow"),
                  ((493, 139), 1, "the EMPTY MUG slot"), ((594, 139), 4, "the TEA OUTPUT slot"), ((202, 99), 5, "BASE"),
                  ((277, 99), 6, "FLAVOR"), ((202, 175), 7, "SWEET"), ((277, 175), 8, "ADD-IN")],
    "cp:microwave": [((1694, 633), 3, "START"), ((1694, 774), 5, "STOP"), ((1694, 901), 6, "the redstone button and the switch"),
                     ((1146, 706), 4, "the glowing result slot"), ((431, 705), 1, "the dish slot"), ((1696, 435), 1, "30s / 1m / DEFROST"),
                     ((779, 706), 3, "the arrow")],
    "cp:coffee": [((829, 314), 4, "the POWER meter"), ((432, 325), 3, "the machine"), ((161, 339), 1, "the INGREDIENTS list"),
                  ((662, 313), 3, "the OUTPUT slot")],
    "cp:fridge": [((54, 88), 3, "the first shelf"), ((534, 88), 11, "the last shelf of row 1"), ((54, 148), 12, "the first shelf of row 2"),
                  ((534, 208), 29, "the last shelf")],
    "cp:water_filter": [((218, 403), 3, "the water bucket slot"), ((731, 416), 3, "the filter"), ((1246, 403), 3, "the filtered water slot"),
                        ((536, 779), 3, "the Filtering... bar")],
    "cp:vending": [((90, 165), 4, "Soda Can"), ((250, 275), 5, "Bottled Water"), ((90, 385), 6, "Chips"), ((250, 495), 7, "Chocolate Bar"), ((90, 605), 8, "Energy Drink"),
                   ((423, 128), 0, "the arrow up"), ((423, 653), 2, "the arrow down"), ((615, 617), 3, "PURCHASE"), ((818, 289), 15, "the coin slot"),
                   ((811, 390), 9, "1"), ((874, 390), 10, "5"), ((937, 390), 11, "10"), ((811, 495), 12, "25"), ((874, 495), 13, "50"), ((937, 495), 14, "64"),
                   ((952, 46), "X", "the X")],
    "cp:vending#run": [],
}
STRIP = {"cp:fridge": [0, 1, 2, "X"], "cp:teapot": [0, 1, 2, 3, "X"], "cp:coffee": [0, 1, 2, 3, "X"], "cp:microwave": [0, 1, 2, 3, "X"],
         "cp:water_filter": [1, 3, "X"], "cp:vending": [0, 1, 2, 3, "X"], "cp:vending#run": [1, "X"]}                           # the strip's buttons from left to right
# titles that are NOT painted screens: Minecraft's own form must stay for them
OTHER_TITLES = [S + "eCooking Plus", "Blender", "Recipe Book", "Oven", "COFFEE  MACHINE", "Teapot", "Fridge", "", "Shop",
                S + "c" + S + "p" + S + "u" + S + "i", S + "c" + S + "p" + S + "u" + S + "i" + S + "8" + S + "r" + S + "rX",
                S + "c" + S + "p" + S + "u" + S + "i" + S + "1" + "Fridge", S + "c" + S + "p" + S + "u" + S + "i" + S + "1" + S + "0" + S + "r"]
# ... and titles of OTHER add-ons that the game no longer takes for text once a rule has cut something out of them
# (it reads the result again by its looks - see "the little language" below). Each of these lost Minecraft's form
# and got all five machine pictures up to v0.20.2.
OTHER_TITLES += ["Info", "Information", "INFO", "Infinity Shop", "Nancy's Inventory", "nan", "1v1 Arena", "100 Coins", "2x Coins", "7", "0",
                 "1", "-5 Lives", "+1 Level", " 5 apples", ".5 off", "0x12", "3000000000", "- Settings -", "+ Add", "<Admin> Menu", "=== Shop ===",
                 "> Next", "/help", "*Star*", "#1 Shop", "#title_text", "Yes", "No", "yes", "TRUE", "false", "and", "or", "not", "'quoted'",
                 '"quoted"', "@home", "$money", "(brackets)", ")", "a - b", "x = y", "Rtrue", " ", "\t9", S + "l1v1", S + "r"]

# ---------- more written down by hand: what the file may be MADE of ----------
# (A review changed the file in small wrong ways and looked which changes this checker let through. These tables
# close those gaps. Like the tables above they are typed in here on purpose - never read from the build.)
# Top-level names: three names of Mojang's form file, replaced on purpose, and the pack's own (cpui..., cpa_...).
# Any other name of Mojang's file used here would change Mojang's own element for every form of every add-on.
TOP_MOJANG = {"long_form", "main_screen_content", "third_party_server_screen"}
OWN_NAMES = ("cpui", "cpa_")
MAIN_SCREEN = {"type": "panel", "size": ["100%", "100%"], "controls": [{"server_form_factory": {
    "type": "factory", "size": ["100%", "100%"],
    "control_ids": {"long_form": "@server_form.long_form", "custom_form": "@server_form.custom_form"}}}]}
LONG_FORM = {"type": "panel", "size": ["100%", "100%"]}     # ... and exactly two children: Minecraft's own form box, then our screens
# Every property name, variable and animation word the file uses. A word that is not here ("ignored", "color",
# "uv", "visible", "propagate_alpha", ...) is one this checker's own drawing does not know: it must not pass unseen.
WORDS = {"allow_clipping", "alpha", "anchor_from", "anchor_to", "bindings", "clip_direction", "clip_pixelperfect", "clip_ratio",
         "collection_index", "collection_name", "control_ids", "controls", "default_control", "disable_anim_fast_forward",
         "hover_control", "keep_ratio", "layer", "max_size", "min_size", "offset", "orientation", "pressed_control", "renderer",
         "size", "texture", "type"}
VARIABLES = {"$button_binding_condition", "$button_text", "$button_text_binding_type", "$button_text_grid_collection_name",
             "$button_text_max_size", "$child_control", "$pressed_button_name", "$text_name", "$title_max_size", "$title_panel",
             "$title_size", "$title_text_binding_type", "$transition_time_pop", "$transition_time_push"}
ANIM_WORDS = {"anim_type", "duration", "easing", "from", "to", "next"}
BIND_WORDS = {"binding_name", "binding_name_override", "binding_type", "binding_collection_name", "binding_condition",
              "source_property_name", "target_property_name"}
# what a piece drawn on a machine picture may carry, and what his picture itself is
PIECE_WORDS = {"type", "texture", "size", "layer", "anchor_from", "anchor_to", "offset", "alpha", "clip_direction", "clip_ratio",
               "clip_pixelperfect", "keep_ratio", "disable_anim_fast_forward", "bindings"}
def ART(bg): return {"type": "image", "texture": "textures/ui/cpui/" + bg, "size": ["100%", "100%"], "layer": 1}
# Every list of bindings the file may hold, word for word (FLAG = one title flag, checked by flag_of / want_pieces).
_PAD = "('@' + #title_text)"
_MARKS = " - ".join("'%sc%sp%su%si%s%d%sr'" % (S, S, S, S, S, n, S) for n in (1, 2, 3, 4, 5, 6, 7))
_PLAIN = "((%s - %s) = %s)" % (_PAD, _MARKS, _PAD)
_COL = {"binding_type": "collection", "binding_collection_name": "form_buttons", "binding_condition": "always"}
_DET = {"binding_type": "collection_details", "binding_collection_name": "form_buttons", "binding_condition": "always"}
BINDINGS = {
    "a piece that comes and goes with the title": [{"binding_name": "#title_text", "binding_type": "global"},
        {"binding_type": "view", "source_property_name": "(not ((%s - 'FLAG') = %s))" % (_PAD, _PAD), "target_property_name": "#visible"}],
    "Minecraft's own form": [{"binding_name": "#title_text"}, {"binding_type": "view", "source_property_name": _PLAIN, "target_property_name": "#visible"}],
    "our screens": [{"binding_name": "#title_text"}, {"binding_type": "view", "source_property_name": "(not %s)" % _PLAIN, "target_property_name": "#visible"}],
    "the picture of a form button's item": [dict(_COL, binding_name="#form_button_texture", binding_name_override="#texture"),
        dict(_COL, binding_name="#form_button_texture_file_system", binding_name_override="#texture_file_system"),
        {"binding_type": "view", "source_property_name": "(not ((#texture = '') or (#texture = 'loading')))", "target_property_name": "#visible", "binding_condition": "always"}],
    "a slot's tap spot": [dict(_COL, binding_name="#form_button_text"), _DET,
        {"binding_type": "view", "source_property_name": "(not (#form_button_text = ''))", "target_property_name": "#visible", "binding_condition": "always"}],
    "a hover text": [dict(_COL, binding_name="#form_button_text"),
        {"binding_type": "view", "source_property_name": "#form_button_text", "target_property_name": "#hover_text", "binding_condition": "always"}, _DET],
    "a tap spot": [_DET],
}
# The pack's own shared elements, each as a whole: a slot = the picture of a form button's item at 86 % of its place
# plus its tap spot; a zone / a part = a tap spot that lights up (a part also has a hover text); the "way out";
# the two kinds of button in the strip below the picture.
_TAP = {"$pressed_button_name": "button.form_button_click", "size": ["100%", "100%"], "default_control": "default",
        "hover_control": "hover", "pressed_control": "pressed"}
_NOTHING = {"type": "panel", "size": ["100%", "100%"]}
_EDGE = {"type": "image", "texture": "textures/ui/focus_border_white", "size": ["100%", "100%"], "layer": 2}
def _lit(a): return {"type": "image", "texture": "textures/ui/white_background", "size": ["100%", "100%"], "alpha": a, "keep_ratio": False}
SHARED = {
    "cpui_bar_btn@common_buttons.light_text_button": {"$pressed_button_name": "button.form_button_click", "$button_text": "#form_button_text",
        "$button_text_binding_type": "collection", "$button_binding_condition": "always", "$button_text_grid_collection_name": "form_buttons",
        "$button_text_max_size": ["100%", 20], "bindings": BINDINGS["a tap spot"]},
    "cpui_bar_exit@common_buttons.light_text_button": {"$pressed_button_name": "button.menu_exit", "$button_text": "X"},
    "cpui_slot": dict(_NOTHING, controls=[
        {"icon": {"type": "image", "size": ["86%", "86%"], "layer": 1, "bindings": BINDINGS["the picture of a form button's item"]}},
        {"btn@server_form.cpui_slot_btn": {}}]),
    "cpui_slot_btn@common.button": dict(_TAP, layer=3, bindings=BINDINGS["a slot's tap spot"], controls=[
        {"default": _NOTHING}, {"hover": dict(_NOTHING, controls=[{"edge": _EDGE}, {"tip@server_form.cpui_tip": {}}])},
        {"pressed": dict(_NOTHING, controls=[{"edge": _EDGE}])}]),
    "cpui_tip": {"type": "custom", "renderer": "hover_text_renderer", "allow_clipping": False, "layer": 30, "bindings": BINDINGS["a hover text"]},
    "cpui_zone@common.button": dict(_TAP, bindings=BINDINGS["a tap spot"], controls=[{"default": _NOTHING}, {"hover": _lit(0.18)}, {"pressed": _lit(0.32)}]),
    "cpui_part@common.button": dict(_TAP, bindings=BINDINGS["a tap spot"], controls=[
        {"default": _NOTHING}, {"hover": dict(_NOTHING, controls=[{"lit": _lit(0.18)}, {"tip@server_form.cpui_tip": {}}])}, {"pressed": _lit(0.32)}]),
    "cpui_exit@common.button": {"$pressed_button_name": "button.menu_exit", "default_control": "default", "hover_control": "hover",
        "pressed_control": "pressed", "controls": [{"default": _NOTHING}, {"hover": _lit(0.18)}, {"pressed": _lit(0.32)}]},
}
# Around every picture: all five screens in one panel (never smaller than 300 x 196), each screen = the place its
# picture is fitted into (the shape is worked out further down from the size of his picture) + the strip of buttons.
ROOT = {"type": "panel", "size": ["100%", "100%"], "min_size": [300, 196], "layer": 4}
SCREEN_KEYS = [("cpui_fridge", "cp:fridge"), ("cpui_teapot", "cp:teapot"), ("cpui_coffee", "cp:coffee"), ("cpui_microwave", "cp:microwave"),
               ("cpui_water_filter", "cp:water_filter"), ("cpui_vending", "cp:vending"), ("cpui_vending_run", "cp:vending#run")]
PIC_AREA = {"type": "panel", "anchor_from": "top_middle", "anchor_to": "top_middle", "offset": [0, 2], "size": ["100%", "100% - 40px"]}
STRIP_BAR = {"type": "stack_panel", "orientation": "horizontal", "collection_name": "form_buttons", "anchor_from": "bottom_middle",
             "anchor_to": "bottom_middle", "offset": [0, -3], "size": [300, 32], "layer": 60}
# the strip from left to right: (name, width, form button); after each a gap of 2, the X (24 wide) last: 300 in all
_STRIP4 = [("prev", 28, 0), ("info", 148, 1), ("next", 28, 2), ("make", 64, 3)]
STRIPS = {"cp:fridge": [("prev", 28, 0), ("info", 214, 1), ("next", 28, 2)], "cp:teapot": _STRIP4, "cp:coffee": _STRIP4, "cp:microwave": _STRIP4,
          "cp:water_filter": [("info", 208, 1), ("make", 64, 3)], "cp:vending": _STRIP4, "cp:vending#run": [("info", 274, 1)]}
# What may stand directly on a picture besides pictures: the panel of a state (its pictures inside), the place of a
# tap spot (one form button), the way out. Each with exactly these words.
HOLD_STATE = {"type", "size", "layer", "bindings", "controls"}
HOLD_SPOT = {"type", "orientation", "collection_name", "layer", "anchor_from", "anchor_to", "offset", "size", "controls"}
HOLD_EXIT = {"anchor_from", "anchor_to", "layer", "offset", "size"}
# The table the script gets (scripts/cp_ui.js) - everything but "live" (see LIVE above) - and the three lines before it.
def _mark(n): return "%sc%sp%su%si%s%d%sr" % (S, S, S, S, S, n, S)
_R = S + "r"
TABLE = {
    "cp:fridge": {"mark": _mark(1), "name": _R + "F" + _R + "ridge", "kind": "store", "infoW": 206, "x0": 30, "extras": [], "slots": 27},
    "cp:teapot": {"mark": _mark(2), "name": _R + "T" + _R + "eapot", "kind": "craft", "infoW": 140, "x0": 9, "extras": ["water", "fuel"], "make": "BREW",
                  "out": True, "ings": 4, "ingSlot": {"minecraft:sugar": 2, "minecraft:cocoa_beans": 0}, "ingOrder": [1, 3, 0, 2], "timed": True},
    "cp:coffee": {"mark": _mark(3), "name": _R + "C" + _R + "offee M" + _R + "achine", "kind": "craft", "infoW": 140, "x0": 4, "extras": ["power"],
                  "make": "BREW", "out": False, "ings": 0, "ingSlot": {}, "ingOrder": [], "timed": False},
    "cp:microwave": {"mark": _mark(4), "name": _R + "M" + _R + "icrowave", "kind": "craft", "infoW": 140, "x0": 5, "extras": ["stop", "power"],
                     "make": "START", "out": True, "ings": 0, "ingSlot": {}, "ingOrder": [], "timed": True},
    "cp:water_filter": {"mark": _mark(5), "name": _R + "W" + _R + "ater F" + _R + "ilter", "kind": "craft", "infoW": 200, "x0": 4, "extras": [],
                        "make": "FILTER", "out": False, "ings": 0, "ingSlot": {}, "ingOrder": [], "timed": True},
    "cp:vending": {"mark": _mark(6), "name": _R + "V" + _R + "ending M" + _R + "achine", "kind": "vend", "infoW": 140, "x0": 4,
                   "extras": ["row0", "row1", "row2", "row3", "row4", "coin0", "coin1", "coin2", "coin3", "coin4", "coin5", "back"], "make": "BUY",
                   "items": ["cp:soda_can", "cp:bottled_water", "cp:chips", "cp:chocolate_bar", "cp:energy_drink"], "prices": [5, 4, 6, 7, 10],
                   "coins": [1, 5, 10, 25, 50, 64], "secs": 2, "steps": 8},
    "cp:vending#run": {"mark": _mark(7), "name": _R + "P" + _R + "urchasing", "kind": "vend", "infoW": 266, "x0": 2, "extras": [], "make": None,
                       "items": ["cp:soda_can", "cp:bottled_water", "cp:chips", "cp:chocolate_bar", "cp:energy_drink"], "prices": [5, 4, 6, 7, 10],
                       "coins": [1, 5, 10, 25, 50, 64], "secs": 2, "steps": 8},
}
TABLE_HEAD = ['export const UI_MARK = "%sc%sp%su%si";' % (S, S, S, S),
              'export const UI_BTN = { prev: 0, info: 1, next: 2, make: 3, out: 4, ing0: 5, store0: 3 };',
              'export const UI_FLAG = {"run": "j", "step": "q", "water": "g", "heat": "h", "flames": "s", "bars": "m", "on": "n", "move": "t", "item": "v", "paid1": "w", "paid2": "x", "back1": "y", "back2": "z", "msg": "s"};']
# Pixels of his picture that these pictures change - counted on the pictures as shipped, exact: the full bars,
# and the fillings (a filling must reach exactly as far as its full bar).
EXACT = [("cp:teapot", "teapot_bfull", 1540), ("cp:teapot", "teapot_fill", 1540), ("cp:water_filter", "water_filter_b0", 30805),
         ("cp:water_filter", "water_filter_bfull", 50983), ("cp:water_filter", "water_filter_fill", 50983),
         ("cp:teapot", "teapot_veil", 0), ("cp:microwave", "microwave_veil", 0)]          # (a veil = his own empty slot, untouched)
FILLS = [("cp:teapot", "teapot_fill", "teapot_bfull"), ("cp:water_filter", "water_filter_fill", "water_filter_bfull")]
# Where his water, his flames and his own blue bar are in his pictures (x0, y0, x1, y1, measured by eye): what a
# bar is filled with may only have colours found there (a filling in black or in a made-up colour fails).
TANK_BOX, FLAMES_BOX, WF_BAR_BOX = (23, 61, 79, 216), (79, 227, 145, 291), (80, 778, 993, 873)
# A level that moves after a press: the side of the old band that STAYS while it is cut away.
GLIDE_SIDE = {1: {"falls": "down", "rises": "up"}, 2: {"falls": "left", "rises": "right"}}     # 1 water, 2 heat
SWITCH_STEP = 0.03                                     # the Microwave's switch: one picture of the knob every 0.03 s

def jsonc(text):
    """Mojang's UI files have // and /* */ comments and trailing commas."""
    out, i, n, in_str = [], 0, len(text), False
    while i < n:
        ch = text[i]
        if in_str:
            out.append(ch)
            if ch == "\\": out.append(text[i + 1]); i += 2; continue
            if ch == '"': in_str = False
            i += 1; continue
        if ch == '"': in_str = True; out.append(ch); i += 1; continue
        if text.startswith("//", i):
            while i < n and text[i] != "\n": i += 1
            continue
        if text.startswith("/*", i):
            i = text.index("*/", i) + 2; continue
        out.append(ch); i += 1
    return json.loads(re.sub(r",(\s*[}\]])", r"\1", "".join(out)))

def fetch(folder):
    os.makedirs(folder, exist_ok=True)
    def get(rel):
        req = urllib.request.Request(RAW + rel, headers={"User-Agent": "Mozilla/5.0"})
        return urllib.request.urlopen(req, timeout=60).read()
    defs = get("ui/_ui_defs.json"); open(os.path.join(folder, "_ui_defs.json"), "wb").write(defs)
    for rel in jsonc(defs.decode("utf-8-sig"))["ui_defs"]:
        dst = os.path.join(folder, os.path.basename(rel))
        if not os.path.exists(dst): open(dst, "wb").write(get(rel))
    print("fetched", len(os.listdir(folder)), "files into", folder)

def load_vanilla(folder):
    ns, raw, docs = {}, [], {}
    for fn in sorted(os.listdir(folder)):
        if not fn.endswith(".json") or fn.startswith("_"): continue
        text = open(os.path.join(folder, fn), encoding="utf-8-sig").read(); raw.append(text)
        try: d = jsonc(text)
        except Exception: continue
        if isinstance(d, dict) and "namespace" in d:
            docs[d["namespace"]] = d
            ns.setdefault(d["namespace"], {}).update({k.split("@")[0]: (k, v) for k, v in d.items() if k != "namespace"})
    return ns, "\n".join(raw), docs

# ---------- the little language of "source_property_name", read the way the GAME reads it ----------
# These rules come from the mcbe-dev wiki's notes on the game's own code (NB-721 .. NB-738, Windows 1.26.70.3; their
# results agree with everything the wiki measured on Windows 1.26.65 - 1.26.71). Three of them bite:
#  1. Brackets. A ")" closes a group only straight after a value, an operator or a closing quote - or straight after
#     a ")" that closed nothing. In "x))" the second bracket closes NOTHING: what follows lands in the wrong group,
#     and at the end only the innermost group that is still open counts. The rest is thrown away without an error.
#  2. The text that "+" and "-" give is read AGAIN by its looks: "1v1 Arena" is the number 1, "Info" the number inf,
#     "Yes" true, "- Settings -" an operator, "#1" the name of a property. Text that comes from a binding (the title
#     itself) is not read again.
#  3. "=" with text on one side only is true only when both sides are empty / 0.
# So "is our marker in the title" asked as ((#title_text - 'MARK') = #title_text) goes wrong for another add-on's
# form titled "Info" or "1v1 Arena" (the answer is "yes, it is ours"). Asked on ('@' + #title_text) it cannot:
# that text always starts with @.
class Op:
    def __init__(self, c): self.c = c
    def __repr__(self): return "<%s>" % self.c
    def __eq__(self, o): return isinstance(o, Op) and o.c == self.c
    def __hash__(self): return hash(("op", self.c))
class Name:
    def __init__(self, n): self.n = n
    def __repr__(self): return self.n
    def __eq__(self, o): return isinstance(o, Name) and o.n == self.n
    def __hash__(self): return hash(("name", self.n))
class Odd(Exception): pass                                        # something this model does not cover
OPCH = "*+-/<=>"
_INT = re.compile(r"[ \t\n\v\f\r]*[+-]?[0-9]+")
_FLT = re.compile(r"[ \t\n\v\f\r]*[+-]?(?:inf(?:inity)?|nan|[0-9]+\.?[0-9]*(?:e[+-]?[0-9]+)?|\.[0-9]+(?:e[+-]?[0-9]+)?)", re.I)
_PLAIN_START = re.compile(r"[^ \t\n\v\f\r+\-0-9.#'\"*/<=>aAoOnNiIyYtTfF]")
def classify(t):
    """NB-724: what a word is, by its looks - the words of a rule, and the text an operation gives"""
    if _PLAIN_START.match(t): return t                           # (most text starts with a letter that decides it at once)
    if t in ("or", "and", "not"): return Op(t)
    if len(t) >= 2 and t[0] in "'\"" and t[-1] == t[0]: return t[1:-1]
    if t[:1] == "#": return Name(t)
    m = _INT.match(t)
    if m and -2 ** 31 <= int(m.group(0)) < 2 ** 31: return int(m.group(0))
    m = _FLT.match(t)
    if m:
        w = m.group(0).strip().lower()
        return float("nan") if "nan" in w else float(w.replace("infinity", "inf"))
    if t.lower() in ("0", "no", "false"): return False
    if t.lower() in ("1", "yes", "true"): return True
    if t[:1] and t[0] in OPCH: return Op(t[0])
    return t

BLANK = " "                              # the one blank a rule may hold outside its quotes: the plain space. (Python's isspace() takes
                                         # a no-break space too, and nobody measured that the game reads a TAB as a blank - so anything
                                         # else is refused, not read.)
def _outside_quotes(text):
    quote = None
    for ch in text:
        if quote:
            if ch == quote: quote = None
            continue
        if ch in "'\"": quote = ch; continue
        yield ch

def game_groups(text):
    """NB-721, NB-722, NB-723: cut a rule into groups the way the game does.
    -> (the group whose value the game takes, the groups it throws away, notes)
    A group is {"toks": [word or group, ...], "const": is it worked out once, when the file is read}."""
    stack = [{"toks": [], "const": True}]; notes = []; buf = ""; quote = None
    for ch in _outside_quotes(text):                              # (the game cuts a rule byte by byte: a no-break space is no blank)
        if not 32 <= ord(ch) <= 126: raise Odd("a character outside the quotes that is not a plain space, letter, digit or sign (%r): %r" % (ch, text))
    def put(w):
        if w.startswith(")"): return                              # a word that starts with ")" is thrown away
        if w.startswith("$"): raise Odd("a $variable inside a rule: %r" % text)
        v = classify(w); g = stack[-1]; g["toks"].append(v)
        if isinstance(v, Name): g["const"] = False
    def begin(ch):
        nonlocal buf, quote
        if ch in BLANK: return
        if ch == "(": stack.append({"toks": [], "const": True}); return
        buf = ch
        if ch in "'\"": quote = ch
    for ch in text:
        if quote:
            buf += ch
            if ch == quote: quote = None
            continue
        if buf == "": begin(ch); continue
        whole = buf[0] in OPCH or (buf[0] in "'\"" and len(buf) >= 2)      # an operator is one letter; a quoted word ends at its quote
        if not (whole or ch in BLANK or ch in "$()" + OPCH): buf += ch; continue
        put(buf); buf = ""
        if ch == ")":                                             # straight after a word (or after a ")" that closed nothing): closes
            if len(stack) == 1: notes.append("a ) with no group open"); continue
            g = stack.pop(); stack[-1]["toks"].append(g); stack[-1]["const"] = g["const"]
            continue
        begin(ch)
    if quote: notes.append("a quote that is never closed")
    if buf: put(buf)
    return stack[-1], stack[:-1], notes

def shape(g):
    """a group as plain nested lists (a group that holds one group and nothing else is that group)"""
    out = [shape(t) if isinstance(t, dict) else t for t in g["toks"]]
    while len(out) == 1 and isinstance(out[0], list): out = out[0]
    return out
def plain_shape(text):
    """the same rule read the way it LOOKS: every ( opens, every ) closes"""
    stack = [[]]; i = 0
    for m in re.finditer(r"[ \t\n\x0b\f\r]+|\(|\)|'[^']*'|\"[^\"]*\"|[*+\-/<=>]|[^ \t\n\x0b\f\r()*+\-/<=>]+", text):
        w = m.group(0)
        if w.strip(BLANK) == "": continue
        if w == "(": stack.append([])
        elif w == ")":
            if len(stack) == 1: raise Odd("more ) than ( in %r" % text)
            g = stack.pop(); stack[-1].append(g)
        else: stack[-1].append(classify(w))
    if len(stack) != 1: raise Odd("more ( than ) in %r" % text)
    out = stack[0]
    while len(out) == 1 and isinstance(out[0], list): out = out[0]
    def norm(o):
        o = [norm(x) if isinstance(x, list) else x for x in o]
        while len(o) == 1 and isinstance(o[0], list): o = o[0]
        return o
    return norm(out)

RANK = {"*": 4, "/": 4, "+": 3, "-": 3, ">": 2, "<": 2, "=": 2, "and": 1, "or": 1}
def truth(v):                                                     # NB-738
    if v is None: return False
    if isinstance(v, (bool, int, float)): return v != 0
    if isinstance(v, str): return v != ""
    raise Odd("a truth value of %r" % (v,))
def _num(v): return 0 if v is None else (1 if v else 0) if isinstance(v, bool) else v
def _wrap(n): return (n + 2 ** 31) % 2 ** 32 - 2 ** 31
# A binding whose text starts with "#" (another add-on's form titled "#1 Shop") reaches a rule as a property NAME, not
# as text (NB-725). What "+" then joins is not written down anywhere, so the checker tries all three ways it can go
# (the name's own letters, nothing, a 0) and wants the right answer for each: NAME_GLUE is set by the check.
NAME_GLUE = ["text"]
def _glue(v):                                                     # NB-733 / NB-734: the text a value gives next to text
    if isinstance(v, Name): return {"text": v.n, "empty": "", "zero": "0"}[NAME_GLUE[0]]
    if isinstance(v, str): return v
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, int): return str(v)
    if v is None or isinstance(v, float): return ""
    raise Odd("text of %r" % (v,))
def _binary(op, a, b):
    ta, tb = isinstance(a, str), isinstance(b, str)
    if op == "+" and (ta or tb) and not isinstance(a, Op) and not isinstance(b, Op): return classify(_glue(a) + _glue(b))
    for v in (a, b):
        if isinstance(v, (Op, Name)): raise Odd("%r used as a value" % (v,))
    if op == "and": return truth(a) and truth(b)                  # NB-730
    if op == "or": return truth(a) or truth(b)
    if op == "=":                                                 # NB-732
        if ta and tb: return a == b
        if ta or tb: return (not truth(a)) and (not truth(b))
        if isinstance(a, bool) or isinstance(b, bool): return truth(a) == truth(b)
        return float(_num(a)) == float(_num(b))
    if op == "+":                                                 # NB-733 (the joined text is read again: NB-737)
        if ta or tb: return classify(_glue(a) + _glue(b))
        x, y = _num(a), _num(b)
        return float(x) + float(y) if isinstance(x, float) or isinstance(y, float) else _wrap(x + y)
    if op == "-":                                                 # NB-734 (what is left is read again)
        if ta:
            cut = _glue(b) if isinstance(b, (str, bool)) else ""
            return classify(a.replace(cut, "") if cut else a)
        if tb: return a
        x, y = _num(a), _num(b)
        return float(x) - float(y) if isinstance(x, float) or isinstance(y, float) else _wrap(x - y)
    raise Odd("the operator %s is not one this checker knows" % op)
def _look_up(n, env):                                             # NB-725, NB-726: a binding's text is NOT read again
    v = env.get(n.n)
    return Name(v) if isinstance(v, str) and v.startswith("#") else v
def game_eval(g, env, top=True, notes=None):
    """NB-727 .. NB-729: work a group out the way the game does"""
    st = []; toks = g["toks"]
    for i, t in enumerate(toks):
        if isinstance(t, dict):
            t = game_eval(t, env, False, notes)
            if isinstance(t, Op): st.append(t); continue          # (a group can come out as an operator: NB-737)
        if isinstance(t, Op): st.append(t); continue
        if isinstance(t, Name): t = _look_up(t, env)
        st.append(t)
        while (len(st) == 2 and isinstance(st[0], Op) and st[0].c in ("+", "-", "not")) or \
              (len(st) >= 3 and isinstance(st[-2], Op) and st[-2].c in ("+", "-", "not") and isinstance(st[-3], Op)):
            v = st.pop(); o = st.pop().c
            if isinstance(v, (Op, Name)): raise Odd("%r after %s" % (v, o))
            st.append((not truth(v)) if o == "not" else (v if isinstance(v, float) else int(_num(v) if not isinstance(v, str) else 0)) if o == "+" else
                      (-v if isinstance(v, float) else _wrap(-int(_num(v) if not isinstance(v, str) else 0))))
        nxt = toks[i + 1] if i + 1 < len(toks) else None
        rank = RANK.get(nxt.c, 0) if isinstance(nxt, Op) else 0
        while len(st) >= 3 and isinstance(st[-2], Op) and not isinstance(st[-1], Op) and not isinstance(st[-3], Op) and rank <= RANK.get(st[-2].c, 9):
            b = st.pop(); o = st.pop().c; a = st.pop(); st.append(_binary(o, a, b))
    if len(st) != 1:                                              # NB-728: "Invalid expression", the group is null
        if notes is not None: notes.append("Invalid expression")
        return None
    v = st[0]
    if isinstance(v, Name): v = _look_up(v, env)                  # NB-727 / EXP-35: a result that is a #name is looked up
    if top and isinstance(v, Op): return 0                        # NB-729
    return v

_RULES = {}
def parse(text):
    """a rule, cut up the way the game cuts it. Refuses a rule the game would read differently from how it looks."""
    if text not in _RULES:
        if not text.startswith("("):                              # a bare property name
            if not re.fullmatch(r"#[a-z_]+", text): raise Odd("neither a rule in brackets nor a property name: %r" % text)
            _RULES[text] = {"toks": [Name(text)], "const": False}
        else:
            g, dropped, notes = game_groups(text)
            if notes: raise Odd("%s in %r" % (", ".join(notes), text))
            if any(d["toks"] for d in dropped): raise Odd("the game throws a part of this rule away (a bracket that closes nothing): %r" % text)
            if shape(g) != plain_shape(text): raise Odd("the game groups this rule differently from how it is written: %r" % text)
            if g["const"]: raise Odd("the game works this rule out only once, when it reads the file: %r" % text)
            _RULES[text] = g
    return _RULES[text]
def value(e, env, strict=True):
    """what the game makes of a rule. strict: anything but a plain yes or no is refused (a rule for #visible)."""
    notes = []
    v = game_eval(e, env, True, notes)
    if strict and (notes or not isinstance(v, bool)): raise Odd("not a plain yes / no but %r%s" % (v, (" (" + ", ".join(notes) + ")") if notes else ""))
    return v
def names(e):
    out = set()
    for t in e["toks"]: out |= names(t) if isinstance(t, dict) else {t.n} if isinstance(t, Name) else set()
    return out

# ---------- walking a UI document ----------
def controls_of(el):
    for c in el.get("controls", []) if isinstance(el, dict) else []:
        for k, v in c.items(): yield k, v

def walk(name, el, parent=None, path=""):
    """yield (path, key, element, parent element) for an element and everything nested in it"""
    yield path + "/" + name.split("@")[0], name, el, parent
    for k, v in controls_of(el):
        yield from walk(k, v, el, path + "/" + name.split("@")[0])

# ---------- a small layout engine for the subset this file uses ----------
ANCH = {"top_left": (0, 0), "top_middle": (.5, 0), "top_right": (1, 0), "left_middle": (0, .5), "center": (.5, .5),
        "right_middle": (1, .5), "bottom_left": (0, 1), "bottom_middle": (.5, 1), "bottom_right": (1, 1)}

def term(expr, parent, own_other, axis):
    """one size / offset entry -> pixels. parent = parent's size on this axis, own_other = own size on the other axis"""
    if isinstance(expr, (int, float)): return float(expr)
    total, sign = 0.0, 1
    for tok in expr.replace("-", " - ").replace("+", " + ").split():
        if tok in "+-": sign = 1 if tok == "+" else -1; continue
        m = re.fullmatch(r"([0-9.]+)(px|%x|%y|%)?", tok)
        if not m: raise ValueError("size term I do not know: %r in %r" % (tok, expr))
        v, unit = float(m.group(1)), m.group(2)
        if unit in (None, "px"): px = v
        elif unit == "%": px = v / 100 * parent
        else:
            if own_other is None: raise ValueError("%r needs the other side first" % expr)
            px = v / 100 * own_other
        total += sign * px
    return total

def box_size(el, pw, ph):
    size = el.get("size", ["100%", "100%"])
    dep_w = isinstance(size[0], str) and "%y" in size[0]
    dep_h = isinstance(size[1], str) and "%x" in size[1]
    lim = lambda key, w, h: (term(el[key][0], pw, h, 0), term(el[key][1], ph, w, 1)) if key in el else None
    def clamp(w, h):
        mx, mn = lim("max_size", w, h), lim("min_size", w, h)
        if mx: w, h = min(w, mx[0]), min(h, mx[1])
        if mn: w, h = max(w, mn[0]), max(h, mn[1])
        return w, h
    if dep_w:
        h = term(size[1], ph, None, 1); w = term(size[0], pw, h, 0)
    elif dep_h:
        w = term(size[0], pw, None, 0); w, _ = clamp(w, 1e9); h = term(size[1], ph, w, 1)
    else:
        w, h = term(size[0], pw, None, 0), term(size[1], ph, None, 1)
    return clamp(w, h)

class Layout:
    def __init__(self, doc): self.doc = {k.split("@")[0]: (k, v) for k, v in doc.items() if k != "namespace"}; self.out = []; self.ns = doc["namespace"]
    def resolve(self, key, el):
        """merge an own-namespace base ("x@server_form.y") into the instance; report the outermost foreign base"""
        base, cur = (key.split("@") + [None])[1], dict(el)
        while base and base.startswith(self.ns + ".") and base.split(".", 1)[1] in self.doc:
            bk, bv = self.doc[base.split(".", 1)[1]]
            merged = dict(bv); merged.update(cur); cur = merged; base = (bk.split("@") + [None])[1]
        return cur, base
    def place(self, key, el, px, py, pw, ph, ctx, stack=None):
        el, base = self.resolve(key, el)
        ctx = dict(ctx)
        if "collection_name" in el: ctx["holder"] = el.get("type"); ctx["collection"] = el["collection_name"]
        if "collection_index" in el: ctx["index"] = el["collection_index"]; ctx["index_in"] = ctx.get("holder"); ctx["index_of"] = ctx.get("collection")
        when = [b["source_property_name"] for b in el.get("bindings", []) if b.get("target_property_name") == "#visible"]
        ctx["when"] = ctx.get("when", ()) + tuple(when)
        ctx["layer"] = ctx.get("layer", 0) + (el.get("layer") or 0)
        w, h = box_size(el, pw, ph)
        if stack is not None: x, y = stack                      # a stack_panel puts its children one after another
        else:
            af, at = ANCH[el.get("anchor_from", "center")], ANCH[el.get("anchor_to", "center")]
            off = el.get("offset", [0, 0])
            x = px + af[0] * pw - at[0] * w + term(off[0], pw, None, 0)
            y = py + af[1] * ph - at[1] * h + term(off[1], ph, None, 1)
        self.out.append(dict(path=ctx["path"] + "/" + key.split("@")[0], key=key, el=el, base=base, x=x, y=y, w=w, h=h, index=ctx.get("index"),
                             index_in=ctx.get("index_in"), index_of=ctx.get("index_of"), when=ctx["when"], layer=ctx["layer"], order=len(self.out)))
        ctx["path"] += "/" + key.split("@")[0]
        cx, cy = x, y
        for k, v in controls_of(el):
            if el.get("type") == "stack_panel":
                self.place(k, v, x, y, w, h, ctx, stack=(cx, cy))
                last = self.out_last_direct(ctx["path"], k)
                if el.get("orientation") == "horizontal": cx += last["w"]
                else: cy += last["h"]
            else: self.place(k, v, x, y, w, h, ctx)
    def out_last_direct(self, path, k):
        want = path + "/" + k.split("@")[0]
        return [b for b in self.out if b["path"] == want][-1]

# ---------- animations: the value of an "alpha" / a "clip_ratio" at a moment ----------
def ease(kind, x):
    if kind in (None, "linear"): return x
    if kind == "out_cubic": return 1 - (1 - x) ** 3
    raise ValueError("easing the checker does not know: %r" % kind)

def alpha_at(doc_by_name, ref, t):
    """ref = 1.0 or "@server_form.name"; t = seconds since the screen's pieces were made"""
    if not isinstance(ref, str): return float(ref if ref is not None else 1.0)
    name, val, guard = ref.lstrip("@").split(".", 1)[1], None, 0
    while name is not None:
        guard += 1
        if guard > 20: raise ValueError("animation chain without an end: " + ref)
        a = doc_by_name[name][1]; d = float(a.get("duration", 0))
        if a["anim_type"] == "alpha":
            if t < d or (d == 0 and "next" not in a): return a["from"] + (a["to"] - a["from"]) * (ease(a.get("easing"), min(t, d) / d) if d else 1)
            val = a["to"]
        elif a["anim_type"] == "wait":
            if t < d: return val
        else: raise ValueError("animation type the checker does not know in an alpha: " + a["anim_type"])
        if t < d: return val
        t -= d
        nxt = a.get("next"); name = nxt.lstrip("@").split(".", 1)[1] if nxt else None
    return val

def clip_at(doc_by_name, ref, t):
    """the part of a picture that is cut away (0 = nothing, 1 = all of it) at t; ref = a number or "@server_form.name" """
    if not isinstance(ref, str): return float(ref or 0.0)
    a = doc_by_name[ref.lstrip("@").split(".", 1)[1]][1]
    if a.get("anim_type") != "clip" or "next" in a: raise ValueError("not a plain clip animation: " + ref)
    d = float(a["duration"])
    if d <= 0: raise ValueError("a clip animation without a length: " + ref)
    return a["from"] + (a["to"] - a["from"]) * ease(a.get("easing"), min(max(t, 0.0), d) / d)

def title_of(scr, flags): return scr["mark"] + "".join(S + f[0] + "".join(S + HEX[v] for v in f[1:]) for f in flags) + scr["name"]

def base_holds(mid):
    """everything a machine can hold when a title is made (a little more than the script can reach is fine)"""
    if mid == "cp:fridge": yield {}
    elif mid == "cp:teapot":
        for w in range(5):
            for h in range(10):
                idle = -(-3 * h // 9)                                # the fire now: 0 out, 1 LOW (heat 1-3), 2 MED, 3 HI
                for run in (0, 2): yield dict(water=w, heat=h, flames=idle, run=run)
                for tier in (1, 2, 3):                               # running: the flames are the fire it brews on
                    for k in range(TEA_STEPS): yield dict(water=w, heat=h, flames=tier, run=1, tier=tier, step=k)
    elif mid == "cp:coffee":
        for p in range(11): yield dict(bars=p)
    elif mid == "cp:microwave":
        for on in (1, 0):                                        # switched off: empty, a finished dish still inside - or (should
            for run in (0, 2): yield dict(on=on, run=run)        # the two ever meet) a run going on
            for k in range(MW_SECS): yield dict(on=on, run=1, step=k)
    elif mid == "cp:water_filter":
        for run in (0, 2): yield dict(run=run)
        for k in range(WF_STEPS): yield dict(run=1, step=k)
    elif mid == "cp:vending":                                    # (the numbers do not depend on each other: not every pair of them)
        for a in range(100): yield dict(item=a % 5, paid=a, back=0, msg=0); yield dict(item=a % 5, paid=0, back=a, msg=1)
        for i in range(5):
            for msg in (0, 1, 2):
                for a, b in ((0, 0), (20, 0), (38, 9), (99, 99), (7, 15)): yield dict(item=i, paid=a, back=b, msg=msg)
    elif mid == "cp:vending#run":
        for i in range(5):
            for a in range(VEND_PRICES[i], 100):
                for k in range(VEND_STEPS): yield dict(item=i, paid=a, back=a - VEND_PRICES[i], run=1, step=k)

def flags_for(mid, hold, F):
    """the title flags for what a machine holds (the script's order: gauges, run, step, moves)"""
    if "item" in hold:
        v = vend_values(hold)
        return [(F[w], v[w]) for w in ("item", "paid1", "paid2", "back1", "back2")] + ([(F["msg"], hold["msg"])] if hold.get("msg") else []) + ([(F["run"], 1), (F["step"], hold["step"])] if "run" in hold else [])
    out = [(F[w], hold[w]) for w in ("water", "heat", "flames", "bars", "on") if w in hold]
    if "run" in hold:
        out.append((F["run"], hold["run"]))
        if hold["run"] == 1:
            digits = [hold["step"]] if mid == "cp:microwave" else [hold["step"] // 16, hold["step"] % 16]
            out.append(tuple([F["step"]] + ([hold["tier"]] if mid == "cp:teapot" else []) + digits))
    for w in ("water", "heat", "flames", "bars", "on"):
        if w in hold.get("moves", {}): out.append((F["move"], MOVE_KIND[w], hold["moves"][w], hold[w]))
    return out

def machine_titles(mid, scr, F, moves="some"):
    """every title the script can send for a machine: (title, what the machine holds).
    moves: "none" = only the titles without a move; "some" = also every single move on every state, and every
    set of moves at once on the states that do not run or have only just started (the rest would be the same
    pieces again: a move's piece depends on nothing but its own flag)"""
    for hold in base_holds(mid):
        yield title_of(scr, flags_for(mid, hold, F)), hold
        if moves == "none": continue
        parts = [w for w in ("water", "heat", "flames", "bars", "on") if w in hold]
        full = hold.get("run") != 1 or hold.get("step") == 0
        for combo in itertools.product(*[[None] + moves_into(w, hold[w]) for w in parts]):
            n = sum(1 for c in combo if c is not None)
            if n == 0 or (n > 1 and not full): continue
            h2 = dict(hold); h2["moves"] = dict((w, c) for w, c in zip(parts, combo) if c is not None)
            yield title_of(scr, flags_for(mid, h2, F)), h2

def expected_flags(mid, hold, F):
    """the flags that must have a piece showing for what the machine holds (written down by hand, see PAINTED)"""
    want = set()
    if "item" in hold:
        for what, v in vend_values(hold).items():
            if v != VEND_PAINTED[mid][what]: want.add(S + F[what] + S + HEX[v])
        if hold.get("msg"): want.add(S + F["msg"] + S + HEX[hold["msg"]])
        if "run" in hold: want |= {S + F["run"] + S + "1", S + F["step"] + S + HEX[hold["step"]]}
        return want
    for what in ("water", "heat", "flames", "bars", "on"):
        if what in hold and hold[what] != PAINTED[what]: want.add(S + F[what] + S + HEX[hold[what]])
    if "run" in hold:
        if hold["run"] != 1 or mid == "cp:water_filter": want.add(S + F["run"] + S + HEX[hold["run"]])
        if hold["run"] == 1:
            digits = [hold["step"]] if mid == "cp:microwave" else [hold["step"] // 16, hold["step"] % 16]
            want.add(S + F["step"] + "".join(S + HEX[v] for v in ([hold["tier"]] if mid == "cp:teapot" else []) + digits))
    for what, old in hold.get("moves", {}).items():
        want.add(S + F["move"] + S + HEX[MOVE_KIND[what]] + S + HEX[old] + S + HEX[hold[what]])
    return want

def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args: print(__doc__); return 2
    opt = lambda name: sys.argv[sys.argv.index(name) + 1] if name in sys.argv else None
    png, states_dir, frames_dir, other = opt("--png"), opt("--states"), opt("--frames"), opt("--json")
    vdir = [a for a in args if a not in (png, states_dir, frames_dir, other)][0]
    if "--fetch" in sys.argv:
        try: fetch(vdir)
        except Exception as e: print("Could not download Mojang's menu files (no internet here?): %s" % e); return 2
    if not os.path.isdir(vdir) or len([f for f in os.listdir(vdir) if f.endswith(".json")]) < 100:
        print("%s does not hold Mojang's menu files (about 200 .json files). Run again with --fetch to download them." % vdir); return 2
    z = zipfile.ZipFile(ADDON)
    doc = json.loads(z.read("CookingPlus_RP/ui/server_form.json").decode("utf-8"))
    if other: doc = json.loads(open(other, encoding="utf-8").read())      # check another copy of the file (used to test this checker)
    zip_names = set(z.namelist())
    script = z.read("CookingPlus_BP/scripts/cp_ui.js").decode("utf-8")
    screens = json.loads(script[script.index("UI_SCREENS = ") + 13:].rstrip().rstrip(";"))
    F = json.loads(re.search(r"UI_FLAG = (\{.*?\});", script).group(1))
    vns, vraw, vdocs = load_vanilla(vdir)
    by_name = {k.split("@")[0]: (k, v) for k, v in doc.items() if k != "namespace"}
    bad, notes = [], []
    def fail(msg):
        bad.append(msg)
        if len(bad) <= 60: print("  FAIL", msg)
        elif len(bad) == 61: print("  ... (more problems, not printed)")
    def part(title, fn):
        n = len(bad)
        try: more = fn()
        except Exception as e: fail("%s: the check itself broke: %s | %s" % (title, e, traceback.format_exc().strip().splitlines()[-2].strip())); more = None
        print("%-4s %s%s" % ("ok" if len(bad) == n else "BAD", title, (" - " + more) if more else ""))
    print("Mojang's files: %d namespaces | ours: %d elements" % (len(vns), len(doc) - 1))
    from PIL import Image, ImageChops, ImageStat
    pictures = {}
    def picture(tex):
        if tex not in pictures: pictures[tex] = Image.open(io.BytesIO(z.read("CookingPlus_RP/" + tex + ".png"))).convert("RGBA")
        return pictures[tex]

    # ---- 1. words ----
    def words():
        known = set(re.findall(r'"([^"\n]+)"\s*:', vraw)); strings = set(re.findall(r'"([^"\n]*)"', vraw))
        vnames, vbuttons, vvars = set(re.findall(r"#[a-z_0-9]+", vraw)), set(re.findall(r"button\.[a-z_0-9]+", vraw)), set(re.findall(r"\$[a-z_0-9]+", vraw))
        def scan(o, where, element_names=False):
            if isinstance(o, dict):
                for k, v in o.items():
                    if element_names: scan(v, where + "/" + k); continue
                    if k.startswith("$"):
                        if k.split("|")[0] not in vvars: fail("variable Mojang never uses: %s at %s" % (k, where))
                        elif k not in VARIABLES: fail("a variable that is not written down in this checker (VARIABLES): %s at %s" % (k, where))
                    elif k not in known: fail("property Mojang never uses: %r at %s" % (k, where))
                    elif where.endswith("/control_ids"): pass        # (the factory's two forms: main_screen_content is compared as a whole in 2)
                    else:
                        table = "ANIM_WORDS" if "anim_type" in o else "BIND_WORDS" if where.endswith("/bindings") else "WORDS"
                        if k not in {"ANIM_WORDS": ANIM_WORDS, "BIND_WORDS": BIND_WORDS, "WORDS": WORDS}[table]: fail("a property that is not written down in this checker (%s): %r at %s" % (table, k, where))
                    if k == "controls":
                        for c in v: scan(c, where, element_names=True)
                    elif k in ("type", "anchor_from", "anchor_to", "orientation", "binding_type", "renderer", "binding_condition", "anim_type", "easing", "clip_direction") and isinstance(v, str):
                        if v not in strings: fail("%s value Mojang never uses: %r at %s" % (k, v, where))
                    else: scan(v, where + "/" + k)
            elif isinstance(o, list):
                for v in o: scan(v, where)
            elif isinstance(o, str):
                for name in re.findall(r"#[a-z_0-9]+", o):
                    if name not in vnames: fail("binding name Mojang never uses: %s at %s" % (name, where))
                for name in re.findall(r"button\.[a-z_0-9]+", o):
                    if name not in vbuttons: fail("button id Mojang never uses: %s at %s" % (name, where))
        scan({k: v for k, v in doc.items() if k != "namespace"}, "", element_names=True)
    part("1. every word is one Mojang's own files use", words)

    # ---- 2. references, pictures, and the parts taken over from Mojang's form file ----
    own = set(by_name)
    def exists(ref):
        ref = ref.lstrip("@")
        if "." not in ref: return False
        ns, el = ref.split(".", 1)
        return (ns == doc["namespace"] and el in own) or el in vns.get(ns, {})
    def texture_ok(t):
        """a picture of this pack, or one of the two Mojang pictures written down by hand (MOJANG_PICTURES)"""
        return any((("CookingPlus_RP/" + t + ext) in zip_names) for ext in (".png", ".tga", ".jpg")) or t in MOJANG_PICTURES
    def refs():
        for top, tv in doc.items():
            if top == "namespace": continue
            if "anim_type" in tv:
                if "next" in tv and not exists(tv["next"]): fail("animation %s goes on to something that does not exist: %s" % (top, tv["next"]))
                if tv["anim_type"] not in ("alpha", "wait", "clip"): fail("animation %s is of a kind this pack does not use: %s" % (top, tv["anim_type"]))
                if tv["anim_type"] != "wait" and not all(isinstance(tv.get(k), (int, float)) and 0 <= tv[k] <= 1 for k in ("from", "to")): fail("animation %s does not go from a number to a number (0..1)" % top)
                if not isinstance(tv.get("duration"), (int, float)) or tv["duration"] < 0: fail("animation %s has no length" % top)
                continue
            for path, key, el, parent in walk(top, tv):
                if "@" in key and not exists(key.split("@")[1]): fail("builds on something that does not exist: %s" % key)
                for k, v in el.items():
                    if isinstance(v, str) and v.startswith("@") and not exists(v): fail("%s of %s names something that does not exist: %s" % (k, path, v))
                    if isinstance(v, str) and v.startswith("@") and exists(v):       # an animation must be of the kind its property needs
                        kind = (by_name.get(v.lstrip("@").split(".", 1)[1]) or (None, {}))[1].get("anim_type")
                        if k in ("alpha", "clip_ratio") and kind != {"alpha": "alpha", "clip_ratio": "clip"}[k]: fail("%s of %s is run by a %s animation (%s)" % (k, path, kind, v))
                        if k not in ("alpha", "clip_ratio"): fail("%s of %s is an animation; only alpha and clip_ratio are, in this pack" % (k, path))
                    if k.startswith("$") and isinstance(v, str) and re.fullmatch(r"[a-z_0-9]+\.[a-z_0-9]+", v) and not v.startswith(("button.", "textures")):
                        if not exists(v): fail("%s names an element that does not exist: %s" % (k, v))
                for v in (el.get("control_ids") or {}).values():
                    if not exists(v): fail("factory makes something that does not exist: %s" % v)
                if "texture" in el and not texture_ok(el["texture"]): fail("picture not found: %s (%s)" % (el["texture"], path))
                # a rule ("view" binding) reads properties from the element it sits on: each name it uses must be bound
                # right there (the game gives an unbound name the value "" - every state piece would stay hidden)
                bound = set()
                for b in el.get("bindings", []):
                    if b.get("binding_type") != "view":
                        bound.add(b.get("binding_name_override") or b.get("binding_name"))
                for b in el.get("bindings", []):
                    if "source_property_name" in b:
                        try: used = names(parse(b["source_property_name"]))
                        except Exception as e: fail("a rule the game would not read the way it is written, at %s: %s" % (path, e)); continue
                        if "source_control_name" not in b and not used <= bound:
                            fail("%s: its rule reads %s, which is not bound on that element" % (path, sorted(used - bound)))
                for word in ("visible", "enabled"):
                    if el.get(word) is False: fail("%s is written down as %s: false" % (path, word))
        # the two things this file replaces in Mojang's server_form.json must still be what Mojang's file has
        van = vdocs["server_form"]
        v_fac = list(controls_of(van["main_screen_content"]))[0]; o_fac = list(controls_of(doc["main_screen_content"]))[0]
        if v_fac[0] != o_fac[0] or v_fac[1].get("control_ids") != o_fac[1].get("control_ids") or v_fac[1].get("type") != o_fac[1].get("type"):
            fail("main_screen_content no longer matches Mojang's (factory %s %s)" % (v_fac[0], v_fac[1].get("control_ids")))
        v_key = [k for k in van if k.split("@")[0] == "long_form"][0]
        inner = [v for k, v in controls_of(doc["long_form"]) if k == v_key]
        if len(inner) != 1: fail("Minecraft's own form (%s) is not inside our long_form exactly once" % v_key)
        else:
            for k, v in van[v_key].items():
                if inner[0].get(k) != v: fail("Minecraft's own form was changed: %s is %r, Mojang has %r" % (k, inner[0].get(k), v))
            extra = set(inner[0]) - set(van[v_key]) - {"bindings"}
            if extra: fail("Minecraft's own form got extra properties: %s" % sorted(extra))
        if not any(k.split("@")[0] == "third_party_server_screen" for k in van): fail("Mojang's file has no third_party_server_screen any more")
        # nothing else of Mojang's form file may be touched, and nothing may be added around the two forms
        van_names = {k.split("@")[0] for k in van if k != "namespace"}
        for k in sorted(k.split("@")[0] for k in doc if k != "namespace"):
            if k in TOP_MOJANG: continue
            if k in van_names: fail("the file gives its own %r - a name Mojang's form file uses (it would change Mojang's element for every form)" % k)
            elif not k.startswith(OWN_NAMES): fail("a top-level name that is neither Mojang's nor the pack's own (cpui..., cpa_...): %r" % k)
        for k in TOP_MOJANG:
            if k not in doc: fail("the file no longer has %r" % k)
            elif k not in van_names: fail("Mojang's form file no longer has %r" % k)
        if doc.get("main_screen_content") != MAIN_SCREEN: fail("main_screen_content is not the element written down in this checker: %r" % (doc.get("main_screen_content"),))
        lf = doc.get("long_form", {})
        if {k: v for k, v in lf.items() if k != "controls"} != LONG_FORM: fail("long_form itself carries %r, expected %r" % ({k: v for k, v in lf.items() if k != "controls"}, LONG_FORM))
        kids = [k for k, _ in controls_of(lf)]
        if kids != [v_key, "cpui@server_form.cpui_root"]: fail("long_form holds %s, expected Minecraft's own form box and our screens, nothing else" % kids)
        ours = [v for k, v in controls_of(lf) if k == "cpui@server_form.cpui_root"]
        if ours and set(ours[0]) != {"bindings"}: fail("our screens' holder carries more than its title rule: %s" % sorted(ours[0]))
        # the pack's own shared elements, each as a whole
        for k, want in SHARED.items():
            if k not in doc: fail("the file has no %r" % k)
            elif doc[k] != want: fail("%s is not the element written down in this checker (SHARED): %s" % (k.split("@")[0], json.dumps(doc[k], ensure_ascii=False)[:400]))
        for k in sorted(k for k in doc if k.startswith("cpui") and k not in SHARED and k != "cpui_root"):
            fail("an element of the pack that is not written down in this checker (SHARED): %r" % k)
        # the frame: all screens in one panel; each screen = the place its picture is fitted into + the strip of buttons
        root = doc.get("cpui_root", {})
        if {k: v for k, v in root.items() if k != "controls"} != ROOT: fail("cpui_root itself carries %r, expected %r" % ({k: v for k, v in root.items() if k != "controls"}, ROOT))
        if [k for k, _ in controls_of(root)] != [k for k, _ in SCREEN_KEYS]: fail("cpui_root holds %s, expected the seven screens" % [k for k, _ in controls_of(root)])
        def only(el, want, what):
            got = {k: v for k, v in el.items() if k not in ("controls", "bindings")}
            if got != want: fail("%s carries %r, expected %r" % (what, got, want))
        for (skey, scr), (_, mid) in zip(controls_of(root), SCREEN_KEYS):
            only(scr, {"type": "panel", "size": ["100%", "100%"]}, skey)
            if "bindings" not in scr: fail("%s has no title rule" % skey)
            kids = dict(controls_of(scr))
            if list(kids) != ["pic_area", "bar"]: fail("%s holds %s, expected the picture's place and the strip" % (skey, list(kids))); continue
            W, H = picture("textures/ui/cpui/" + EXPECT[mid]["bg"]).size
            area = kids["pic_area"]; only(area, PIC_AREA, skey + "/pic_area")
            fit = dict(controls_of(area))
            if list(fit) != ["pic_fit"] or "bindings" in area: fail("%s/pic_area holds %s" % (skey, list(fit))); continue
            only(fit["pic_fit"], {"type": "panel", "size": ["%.3f%%y" % (100.0 * W / H), "100%"], "max_size": ["100%", "100%"]}, skey + "/pic_fit")
            pics = dict(controls_of(fit["pic_fit"]))
            if list(pics) != ["pic"] or "bindings" in fit["pic_fit"]: fail("%s/pic_fit holds %s" % (skey, list(pics))); continue
            pic = pics["pic"]; only(pic, {"type": "panel", "size": ["100%", "%.3f%%x" % (100.0 * H / W)]}, skey + "/pic")
            if "bindings" in pic: fail("%s/pic has bindings" % skey)
            bar = kids["bar"]; only(bar, STRIP_BAR, skey + "/bar")
            want_bar = []
            for name, w, i in STRIPS[mid]:
                want_bar += [{name + "@server_form.cpui_bar_btn": {"size": [w, 32], "collection_index": i}}, {"g%d" % i: {"type": "panel", "size": [2, 32]}}]
            want_bar.append({"exit@server_form.cpui_bar_exit": {"size": [24, 32]}})
            if bar.get("controls") != want_bar or "bindings" in bar: fail("%s: the strip below the picture is %s, expected %s" % (skey, json.dumps(bar.get("controls"))[:300], json.dumps(want_bar)[:300]))
            # what stands directly on the picture: pictures (looked at in check 5), states, tap spots, the way out
            for k, v in controls_of(pic):
                at = "%s/pic/%s" % (skey, k)
                if "@" in k:
                    if k.split("@")[1] != "server_form.cpui_exit" or set(v) != HOLD_EXIT or v.get("anchor_from") != "top_left" or v.get("anchor_to") != "top_left":
                        fail("%s: not a way out as written down in this checker (%s)" % (at, sorted(v)))
                elif v.get("type") == "image":
                    if "controls" in v: fail("%s: a picture with something inside it" % at)
                elif v.get("type") == "panel":
                    if set(v) != HOLD_STATE or v.get("size") != ["100%", "100%"]: fail("%s: a panel that is not the plain holder of a state (it carries %s)" % (at, sorted(v)))
                    for kk, vv in controls_of(v):
                        if "@" in kk or vv.get("type") != "image" or "controls" in vv: fail("%s/%s: inside a state only plain pictures may stand" % (at, kk))
                elif v.get("type") == "stack_panel":
                    inner = list(controls_of(v))
                    if set(v) != HOLD_SPOT or v.get("orientation") != "horizontal" or v.get("collection_name") != "form_buttons" or v.get("anchor_from") != "top_left" or v.get("anchor_to") != "top_left":
                        fail("%s: not the place of a tap spot as written down in this checker (%s)" % (at, sorted(v)))
                    elif len(inner) != 1 or inner[0][0] not in ("c@server_form.cpui_slot", "c@server_form.cpui_zone", "c@server_form.cpui_part") or set(inner[0][1]) != {"collection_index"} or not isinstance(inner[0][1]["collection_index"], int) or isinstance(inner[0][1]["collection_index"], bool):
                        fail("%s: the place of a tap spot must hold exactly one slot / zone / part with its form button's number, it holds %s" % (at, json.dumps(v.get("controls"))[:200]))
                else: fail("%s: something on the picture that this checker does not know (%s)" % (at, v.get("type")))
        # every list of bindings is one of those written down by hand (BINDINGS), word for word
        allowed = {json.dumps(v, sort_keys=True, ensure_ascii=False): k for k, v in BINDINGS.items()}
        used = {}
        for top, tv in doc.items():
            if top == "namespace" or not isinstance(tv, dict) or "anim_type" in tv: continue
            for path, key, el, parent in walk(top, tv):
                if "bindings" not in el: continue
                text = json.dumps(el["bindings"], sort_keys=True, ensure_ascii=False)
                kind = allowed.get(re.sub(r"(\(not \(\(\('@' \+ #title_text\) - ')[^'@]+('\) = \('@' \+ #title_text\)\)\))", r"\1FLAG\2", text))
                if kind is None: fail("bindings that are not written down in this checker (BINDINGS), at %s: %s" % (path, text[:300])); continue
                used[kind] = used.get(kind, 0) + 1
                if kind in ("Minecraft's own form", "our screens") and path != {"Minecraft's own form": "/long_form/long_form", "our screens": "/long_form/cpui"}[kind]:
                    fail("the rule of %s sits on %s" % (kind, path))
        for kind in BINDINGS:
            if kind not in used: fail("no element has the bindings of %s" % kind)
    part("2. everything it builds on exists; Minecraft's own form is still Mojang's", refs)

    # ---- 3 + 4. buttons and layout ----
    L = Layout(doc)
    sizes = [(320, 200), (376, 250), (427, 240), (480, 270), (512, 384), (568, 320), (640, 360), (683, 384), (854, 480)]
    root_el = L.resolve("cpui@server_form.cpui_root", {})[0]
    panels = {}                                                  # machine id -> (key, element) of its screen panel
    def which():
        for key, scr in controls_of(root_el):
            rules = [parse(b["source_property_name"]) for b in scr.get("bindings", []) if b.get("target_property_name") == "#visible"]
            mine = [m for m, s in screens.items() if rules and all(value(r, {"#title_text": title_of(s, [])}) for r in rules)]
            if len(mine) != 1: fail("screen %s is not shown for exactly one machine (%s)" % (key, mine)); continue
            panels[mine[0]] = (key, scr)
        for m, e in EXPECT.items():
            if m not in screens: fail("the script has no painted screen for " + m); continue
            s = screens[m]
            if m not in panels: fail("no screen panel for " + m)
            if s["mark"] != S + "c" + S + "p" + S + "u" + S + "i" + S + str(e["n"]) + S + "r": fail("%s: the title marker is %r" % (m, s["mark"]))
            if s["name"].replace(S + "r", "") != e["name"] or e["name"] in s["name"]: fail("%s: the name part of the title is %r" % (m, s["name"]))
            if s["x0"] + len(s["extras"]) != e["buttons"]: fail("%s: the script sends %d buttons, expected %d" % (m, s["x0"] + len(s["extras"]), e["buttons"]))
        if set(screens) != set(EXPECT): fail("painted screens in the script: %s, expected %s" % (sorted(screens), sorted(EXPECT)))
        for m, want in TABLE.items():                                # the rest of the script's table, word for word
            got = {k: v for k, v in (screens.get(m) or {}).items() if k != "live"}
            if got != want: fail("%s: the script's table says %s, expected %s" % (m, json.dumps(got), json.dumps(want)))
        head = script.split("\n")[1:4]
        if head != TABLE_HEAD: fail("the script's table starts with %r, expected %r" % (head, TABLE_HEAD))
        for m, want in LIVE.items():                                 # what the script counts with = what this checker counts with
            got = json.loads(json.dumps((screens.get(m) or {}).get("live")))
            for mv in ((got or {}).get("moves") or {}).values():      # (the order of the pairs says nothing)
                if isinstance(mv.get("pairs"), list): mv["pairs"] = sorted(mv["pairs"])
            if got != want: fail("%s: the script's table of the live parts is %s, expected %s" % (m, got, want))
        for m in set(screens) - set(LIVE):
            if screens[m].get("live"): fail("%s: the script has live parts the checker does not know: %s" % (m, screens[m]["live"]))
    part("3a. seven screens, each shown for its own title marker", which)

    def is_button(b): return (b["base"] or "") in ("common.button", "common_buttons.light_text_button")
    drawn = [0]
    def layout():
        small = {}
        for sw, sh in sizes:
            L.out = []
            msc = doc["main_screen_content"]; fac = list(controls_of(msc))[0][1]
            w0, h0 = box_size(msc, sw, sh); w1, h1 = box_size(fac, w0, h0)
            L.place("long_form", doc["long_form"], (sw - w1) / 2, (sh - h1) / 2, w1, h1, {"path": ""})
            for mid, (scr_key, _) in panels.items():
                e, s = EXPECT[mid], screens[mid]
                boxes = [b for b in L.out if b["path"].startswith("/long_form/cpui/" + scr_key + "/")]
                pic = [b for b in boxes if b["path"].endswith("/pic")][0]; art = [b for b in boxes if b["path"].endswith("/art")][0]
                bar = [b for b in boxes if b["path"].endswith("/bar")][0]
                buttons = [b for b in boxes if is_button(b)]
                tex_size = picture("textures/ui/cpui/" + e["bg"]).size
                taps = [b for b in buttons if b["el"].get("$pressed_button_name") == "button.form_button_click"]
                exits = [b for b in buttons if b["el"].get("$pressed_button_name") == "button.menu_exit"]
                for b in buttons:
                    tag = "%s %dx%d %s" % (scr_key, sw, sh, b["path"].split(scr_key)[1])
                    if b not in taps and b not in exits: fail("a button that neither presses a form button nor closes: " + tag)
                    if b["w"] < 6 or b["h"] < 6: fail("tap spot smaller than 6 pixels (%.1f x %.1f): %s" % (b["w"], b["h"], tag))
                    elif min(b["w"], b["h"]) < 10: small[tag.split(" ", 2)[0] + " " + tag.split(" ", 2)[2]] = min(small.get(tag.split(" ", 2)[0] + " " + tag.split(" ", 2)[2], 99), min(b["w"], b["h"]))
                    if b["x"] < -0.5 or b["y"] < -0.5 or b["x"] + b["w"] > sw + 0.5 or b["y"] + b["h"] > sh + 0.5:
                        fail("off the screen: %s at %.1f,%.1f %.1fx%.1f" % (tag, b["x"], b["y"], b["w"], b["h"]))
                    if any(names(parse(w)) == {"#title_text"} for w in b["when"][2:]): fail("a tap spot that comes and goes with the machine's state: " + tag)
                    if (sw, sh) != sizes[0]: continue                # the rest does not depend on the screen size
                    for ctl in ("default_control", "hover_control", "pressed_control"):
                        if b["base"] == "common.button" and b["el"].get(ctl) not in [k.split("@")[0] for k, _ in controls_of(b["el"])]: fail("button without its %s: %s" % (ctl, tag))
                for b in taps:
                    tag = "%s %s" % (scr_key, b["path"].split(scr_key)[1])
                    if (sw, sh) != sizes[0]: continue
                    if b["index"] is None: fail("a form-button spot without a button number: " + tag); continue
                    if b["index_in"] not in ("stack_panel", "collection_panel", "grid") or b["index_of"] != "form_buttons":
                        fail("button number set outside a panel that holds the form's buttons (%s / %s): %s" % (b["index_in"], b["index_of"], tag))
                    if not (0 <= b["index"] < e["buttons"]): fail("button number %s is not one the script sends (0..%d): %s" % (b["index"], e["buttons"] - 1, tag))
                    if {"binding_type": "collection_details", "binding_collection_name": "form_buttons", "binding_condition": "always"} not in b["el"].get("bindings", []):
                        fail("a form-button spot without the collection_details binding (its press would not say which button): " + tag)
                for i, a in enumerate(buttons):
                    for b in buttons[i + 1:]:
                        if min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"]) > 0.5 and min(a["y"] + a["h"], b["y"] + b["h"]) - max(a["y"], b["y"]) > 0.5:
                            fail("two tap spots overlap on %s at %dx%d: %s and %s" % (scr_key, sw, sh, a["path"].split(scr_key)[1], b["path"].split(scr_key)[1]))
                on_pic = {b["index"] for b in taps if b["path"].startswith(pic["path"] + "/")}
                on_bar = {b["index"] for b in taps if b["path"].startswith(bar["path"] + "/")}
                if (sw, sh) == sizes[0]:
                    if on_pic != e["pic"]: fail("%s: the picture has tap spots for buttons %s, expected %s" % (scr_key, sorted(on_pic), sorted(e["pic"])))
                    if on_bar != e["strip"]: fail("%s: the strip has buttons %s, expected %s" % (scr_key, sorted(on_bar), sorted(e["strip"])))
                    if not [b for b in exits if b["path"].startswith(bar["path"] + "/")]: fail("%s: no X in the strip" % scr_key)
                    in_bar = sorted([b for b in buttons if b["path"].startswith(bar["path"] + "/")], key=lambda b: b["x"])
                    order = [b["index"] if b in taps else "X" for b in in_bar]
                    if order != STRIP[mid]: fail("%s: the strip reads %s from left to right, expected %s" % (scr_key, order, STRIP[mid]))
                    for (qx, qy), want, what in PROBES[mid]:           # the painted thing at this pixel -> this form button
                        ux, uy = pic["x"] + qx * pic["w"] / float(tex_size[0]), pic["y"] + qy * pic["h"] / float(tex_size[1])
                        hit = [b for b in taps + exits if b["path"].startswith(pic["path"] + "/") and b["x"] <= ux < b["x"] + b["w"] and b["y"] <= uy < b["y"] + b["h"]]
                        got = [b["index"] if b in taps else "X" for b in hit]
                        if got != [want]: fail("%s: a tap on %s (pixel %d,%d) presses %s, expected button %d" % (scr_key, what, qx, qy, got or "nothing", want))
                    if art["el"]["texture"] != "textures/ui/cpui/" + e["bg"]: fail("%s shows the picture %s, expected %s" % (scr_key, art["el"]["texture"], e["bg"]))
                    # icons: an image bound to a form button's picture must sit in a holder with a button number
                    icons = [b for b in boxes if any(x.get("binding_name") == "#form_button_texture" for x in b["el"].get("bindings", []))]
                    for b in icons:
                        if b["index"] is None or b["index_of"] != "form_buttons" or not (0 <= b["index"] < e["buttons"]): fail("%s: a button picture without a valid button number: %s" % (scr_key, b["path"]))
                    if len({(b["index"]) for b in icons}) != e["pictures"]: fail("%s: %d buttons can show a picture, expected %d" % (scr_key, len({b["index"] for b in icons}), e["pictures"]))
                    if {b["index"] for b in icons} != PICTURED[mid]: fail("%s: the buttons that can show a picture are %s, expected %s" % (scr_key, sorted(b["index"] for b in icons), sorted(PICTURED[mid])))
                    if len(icons) != len(PICTURED[mid]): fail("%s: %d pictures for %d buttons (two pictures of one button would lie over each other)" % (scr_key, len(icons), len(PICTURED[mid])))
                    for b in icons:
                        if b["el"].get("alpha") is not None or "clip_ratio" in b["el"]: fail("%s: a button's picture that is see-through or cut by itself: %s" % (scr_key, b["path"]))
                tex = picture(art["el"]["texture"])
                if abs(pic["w"] / pic["h"] - tex.size[0] / tex.size[1]) > 0.01: fail("%s: picture would be stretched at %dx%d" % (scr_key, sw, sh))
                if max(abs(art[c] - pic[c]) for c in "xywh") > 0.5: fail("%s: his picture does not fill the place its pieces and tap spots are laid out on, at %dx%d (%s, the place is %s)" % (scr_key, sw, sh, [round(art[c], 1) for c in "xywh"], [round(pic[c], 1) for c in "xywh"]))
                for b in boxes:
                    if b["path"].startswith(pic["path"] + "/") and (b["x"] < pic["x"] - 0.5 or b["y"] < pic["y"] - 0.5 or b["x"] + b["w"] > pic["x"] + pic["w"] + 0.5 or b["y"] + b["h"] > pic["y"] + pic["h"] + 0.5):
                        if b["el"].get("type") != "custom": fail("%s: %s sticks out of the picture at %dx%d" % (scr_key, b["path"].split(scr_key)[1], sw, sh))
                kids = [b for b in boxes if b["path"].startswith(bar["path"] + "/") and b["path"].count("/") == bar["path"].count("/") + 1]
                if abs(sum(k["w"] for k in kids) - bar["w"]) > 0.5: fail("%s: the strip's buttons add up to %.1f, the strip is %.1f" % (scr_key, sum(k["w"] for k in kids), bar["w"]))
                if bar["x"] < -0.5 or bar["x"] + bar["w"] > sw + 0.5 or bar["y"] + bar["h"] > sh + 0.5: fail("%s: the strip leaves the screen at %dx%d" % (scr_key, sw, sh))
                if pic["y"] + pic["h"] > bar["y"] + 0.5: fail("%s: picture and strip overlap at %dx%d" % (scr_key, sw, sh))
                info = [k for k in kids if k["index"] == 1]
                if (sw, sh) == sizes[0] and (len(info) != 1 or abs(info[0]["w"] - 8 - s["infoW"]) > 0.5): fail("%s: the info button is %s wide, the script fits its text into %s" % (scr_key, [k["w"] for k in info], s["infoW"]))
                if png: draw(png, scr_key, sw, sh, tex, pic, taps + exits, kids, s); drawn[0] += 1
        for tag, v in sorted(small.items()): notes.append("small tap spot (%.1f points on the smallest screen side): %s" % (v, tag))
        return "%d screens x %d screen sizes%s" % (len(panels), len(sizes), (", drew %d pictures into %s" % (drawn[0], png)) if png else "")
    part("3b/4. tap spots are real form buttons with the right numbers; nothing leaves the screen or overlaps", layout)

    # ---- 5. the live parts: which pieces show for which title ----
    native = {}                                                  # machine -> boxes of its picture laid out 1:1 on Cam's picture
    def flag_of(rule):
        m = re.fullmatch(r"\(not \(\(\('@' \+ #title_text\) - '([^'@]+)'\) = \('@' \+ #title_text\)\)\)", rule)
        return m.group(1) if m else None
    def lay_native(mid):
        if mid not in native:
            scr_key, scr = panels[mid]
            tex = picture("textures/ui/cpui/" + EXPECT[mid]["bg"]); W, H = tex.size
            pic_el = dict(dict(controls_of(dict(controls_of(dict(controls_of(scr))["pic_area"]))["pic_fit"]))["pic"])
            L.out = []
            for k, v in controls_of(pic_el): L.place(k, v, 0, 0, W, H, {"path": "/pic"})
            boxes = list(L.out)
            for b in boxes:                                      # the title rules a box hangs on (its own and those of the panels around it)
                b["rules"] = [w for w in b["when"] if names(parse(w)) == {"#title_text"}]
                b["flags"] = [flag_of(w) for w in b["rules"]]
            native[mid] = (tex, boxes)
        return native[mid]
    # A rule of the one shape this file uses, (not ((('@' + #title_text) - 'FLAG') = ('@' + #title_text))), is true
    # exactly when the title holds FLAG. visible() uses that; visible_slow() works the rule out word for word, the way
    # the game does (check 5 compares the two).
    def visible(b, title): return all(f is not None and f in title for f in b["flags"])
    def is_icon(b): return any(x.get("binding_name") == "#form_button_texture" for x in b["el"].get("bindings", []))
    def spot_of(boxes):
        """for a box: the tap spot (button) it belongs to, or None"""
        spots = [b["path"] for b in boxes if is_button(b)]
        return lambda b: next((p for p in spots if b["path"] == p or b["path"].startswith(p + "/")), None)
    together = {}                                                # machine -> the sets of 1 and 2 flags that some title holds at once
    def visible_slow(b, title): return all(value(parse(w), {"#title_text": title}) for w in b["rules"])
    def state_flag(b):
        """the flag of a state piece: a direct child of the picture that comes and goes with the title"""
        return b["flags"][0] if b["path"].count("/") == 2 and len(b["flags"]) == 1 else None
    def pieces_of(boxes, b):
        """the pictures a state draws: itself if it is a picture, else the pictures in its panel"""
        return [b] if "texture" in b["el"] else [x for x in boxes if x["path"].startswith(b["path"] + "/") and "texture" in x["el"]]
    def states_of(mid):
        tex, boxes = lay_native(mid); out = {}
        for b in boxes:
            if state_flag(b): out.setdefault(state_flag(b), []).extend(pieces_of(boxes, b))
        return out
    def anim_of(ref): return by_name[ref.lstrip("@").split(".", 1)[1]][1]
    def how(b):
        """how a piece is there (see want_pieces), read from the file"""
        e = b["el"]; al = e.get("alpha")
        if "clip_ratio" in e or "clip_direction" in e:
            if not isinstance(e.get("clip_ratio"), str) or e.get("clip_direction") not in ("left", "right", "up", "down") or al is not None: return "?"
            a = anim_of(e["clip_ratio"])
            return "bar" if (a["from"] > 0 and a["to"] == 0) else "glide" if (a["from"] == 0 and a["to"] == 1) else "?"
        if al is None: return "still"
        if not isinstance(al, str): return "ghost" if abs(al - (1 - GHOST)) < 1e-9 else "?"
        ends = (round(alpha_at(by_name, al, 0.0), 6), round(alpha_at(by_name, al, 1e6), 6))
        return {(0.0, 1.0): "late", (round(1 - GHOST, 6), 0.0): "lift", (1.0, 0.0): "fade"}.get(ends, "?")
    def name_of(b): return b["el"]["texture"].rsplit("/", 1)[1]
    def frame(mid, title, t, dish=None):
        """the machine's picture as the file draws it for a title, t seconds after the pieces were made (1:1 on Cam's
        picture). dish: a picture to put into the result slot (the form button's item - the checker has none of its own)."""
        tex, boxes = lay_native(mid)
        im = tex.copy()
        todo = [b for b in boxes if b["el"].get("texture", "").startswith("textures/ui/cpui/") and not b["el"]["texture"].endswith("_bg") and visible(b, title)]
        if dish is not None:
            todo += [dict(b, dish=True) for b in boxes if b["index"] == 4 and any(x.get("binding_name") == "#form_button_texture" for x in b["el"].get("bindings", []))]
        for b in sorted(todo, key=lambda b: (b["layer"], b["order"])):
            x, y = int(round(b["x"])), int(round(b["y"]))
            if b.get("dish"):
                im.alpha_composite(dish.resize((int(round(b["w"])), int(round(b["h"]))), Image.NEAREST), (x, y)); continue
            a = alpha_at(by_name, b["el"].get("alpha"), t)
            if a <= 0: continue
            p = picture(b["el"]["texture"])
            if "clip_direction" in b["el"]:                      # clip_ratio = the part that is cut away; clip_direction = the side that stays
                r = clip_at(by_name, b["el"].get("clip_ratio", 0.0), t); w, h = p.size; d = b["el"]["clip_direction"]
                if r >= 1: continue
                box = {"left": (0, 0, w * (1 - r), h), "right": (w * r, 0, w, h), "up": (0, 0, w, h * (1 - r)), "down": (0, h * r, w, h)}[d]
                box = tuple(int(round(v)) for v in box)
                if box[2] <= box[0] or box[3] <= box[1]: continue
                p = p.crop(box); x += box[0]; y += box[1]
            if a < 1: p = p.copy(); p.putalpha(int(round(255 * a)))
            im.alpha_composite(p, (x, y))
        return im
    def apart(a, b, box=None):
        """how different two pictures are: the sum of all colour differences (0 = the same picture)"""
        d = ImageChops.difference(a.convert("RGB"), b.convert("RGB"))
        if box: d = d.crop(box)
        return sum(ImageStat.Stat(d).sum)
    T = lambda mid, hold: title_of(screens[mid], flags_for(mid, hold, F))

    def live():
        holder = dict(controls_of(doc["long_form"]))
        van = [v for k, v in holder.items() if k.split("@")[0] == "long_form"][0]; ours = [v for k, v in holder.items() if k.split("@")[0] == "cpui"][0]
        show = lambda el, t: all(value(parse(b["source_property_name"]), {"#title_text": t}) for b in el.get("bindings", []) if b.get("target_property_name") == "#visible")
        def shows(el, t):                                        # ... or what went wrong, in words
            try: return show(el, t)
            except Odd as e: return "? (%s)" % e
        ways = lambda t: ("text", "empty", "zero") if t.startswith("#") else ("text",)      # (see NAME_GLUE)
        for t in OTHER_TITLES:
            for NAME_GLUE[0] in ways(t):
                if shows(van, t) is not True or shows(ours, t) is not False: fail("for the ordinary title %r Minecraft's own form shows: %s, our screens show: %s" % (t, shows(van, t), shows(ours, t)))
        NAME_GLUE[0] = "text"
        # every rule of the file gives a plain yes or no for every such title too (no "Invalid expression" in the game's log)
        every = sorted({b["source_property_name"] for _, _, el, _ in walk("long_form", doc["long_form"]) for b in el.get("bindings", []) if "source_property_name" in b} |
                       {b["source_property_name"] for k in doc if k != "namespace" for _, _, el, _ in walk(k, doc[k]) for b in el.get("bindings", []) if "source_property_name" in b})
        title_rules = [r for r in every if r.startswith("(") and "#title_text" in names(parse(r))]
        odd = 0
        for r in title_rules:
            if "#title_text" in r.replace("('@' + #title_text)", ""): fail("a rule that reads the bare title (it must ask ('@' + #title_text)): %s" % r); continue
            for t in OTHER_TITLES:
                for NAME_GLUE[0] in ways(t):
                    try: value(parse(r), {"#title_text": t})
                    except Odd as e:
                        odd += 1
                        if odd <= 5: fail("for the ordinary title %r the rule %s is %s" % (t, r, e))
        NAME_GLUE[0] = "text"
        total = slow = 0
        for mid, (scr_key, scr) in panels.items():
            tex, boxes = lay_native(mid)
            # his picture itself: exactly the element written down (ART), filling the place, under everything else
            art = [b for b in boxes if b["path"] == "/pic/art"]
            if len(art) != 1 or art[0]["el"] != ART(EXPECT[mid]["bg"]): fail("%s: his picture itself is not the plain element written down in this checker: %s" % (scr_key, [b["el"] for b in art]))
            elif max(abs(art[0]["x"]), abs(art[0]["y"]), abs(art[0]["w"] - tex.size[0]), abs(art[0]["h"] - tex.size[1])) > 0.5: fail("%s: his picture does not fill its place (%s)" % (scr_key, [round(art[0][c], 1) for c in "xywh"]))
            spot = spot_of(boxes)
            for b in boxes:                                          # everything that DRAWS on the picture is one of four things
                e = b["el"]
                if b["path"] == "/pic/art" or not ("texture" in e or e.get("type") in ("image", "custom") or is_icon(b)): continue
                if art and b["layer"] <= art[0]["layer"]: fail("%s: %s lies under his picture (layer %s, the picture is on %s) - it would never be seen" % (scr_key, b["path"], b["layer"], art[0]["layer"]))
                if spot(b) is not None:                              # 1. the look of a tap spot: Mojang's own highlight, a hover text
                    if "texture" in e and e["texture"] not in MOJANG_PICTURES: fail("%s: a picture inside a tap spot that is not Mojang's highlight: %s (%s)" % (scr_key, b["path"], e["texture"]))
                elif is_icon(b):                                     # 2. the picture of a form button's item (counted in 3b)
                    if "texture" in e: fail("%s: a form button's picture with a picture of its own: %s" % (scr_key, b["path"]))
                else:                                                # 3. a piece of the pack that hangs on exactly one title flag
                    t = e.get("texture", "")
                    if e.get("type") != "image" or not t.startswith("textures/ui/cpui/") or t.endswith("_bg"): fail("%s: something drawn on his picture that is no piece of this pack: %s (%s %s)" % (scr_key, b["path"], e.get("type"), t))
                    elif len(b["flags"]) != 1 or b["flags"][0] is None: fail("%s: a piece that does not hang on exactly one title flag (it would be there for every title): %s" % (scr_key, b["path"]))
                    if set(e) - PIECE_WORDS: fail("%s: a piece with a property pieces do not have here: %s %s" % (scr_key, b["path"], sorted(set(e) - PIECE_WORDS)))
            # with no flag in the title nothing may lie over his picture: what the file draws then is his picture, untouched
            if apart(frame(mid, screens[mid]["mark"] + screens[mid]["name"], 0.0), tex) != 0: fail("%s: for a title without any flag the picture is not his own, untouched picture" % scr_key)
            for b in boxes:
                if None in b["flags"]: fail("%s: a piece with a title rule of another shape: %s %s" % (scr_key, b["path"], b["rules"]))
                if len(b["flags"]) > 1: fail("%s: a state inside a state: %s" % (scr_key, b["path"]))
                if b["flags"] and b["path"].count("/") == 2 and not pieces_of(boxes, b): fail("%s: a state that draws nothing: %s" % (scr_key, b["path"]))
            flags = states_of(mid)
            for f, ps in sorted(flags.items()):                      # every flag draws exactly what is written down by hand
                want = want_pieces(mid, f.replace(S, ""))
                got = sorted((name_of(p), how(p)) for p in ps)
                if want is None: fail("%s: pieces for a flag the checker does not know: %s %s" % (mid, f.replace(S, ""), got)); continue
                if ("clock", "clock") in want:
                    digits = [g for g in got if re.fullmatch(r"microwave_d[34]_\d", g[0])]
                    if not digits or any(h not in ("still", "late") for _, h in digits): fail("%s, flag %s: the running clock's digits are %s" % (mid, f.replace(S, ""), digits))
                    got = [g for g in got if g not in digits]; want = [w for w in want if w[0] != "clock"]
                if got != sorted(want): fail("%s, flag %s: draws %s, expected %s" % (mid, f.replace(S, ""), got, sorted(want)))
            seen, all_flags = set(), sorted(flags)
            state_boxes = [b for b in boxes if state_flag(b)]
            for title, hold in machine_titles(mid, screens[mid], F):
                total += 1
                if "moves" not in hold or total % 11 == 0:           # worked out word for word (all titles without a move, a part of the others)
                    slow += 1
                    if show(van, title) or not show(ours, title): fail("%s: for its title %r Minecraft's own form shows: %s, our screens show: %s" % (mid, title, show(van, title), show(ours, title)))
                    for other, (ok, oscr) in panels.items():
                        if show(oscr, title) != (other == mid): fail("the title of %s (%r) %s the screen of %s" % (mid, title, "does not show" if other == mid else "also shows", other))
                    if total % 5 == 0 or "moves" in hold:
                        for b in state_boxes:
                            if visible(b, title) != visible_slow(b, title): fail("%s: the checker's two ways to read the rule of %s disagree for %r" % (mid, b["path"], title)); break
                elif screens[mid]["mark"] not in title: fail("%s: a title without its marker: %r" % (mid, title))
                got = {f for f in all_flags if f in title}; want = expected_flags(mid, hold, F)
                seen |= got
                tog = together.setdefault(mid, set())
                key = frozenset(got)
                if key not in tog:                                   # (remembered for check 5b)
                    tog.add(key)
                    for x in got: tog.add(frozenset((x,)))
                    for x, y in itertools.combinations(sorted(got), 2): tog.add(frozenset((x, y)))
                if got != want: fail("%s holding %s: the picture shows the pieces of %s, expected %s" % (mid, hold, sorted(x.replace(S, "") for x in got), sorted(x.replace(S, "") for x in want)))
            never = set(all_flags) - seen
            if never: fail("%s: pieces that no title ever shows: %s" % (mid, sorted(x.replace(S, "") for x in never)))
            # the result slot: one picture of the dish (form button 4), and over it nothing but the veil
            if mid in RESULT_AT:
                qx, qy = RESULT_AT[mid]
                over = [b for b in boxes if b["el"].get("texture", "").startswith("textures/ui/cpui/") and not b["el"]["texture"].endswith("_bg") and b["x"] <= qx < b["x"] + b["w"] and b["y"] <= qy < b["y"] + b["h"]]
                dish = [b for b in boxes if any(x.get("binding_name") == "#form_button_texture" for x in b["el"].get("bindings", [])) and b["x"] <= qx < b["x"] + b["w"] and b["y"] <= qy < b["y"] + b["h"]]
                taps = [b for b in boxes if is_button(b) and b["x"] <= qx < b["x"] + b["w"] and b["y"] <= qy < b["y"] + b["h"]]
                if len(dish) != 1 or dish[0]["index"] != 4: fail("%s: the result slot shows %d pictures of button %s, expected one of button 4" % (mid, len(dish), [b["index"] for b in dish]))
                if {name_of(b) for b in over} != {mid[3:] + "_veil"}: fail("%s: over the result slot lie %s, expected only the veil" % (mid, sorted({name_of(b) for b in over})))
                for b in over:
                    if dish and not (dish[0]["layer"] < b["layer"]): fail("%s: the veil %s is under the dish" % (mid, b["path"]))
                    if taps and not all(b["layer"] < t["layer"] for t in taps): fail("%s: the veil %s is over the slot's tap button" % (mid, b["path"]))
                    if (round(b["x"]), round(b["y"]), round(b["w"]), round(b["h"])) != (round(taps[0]["x"]), round(taps[0]["y"]), round(taps[0]["w"]), round(taps[0]["h"])) if taps else True:
                        fail("%s: the veil %s does not lie exactly on the result slot" % (mid, b["path"]))
        return "%d titles (%d of them worked out word for word)" % (total, slow)
    part("5. for every title the script can send, exactly the right pieces show", live)

    # ---- 5b. no two pieces that show together lie on the same layer over each other ----
    # (The game draws pictures of one layer in an order nobody promises: batches per picture. This checker's own
    # drawing takes "later in the file = on top" there, so a tie would be drawn right here and maybe wrong in the game.)
    def ties():
        n = 0
        for mid in panels:
            tex, boxes = lay_native(mid)
            spot = spot_of(boxes); tog = together.get(mid, set())
            by_layer = {}
            for b in boxes:
                if b["path"] != "/pic/art" and ("texture" in b["el"] or is_icon(b)): by_layer.setdefault(b["layer"], []).append(b)
            for layer, bs in sorted(by_layer.items()):
                for a, b in itertools.combinations(bs, 2):
                    if min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"]) <= 0.01 or min(a["y"] + a["h"], b["y"] + b["h"]) - max(a["y"], b["y"]) <= 0.01: continue
                    if spot(a) is not None and spot(a) == spot(b): continue      # the looks of ONE tap spot (resting / hover / pressed): one at a time
                    need = set(a["flags"]) | set(b["flags"])
                    if None in need: continue                        # (a rule of another shape: reported in check 5)
                    n += 1
                    if all(frozenset((x,)) in tog for x in need) and all(frozenset(p) in tog for p in itertools.combinations(sorted(need), 2)):
                        fail("%s: %s and %s lie over each other on the same layer (%s) and can show together (flags %s)" % (mid, a["path"], b["path"], layer, sorted(x.replace(S, "") for x in need)))
        return "%d pairs of pieces share a layer and a place; none of them can show together" % n
    part("5b. pieces that show together never share a layer and a place", ties)

    # ---- 6. the clockwork: the picture over time ----
    def top_piece(pieces, t):
        """the picture name of the top-most piece that is showing at t (None = Cam's picture itself)"""
        vis = [b for b in pieces if alpha_at(by_name, b["el"].get("alpha"), t) >= 0.5]
        return max(vis, key=lambda b: (b["layer"], b["order"]))["el"]["texture"].rsplit("/", 1)[1] if vis else None
    def clockwork():
        n = 0
        # An animation counts from the moment its piece is made. With disable_anim_fast_forward it counts from the first
        # drawn frame instead (later). So: never on a piece that tells the time; always on a move after a press.
        animated = in_pics = 0
        for key, el in doc.items():
            if not isinstance(el, dict) or "anim_type" in el: continue
            for path, k, e, parent in walk(key, el):
                if not isinstance(e, dict): continue
                moving = [p for p in ("alpha", "clip_ratio") if isinstance(e.get(p), str)]
                animated += bool(moving)
                if len(moving) > 1: fail("%s: two animations on one piece" % path)
                if moving and e.get("type") != "image": fail("%s: an animation on a %s (Mojang's own are on images)" % (path, e.get("type")))
                if not moving and "disable_anim_fast_forward" in e: fail("%s: disable_anim_fast_forward on a piece without an animation" % path)
                if "clip_direction" in e and (e.get("clip_pixelperfect") is not False or e.get("keep_ratio") is not False): fail("%s: a cut picture without clip_pixelperfect false / keep_ratio false (it would move in steps, or not fill its place)" % path)
        for mid in panels:
            tex, boxes = lay_native(mid)
            for b in boxes:
                e = b["el"]
                if not any(isinstance(e.get(p), str) for p in ("alpha", "clip_ratio")): continue
                in_pics += 1
                move = any((f or "").startswith((S + F["move"], S + F["msg"] + S)) for f in b["flags"]) and mid != "cp:teapot" or any((f or "").startswith(S + F["move"]) for f in b["flags"])    # (a message is shown like a move: from the first drawn frame on)
                if move and e.get("disable_anim_fast_forward") is not True: fail("%s: %s is a move after a press, but it may be half over before the first frame (no disable_anim_fast_forward)" % (mid, b["path"]))
                if not move and "disable_anim_fast_forward" in e: fail("%s: %s tells the time, but counts from the first drawn frame (disable_anim_fast_forward): it would be late" % (mid, b["path"]))
        if animated != in_pics: fail("%d animated pieces in the file, but %d in the seven machine pictures" % (animated, in_pics))
        if not animated: fail("no timed piece found at all")
        behind = 0.0
        for mid in ("cp:teapot", "cp:microwave", "cp:water_filter"):
            tex, boxes = lay_native(mid); states = states_of(mid)
            dark = [b for b in boxes if b["el"].get("texture", "").endswith("microwave_dark")]
            for title, hold in machine_titles(mid, screens[mid], F, moves="none"):
                if hold.get("run") != 1: continue
                k = hold["step"]
                fl = [f for f in expected_flags(mid, hold, F) if f.startswith(S + F["step"])][0]
                mine = states.get(fl, [])
                if mid == "cp:teapot": total, steps = TEA_SECS[hold["tier"]], TEA_STEPS
                elif mid == "cp:water_filter": total, steps = WF_SECS, WF_STEPS
                else: total, steps = float(MW_SECS), MW_SECS
                start = k * total / steps                            # the earliest the machine can be when this title is sent
                left = total - start
                veils = [b for b in mine if how(b) == "lift"]
                words = [b for b in mine if name_of(b) == "water_filter_notext"]      # the cover of "Filtering..."
                if mid != "cp:water_filter":                         # the dish: a ghost while it runs, solid once it is done
                    if len(veils) != 1: fail("%s %s: %d veils over the dish in the running state" % (mid, hold, len(veils))); continue
                    al = lambda t: alpha_at(by_name, veils[0]["el"]["alpha"], t)
                    a0, a1, a2 = al(0.0), al(max(0.0, left - 0.002)), al(left + 0.21)
                    if abs(a0 - (1 - GHOST)) > 1e-6 or abs(a1 - (1 - GHOST)) > 1e-6 or a2 > 1e-6: fail("%s %s: the veil over the dish is at %.2f / %.2f while it runs and %.2f when done" % (mid, hold, a0, a1, a2))
                    if words: fail("%s %s: a Water Filter piece on another screen" % (mid, hold))
                else:                                                # "Filtering..." stays while it filters and goes when the bar is full
                    if veils: fail("%s %s: a veil on a screen without a result slot" % (mid, hold))
                    if len(words) != 1 or how(words[0]) != "late": fail("%s %s: %d covers for the word Filtering..." % (mid, hold, len(words))); continue
                    al = lambda t: alpha_at(by_name, words[0]["el"].get("alpha"), t)
                    if al(0) != 0 or al(max(0.0, left - 0.002)) != 0 or al(left + LAG) < 0.99: fail("%s %s: the word Filtering... is covered at %.2f / %.2f while it filters and %.2f when done" % (mid, hold, al(0), al(max(0.0, left - 0.002)), al(left + LAG)))
                rest = [b for b in mine if b not in veils and b not in words]
                if mid != "cp:microwave":                            # the bar: uncovered from the left, evenly, exactly as far as the machine is
                    if len(rest) != 1 or how(rest[0]) != "bar": fail("%s %s: the running state draws %s, expected one bar" % (mid, hold, [(name_of(b), how(b)) for b in rest])); continue
                    e = rest[0]["el"]; a = anim_of(e["clip_ratio"])
                    if e["clip_direction"] != "left": fail("%s %s: the bar keeps its %s side (it must fill from the left)" % (mid, hold, e["clip_direction"]))
                    if a.get("easing") not in (None, "linear"): fail("%s %s: the bar does not move evenly (%s)" % (mid, hold, a.get("easing")))
                    t = 0.0
                    while t <= left + 1.0:
                        n += 1
                        got, now = 1 - clip_at(by_name, e["clip_ratio"], t), min(1.0, (start + t) / total)
                        if got > now + 1e-9: fail("%s %s, %.2f s after the screen opened: the bar is at %.4f, the machine only at %.4f" % (mid, hold, t, got, now)); break
                        if got < now - 0.002: fail("%s %s, %.2f s after the screen opened: the bar is at %.4f, the machine already at %.4f" % (mid, hold, t, got, now)); break
                        t += 0.02
                    behind = max(behind, total / steps)              # (the title says the step the run is IN: up to one step behind)
                    continue
                d3 = [b for b in rest if re.search(r"/microwave_d3_\d$", b["el"]["texture"])]; d4 = [b for b in rest if re.search(r"/microwave_d4_\d$", b["el"]["texture"])]
                if len(d3) + len(d4) != len(rest): fail("%s %s: a piece in the running state that is no clock digit" % (mid, hold))
                for b in d3 + d4:                                    # each digit must sit on its own digit place
                    place = 2 if b in d3 else 3
                    if (round(b["x"]), round(b["y"]), round(b["w"]), round(b["h"])) != DIGIT_AT[place] + DIGIT_SIZE: fail("%s %s: %s is not on digit place %d" % (mid, hold, b["el"]["texture"], place + 1)); break
                if hold["on"] == 0:                                  # switched off: the dark clock lies over every digit
                    if len(dark) != 1 or any(b["layer"] >= dark[0]["layer"] for b in d3 + d4): fail("%s %s: a digit of the running clock shows through the switched-off clock" % (mid, hold))
                    continue
                def machine(t): return "%02d" % max(0, MW_SECS - int(start + t + 1e-9))
                def shown(t):
                    a, b = top_piece(d3, t), top_piece(d4, t)
                    return ("1" if a is None else a[-1]) + ("5" if b is None else b[-1])
                t = 0.0
                while t <= left + 1.0:
                    n += 1
                    now, then = machine(t), machine(max(0.0, t - LAG))
                    got = shown(t)
                    if got not in (now, then): fail("%s %s, %.2f s after the screen opened: the picture shows %s, the machine is at %s" % (mid, hold, t, got, now)); break
                    t += 0.02
        # the "PURCHASING..." window: the bar fills with the two seconds, "2s" becomes "1s" after the first
        states = states_of("cp:vending#run")
        for k in range(VEND_STEPS):
            ps = {name_of(b): b for b in states.get(S + F["step"] + S + HEX[k], [])}
            if set(ps) != {"vending_run_fill", "vending_run_one"}: fail("cp:vending#run, step %d: draws %s" % (k, sorted(ps))); continue
            start = k * VEND_SECS / VEND_STEPS; e, one = ps["vending_run_fill"]["el"], ps["vending_run_one"]["el"]
            if e["clip_direction"] != "left": fail("cp:vending#run: the bar keeps its %s side" % e["clip_direction"])
            for i in range(120):
                t = i * 0.02; n += 1; got, now = 1 - clip_at(by_name, e["clip_ratio"], t), min(1.0, (start + t) / VEND_SECS); a = alpha_at(by_name, one.get("alpha"), t)
                if got > now + 1e-9 or got < now - 0.002: fail("cp:vending#run, step %d, %.2f s: the bar is at %.4f, the sale at %.4f" % (k, t, got, now)); break
                if (start + t < 1.0 - 1e-9 and a != 0) or (start + t > 1.0 + LAG and a != 1): fail("cp:vending#run, step %d, %.2f s: \"1s\" is there at %.2f" % (k, t, a)); break
        for msg in (1, 2):                                       # his messages: there for a while, then the title again
            b = states_of("cp:vending")[S + F["msg"] + S + HEX[msg]][0]; al = lambda t: alpha_at(by_name, b["el"]["alpha"], t)
            if not (al(0) == 1 and al(2.4) == 1 and al(3.2) == 0): fail("cp:vending: message %d is at %s" % (msg, [al(0), al(2.4), al(3.2)]))
        # A run begins as the waiting picture and ends as the finished one, pixel for pixel.
        def quiet(mid, run): return dict({"cp:teapot": dict(water=3, heat=8, flames=3), "cp:microwave": dict(on=1), "cp:water_filter": {}}[mid], run=run)
        for mid in ("cp:teapot", "cp:microwave", "cp:water_filter"):
            tiers = (1, 2, 3) if mid == "cp:teapot" else (None,)
            steps = MW_SECS if mid == "cp:microwave" else TEA_STEPS if mid == "cp:teapot" else WF_STEPS
            idle, done = frame(mid, T(mid, quiet(mid, 0)), 0.0), frame(mid, T(mid, quiet(mid, 2)), 0.0)
            if apart(idle, done) == 0: fail("%s: waiting and finished look the same" % mid)
            for tier in tiers:
                total = TEA_SECS[tier] if tier else float(MW_SECS) if mid == "cp:microwave" else WF_SECS
                for k in sorted({0, 1, steps // 2, steps - 1}):
                    run = quiet(mid, 1); run["step"] = k
                    if tier: run["tier"] = tier; run["flames"] = tier
                    base_idle = dict(quiet(mid, 0)); base_done = dict(quiet(mid, 2))
                    if tier: base_idle["flames"] = tier; base_done["flames"] = tier
                    f_idle, f_done = frame(mid, T(mid, base_idle), 0.0), frame(mid, T(mid, base_done), 0.0)
                    left = total - k * total / steps
                    end = frame(mid, T(mid, run), left + 0.5)
                    n += 1
                    if apart(end, f_done) != 0: fail("%s (%s): a run opened at step %d does not end as the finished picture (difference at %s)" % (mid, tier, k, ImageChops.difference(end.convert("RGB"), f_done.convert("RGB")).getbbox()))
                    if k == 0:
                        first = frame(mid, T(mid, run), 0.0)
                        cover = [b for b in lay_native(mid)[1] if b["el"].get("texture", "").endswith("water_filter_notext")]
                        if mid == "cp:water_filter":                 # (the waiting Water Filter has no "Filtering..." - leave those words out)
                            x, y, w, h = [int(round(cover[0][c])) for c in "xywh"]
                            for im in (first, f_idle): im.paste((0, 0, 0, 255), (x, y, x + w, y + h))
                        if apart(first, f_idle) != 0: fail("%s (%s): a run does not begin as the waiting picture (difference at %s)" % (mid, tier, ImageChops.difference(first.convert("RGB"), f_idle.convert("RGB")).getbbox()))
                    if 0 < k < steps - 1 and mid != "cp:microwave":   # in between it is neither
                        mid_way = frame(mid, T(mid, run), 0.0)
                        if apart(mid_way, f_idle) == 0 or apart(mid_way, f_done) == 0: fail("%s (%s): at step %d the bar looks empty or full" % (mid, tier, k))
        return "%d moments; a bar is at most %.2f s behind (one step of the title)" % (n, behind)
    part("6. bars and clock over time: never ahead of the machine, never more than a blink behind", clockwork)

    # ---- 7. the small pictures themselves ----
    def pieces_check():
        import statistics
        n = 0
        for mid in panels:
            tex, boxes = lay_native(mid); W, H = tex.size
            seen = {}
            for b in boxes:
                t = b["el"].get("texture")
                if not t or not t.startswith("textures/ui/cpui/") or t.endswith("_bg"): continue
                im = picture(t); n += 1
                x, y, w, h = b["x"], b["y"], b["w"], b["h"]
                if max(abs(v - round(v)) for v in (x, y, w, h)) > 0.02 * max(1, W / 1000): fail("%s: %s does not sit on whole pixels of the picture (%.2f, %.2f, %.2f x %.2f)" % (mid, t, x, y, w, h)); continue
                x, y, w, h = round(x), round(y), round(w), round(h)
                if (w, h) != im.size: fail("%s: %s is %dx%d but is drawn %dx%d on the picture" % (mid, t, im.size[0], im.size[1], w, h)); continue
                if t in seen and seen[t] != (x, y): fail("%s: %s is drawn at two different places" % (mid, t))
                seen[t] = (x, y)
                if im.getextrema()[3][0] < 255: fail("%s: %s has see-through pixels" % (mid, t))
                if how(b) in ("bar", "glide"): continue             # a filling / a band that is cut by the game: checks 6 and 8 look at it whole
                here = tex.crop((x, y, x + w, y + h))
                ring = [(i, j) for i in range(w) for j in (0, h - 1)] + [(i, j) for j in range(h) for i in (0, w - 1)]
                same = sum(1 for p in ring if im.getpixel(p)[:3] == here.getpixel(p)[:3]) / len(ring)
                if mid.startswith("cp:vending"):                 # his vending picture is not flat (every dot is a shade off the next): "the same" = no eye sees a step
                    if name_of(b).startswith(("vending_row", "vending_msg")): continue      # (a row with its frame, a message over the title: another edge on purpose)
                    same = sum(1 for p in ring if max(abs(u - v) for u, v in zip(im.getpixel(p)[:3], here.getpixel(p)[:3])) <= 14) / len(ring)
                    if name_of(b) == "vending_run_empty": continue                         # (the empty bar over his green one)
                    same += 0.17                                 # (his digits reach the edge of their places: up to a fifth of an edge is a digit)
                if same < 0.97: fail("%s: the edge of %s differs from Cam's picture around it (%.0f%% the same) - a box would show" % (mid, t, same * 100))
        # each family goes one way: more water / heat / power / progress = more of the picture changed
        def changed(mid, name):
            tex, boxes = lay_native(mid)
            b = [b for b in boxes if b["el"].get("texture", "").endswith("/" + name)]
            if not b: return None
            im = picture(b[0]["el"]["texture"]); here = tex.crop((round(b[0]["x"]), round(b[0]["y"]), round(b[0]["x"]) + im.size[0], round(b[0]["y"]) + im.size[1]))
            a, c = im.convert("RGB").tobytes(), here.convert("RGB").tobytes()
            return sum(1 for i in range(0, len(a), 3) if a[i:i + 3] != c[i:i + 3])
        def family(mid, fmt, values, what):
            got = [changed(mid, fmt % v) for v in values]
            if None in got: fail("%s: a picture of the family %s is missing (%s)" % (mid, fmt, [fmt % v for v, g in zip(values, got) if g is None])); return
            if any(b <= a for a, b in zip(got, got[1:])) or got[0] <= 0: fail("%s: %s do not go one way: pixels changed %s" % (mid, what, got))
        family("cp:teapot", "teapot_w%d", [3, 2, 1, 0], "the tank pictures (less water = more of the tank changed)")
        family("cp:teapot", "teapot_h%d", list(range(1, 10)), "the heat bar pictures")
        family("cp:teapot", "teapot_f%d", [2, 1, 0], "the flame pictures (fewer flames = more changed)")
        family("cp:coffee", "coffee_p%d", [6, 7, 8, 9, 10], "the POWER pictures above 5 bars")
        family("cp:coffee", "coffee_p%d", [4, 3, 2, 1, 0], "the POWER pictures below 5 bars")
        # how much of his picture each one changes, counted once on the shipped pictures and written down here: a
        # picture under a wrong name (the tank of 1 cup as "3 cups") or a bar of the wrong length fails
        for mid, name, want in CHANGED:
            got = changed(mid, name)
            if got is None or abs(got - want) > 0.1 * want: fail("%s: %s changes %s pixels of his picture, expected about %d" % (mid, name, got, want))
        for mid, name, want in EXACT:                                # the bars, the fillings, the veils: exact
            got = changed(mid, name)
            if got != want: fail("%s: %s changes %s pixels of his picture, expected exactly %d" % (mid, name, got, want))
        def place_of(mid, name):
            at = {(round(b["x"]), round(b["y"])) for b in lay_native(mid)[1] if b["el"].get("texture", "").endswith("/" + name)}
            return at.pop() if len(at) == 1 else None
        for mid, fill, full in FILLS:                                # a filling = its full bar, cut at the filling's place
            a, b = place_of(mid, fill), place_of(mid, full)
            if a is None or b is None: fail("%s: %s / %s are not each drawn at one place" % (mid, fill, full)); continue
            fim, uim = picture("textures/ui/cpui/" + fill).convert("RGB"), picture("textures/ui/cpui/" + full).convert("RGB")
            if fim.tobytes() != uim.crop((a[0] - b[0], a[1] - b[1], a[0] - b[0] + fim.size[0], a[1] - b[1] + fim.size[1])).tobytes():
                fail("%s: the filling %s is not the full bar %s cut at the filling's place" % (mid, fill, full))
        def colours(im): return {c for _, c in im.convert("RGB").getcolors(im.size[0] * im.size[1])}
        def added(mid, name):                                        # the colours of the pixels a piece changes in his picture
            at = place_of(mid, name)
            if at is None: return None
            im = picture("textures/ui/cpui/" + name).convert("RGB"); here = lay_native(mid)[0].convert("RGB").crop((at[0], at[1], at[0] + im.size[0], at[1] + im.size[1]))
            a, c = im.tobytes(), here.tobytes()
            return {tuple(a[i:i + 3]) for i in range(0, len(a), 3) if a[i:i + 3] != c[i:i + 3]}
        tea, wf = lay_native("cp:teapot")[0], lay_native("cp:water_filter")[0]
        for mid, name, box, his, what in [("cp:teapot", "teapot_fill", TANK_BOX, tea, "his tank's water")] + \
                [("cp:teapot", "teapot_h%d" % h, FLAMES_BOX, tea, "his flames") for h in range(1, 10)] + \
                [("cp:water_filter", "water_filter_fill", WF_BAR_BOX, wf, "his own blue bar")]:
            got = added(mid, name)
            if got is None: fail("%s: %s is not drawn at one place" % (mid, name)); continue
            odd = got - colours(his.crop(box))
            if not got or odd: fail("%s: %s is filled with %d colour(s) that %s does not have (e.g. %s)" % (mid, name, len(odd), what, sorted(odd)[:3]))
        # the Microwave's switch on its way: his own knob, pixel for pixel, a bit further in every picture
        swt, swboxes = lay_native("cp:microwave")
        knob = swt.convert("RGB").crop(KNOB)
        at = []
        for i in range(7):
            name = "microwave_sw%d" % i if i < 6 else "microwave_off"
            b = [b for b in swboxes if b["el"].get("texture", "").endswith("/" + name)]
            if not b: fail("cp:microwave: the switch has no picture %s" % name); continue
            im = picture(b[0]["el"]["texture"]).convert("RGB"); ox, oy = KNOB[0] - round(b[0]["x"]), KNOB[1] - round(b[0]["y"])
            found = [dx for dx in range(0, 120) if ox + dx + knob.size[0] <= im.size[0] and im.crop((ox + dx, oy, ox + dx + knob.size[0], oy + knob.size[1])).tobytes() == knob.tobytes()]
            if len(found) != 1: fail("cp:microwave: %s does not show his knob exactly once (%s)" % (name, found)); continue
            at.append(found[0])
        if len(at) == 7:
            steps = [b - a for a, b in zip(at, at[1:])]
            if at[0] != 0 or min(steps) < 1 or max(steps) - min(steps) > 1: fail("cp:microwave: the knob stands at %s in the seven pictures of the switch (expected even steps from 0)" % at)
            if changed("cp:microwave", "microwave_sw0") != 0: fail("cp:microwave: the first picture of the switch is not his own, untouched")
        # the clock: every digit piece lights exactly the bars of its number; the dark clock lights none
        tex, boxes = lay_native("cp:microwave")
        art = tex.convert("RGB")
        def bar_lit(im, ox, oy, name):                               # the middle 7 x 7 pixels of a bar: bright green = lit
            cx, cy = BAR_AT[name]
            g = [im.getpixel((ox + cx + i, oy + cy + j))[1] for i in range(-3, 4) for j in range(-3, 4)]
            return "lit" if min(g) > 180 else "dark" if max(g) < 125 else "unclear (%d..%d)" % (min(g), max(g))
        for k, digits in ((1, "0"), (2, "1"), (3, "5")):             # (the checker's own numbers, tried on his picture first)
            for name in "abcdefg":
                if bar_lit(art, DIGIT_AT[k][0], DIGIT_AT[k][1], name) != ("lit" if name in BARS[int(digits)] else "dark"): fail("the checker cannot read bar %s of his own %s" % (name, digits))
        names = {b["el"]["texture"].rsplit("/", 1)[1] for b in boxes if "texture" in b["el"]}
        for v in list(range(10)) + ["3_0"]:
            name = "microwave_d4_%d" % v if v != "3_0" else "microwave_d3_0"; digit = 0 if v == "3_0" else v
            if name not in names: fail("cp:microwave: the clock has no piece %s" % name); continue
            im = picture("textures/ui/cpui/" + name).convert("RGB")
            if im.size != DIGIT_SIZE: fail("cp:microwave: %s is %s, a digit place is %s" % (name, im.size, DIGIT_SIZE)); continue
            for bar in "abcdefg":
                got = bar_lit(im, 0, 0, bar)
                if got != ("lit" if bar in BARS[digit] else "dark"): fail("cp:microwave: %s (the digit %d): bar %s is %s" % (name, digit, bar, got))
            lo, hi = art.crop((944, 323, 1350, 482)).getextrema(), im.getextrema()
            if any(h[0] < l[0] or h[1] > l[1] for l, h in zip(lo, hi)): fail("cp:microwave: %s has a colour his clock does not have" % name)
        inner = lambda im: im.crop((8, 8, DIGIT_SIZE[0] - 8, DIGIT_SIZE[1] - 8)).tobytes()
        place = lambda k: art.crop(DIGIT_AT[k] + (DIGIT_AT[k][0] + DIGIT_SIZE[0], DIGIT_AT[k][1] + DIGIT_SIZE[1]))
        own = {"microwave_d4_0": place(1), "microwave_d3_0": place(1), "microwave_d4_1": place(2), "microwave_d4_5": place(3),
               "microwave_d4_2": place(3).transpose(Image.FLIP_LEFT_RIGHT)}
        for name, his in own.items():                                # the digits he painted (and the 2 = his 5 in a mirror) are his own pixels
            if name in names and inner(picture("textures/ui/cpui/" + name).convert("RGB")) != inner(his): fail("cp:microwave: %s is not his own digit, pixel for pixel" % name)
        if changed("cp:microwave", "microwave_d4_5") != 0: fail("cp:microwave: the '5' piece is not Cam's own untouched 5")
        dark = [b for b in boxes if b["el"].get("texture", "").endswith("microwave_dark")]
        if len(dark) != 1: fail("cp:microwave: %d pieces for the switched-off clock" % len(dark))
        else:
            im = picture(dark[0]["el"]["texture"]).convert("RGB"); ox, oy = round(dark[0]["x"]), round(dark[0]["y"])
            for k in range(4):
                for bar in "abcdefg":
                    if bar_lit(im, DIGIT_AT[k][0] - ox, DIGIT_AT[k][1] - oy, bar) != "dark": fail("cp:microwave: switched off, but bar %s of digit %d is %s" % (bar, k + 1, bar_lit(im, DIGIT_AT[k][0] - ox, DIGIT_AT[k][1] - oy, bar)))
            for x, y in DOTS_AT:
                if im.getpixel((x - ox, y - oy))[1] > 70: fail("cp:microwave: switched off, but a dot of the clock is still lit")
            lo, hi = art.crop((944, 323, 1350, 482)).getextrema(), im.getextrema()
            if any(h[0] < l[0] or h[1] > l[1] for l, h in zip(lo, hi)): fail("cp:microwave: the switched-off clock has a colour his clock does not have")
        # the Water Filter's "Filtering..." cover: nothing written on it any more
        wtex, wboxes = lay_native("cp:water_filter")
        cov = [b for b in wboxes if b["el"].get("texture", "").endswith("water_filter_notext")]
        if not cov: fail("cp:water_filter: no cover for the word Filtering...")
        else:
            im = picture(cov[0]["el"]["texture"]).convert("RGB"); lo_hi = im.getextrema()
            if any(hi - lo > 14 for lo, hi in lo_hi): fail("cp:water_filter: the cover of Filtering... is not plain (%s)" % (lo_hi,))
            here = wtex.convert("RGB").crop((round(cov[0]["x"]), round(cov[0]["y"]), round(cov[0]["x"]) + im.size[0], round(cov[0]["y"]) + im.size[1]))
            if min(lo for lo, hi in here.getextrema()) > 100: fail("cp:water_filter: the cover of Filtering... does not lie over the words")
        return "%d pieces" % n
    part("7. every small picture sits 1:1 on Cam's picture with a seamless edge; each family goes one way", pieces_check)

    # ---- 8. the moves after a press ----
    def moves():
        n = 0
        quiet = {"cp:teapot": dict(water=2, heat=5, flames=2, run=0), "cp:coffee": dict(bars=5), "cp:microwave": dict(on=1, run=0)}
        for mid, base in quiet.items():
            for what in [w for w in ("water", "heat", "flames", "bars", "on") if w in base]:
                pairs = [(old, v) for v in RANGE[what] for old in moves_into(what, v)]
                for old, v in pairs:
                    new = dict(base); new[what] = v
                    was = dict(new); was[what] = old
                    moving = dict(new); moving["moves"] = {what: old}
                    secs = MOVE_SECS[what]
                    f_old, f_new = frame(mid, T(mid, was), 0.0), frame(mid, T(mid, new), 0.0)
                    box = SWITCH_BOX if what == "on" else None       # (the Microwave's clock goes dark / lights up at once: look at the switch)
                    tag = "%s, %s %d -> %d" % (mid, what, old, v)
                    if apart(f_old, f_new, box) == 0: fail("%s: before and after look the same" % tag); continue
                    seq = [frame(mid, T(mid, moving), secs * i / 8.0) for i in range(9)] + [frame(mid, T(mid, moving), secs + 0.012)]
                    n += 1
                    if apart(seq[0], f_old, box) != 0: fail("%s: the move does not start as the old picture (difference at %s)" % (tag, ImageChops.difference(seq[0].convert("RGB"), f_old.convert("RGB")).getbbox()))
                    if apart(seq[-1], f_new) != 0: fail("%s: the move does not end as the new picture (difference at %s)" % (tag, ImageChops.difference(seq[-1].convert("RGB"), f_new.convert("RGB")).getbbox()))
                    to_new = [apart(f, f_new, box) for f in seq]; from_old = [apart(f, f_old, box) for f in seq]
                    if any(b > a for a, b in zip(to_new, to_new[1:])): fail("%s: on its way it goes back (distance to the new picture: %s)" % (tag, [int(x) for x in to_new]))
                    if what != "on" and any(b < a for a, b in zip(from_old, from_old[1:])): fail("%s: on its way it goes back (distance from the old picture: %s)" % (tag, [int(x) for x in from_old]))
                    if len(set(to_new)) < 6: fail("%s: it jumps instead of moving (only %d different pictures on the way)" % (tag, len(set(to_new))))
                    # nothing outside the gauge itself may change while it moves
                    edge = ImageChops.difference(f_old.convert("RGB"), f_new.convert("RGB")).getbbox() if box is None else box
                    for f in seq[1:-1]:
                        bb = ImageChops.difference(f.convert("RGB"), f_new.convert("RGB")).getbbox()
                        if bb and (bb[0] < edge[0] or bb[1] < edge[1] or bb[2] > edge[2] or bb[3] > edge[3]): fail("%s: the move touches pixels outside the gauge (%s, the gauge is %s)" % (tag, bb, edge)); break
        want = sum(len([1 for v in RANGE[w] for old in moves_into(w, v)]) for w in MOVE_KIND)
        if n != want: fail("%d moves looked at, %d written down" % (n, want))
        # the side the old band keeps while it is cut away (9 looks at a move read the same both ways)
        glides = 0
        tex, boxes = lay_native("cp:teapot")
        for b in boxes:
            if "clip_direction" not in b["el"] or how(b) != "glide": continue
            f = (b["flags"][0] or "").replace(S, "") if len(b["flags"]) == 1 else ""
            if not re.fullmatch(r"t[12][0-9][0-9]", f): fail("cp:teapot: a gliding band that hangs on no water / heat move: %s %s" % (b["path"], f)); continue
            kind, old, new = int(f[1]), int(f[2]), int(f[3]); glides += 1
            side = GLIDE_SIDE[kind]["falls" if new < old else "rises"]
            if b["el"]["clip_direction"] != side: fail("cp:teapot, move %s: the old band keeps its %s side while it goes, expected %s (the level would move the wrong way)" % (f, b["el"]["clip_direction"], side))
        if glides != sum(len(moves_into(w, v)) for w in ("water", "heat") for v in RANGE[w]): fail("cp:teapot: %d gliding bands, expected one per water / heat move" % glides)
        # the switch: seven pictures of the knob, one layer above the other, each appearing one step after the one before
        tex, boxes = lay_native("cp:microwave")
        slide = ["microwave_sw%d" % i for i in range(6)] + ["microwave_off"]
        for flag, order in ((S + F["move"] + S + "5" + S + "1" + S + "0", slide), (S + F["move"] + S + "5" + S + "0" + S + "1", slide[::-1])):
            ps = sorted([b for b in boxes if b["flags"] == [flag] and "texture" in b["el"]], key=lambda b: b["layer"])
            tag = "cp:microwave, the switch going %s" % ("off" if order is slide else "on")
            if [name_of(b) for b in ps] != order: fail("%s: its pictures lie in the order %s (lowest first), expected %s" % (tag, [name_of(b) for b in ps], order)); continue
            if [b["layer"] - ps[0]["layer"] for b in ps] != list(range(7)): fail("%s: its pictures are not on seven layers one above the other (%s)" % (tag, [b["layer"] for b in ps]))
            for i, b in enumerate(ps[1:], 1):
                al = lambda t: alpha_at(by_name, b["el"].get("alpha"), t)
                if not (al(max(0.0, SWITCH_STEP * i - 0.002)) < 0.05 and al(SWITCH_STEP * (i + 1) + 0.002) > 0.95): fail("%s: picture %d (%s) is %.2f there at %.3f s and %.2f at %.3f s, expected to appear in between" % (tag, i, name_of(b), al(max(0.0, SWITCH_STEP * i - 0.002)), SWITCH_STEP * i, al(SWITCH_STEP * (i + 1) + 0.002), SWITCH_STEP * (i + 1)))
        return "%d moves, 10 pictures of each" % n
    part("8. a press that changes a gauge: the move starts as the old picture, ends as the new one, goes one way", moves)

    # ---- 9. the words that keep the screen steady ----
    def steady():
        n = 0
        for key, el in doc.items():
            if not isinstance(el, dict) or "anim_type" in el: continue
            for path, k, e, parent in walk(key, el):
                binds = e.get("bindings", []) if isinstance(e, dict) else []
                if not any(b.get("binding_collection_name") == "form_buttons" for b in binds): continue
                n += 1                                               # this piece reads a form button: all its readings and rules are "always"
                for b in binds:
                    if b.get("binding_condition") != "always": fail("%s reads a form button, but %s is not read 'always' (it could stay empty when the screen opens)" % (path, b.get("binding_name") or b.get("binding_type")))
        strip = by_name.get("cpui_bar_btn", (None, {}))[1]
        if strip.get("$button_binding_condition") != "always": fail("the strip's buttons read their words with %r, expected 'always'" % strip.get("$button_binding_condition"))
        if strip.get("$button_text_binding_type") != "collection" or strip.get("$button_text_grid_collection_name") != "form_buttons": fail("the strip's buttons do not read the form's buttons")
        if not n: fail("no piece reads a form button")
        slide = doc.get("third_party_server_screen")
        if slide != {"$transition_time_push": 0, "$transition_time_pop": 0}: fail("the form's sliding in and out is not switched off (third_party_server_screen is %r)" % (slide,))
        base = [k for k in vdocs["server_form"] if k.split("@")[0] == "third_party_server_screen"]
        if base != ["third_party_server_screen@common.base_screen"]: fail("Mojang's form screen is no longer built on common.base_screen (%s)" % base)
        # every animation Mojang's base screen plays when a screen comes or goes must take its length from one of
        # the two variables set to 0 here (else something would still slide or fade)
        base_el = vns.get("common", {}).get("base_screen", (None, {}))[1]
        played = list(base_el.get("$screen_animations|default", [])) + list(base_el.get("$background_animations|default", []))
        if len(played) < 4: fail("Mojang's base screen no longer lists its screen animations (%s)" % played)
        for ref in played:
            name, length, guard = ref.lstrip("@").split(".", 1)[1], None, 0
            while name and length is None and guard < 10:
                guard += 1
                k, v = vns.get("common", {}).get(name, (None, {}))
                length = v.get("duration"); name = k.split("@")[1].split(".", 1)[1] if k and "@" in k else None
            if length not in ("$transition_time_push", "$transition_time_pop"): fail("Mojang's screen animation %s takes its length from %r, not from the two variables set to 0" % (ref, length))
        return "%d pieces read a form button, all 'always'; the form appears in place" % n
    part("9. every reading of a form button is 'always'; the form does not slide in and out", steady)

    dish_name = "CookingPlus_RP/textures/items/cp_tea.png"
    dish = Image.open(io.BytesIO(z.read(dish_name))).convert("RGBA") if dish_name in zip_names else None
    if states_dir:
        def render():
            os.makedirs(states_dir, exist_ok=True)
            made = 0
            for mid in panels:
                tex, boxes = lay_native(mid)
                picks = {}
                for title, hold in machine_titles(mid, screens[mid], F, moves="none"):
                    key = None
                    if mid == "cp:teapot":
                        if hold["run"] == 0 and (hold["water"], hold["heat"]) in ((4, 9), (2, 5), (0, 0), (3, 1)): key = "idle_w%d_h%d" % (hold["water"], hold["heat"])
                        elif hold["run"] == 2 and (hold["water"], hold["heat"]) == (3, 8): key = "done"
                        elif hold["run"] == 1 and (hold["water"], hold["heat"]) == (3, 9) and hold["tier"] == 3 and hold["step"] in (0, 16): key = "run_step%02d" % hold["step"]
                    elif mid == "cp:coffee": key = "power%02d" % hold["bars"] if hold["bars"] in (0, 3, 5, 7, 10) else None
                    elif mid == "cp:microwave": key = ("off" if not hold["on"] and hold["run"] == 0 else None if not hold["on"] else "idle" if hold["run"] == 0 else "done" if hold["run"] == 2 else "run_sec%02d" % hold["step"] if hold["step"] in (0, 7) else None)
                    elif mid == "cp:water_filter": key = "idle" if hold["run"] == 0 else "done" if hold["run"] == 2 else "run_step%02d" % hold["step"] if hold["step"] in (0, 16) else None
                    elif mid == "cp:vending": key = "item%d_%02d_%02d_m%d" % (hold["item"], hold["paid"], hold["back"], hold["msg"]) if (hold["item"], hold["paid"], hold["back"], hold["msg"]) in ((0, 20, 0, 0), (1, 38, 9, 0), (2, 99, 99, 0), (3, 7, 15, 1), (4, 0, 0, 2)) else None
                    elif mid == "cp:vending#run": key = "item%d_%02d" % (hold["item"], hold["paid"]) if (hold["item"], hold["paid"]) in ((0, 10), (2, 38), (4, 99)) and hold["step"] == 0 else None
                    else: key = "page"
                    if key: picks[key] = (title, hold)
                for key, (title, hold) in sorted(picks.items()):
                    times = [0.0] if hold.get("run") != 1 else [0.0, 1.2, 2.6, 6.0, 11.0, 15.5] if mid == "cp:microwave" else [0.0, 0.7, 1.4, 3.4]
                    for t in times:
                        im = frame(mid, title, t, dish if hold.get("run") is not None and mid in RESULT_AT else None)
                        k = 700 / im.size[0]
                        im.convert("RGB").resize((700, round(im.size[1] * k)), Image.LANCZOS).save(os.path.join(states_dir, "%s_%s%s.png" % (mid[3:], key, "" if len(times) == 1 else "_t%04.1f" % t)))
                        made += 1
            return "%d pictures in %s" % (made, states_dir)
        part("drawing the states", render)

    if frames_dir:
        def strips():
            """one strip of pictures per moving part: what the file draws at each moment (time under each picture)"""
            from PIL import ImageDraw
            os.makedirs(frames_dir, exist_ok=True)
            made = [0]
            def strip(name, mid, hold, times, box, tile_w, with_dish=False):
                tiles = [frame(mid, T(mid, hold), t, dish if with_dish else None).crop(box).convert("RGB") for t in times]
                w, h = tiles[0].size; k = tile_w / float(w); tw, th = int(round(w * k)), int(round(h * k))
                sheet = Image.new("RGB", ((tw + 4) * len(tiles) + 4, th + 22), (36, 36, 36)); d = ImageDraw.Draw(sheet)
                for i, (tile, t) in enumerate(zip(tiles, times)):
                    sheet.paste(tile.resize((tw, th), Image.NEAREST if k >= 1 else Image.LANCZOS), (4 + i * (tw + 4), 4))
                    d.text((6 + i * (tw + 4), th + 8), "%.2f s" % t, fill=(255, 255, 255))
                sheet.save(os.path.join(frames_dir, name + ".png")); made[0] += 1
            spread = lambda secs, count: [secs * i / float(count - 1) for i in range(count)]
            tea = dict(water=3, heat=9, flames=3)
            strip("teapot_brew_HI", "cp:teapot", dict(tea, run=1, tier=3, step=0), spread(3.25, 14), (300, 90, 640, 215), 170, True)
            strip("teapot_brew_LOW_opened_halfway", "cp:teapot", dict(tea, flames=1, heat=2, run=1, tier=1, step=16), spread(4.75, 14), (300, 90, 640, 215), 170, True)
            strip("teapot_water_4_to_3", "cp:teapot", dict(tea, water=3, run=0, moves={"water": 4}), spread(0.4, 9), (15, 55, 90, 225), 110)
            strip("teapot_water_0_to_4", "cp:teapot", dict(tea, water=4, run=0, moves={"water": 0}), spread(0.4, 9), (15, 55, 90, 225), 110)
            strip("teapot_heat_3_to_6", "cp:teapot", dict(water=3, heat=6, flames=2, run=0, moves={"heat": 3, "flames": 1}), spread(0.4, 9), (70, 215, 325, 300), 255)
            strip("teapot_heat_6_to_5", "cp:teapot", dict(water=3, heat=5, flames=2, run=0, moves={"heat": 6}), spread(0.4, 9), (70, 215, 325, 300), 255)
            strip("coffee_power_5_to_4", "cp:coffee", dict(bars=4, moves={"bars": 5}), spread(0.3, 9), (785, 200, 875, 515), 90)
            strip("coffee_power_5_to_7", "cp:coffee", dict(bars=7, moves={"bars": 5}), spread(0.3, 9), (785, 200, 875, 515), 90)
            strip("microwave_switch_off", "cp:microwave", dict(on=0, run=0, moves={"on": 1}), spread(0.24, 9), (1660, 840, 1880, 965), 220)
            strip("microwave_switch_on", "cp:microwave", dict(on=1, run=0, moves={"on": 0}), spread(0.24, 9), (1660, 840, 1880, 965), 220)
            strip("microwave_clock", "cp:microwave", dict(on=1, run=1, step=0), [float(i) for i in range(16)] + [15.3], (930, 310, 1365, 495), 150)
            strip("microwave_dish", "cp:microwave", dict(on=1, run=1, step=12), spread(3.4, 9), (1000, 560, 1290, 850), 150, True)
            strip("water_filter_run", "cp:water_filter", dict(run=1, step=0), spread(3.25, 14), (60, 680, 1010, 890), 240)
            return "%d strips in %s" % (made[0], frames_dir)
        part("drawing the moving parts frame by frame", strips)

    for n in sorted(set(notes)): print("  note:", n)
    print("RESULT:", "ALL CHECKS PASSED" if not bad else "%d PROBLEM(S)" % len(bad))
    return 1 if bad else 0

def draw(folder, key, sw, sh, tex, pic, taps, kids, s, k=3):
    from PIL import Image, ImageDraw
    os.makedirs(folder, exist_ok=True)
    im = Image.new("RGB", (sw * k, sh * k), (70, 110, 70)); d = ImageDraw.Draw(im, "RGBA")
    im.paste(tex.convert("RGB").resize((max(1, round(pic["w"] * k)), max(1, round(pic["h"] * k))), Image.LANCZOS), (round(pic["x"] * k), round(pic["y"] * k)))
    for b in taps:
        bar = "/bar/" in b["path"]
        col = (198, 198, 198) if bar else (255, 60, 60) if b["index"] is None else (0, 200, 255) if "cpui_slot" in b["key"] else (0, 255, 0) if b["index"] == 3 else (255, 200, 0) if b["index"] >= s["x0"] and s["kind"] != "store" else (255, 0, 255)
        d.rectangle([b["x"] * k, b["y"] * k, (b["x"] + b["w"]) * k, (b["y"] + b["h"]) * k], outline=col + (255,), fill=col + ((255,) if bar else (70,)), width=2)
        d.text((b["x"] * k + 3, b["y"] * k + 2), "X" if b["index"] is None else str(b["index"]), fill=(0, 0, 0, 255) if bar else (255, 255, 255, 255))
    im.save(os.path.join(folder, "%s_%dx%d.png" % (key.replace("cpui_", ""), sw, sh)))

if __name__ == "__main__":
    sys.exit(main())
