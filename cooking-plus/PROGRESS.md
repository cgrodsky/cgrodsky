# Cooking Plus — Progress

## Bare Bones look v1.0.0 (extra pack, for v0.20.7)
- Every block and every placed food in flat, bright, simple colors. Goes above Cooking Plus in Resource Packs; take it off to get the normal look back.

## v0.20.7
- Vending Machine recipe from his picture: any color of wool or concrete = that color of machine, any trapdoor works.
- His new Waffle Iron model.

## v0.20.6
- Vending Machine: his picture is the menu. Pick a thing, put diamonds in, PURCHASE, the PURCHASING window, change back.
- Five new things to eat and drink from that picture: Soda Can, Bottled Water, Chips, Chocolate Bar, Energy Drink.
- 16 colours of the machine (one per wool colour). They turn to face the player.

## v0.20.5
- Lag: only the slush and the chocolate that really move are moving pictures now (64 x 64 instead of 256 x 256), hidden faces are gone, the Vending Machine's picture is packed tight.
- Slushy Maker: empty hand = on/off, Slushy Mixture fills both tanks, a plastic cup takes one flavor and that tank goes down, breaking it spills red and blue.
- Plastic cups: glass bottle + three quartz slabs = 16.
- Food needs its plate, bowl, mug, glass or tray. A drink on a plate spills and can be drunk from the plate.
- All 170 placeable foods have new models (`food-bbmodels/`).

# Overnight build

Morning summary, Cam. Here's everything that got built tonight. 🌙→☀️

## 🆕 Wave 1 — recipes, growing trees, drinks & kitchen tools
- **Recipes actually work now.** Each machine menu lists real recipes: it checks your inventory for
  the ingredients, removes them, and gives the output (adversarially reviewed — no item loss or
  duping). If you're short it tells you exactly what you need. Blender, Oven, Toaster, Microwave,
  Teapot, Coffee all craft; Vending is a soda machine (1 emerald each); Fridge gives free snacks.
- **9 fruit trees & bushes, now 2D with growth stages.** Apple/Lemon/Orange/Cherry/Banana trees +
  Strawberry/Grape/Pineapple/Watermelon bushes. They're 2D cross-plane plants (`geometry.cp_plant2d`).
  Plant one → it grows **baby → unripe → ripe** on its own (~25–45s per stage). Pick when **ripe**
  for a bunch (3–6); pick **early** and you only get 1; **too young** gives nothing. Ripe trees show
  your real fruit, **spaced out** on the leaves. Baby/unripe use a plain 2D tree placeholder —
  **Cam is drawing the baby/unripe/ripe sprites**, so those are swap-ready.
- **Drinks:** 10 generic (copyright-free) soda flavors — Cola, Cherry, Vanilla, Zero, Lemon-Lime,
  Orange, Grape, Root Beer, Cream Soda, Ginger Ale — plus **Chocolate Milk**. All drinkable (drink
  animation) with effects (sodas → speed, choc milk/ginger → regen).
- **Kitchen tools:** **Chef Knife**, **Spoon**, **Fork** items, and a **Cutting Board** block —
  right-click it (with a knife in your bag) to make Fruit Salad or slice a pizza. The knife isn't
  used up.

> Honest notes: (1) I still can't launch Minecraft here, so the **2D cross-plane tree** render is
> my best-verified guess — if a tree looks flat-wrong in-game, tell me and I'll adjust the geometry.
> (2) The fruit-basket "300 pictures" idea isn't literally possible (one custom item = one picture),
> so Wave 2 builds a **fruit-basket BLOCK with fruit-type + amount states** — same idea, done the way
> Bedrock allows. (3) Custom menus are click-not-drag, and JSON-UI may change someday.

## 🗂️ Earlier — using YOUR art (per your direction)
- **44 real items** cut from your sheets (your pixels, backgrounds removed). Extraction in `build/extract/`.
- **Edible food + effects** via `itemCompleteUse` + `minecraft:food`.
- **Your 4 GUIs are the real in-game menus** — Teapot, Fridge, Water Filter, Coffee Machine
  (JSON-UI `server_form` override, title-gated). Coffee + Water Filter are simple cube blocks so
  their menus are reachable.

## ✅ Done & delivered
1. **Admin Essentials v1.41 shipped** — out of beta (name + de-badged icon),
   `/a:insee` overhauled (item-loss bug fixed, armor + offhand view/take, self-insee
   guard — all adversarially reviewed). File: `admin-essentials.mcaddon`.
2. **Cooking Plus master list** — `ITEMS-AND-MACHINES.md`: 9 machines, 4 tools,
   ~115 items with recipes + food effects.
3. **Cooking Plus description** — `DESCRIPTION.md`.
4. **11 machine GUIs** (pixel-art, vanilla-Bedrock style) in `assets/`:
   grill, toaster, microwave, coffee, oven, blender, vending, trash can, water filter, **teapot**, **fridge**.
   Teapot GUI matches your v2 design (water gauge, BASE/FLAVOR/SWEET/EXTRA, mug→tea, LOW/MED/HOT);
   fridge GUI has the 3°C/38°F temp readout + a stocked cold-storage grid.
5. **Seven real 3D machine blocks** in the testable pack:
   - **Blender** (`cp:blender`) — glass jar, color-swirling liquid, spinning blades. Animated.
   - **Toaster** (`cp:toaster`) — toast pops up out of the slots, lever + glowing coils. Animated.
   - **Microwave** (`cp:microwave`) — interior light pulses while it "cooks" + turntable spins. Animated.
   - **Oven / Stove** (`cp:oven`) — burner grate on top + oven door, both light off→low→high
     (clean 16×16 textures recreated from your stove atlas). Animated.
   - **Teapot** (`cp:teapot`) — cast-iron kettle with a bail handle; steam puffs rise from the
     spout off→brewing (recreated from your teapot icon + steam frames). Animated.
   - **Fridge** (`cp:fridge`) — the door actually swings open (hinged, 5 angles) to reveal a lit
     interior with shelves + a blue temp display on the door. Animated.
   - **Vending Machine** (`cp:vending`) — built from your GLB, see-through glass window.
