# CLAUDE.md — project memory

This file is auto-loaded every session. It captures hard-won facts so a fresh
session is productive immediately. Keep it project-only (no personal info — this
file is committed to GitHub).

## What's in this repo

- **`admin-essentials.mcpack`** — THE main project. A Minecraft **Bedrock** behavior-pack
  add-on ("Admin Essentials"), delivered as an importable `.mcpack`. This is the thing
  we actively build. **Current version: v1.41** (see manifest `header.version`).
  As of **v1.39** it ALSO ships as **`admin-essentials.mcaddon`** (behavior pack + a new
  resource pack + the bundled True Hit Particles RP) because the player-shop feature adds
  **custom blocks** (`ae:cash_register`, `ae:package`) whose geometry/textures need a
  resource pack — a single `.mcpack` can't carry both, so prefer delivering the `.mcaddon`.
  **v1.40** added: enchanted/named/damaged items are sellable (data preserved via
  `serializeStack`/`deserializeStack`/`giveLine`; shop entries carry an `eid` + optional
  `data`), multi-frame "sliding" block animation (integer `ae:anim` state `[0..4]` +
  one geometry frame per permutation, stepped by a `system.runTimeout` chain in
  `animateShop`), and a second `afterEvents.playerInteractWithBlock` tap handler as a
  fallback (deduped by a per-block `tapOk` key). Items whose NBT we can't round-trip
  (shulkers/potions/books/tipped arrows/fireworks/filled maps/entity buckets) are refused
  via `sellableItem()`. Build scripts: `build_blocks_v140.py` (geometry+block JSON) then
  `build_v140.py` (bundles the `.mcaddon`).
  **v1.41** (OUT OF BETA): pack renamed off "Beta" (`header.name` = "Admin Essentials v1.41")
  and the red BETA badge removed from `pack_icon.png` (mirror-filled the corner) — but
  **manifest `dependencies` MUST stay `"beta"`** (custom-command API) and the world still needs
  the Beta APIs experiment. Rewrote `openInsee` (/a:insee): fixed an item-loss bug (now
  removes from source FIRST, then adds, restoring on failure), added armor+offhand view/take,
  a self-insee guard (`admin.id===target.id`), and stale-item/offline guards. Shop shulker
  message now points to `/a:trade` (which keeps hidden contents — shulkers CANNOT be serialized
  to JSON at any Bedrock version, but the REAL item moves fine via trade/clone). Build: `build_v141.py`.
- **`cooking-plus.mcaddon`** + **`cooking-plus/`** — the "Cooking Plus" mod (kitchen machines with
  painted UIs, ~285 food items cut from Cam's own sprite sheets, recipes, food effects). Designed by
  Cam. **Current version: v0.20.7** (`VER` in `cooking-plus/build/build_cp_pack.py`). See
  "Working on Cooking Plus" below.
- **`cooking-plus-bare-bones.mcpack`** — optional simple look for Cooking Plus' blocks and placed foods (see "Bare Bones look").
- **`cooking-plus/prototypes/`** — stand-alone single-machine test add-ons Cam builds outside this
  repo and hands over for debugging (Coffee Machine V1.4.1, Water Filter V1.2). His uploads are kept
  untouched in `uploads/`; `build_prototypes.py` applies the fixes; `tests/run.sh` runs Node tests
  against fake `@minecraft/server` modules. These use the STABLE script API (`"2.0.0"`, no Beta APIs).
- `admin-essentials-README.md` — human-facing command list / docs for the add-on.
- `windows12/` — a separate "Windows 12" web project (static site: `index.html`,
  `css/style.css`, `js/*.js` — window manager, apps, a Copilot clone, games). Not related
  to the Minecraft add-on.
- `game-selector.mcpack`, `*.mkcd`, `index.html`, `README.md` — older/aux files.

## Working on Admin Essentials

The pack is a zip. Its real source is **`scripts/main.js` inside `admin-essentials.mcpack`**
(~2100+ lines). There is no loose source tree — extract, edit, repack.

Typical build loop (run from repo root, use the scratchpad for temp files):
1. Extract `scripts/main.js` from the mcpack to the scratchpad and edit it there.
2. `node --input-type=module --check < main.js` — must pass. **Use THIS (ESM) form, not
   plain `node --check main.js`.** The file is an ES module (`import ...`). Plain
   `node --check` parses in lenient/sloppy mode and SILENTLY MISSES duplicate top-level
   declarations (e.g. two `function countItem`), which Bedrock rejects as a parse-time
   `SyntaxError: Identifier '...' already declared` — stopping the ENTIRE pack from loading
   so NO commands register. The ESM check catches it.
3. Static sanity: count commands (`name: "a:xxx"`), check for dup command names AND dup
   top-level `function`/`const` names, and verify `{}`/`()`/`[]`/backticks are balanced.
4. Repack: replace `scripts/main.js` in the zip, bump `manifest.json`
   `header.version` and `header.name` ("Admin Essentials vX.YZ").
5. Commit + push to the dev branch, then deliver the `.mcpack` to the user.

## Working on Cooking Plus

- Build: `python3 cooking-plus/build/build_cp_pack.py` (deterministic: the same sources give the same
  bytes, so a rebuild without changes shows no git diff; writes `cooking-plus.mcaddon` in the repo
  root). Every input lives in `cooking-plus/build/` (script source = `cp_main.js`), and
  `build/items` is a symlink to `cooking-plus/items/`. Bump `VER`, rebuild, then
  `unzip -p cooking-plus.mcaddon CookingPlus_BP/scripts/main.js | node --input-type=module --check`.
- **Never point a build at the scratchpad** - it is wiped between sessions. Up to v0.20 the build read
  the 3D apple models from there and would have dropped them silently in a new session. Cam's original
  asset zips (the 337-model "asset pack V2", the cocoa / machete / hot plate pack, his Blockbench
  machine models) are kept untouched in `cooking-plus/assets/uploads/`.
- New item = drop `cp_<name>.png` into `cooking-plus/items/` (becomes `cp:<name>`, shown in creative).
  It is edible if `<name>` is in `FOOD` (nutrition, saturation float) in the build script.
- **Use Cam's exact art. Never redraw, recolor or generate art unless he asks for it.**
- Its manifest dependencies stay `"beta"`.
- **Version numbers: from now on step only the THIRD number** (`VER` 0.20.4 -> 0.20.5 -> ...), never
  hand out a number lower than one already handed out, and never two different files with one version.
  How a world finds its pack (measured on a real 1.26.71 server; the game app could not be tested): the
  exact version it was saved with; if that is gone, the smallest higher third number with the same first
  two; else the highest lower version. A higher SECOND number is never taken: the world then runs
  WITHOUT the mod and the mod's items are deleted from chests in loaded areas (placed blocks and
  dropped items survive). 0.18 -> 0.19 -> 0.20 were all such steps. With old and new both installed
  the world stays on the old one until its Behavior AND Resource pack are switched.
