#!/bin/bash
# Play test of the built add-on (cooking-plus.mcaddon in the repo root) on a real Bedrock Dedicated Server,
# with a simulated player. About two minutes. See ../README.md for getting the server.
# usage: cooking-plus/tools/bds/play/run_play.sh <bds_base folder> <NEW work folder> [scenario.js] [starts]
# starts (default 1): how often the server is started on the same world - 2 for a scenario that tests what
# survives closing the world (play/reload.js).
set -e
HERE=$(cd "$(dirname "$0")" && pwd); TOOLS=$(dirname "$HERE"); REPO=$(cd "$TOOLS/../../.." && pwd)
BASE=$1; W=$2; SCEN=${3:-$HERE/taps_and_eating.js}; STARTS=${4:-1}
[ -n "$BASE" ] && [ -n "$W" ] || { echo "usage: run_play.sh <bds_base folder> <NEW work folder> [scenario.js] [starts]" >&2; exit 2; }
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
# the world's pack list: the tester first, then the add-on (PACK_ORDER=mod-first turns that round - see play/protected.js)
if [ "$PACK_ORDER" = "mod-first" ]; then BPS="--bp main=$W/pack/CookingPlus_BP --bp tester=$W/tester"; else BPS="--bp tester=$W/tester --bp main=$W/pack/CookingPlus_BP"; fi
python3 -I "$TOOLS/bds_setup.py" "$BASE" "$W/run" w $BPS --rp main="$W/pack/CookingPlus_RP" > "$W/setup.log"
python3 -I "$TOOLS/bds_run.py" "$W/run" "$W/create.log" 15 > /dev/null      # first start only creates the world (the packs cannot load yet: no Beta APIs)
python3 -I "$TOOLS/leveldat.py" enable-beta-apis "$W/run/worlds/w/level.dat" > /dev/null
LOGS="$W/run.log"
python3 -I "$TOOLS/bds_run.py" "$W/run" "$W/run.log" 400
for i in $(seq 2 "$STARTS"); do                                       # the same world again (it was saved by "stop")
  python3 -I "$TOOLS/bds_run.py" "$W/run" "$W/run$i.log" 400; LOGS="$LOGS $W/run$i.log"
done
echo "--- warnings / errors that are not from the tester or the hook:"
cat $LOGS | grep -E "ERROR|WARN" | grep -v "TESTER\]\|CPTEST\]" || echo "none"
echo "--- result:"
cat $LOGS | grep -E "TESTER\] (FAIL|RESULT|TEST ERROR|STATION ERROR)" | sed -E 's/^\[[0-9: -]+ WARN\] \[Scripting\] //' | cut -c1-400
for L in $LOGS; do grep -q "TESTER\] RESULT pass=[0-9]* fail=0" "$L"; done
