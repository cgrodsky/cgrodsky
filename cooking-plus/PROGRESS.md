# Cooking Plus — Progress (overnight build)

Morning summary, Cam. Here's everything that got built tonight. 🌙→☀️

## 🆕 Latest update — using YOUR art (per your direction)
You asked me to stop recreating things and use the images you actually sent. Done:
- **44 real items** cut straight out of your sheets (your pixels, backgrounds removed) — fruit,
  food, sauces, drinks, tea bags, 3 teapots, hot chocolate, lemon. They're real holdable items
  in the creative **Items** tab. Extraction pipeline in `build/extract/`.
- **Edible food + effects** — 27 foods now restore hunger when eaten, with status effects from
  your design doc (golden apple → absorption+regen, salmon/seafood → water breathing, pancakes/
  sodas → speed, hot chocolate → regen+fire resist, salad/orange → regen). Effects applied via
  script (`itemCompleteUse`), nutrition via the `minecraft:food` component.
- **Your 4 GUIs are the real in-game menus** — Teapot, Fridge, Water Filter, Coffee Machine.
  Your exact GUI image fills the menu background (JSON-UI `server_form` override, title-gated);
  the buttons dispense your real items. Coffee + Water Filter got simple cube blocks (textured
  from your art) so their menus are reachable — no 3D models invented.
- **Apple + lemon trees** (`cp:apple_tree`, `cp:lemon_tree`) — your real apples/lemons show on
  the leaves when ripe; right-click to pick (1–2 fruit), they regrow after ~45–75s. Block-states
  + permutations (not the banned custom components).

> Honest note on the GUIs: Bedrock can't do drag-and-drop slots on a custom menu, and this
> JSON-UI method (while standard) is being phased out by Mojang someday. Your image shows exactly
> as drawn; the slots work by clicking. I couldn't launch Minecraft here to test, so try it and
> tell me anything that's off.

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
