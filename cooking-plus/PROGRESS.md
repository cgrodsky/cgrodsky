# Cooking Plus — Progress (overnight build)

Morning summary, Cam. Here's everything that got built tonight. 🌙→☀️

## ✅ Done & delivered
1. **Admin Essentials v1.41 shipped** — out of beta (name + de-badged icon),
   `/a:insee` overhauled (item-loss bug fixed, armor + offhand view/take, self-insee
   guard — all adversarially reviewed). File: `admin-essentials.mcaddon`.
2. **Cooking Plus master list** — `ITEMS-AND-MACHINES.md`: 9 machines, 4 tools,
   ~115 items with recipes + food effects.
3. **Cooking Plus description** — `DESCRIPTION.md`.
4. **All 9 machine GUIs** (pixel-art, vanilla-Bedrock style) in `assets/`:
   grill, toaster, microwave, coffee, oven, blender, vending, trash can, water filter.
   Contact sheet: `previews/all9_guis.png`.
5. **Four real 3D machine blocks** in the testable pack:
   - **Blender** (`cp:blender`) — glass jar, color-swirling liquid, spinning blades. Animated.
   - **Toaster** (`cp:toaster`) — toast pops up out of the slots, lever + glowing coils. Animated.
   - **Microwave** (`cp:microwave`) — interior light pulses while it "cooks" + turntable spins. Animated.
   - **Vending Machine** (`cp:vending`) — built from your GLB, see-through glass window.
6. **Testable pack: `cooking-plus.mcaddon`** — place any of the 4 from the creative Items
   tab; right-click the Blender / Toaster / Microwave to play its animation. Built the proper
   Bedrock way (runTimeout-chain like Admin Essentials; deps stay `"beta"`).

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
- **3D models + animations for the other 5 machines** (oven, coffee, grill, trash, water filter) —
  4 of 9 are modeled so far (blender, toaster, microwave animated; vending static).
- **Item icons** (16×16) for the ~115 items — I can make these in the GUI style.
- **Wire GUIs → real in-game menus** (currently each machine opens a simple stub menu).
- **Recipes & effects** actually implemented in script (currently design-only in the list).
- **Vending dispense animation** (currently static).

## 🧪 How to test the pack
1. Import `cooking-plus.mcaddon` (double-click / Open with Minecraft).
2. New or existing world → **Behavior Pack + Resource Pack** both on → **Beta APIs** experiment ON.
3. Creative → Items tab → search **Blender / Toaster / Microwave / Vending** → place.
4. Right-click a machine (aim at the **lower half**) → it animates + a stub menu opens.

> Blockbench is a desktop app I can't click in from the cloud, so I built the models **as**
> Blockbench files (`models/*.bbmodel`) — open them in Blockbench to tweak.
