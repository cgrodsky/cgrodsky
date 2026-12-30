# Real-engine checks with Mojang's Bedrock Dedicated Server (BDS)

The Linux dedicated server runs fine in the cloud sandbox, offline. It loads behaviour packs for
real, so its content log shows what the game itself rejects: item / block / recipe schema warnings,
script errors, missing Beta APIs. That is far stronger evidence than our fake-module tests.

What it can NOT do: it has no screen. It cannot show how anything looks (textures, models, menus)
and nobody can press a menu button. Resource-pack files are not checked by it.

## How

```sh
# 1. download + unzip once (about 100 MB - never commit it). Newest version number:
#    https://www.minecraft.net/en-us/download/server/bedrock
curl -sS -L -A 'Mozilla/5.0' -o bds.zip https://www.minecraft.net/bedrockdedicatedserver/bin-linux/bedrock-server-1.26.71.1.zip
mkdir bds_base && cd bds_base && unzip -q ../bds.zip && cd ..

# 2. make a throw-away run folder with the packs to test (first --bp = highest in the pack list)
python3 -I cooking-plus/tools/bds/bds_setup.py bds_base run1 testworld \
    --bp tester=cooking-plus/tools/bds/tester --bp main=<extracted BP folder> --rp main=<extracted RP folder>

# 3. first run creates the world, then switch on Beta APIs (only needed for packs that use "beta")
python3 -I cooking-plus/tools/bds/bds_run.py run1 create.log 90
python3 -I cooking-plus/tools/bds/leveldat.py enable-beta-apis run1/worlds/testworld/level.dat

# 4. real run, then read the log
python3 -I cooking-plus/tools/bds/bds_run.py run1 run.log 90
grep -E "WARN|ERROR" run.log | grep -v TESTER
grep TESTER run.log
```

`bds_run.py` starts the server in its own network namespace (no internet), waits for the tester
pack to print `[TESTER] DONE`, then types `stop`.

`tester/` is a tiny script pack (stable API 2.0.0) that prints every registered `cp:` item (with the
name the game will look up, stack size, food yes/no) and every `cp:` block. Edit it for other checks;
`@minecraft/server-gametest` simulated players also work once Beta APIs are on.

## What it has caught so far

- Cooking Plus v0.18: all 285 items logged `minecraft:icon -> texture: this member was found in the
  input, but is not present in the Schema` (the picture setting was dropped), and item names were
  looked up as `item.cp:<name>` while the lang file only had `item.cp:<name>.name`. Fixed in v0.19.
- Coffee machine prototype: a machine placed before the facing trait existed loads with the state
  default (`south`), so the facing table must leave `south` unrotated.
- Cooking Plus v0.19 (play test with simulated players): no machine reacted to a tap with an empty hand
  or with food, because the script only listened to the AFTER `playerInteractWithBlock` event, which the
  game sends only when the tap did something by itself. Also: 8 recipes kept the milk bucket, the eating
  block missed vanilla food, and a player leaving in the same tick as a tap gave a script error.
  Fixed in v0.20.
- Cooking Plus v0.20: with the crosshair on a machine, "use item" still threw an egg / snowball / ender
  pearl, drank milk or a potion and shot a bow (only food was guarded), so a real tap on the oven with
  eggs in the hand would open the menu and throw an egg. Fixed in v0.20.1 (every item is guarded).

## Play tests with simulated players

One command (about two minutes) plays the built `cooking-plus.mcaddon` with a simulated player and
checks the tap rules: every machine opens with an empty hand, nothing in the hand is placed / poured /
eaten, sneaking makes a machine a normal block, the hot plate cooks, eating is blocked at machines only.

```sh
cooking-plus/tools/bds/play/run_play.sh bds_base <new work folder>     # exit code 0 = all cases pass
```

`play/taps_and_eating.js` is the default scenario (copy it to write another one and pass it as the third
argument), `play/lib.js` the helper library, and `play/hook.js` is appended to a COPY of the pack
script: it closes / answers the menus from a queue (`/scriptevent cptest:answer`) and reports every
menu and chat line. The same kit run against v0.19 fails 13 of the 21 cases, so the checks do bite.

`play/held_items.js` (pass it as the third argument) checks that a tap a machine took never also USES
the thing in the hand: 39 cases with eggs, snowballs, milk, potions, food, a bow, a fishing rod, plus
controls (plain stone, sneaking, a mob in front of / behind the machine, a use that comes long after
the tap). v0.20 fails 17 of them, v0.20.1 none.

With Beta APIs on, a tester pack can depend on `@minecraft/server-gametest` (`"beta"`) and call
`spawnSimulatedPlayer`. What works on 1.26.71 and what does not:

- `useItemInSlotOnBlock(slot, location, Direction.South)` = one tap on a block (wait about 10 ticks
  before the next use). `lookAtBlock(...)` + `startBuild(slot)` / `stopBuild()` = a held use button
  (one event per tick; also works with an empty hand). `useItemInSlot(0)` / `stopUsingItem()` = eat.
  `isSneaking = true` works.
- A real player's tap on a block with nothing built in is "tap the block, then use the item". A simulated
  player does only one half per call: `startBuild()` / `useItemInSlotOnBlock()` never use the item (an
  egg is not thrown even at plain stone) and `useItemInSlot()` never taps. Test the halves apart. After
  `useItemInSlotOnBlock()` the game refuses `useItemInSlot()` AND a second tap for about 10 ticks
  whatever the block is; after a one-tick `startBuild()` / `stopBuild()` press it does not.
- A full hunger bar does not stop a simulated player from eating custom food or a vanilla apple (it does
  stop bread): that rule runs on the player's own device. No test here can show what a full bar blocks.
- `getBlockFromViewDirection()`: `face` is a string (`"South"`, `"Up"`...) and `faceLocation` holds only
  the part after the decimal point of the hit position. On the east / top / south face of a full block it
  reads 0 on that axis although the hit is 1 block further along, so `block.location + faceLocation` is up
  to 1 block short there (add 1 on that axis when `face` is East / Up / South and the value is 0).
- `interactWithBlock()` and `interact()` raise NO script tap events - do not use them to test taps.
- A simulated player cannot answer a form: `form.show()` never resolves for it. To test what a menu
  button does, append a small hook to a COPY of the pack script that answers `show()` from a queue.
- Flowing water pushes simulated players; teleport them back before every case.
- Run controls next to every claim (a lever or crafting table for "the tap did something", plain stone
  for "nothing built in").
