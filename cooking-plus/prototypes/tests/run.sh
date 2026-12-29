#!/bin/sh
# Runs the behaviour tests against the scripts INSIDE the built .mcaddon files (what actually ships).
#   sh cooking-plus/prototypes/tests/run.sh
# The tests use small fake versions of @minecraft/server and @minecraft/server-ui (node_modules/),
# so they check the logic (menus, items, timers), not the game itself.
set -e
cd "$(dirname "$0")"
python3 -I - <<'PY'
import io, zipfile
for addon, inner, dest in (("../Cooking_Plus_Coffee_Machine_V1_4_1.mcaddon", "Coffee_BP.mcpack", "coffee_built.js"),
                           ("../Cooking_Plus_Water_Filter_V1_2.mcaddon", "Water_Filter_BP.mcpack", "water_built.js")):
    z = zipfile.ZipFile(io.BytesIO(zipfile.ZipFile(addon).read(inner)))
    open(dest, "wb").write(z.read("scripts/main.js"))
PY
node --input-type=module --check < coffee_built.js
node --input-type=module --check < water_built.js
node run_coffee.mjs coffee_built.js | grep -E "FAIL|passed"
node run_coffee_extra.mjs coffee_built.js | grep -E "FAIL|passed"
node run_water.mjs water_built.js | grep -E "FAIL|passed"
node run_water_extra.mjs water_built.js | grep -E "FAIL|passed"
# random play: three players hammer two machines; items, drinks and ingots must always add up
node fuzz_coffee.mjs coffee_built.js 60 600 | grep -E "PROBLEM|invariant|unhandled"
node fuzz_water.mjs water_built.js 100 600 | grep -E "PROBLEM|invariant|unhandled"
