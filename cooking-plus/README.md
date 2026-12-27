# Cooking Plus (planned mod — NOT built yet)

A future Admin Essentials add-on mod. Design + assets have been collected over ~2 years.
**Status: assets only. No code yet.** When built, it is intended to plug into the
Admin Essentials "mod menu" (press **Download** on a bundled mod to enable + manage it).

## Planned machines / content (from the design mockups)

- **Oven** — temperature levels (Low / Medium / High / Max); higher temp cooks faster. Input grid + output + power. Recipes (e.g. Cake).
- **Toaster** — bread → toast, browning levels (Light / Medium / Dark / Burnt); faster than the oven.
- **Microwave** — quick heating (block textures present).
- **Coffee Machine** — ingredients (coffee beans / milk / sugar / flavor syrup); drink recipes (Espresso, Latte, Mocha, Vanilla Latte); drinks give effects; upgrade tracks (speed / capacity / efficiency).
- **Vending Machine** — buy food/drinks (soda, water, chips, chocolate, energy drink) with diamonds; gives change.
- **Blender** — mix ingredients into smoothies/sauces; speed levels (Low / Med / High). Example: Berry Smoothie.
- **Chef Knife** — custom item (full 3D view set provided).
- **Trash Can** — delete items.

## assets/

Raw reference art from the designer (Cam / rainbow-skeppy). Two kinds:
- **Block / item textures** (e.g. machine faces, knife, trash can) — usable as Bedrock textures.
- **GUI design mockups** (`*-gui.*`) — screenshots showing the intended menu layout for each
  machine. These are design references, not Bedrock UI files.

> Bedrock note for when we build: the fancy slot-grid GUIs in the mockups need a resource-pack
> `ui/server_form.json` override (a "chest UI"), which is powerful but risky (it affects every
> menu in the world and is unversioned). We'll decide grid-vs-icon-buttons per machine at build time.
