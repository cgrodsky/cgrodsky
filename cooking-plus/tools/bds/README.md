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

`play/live_machines.js` (since v0.20.3, 40 cases) checks the live parts with three players: a whole
brew (water, heat, the time per fire, the "ding"), the tank and the fire being filled, the Coffee
Machine's power, the Microwave's 15 seconds with STOP and the switch, the Water Filter and drinking its
bucket, what every title says (state, the step a run is in, which gauge moved with the last press),
the make button without the ingredients, breaking / blowing up / replacing a busy machine (what drops),
a piston that pushes a cooking machine away, the guard against breaking the machine with the click that
pressed a menu button, two players at one machine, the device clock set back while the world is open.

`play/hand_out.js` (since v0.20.3, 10 cases) checks what goes in and what comes out: a recipe that
gives two, recipes that take two of one thing, the Fridge's own Egg where a recipe says Egg (STOP gives
the same kind back), a recipe picked from the full list, and full pockets (what a machine hands out
then drops at the player's feet).

`play/reload.js` (since v0.20.3; the server is started twice on the same world) uses five machines, stops the server and checks after the second start that everything they
held is still there (water, heat, power, a waiting bucket, a dish that was cooking, a long cook).

`play/protected.js` (since v0.20.3, 4 cases): here the tester pack plays a protection add-on that
refuses every tap of the player "Stranger". Seen on 1.26.71: the pack that stands FIRST in the world's
Behavior Packs list gets `beforeEvents.playerInteractWithBlock` first, and once it sets `cancel` the
packs after it do not get the event at all. `run_play.sh` puts the tester first; with
`PACK_ORDER=mod-first` in front of the command the add-on comes first, and the test then shows the
machine opening for the Stranger (it is supposed to fail that way round).

`play/block_motion.js` (since v0.20.3, 25 cases) reads the block state `cp:anim` of a machine EVERY
tick: all six moving machines have the pictures 0..15; a tap plays whole rounds of 15 pictures, one per
tick, and ends on picture 0; a second tap while a Toaster, Blender or Oven moves makes it longer
without a break and it still ends at the end of a round; the Fridge door opens, stays open and shuts
(also when tapped again while it closes: no jump); a machine left on an in-between picture plays its
round to the end - no jump - within two seconds of a player coming near (and is left alone while
nobody is near); a Microwave that cooks but stands still turns again; a cooking Microwave turns for
the whole 15 seconds, a look at its menu does not cut that short, and STOP ends it within three
ticks; coal under a brewing Teapot: the steam goes on until the (now faster) tea is done; the
movement follows the CLOCK (the game stood still while the dish got done: rest at once; the clock
set back: it moves until the dish is really done) and always ends at the end of a round; a piston
pushes a Fridge with its door open and a cooking Microwave: at the new place the door shuts picture
by picture and the plate turns on to the end of its round, both within a second; a command puts
another kind of machine where one is moving: the new block is never shown the old one's pictures.

`play/left_moving.js` (since v0.20.3; two starts) cuts movements off: a machine far away is set
moving and its part of the world is unloaded; then six machines are left moving when the server stops.
Without anybody tapping, each must come to rest when it is loaded again - picture by picture, never
a jump - or go on moving if it is still cooking, and the world's list of unfinished movements
(`cp:moving`) must be empty in the end. In the
second start the only player stands 40 blocks away, so it is that list that puts them right and not
the mod's look around the players.

`play/update.js` (since v0.20.3; two starts, and `OLD_ADDON=<an older cooking-plus.mcaddon>` in front
of the command) is the update a player does: the first start runs with the OLDER file, places every
block, leaves machines on in-between pictures and fills a chest; before the second start the new
pack's files take the old ones' place (the world's own pack list still names the old version). Every
block, state and chest item must still be there; the machines the old version left on a picture stay
on it while nobody is in the world and come to rest by themselves, picture by picture, when a player
joins; then they must move the new way.

`play/edge_cases.js` (since v0.20.3, 12 cases) holds the corners a review found unguarded by changing
the script in small wrong ways: steps with letter digits and the last step, flames going down when a
brew uses up a fire level, live parts in the plain list, the make button with only some of the things,
a live part pressed on a screen that is out of date, coal under a half-done tea.

`play/new_blocks.js` (since v0.20.4, 21 cases) checks the blocks made from Cam's models: the 170 placeable
foods, the Slushy Maker, the Chocolate Fountain, the Air Fryer and the Knife Block are in the game and can
stand turned four ways; a player who puts one down gets it turned the way he looks; the fountain switches
on with a tap, dips one strawberry / marshmallow / apple / cookie per tap while it runs (Survival: one is
used up; Creative: none; full pockets: the dipped one lies at the player's feet) and switches off with a
tap with an empty hand or with Liquid Chocolate (a tap with anything else leaves it running); the Air Fryer
and the Slushy Maker switch on and off; the game itself crafts his four recipes in a Crafter block (filled
with `replaceitem block ... slot.container <n>`, started by a redstone block on top) and crafts nothing
when an ingredient is missing; "use" with eggs in the hand
throws nothing at a fountain; a tap another add-on refused switches nothing; each block drops itself.

`play/update_data.js` (written by the review of v0.20.4) is for one step only, v0.20.3 -> v0.20.4, where
the Coffee Machine and the Water Filter turned from cubes into models: run it with
`HOOK_OLD=1 OLD_ADDON=<the v0.20.3 file>` in front (`HOOK_OLD=1` adds the test hook to the OLD pack too, so
the test can read what the old script saved). First start: coffee made, two filters with a waiting bucket.
Second start: the same data is saved, the screens show it, the bucket is handed out once, a broken filter
drops its bucket.

Before a file goes out, run all twelve (`taps_and_eating`, `held_items`, `painted_menus`,
`live_machines`, `hand_out`, `reload`, `protected`, `block_motion`, `left_moving`, `update`,
`edge_cases`, `new_blocks`), each into its own new folder. Run `update` twice: once with the last
release as `OLD_ADDON` and once with an older one.

For all of them, `hook.js` (appended to a COPY of the pack script) answers `form.show()` from a queue and
reports forms, chat lines, sounds, action-bar texts and commands as script events; an answer can be a
button number, `'busy'`, `'reject'` or `{ i: <number>, wait: <ticks> }`. `lib.js` has `menuKit()` with
`tap()`, `machine()`, `setMachine()`, `wipe()`, `clock()` and friends. `clock(ms)` moves the clock the
PACK sees (the hook replaces its `Date.now`; the tester's own clock stays real) - that is how "the
device clock was set back" is tested. A run can also be planted with `setMachine(.., { job: {...} })`
with a start time in the past, to open a screen at an exact point of a run.
Read what a machine has saved BEFORE something moves or removes it: the pack's sweep for machines
that are gone can come at any moment after that.

Every scenario says in its first lines what a full run of it is, and `run_play.sh` holds the run to it:

```js
// starts: 2            the server is started twice on the same world (1 if the line is missing)
// needs: OLD_ADDON     must be run with OLD_ADDON=<an older cooking-plus.mcaddon> in front
// verdicts: 3 4        the first start must end with "RESULT pass=3 fail=0", the second with "pass=4 fail=0"
```

`run_play.sh` ends with `--- clean` (exit code 0) only if every start gave exactly those verdicts, the
tester said DONE and the server then stopped the normal way, nothing broke inside the tester or the
hook, and the game logged no warning or error about the pack. Anything else ends with `--- NOT CLEAN`
and exit code 1 (a wrong way of calling it - a missing `OLD_ADDON`, a folder that exists - ends at
once with exit code 2). So "clean" cannot come from a run of which half never happened. When a case
is added or taken out, change the `// verdicts:` line with it.
Do not edit `run_play.sh` in place while a run is going - bash reads a script while it runs. Write
the new file next to it and `mv` it over the old one.

## The quick check without a game

`cooking-plus/tools/fake/run.sh cooking-plus.mcaddon <new work folder>` plays the SHIPPED script
against a small stand-in for the game's script interface (`server.mjs`: blocks, ticks, world
properties, players, pistons, parts of the world that unload). About fifteen seconds. It taps a
moving machine again at every tick of its movement, puts coal under a tea at every tick of the brew,
presses STOP and START at every place of a round, lets the game stand still and sets the clock back
in the middle of a cook, unloads, pushes with pistons six ways, puts every machine on every picture
with nothing moving it, plays at random and leaves everything alone for 40 seconds - then every
machine must be at rest, a movement must have ended at the end of a round, and nothing may have
jumped. It is not the game: it finds slips in the script's own logic fast (it found two in v0.20.3
that the server tests of that moment did not: a second tap ended the movement in the middle of a
round, and a machine swapped by command and then pushed by a piston stayed on a picture). What the
game itself does only the real server shows.

The checks (`run.sh` prints one line each): `door_and_stop`, `second_tap`, `second_tap_rest`,
`coal_and_tap`, `look_around` (t7: the look around the players), `clock_and_cook` (t8: a cooking
machine and the clock), `menu_callers` (t9: STOP, a late START, the door from a tap, the rounds of a
tap - through the menus), `notes_and_nets` (t10: the note in the world, a second player, the Nether,
pistons six ways, the cap of 200, STOP and a tap in one tick, the world's top and bottom, another
kind of machine set by command where one is moving), `cases` and `random_play_<n>`. The last three test files came out of a review that made 55 small wrong
changes to the movement code and looked which ones the quick set of that moment let through.

What the game DRAWS cannot be seen here - `cooking-plus/tools/ui/check_ui.py` checks the screen file
against Mojang's own UI files instead and can draw every machine state and the motion frame by frame
(see its first lines).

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