6. **Testable pack: `cooking-plus.mcaddon`** — place any of the 7 from the creative Items
   tab; right-click the Blender / Toaster / Microwave / Oven / Teapot / Fridge to play its animation.
   Built the proper Bedrock way (runTimeout-chain like Admin Essentials; deps stay `"beta"`).
7. **Your asset drop saved** — the stove atlas, teapot machine (GUI + 3 item variants + steam
   animation), fridge GUI, and the food/fruit/tea-bag icon sheets are in `assets/references/`
   (they're AI concept art at 1024px+, so each needs converting to clean 16×16 to go in-game —
   the oven is the first one I did that for).

## 🔬 Adversarial review (ran a 4-agent review workflow on the pack)
It caught a **real critical bug before you ever saw it**: the vending machine was **32px tall,
2px over Bedrock's 30×30×30 custom-block geometry cap** — it would have rendered as the pink/black
"update!" error block in-game. **Fixed** (scaled to 29px). Also fixed from the review:
- Vending glass window was `opaque` (would've looked solid) → now `alpha_test` (see-through).
- Vending texture width 1536 wasn't power-of-two → padded to 2048 (safer on mobile GPUs).
- Script now guards against the `playerInteractWithBlock` multi-fire bug (MCPE-182172).

Everything else verified clean (imports, registration, no vanish, APIs correct, animation loop safe).
> One known limit (not a bug): a block's clickable/collision box maxes at 16px tall in Bedrock,
> so on the tall machines you right-click the **lower half** to open the menu. (Raising it is risky —
> sources disagree whether the cap is 16 or 24 and an out-of-range box is a hard load error — so I
> kept it at the safe 16. We can test 24 in-game later if you want the whole thing clickable.)

## 📂 Where things live
- `assets/` — all 9 GUI images + item art (hot chocolate, lemon) + source references.
- `models/` — `.geo.json` (Bedrock) + `.bbmodel` (open in **Blockbench**!) + block JSON.
- `textures/` — block texture atlases + GLB source textures.
- `build/` — all Python build scripts + GUI toolkit (`guikit.py`) + model helper (`cpmodel.py`) +
  the script driver (`cp_main.js`). Rebuild anything from here.
- `previews/` — render previews + GUI contact sheets.

## 🔜 Next (not done yet)
- **More GUIs as in-game menus** — only the 4 you drew (teapot/fridge/water filter/coffee) use
  the image-background method so far; the other machines still open plain menus.
- **Real recipes** (ingredient-in → output) — right now the menus just dispense items; they don't
  consume inputs yet. Needs per-machine input slots (a real container or tracked script state).
- **Brewed-drink items** (coffee, latte, brewed tea) — a few menu buttons say "coming soon"
  because those output items don't exist yet.
- **More fruit trees** / making trees generate naturally in the world (right now you place them).
- **Clean water item** for the Water Filter output (currently gives a vanilla water bottle).

## 🧪 How to test the pack
1. Import `cooking-plus.mcaddon` (double-click / Open with Minecraft).
2. New or existing world → **Behavior Pack + Resource Pack** both on → **Beta APIs** experiment ON.
3. Creative → Items tab → search **Blender / Toaster / Microwave / Oven / Teapot / Fridge / Vending** → place.
4. Right-click a machine (aim at the **lower half**) → it animates + a stub menu opens.

> Blockbench is a desktop app I can't click in from the cloud, so I built the models **as**
> Blockbench files (`models/*.bbmodel`) — open them in Blockbench to tweak.

---

## 🍔 v0.2 — Cam's food sheet (Dec 27)

Cam sent a big food sprite sheet (`IMG_1834` / upload `6eebf40d`) and said: **"JUST PHOTOSHOP THE
IMAGES I SENT — use these, don't redraw, only use ones that make sense."** So this wave is his pixels,
cut out, not my art.

**Added — 34 foods cut from his sheet** (flood-fill background removal → transparent 32px icons, in
`items/`): aether_pie, amethyst_truffle, axolotl_gummy, bamboo_ramen, bone_broth, cactus_tea,
candy_cane, coral_snack, crimson_pastry, dragon_jerky, ender_doughnut, honeycomb_cracker,
lapis_lollipop, magma_tart, moon_cheese, mushroom_bread, mycelium_muffin, neptunes_taco,
nether_stew, obsidian_cake, prismarine_pretzel, pumpkin_shake, rainbow_sushi, sea_pickle_pasta,
slime_jello, spider_kebab, squid_noodles, stardust_shake, tome_sandwich, turtle_omelet,
voidberry_jam, volcanic_curry, warped_tart — plus his **pear** (replaced the one I'd drawn).
Skipped duplicates + garbled-name cells ("Crimson Furry", "Orgma Cream Tarry", "Spider Creeze") and
the two vanilla-dupe steaks, per "only ones that make sense".

**Removed — the 18 icons I'd made up myself**: 10 fake sodas, spoon, fork, chocolate milk, and the
5 invented fruits (peach/lime/grapefruit/blueberry/mango). His 3 real drinks (cola/fruit_punch/
limeade) stay. Fruit basket trimmed from 15 → his 10 real fruits (30 permutations).

**Recipes rewired** so the new foods are actually craftable (all outputs/inputs verified to resolve):
Oven bakes pies/cakes/breads/pastries; Microwave does stews/ramen/broth/omelet/pasta/noodles;
Blender does shakes + jam; Toaster does sandwich + cracker; Teapot adds cactus tea; Vending sells
10 treats for an emerald each; Cutting Board (needs knife) adds kebab + doughnut. Each food is edible
with a themed effect (dragon jerky → fire res, turtle omelet → water breathing, slime jello → jump).

**Two bugs caught by adversarial review + fixed:**
- **Eat-guard** — right-clicking a machine/tree/basket while holding food used to *eat* the food
  (interact is an afterEvent, can't cancel item use). Added a `beforeEvents.itemUse` cancel, gated so
  it only blocks **food** (never ender pearls / potions / bows) and only within interaction reach.
- **Basket break-drop** — breaking a stocked basket now drops its fruit instead of voiding it; basket
  index is clamped; `craft()` validates its output before consuming inputs (no silent loss).

Pack: **v0.2.0**, 79 items (61 edible), 20 blocks, 273 entries. Build: `build/build_cp_pack.py`
(after `build/cp_main.js`). Still my art (needs his images later): 2D tree, chef knife, basket wicker.

---

## 🧹 v0.3 — removed generated-art features (Dec 28)

Cam: "get rid of those, don't make the assets unless asked." Removed everything that wasn't his
own image: the **fruit trees/bushes** (9 plants + growth system + 2D tree texture), the **chef knife**,
the **cutting board**, and the **fruit basket** (block + 30 wicker textures + basket logic). Re-homed
the 3 recipes that lived on the cutting board so those foods stay craftable (spider kebab → microwave,
ender doughnut → oven, salad → fridge). Pack v0.3.0: 9 machine blocks, 78 items (61 edible). All his
art now. Removed code/art is in git (commit 3f252fe) if ever wanted back with real textures.

---

## v0.3.1 — microwave uses Cam's UI image + asset cleanup (Dec 28)

Wired Cam's microwave UI image (IMG_1836, outline trimmed) in as the real microwave menu background
(server_form override, same as the other 4 machine GUIs) — the microwave menu now shows Cam's exact
image, with the dishes as the tappable buttons Minecraft draws on top. Removed everything **I**
generated that Cam didn't ask for: 7 leftover `assets/*_gui.png` machine GUIs (my own art, never used —
the pack uses Cam's `cp_gui_*` images) and 2 microwave preview renders. Standing rule going forward:
do NOT generate/make any assets unless Cam asks. Cam's GUI image sources now saved under `build/`.

---

## v0.4.0 — Cam's 225-food sheet cut in (Dec 28)

Cam sent a 15×15 "225 New Foods & Item States" sprite sheet: "use these, no duplicates, use the ones
I sent." Cut every cell out (flood-fill background removal, 32px), named all 225 (3 parallel passes),
and merged with dedup: dropped 2 near-identical banana bunches, collapsed 6 true duplicates
(flour/yeast/popcorn/pizza_slice/bacon/toast appear twice on the sheet), aliased same-food-different-name
into existing items (pizza→pizza_whole, french_fries→fries, banana_peeled→peeled_banana), and renamed the
coffee drink to `coffee_cup` to avoid colliding with the `cp:coffee` block. Result: **203 new food items +
14 existing textures refreshed with Cam's sheet art = 281 total items, 245 edible.** Nutrition assigned by
category (fruit/veg/meat/prepared/bakery/dessert/drink). All his pixels, none redrawn. QA: no dup item ids,
no block/item collisions, all textures present, all JSON valid, every cut visually verified. Build:
integrate_sheet.py (dedup+cut) then build_cp_pack.py (loads sheet_foods.json). Pack v0.4.0.

---

## v0.5.0 — recipes, food powers, cookbook, combo meals (Dec 28)

Cam picked "all" of: recipes / food powers / cookbook / combo meals. Built them (no new art needed):
- **Recipes (~108):** rebuilt the machine system as a data-driven `RECIPES` table + `MACHINE_META`
  (replacing the inline if/else). Every machine now cooks lots of Cam's sheet foods. A self-consistent
  tree: the **Fridge** hands out base produce free (pantry); the **Blender** grinds/juices (flour, butter,
  cocoa powder, cheese wheel→wedge→slice, tomato sauce, corn kernels, jam, juices, shakes); the **Oven**
  bakes (dough→bread/baguette/bagel/pretzel/croissant/biscuit/muffin/cinnamon roll, pasta, pizza, lasagna,
  quiche, donuts, cheesecake/pie/brownie/macarons/flan/gingerbread/s'more); **Microwave** heats (raw→cooked
  shrimp/bacon, soups, stews, chili, curry, ramen, mac & cheese, omelette, nachos, popcorn); **Toaster**
  (toast, fries, chips, onion rings, garlic bread, pastry); **Teapot** (11 teas); **Coffee** (coffee, cocoa,
  milkshake); **Vending** (emerald treats). All ids validated against the 281-item set; inputs use vanilla
  roots (wheat/egg/milk/cocoa/kelp/beef/chicken) + Cam's produce so recipes are actually craftable.
- **Food powers:** `FOOD_FX` expanded to **93 foods** with themed effects (coffee→speed+haste, curry/chili→
  fire resist+strength, seafood→water breathing, soups→regen, desserts→sugar-rush speed, carrot→night vision,
  etc.). addEffect wrapped in try/catch so a bad id can never crash the pack.
- **Recipe Book:** `showCookbook()` — a "📖 Recipe Book" button in every machine lists all recipes grouped
  by machine (no new item/art needed).
- **Combo meals:** eat 5 DIFFERENT Cooking Plus foods within 2 min → "Full Course Meal!" bonus
  (saturation + regen + absorption hearts + level-up sound), tracked per player in memory.
- QA: ESM check passes, every recipe/effect id validated, build clean (281 items / 245 edible / 5 GUIs).
  Adversarial review workflow run over the new code.
- **Received from Cam (for later):** 15 wood-variant cutting-board top textures (assets/cutting_board_woods.png)
  for the planned cutting-board + chef-knife minigame — still need the chef knife art to build it.
- Pack v0.5.0.


---

## v0.18 + prototype fixes (Dec 29)

- **Baguette** now uses the new 16x16 sprite Cam sent (the old soft 32x32 one is in git history).
- **Roast Chicken** (`cp:roast_chicken`, Cam's sprite): edible (10 hunger), creative inventory only for now.
- Build inputs are all in `cooking-plus/build/` now, so the pack rebuilds straight from the repo.
- Debugged the two stand-alone test add-ons Cam sent: **Coffee Machine V1.3 -> V1.4** and
  **Water Filter V1 -> V1.1**. What changed is listed in `cooking-plus/prototypes/README.md`.
- After the last review pass: **Water Filter V1.2** (empty hand shows a one-line hint instead of a
  pop-up; the menu mentions sneak + tap) and **Coffee Machine V1.4.1** (menu titles guarded so the
  main mod can never paint over them).

## v0.19 (Dec 29) - item pictures and names

- A real Bedrock Dedicated Server (1.26.71) showed that every one of the 285 items was written with the
  old icon form `{"texture": key}`, which item format 1.21.80 drops (so no picture), and that item names
  are looked up as `item.cp:<name>` while the lang file only had `item.cp:<name>.name` (so raw names).
- Fixed in `build_cp_pack.py`: icon is `{"textures": {"default": key}}`, every item has a
  `minecraft:display_name`, and the lang file has both key styles.
- Checked on the server: 0 warnings (was 285), 304 `cp:` item ids + 19 blocks registered, also together
  with Coffee Machine V1.4.1 and Water Filter V1.2. Not seen on a screen.
- Helper scripts for running that server: `cooking-plus/tools/bds/`.

## v0.20 (Dec 30) - machines open on every tap

Play-testing v0.19 on the real server with simulated players showed that **no machine, the hot plate or
the cocoa pod reacted to a tap with an empty hand or with food**. The script listened to the game's
"after" tap event, and that one only comes when the tap did something by itself (a block placed, a
bucket poured). So a menu only opened while holding a block - and the block was placed against the
machine as well.

- Taps now use the "before" event and are cancelled: every tap opens the machine, and what is in the
  hand is not placed, poured or eaten.
- Sneak + something in the hand: the machine is an ordinary block (build against it).
  Sneak + empty hand: straight to the plain recipe list (skips the painted screen).
- Eating is also blocked at a machine for vanilla food (bread, raw meat on the hot plate...) and at the
  cocoa pod; it is no longer blocked by a machine that is hidden behind grass, a flower or a torch.
- The 8 milk-bucket recipes hand the empty bucket(s) back. The 10 bowl dishes hand the bowl back when
  eaten.
- The Fridge's Egg, Carrot and Salmon count in the recipes that ask for the vanilla ones (17 + 3 + 1
  recipes); vanilla apples count where the Fridge apple is asked for.
- Chat uses the items' real names ("Made Mayonnaise!", was "Mayo Jar"; the hot plate says "Cooking Beef").
- Apple bites: the bitten apple stays in the hand, Creative gets no free bitten apples, and one apple
  counts as one dish for the Full Course Meal (was three).
- No script error when a player leaves in the same moment as a tap. The start line is no longer a warning.
- Checked on the server (1.26.71, Beta APIs on) with the final build: 228 taps (19 blocks, empty hand /
  right item / stone, Survival and Creative, tap and held), all 286 menu buttons give exactly the right
  items (menus answered by a stand-in, a simulated player cannot press buttons), 21 sneak and eating
  cases, all 259 foods eaten, the Full Course Meal, and loading together with Coffee Machine V1.4.1 and
  Water Filter V1.2. No error or warning from the pack. Not seen on a screen.
- Left for Cam to decide: machines do not turn to face the player; the 11 foods with the Saturation
  effect always fill the whole hunger bar; some items have no use yet (salts, sauces, the three teapot
  items, acorn, two popsicle bite items); `cp:honey` is named "Honeycomb" while its recipe button says
  "Honey"; drinks count as dishes for the Full Course Meal.
- Known, not fixed: a machine that is in the middle of its animation when the world closes stays on that
  frame until it is tapped again.
- Build clean-up (same pack contents): the build no longer reads the 3D apple models from a temp folder
  (they are in `build/food3d/` now), writes the add-on next to the `cooking-plus` folder instead of a
  fixed path, and gives the same bytes on every run. Cam's uploaded asset zips are saved in
  `assets/uploads/`.

## v0.20.1 (Dec 30) - a tap on a machine never uses what you hold

(Never handed out: a last check of this file found two more small things, fixed in v0.20.2 below. Cam
got v0.20 and then v0.20.2.)

Reviewers went over v0.20 on the real server after it was sent. One real thing came out: v0.20 only
stopped FOOD from being used when a machine took a tap. With eggs, a snowball, an ender pearl, milk or
a potion in the hand, "use item" still went through while the crosshair was on a machine. In the real
game a tap on the oven with eggs in the hand (17 recipes need eggs) would open the menu AND throw an
egg; an ender pearl would pull the player into the machine. (v0.19 and older did the same.)

- New rule for every item: "use item" is cancelled (1) for 4 ticks after a machine took a tap from that
  player and (2) while a standing player has the crosshair on a machine. Nothing is blocked when
  sneaking, when looking somewhere else, or when a mob, a player or an armor stand stands in front of
  the machine (feeding a cow in the kitchen still works).
- To know: while you stand and aim at a machine you cannot eat, drink milk or a potion, throw or shoot -
  look away or sneak. A chest in the normal game does the same: the block gets the click.
- Both pack names now carry the version ("Cooking Plus v0.20.1"), so the pack list of the game shows
  which one a world uses.
- Small fixes found by the same review: the Fridge's Salmon cooks on the hot plate like a fished one;
  the buttons for BBQ Sauce, Mustard and Black Pepper say that they need 2 of the first ingredient; the
  Water Filter says "Made Clean Water!" (was "Made Potion!", also in the Recipe Book); Creative no
  longer gets a free wooden bowl for every soup eaten (with a completely full Creative inventory one
  bowl still drops on the floor).
- Updating a world (found by the review, not new - 0.18 -> 0.19 -> 0.20 had it too): a world looks for
  the exact pack version it was saved with. If that one is gone the server takes the next higher THIRD
  number (0.20.0 -> 0.20.1 works by itself), else a lower version, but never a higher second number
  (0.19.0 -> 0.20.x does not): the world then runs without the mod and the mod's items are deleted from
  chests in loaded areas. So: copy the world first, import the new file WITHOUT deleting the old pack,
  then check that the world's Behavior Packs and Resource Packs both show the new name before
  pressing Play. From now on only the third number is stepped (0.20.2, 0.20.3 ...). Measured on the
  server; what the game app does on import could not be tested.
- New test scenario `tools/bds/play/held_items.js` (39 cases): v0.20 fails 17 of them, v0.20.1 none.
- Checked on the server (1.26.71, Beta APIs on) with the final build: the two kit scenarios (21 + 39
  cases), and every test set of v0.20 again - taps on all 19 blocks, all 286 menu buttons, the sneak
  rule, leaving players, a restart in the middle of a cook, all 259 foods eaten, the Full Course Meal,
  loading together with Coffee Machine V1.4.1 and Water Filter V1.2. Same results as v0.20 except the
  changes listed here. No error or warning from the pack.
- Not checkable here: a simulated player cannot do "tap, then use" in one press like a real game does,
  so the two halves were tested apart (the tap opens the menu and keeps the item; a use right after a
  tap or with the crosshair on a machine is cancelled). The 4 ticks are a guess at how soon a real game
  sends the "use" after the tap. Not seen on a screen.
- Still for Cam to decide (unchanged): machines do not turn to face the player (a fix is worked out -
  the Fridge's door sits on the other side of its model, so it needs a look in the real game); the
  decoration block "Bowl" is not accepted by the soup recipes (only the wooden bowl is); the Fridge's
  Salmon now gives free Cooked Salmon; all 22 drinks are built like food ("only when hungry"), so with
  a full hunger bar a Coffee probably cannot be drunk for its effect (the build script has an "always"
  switch per food; not changed, and a simulated player cannot show it); a placed cocoa pod gives a pod
  on every tap without end; the mod's own Honeycomb item (`cp:honey`) is not accepted where a recipe
  asks for vanilla honeycomb.

## v0.20.2 (Dec 30) - two small fixes on top of v0.20.1

A last independent check of the v0.20.1 file on the real server found two things, both in code that was
new in v0.20.1. This is the update Cam gets after v0.20.

- A mob, a pet, an armor stand or a friend standing right at a machine: from about half of the standing
  distances a click on them was swallowed (no throw, no eating, no message). The game cuts the search
  distance for "what is in front of me" down to a whole number, so a mob touching the machine was not
  seen. The distance is rounded up now.
- Creative: eating a soup while carrying a RENAMED wooden bowl could take that bowl instead of the plain
  one the game hands out (the name was lost). Now only a plain bowl is taken back.
- Test kit: `held_items.js` has three more cases (a cow, a villager and an armor stand that touch the
  front of the fridge), 42 in all: v0.20 fails 17, v0.20.1 fails 2, v0.20.2 none. The kit also starts a
  scenario again when a chunk at the edge of its floor is not ready yet (seen with 4 servers at once).
- Checked on the server (1.26.71, Beta APIs on) with the final build: both kit scenarios (21 + 42 cases),
  the reviewers' scenarios for the two fixes (renamed / lore / keep-on-death bowls keep their data; a mob
  in front of a machine: 55 of 55 cases at 11 distances, 53 edge cases, 336 aiming poses; a mob BEHIND a
  machine never unblocks the use) and every test set of v0.20.1 again, with the same results. No error
  or warning from the pack.
- Update from v0.20, measured on the server: a world saved with v0.20 that finds only v0.20.2 installed
  runs v0.20.2 with every block, chest item and running cook intact (0.20.0 -> 0.20.2 is a third-number
  step). With both installed it stays on v0.20 until both lists are switched. The server never rewrites
  a world's two pack lists, so a world that moved up by itself goes back to v0.20 without a message if
  the old file is installed again.
- Known and left alone: a rider whose own horse or camel crosses the line of sight counts as "a mob in
  front", so a bare "use" is not blocked there (the normal order - tap, then use - still is, by the
  4-tick rule). Blue and brown eggs (from chickens in cold / warm places) are not taken where a recipe
  asks for an egg; the Fridge hands out eggs for free.

## v0.20.3 (Dec 30) - the circled parts of the menus are real, and they move smoothly

Cam marked parts of his five menu pictures with red circles: "Make everything that shows that is circled
actually show up, not just the highlighted stuff". Then: "Make each frame so its nice and smooth and
animated literally frame by frame". Up to v0.20.2 the pictures were one flat image with tap spots; the
tank, the flames, the power meter, the clock and the bars never changed. Now they do, and they move.
Every piece that shows is cut from Cam's own pictures (nothing drawn new).

- **Teapot.** The tank holds 4 cups: a tea uses one, tapping the tank or the bucket slot with a Water
  Bucket (or a Filtered Water Bucket) fills it, the empty bucket comes back. The fire holds 9 heat: a tea
  uses one, tapping the flames / the slot / LOW MED HI with Coal or Charcoal adds 3. LOW, MED, HI is the
  speed: 9, 6 or 3 seconds per tea (coal put on while a tea brews makes the rest of it faster). The
  picture shows the water level, 0-3 flames, the heat bar, and the bar under the arrow fills while it
  brews. No water / no heat: BREW says so.
- **Coffee Machine.** POWER shows 0-10 bars (a new machine has the 5 that Cam painted). Each drink uses
  one; tapping POWER with Redstone Dust adds 2.
- **Microwave.** START cooks for 15 seconds and the clock counts down every second, 00:15 to 00:00 (the
  digits he did not paint are put together from the lit and dark bars of his own display). The dish
  waits in the glowing slot (tap it or TAKE). STOP stops and gives everything back. The switch turns it
  off (dark clock, START refuses) and on.
- **Water Filter.** A Water Bucket goes in, "Filtering..." fills its bar in 3 seconds, a **Filtered Water
  Bucket** comes out (new item, the picture read pixel by pixel out of the screenshot Cam sent: drink it
  for 5 seconds of Regeneration, the empty bucket comes back; it also fills the Teapot).
- **Smooth motion.** The bars fill evenly instead of in jumps (the game cuts one picture of the full bar
  open bit by bit). After a press the water level and the heat bar glide to their new place, flames and
  power bars fade, the Microwave's switch slides over (his knob in five in-between places). The dish in
  the result slot is pale while it cooks and turns solid when it is done. The menu no longer slides
  away and back at every press - it stays where it is. (That last one applies to every pop-up form of
  every add-on while the pack is on.)
- **The machine blocks move smoothly too.** Fridge, Microwave, Teapot, Toaster, Oven and Blender used to
  show 5 pictures, a new one every 3 ticks. Now each has 16 pictures and shows a new one every tick
  (20 a second), so a round takes as long as before but in three times as many, smaller steps: the
  Fridge door swings open, stays open and swings shut (5 pictures of 18 degrees before - now 15 steps,
  slow at both ends); the Microwave's plate turns 24 degrees a picture instead of 90 and its light is
  now INSIDE (it used to be painted on the outside of the back wall); the Teapot's steam rises in three
  puffs per round; the toast pops up and sinks; the Blender's blades turn and the drink swirls. Same
  textures, same resting look. The models come from the six generators `build/build_<machine>.py`.
- **A cooking machine moves exactly as long as it cooks.** The Microwave's plate turns for its 15
  seconds and the Teapot steams until the tea is done - also when coal makes the tea faster, when the
  game was paused or in the background while the dish got done, and when the device clock is changed.
  (The movement asks the cook's own clock every tick instead of counting ticks. A first build counted,
  and stopped a hurried tea's steam after a third of the time; a reviewer and a new test caught it.)
- **A movement always ends at the end of a round**, so nothing jumps back to its resting place - also
  after a second tap, or when START comes while a tap's movement still plays. The one exception is
  STOP: the plate stands still at once.
- **No machine stays stuck on an in-between picture** (a Fridge with its door open, a Microwave with
  its light on). Up to v0.20.2 that happened whenever a machine's part of the world unloaded or the
  world was closed while it moved, and it stayed like that until someone tapped it. Now: (1) the mod
  writes down what is moving and puts it right as soon as it is loaded again - a machine that is still
  cooking moves on, any other comes to rest; (2) once a second it looks at the machines within 16
  blocks of every player and puts right what stands on a picture with nothing moving it. That second
  look also repairs machines that v0.20.2 left stuck in a world that already exists, a machine pushed
  by a piston while it moved, and whatever a crash of the game left behind.
- **Nothing jumps, also not then.** A machine whose movement was cut off does not snap back: the
  Fridge door shuts picture by picture from as far as it is open, the others play their round to its
  end (under a second). A machine that is still cooking goes on from the picture it stands on. The same
  for a machine a piston pushed, and for a tap on a machine that was left half-way.
- **Other add-ons' menus keep their normal look - really all of them now.** The rule "is this one of our
  menus?" gave the wrong answer for titles the game reads as a number or a yes / no: a form of another
  add-on called "Info", "1v1 Arena", "100 Coins" or "Yes" lost its normal look and got all five machine
  pictures on top (v0.20.2 had that too). A reviewer found it in the notes of people who measured the
  game's menu engine; every title rule is now written the way they measured to be safe.
- A machine keeps what it holds while the menu is closed, for every player, and across leaving the
  world. Break it (or blow it up) and the dish - or the ingredients, if it was not done - drops out.
  The same when it goes away some other way: a test on the real server showed that a piston pushes a
  machine away and what it held was lost. Now that drops out where the machine stood, within 5 seconds.
- **The four sounds Cam sent** are in: the microwave hum with its beeps (the two-minute recording cut to
  the 15 seconds it cooks, with its own beeps at the end), the microwave button, coffee pouring, the
  knife (on the machete cutting a cocoa pod). Minecraft cannot play mp3, so they are converted
  (`tools/sounds/`). They are stock sounds from Pixabay: the plain mp3 files are not put on GitHub
  (`assets/uploads/sounds/SOURCES.md` says which ones they are).
- The menus are painted only for the mod's own forms now (a hidden marker at the start of the title),
  not for any form that has "Teapot" or "Fridge" in its title.
- New in the build: `build/cp_ui.py` writes the menu file, the cut pieces and the button table.
- Checked on the real server (1.26.71, Beta APIs on) with the final file: eleven play scenarios, 210
  checks, no error or warning from the pack - taps and eating, held items, `painted_menus.js` (every
  button of the five screens, the plain list, the titles), `live_machines.js` (tank, fire, power, clock,
  STOP, switch, filter, what each title says, breaking / exploding / replacing a busy machine, a piston,
  two players at one machine, the clock set back), `hand_out.js` (recipes that give or take two, the
  Fridge's egg, full pockets: nothing is lost), `reload.js` (the server is stopped and started again:
  water, heat, power, a waiting bucket, a dish that was cooking and a long cook are all still there),
  `protected.js` (a tap that a protection add-on refused opens nothing), `block_motion.js` (the machine
  blocks picture by picture, every tick: whole rounds, a second tap, the Fridge door, cooking by the
  clock, STOP, coal, a game that stood still, the clock set back, pistons, machines left stuck, a
  machine swapped by command while it moves),
  `left_moving.js` (six machines moving when the world closes, a far part of the world that unloads),
  `update.js` (a world made with v0.20.2 gets the new files: every block, state and chest item is
  still there, and the machines that version left on a picture come to rest, picture by picture, when
  a player joins) and `edge_cases.js` (the corners a review found unguarded).
  Without a game: `tools/ui/check_ui.py` checks the menu file itself - the right pieces for each of the
  31 886 titles the script can send, bars / clock / dish against the machine's own timing, every press
  move from the old picture to the new one, tap spots at nine screen sizes, and what the file may be
  made of (195 deliberately broken copies of the file and a review's 53 more are all noticed). Its
  `--frames` option draws the motion as strips of pictures; those were looked at one by one.
  `tools/blocks/check_blocks.py` holds every block model against tables typed in by hand (what each
  of the 16 pictures of a machine shows, how far the fastest part moves between two pictures, the
  rest poses and textures against v0.20.2; a review's 80 broken add-ons are all noticed), and
  `tools/fake/run.sh` plays the script's movement rules against a stand-in for the game (a second
  tap, coal and STOP at every tick, the clock, pistons, unloading, two players, random play) in
  fifteen seconds.
- Reviewed by independent reviewers who tried to break it (five rounds, each finding then challenged
  by another reviewer). What they found and what was done is in the commit notes; the ones that
  mattered for players: other add-ons' forms titled like a number or "Info" lost their look (fixed),
  a hurried tea stopped steaming early (fixed), a second tap ended a movement in the middle of a round
  (fixed), a machine pushed by a piston while it moved stayed on that picture (fixed), a machine could
  stay stuck after a crash of the game (the look around players fixes it), a door whose movement was
  cut off snapped shut (it shuts picture by picture now), a machine set by command where another was
  moving was shown the old one's pictures (a movement now belongs to the kind of block it started on).
- **Not seen: the game's own screen.** There is no game client here, so how the game draws the menu
  file is checked only against Mojang's own files, against what others measured in the game, and by
  calculation. If a picture looks wrong, sneak and tap the machine with an empty hand: the same menu
  comes as a plain list. A screenshot or a short recording from Cam is the only real proof.
- If Admin Essentials land claims are used in the same world: Admin Essentials must stand ABOVE Cooking
  Plus in the world's Behavior Packs list, or a stranger can open a machine on claimed land.
- Left for Cam to decide (built the simplest way for now):
  - the Microwave's turntable sits half a pixel in front of the back wall (as in v0.20.2), so while it
    turns the food dips into the wall, and a corner of the plate reaches a quarter pixel through the
    glass for one tick. A turntable in the middle of the oven would cure both but changes how the
    Microwave looks at rest;
  - the Fridge's side walls: by the way the game mirrors models, its outer sides probably show the
    plain inner colour and the inner walls the striped steel (two face names swapped, since v0.20.2 or
    earlier). One screenshot of the Fridge from the side and one of its open inside would settle it;
  - the Fridge's shut door sits one pixel inside the cabinet (as in v0.20.2), so on both sides, the top
    and the bottom a strip one pixel wide belongs to the door and to the cabinet at once. If that strip
    flickers in the game, the door has to move out by that pixel - a change of the Fridge at rest;
  - the red redstone button on the Microwave does the same as the switch next to it;
  - the 30s / 1m / DEFROST buttons open the dish list (every dish takes 15 seconds);
  - the Coffee Machine's OUTPUT slot always shows the cup he painted, whatever drink is chosen;
  - a machine that is broken and put down again is a new one (full tank, fire on HI, 5 power bars).
- Left for Cam to send: `popcorn_maker_top.png` is saved (`assets/uploads/`) - a block needs its sides
  or a model too. `baguette.png` and `roast-turkey.png` are the same files the mod already has. The
  right name for "Tomed Sandwich" (`cp:tome_sandwich`), if that was a typo.

## v0.20.4 (Dec 30) - Cam's new models: Water Filter, Knife Block, Coffee Machine, Air Fryer, Chocolate Fountain, Slushy Maker, 170 foods to put down

Cam sent (mostly without words) his Blockbench models, three zips of models and textures, the chocolate
fountain pack, the slushy pack and a sheet of slushy item pictures. Said: "if you tap on the chocolate
fountain, it turns on, like with the animated texture, and you can dip anything in it" (the things he
sends pictures for), "Some are duplicates. I didn't know which ones." and "Ignore textures we already
have." Everything below is his model and his texture; nothing is drawn new.

- **Water Filter and Coffee Machine** are his 3D models now (plain cubes before). Same block ids, so the
  ones standing in a world simply get the new look and keep what they hold. One thing to know: a cube had
  no front, so every one that already stands shows its front to the NORTH after the update. To turn one:
  take out what it holds, break it, put it down again while facing it.
- **Knife Block** (new, decoration), **Air Fryer** (new; a tap switches between his idle and his active
  front), **Slushy Maker** (new; a tap switches between his empty model and his model with the ice,
  whose texture is 16 pictures that the game plays), **Chocolate Fountain** (new; a tap switches it on:
  his model with the chocolate, 8 pictures that the game plays. While it runs, a tap with a Strawberry,
  Marshmallow, Apple or Cookie in the hand dips ONE and hands out the dipped food; a tap with an empty
  hand - or with Liquid Chocolate - switches it off, as the note in his zip says; a tap with anything
  else does nothing, so the dipped food in the hand never switches it off by accident).
- **170 foods to put down** (`cp:placed_<name>`, shown as "<Name> (Block)"): his eight shapes (plate,
  bowl, cup, fruit, bread, jar, cheese wheel, tall glass), each with its own texture. They are blocks to
  look at - no tap, no eating. 63 of them have the name of a food item of the mod; a block may not have
  an item's id, so every one got the `placed_` name. Three got a name of their own because the item of
  that name is another thing: Chai Tea (the item is a tea bag, his block a cup), Onion (the item is the
  yellow one, his block's is not), Butter.
- Every new block turns to face the player who puts it down.
- **New items:** Marshmallow, Liquid Chocolate, Chocolate Dipped Strawberry / Marshmallow / Apple /
  Cookie (his 16 x 16 pictures, byte for byte); Liquid Sugar, Fruit Syrup, Ice, Slushy Mixture, Empty
  Slushy Cup, Straws (read out of his sheet, see below). All in the creative inventory.
- **Recipes** from his pack, all at the crafting table: Hot Plate (top row 3 iron ingots, middle row
  iron - redstone - iron, bottom row 3 cobblestone), Machete (2 iron ingots and a stick, in a diagonal),
  Garlic Bread (Ciabatta + Butter + Garlic, any order, makes 2) and Tiramisu (Brioche + Espresso + milk
  bucket + cocoa beans + sugar, any order). In his pack a food that can be put down IS the food, so his
  Ciabatta, Brioche, Espresso and Tiramisu are the "(Block)" ones here. **The milk bucket is used up by
  the Tiramisu:** the game refuses a recipe "in any order" that also hands back an empty bucket
  (measured on the server); only a recipe with fixed places can do that.
- **Duplicates:** the second and third Chocolate Fountain zip, the second `knife_block.bbmodel` and the
  second `water_filter.bbmodel` were the same files again. The 28 machine and cocoa textures in the big
  textures zip are the same as in the "assets and recipes" zip. The slushy picture he attached is the
  same as the one inside the slushy zip. The sheet's Filtered Water was left out (the mod has his
  Filtered Water Bucket), and the fountain zip's small strawberry too (the mod has his strawberry).
- **How the files were made** (`build/import_models.py`, run once, `--check` compares): Blockbench
  projects are converted the way Blockbench itself exports (left and right as he sees them). The game
  rounds a model's numbers to one decimal place; his models have parts as thin as 0.03, so all faces of a
  model are rounded together and keep their order (no part vanishes, nothing that lay in front of
  something ends up inside it). His textures are see-through where no face looks; those dots are filled
  with the colour next to them so the blocks can be drawn solid (no pin holes, no vanishing at a
  distance). Dots that a face shows are never touched - the script stops if one would be.
- **The slushy items** come from a JPEG sheet, not from PNG files. Five of them have a clean grid (one
  painted dot = about 16 screen dots) and were read out dot by dot (they are up to 17 x 18 dots, so
  each got an 18 x 18 picture). The **Straws** are painted finer and not in even squares (six straws of
  four stripes each, about 11.6 / 9.7 / 9.7 / 11.6 screen dots wide, rows 16.1 high), so they are read on
  their own grid: two dots across per stripe, three down per row, 48 x 51 dots - flat colours and hard
  edges as he painted them (a review showed that the first try, a scaled-down cut-out, was blurred). The
  little steps at the caps are half a row high and land on the nearest dot. JPEG shifts a colour by two or
  three levels; squares within 4 levels of each other got one colour. With the real PNG files all six
  would be exact.
- **Not done, and why:** 7 of his 11 recipes. Nachos Supreme needs Tortilla Chips, which the mod does not
  have. The other six belong to a machine: Bubble Tea (needs Tapioca Pearls) and Matcha Latte (needs Matcha
  Powder) to coffee brewing, Churro Dough to a Stand Mixer and Churros to a Deep Fryer (neither exists),
  Onion Rings (need Sliced Onion) and Mozzarella Sticks (everything is there) to the Air Fryer - and
  nothing says yet how the Air Fryer is filled and emptied. The Air Fryer and the Slushy Maker switch on
  and off but make nothing yet (no finished slushy picture, nothing said about how they should work).
  Marshmallow, Liquid Chocolate and the slushy things can only be taken from the creative inventory; the
  170 foods to put down too, apart from the Tiramisu. More things to dip: send the pictures.
- **Checked:** the game's own server (1.26.71) loads every block, item and recipe without a warning; a
  simulated player there taps, dips (Survival, Creative, full pockets, the last one of a stack), puts
  blocks down facing four ways and breaks them, and the game itself crafts the four recipes in a Crafter
  block (`tools/bds/play/new_blocks.js`, 21 cases); a world made with v0.20.3 and one made with v0.20.2
  keep every block and item. `tools/blocks/check_blocks.py` got hand tables for the new blocks and the two
  moving textures, and check sums of every new model and texture as they were looked at
  (`tools/blocks/pinned.json`; 157 broken copies, all noticed).
- **A review before the file went out** (five reviewers, each checked by a second one) compared the
  models with his Blockbench files by its own converter: all 2604 faces show exactly his piece of the
  texture, every dot a face shows is his, left and right are as Blockbench shows them. What it found and
  what was done: the fountain switched off on ANY item in the hand (now as his note says); the first
  Straws were blurred (read again, see above); two of his crafting recipes needed nothing missing (added);
  three parts of the fountain stood a tenth of a dot apart in the still and the running model (the two
  models of a pair are rounded together now - nothing moves when it is switched); the block checker did
  not notice a mirrored model, a moved part, swapped pictures or a missing name (it does now). The review
  also wrote the test for what the two changed machines HOLD across the update (`play/update_data.js`: a
  Coffee Machine with 4 power bars and Water Filters with a waiting bucket in a v0.20.3 world - all still
  there after the update, the bucket is handed out once, a broken filter drops its bucket). Measured once
  by the review and not kept as a test: torches, levers and rails standing on the old cubes stay.
- **Left as it is, on purpose:** the rounding moves a few faces up to 0.11 of a dot, so some parts that
  are equal in his file differ by a tenth (the fountain's top falling sheets, the Slushy Maker's tank
  posts) - a better rounding exists (the review tried one) and can go in later. In his own fountain model
  the corner pieces of the basin rim lie in the same plane as the rim, and on the Knife Block a thin strip
  at the front top edge: such faces can flicker in the game. They are his model, so they stay; if it
  flickers he can shorten those parts in Blockbench.
- **Not seen:** the game's screen. The server does not even read the file that makes textures move (a
  broken one gives no warning), so whether the chocolate and the ice really move on a block with its own
  model, how the glass of the Coffee Machine's pot and of the tall glasses looks, and how long the
  creative list is with 170 more blocks - only Cam's game can show that.
