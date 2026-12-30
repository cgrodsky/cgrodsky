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
  Cam. **Current version: v0.20.3** (`VER` in `cooking-plus/build/build_cp_pack.py`). See
  "Working on Cooking Plus" below.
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
- **Version numbers: from now on step only the THIRD number** (`VER` 0.20.3 -> 0.20.4 -> ...), never
  hand out a number lower than one already handed out, and never two different files with one version.
  How a world finds its pack (measured on a real 1.26.71 server; the game app could not be tested): the
  exact version it was saved with; if that is gone, the smallest higher third number with the same first
  two; else the highest lower version. A higher SECOND number is never taken: the world then runs
  WITHOUT the mod and the mod's items are deleted from chests in loaded areas (placed blocks and
  dropped items survive). 0.18 -> 0.19 -> 0.20 were all such steps. With old and new both installed
  the world stays on the old one until its Behavior AND Resource pack are switched.
- Both pack names carry the version (`Cooking Plus v0.20.3`, from `VTXT` in the build script), so two
  installed versions can be told apart. Update note to hand over with every file: copy the world first,
  import the new file WITHOUT deleting the old pack, then check in the world's settings that Behavior
  Packs and Resource Packs both show the new name before pressing Play; "pack missing" = do not open.
- **Check packs on the real engine before shipping:** Mojang's Bedrock Dedicated Server runs offline
  in the sandbox and its content log shows what the game really rejects. How-to + helper scripts:
  `cooking-plus/tools/bds/README.md`. (No screen: it cannot show looks or press menu buttons.)
  `cooking-plus/tools/bds/play/run_play.sh <bds_base> <new folder> [scenario.js] [starts]` play-tests the built
  add-on with a simulated player in about two minutes (default scenario: taps, sneaking, menus opening,
  eating at machines; `play/held_items.js`: a machine tap never uses the held item;
  `play/painted_menus.js`: every button of the painted screens; `play/live_machines.js`: the tank, the
  fire, the power meter, the clock, STOP, the switch, breaking / blowing up / pushing a busy machine;
  `play/reload.js` with `starts` = 2: what the machines hold survives closing the world).
- **Painted machine screens (v0.20.3).** `cooking-plus/build/cp_ui.py` (run by the build) writes the
  resource pack's `ui/server_form.json`, the pieces in `textures/ui/cpui/` (all cut from Cam's five
  pictures `build/cp_gui_*.png`) and the script table `scripts/cp_ui.js`. The screen is an ordinary
  `ActionFormData`; the resource pack paints it ONLY when the title starts with the marker
  `§c§p§u§i§<n>§r` (n: 1 Fridge, 2 Teapot, 3 Coffee Machine, 4 Microwave, 5 Water Filter) - every
  other form, from any pack, stays Minecraft's own. Rules that must hold together:
  - Tap spots on the picture are tied to the form's buttons BY NUMBER (`UI_BTN` / `UI_SCREENS[..].x0`
    in `cp_ui.js`): `openPainted` in `cp_main.js` must send its buttons in exactly that order.
  - After the marker come FLAGS (`§<letter>§<hex digit>`, table `UI_FLAG`): what the machine holds
    (water, heat, flames, power bars, switch) and how far a run is. The picture shows a piece for every
    value that differs from what Cam painted (he painted: tank full, heat bar empty, 3 flames, 5 power
    bars, switch on, clock 00:15). Things that move while the menu stays open (bars, the clock) are
    alpha-animation chains that start when the screen opens; every press closes the form and the script
    opens a new one.
  - The readable name at the end has `§r` inside its words (`§rT§reapot`), so the v0.20.2 resource
    pack (which repainted ANY form whose title contained `Teapot`, `Fridge`, ...) cannot match it.
  - A machine's state belongs to the BLOCK: world dynamic property `cpm:<dimension>|x,y,z`. What the
    machine holds drops out (and the state is cleared) when a player breaks the block, it explodes, a
    player places a block there - and, by a sweep every 5 seconds, when the machine is simply no longer
    standing there (a piston pushed it away, a command replaced it). A block of the SAME kind set there
    by script or command keeps the saved state.
  - Sneak + tap with an empty hand opens the same menu as a plain list (needs nothing from the
    resource pack) - the way in if the picture ever fails on a device.
  - `python3 cooking-plus/tools/ui/check_ui.py <folder with Mojang's ui files> [--fetch] [--states <dir>]
    [--png <dir>]` checks the file without a game: words and references against Mojang's files, tap
    spots, layout at nine screen sizes, the right pieces for every title the script can send (1342),
    the bars and the clock over time. `--states` draws the machine pictures per state to look at.
  - NOT confirmed: how a real game client draws all this (no client here). Ask Cam for a screenshot.
- **Sounds:** Cam's originals stay untouched in `cooking-plus/assets/uploads/sounds/`;
  `python3 cooking-plus/tools/sounds/make_sounds.py` (needs ffmpeg + numpy) turns them into the mono
  `.ogg` files in `cooking-plus/build/sounds/` that the build packs (kept in git, so the build itself
  needs neither). Ids: `cp.microwave_run`, `cp.microwave_button`, `cp.coffee_pour`, `cp.knife_cut`.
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
  vanilla cake: `"result": [{...}, {"item": "minecraft:bucket", "count": 2, "data": 0}]`.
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
  `sounds: [{ "name": "sounds/<folder>/<file without ending>", "volume": 1.0 }]`); play with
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
