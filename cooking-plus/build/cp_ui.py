# Cooking Plus - the painted machine screens.
#
# Cam's five GUI pictures are shown as the machine's menu, with real tap spots on the things he drew.
# This file is the one place that says where those spots are. build_cp_pack.py calls build_ui(), which
# writes   <resource pack>/ui/server_form.json            (what the game draws)
#   and    <behavior pack>/scripts/cp_ui.js               (the same table for the script: which button is what)
#
# HOW A PAINTED SCREEN WORKS
#   The script opens an ordinary ActionForm whose title starts with a marker made of colour codes
#   (MARK + one digit - colour codes draw nothing). server_form.json hides Minecraft's own form box for
#   such a title and shows the picture instead. Every button of the form has a fixed number:
#        0 = previous   1 = info line (opens the full list)   2 = next   3 = make
#        "craft" screens:  4 = result slot, 5.. = ingredient slots
#        "store" screens (Fridge): 3.. = the shelves of the page
#   A spot on the picture is tied to one of those numbers with "collection_index". The same form shown in
#   a world WITHOUT this resource pack is a normal list with readable buttons, so nobody is ever stuck.
#
# WHERE EVERY PIECE COMES FROM (this cannot be tried on a real screen in the sandbox, so each construct
# is copied from something that is known to work instead of being made up):
#   * the frame: Herobrine643928's "Chest-UI" pack (used on many servers, phones and consoles included).
#     "long_form" becomes a holder with two things in it: Minecraft's own form (hidden for our titles) and
#     our screens (shown for our titles). Same bindings, same title test, no "visible": false anywhere.
#   * a button tied to a fixed button number: Minecraft's own realm slot picker (choose_realm_screen.json,
#     "slots_grid"): a stack_panel with "collection_name", buttons with "collection_index" and a
#     "collection_details" binding.
#   * the strip of buttons under the picture: Minecraft's own form button (server_form.json, "dynamic_button").
#   * a slot's picture: the icon of Minecraft's own form button.  The hover name: Chest-UI's "item_details".
#
# LIVE PARTS (v0.20.3): the water tank, the flames and the heat bar of the Teapot, the POWER bars of the Coffee
# Machine, the clock and the switch of the Microwave and the bar of the Water Filter really change.
#   * What a machine holds is kept by the script per block. It is told to the picture through the TITLE: after
#     the screen marker come "flags" made of colour codes, e.g. \u00a7g\u00a73 = 3 cups of water (see FLAGS below).
#   * For every state there is a small picture that is drawn over Cam's picture while the title holds its flag.
#     Each of them is CUT OUT OF HIS OWN PICTURE at build time (a copy of the same place with some of his own
#     pixels moved, mirrored or repeated - see the cut_* functions). Nothing is drawn by hand and nothing is
#     recoloured. The clock counts every second: his display is a seven-bar one, and the digits he did not
#     paint are put together from his own lit and dark bars (class _Clock).
#   * Things that move while the menu is open are animations that start when the screen is made:
#       - a BAR THAT FILLS (the Teapot's bar under the arrow, the Water Filter's bar) is the full bar with a
#         "clip" animation: the game uncovers it from the left, a little more every frame ("anim_type": "clip"
#         writes the picture's clip_ratio = the part that is cut away; started with "clip_ratio": "@name").
#         Minecraft's own furnace arrow is the same picture trick, and other add-ons animate it the same way.
#       - the clock counting down and a finished dish appearing are alpha animations: the piece waits, then
#         shows. The chain has the shape of Minecraft's own "item name" pop-up (hud_screen.json:
#         anim_item_name_text_alpha_in -> ..._stay -> ..._out), started the same way ("alpha": "@name").
#       - A PRESS THAT CHANGES SOMETHING (water poured in, coal added, a drink made, the switch flipped) opens
#         the next screen with a short move from the old value to the new one: the water level and the heat bar
#         glide (clip again), flames and power bars fade, the switch slides over five in-between pictures.
#     The game does not tell the picture the time: the script writes how far a run is into the title and the
#     picture carries on from there by itself. It can only be a little BEHIND the real machine, never ahead.
#     (An animation counts from the moment the screen's pieces are made; "disable_anim_fast_forward" makes it
#     count from the first drawn frame instead. So that word is NOT on anything that tells the time - the bars,
#     the clock, the dish appearing: it would only make them late. It IS on the short moves after a press: they
#     are only for the eye, and must not be half over before the screen is even drawn.)
#
# RULES THAT MATTER
#   * Bindings that read a form button (its number, words, picture) are "binding_condition": "always". With
#     the default they are read once, and that can be before the game has given the piece its button number:
#     slots stayed empty until something was pressed (measured by others on 1.26.65 / 1.26.70).
#   * The form's own open / close movement is switched off ($transition_time_push / _pop = 0 on Minecraft's
#     server form screen): every press closes the form and opens the next one, and with the movement on the
#     old picture slides away and the new one slides in each time. This is for EVERY server form while the
#     pack is on: they look the same, they just appear at once.
#   * "collection_name" only works on stack_panel / collection_panel / grid. A plain "panel" ignores it
#     (v0.20.2 and older used a plain panel, so a tap on the picture had no button to report).
#   * main_screen_content is [0, 0] in the game's own file, so "100%" inside it is nothing. It is made
#     100% here. The button strip has a FIXED size on purpose: it shows and works even if that failed.
#   * Pixels below are positions in Cam's picture file. "crop" is the part of the picture that is shown
#     (the Fridge and Teapot pictures have a wide empty border around the window).
import json, math, os, shutil
import cp_vend_art as VA

# ---- the live parts: numbers shared by the picture (here) and the script (scripts/cp_ui.js) ----
TEA_WATER = 4                # cups of water in the Teapot's tank (a Water Bucket fills it)
TEA_HEAT = 9                 # heat: 1-3 = LOW (1 flame), 4-6 = MED (2), 7-9 = HI (3); a coal gives 3, a tea uses 1
TEA_SECS = [9, 6, 3]         # brewing time on LOW / MED / HI
TEA_STEPS = 32               # how finely the title says where the bar under the arrow stands when a menu opens
COF_POWER = 10               # bars of the POWER meter (Cam's picture shows 5)
MW_SECS = 15                 # the Microwave's clock: 00:15, counting down every second
WF_SECS = 3                  # the Water Filter: 3 seconds (the number of Cam's own Water Filter add-on)
WF_STEPS = 32                # the same for the "Filtering..." bar (the bars themselves move without steps)
GHOST = 0.4                  # how see-through the "this is what you get" picture in a result slot is
MOVE = 0.4                   # seconds a gauge takes to glide to its new value after a press
FADE = 0.3                   # seconds flames / power bars take to fade to their new state
SLIDE, SLIDE_PICS = 0.18, 5  # the Microwave's switch: seconds to slide over, pictures in between
SNAP = 0.03                  # ... and how long one of those pictures takes to appear (= the time to the next one: an even cross-fade)
HEX = "0123456789abcdef"

MARK = "\u00a7c\u00a7p\u00a7u\u00a7i"       # start of every painted-screen title
BAR_W, BAR_H = 300, 32                      # the button strip (UI pixels; the smallest screens are about 320 wide)
BAR_ROOM = BAR_H + 8                        # height kept free for it under the picture

def _grid(x0, y0, pitch_x, pitch_y, w, h, cols, rows):
    return [(x0 + pitch_x * c, y0 + pitch_y * r, w, h) for r in range(rows) for c in range(cols)]

