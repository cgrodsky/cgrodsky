#!/bin/bash
# Play test of the built add-on (cooking-plus.mcaddon in the repo root) on a real Bedrock Dedicated Server,
# with a simulated player. About two minutes. See ../README.md for getting the server.
# usage: cooking-plus/tools/bds/play/run_play.sh <bds_base folder> <NEW work folder> [scenario.js]
# A scenario says in its first lines what a full run of it is, and this script holds the run to that:
#   // starts: 2            how often the server is started on the same world (1 if the line is missing): 2 for a
#                           scenario that tests what survives closing the world
#   // needs: OLD_ADDON     it must be run as  OLD_ADDON=<an older cooking-plus.mcaddon> run_play.sh ...
#   // verdicts: 3 4        how many verdicts each start must give - "RESULT pass=3 fail=0", then "pass=4 fail=0"
# So a run cannot end "clean" when half of it never happened: one start instead of two, a second start that
# played the first half again (the world was not saved), a start that ended before its verdicts, or a server
# that did not end the normal way.
# OLD_ADDON: the FIRST start runs with that older file; before the second start the built add-on's files are
# put where the old ones were, and the world's own pack list is left as it was (it still names the old
# version). That is what updating the add-on does to a world (play/update.js).
set -e
HERE=$(cd "$(dirname "$0")" && pwd); TOOLS=$(dirname "$HERE"); REPO=$(cd "$TOOLS/../../.." && pwd)
BASE=$1; W=$2; SCEN=${3:-$HERE/taps_and_eating.js}
[ -n "$BASE" ] && [ -n "$W" ] || { echo "usage: run_play.sh <bds_base folder> <NEW work folder> [scenario.js]" >&2; exit 2; }
[ -f "$BASE/bedrock_server" ] || { echo "no bedrock_server in $BASE (see $TOOLS/README.md)" >&2; exit 2; }
[ -f "$SCEN" ] || { echo "no scenario $SCEN" >&2; exit 2; }
plan() { head -40 "$SCEN" | sed -n "s|^// $1: *||p" | head -1; }         # what the scenario says about itself
STARTS=$(plan starts); STARTS=${STARTS:-1}; NEEDS=$(plan needs); VERDICTS=$(plan verdicts)
if [ -n "$4" ] && [ "$4" != "$STARTS" ]; then echo "$(basename "$SCEN") is a test with $STARTS start(s) (its first lines say so), not $4" >&2; exit 2; fi
case " $NEEDS " in
  *" OLD_ADDON "*) [ -f "$OLD_ADDON" ] || { echo "$(basename "$SCEN") needs an older add-on file: OLD_ADDON=<older cooking-plus.mcaddon> run_play.sh ..." >&2; exit 2; } ;;
  *) [ -z "$OLD_ADDON" ] || { echo "$(basename "$SCEN") is not a test for OLD_ADDON (its first lines do not say '// needs: OLD_ADDON')" >&2; exit 2; } ;;
esac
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
FIRST="$W/pack"                                                       # the add-on the world is made with
# (an older file gets no test hook - unless HOOK_OLD=1 asks for it: update_data.js reads what the OLD script saved)
if [ -n "$OLD_ADDON" ]; then mkdir -p "$W/old"; unzip -q "$OLD_ADDON" -d "$W/old"; FIRST="$W/old"; [ -z "$HOOK_OLD" ] || cat "$HERE/hook.js" >> "$W/old/CookingPlus_BP/scripts/main.js"; fi
# the world's pack list: the tester first, then the add-on (PACK_ORDER=mod-first turns that round - see play/protected.js)
if [ "$PACK_ORDER" = "mod-first" ]; then BPS="--bp main=$FIRST/CookingPlus_BP --bp tester=$W/tester"; else BPS="--bp tester=$W/tester --bp main=$FIRST/CookingPlus_BP"; fi
python3 -I "$TOOLS/bds_setup.py" "$BASE" "$W/run" w $BPS --rp main="$FIRST/CookingPlus_RP" > "$W/setup.log"
python3 -I "$TOOLS/bds_run.py" "$W/run" "$W/create.log" 15 > /dev/null      # first start only creates the world (the packs cannot load yet: no Beta APIs)
python3 -I "$TOOLS/leveldat.py" enable-beta-apis "$W/run/worlds/w/level.dat" > /dev/null
LOGS="$W/run.log"; BAD=0; WHY=""
BDS_STRICT=1 python3 -I "$TOOLS/bds_run.py" "$W/run" "$W/run.log" 600 || { BAD=1; WHY="$WHY\nstart 1: the server did not run to the tester's end and stop the normal way"; }
for i in $(seq 2 "$STARTS"); do                                       # the same world again (it was saved by "stop")
  if [ -n "$OLD_ADDON" ] && [ "$i" = 2 ]; then                        # the update: the new files take the old ones' place
    rm -rf "$W/run/development_behavior_packs/main" "$W/run/development_resource_packs/main"
    cp -r "$W/pack/CookingPlus_BP" "$W/run/development_behavior_packs/main"; cp -r "$W/pack/CookingPlus_RP" "$W/run/development_resource_packs/main"
  fi
  BDS_STRICT=1 python3 -I "$TOOLS/bds_run.py" "$W/run" "$W/run$i.log" 600 || { BAD=1; WHY="$WHY\nstart $i: the server did not run to the tester's end and stop the normal way"; }
  LOGS="$LOGS $W/run$i.log"
done
echo "--- warnings / errors that are not from the tester or the hook:"
cat $LOGS | grep -E "ERROR|WARN" | grep -v "TESTER\]\|CPTEST\]" && BAD=1 || echo "none"
echo "--- result:"
cat $LOGS | grep -E "TESTER\] (FAIL|RESULT|TEST ERROR|STATION ERROR)|CPTEST\] HOOK ERROR" | sed -E 's/^\[[0-9: -]+ WARN\] \[Scripting\] //' | cut -c1-400
# clean = every start ended with "fail=0", nothing broke inside the tester or the hook, and the game itself
# had nothing to say about the pack (a warning from the pack is a reason to look, so it fails the run)
cat $LOGS | grep -qE "TESTER\] (TEST ERROR|STATION ERROR)|CPTEST\] HOOK ERROR" && BAD=1
# ... and every start gave exactly the verdicts the scenario says it has
i=0
for L in $LOGS; do
  i=$((i+1)); WANT=$(echo $VERDICTS | cut -d' ' -f$i)
  if [ -z "$WANT" ]; then BAD=1; WHY="$WHY\nstart $i: the scenario does not say how many verdicts it must give (a line '// verdicts: ...' in its first lines)"
  elif ! grep -q "TESTER\] RESULT pass=$WANT fail=0" "$L"; then BAD=1; WHY="$WHY\nstart $i: not the $WANT passed verdicts the scenario must give"; fi
done
[ "$BAD" = 0 ] || { [ -z "$WHY" ] || printf "$WHY\n" | sed 1d; echo "--- NOT CLEAN (see above)"; exit 1; }
echo "--- clean"
