# Cooking Plus prototypes

Small stand-alone test add-ons for single Cooking Plus machines. Each one is a `.mcaddon`
(behavior pack + resource pack). They use the **stable** script API (`@minecraft/server` 2.0.0),
so they do not need the Beta APIs experiment.

| File | What it is |
| --- | --- |
| `Cooking_Plus_Coffee_Machine_V1_4_1.mcaddon` | Coffee machine block (24 drinks, upgrades) + Baguette + Roast Chicken |
| `Cooking_Plus_Water_Filter_V1_2.mcaddon` | Water filter prototype (acacia planks stand in for the filter block) |
| `uploads/` | The versions Cam uploaded (V1.3 / V1) and his baguette + roast chicken sprites, untouched |
| `src/` | The readable scripts, the coffee machine model, and the tools used to build and check the packs |
| `tests/` | Node tests that run the scripts against a fake mini-Minecraft |

Rebuild and check:

```sh
python3 cooking-plus/prototypes/build_prototypes.py
python3 -I cooking-plus/prototypes/src/validate_pack.py cooking-plus/prototypes/Cooking_Plus_Coffee_Machine_V1_4_1.mcaddon cooking-plus/prototypes/src/vanilla_items.json
sh cooking-plus/prototypes/tests/run.sh
```

`tests/run.sh` runs the step-by-step tests and a randomised test (three players hammering two
machines; every drink, bucket and ingot has to add up after each step).

## Coffee Machine: V1.3 -> V1.4.1

- Crafting recipe had no `unlock`, which the game rejects for recipes at format 1.20.10+ - the machine
  could not be crafted. Fixed; the two empty buckets are also handed back now.
- The machine always faced north. It now turns to face whoever places it.
- Brewing no longer freezes the menu for 20 seconds: press Brew, the menu closes, a progress bar
  shows, and you collect the drink when it is ready.
- A water bucket fills the tank from any side (it only worked on the top face), and never opens
  the menu or wastes a bucket when the tank is already full.
- Holding the use button no longer re-opens the menu over and over.
- Recipe list: Next / Previous page stay in the list, and the chosen recipe is remembered.
- Clear messages instead of silent failures (what is missing, tank empty, no iron ingot, max level).
- Breaking the machine drops the drink inside and refunds the upgrade ingots; a new machine placed
  on the same spot starts empty.
- Efficiency upgrade does something at every level now (25% per level to brew without using water).
- Two players can use the same machine; sneak + tap with a block builds against it normally.
- If the machine is broken while someone has its Upgrades or Recipes screen open, nothing is taken
  or saved any more.
- Block rendering: solid instead of cut-out (no vanishing at distance, no pinholes), texture repacked
  with filled-in gaps, model exported the way Blockbench exports it (the mug handle was mirrored).
- The block has a real name (`tile.cp:coffee_machine.name`).
- New: `cp:baguette` (3 wheat on a diagonal, or 1 bread) and `cp:roast_chicken` (creative inventory only).
- V1.4.1 (the only change after V1.4): menu titles have two spaces between the words (`COFFEE  MACHINE`).
  The main Cooking Plus pack up to v0.20.2 paints over any menu whose title contains `Coffee Machine`;
  capitals alone only avoid that if the game's title test is case-sensitive, which could not be
  confirmed. (From v0.20.3 on the main pack paints only its own menus - their titles start with a hidden
  marker - so this no longer matters with the new pack.)

Still open:
- Coffee Beans and Flavor Syrup have no survival recipe (creative inventory only).
- A piston can push the machine away from its saved data (water, upgrades and a waiting drink stay at
  the old spot). Making the block immovable needs block format 1.21.100 (`minecraft:movable`), which
  has not been tried in the game yet.

Small things found by the real-server play test of V1.4.1 (all checked there, none fixed yet - put them
into the next version; line numbers are for `src/coffee_main.js`):
- Pressing Collect and leaving the game in the same tick loses the drink. Fix: first line of
  `collect(p, k)`: `if (!ok(p)) return;`
- The chat line says "You got a Espresso!" (also Americano, Iced Coffee, Iced Latte, Affogato). Fix:
  `tell(p, 'You got ' + (/^[AEIOU]/i.test(drinkName(id)) ? 'an ' : 'a ') + drinkName(id) + '!');`
  (then `tests/fuzz_coffee.mjs` must count both: `if (/\] You got an? /.test(m)) cover.collects++;`)
- Leave the world during a brew and come back: the drink is fine, but the progress bar and the
  "is ready!" notice do not come back. Fix: in `menu()`, after `settle(k, s);` add
  `if (s.brew && !watchers.has(k)) watchers.set(k, { pid: p.id, dimId: dim.id, x: loc.x, y: loc.y, z: loc.z });`
- `cp:coffee_milk` ("Milk") and `cp:empty_cup` are in the creative list but nothing uses them
  (the machine wants a vanilla Milk Bucket). Cam's call: keep for later recipes or hide.
- With the main mod loaded, every coffee counts as a "dish" for its Full Course Meal bonus, and coffees
  can always be drunk - five different coffees give the bonus with a full hunger bar. A main-mod
  design question (its `checkCombo` counts every finished `cp:` item).

## Water Filter: V1 -> V1.2

- Acacia planks could not be broken at all, and nothing could be placed against them. Fixed: the
  filter only reacts when you tap with a water bucket (an empty hand only shows a hint).
- The menu title `Water Filter` made the main Cooking Plus pack paint over the buttons. The title is
  `WATER  FILTER` now (capitals and two spaces), which cannot match.
- Holding the use button no longer opens the menu many times.
- An Unfiltered Water Bucket can be filtered later.
- V1.2 (after V1.1): tapping acacia planks with an empty hand no longer opens a pop-up help screen
  (every acacia plank is a filter, so it popped up while building) - it shows one line above the
  hotbar instead. The menu now says that sneak + tap pours the water normally.

Still open: the filter is still plain acacia planks until it gets its own block.

Small things found by the real-server play test of V1.2 (checked there, not fixed yet; line numbers are
for `src/water_main.js`):
- A new tap in the very tick the 3 second wait ends shows the "hold a water bucket" hint instead of
  "Filtered water ready!" (text only). Fix, line 51:
  `if (input !== WATER && input !== UNFILTERED) { if (input === undefined) bar(p, HINT); return; }`
- Scrolling to another hotbar slot during the 3 seconds still filters the bucket (the chat says to keep
  it in the hand). Only if the stricter rule is wanted, line 72:
  `if (p.selectedSlotIndex !== slot || c.getItem(slot)?.typeId !== input) {`
- With the main mod loaded both water buckets count as "dishes" for its Full Course Meal bonus.