- Both pack names carry the version (`Cooking Plus v0.20.4`, from `VTXT` in the build script), so two
  installed versions can be told apart. Update note to hand over with every file: copy the world first,
  import the new file WITHOUT deleting the old pack, then check in the world's settings that Behavior
  Packs and Resource Packs both show the new name before pressing Play; "pack missing" = do not open.
- **Check packs on the real engine before shipping:** Mojang's Bedrock Dedicated Server runs offline
  in the sandbox and its content log shows what the game really rejects. How-to + helper scripts:
  `cooking-plus/tools/bds/README.md`. (No screen: it cannot show looks or press menu buttons.)
  `cooking-plus/tools/bds/play/run_play.sh <bds_base> <new folder> [scenario.js]` play-tests the built
  add-on with a simulated player in about two minutes (default scenario: taps, sneaking, menus opening,
  eating at machines; `play/held_items.js`: a machine tap never uses the held item;
  `play/painted_menus.js`: every button of the painted screens; `play/live_machines.js`: the tank, the
  fire, the power meter, the clock, STOP, the switch, what each title says (state, step, what moved),
  breaking / blowing up / pushing a busy machine; `play/reload.js`: what the machines hold survives
  closing the world; `play/protected.js`: a tap that another add-on refused opens nothing;
  `play/hand_out.js`: what goes into a machine and what comes out, full pockets; `play/block_motion.js`:
  the machine blocks' movement, picture by picture, every tick; `play/left_moving.js`: a movement cut
  off by unloading or by closing the world is put right; `play/update.js` with
  `OLD_ADDON=<an older cooking-plus.mcaddon>` in front of the command: a world made with the older
  file keeps every block, state and chest item when the new files take its place;
  `play/edge_cases.js`: the corners a review found unguarded; `play/new_blocks.js`: the blocks made
  from Cam's models - there, turned four ways, the fountain's dipping, the switches, his crafting
  recipes made by the game in a Crafter block).
  One more, only for the step from v0.20.3 (the two cubes that became models):
  `HOOK_OLD=1 OLD_ADDON=<v0.20.3 file> run_play.sh <bds_base> <new folder> play/update_data.js` -
  what the Coffee Machine and the Water Filter hold is still there after the update (`HOOK_OLD=1` puts
  the test hook into the old pack too, so the test can read what the old script saved).
  `play/plates.js`: food needs its dish, drinks spill on a plate, what comes back.
  `play/vending.js`: the Vending Machine's two screens, diamonds in and out, the 16 colours.
  `play/vending_recipe.js`: the game crafts every one of the 704 Vending Machine recipes.
  Run all fifteen before a file goes out (each into its own new folder; the last line must be
  `--- clean`; `update` once with the last release and once with an older one); up to three servers
  at once work fine.
  Each scenario says in its first lines what a full run of it is (`// starts: 2`, `// needs: OLD_ADDON`,
  `// verdicts: 3 4` = how many verdicts each start must give) and `run_play.sh` holds the run to that:
  a run with a start missing, a start that gave fewer verdicts, or a server that did not stop the
  normal way is NOT clean. A new or changed case = change the `// verdicts:` line with it.
  Never edit `run_play.sh` in place while a run is going (bash reads a script while it runs): write a
  new file and `mv` it over the old one.
