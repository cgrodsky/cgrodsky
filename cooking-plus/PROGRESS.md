# Cooking Plus — Progress (overnight build)

Morning summary, Cam. Here's everything that got built tonight. 🌙→☀️

## ✅ Done & delivered
1. **Admin Essentials v1.41 shipped** — out of beta (name + de-badged icon),
   `/a:insee` overhauled (item-loss bug fixed, armor + offhand view/take, self-insee
   guard — all adversarially reviewed), shulker message points to `/a:trade`.
   File: `admin-essentials.mcaddon`.
2. **Cooking Plus master list** — `ITEMS-AND-MACHINES.md`: 9 machines, 4 tools,
   ~115 items with recipes + food effects.
3. **Cooking Plus description** — `DESCRIPTION.md`: tagline, store blurb, feature bullets.
4. **All 9 machine GUIs** (pixel-art, vanilla-Bedrock style) in `assets/`:
   grill, toaster, microwave, coffee, oven, blender, vending, trash can, water filter.
   Contact sheet: `previews/all9_guis.png`.
5. **Blender 3D model + animation** (`cp:blender`) — the original #1 ask.
   Metal base + control panel, translucent glass jar, color-swirling liquid +
   rotating surface + spinning blades, lid + handle + spout. 5 animation frames.
6. **Vending Machine 3D model** (`cp:vending`) — converted from your GLB
   (38 cuboids, both textures baked in).
7. **Testable pack: `cooking-plus.mcaddon`** (BP+RP) — place the Blender & Vending
   Machine from the creative Items tab; **right-click the Blender to play the blend
   animation**. Built the proper Bedrock way (script uses the same runTimeout-chain
   pattern as Admin Essentials; deps stay `"beta"`).

## 📂 Where things live
- `assets/` — all GUI images + item art (hot chocolate, lemon) + source references.
- `models/` — `.geo.json` (Bedrock) + `.bbmodel` (open in **Blockbench**!) + block JSON.
- `textures/` — block texture atlases (blender, vending) + GLB source textures.
- `build/` — all Python build scripts + the GUI toolkit (`guikit.py`) + model helper
  (`cpmodel.py`) + the script driver (`cp_main.js`). Rebuild anything from here.
- `previews/` — render previews + GUI contact sheets.

## 🔜 Next (not done yet)
- **3D models for the other 7 machines** (oven, toaster, microwave, coffee, grill,
  trash, water filter) + their block animations — only blender + vending are modeled so far.
- **Item icons** (16×16) for the ~115 items — I can make these now in the GUI style.
- **Wire GUIs → real in-game menus** (server-UI forms per machine; currently the
  blender/vending open simple stub menus).
- **Recipes & effects** actually implemented in script (currently design-only in the list).
- **Vending animation** (dispense flap) + making every machine a real block.

## 🧪 How to test the pack
1. Import `cooking-plus.mcaddon` (double-click / Open with Minecraft).
2. New or existing world → **Behavior Pack + Resource Pack** both on → **Beta APIs** experiment ON.
3. Creative → Items tab → search **Blender** / **Vending Machine** → place.
4. Right-click the Blender → it blends (animation) + a stub menu opens.

> Note: Blockbench is a desktop app I can't click in from the cloud, so I made the
> models **as** Blockbench files (`models/*.bbmodel`) — open them in Blockbench to tweak.
