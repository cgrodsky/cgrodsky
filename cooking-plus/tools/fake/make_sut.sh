#!/bin/bash
# Builds the script under test for the stand-in: the SHIPPED main.js with only its import lines pointed at the
# stand-ins, plus an export of its own inner names (appended, the way tools/bds/play/hook.js is).
# usage: make_sut.sh <the pack's scripts folder> <out folder>
set -e
SRC=$1; OUT=$2
[ -f "$SRC/main.js" ] && [ -n "$OUT" ] || { echo "usage: make_sut.sh <the pack's scripts folder> <out folder>" >&2; exit 2; }
mkdir -p "$OUT"
cp "$SRC/cp_ui.js" "$OUT/cp_ui.js"
cp "$SRC/cp_plates.js" "$OUT/cp_plates.js"
sed -e 's#from "@minecraft/server";#from "../server.mjs";#' -e 's#from "@minecraft/server-ui";#from "../server-ui.mjs";#' "$SRC/main.js" > "$OUT/main.mjs"
[ "$(grep -c 'from "../server' "$OUT/main.mjs")" -ge 2 ] || { echo "the script's import lines were not found" >&2; exit 2; }
cat >> "$OUT/main.mjs" <<'JS'

// ---- appended by tools/fake/make_sut.sh (not part of the pack) ----
export const __t = { animate, stopAnimation, tidyMoving, animating, movingSet, noteMoving, locKey, startRun, stopRun, hurry, spill, tapMachine,
  loadState, saveState, settle, MACHINE_META, RECIPES, UI_SCREENS, UI_BTN, blockAt, whereOf, stateKey, MOVING_KEY, MOVING_MAX, ANIM_ROUND, takeResult };
JS
