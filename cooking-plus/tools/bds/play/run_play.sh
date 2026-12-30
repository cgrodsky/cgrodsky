#!/bin/bash
# Play test of the built add-on (cooking-plus.mcaddon in the repo root) on a real Bedrock Dedicated Server,
# with a simulated player. About two minutes. See ../README.md for getting the server.
# usage: cooking-plus/tools/bds/play/run_play.sh <bds_base folder> <NEW work folder> [scenario.js]
set -e
HERE=$(cd "$(dirname "$0")" && pwd); TOOLS=$(dirname "$HERE"); REPO=$(cd "$TOOLS/../../.." && pwd)
BASE=$1; W=$2; SCEN=${3:-$HERE/taps_and_eating.js}
[ -n "$BASE" ] && [ -n "$W" ] || { echo "usage: run_play.sh <bds_base folder> <NEW work folder> [scenario.js]" >&2; exit 2; }
[ -f "$BASE/bedrock_server" ] || { echo "no bedrock_server in $BASE (see $TOOLS/README.md)" >&2; exit 2; }
[ -e "$W" ] && { echo "$W already exists - give a new folder" >&2; exit 2; }
mkdir -p "$W/pack" "$W/tester/scripts"; W=$(cd "$W" && pwd)
unzip -q "$REPO/cooking-plus.mcaddon" -d "$W/pack"
cat "$HERE/hook.js" >> "$W/pack/CookingPlus_BP/scripts/main.js"      # the copy under test = the shipped script + the test hook
node --input-type=module --check < "$W/pack/CookingPlus_BP/scripts/main.js"
cp "$HERE/lib.js" "$W/tester/scripts/lib.js"; cp "$SCEN" "$W/tester/scripts/main.js"
cat > "$W/tester/manifest.json" <<'JSON'
{"format_version":2,"header":{"name":"cooking plus play tester","description":"simulated-player test driver","uuid":"7b0f6c1e-6a56-4f0c-9d5e-3b1b7b1a9c21","version":[1,0,0],"min_engine_version":[1,21,80]},
 "modules":[{"type":"script","language":"javascript","entry":"scripts/main.js","uuid":"7b0f6c1e-6a56-4f0c-9d5e-3b1b7b1a9c22","version":[1,0,0]}],
 "dependencies":[{"module_name":"@minecraft/server","version":"beta"},{"module_name":"@minecraft/server-gametest","version":"beta"}]}
JSON
python3 -I "$TOOLS/bds_setup.py" "$BASE" "$W/run" w --bp tester="$W/tester" --bp main="$W/pack/CookingPlus_BP" --rp main="$W/pack/CookingPlus_RP" > "$W/setup.log"
python3 -I "$TOOLS/bds_run.py" "$W/run" "$W/create.log" 15 > /dev/null      # first start only creates the world (the packs cannot load yet: no Beta APIs)
python3 -I "$TOOLS/leveldat.py" enable-beta-apis "$W/run/worlds/w/level.dat" > /dev/null
python3 -I "$TOOLS/bds_run.py" "$W/run" "$W/run.log" 400
echo "--- warnings / errors that are not from the tester or the hook:"
grep -E "ERROR|WARN" "$W/run.log" | grep -v "TESTER\]\|CPTEST\]" || echo "none"
echo "--- result:"
grep -E "TESTER\] (FAIL|RESULT|TEST ERROR|STATION ERROR)" "$W/run.log" | sed -E 's/^\[[0-9: -]+ WARN\] \[Scripting\] //' | cut -c1-400
grep -q "TESTER\] RESULT pass=[0-9]* fail=0" "$W/run.log"
