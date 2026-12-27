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
- **`cooking-plus/`** — assets + README for a PLANNED separate "Cooking Plus" mod (oven, toaster,
  microwave, coffee machine, blender, vending machine, chef knife, trash can). Designed by Cam
  over ~2 years. As of this writing: assets saved, model/animation work starting; the full mod
  (recipes, GUIs, functionality) is being built out. Intended to plug into a "mod menu" later.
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

## CRITICAL Bedrock platform rules (these caused real, hard-to-find bugs)

- **Manifest dependencies MUST be `"beta"`** (not `"2.0.0"`) for `@minecraft/server` and
  `@minecraft/server-ui`. The custom-command registry is beta-gated on current game
  versions. Wrong version = **commands silently don't register at all**. Requires the
  "Beta APIs" experiment ON in the world (user has it on).
- **ALL custom-command enums/commands must share ONE namespace.** Mixing namespaces
  (`a:`, `we:`, `money:`...) throws `CustomCommandError: Custom Command Enum namespaces
  must match`. **Everything is under `a:`.** Keep it that way.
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