- **Painted machine screens (v0.20.3).** `cooking-plus/build/cp_ui.py` (run by the build) writes the
  resource pack's `ui/server_form.json`, the pieces in `textures/ui/cpui/` (all cut from Cam's five
  pictures `build/cp_gui_*.png`) and the script table `scripts/cp_ui.js`. The screen is an ordinary
  `ActionFormData`; the resource pack paints it ONLY when the title starts with the marker
  `§c§p§u§i§<n>§r` (n: 1 Fridge, 2 Teapot, 3 Coffee Machine, 4 Microwave, 5 Water Filter) - every
  other form, from any pack, keeps Minecraft's own look. Rules that must hold together:
  - Tap spots on the picture are tied to the form's buttons BY NUMBER (`UI_BTN` / `UI_SCREENS[..].x0`
    in `cp_ui.js`): `openPainted` in `cp_main.js` must send its buttons in exactly that order.
  - After the marker come FLAGS (`§<letter>§<hex digit>...`, table `UI_FLAG`; a title without the `§`
    reads like `g3h9s3j1q300t143`, a Teapot right after BREW): `g` cups of water, `h` heat, `s` flames, `m` power bars, `n` switch,
    `j` 0 idle / 1 running / 2 done, `q` how far a run is (Teapot: the fire it brews on, then the step
    of 32 as TWO digits; Water Filter: the step of 32, two digits; Microwave: whole seconds done, one
    digit) and `t<kind><old><new>` = a gauge that changed with the press before this form (kind 1
    water, 2 heat, 3 flames, 4 power bars, 5 switch; only the pairs in `MOVES`). The picture shows a
    piece for every value that differs from what Cam painted (he painted: tank full, heat bar empty,
    3 flames, 5 power bars, switch on, clock 00:15). Every press closes the form and the script opens
    a new one; `openPainted(..., was)` gets what the closing form SHOWED, so the new title can say
    what moved.
  - What moves, and how (every pixel is his; nothing is drawn):
    - A bar that fills (Teapot, Water Filter) is ONE picture of the whole filling with a `clip`
      animation: `"anim_type": "clip"`, attached as `"clip_ratio": "@server_form.<name>"` on an image
      with `"clip_direction": "left"`, `"clip_pixelperfect": false`, `"keep_ratio": false`.
      `clip_ratio` is the part cut AWAY, `clip_direction` the side that STAYS, ratio 1 = not drawn.
      One piece per start step: from `1 - k/32` to `0` in the time that is left (ms rounded UP, so
      the bar is never ahead of the machine).
    - The dish in the result slot is one bound icon (form button 4) with a "veil" over it (his own
      empty slot at alpha 0.6) that lifts when the run ends (alpha chain: a step of no length, a
      wait, a fade).
    - After a press: the water level and the heat bar glide (a band of the OLD look lies over the new
      state and is cut away by a clip animation in 0.4 s), flames and power bars fade (0.3 s), the
      Microwave's switch slides (his knob in 5 in-between places, shown one after another).
    - The Microwave's clock counts every second: digits put together from the lit and dark bars of
      his own display, one alpha chain each.
  - `"disable_anim_fast_forward": true` ONLY on the short press moves (they would be half over before
    the first frame is drawn). Never on what tells the time (bars, clock, veil, "Filtering..."): there
    the catch-up at the first frame is what keeps them right.
  - Every binding that reads a form button has `"binding_condition": "always"` (measured by others:
    with the default, fixed cells could stay empty the first time a form opens).
  - `"third_party_server_screen": {"$transition_time_push": 0, "$transition_time_pop": 0}` stops the
    form from sliding out and in at every press. This is the ONE thing that reaches other packs'
    forms too: while the pack is on, every pop-up form appears in place.
  - The readable name at the end has `§r` inside its words (`§rT§reapot`), so the v0.20.2 resource
    pack (which repainted ANY form whose title contained `Teapot`, `Fridge`, ...) cannot match it.
  - **Every rule that looks into the title asks `('@' + #title_text)`, never the bare `#title_text`**
    (see "JSON UI expressions" under the platform rules for why). The two shapes in the file:
    a piece = `(not ((('@' + #title_text) - 'FLAG') = ('@' + #title_text)))`; Minecraft's own form
    = `((('@' + #title_text) - 'M1' - 'M2' - 'M3' - 'M4' - 'M5') = ('@' + #title_text))` (the five
    screen markers taken out one after the other, ONE `=`), our screens = `(not <that>)`. With the
    bare title (up to v0.20.2 and in the first v0.20.3 builds) another add-on's form titled "Info",
    "1v1 Arena", "100 Coins" or "Yes" lost Minecraft's form and got all five machine pictures.
  - A machine's state belongs to the BLOCK: world dynamic property `cpm:<dimension>|x,y,z`. What the
    machine holds drops out (and the state is cleared) when a player breaks the block, it explodes, a
    player places a block there - and, by a sweep every 5 seconds, when the machine is simply no longer
    standing there (a piston pushed it away, a command replaced it). A block of the SAME kind set there
    by script or command keeps the saved state.
  - Sneak + tap with an empty hand opens the same menu as a plain list (needs nothing from the
    resource pack) - the way in if the picture ever fails on a device.
  - `python3 cooking-plus/tools/ui/check_ui.py <folder with Mojang's ui files> [--fetch] [--states <dir>]
    [--frames <dir>] [--png <dir>]` checks the file without a game (about half a minute): words and
    references against Mojang's files, tap spots, layout at nine screen sizes, the right pieces for
    every title the script can send (31 886), bars / clock / veil against the machine's own timing,
    every press move from the old picture to the new one, the "always" bindings and the transition
    setting. `--states` draws the machine pictures per state, `--frames` strips of frames over time
    (look at them after any change to the moving parts). Its tables of what must show are written
    by hand on purpose - do not derive them from `cp_ui.py`. It reads every rule the way the GAME
    does (its own model of the expression engine: brackets, re-reading of results) and tries the
    title rules on about 60 titles other add-ons might use. It also holds the file against hand
    tables of what it may be MADE of: only known words, only the pack's own top-level names, every
    list of bindings word for word, his picture plain and under everything, nothing on it but tap
    spots / item pictures / pieces that hang on one flag, no two pieces that show together on one
    layer over each other, pixel counts and colours of bars / fillings / veils, the side a level
    glides to. A change to `cp_ui.py` that adds a new kind of thing needs its table entry typed in.
    `--json <file>` checks another copy of `server_form.json` (used to test the checker itself: a
    review's 50 broken files that the older checker let through are all caught now).
  - What is known about the game's menu engine comes from Mojang's own UI files, from published
    packs, and from the measured rules of the mcbe-dev wiki (github.com/mcbe-dev/wiki: animation
    types, clip, bindings in forms, screen transitions). Mojang's own files never use `anim_type`
    `clip`; published add-ons do, attached the same way as here.
  - NOT confirmed: how a real game client draws all this (no client here). Ask Cam for a screenshot
    or a short recording. If the clip animations did not run on a device, the bars and glides would
    simply not show (the menus still work); the plain list is the way around any drawing problem.
- **Machine blocks that move (v0.20.3).** Fridge, Microwave, Teapot, Toaster, Oven and Blender have the
  block state `cp:anim` with 16 values: 0 = at rest, 1..15 = one round. One model per value
  (`build/cp_<machine>_<0..15>.geo.json`, 96 files); the script shows one picture EVERY TICK, a round is
  15 ticks (up to v0.20.2: 5 pictures, one every 3 ticks). Rules:
  - The six generators `build/build_<machine>.py` are the source of the models and of the block files
    (helpers in `build/cpmodel.py`: `NF` = 16, `num` = one decimal, `anim_states`,
    `anim_permutations`, `sheet`). Change a movement there, run the generator, then the build. Picture
    0 (the rest pose) and the textures are what they were in v0.20.2 - except the Microwave's light,
    which moved from the outside of its back wall to the inside.
  - In `cp_main.js`: `animate(block, rounds, swing, ticks)` (a tap: `MACHINE_META[..].anim` rounds;
    `swing` = the Fridge door: 1..15 to open, held on 15, back down to 0 just in time; `ticks` = play
    exactly that many). A second `animate` on a moving block only makes it longer. A plain movement
    (everything but the door) only ever stops at the END of a round - picture 15 is next to the rest
    pose, so nothing jumps back.
  - **Nothing jumps.** A chain that starts on a block that is NOT at rest (its own chain was lost:
    unloaded, pushed, the world closed) goes on from the picture the block stands on - the door from
    as far as it is open, a round with the next picture. The one exception is STOP (rest at once; the
    menu is open over it). The chain writes the block only when the picture changes (a door standing
    open is not written 45 times; whether the game skips an unchanged `setPermutation` is not measured).
    A chain belongs to the KIND of block it started on: when a command puts another kind there, the
    chain ends as if the machine were gone - the new block is never shown the old machine's pictures
    (a Toaster does not swing like a door) - and the look of `pushedAway()` hands a moving machine
    that now stands there on a picture to `putRight()`.
  - **A machine that is cooking moves by the clock, not by a count of ticks.** The run is timed with
    `Date.now()`; ticks stand still while the app is in the background or the game is paused, and
    run slow on a busy device - a counted movement then stops too early or too late. So the chain in
    `animate` asks every tick whether the machine at its place is still cooking (its saved job:
    `t0`, `ms`, not `fin`): while it is, the block keeps moving whatever was planned; when it is
    not, the round is finished and the block rests. More coal under a tea (`hurry()`) and a clock
    that was set back need nothing extra. `stopAnimation` (STOP) = at rest with the next tick.
  - A piston pushes a moving machine: it arrives next door on the picture it was on. `pushedAway()`
    (called when the chain - or the tidy-up below - finds no machine at its place) looks at the six
    neighbours and at the old place itself (pushed there and straight back) 4 and 12 ticks later and
    hands ANY moving machine there that stands on a picture without a chain to `putRight()` (any
    kind: a command may have swapped the block before the push). Not followed: two pushes within
    those ticks that carry it two blocks away, and a push in the last 3 ticks before the world closes
    or the place unloads (the old place's note is off already, the new place has none) - the look
    around the players below finds both as soon as somebody comes near.
  - A movement that cannot go on (the part of the world unloads, the world closes) would leave the
    block on the picture it was on. So the places of all unfinished movements are written into the
    world (`cp:moving`, at most 200), and `tidyMoving()` (every second) puts each right as soon as it
    is loaded and nothing moves it (`putRight()`): a machine that is still cooking moves on for the
    time that is left; any other goes to rest PICTURE BY PICTURE - the Fridge door shuts from as far
    as it is open, the others play their round to its end (only from picture 15, which looks like
    rest, straight to 0).
  - A second net for what that list cannot know - the game was killed before the list reached the
    disk, a machine that v0.20.2 left on a picture in an existing world, more than 200 at once:
    `lookAround()` looks once a second at the moving machines within 16 blocks (8 up and down) of
    every player (`dimension.getBlocks(new BlockVolume(a, b), { includeTypes }, true)`, measured:
    under 0.1 ms a look; each machine once a round however many players stand near it) and gives
    each one without a chain to `putRight()`. So no machine near a player stands on an in-between
    picture for more than a second unless a chain is moving it - and a block set to a picture by
    command near a player plays on to rest too.
  - `cooking-plus/tools/fake/run.sh cooking-plus.mcaddon <new folder>` plays the shipped script
    against a small stand-in for the game's script interface (about fifteen seconds: a second tap
    at every tick, coal at every tick, STOP, START at every place of a round, a game that stood
    still, the clock set back, unloading, pistons six ways, two players, the Nether, the cap of 200,
    random play, the look around players). It is not the game - it finds slips in the script's own
    logic fast; the real server stays the judge. A review made 55 small wrong changes to the movement
    code: what the quick set of that moment let through is what `t8_clock`, `t9_menu` and `t10_notes`
    were written for.
  - `python3 cooking-plus/tools/blocks/check_blocks.py cooking-plus.mcaddon --old <the last release>`
    checks every block model of the built add-on: there once, inside the size limits, every face cut
    from inside the texture (and not from a see-through corner), every PNG readable, 16 pictures per
    moving machine - and what each of the 16 pictures SHOWS, against tables typed in by hand in the
    checker (the door's 16 angles, 24 degrees a picture for plate and blades, the toast's heights,
    the steam puffs, the Oven's fire, the Microwave's light; everything else must equal picture 0),
    a limit per machine for the fastest part between two pictures (0 -> 1 and 14 -> 0 included),
    and with `--old`: the rest poses, the textures and the block files against the last release.
    **For a release always give `--old`** (without it the run says that it is not the release
    check). A movement changed on purpose needs its table entry typed in - do not derive the tables
    from the generators. `tools/blocks/selftest_check_blocks.py <addon> <new folder> --old <file>`
    makes 157 broken copies and looks that each is noticed with the words that belong to its fault
    (a review's 80 broken add-ons are all noticed too). Looks are NOT checked: after changing a
    movement draw it (`cpmodel.sheet`) and look. `python3 cooking-plus/tools/blocks/front_view.py cooking-plus/build
    <new folder>` draws what the preview sheets hide: the Microwave straight from the front with the
    door left out (light, plate, food), its plate alone, the Blender's inside and its blades alone.
- **Blocks made from Cam's models (v0.20.4).** `python3 cooking-plus/build/import_models.py` turns his
  files in `assets/uploads/` into `build/cp_<name>.geo.json`, `build/cp_<name>.png` and
  `build/imported_blocks.json` (parts, outline = the block's box, how it is drawn); `--check` only
  compares. The build reads those files, never the uploads. What is in:
  - Water Filter and Coffee Machine (ids kept: `cp:water_filter`, `cp:coffee`; cubes up to v0.20.3),
    Knife Block, Air Fryer, Chocolate Fountain, Slushy Maker, and 170 placeable foods
    `cp:placed_<name>` in eight shapes (a block may not have an item's id, and 63 of the names are
    items). All turn to face the player (trait + four rotations, see the platform rules).
  - A block that is switched on has the state `cp:on` (a permutation swaps the texture, and for the
    fountain and the Slushy Maker the model too). `flipOn()` in `cp_main.js`; the three are in
    `TAP_BLOCKS`. Fountain: off + any tap = on; on + a tap with a thing from `DIPS` in the hand = one
    dipped food; on + an empty hand or Liquid Chocolate = off (the note in his zip); on + anything else
    = nothing (so the dipped food in the hand does not switch it off).
  - Crafting recipes from his files (`recipes/`): Hot Plate, Machete, Garlic Bread, Tiramisu. In his
    pack a placeable food IS the food, so an ingredient like his `ciabatta` is `cp:placed_ciabatta`.
  - Rules the converter keeps (it stops if one breaks): Blockbench projects are converted the way
    Blockbench exports (X mirrored, up/down UVs reversed) - the `.geo.json` files inside his zips are
    mirror images of his own projects, so the `.bbmodel` files are the source. All face positions of a
    model are rounded to one decimal TOGETHER and keep their order (`snap_boxes`: no part thinner
    than 0.1, a face that could be seen in front of another stays at least 0.1 in front - rounding
    part by part doubled the faces lying in one plane). The still and the running model of one
    block are rounded TOGETHER (`snap_models`), so a part both have does not move when the block is
    switched. Faces he put in one plane himself stay there. See-through dots of a texture that no face
    shows are filled with the colour next to them so the block can be drawn `"opaque"`; a dot that a
    face shows is never changed. His clear glass (the coffee pot, the tall glasses) keeps its alpha
    and those blocks are drawn `"blend"`.
  - Textures that move: `textures/flipbook_textures.json` (see the platform rules). The block's
    texture file is the first picture of the tall file.
  - `check_blocks.py` holds all of this against hand tables (`MODEL_BLOCKS`, `PLACED`, `FLIPBOOKS`,
    `HARDNESS`, `SAME_PARTS`) and, as step 11, against `tools/blocks/pinned.json`: a check sum of every
    part of every new model (place, size, each face's piece of the texture) and of every dot of every
    new texture, per picture for the moving ones. The tables alone did not notice a mirrored model, a
    moved inner part, two swapped pictures or a strip played backwards (a review made 30 such copies).
    The pins were written from the build whose models a review had compared with his Blockbench files
    face by face. After a change made on purpose: draw the models, LOOK, then
    `check_blocks.py <addon> --write-pins`. Never write the pins just to make a run pass.
  - `python3 cooking-plus/tools/stuff_list.py` writes `STUFF_LIST.md` from the built add-on.
  - `cooking-plus/tools/sprites/slushy_items_from_sheet.py` reads item pictures out of his JPEG sheet
    (one painted dot = about 16 screen dots; the Straws have their own grid, measured on the sheet:
    two dots per stripe, three per row. Never scale a pixel painting down - it blurs; find its grid).
- **v0.20.5: lag, Slushy Maker, dishes, new food models.**
  - Lag: a flipbook texture is copied by the game all the time, so only the dots that move are in it: 64 x 64
    tiles (`cp_slush_moving`, `cp_chocolate_flow`) drawn through a second material instance (`"slush"`, `"flow"`;
    the faces carry `"material_instance"`, their UVs are counted in the MODEL's texture size). Faces wholly
    hidden by other parts are left out, textures are packed tight without losing a dot (`cp_vending`). That
    this was the cause of the lag on Cam's device is NOT proven.
  - Slushy Maker: states `cp:on`, `cp:red`, `cp:blue` (0..4 cups), 25 models. Empty hand = on/off; Slushy
    Mixture fills both tanks and is used up; an Empty Slushy Cup takes a cup from the tapped tank, only when
    on; off = no movement; broken with slush in it `cp:slush_spill` runs out (`slushRunsOut`, swept away after
    100 ticks, list in the world property `cp:spills`).
  - Dishes: a placeable food only goes on / in its dish (`plateTap`; tables `WARE`, `TWINS`, `SPILL` in the
    built `scripts/cp_plates.js`; state `cp:dish` 1 = the block's own item, 2 = the food item of that name;
    loot tables give both back). A drink on a plate = `cp:spilled_plate_<colour>`: drinkable, gives the plate back.
  - Food models: `build/foods/make_foods.py` writes `food-bbmodels/*.bbmodel` (188; `--check` compares), then
    `import_models.py`, then the build. Cam asked for these models to be made.
- **v0.20.6: the Vending Machine.**
  - Two painted screens (6 = shop, 7 = "PURCHASING...", kind `vend`) cut from one picture of his (`build/cp_gui_vending.png`,
    IMG_0196). `build/cp_vend_art.py` makes every changing part out of his own pixels (digits 3, 8, 9 are put together
    from the digits he painted; his "Item sold out" message is not used). Items: `extract_vend_items.py`.
  - Script: `openVend`, `vendBuy`, `vendRun`, `vendSettle`, `vendList` in `cp_main.js`. Saved per block (`cpm:`): `c` = diamonds
    in it (0..99), `buy` = a sale under way. The sale is booked at the press, so nothing is lost or doubled when the
    menu closes. The PURCHASING window is closed by `uiManager.closeAllForms`.
  - 16 colours = 16 blocks `cp:vending_<wool colour>` (set `VENDS`: all one machine), one model, one small case texture each
    (`make_vending_colours.py`).
- **v0.20.7:** the Vending Machine's recipe (his picture IMG_1870: `WCI / RGR / ITW`; W = wool OR concrete of the machine's
  colour - the picture shows concrete, his words say wool - T = any trapdoor). The game has no item tag for trapdoors or
  concrete (asked with `ItemStack.getTags()` on 1.26.71), so the build writes 16 x 2 x 22 = 704 small recipe files; a new
  kind of trapdoor in the game = one more name in `TRAPDOORS` (the play test counts them). The Waffle Iron is his newer
  model `waffle_iron.bbmodel` (Blockbench "Java block" project: a face's numbers are sixteenths of its texture, whatever
  its size); it still only stands there. `play/update.js` needs an item only the new version has: v0.20.7 has none over
  v0.20.6, so its update runs are from v0.20.5 and older.
- **Bare Bones look:** `cooking-plus-bare-bones.mcpack` = a second, optional resource pack (own version, starts at v1.0.0) that
  lies ABOVE Cooking Plus and holds only `textures/blocks/*.png`: every block texture made flat and bright out of the one in
  the built add-on by `python3 cooking-plus/build/make_bare_bones.py` (needs numpy + scipy; run it after EVERY build that
  changes a block texture or model, step `VER` in it, and hand the file over too - the pack fits only the textures it was
  made from). `tools/barebones/check.py` holds it against the add-on, `tools/barebones/draw.py` draws before / after: look.
  Textures of a dark thing whose parts melt together go into `GENTLE`, one-dot parts that must stay into `SMALL_PARTS`.
  Nothing is taken from the Bare Bones pack by RobotPantaloons (its licence forbids passing changed copies on).
- **PlayStation:** a console cannot open `.mcaddon` files. The way in is a world on the iPad (joined from the Friends tab)
  or a Realm with the packs on. Not tried here; whether a Realm keeps "Beta APIs" is not confirmed anywhere we looked.
- **Sounds:** Cam sent four stock sounds from Pixabay as `.mp3`. Their licence does not allow passing
  the plain files on, so they are NOT in git (`.gitignore`; names and sources in
  `cooking-plus/assets/uploads/sounds/SOURCES.md`). `python3 cooking-plus/tools/sounds/make_sounds.py`
  (needs ffmpeg + numpy and the four files) turns them into the mono `.ogg` files in
  `cooking-plus/build/sounds/` that the build packs (kept in git, so the build itself needs none of
  that). Ids: `cp.microwave_run`, `cp.microwave_button`, `cp.coffee_pour`, `cp.knife_cut`.
- An item whose picture exists only as a screenshot: `cooking-plus/tools/sprites/filtered_water_from_screenshot.py`
  reads the pixel grid back out of the screenshot (no redrawing); the screenshot is kept in `assets/uploads/`.
- `cooking-plus/build/bb_to_geo.py` copies Blockbench coordinates straight into the geo file, so
  models come out mirrored left-to-right compared with Blockbench (see the Blockbench rule below).
  `cooking-plus/prototypes/src/bb_to_geo_exact.py` converts the way Blockbench does.

## CRITICAL Bedrock platform rules (these caused real, hard-to-find bugs)

- **Manifest dependencies MUST be `"beta"`** (not `"2.0.0"`) for `@minecraft/server` and
  `@minecraft/server-ui`. The custom-command registry is beta-gated on current game
  versions. Wrong version = **commands silently don't register at all**. Requires the
  "Beta APIs" experiment ON in the world (user has it on).
- **ALL custom-command enums/commands must share ONE namespace.** Mixing namespaces
  (`a:`, `we:`, `money:`...) throws `CustomCommandError: Custom Command Enum namespaces
  must match`. **Everything is under `a:`.** Keep it that way.
- **A custom command whose short name is also a vanilla command only works with its full name.**
  Admin Essentials v1.41 on a real 1.26.71 server logs `Custom Command alias [kick] already in use.
  Required to use full name [a:kick]` for `stop`, `reload`, `msg`, `list`, `kick`, `gamemode` and
  `enchant`: typing `/kick` runs the vanilla command, `/a:kick` runs ours. (All commands do register.)
- **Command handlers run in a READ-ONLY context.** Any world/entity mutation MUST be
  deferred inside `system.run(() => { ... })`. Forgetting this = the command appears to
  run but does nothing. (This bit us on xray/prefix toggles.)
- **afterEvents** (`playerBreakBlock`, `entityHurt`, `entityDie`, ...) ARE read-write —
  direct mutation is fine there, no `system.run` needed.
- **Custom BLOCKS can only "snap" between permutations — no smooth bone/keyframe tweening**
  (that's entity-only). Fake motion with several geometry frames swapped via an integer
  block state (`ae:anim [0..4]`) stepped by a `system.runTimeout` chain (re-fetch the block
  by coords each step, guard `typeId`). See `animateShop` + `build_blocks_v140.py`.
  A block state may have at most 16 values, and one picture per tick (20 a second) looks smooth:
  Cooking Plus does that (`cp:anim [0..15]`, see "Machine blocks that move").
- **A script chain that moves a block dies when its chunk unloads or the world closes, and the block
  is saved on the picture it was on.** Write the place down (world dynamic property) when a movement
  starts, take it off when it ends, and sweep that list for places that are loaded and not moving.
- **`Date.now()` and game ticks drift apart** (the app in the background, a paused game, a slow
  device, a device clock that is set). Something timed with the clock (a cook, a cooldown) and
  something counted in ticks (`system.runTimeout`, a block's movement) that must END TOGETHER need
  one of them to ask the other - never two separate counts.
- **A block pushed by a piston** is `minecraft:moving_block` at its new place for 2 ticks and then
  the block again, with all its states (seen on 1.26.71: a Fridge left on picture 15 arrived on 15).
- **Finding blocks of some kinds near a place** (1.26.71):
  `dimension.getBlocks(new BlockVolume(a, b), { includeTypes: [ids] }, true).getBlockLocationIterator()`.
  A box of 33 x 17 x 33 blocks costs 0.03 - 0.1 ms whether it is air or full of blocks; a box that
  reaches outside the world's height gives no error (it finds nothing there). `dimension.heightRange`
  is `{ min: -64, max: 320 }` in the overworld, `{ min: 0, max: 128 }` in the nether.
- **What a script writes into the world (dynamic properties) reaches the disk later than the blocks
  do.** After the game is killed (not closed) a world can hold blocks that are newer than the
  script's notes about them. A note alone is not enough to put things right after a crash - also
  look at the blocks themselves.
- **Block model limits (measured by others on Windows 1.26.70, see the mcbe-dev wiki):** a model may
  be at most 30 px long on any axis and reach at most 14 px outside the 16 px block (turned parts
  included). Over the limit the block is not drawn and every custom block in the same sub-chunk is
  hidden. Coordinates are rounded to one decimal place; `minecraft:transformation` turns only in
  steps of 90 degrees.
- **Changing how many values a block state has does not hurt a saved world** (seen on 1.26.71:
  `cp:anim` went from 5 values to 16; every placed block kept its value, also blocks left on an
  in-between picture). `BlockPermutation.resolve(id, { state: <value not in the list> })` does NOT
  throw - it gives some other permutation - so a test must read the state back.
- **JSON UI expressions (`source_property_name`), from the mcbe-dev wiki's measurements and its notes
  on the game's own code (1.26.70):**
  - The text that `-`, `+` or `*` gives is READ AGAIN by its looks: digits at the start make it a
    number (`1v1 Arena`, `100 Coins`), `inf...` / `nan...` in any case a number too (`Info`,
    `Nancy's Inventory`), `yes / no / true / false` a yes-or-no, a first character out of
    `* + - / < = >` an operator, `#...` a property name. Text from a binding is not re-read. So
    `((#title_text - 'x') = #title_text)` - "is x NOT in the title" - gives the wrong answer for
    such titles even when nothing was cut out. Put a character in front on both sides:
    `((('@' + #title_text) - 'x') = ('@' + #title_text))`.
  - A `)` closes a group only straight after a value, an operator or a closing quote (or after a `)`
    that closed nothing). In `x))` the second bracket closes NOTHING, and at the end of the rule
    only the innermost group still open counts - the rest is dropped without any error. So
    `(((a) = (b)) and ((c) = (d)))` is NOT "both": never join several bracketed comparisons with
    `and` / `or` in one rule. Chain instead: `(title - 'a' - 'b')` works from the left (measured).
  - A text and a number are equal only when both are "nothing" (empty text / 0).
- **The dedicated server does not read the resource pack's block files.** A `flipbook_textures.json`
  that is not even JSON, a block that asks for a model that does not exist, a texture key missing from
  `terrain_texture.json`, a box 20 px high: no log line (planted and run on 1.26.71). It does report too
  many state values, a bad `render_method`, a condition on an unknown state, the old icon form, a recipe
  without `unlock` and a recipe whose result does not exist. So "the server gave no warning" says
  nothing about models, textures or moving textures: only `check_blocks.py` and a game client do.
- **A block texture that moves (flipbook)** - the shape below is the one in Cam's zips and in published
  packs; NOT confirmed by the server (see above) or by a client here: the
  resource pack's `textures/flipbook_textures.json` is a list of
  `{"flipbook_texture": "textures/blocks/<tall file>", "atlas_tile": "<key of terrain_texture.json>",
  "ticks_per_frame": 2, "frames": [0, 1, ...], "blend_frames": false}`; the tall file holds the
  pictures one under the other, each as big as the tile's own texture. A block shows it by using that
  texture key. (How a game client draws it on a block with its own model was not seen here.)
- **A simulated player puts a block down with** `useItemInSlotOnBlock(slot, <floor block>, Direction.Up)`;
  with the trait `minecraft:placement_direction` the state then reads the way the player looks
  (yaw 180 = north, 0 = south, -90 = east, 90 = west; seen on 1.26.71).
- **Do NOT add a custom block COMPONENT (Custom Components V2) at block `format_version`
  1.21.80** — the flattened form is experiment-gated / mid-transition there, and a bad/
  unregistered component reference makes the block **fail to load (vanish)**. For block
  interaction use the global `playerInteractWithBlock` event (before for claimed-land safety
  + an after fallback), not a component. A block's `format_version` must be ≤ the client's
  game version; keep custom blocks at 1.21.80 unless we confirm the player's version.
- **Custom BLOCK ids may use their own namespace** (`ae:cash_register`, `ae:package`) — the
  one-namespace rule is only for custom COMMAND enums, not blocks.
- **`/execute in <dimension>` needs the bare name** (`overworld`, `nether`, `the_end`) —
  NOT namespaced (`minecraft:overworld`). But `world.getDimension()` accepts both.
  Always strip: `dimId.replace("minecraft:", "")` before `execute in`.
- **GameMode enum is PascalCase on beta** (`"Survival"`, `"Creative"`). Normalize before
  JS `===`: `String(p.getGameMode()).toLowerCase()`. (The `/gamemode` command itself is
  case-insensitive.)
- **`Container.addItem()` returns leftover** (does NOT throw when full). Handle the
  leftover (e.g. `spawnItem`) or items are lost.
- **Item icon at item `format_version` 1.20.60+ is `"minecraft:icon": {"textures": {"default": "<key>"}}`**
  (or the plain string `"<key>"`). The old `{"texture": "<key>"}` is dropped with only a content-log
  warning (`minecraft:icon -> texture: ... not present in the Schema`) - seen on a real 1.26.71 server
  for all 285 Cooking Plus items up to v0.18.
- **Custom item names:** the game looks up `item.<namespace>:<name>` (NO `.name` at the end; blocks do
  use `tile.<namespace>:<name>.name`). Simplest: give the item `"minecraft:display_name": {"value": "Nice Name"}`.
- **Crafting recipes at `format_version` 1.20.10 or newer MUST have `"unlock"`** or the game rejects
  them (`1.20+ Recipes require unlock data`) and the item cannot be crafted. Use
  `"unlock": {"context": "AlwaysUnlocked"}` (an object, not inside an array) or a list like
  `[{"item": "minecraft:wheat"}]`. Every vanilla recipe at 1.20.10+ has one.
- **Crafting does not hand empty buckets back by itself.** List them as a second result, like the
  vanilla cake: `"result": [{...}, {"item": "minecraft:bucket", "count": 2, "data": 0}]`. **Only a
  SHAPED recipe may do that:** a shapeless one with two kinds of result is refused by a real 1.26.71
  server (`unsupported multiple output types for result list in shapeless`), and with one result the
  bucket is simply used up.
- **Testing a crafting recipe on the server:** put a `minecraft:crafter` down, fill it with
  `replaceitem block <x y z> slot.container <0..8> <item> 1`, set a `minecraft:redstone_block` on top:
  after about a second the result lies next to it (a Crafter has no inventory component for scripts).
  A block's item works as an ingredient (`cp:placed_ciabatta`).
- **Blockbench exports Bedrock geometry with X mirrored** (`origin.x = -(from.x + size.x)`) **and
  the up/down face UVs reversed** (`uv += uv_size; uv_size = -uv_size`). A converter that skips this
  gives a model that is a mirror image of what Blockbench shows.
- **Block that turns to face the player:** trait `minecraft:placement_direction` with
  `enabled_states: ["minecraft:cardinal_direction"]` (the state = the way the player is LOOKING),
  plus four permutations with `minecraft:transformation` rotation: north `[0,180,0]`,
  south `[0,0,0]`, east `[0,90,0]`, west `[0,270,0]` (model front = north / -Z; rotation 90 turns
  north-facing to west). This is the table in Microsoft's `fabricator` sample. The state's default
  is `south` (rotation 0), so blocks placed before the trait was added keep rotation 0 (checked on a
  real 1.26.71 server: an old block loads with state `south`; how it is drawn was not seen).
- **`render_method: "alpha_test"` is culled at distance** and gets pinholes where face edges touch
  transparent texture gaps. Solid machines should use `"opaque"` with a fully opaque texture
  (bleed each face a couple of pixels into the gaps between faces).
- **`playerInteractWithBlock` (before and after) fires every tick while the use button is held.**
  Act only when `e.isFirstEvent` is true (still set `e.cancel` on every event).
- **The AFTER `playerInteractWithBlock` event only comes when the tap did something by itself** (a block
  was placed, a bucket poured, a lever flipped). A custom block with nothing built in never gets it for
  an empty hand, food or a tool - so a script that only listens to "after" opens its menu only while the
  player holds a block (which then also gets placed). The BEFORE event comes for EVERY tap, empty hand
  included: use it, set `ev.cancel = true`, and do the work in `system.run` (before-events are
  read-only). A cancelled before-event gets no after-event. Seen on a real 1.26.71 server; it broke
  every Cooking Plus machine up to v0.19.
- **Cancelling the block tap does not stop the game from then USING the held item** - ANY item, not only
  food: an egg, snowball or ender pearl is thrown, milk or a potion drunk, a bow drawn. Also cancel
  `beforeEvents.itemUse` (1) for a few ticks after the script took a tap from that player and (2) while
  the player is aiming at the block (`getBlockFromViewDirection`) and not sneaking. Cooking Plus up to
  v0.20 guarded food only. A simulated player cannot show the full sequence (see `tools/bds/README.md`).
- **Two add-ons listening to the same before-event** (seen on 1.26.71 with
  `beforeEvents.playerInteractWithBlock`): the pack that stands FIRST in the world's Behavior Packs list
  gets the event first, and once it sets `cancel`, the packs after it do not get the event at all. So a
  protection add-on (Admin Essentials land claims) must stand ABOVE Cooking Plus in that list, or a
  stranger's tap opens a machine on claimed land before the protection is asked.
- **Ray casts from script (1.26.71):** `getEntitiesFromViewDirection({ maxDistance })` cuts `maxDistance`
  down to a whole number (1.99 acts as 1, below 1 nothing is found) - round up with `Math.ceil`; the ray
  stops at the first solid block anyway. `getBlockFromViewDirection()`'s `faceLocation` holds only the
  part after the decimal point of the hit position (it reads 0 on the east / top / south face of a full
  block although the hit is 1 block further along).
- **A food's `using_converts_to` item is handed out in Creative too** (the dish is not used up, so every
  soup eaten gives a free bowl; vanilla stews do not do that). To take it back, remove one from a stack
  that `isStackableWith(new ItemStack(id))` - a plain one only; a renamed bowl is the player's own.
- **Most vanilla foods (bread, beef, potato, chicken...) have no `minecraft:food` component that scripts
  can see** (1.26.71: only `minecraft:apple` and custom foods do). They all carry the tag
  `minecraft:is_food`: test `stack.hasTag("minecraft:is_food")` as well.
- **Sounds: Bedrock does not play `.mp3`** - only `.ogg` (Vorbis), `.wav` and `.fsb`. A sound that should
  come FROM a place must be mono (a stereo file plays at full volume everywhere). They are listed in the
  resource pack's `sounds/sound_definitions.json` (`"format_version": "1.14.0"`, per id a `category` and
  `sounds: [{ "name": "sounds/<folder>/<file without ending>", "volume": 1.0 }]`; a `max_distance` there
  must be written as a decimal number, `16.0`); play with
  `dimension.playSound(id, location, { volume })` or `player.playSound(id)`; a long one is cut off with
  `player.runCommand("stopsound @s <id>")` (works on 1.26.71).
- **`new ItemStack(id, n)` is cut down to the item's stack size without an error** (2 milk buckets come
  back as 1). Hand out one stack at a time (`giveItem` / `dropAt` in Cooking Plus).
- **An item dropped next to a player is picked up within a few ticks.** A test that counts drops must
  count that player's inventory too.
- **A piston pushes custom blocks** (seen on 1.26.71: a `minecraft:piston` with `facing_direction` 4
  pushed a machine one block toward +x). Anything a script saved for the block's POSITION stays behind at
  the old place, and no event says which block went where (`afterEvents.pistonActivate` gives only
  `piston.getAttachedBlocksLocations()`, the places being left). Sweep for saved data whose block is gone.
- **World dynamic property names may hold `:`, `|`, `,` and `-`** (`cpm:minecraft:overworld|8,200,-6`
  works on 1.26.71). `afterEvents.blockExplode`, `afterEvents.playerPlaceBlock` and
  `beforeEvents.playerBreakBlock` (cancelable) exist there too.
- **Stable `@minecraft/server` 2.x:** `isValid` is a PROPERTY on Block/Entity/Player (not a method);
  top-level script code runs before the world is ready (subscribing and `system.run*` are fine,
  reading the world is not).
- Handlers return `{ status: CustomCommandStatus.Success | Failure, message }`.
- Param types: `CustomCommandParamType.PlayerSelector | String | Integer | Boolean`.
  Optional params must come AFTER mandatory ones.
- `permissionLevel: CommandPermissionLevel.GameDirectors` (ops) or `.Any`.
- `Date.now()`, `Math.random()`, `system.runInterval`, `system.currentTick` ARE available
  in the Minecraft script runtime (unlike Workflow scripts).
- Crash-safe imports: destructure the stable names from `@minecraft/server`, also
  `import * as mc`, and reference risky/newer enums as `mc.X?.Y`.

## Conventions

- All persistent state uses world/player **dynamic properties** stored as JSON strings
  (bans, homes, warps, stashes, warnlog, tempbans, economy, etc.). Load/parse with a
  try/catch that falls back to a default.
- Commands are grouped by feature; a chat-prefix dispatcher maps chat input to `a:` commands.
- Keep a review pass (adversarial) before shipping big batches — it has repeatedly caught
  real bugs (read-only mutations, namespaced-dim bugs, lost-armor edge cases).

## Git

- Dev branch: **`claude/minecraft-makecode-player-speech-s30is5`**. Push only there.
- Do NOT open a PR unless explicitly asked. Do NOT commit secrets. Do NOT put any model
  identifier in commits/PRs/code.