SCREENS = [
    dict(key="fridge", mid="cp:fridge", n=1, title="F\u00a7rridge", pic="cp_gui_fridge.png", crop=(282, 149, 869, 709),
         kind="store", make=None, arrows=True,
         slots=_grid(310, 211, 60, 60, 52, 52, 9, 3),            # the 9 x 3 fridge shelves
         zones=[], exits=[]),
    dict(key="teapot", mid="cp:teapot", n=2, title="T\u00a7reapot", pic="cp_gui_teapot.png", crop=(243, 104, 908, 760),
         kind="craft", make="BREW", arrows=True,
         out=(807, 213, 60, 60),                                # TEA OUTPUT slot (picture: 796..878, the item sits in the middle)
         ings=[(415, 173, 60, 60), (490, 173, 60, 60), (415, 249, 60, 60), (490, 249, 60, 60)],   # BASE, FLAVOR, SWEET, ADD-IN
         # which slot an ingredient goes to: sugar -> SWEET, cocoa -> BASE, anything else -> FLAVOR, then ADD-IN
         ing_slot={"minecraft:sugar": 2, "minecraft:cocoa_beans": 0}, ing_order=[1, 3, 0, 2],
         zones=[("make", (566, 186, 124, 114)),                 # the arrow and the bar under it
                ("list", (706, 213, 60, 60)),                   # EMPTY MUG slot: pick a tea
                ("water", (268, 167, 50, 152)),                 # the water tank
                ("water", (324, 209, 70, 69)),                  # the water bucket slot: fill the tank
                ("fuel", (324, 333, 64, 60)),                   # the flames
                ("fuel", (392, 328, 70, 69)),                   # the slot beside them: put coal in
                ("fuel", (467, 340, 88, 48))],                  # LOW MED HI
         extras=["water", "fuel"], timed=True,
         exits=[]),
    dict(key="coffee", mid="cp:coffee", n=3, title="C\u00a7roffee M\u00a7rachine", pic="cp_gui_coffee.png", crop=None,
         kind="craft", make="BREW", arrows=True, out=None, ings=[], ing_slot={}, ing_order=[],
         zones=[("list", (30, 165, 262, 348)),                  # the INGREDIENTS list: pick a drink
                ("make", (300, 150, 265, 350)),                 # the small arrow, the machine and its "20s" plate
                ("make", (601, 250, 122, 126)),                 # OUTPUT slot
                ("power", (790, 120, 78, 388))],                # the POWER meter: charge it
         extras=["power"], timed=False,
         exits=[(780, 16, 110, 82)]),                           # the painted X (and the empty title bar beside it: easier to hit)
    dict(key="microwave", mid="cp:microwave", n=4, title="M\u00a7ricrowave", pic="cp_gui_microwave.png", crop=None,
         kind="craft", make="START", arrows=True,
         out=(1030, 590, 232, 232),                             # the empty glowing slot
         ings=[], ing_slot={}, ing_order=[],
         zones=[("list", (315, 583, 232, 244)),                 # the dish slot: pick a dish
                ("list", (1530, 315, 332, 241)),                # 30s, 1m and DEFROST: pick a dish
                ("make", (1527, 559, 334, 148)),                # START (with the unpainted gaps above and below it: easier to hit)
                ("make", (620, 620, 318, 172)),                 # the arrow
                ("stop", (1527, 710, 334, 128)),                # STOP: stops the cooking (nothing cooking: closes the menu)
                ("power", (1527, 839, 334, 124))],              # the redstone button and the switch: power on / off
         extras=["stop", "power"], timed=True,
         exits=[]),
    dict(key="water_filter", mid="cp:water_filter", n=5, title="W\u00a7rater F\u00a7rilter", pic="cp_gui_water_filter.png", crop=None,
         kind="craft", make="FILTER", arrows=False, out=None, ings=[], ing_slot={}, ing_order=[],
         zones=[("make", (75, 265, 286, 276)),                  # water bucket slot
                ("make", (555, 145, 352, 543)),                 # the filter (down to the "Filtering..." line)
                ("make", (1100, 265, 292, 276)),                # filtered water slot
                ("make", (87, 690, 898, 178))],                 # "Filtering..." and its bar
         extras=[], timed=True,
         exits=[(1335, 45, 80, 80)]),                           # the painted X
    # v0.20.6: the Vending Machine - two windows out of one picture (what changes on them: cp_vend_art.py).
    # Its buttons: 0 "<"  1 the info line  2 ">"  3 PURCHASE  then the extras in this order.
    dict(key="vending", mid="cp:vending", n=6, title="V\u00a7rending M\u00a7rachine", pic="cp_gui_vending.png", crop=VA.MAIN,
         kind="vend", make="BUY", arrows=True, round=True,
         zones=[("row%d" % k, (VA.ROW_X[0] + 5, y0 + 3, VA.ROW_X[1] - VA.ROW_X[0] - 8, y1 - y0 - 6)) for k, (y0, y1) in enumerate(VA.ROW_Y)]
             + [("prev", (426, 662, 40, 42)), ("next", (426, 1187, 40, 41)),        # the arrows of the scroll bar
                ("make", (510, 1128, 255, 90)),                                      # PURCHASE
                ("back", (805, 800, 70, 87))]                                        # the slot: the diamonds come back
             + [("coin%d" % i, (804 + 63 * (i % 3), 898 + 103 * (i // 3), 60, 97)) for i in range(6)],
         extras=["row%d" % k for k in range(5)] + ["coin%d" % i for i in range(6)] + ["back"],
         exits=[(946, 572, 58, 58)]),
    dict(key="vending_run", mid="cp:vending#run", n=7, title="P\u00a7rurchasing", pic="cp_gui_vending.png", crop=VA.RUN,
         kind="vend", make=None, arrows=False, round=True, zones=[], extras=[], exits=[]),
]
VEND_SECS, VEND_STEPS = 2, 8     # his "PROCESSING... 2s"; the title says in eighths how far it is
VEND_SHOW = 2.5                  # seconds a message stays over the title
BLANK_DIGIT = 10                 # the value of a digit place with nothing in it

def _no_overlap():
    """Two tap spots must never lie over each other: the game would give the press to whichever it drew last."""
    for s in SCREENS:
        rects = [("zone %d" % i, r) for i, (_, r) in enumerate(s["zones"])] + [("exit %d" % i, r) for i, r in enumerate(s["exits"])]
        rects += [("slot %d" % i, r) for i, r in enumerate(s.get("slots", []))] + [("ingredient %d" % i, r) for i, r in enumerate(s.get("ings", []))]
        if s.get("out"): rects.append(("result", s["out"]))
        for i, (na, a) in enumerate(rects):
            for nb, b in rects[i + 1:]:
                assert not (min(a[0] + a[2], b[0] + b[2]) > max(a[0], b[0]) and min(a[1] + a[3], b[1] + b[3]) > max(a[1], b[1])), \
                    "%s: %s %s and %s %s overlap" % (s["key"], na, a, nb, b)
_no_overlap()

# button numbers (the script sends its buttons in exactly this order)
B_PREV, B_INFO, B_NEXT, B_MAKE, B_OUT, B_ING0 = 0, 1, 2, 3, 4, 5
B_STORE0 = 3

def extra0(s):
    """Number of a screen's first extra button (the live parts: water, fuel, power, stop). They come last."""
    if s["kind"] == "vend" and not s["make"]: return B_INFO + 1         # (the "PURCHASING..." window: "<" and the info line only)
    return B_STORE0 + len(s["slots"]) if s["kind"] == "store" else B_MAKE + 1 + (1 if s.get("out") else 0) + len(s.get("ings", []))

def zone_index(s, what):
    if s["kind"] == "vend" and what in s["extras"]: return B_MAKE + 1 + s["extras"].index(what)
    base = {"prev": B_PREV, "list": B_INFO, "next": B_NEXT, "make": B_MAKE}
    return base[what] if what in base else extra0(s) + s["extras"].index(what)

_COLL = "form_buttons"
_ALWAYS = "always"           # read on every screen update (see RULES THAT MATTER)
_DETAILS = {"binding_type": "collection_details", "binding_collection_name": _COLL, "binding_condition": _ALWAYS}
_FULL = ["100%", "100%"]
_NS = "@server_form."

def info_width(s):
    """Width (UI pixels) of the info button of a screen's strip - the script cuts its text to fit."""
    w = BAR_W - 24 - 2                                     # the X and the gap before it
    if s["arrows"]: w -= 2 * (28 + 2)
    if s["make"]: w -= 64 + 2
    return w

def screen_mark(s):
    """What the title of this screen starts with. The \u00a7r closes the number (\u00a71 is not the start of \u00a710)."""
    return MARK + "\u00a7%d\u00a7r" % s["n"]

def _pct(v, total):
    return "%.3f%%" % (100.0 * v / total)

def _place(rect, crop):
    x, y, w, h = rect
    W, H = crop[2] - crop[0], crop[3] - crop[1]
    assert crop[0] <= x and crop[1] <= y and x + w <= crop[2] and y + h <= crop[3], (rect, crop)
    return {"anchor_from": "top_left", "anchor_to": "top_left",
            "offset": [_pct(x - crop[0], W), _pct(y - crop[1], H)], "size": [_pct(w, W), _pct(h, H)]}

def _spot(name, rect, crop, child, index, layer):
    """One tap spot / slot: a small stack_panel (a kind of panel that CAN hold form buttons) placed on the
    picture, with the one control in it tied to form button number `index`."""
    d = {"type": "stack_panel", "orientation": "horizontal", "collection_name": _COLL, "layer": layer}
    d.update(_place(rect, crop))
    d["controls"] = [{"c" + _NS + child: {"collection_index": index}}]
    return {name: d}

def _plain(name, rect, crop, child, layer):
    d = dict(_place(rect, crop)); d["layer"] = layer
    return {name + _NS + child: d}

def _gap(name):
    return {name: {"type": "panel", "size": [2, BAR_H]}}

def _bar(s):
    """The strip of real Minecraft buttons under the picture (their words are the form's button texts).
    Every size in it is fixed: it does not depend on anything else being laid out right."""
    kids = []
    if s["arrows"]:
        kids += [{"prev" + _NS + "cpui_bar_btn": {"size": [28, BAR_H], "collection_index": B_PREV}}, _gap("g0")]
    kids += [{"info" + _NS + "cpui_bar_btn": {"size": [info_width(s), BAR_H], "collection_index": B_INFO}}, _gap("g1")]
    if s["arrows"]:
        kids += [{"next" + _NS + "cpui_bar_btn": {"size": [28, BAR_H], "collection_index": B_NEXT}}, _gap("g2")]
    if s["make"]:
        kids += [{"make" + _NS + "cpui_bar_btn": {"size": [64, BAR_H], "collection_index": B_MAKE}}, _gap("g3")]
    kids += [{"exit" + _NS + "cpui_bar_exit": {"size": [24, BAR_H]}}]
    return {"bar": {"type": "stack_panel", "orientation": "horizontal", "collection_name": _COLL,
                    "anchor_from": "bottom_middle", "anchor_to": "bottom_middle", "offset": [0, -3],
                    "size": [BAR_W, BAR_H], "layer": 60, "controls": kids}}

# ================================ the live parts ================================
# FLAGS: what the script writes into the title after the screen marker. A flag is \u00a7<letter> followed by one
# or two \u00a7<value> (value = one character of HEX). Letters are never values, every letter comes at most
# once in a title, so "the title holds \u00a7g\u00a73" can only mean one thing.
#   every timed machine   \u00a7j\u00a70 nothing in it   \u00a7j\u00a71 running   \u00a7j\u00a72 done, the result waits
#                         \u00a7q...  only while running: how far it is (the picture goes on from there by itself)
#   Teapot                \u00a7g\u00a7<cups 0-4>   \u00a7h\u00a7<heat 0-9>   \u00a7s\u00a7<flames 0-3>   \u00a7q\u00a7<1 LOW, 2 MED, 3 HI>\u00a7<step, two digits 00-1f>
#   Coffee Machine        \u00a7m\u00a7<bars 0-a>
#   Microwave             \u00a7n\u00a7<0 off, 1 on>   \u00a7q\u00a7<whole seconds done, 0-e> (the clock then shows 15 minus that)
#   Water Filter          \u00a7q\u00a7<step, two digits 00-1f>
#   after a press         \u00a7t\u00a7<what>\u00a7<old value>\u00a7<new value>: this changed just now, show it moving
#                         (what: 1 water, 2 heat, 3 flames, 4 power bars, 5 the switch; only the pairs in MOVES)
FLAG = {"run": "j", "step": "q", "water": "g", "heat": "h", "flames": "s", "bars": "m", "on": "n", "move": "t",
        # the Vending Machine: the item picked, the two digits of PAY WITH DIAMONDS / YOU PAY and of CHANGE, a message
        "item": "v", "paid1": "w", "paid2": "x", "back1": "y", "back2": "z", "msg": "s"}
MOVE_KIND = {"water": 1, "heat": 2, "flames": 3, "bars": 4, "on": 5}
# the changes one press can make (old value, new value) - the script sends a "move" flag only for these
MOVES = {
    "teapot": {"water": [(c, c - 1) for c in range(1, TEA_WATER + 1)] + [(c, TEA_WATER) for c in range(TEA_WATER)],
               "heat": [(h, h + 3) for h in range(TEA_HEAT - 2)] + [(h, h - 1) for h in range(1, TEA_HEAT + 1)],
               "flames": [(f, f + 1) for f in range(3)] + [(f, f - 1) for f in range(1, 4)]},
    "coffee": {"bars": [(b, b - 1) for b in range(1, COF_POWER + 1)] + [(b, min(COF_POWER, b + 2)) for b in range(COF_POWER)]},
    "microwave": {"on": [(1, 0), (0, 1)]},
}

def flag(what, *values):
    return "\u00a7" + FLAG[what] + "".join("\u00a7" + HEX[v] for v in values)

def step_flag(k, tier=None):
    """Where a bar stands: step k as two digits (after the tier, for the Teapot)."""
    return flag("step", *(([tier] if tier else []) + [k // 16, k % 16]))

def step_flag1(k):
    """the same with one digit (the Vending Machine)"""
    return flag("step", k)

def move_flag(what, old, new):
    return flag("move", MOVE_KIND[what], old, new)

_TITLE = "('@' + #title_text)"       # the title with an @ in front: see point 2 of ui_json()

def _when(text):
    """Bindings: only there while the title holds `text`.
    Asked on ('@' + title): the game reads what "-" leaves AGAIN by its looks ("1v1" is then the number 1,
    "- x" an operator, and the rule ends as "Invalid expression" in the content log). With the @ in front it stays text
    for every title, also another add-on's. The same shape as the mcbe-dev wiki's measured check
    (not ((('@' + #text) - '[!]') = ('@' + #text))); mind the brackets - the game closes only ONE group at "))"."""
    return [{"binding_name": "#title_text", "binding_type": "global"},
            {"binding_type": "view", "source_property_name": "(not ((%s - '%s') = %s))" % (_TITLE, text, _TITLE),
             "target_property_name": "#visible"}]

def _state(name, flg, kids, layer=2):
    return {name: {"type": "panel", "size": list(_FULL), "layer": layer, "bindings": _when(flg), "controls": kids}}

def _piece(name, tex, box, crop, layer, **more):
    """One cut-out, drawn at the place (box = x0, y0, x1, y1 in Cam's picture) it was cut from."""
    d = {"type": "image", "texture": "textures/ui/cpui/" + tex, "layer": layer}
    d.update(_place((box[0], box[1], box[2] - box[0], box[3] - box[1]), crop)); d.update(more)
    return {name: d}

def _clipped(name, tex, box, crop, layer, keep, anim, **more):
    """A cut-out that the game uncovers or covers by itself: `keep` is the side that stays ("left": it shows from
    the left edge up to a line, and the line moves), `anim` a clip animation (see _Anims.clip). The three words
    with it are what Mojang's own clipped bars carry (clip_pixelperfect false: the line may stand between two
    of the picture's pixels; keep_ratio false: uncovered completely it fills its place exactly)."""
    return _piece(name, tex, box, crop, layer, clip_direction=keep, clip_ratio=anim, clip_pixelperfect=False,
                  keep_ratio=False, **more)

class _Anims:
    """The animations, made as they are asked for.
       after(t): invisible, there after t seconds.         unveil(t): a veil that lifts after t seconds.
       frame(t): the same as after(t), appearing faster (for a quick row of pictures: the switch).
       clip(t, a, b): the cut-away part goes from a to b in t seconds (1 = all hidden, 0 = all there).
       fade(t): there, gone after t seconds.             hold(t): there for t seconds, then fading away."""
    def __init__(self):
        self.defs = {"cpa_in": {"anim_type": "alpha", "duration": 0.1, "from": 0.0, "to": 1.0},
                     "cpa_snap": {"anim_type": "alpha", "duration": SNAP, "from": 0.0, "to": 1.0},
                     "cpa_out": {"anim_type": "alpha", "duration": FADE, "from": 1.0, "to": 0.0},
                     "cpa_lift": {"anim_type": "alpha", "duration": 0.2, "from": 1.0 - GHOST, "to": 0.0}}
    @staticmethod
    def _ms(seconds):
        """whole milliseconds, rounded UP: a piece may come a blink late, never early"""
        ms = int(math.ceil(seconds * 1000 - 1e-6)); assert ms > 0
        return ms
    def _chain(self, kind, seconds, start, last):
        ms = self._ms(seconds)
        a, b = "cpa_%s%d" % (kind, ms), "cpa_%sw%d" % (kind, ms)
        self.defs[a] = {"anim_type": "alpha", "duration": 0.0, "from": start, "to": start, "next": _NS + b}
        self.defs[b] = {"anim_type": "wait", "duration": ms / 1000.0, "next": _NS + last}
        return _NS + a
    def after(self, seconds): return self._chain("a", seconds, 0.0, "cpa_in")
    def frame(self, seconds): return self._chain("s", seconds, 0.0, "cpa_snap")      # one picture of a quick row of pictures
    def unveil(self, seconds): return self._chain("v", seconds, 1.0 - GHOST, "cpa_lift")
    def clip(self, seconds, start, end, easing="linear"):
        ms = self._ms(seconds); assert 0.0 <= start <= 1.0 and 0.0 <= end <= 1.0 and start != end
        assert abs(start * 100000 - round(start * 100000)) < 1e-6, "a start that five decimals cannot say exactly: %r" % start
        name = "cpa_c%d_%d_%d%s" % (ms, int(round(start * 100000)), int(round(end * 100000)), "" if easing == "linear" else "_" + easing)
        self.defs[name] = {"anim_type": "clip", "easing": easing, "duration": ms / 1000.0, "from": round(start, 5), "to": round(end, 5)}
        return _NS + name
    def hold(self, seconds): return self._chain("h", seconds, 1.0, "cpa_out")        # there, and fading away after `seconds`
    def fade(self, seconds):
        ms = self._ms(seconds)
        self.defs["cpa_f%d" % ms] = {"anim_type": "alpha", "easing": "linear", "duration": ms / 1000.0, "from": 1.0, "to": 0.0}
        return _NS + "cpa_f%d" % ms

def _icon():
    """The picture of a form button (= the icon of the game's own form button)."""
    return {"type": "image", "size": ["86%", "86%"], "bindings": [
        {"binding_name": "#form_button_texture", "binding_name_override": "#texture",
         "binding_type": "collection", "binding_collection_name": _COLL, "binding_condition": _ALWAYS},
        {"binding_name": "#form_button_texture_file_system", "binding_name_override": "#texture_file_system",
         "binding_type": "collection", "binding_collection_name": _COLL, "binding_condition": _ALWAYS},
        {"binding_type": "view", "source_property_name": "(not ((#texture = '') or (#texture = 'loading')))",
         "target_property_name": "#visible", "binding_condition": _ALWAYS}]}

_EYE = {"disable_anim_fast_forward": True}   # for a move that is only for the eye: begin at the first drawn frame
VEIL_LAYER = 32              # in the picture: above a slot's item (31), under its tap button (33)
def _veil(name, tex, s, crop, layer, alpha, flg=None):
    """What makes the dish in the result slot a ghost: Cam's own empty slot, drawn over the dish at 60 percent.
    (The same look as the dish itself drawn at 40 percent - but one plain picture instead of a second slot.)"""
    x, y, w, h = s["out"]
    more = {"bindings": _when(flg)} if flg else {}
    return _piece(name, tex, (x, y, x + w, y + h), crop, layer, alpha=alpha, **more)

# ---- the cut-outs. `im` is Cam's whole picture; every function returns a copy of one part of it with some of
# ---- his own pixels moved or repeated. Boxes are (x0, y0, x1, y1) in his picture, x1 / y1 not included.
def _stretch(im, box, size):
    from PIL import Image
    return im.crop(box).resize(size, Image.NEAREST)

TP_GAUGE, TP_G_X, TP_G_TOP, TP_G_SURF, TP_G_BOTTOM, TP_G_CUP = (266, 165, 322, 320), (273, 313), 173, (181, 188), 313, 31
def cut_teapot_water(im, cups):
    """The tank with `cups` of 4. His tank: a grey band on top (the empty part), 7 rows where grey turns
    to blue (the surface), then water. Less water = his grey rows repeated further down + his surface there."""
    p = im.crop(TP_GAUGE); ox, oy = TP_GAUGE[:2]; x0, x1 = TP_G_X
    if cups >= TEA_WATER: return p                         # full: his picture as it is
    surf = tp_level(cups)
    p.paste(_stretch(im, (x0, 177, x1, 178), (x1 - x0, surf - TP_G_TOP)), (x0 - ox, TP_G_TOP - oy))
    if cups: p.paste(im.crop((x0, TP_G_SURF[0], x1, TP_G_SURF[1])), (x0 - ox, surf - oy))
    return p

def tp_level(cups):
    """The row of his picture where the water begins when the tank holds `cups`."""
    return TP_G_SURF[0] + (TEA_WATER - cups) * TP_G_CUP if cups else TP_G_BOTTOM

def cut_teapot_water_move(im, old, new):
    """For the glide from `old` to `new` cups: (box, picture, side that stays). The picture is the rows of the
    tank that differ between the two, as they look with `old` cups. It is drawn over the tank with `new` cups
    and cut away from the side the water leaves - the level moves, and his surface rows show last."""
    x0, x1 = TP_G_X; a, b = sorted((tp_level(old), tp_level(new)))
    if TEA_WATER in (old, new): a = TP_G_TOP               # (above the water of a full tank his picture has rows of its own)
    b = min(TP_G_BOTTOM, b + TP_G_SURF[1] - TP_G_SURF[0])
    pic = cut_teapot_water(im, old).crop((x0 - TP_GAUGE[0], a - TP_GAUGE[1], x1 - TP_GAUGE[0], b - TP_GAUGE[1]))
    return (x0, a, x1, b), pic, ("down" if new < old else "up")

TP_FLAMES, TP_FLAME_X, TP_FLAME_Y, TP_FLAME_BG = (322, 331, 388, 395), [(326, 346), (346, 364), (364, 386)], (335, 392), 298
def cut_teapot_flames(im, flames):
    """Only the first `flames` of his three flames: the others are covered with his own empty panel
    (the same rows, taken a little to the left where nothing is painted)."""
    p = im.crop(TP_FLAMES); ox, oy = TP_FLAMES[:2]
    for i, (x0, x1) in enumerate(TP_FLAME_X):
        if i >= flames:
            p.paste(im.crop((TP_FLAME_BG, TP_FLAME_Y[0], TP_FLAME_BG + x1 - x0, TP_FLAME_Y[1])), (x0 - ox, TP_FLAME_Y[0] - oy))
    return p

TP_HEAT, TP_HEAT_IN, TP_HEAT_SRC = (471, 356, 555, 389), (479, 367, 547, 381), (356, 358)
def cut_teapot_heat(im, heat):
    """The LOW MED HI bar filled up to `heat` of 9. The filling is one column of his middle flame, repeated."""
    p = im.crop(TP_HEAT); x0, y0, x1, y1 = TP_HEAT_IN
    w = tp_heat_w(heat)
    sx, sy = TP_HEAT_SRC
    if w: p.paste(_stretch(im, (sx, sy, sx + 1, sy + y1 - y0), (w, y1 - y0)), (x0 - TP_HEAT[0], y0 - TP_HEAT[1]))
    return p

def tp_heat_w(heat):
    """How many columns of that bar are filled at `heat`."""
    return int(round((TP_HEAT_IN[2] - TP_HEAT_IN[0]) * heat / float(TEA_HEAT)))

def cut_teapot_heat_move(im, old, new):
    """For the glide from `old` to `new` heat: (box, picture, side that stays) - the columns of the bar that
    differ, as they look at `old`; drawn over the bar at `new` and cut away toward the side that stays."""
    x0, y0, x1, y1 = TP_HEAT_IN; a, b = sorted((tp_heat_w(old), tp_heat_w(new)))
    pic = cut_teapot_heat(im, old).crop((x0 + a - TP_HEAT[0], y0 - TP_HEAT[1], x0 + b - TP_HEAT[0], y1 - TP_HEAT[1]))
    return (x0 + a, y0, x0 + b, y1), pic, ("right" if new > old else "left")

TP_BREW, TP_BREW_IN, TP_BREW_SRC = (565, 273, 691, 302), (573, 281, 683, 295), (295, 250)
def cut_teapot_brew(im, step):
    """The bar under the arrow filled up to `step` of TEA_STEPS. The filling is one column of his tank water, repeated."""
    p = im.crop(TP_BREW); x0, y0, x1, y1 = TP_BREW_IN
    w = int(round((x1 - x0) * step / float(TEA_STEPS)))
    sx, sy = TP_BREW_SRC
    if w: p.paste(_stretch(im, (sx, sy, sx + 1, sy + y1 - y0), (w, y1 - y0)), (x0 - TP_BREW[0], y0 - TP_BREW[1]))
    return p

def cut_teapot_fill(im):
    """Only the filling of that bar, all of it: the game uncovers it from the left while a tea brews."""
    x0, y0, x1, y1 = TP_BREW_IN; ox, oy = TP_BREW[:2]
    return cut_teapot_brew(im, TEA_STEPS).crop((x0 - ox, y0 - oy, x1 - ox, y1 - oy))

CF_POWER, CF_X, CF_CELL, CF_H, CF_LIT = (794, 212, 864, 508), (806, 854), [228, 256, 284, 311, 339, 367, 394, 421, 449, 477], 27, 5
def cut_coffee_power(im, bars):
    """The POWER meter with the top `bars` of 10 lit. His picture has the top 5 lit: a bar that must be lit is
    a copy of one of his lit bars, a bar that must be dark a copy of one of his dark bars. His last bar is
    drawn thinner than the others, so its lit copy is the top and bottom rows of a lit bar."""
    p = im.crop(CF_POWER); ox, oy = CF_POWER[:2]
    cell = lambda k: (CF_X[0], CF_CELL[k - 1], CF_X[1], CF_CELL[k - 1] + CF_H)
    for k in range(1, COF_POWER + 1):
        if (k <= CF_LIT) == (k <= bars): continue
        if k > bars: src = im.crop(cell(min(k + CF_LIT, COF_POWER - 1)))            # a dark one
        elif k < COF_POWER: src = im.crop(cell(k - CF_LIT + 1))                       # a lit one (his bars 2-5: bar 1 has a glint beside it)
        else:                                                                         # the thin last one
            from PIL import Image
            full = im.crop(cell(CF_LIT)); src = Image.new(full.mode, (full.width, 17))
            src.paste(full.crop((0, 0, full.width, 9)), (0, 0)); src.paste(full.crop((0, 19, full.width, 27)), (0, 9))
        p.paste(src, (CF_X[0] - ox, CF_CELL[k - 1] - oy))
    return p

# ---- the Microwave's clock. His display is a real seven-bar one: every digit place has seven bars and each bar
# ---- is either lit or dark. His 00:15 shows both kinds of nearly every bar, so every other digit can be put
# ---- together from his own lit and dark bars - nothing is painted new and nothing is recoloured.
MW_SCREEN = (944, 323, 1350, 482)                          # the dark glass of the clock
MW_CW, MW_CH = 84, 136                                     # one digit place (the bars start 8 pixels inside it)
MW_AT = [(961, 336), (1045, 336), (1164, 336), (1249, 336)]   # where the four digits 0 0 : 1 5 sit
MW_GLASS, MW_DARK_X = (951, 331, 1343, 475), 950           # the glass around the digits and the dots; a column of plain dark glass
MW_GLOW = 8                                                # a copied digit fades into the glass over this many pixels
MW_LIT = 150                                               # green above this = a lit bar
#   bars:  a = top, b = top right, c = bottom right, d = bottom, e = bottom left, f = top left, g = middle
MW_BARS = {0: "abcdef", 1: "bc", 2: "abdeg", 3: "abcdg", 4: "bcfg", 5: "acdfg", 6: "acdefg", 7: "abc", 8: "abcdefg", 9: "abcdfg"}
_BARS = "abcdefg"
_NEAR = {"a": "fb", "b": "agc", "c": "bgd", "d": "ec", "e": "fgd", "f": "age", "g": "fbec"}   # the bars a bar touches
_FLIP = {"a": "a", "b": "f", "c": "e", "d": "d", "e": "c", "f": "b", "g": "g"}                # left <-> right

def _fade_in(new, there, rim):
    """`new` laid over `there`: at the outermost pixels it is what is there, `rim` pixels further in it is all new,
    so no box shows around a copied part."""
    from PIL import Image
    w, h = new.size
    mask = Image.new("L", (w, h), 0)
    for i in range(rim + 1):
        mask.paste(int(round(255.0 * i / rim)), (i, i, w - i, h - i))
    return Image.composite(new, there, mask)

class _Clock:
    """Digits for his clock, made of his own bars.
    He painted three digits: 0, 1 and 5. Each of them, and each of them mirrored left to right, is a picture of
    all seven bars: six pictures. For a digit he did not paint, every bar (with the glass around it) is taken
    from the picture where that bar is in the wanted state - lit or dark - and the bars it touches look most
    like the wanted digit. 0, 1 and 5 come out as his own pixels untouched; 2 is his 5 mirrored."""
    def __init__(self, im):
        from PIL import Image
        from collections import deque
        self.im = im
        cell = lambda k: im.crop((MW_AT[k][0], MW_AT[k][1], MW_AT[k][0] + MW_CW, MW_AT[k][1] + MW_CH))
        zero, one, five = cell(1), cell(2), cell(3)                  # his second 0, his 1, his 5
        self.one = one
        self.src = []                                                # (lit bars, pixels)
        for pic, lit in ((five, MW_BARS[5]), (one, MW_BARS[1]), (zero, MW_BARS[0])):
            self.src.append((set(lit), pic.load(), pic))
            flipped = pic.transpose(Image.FLIP_LEFT_RIGHT)
            self.src.append((set(_FLIP[b] for b in lit), flipped.load(), flipped))
        # where the bars are: the six lit ones of his 0, and the middle one from his 5
        def lit_parts(pic):
            px, seen, parts = pic.load(), set(), []
            for y in range(MW_CH):
                for x in range(MW_CW):
                    if (x, y) in seen or px[x, y][1] <= MW_LIT: continue
                    q, part = deque([(x, y)]), []; seen.add((x, y))
                    while q:
                        cx, cy = q.popleft(); part.append((cx, cy))
                        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                            if 0 <= nx < MW_CW and 0 <= ny < MW_CH and (nx, ny) not in seen and px[nx, ny][1] > MW_LIT:
                                seen.add((nx, ny)); q.append((nx, ny))
                    if len(part) > 100: parts.append(part)
            return parts
        mid = lambda part: (sum(p[0] for p in part) / float(len(part)), sum(p[1] for p in part) / float(len(part)))
        bar = {}
        for part in lit_parts(zero):
            mx, my = mid(part)
            name = "a" if my < 30 else "d" if my > MW_CH - 30 else ("f" if mx < MW_CW / 2 else "b") if my < MW_CH / 2 else ("e" if mx < MW_CW / 2 else "c")
            assert name not in bar, "his 0 no longer has six separate bars"
            bar[name] = part
        middle = [part for part in lit_parts(five) if abs(mid(part)[1] - MW_CH / 2.0) < 12 and abs(mid(part)[0] - MW_CW / 2.0) < 12]
        assert len(bar) == 6 and len(middle) == 1, "the clock's bars were not found where they used to be"
        bar["g"] = middle[0]
        for part in bar.values():                                    # every bar lies wholly inside the part that is copied
            assert all(MW_GLOW <= x < MW_CW - MW_GLOW and MW_GLOW <= y < MW_CH - MW_GLOW for x, y in part)
        # how much each bar counts at each pixel: all of it on the bar itself, less and less further away
        # (1 / (distance + 1)^4), so between two bars the two pictures run into each other without a seam
        self.weight = []
        for b in _BARS:
            dist = [[None] * MW_CW for _ in range(MW_CH)]; q = deque()
            for x, y in bar[b]: dist[y][x] = 0; q.append((x, y))
            while q:
                x, y = q.popleft()
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1), (x + 1, y + 1), (x - 1, y - 1), (x + 1, y - 1), (x - 1, y + 1)):
                    if 0 <= nx < MW_CW and 0 <= ny < MW_CH and dist[ny][nx] is None: dist[ny][nx] = dist[y][x] + 1; q.append((nx, ny))
            self.weight.append([[10 ** 12 // (d + 1) ** 4 for d in row] for row in dist])
    def box(self, k):
        return (MW_AT[k][0], MW_AT[k][1], MW_AT[k][0] + MW_CW, MW_AT[k][1] + MW_CH)
    def digit(self, lit):
        """One digit place with exactly the bars `lit` on."""
        from PIL import Image
        lit = set(lit)
        def fits(i, b):                                              # how well picture i suits bar b
            have = self.src[i][0]
            return (sum((n in have) == (n in lit) for n in _NEAR[b]), sum((n in have) == (n in lit) for n in _BARS), -i)
        pick = []
        for b in _BARS:
            ok = [i for i in range(len(self.src)) if (b in self.src[i][0]) == (b in lit)]
            pick.append(max(ok, key=lambda i: fits(i, b)))
        if len(set(pick)) == 1: return self.src[pick[0]][2].copy()   # one of his own digits (or its mirror image), untouched
        out = Image.new("RGB", (MW_CW, MW_CH)); px = out.load()
        for y in range(MW_CH):
            for x in range(MW_CW):
                r = g = bl = n = 0
                for k in range(7):
                    w = self.weight[k][y][x]; p = self.src[pick[k]][1][x, y]
                    r += w * p[0]; g += w * p[1]; bl += w * p[2]; n += w
                px[x, y] = ((2 * r + n) // (2 * n), (2 * g + n) // (2 * n), (2 * bl + n) // (2 * n))
        return out
    def dark(self):
        """A digit place with no bar on: the left half of his 1 (its bars are all dark), and the same half mirrored."""
        from PIL import Image
        out = self.one.copy()
        out.paste(self.one.transpose(Image.FLIP_LEFT_RIGHT).crop((MW_CW // 2, 0, MW_CW, MW_CH)), (MW_CW // 2, 0))
        return out
    def on(self, k, digit):
        """A digit put on digit place k of his clock."""
        return _fade_in(digit, self.im.crop(self.box(k)), MW_GLOW)

def cut_microwave_dark(im, clock):
    """His clock switched off: the glass plain dark (one column of his own dark glass, repeated - so the two dots
    and the glow of the lit bars are gone) and on every digit place his own dark bars."""
    p = im.crop(MW_SCREEN); ox, oy = MW_SCREEN[:2]
    x0, y0, x1, y1 = MW_GLASS
    glass = _stretch(im, (MW_DARK_X, y0, MW_DARK_X + 1, y1), (x1 - x0, y1 - y0))
    assert max(hi for lo, hi in glass.getextrema()) < 70, "the column taken as plain dark glass is not dark"
    p.paste(_fade_in(glass, im.crop(MW_GLASS), 4), (x0 - ox, y0 - oy))
    dark = clock.dark()
    for k in range(4):
        x, y = MW_AT[k][0] - ox, MW_AT[k][1] - oy
        p.paste(_fade_in(dark, p.crop((x, y, x + MW_CW, y + MW_CH)), MW_GLOW), (x, y))
    return p

#   his switch, left to right: frame | knob 1694..1762 | the knob's shadow 1763..1770 | the empty half 1771..1835 | frame
#   top to bottom: 864..933 the switch itself, 934..949 the frame under it and the strip below that (dark under the knob)
MW_SWITCH, MW_SW_Y, MW_KNOB_X, MW_EMPTY_X, MW_SW_IN = (1680, 850, 1859, 955), (864, 950), (1694, 1763), (1771, 1836), (1694, 1837)
def cut_microwave_off(im):
    """His switch with the knob on the other side. The knob (with what lies under it) moves to the right end; the
    rest becomes his empty half, a little wider than he painted it (its columns repeated)."""
    p = im.crop(MW_SWITCH); ox, oy = MW_SWITCH[:2]; y0, y1 = MW_SW_Y
    knob = im.crop((MW_KNOB_X[0], y0, MW_KNOB_X[1], y1))
    at = MW_SW_IN[1] - knob.width
    p.paste(_stretch(im, (MW_EMPTY_X[0], y0, MW_EMPTY_X[1], y1), (at - MW_SW_IN[0], y1 - y0)), (MW_SW_IN[0] - ox, y0 - oy))
    p.paste(knob, (at - ox, y0 - oy))
    return p

def cut_microwave_switch(im, pos):
    """His switch with the knob `pos` of the way over (0 = as he painted it, 1 = at the other side): the
    in-between pictures of the slide. Left of the knob is his empty half, right of it his own shadow of the
    knob and then his empty half again (its columns repeated to the width that is free)."""
    p = im.crop(MW_SWITCH)
    if pos <= 0: return p
    ox, oy = MW_SWITCH[:2]; y0, y1 = MW_SW_Y
    knob = im.crop((MW_KNOB_X[0], y0, MW_KNOB_X[1], y1))
    shade = im.crop((MW_KNOB_X[1], y0, MW_EMPTY_X[0], y1))
    empty = lambda w: _stretch(im, (MW_EMPTY_X[0], y0, MW_EMPTY_X[1], y1), (w, y1 - y0))
    at = MW_SW_IN[0] + int(round((MW_SW_IN[1] - knob.width - MW_SW_IN[0]) * min(1.0, pos)))
    if at > MW_SW_IN[0]: p.paste(empty(at - MW_SW_IN[0]), (MW_SW_IN[0] - ox, y0 - oy))
    right = at + knob.width; room = MW_SW_IN[1] - right
    if room > 0:
        sh = min(room, shade.width)
        p.paste(shade.crop((0, 0, sh, shade.height)), (right - ox, y0 - oy))
        if room > sh: p.paste(empty(room - sh), (right + sh - ox, y0 - oy))
    p.paste(knob, (at - ox, y0 - oy))
    return p

WF_BAR, WF_IN, WF_BLUE_END, WF_EDGE, WF_BLUE_SRC, WF_DARK_SRC = (80, 778, 993, 873), (99, 796, 973, 857), 604, 11, 300, 606
def cut_filter_bar(im, step):
    """The "Filtering..." bar filled up to `step` of WF_STEPS. His bar is blue up to the middle and dark after it:
    the dark is one of his dark columns repeated to the left, the blue his own left edge + one of his blue
    columns repeated up to the step."""
    p = im.crop(WF_BAR); ox, oy = WF_BAR[:2]; x0, y0, x1, y1 = WF_IN
    w = int(round((x1 - x0) * step / float(WF_STEPS)))
    p.paste(_stretch(im, (WF_DARK_SRC, y0, WF_DARK_SRC + 1, y1), (WF_BLUE_END - x0, y1 - y0)), (x0 - ox, y0 - oy))
    if w:
        e = min(w, WF_EDGE)
        p.paste(im.crop((x0, y0, x0 + e, y1)), (x0 - ox, y0 - oy))
        if w > e: p.paste(_stretch(im, (WF_BLUE_SRC, y0, WF_BLUE_SRC + 1, y1), (w - e, y1 - y0)), (x0 + e - ox, y0 - oy))
    return p

def cut_filter_fill(im):
    """Only the filling of that bar, all of it: the game uncovers it from the left while the water runs through."""
    x0, y0, x1, y1 = WF_IN; ox, oy = WF_BAR[:2]
    return cut_filter_bar(im, WF_STEPS).crop((x0 - ox, y0 - oy, x1 - ox, y1 - oy))

WF_TEXT, WF_TEXT_SRC = (81, 690, 501, 770), 540
def cut_filter_notext(im):
    """The place of his "Filtering..." with nothing written there: one column of his own empty panel from beside
    the words, repeated across them. (The outermost pixels stay as they are.)"""
    p = im.crop(WF_TEXT); x0, y0, x1, y1 = WF_TEXT
    col = im.crop((WF_TEXT_SRC, y0 + 1, WF_TEXT_SRC + 1, y1 - 1))
    assert all(hi - lo <= 8 for lo, hi in col.getextrema()), "the column taken as empty panel is not plain"
    ring = [p.getpixel((x, y)) for x in range(p.width) for y in (0, p.height - 1)] + [p.getpixel((x, y)) for y in range(p.height) for x in (0, p.width - 1)]
    assert all(max(abs(a - b) for a, b in zip(q, col.getpixel((0, 0)))) <= 10 for q in ring), "the words reach the edge of the part that is covered"
    from PIL import Image
    p.paste(col.resize((x1 - x0 - 2, y1 - y0 - 2), Image.NEAREST), (1, 1))
    return p

def live_parts(s, im, crop, A):
    """The live parts of one screen: ({texture name: picture}, [controls for the picture]).
    Layers inside the picture (a piece inside a state adds the state's layer to its own):
      1 Cam's picture   3 what a state shows   5-6 what moves over it   21-29 the Microwave switched off / its switch sliding
      30 the slots (31 the item in one, 32 the veil over a result that is not ready, 33 its tap button)   40 tap spots"""
    key, tex, kids = s["key"], {}, []
    def cut(name, pic):
        tex[key + "_" + name] = pic; return key + "_" + name
    def glide(name, what, old, new, cutter):                                 # a level that moves to its new place after a press
        box, pic, keep = cutter(im, old, new)
        return _clipped("%s%d_%d" % (name, old, new), cut("%s%d_%d" % (name, old, new), pic), box, crop, 6, keep,
                        A.clip(MOVE, 0.0, 1.0, "out_cubic"), bindings=_when(move_flag(what, old, new)), **_EYE)
    def fade(name, what, old, new, pic, box):                                # the old look, fading away over the new one
        return _piece("%s%d_%d" % (name, old, new), pic, box, crop, 6, alpha=A.fade(FADE), bindings=_when(move_flag(what, old, new)), **_EYE)
    if s.get("timed") and s.get("out"):
        x, y, w, h = s["out"]
        veil = cut("veil", im.crop((x, y, x + w, y + h)))                    # his empty result slot
    if key == "teapot":
        for c in range(TEA_WATER):                                           # full = his picture as it is
            kids.append(_state("water%d" % c, flag("water", c), [_piece("p", cut("w%d" % c, cut_teapot_water(im, c)), TP_GAUGE, crop, 1)]))
        flames = [cut("f%d" % f, cut_teapot_flames(im, f)) for f in range(4)]
        for f in range(3):                                                   # 3 flames = his picture as it is
            kids.append(_state("flames%d" % f, flag("flames", f), [_piece("p", flames[f], TP_FLAMES, crop, 1)]))
        for h in range(1, TEA_HEAT + 1):                                     # empty bar = his picture as it is
            kids.append(_state("heat%d" % h, flag("heat", h), [_piece("p", cut("h%d" % h, cut_teapot_heat(im, h)), TP_HEAT, crop, 1)]))
        kids.append(_veil("idle", veil, s, crop, VEIL_LAYER, 1.0 - GHOST, flag("run", 0)))
        kids.append(_state("done", flag("run", 2), [_piece("p", cut("bfull", cut_teapot_brew(im, TEA_STEPS)), TP_BREW, crop, 1)]))
        fill = cut("fill", cut_teapot_fill(im))
        for t, secs in enumerate(TEA_SECS):                                  # brewing: the bar goes on from step k0 ...
            for k0 in range(TEA_STEPS):
                rest, fl = 1.0 - k0 / float(TEA_STEPS), step_flag(k0, t + 1)
                kids.append(_clipped("bar%d_%02d" % (t + 1, k0), fill, TP_BREW_IN, crop, 5, "left",
                                     A.clip(secs * rest, rest, 0.0), bindings=_when(fl)))
                kids.append(_veil("veil%d_%02d" % (t + 1, k0), veil, s, crop, VEIL_LAYER, A.unveil(secs * rest), fl))   # ... and then the tea is there
        for old, new in MOVES[key]["water"]: kids.append(glide("wm", "water", old, new, cut_teapot_water_move))
        for old, new in MOVES[key]["heat"]: kids.append(glide("hm", "heat", old, new, cut_teapot_heat_move))
        for old, new in MOVES[key]["flames"]: kids.append(fade("fm", "flames", old, new, flames[old], TP_FLAMES))
    elif key == "coffee":
        power = [cut("p%d" % b, cut_coffee_power(im, b)) for b in range(COF_POWER + 1)]
        for b in range(COF_POWER + 1):
            if b != CF_LIT:                                                  # 5 bars = his picture as it is
                kids.append(_state("power%d" % b, flag("bars", b), [_piece("p", power[b], CF_POWER, crop, 1)]))
        for old, new in MOVES[key]["bars"]: kids.append(fade("pm", "bars", old, new, power[old], CF_POWER))
    elif key == "microwave":
        C = _Clock(im)
        ones = [cut("d4_%d" % v, C.on(3, C.digit(MW_BARS[v]))) for v in range(10)]    # the last digit, 0-9 (the 5 is his own, untouched)
        ten0 = cut("d3_0", C.on(2, C.digit(MW_BARS[0])))                               # the digit before it as 0 (the 1 is his own)
        box3, box4 = C.box(2), C.box(3)
        off = cut_microwave_off(im)
        assert cut_microwave_switch(im, 1.0).tobytes() == off.tobytes(), "the slide must end exactly at the switched-off picture"
        slide = [cut("sw%d" % i, cut_microwave_switch(im, i / float(SLIDE_PICS + 1))) for i in range(SLIDE_PICS + 1)] + [cut("off", off)]
        kids.append(_state("off", flag("on", 0), [_piece("clock", cut("dark", cut_microwave_dark(im, C)), MW_SCREEN, crop, 1),
                                                   _piece("switch", slide[-1], MW_SWITCH, crop, 1)], layer=20))
        for old, new in MOVES[key]["on"]:                                    # the switch slides: the old place, five in between, the new place
            order = slide if new == 0 else slide[::-1]
            pics = [_piece("f0", order[0], MW_SWITCH, crop, 1)]
            pics += [_piece("f%d" % i, order[i], MW_SWITCH, crop, 1 + i, alpha=A.frame(SLIDE * i / (SLIDE_PICS + 1.0)), **_EYE)
                     for i in range(1, SLIDE_PICS + 2)]
            kids.append(_state("sw%d_%d" % (old, new), move_flag("on", old, new), pics, layer=22))
        kids.append(_state("idle", flag("run", 0), [_veil("veil", veil, s, crop, VEIL_LAYER - 2, 1.0 - GHOST)]))
        kids.append(_state("done", flag("run", 2), [_piece("d3", ten0, box3, crop, 1), _piece("d4", ones[0], box4, crop, 1)]))
        for e in range(MW_SECS):                                             # opened after e whole seconds: the clock shows 15 - e ...
            run = []
            for k in range(max(e, 1), MW_SECS + 1):                          # ... and after k seconds 15 - k (00:15 is his picture itself)
                left = MW_SECS - k
                wait = {} if k == e else {"alpha": A.after(k - e)}
                run.append(_piece("s%02d" % left, ones[left % 10], box4, crop, 1 + k - e, **wait))
                if left == 9 or (k == e and left < 9): run.append(_piece("t", ten0, box3, crop, 1, **wait))   # 00:10 -> 00:09
            run.append(_veil("veil", veil, s, crop, VEIL_LAYER - 2, A.unveil(MW_SECS - e)))
            kids.append(_state("run%d" % e, flag("step", e), run))
    elif key in ("vending", "vending_run"):
        D = VA.Digits(im)
        def number(name, box, at, src_x, painted):                           # the two digit places of a number; `painted` = what his picture shows there
            for place in (0, 1):
                for d in list(range(10)) + ([BLANK_DIGIT] if place else []):
                    if d == painted[place] or (key == "vending_run" and name == "paid" and place == 0 and d == 0): continue     # (nothing costs 0)
                    pic, b = VA.digit(im, D, box, at, place, None if d == BLANK_DIGIT else d, src_x)
                    kids.append(_piece("%s%d_%d" % (name, place + 1, d), cut("%s%d_%d" % (name, place + 1, d), pic), b, crop, 3 + place, bindings=_when(flag("%s%d" % (name, place + 1), d))))
        at_box = lambda pic, x, y: (x, y, x + pic.width, y + pic.height)
        if key == "vending":
            grey = VA.row(im, 0, False); first = cut("row0", grey)
            for k in range(1, 5):                                            # the first item picked = his picture as it is
                r, y = VA.row(im, k, True), VA.ROW_Y[k][0]; v = VA.view(im, k); pr = VA.clean(im, VA.PRICE, VA.PRICE[2] - 2)
                for i, c in enumerate(str(VA.PRICES[k])): D.put(pr, (VA.PRICE_AT[0] - VA.PRICE[0] + VA.STEP * i, VA.PRICE_AT[1] - VA.PRICE[1]), int(c), shadow=(70, 70, 70))
                kids.append(_state("item%d" % k, flag("item", k), [
                    _piece("r0", first, at_box(grey, VA.ROW_X[0], VA.ROW_Y[0][0]), crop, 1), _piece("r", cut("row%d" % k, r), at_box(r, VA.ROW_X[0], y), crop, 1),
                    _piece("v", cut("view%d" % k, v), VA.VIEW, crop, 1), _piece("p", cut("price%d" % k, pr), VA.PRICE, crop, 1)]))
            number("paid", VA.CREDIT, VA.CREDIT_AT, VA.CREDIT[2] - 1, (2, 0)); number("back", VA.CHANGE, VA.CHANGE_AT, VA.CHANGE[2] - 1, (0, BLANK_DIGIT))
            for n in (1, 2):                                                 # his messages: there, and gone after a moment ("Item sold out" never happens)
                kids.append(_piece("msg%d" % n, cut("msg%d" % n, VA.message(im, n)), VA.MSG_BOX, crop, 6, alpha=A.hold(VEND_SHOW), bindings=_when(flag("msg", n)), **_EYE))
        else:
            for k in range(1, 5):
                kids.append(_state("item%d" % k, flag("item", k), [_piece("t", cut("top%d" % k, VA.run_item(im, k, False)), VA.RUN_TOP, crop, 1),
                                                                    _piece("s", cut("slot%d" % k, VA.run_item(im, k, True)), VA.RUN_SLOT, crop, 1)]))
            number("paid", VA.PAY, VA.PAY_AT, VA.PAY[2] - 1, (1, 0)); number("back", VA.BACK, VA.BACK_AT, VA.BACK[2] - 1, (5, BLANK_DIGIT))
            kids.append(_piece("empty", cut("empty", VA.clean(im, VA.RUN_BAR, 600)), VA.RUN_BAR, crop, 3, bindings=_when(flag("run", 1))))
            fill, one = cut("fill", VA.bar_fill(im)), cut("one", VA.one_second(im))
            for k0 in range(VEND_STEPS):                                     # the bar goes on from step k0; after the first second it says 1s
                rest, fl = 1.0 - k0 / float(VEND_STEPS), step_flag1(k0); late = VEND_SECS * rest - 1.0
                kids.append(_clipped("bar%d" % k0, fill, VA.RUN_BAR, crop, 5, "left", A.clip(VEND_SECS * rest, rest, 0.0), bindings=_when(fl)))
                kids.append(_piece("one%d" % k0, one, VA.RUN_SECS, crop, 5, bindings=_when(fl), **({"alpha": A.after(late)} if late > 0 else {})))
    elif key == "water_filter":
        empty, full = cut("b0", cut_filter_bar(im, 0)), cut("bfull", cut_filter_bar(im, WF_STEPS))
        fill = cut("fill", cut_filter_fill(im))
        blank = cut("notext", cut_filter_notext(im))                         # "Filtering..." is only there while it filters
        kids.append(_state("idle", flag("run", 0), [_piece("p", empty, WF_BAR, crop, 1), _piece("t", blank, WF_TEXT, crop, 1)]))
        kids.append(_state("done", flag("run", 2), [_piece("p", full, WF_BAR, crop, 1), _piece("t", blank, WF_TEXT, crop, 1)]))
        kids.append(_state("run", flag("run", 1), [_piece("p", empty, WF_BAR, crop, 1)]))
        for k0 in range(WF_STEPS):                                           # filtering: the bar goes on from step k0 ...
            rest, fl = 1.0 - k0 / float(WF_STEPS), step_flag(k0)
            kids.append(_clipped("bar%02d" % k0, fill, WF_IN, crop, 5, "left", A.clip(WF_SECS * rest, rest, 0.0), bindings=_when(fl)))
            kids.append(_piece("t%02d" % k0, blank, WF_TEXT, crop, 5, alpha=A.after(WF_SECS * rest), bindings=_when(fl)))   # ... full: the words go
    return tex, kids

def live_table(s):
    """The same numbers for the script."""
    key = s["key"]
    t = None
    if key == "teapot": t = {"water": TEA_WATER, "heat": TEA_HEAT, "secs": TEA_SECS, "steps": TEA_STEPS, "digits": 2}
    if key == "coffee": t = {"bars": COF_POWER, "start": CF_LIT}
    if key == "microwave": t = {"secs": [MW_SECS], "steps": MW_SECS, "digits": 1}
    if key == "water_filter": t = {"secs": [WF_SECS], "steps": WF_STEPS, "digits": 2}
    if t is not None:                    # what one press can change: {what: {kind: its number in the flag, pairs: ["old>new", ...]}}
        t["moves"] = dict((what, {"kind": MOVE_KIND[what], "pairs": ["%d>%d" % p for p in pairs]})
                          for what, pairs in sorted(MOVES.get(key, {}).items()))
    return t

def _screen(s, size, live_kids):
    assert s["kind"] == "store" or s.get("out") or not s.get("ings"), "ingredient slots are numbered after the result slot"
    crop = s["crop"] or (0, 0, size[0], size[1])
    W, H = crop[2] - crop[0], crop[3] - crop[1]
    on_pic = [{"art": {"type": "image", "texture": "textures/ui/cpui/%s_bg" % s["key"], "size": list(_FULL), "layer": 1}}]
    on_pic += live_kids
    if s["kind"] == "store":
        for i, r in enumerate(s["slots"]):
            on_pic.append(_spot("s%d" % i, r, crop, "cpui_slot", B_STORE0 + i, 30))
    else:
        if s.get("out"):          # (a timed machine lays a veil over the result's picture until it is ready, see live_parts)
            on_pic.append(_spot("out", s["out"], crop, "cpui_slot", B_OUT, 30))
        for i, r in enumerate(s.get("ings", [])):
            on_pic.append(_spot("ing%d" % i, r, crop, "cpui_slot", B_ING0 + i, 30))
    for i, (what, r) in enumerate(s["zones"]):
        on_pic.append(_spot("z%d" % i, r, crop, "cpui_part" if what in s.get("extras", []) else "cpui_zone", zone_index(s, what), 40))
    for i, r in enumerate(s["exits"]):
        on_pic.append(_plain("x%d" % i, r, crop, "cpui_exit", 40))
    return {"cpui_" + s["key"]: {
        "type": "panel", "size": list(_FULL), "bindings": _when(screen_mark(s)),
        "controls": [
            # the picture: as tall as the room above the strip, never wider than the screen, never stretched
            {"pic_area": {"type": "panel", "anchor_from": "top_middle", "anchor_to": "top_middle", "offset": [0, 2],
                          "size": ["100%", "100%% - %dpx" % BAR_ROOM], "controls": [
                {"pic_fit": {"type": "panel", "size": ["%.3f%%y" % (100.0 * W / H), "100%"], "max_size": list(_FULL),
                             "controls": [
                    {"pic": {"type": "panel", "size": ["100%", "%.3f%%x" % (100.0 * H / W)], "controls": on_pic}}]}}]}},
            _bar(s)]}}

def ui_json(sizes, live=None, anims=None):
    """The whole ui/server_form.json as a dict. sizes: {key: (w, h)} of the pictures as shipped (after cropping);
    live: {key: [controls]} from live_parts(); anims: the _Anims they were made with."""
    live = live or {}
    assert len(set(s["n"] for s in SCREENS)) == len(SCREENS), "every screen needs its own number"
    doc = {"namespace": "server_form"}
    # 0. no sliding in and out: with it, every press makes the old picture slide away and the new one slide in
    doc["third_party_server_screen"] = {"$transition_time_push": 0, "$transition_time_pop": 0}
    # 1. room to draw in: the game's own main_screen_content is a [0, 0] panel
    doc["main_screen_content"] = {"type": "panel", "size": list(_FULL), "controls": [
        {"server_form_factory": {"type": "factory", "size": list(_FULL),
                                 "control_ids": {"long_form": "@server_form.long_form",
                                                 "custom_form": "@server_form.custom_form"}}}]}
    # 2. every ActionForm: Minecraft's own form box (its 1.26.70 definition, hidden for our titles) + our screens.
    #    "Ours" = the title holds the marker of a screen THIS pack knows. A later version's new screen number
    #    is not one of them, so on top of this pack it shows as the normal list instead of nothing.
    #    The question is asked on ('@' + title), never on the bare title: the game reads the text that "-" gives
    #    AGAIN by its looks, so for another add-on's form titled "Info", "1v1 Arena", "100 Coins" or "Yes" the
    #    bare question came out as "yes, ours" - Minecraft's form was hidden and all five machine pictures shown
    #    (up to v0.20.2 and in the first v0.20.3 builds). Text that starts with @ always stays text.
    #    One chain of "-" and ONE "=": the game closes only one group at "))", so a rule made of several
    #    ((..) = (..)) joined by "and" would lose all but its last two parts. The shape is the one that was
    #    measured in a game: ((title - 'a' - 'b') = title) takes the markers out one after the other, from the left.
    _plain_title = "((%s - %s) = %s)" % (_TITLE, " - ".join("'%s'" % screen_mark(s) for s in SCREENS), _TITLE)
    doc["long_form"] = {"type": "panel", "size": list(_FULL), "controls": [
        {"long_form@common_dialogs.main_panel_no_buttons": {
            "$title_panel": "common_dialogs.standard_title_label",
            "$title_size": ["100% - 15px", 10], "$title_max_size": ["100% - 15px", 10],
            "size": [225, 200], "$text_name": "#title_text", "$title_text_binding_type": "none",
            "$child_control": "server_form.long_form_panel", "layer": 2,
            "bindings": [{"binding_name": "#title_text"},
                         {"binding_type": "view", "source_property_name": _plain_title, "target_property_name": "#visible"}]}},
        {"cpui@server_form.cpui_root": {
            "bindings": [{"binding_name": "#title_text"},
                         {"binding_type": "view", "source_property_name": "(not %s)" % _plain_title, "target_property_name": "#visible"}]}}]}
    # 3. our screens: one panel per machine, the title decides which one shows
    doc["cpui_root"] = {"type": "panel", "size": list(_FULL), "min_size": [BAR_W, 196], "layer": 4,
                        "controls": [_screen(s, sizes[s["key"]], live.get(s["key"], [])) for s in SCREENS]}
    # 4. the parts
    doc["cpui_bar_btn@common_buttons.light_text_button"] = {          # = the game's own form button (server_form.dynamic_button)
        "$pressed_button_name": "button.form_button_click",
        "$button_text": "#form_button_text", "$button_text_binding_type": "collection",
        "$button_binding_condition": _ALWAYS,
        "$button_text_grid_collection_name": _COLL, "$button_text_max_size": ["100%", 20],
        "bindings": [dict(_DETAILS)]}
    doc["cpui_bar_exit@common_buttons.light_text_button"] = {         # closes the form, like the X of a normal form
        "$pressed_button_name": "button.menu_exit", "$button_text": "X"}
    doc["cpui_slot"] = {"type": "panel", "size": list(_FULL), "controls": [
        {"icon": dict(_icon(), layer=1)}, {"btn" + _NS + "cpui_slot_btn": {}}]}
    _img = lambda tex, **kw: dict({"type": "image", "texture": tex, "size": list(_FULL)}, **kw)
    doc["cpui_slot_btn@common.button"] = {                            # = Chest-UI's slot button: only there while the slot holds something
        "$pressed_button_name": "button.form_button_click", "size": list(_FULL), "layer": 3,
        "bindings": [{"binding_name": "#form_button_text", "binding_type": "collection", "binding_collection_name": _COLL,
                      "binding_condition": _ALWAYS},
                     dict(_DETAILS),
                     {"binding_type": "view", "source_property_name": "(not (#form_button_text = ''))",
                      "target_property_name": "#visible", "binding_condition": _ALWAYS}],
        "default_control": "default", "hover_control": "hover", "pressed_control": "pressed",
        # only the white frame: Minecraft's green highlight_slot is one solid pixel and would hide the food under it
        "controls": [{"default": {"type": "panel", "size": list(_FULL)}},
                     {"hover": {"type": "panel", "size": list(_FULL), "controls": [
                         {"edge": _img("textures/ui/focus_border_white", layer=2)},
                         {"tip" + _NS + "cpui_tip": {}}]}},
                     {"pressed": {"type": "panel", "size": list(_FULL), "controls": [
                         {"edge": _img("textures/ui/focus_border_white", layer=2)}]}}]}
    doc["cpui_tip"] = {"type": "custom", "renderer": "hover_text_renderer", "allow_clipping": False, "layer": 30,
                       "bindings": [{"binding_name": "#form_button_text", "binding_type": "collection", "binding_collection_name": _COLL,
                                     "binding_condition": _ALWAYS},
                                    {"binding_type": "view", "source_property_name": "#form_button_text",
                                     "target_property_name": "#hover_text", "binding_condition": _ALWAYS},
                                    dict(_DETAILS)]}
    # white_background is a 2 x 2 texture without a nine-slice file: Mojang always sets keep_ratio false when it stretches it
    _lit = lambda a: _img("textures/ui/white_background", alpha=a, keep_ratio=False)
    _states = lambda: [{"default": {"type": "panel", "size": list(_FULL)}}, {"hover": _lit(0.18)}, {"pressed": _lit(0.32)}]
    doc["cpui_zone@common.button"] = {                                # an invisible button on a painted thing (= realm slot button)
        "$pressed_button_name": "button.form_button_click", "size": list(_FULL),
        "bindings": [dict(_DETAILS)],
        "default_control": "default", "hover_control": "hover", "pressed_control": "pressed", "controls": _states()}
    doc["cpui_part@common.button"] = {                                # the same on a live part: pointing at it also says what it holds
        "$pressed_button_name": "button.form_button_click", "size": list(_FULL),
        "bindings": [dict(_DETAILS)],
        "default_control": "default", "hover_control": "hover", "pressed_control": "pressed",
        "controls": [{"default": {"type": "panel", "size": list(_FULL)}},
                     {"hover": {"type": "panel", "size": list(_FULL), "controls": [{"lit": _lit(0.18)}, {"tip" + _NS + "cpui_tip": {}}]}},
                     {"pressed": _lit(0.32)}]}
    doc["cpui_exit@common.button"] = {                                # an invisible button on a painted X: closes the form
        "$pressed_button_name": "button.menu_exit",
        "default_control": "default", "hover_control": "hover", "pressed_control": "pressed", "controls": _states()}
    # 5. the animations of the live parts
    if anims: doc.update(anims.defs)
    return doc

def script_table():
    """The same table for the script (scripts/cp_ui.js)."""
    t = {}
    for s in SCREENS:
        e = {"mark": screen_mark(s), "name": "\u00a7r" + s["title"], "kind": s["kind"], "infoW": info_width(s) - 8,
             "x0": extra0(s), "extras": s.get("extras", [])}
        if s["kind"] == "store":
            e["slots"] = len(s["slots"])
        elif s["kind"] == "vend":
            e.update(make=s["make"], items=["cp:" + i for i in VA.ITEMS], prices=VA.PRICES, coins=[1, 5, 10, 25, 50, 64], secs=VEND_SECS, steps=VEND_STEPS)
        else:
            e["make"] = s["make"]; e["out"] = bool(s.get("out")); e["ings"] = len(s.get("ings", []))
            e["ingSlot"] = s.get("ing_slot", {}); e["ingOrder"] = s.get("ing_order", [])
            e["timed"] = bool(s.get("timed")); e["live"] = live_table(s)
        t[s["mid"]] = e
    return t

def build_ui(here, out_rp, out_bp):
    from PIL import Image
    tex = os.path.join(out_rp, "textures", "ui", "cpui")
    os.makedirs(tex, exist_ok=True); os.makedirs(os.path.join(out_rp, "ui"), exist_ok=True)
    sizes, live, A = {}, {}, _Anims()
    for s in SCREENS:
        src = os.path.join(here, s["pic"]); dst = os.path.join(tex, s["key"] + "_bg.png")
        im = Image.open(src)
        full = im.convert("RGB")
        if s.get("round"):
            im = VA.window(full, s["crop"]); im.save(dst, optimize=False)      # one window out of his picture, the ground around its round corners see-through
        elif s["crop"]:
            im = im.crop(s["crop"])              # cut the empty border off: his pixels, untouched, just less border
            im.save(dst, optimize=False)
        else:
            shutil.copy(src, dst)                # byte for byte
        sizes[s["key"]] = im.size
        cuts, live[s["key"]] = live_parts(s, full, s["crop"] or (0, 0) + full.size, A)
        for name in sorted(cuts):
            cuts[name].convert("RGB").save(os.path.join(tex, name + ".png"), optimize=False)
    doc = ui_json(sizes, live, A)
    json.dump(doc, open(os.path.join(out_rp, "ui", "server_form.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    js = ("// Made by build/cp_ui.py - do not edit here. Which painted screen a machine has and what its buttons mean.\n"
          "export const UI_MARK = %s;\n"
          "export const UI_BTN = { prev: %d, info: %d, next: %d, make: %d, out: %d, ing0: %d, store0: %d };\n"
          "export const UI_FLAG = %s;\n"
          "export const UI_SCREENS = %s;\n") % (
              json.dumps(MARK, ensure_ascii=False), B_PREV, B_INFO, B_NEXT, B_MAKE, B_OUT, B_ING0, B_STORE0,
              json.dumps(FLAG), json.dumps(script_table(), indent=1, ensure_ascii=False))
    open(os.path.join(out_bp, "scripts", "cp_ui.js"), "w", encoding="utf-8").write(js)
    return doc, sizes
