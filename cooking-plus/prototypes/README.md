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
  The main Cooking Plus pack paints over any menu whose title contains `Coffee Machine`; capitals
  alone only avoid that if the game's title test is case-sensitive, which could not be confirmed.

Still open:
- Coffee Beans and Flavor Syrup have no survival recipe (creative inventory only).
- A piston can push the machine away from its saved data (water, upgrades and a waiting drink stay at
  the old spot). Making the block immovable needs block format 1.21.100 (`minecraft:movable`), which
  has not been tried in the game yet.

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
