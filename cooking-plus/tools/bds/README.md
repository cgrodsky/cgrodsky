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
- Cooking Plus v0.20.1 (never handed out): the new guard asked `getEntitiesFromViewDirection` with a
  distance like 2.8, which the game cuts down to 2 - a villager or armor stand touching the machine was
  missed from about half of the standing distances and a click on it was swallowed. And in Creative the
  take-back of a soup's free bowl took the first bowl it found, also a renamed one. Fixed in v0.20.2.

## Which pack version a world gets (1.26.71.1)

`worlds/<world>/world_behavior_packs.json` / `world_resource_packs.json` name a pack id + version. Tried
with about 30 short starts (asked version -> installed versions -> what ran):

| asked | installed | runs |
|---|---|---|
| 0.19.0 | 0.19.0 + 0.19.1 | 0.19.0 (exact wins, no hint that a newer one exists) |
| 0.19.0 | 0.19.1 | 0.19.1 |
| 0.19.0 | 0.19.2 + 0.19.9 + 0.19.20 | 0.19.2 (smallest higher third number) |
| 0.19.5 | 0.19.4 + 0.19.20 | 0.19.20 (higher third number before a lower one) |
| 0.19.5 | 0.19.1 + 0.19.4 | 0.19.4 (else the highest lower version) |
| 0.19.0 | 0.18.5 + 0.20.0 | 0.18.5 |
| 0.21.0 | 0.18.5 + 0.19.9 + 0.20.0 | 0.20.0 |
| 0.19.0 | 0.20.1 | NOTHING: `Configured pack ... was not found and was ignored`, `Pack Stack - None` |

In the last case the world runs without the add-on: its items are deleted from chests, barrels, shulker
boxes, hoppers and chest minecarts in every area that gets loaded (even with nobody online), for good.
Placed blocks and items lying on the ground come back when the pack is back. So an update must step
only the third number, or the world's two pack lists must be changed to the new version first.

The server never rewrites those two lists: a world that asked for 0.20.0 and ran 0.20.2 because only
that was installed still asks for 0.20.0 afterwards, and goes back to it without a message when the old
pack is installed again. (Seen for 0.20.0 -> 0.20.1 and 0.20.0 -> 0.20.2: every block, chest item and
running hot-plate cook was intact.)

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
the thing in the hand: 42 cases with eggs, snowballs, milk, potions, food, a bow, a fishing rod, plus
controls (plain stone, sneaking, a mob in front of / touching / behind the machine, a use that comes
long after the tap). v0.20 fails 17 of them, v0.20.1 fails 2 (a villager and an armor stand that touch
the machine), v0.20.2 none.

`play/painted_menus.js` (since v0.20.3, 29 cases) checks the painted machine screens: it presses their
buttons BY NUMBER, the way the tap spots on the pictures do, and checks what the next screen says and
what lands in the backpack (take from the Fridge, turn its pages, an empty shelf; brew at the Teapot,
pick from its list, tap an ingredient slot; Microwave, Coffee Machine, Water Filter; the plain list by
sneaking; a machine without a picture; the exact shape of every title; the one-time chat hint; a press
after the machine was removed; a player who leaves). One part runs with `real: true`: the hook then
also hands every form to the real engine, to see that it accepts them.

`play/live_machines.js` (since v0.20.3, 28 cases) checks the live parts with three players: a whole
brew (water, heat, the time per fire, the "ding"), the tank and the fire being filled, the Coffee
Machine's power, the Microwave's 15 seconds with STOP and the switch, the Water Filter and drinking its
bucket, breaking / blowing up / replacing a busy machine (what drops), the guard against breaking the
machine with the click that pressed a menu button, two players at one machine.

`play/reload.js` (since v0.20.3; pass `2` as the fourth argument: the server is started twice on the
same world) uses five machines, stops the server and checks after the second start that everything they
held is still there (water, heat, power, a waiting bucket, a dish that was cooking, a long cook).

For all of them, `hook.js` (appended to a COPY of the pack script) answers `form.show()` from a queue and
reports forms, chat lines, sounds, action-bar texts and commands as script events; an answer can be a
button number, `'busy'`, `'reject'` or `{ i: <number>, wait: <ticks> }`. `lib.js` has `menuKit()` with
`tap()`, `machine()`, `setMachine()`, `wipe()` and friends.
What the game DRAWS cannot be seen here - `cooking-plus/tools/ui/check_ui.py` checks the screen file
against Mojang's own UI files instead and can draw every machine state (see its first lines).

Run at most 3 servers at once on 4 cores. When several start together a chunk at the edge of the test
floor can still be missing; `lib.js` then starts the scenario again a tick later.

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
- `getEntitiesFromViewDirection({ maxDistance })` cuts `maxDistance` down to a whole number (1.99 acts as
  1; below 1 nothing is found). Round up with `Math.ceil`. The ray stops at the first solid block, so a
  mob behind a machine is not returned. It does return the horse or camel the player is riding.
  The cut-off goes by the distance from the head to the near side of the mob (the `distance` the call
  reports is about 0.1 shorter).
- `getBlockFromViewDirection({ maxDistance: 6 })` reaches less than 6 blocks on a line that points down
  (an oven 5.0 to 5.6 blocks away was not returned; on a level line a fridge at 5.95 was).
- `dimension.spawnEntity()` hands out a BABY cow or villager in about 7 of 100 spawns. A test that needs
  the mob on a line of sight must replace it (`getComponent('minecraft:is_baby')`), as `held_items.js` does.
- `interactWithBlock()` and `interact()` raise NO script tap events - do not use them to test taps.
- A simulated player cannot answer a form: `form.show()` never resolves for it. To test what a menu
  button does, append a small hook to a COPY of the pack script that answers `show()` from a queue.
- `form.button("")` (an empty text, used for an empty slot of a painted screen) is accepted, with or
  without a picture path.
- Things a simulated player drops or that fall next to it are picked up within a few ticks: count the
  drops AND the inventory. A block set by script does not raise `playerPlaceBlock` / `playerBreakBlock`;
  `player.breakBlock()` and `createExplosion()` do raise the break / explode events.
- Flowing water pushes simulated players; teleport them back before every case.
- Run controls next to every claim (a lever or crafting table for "the tap did something", plain stone
  for "nothing built in").
