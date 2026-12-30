#!/bin/bash
# A FAST check of how the machine blocks move - without a game. The shipped script runs against a small
# stand-in for Minecraft's script interface (server.mjs: blocks, ticks, world properties, players, pistons,
# parts of the world that unload). About a minute; it plays thousands of taps, cooks, unloads and pushes.
# It is NOT the game: it finds mistakes in the script's own logic (a machine left on an in-between picture, a
# movement that ends in the middle of a round, a plate that turns longer or shorter than the dish cooks).
# What the game itself does is shown only by the real server (tools/bds/play/).
# usage: cooking-plus/tools/fake/run.sh <cooking-plus.mcaddon> <NEW work folder> [how many random plays, default 6]
set -e
HERE=$(cd "$(dirname "$0")" && pwd); ADDON=$1; W=$2; SEEDS=${3:-6}
[ -f "$ADDON" ] && [ -n "$W" ] || { echo "usage: run.sh <cooking-plus.mcaddon> <NEW work folder> [random plays]" >&2; exit 2; }
[ -e "$W" ] && { echo "$W already exists - give a new folder" >&2; exit 2; }
mkdir -p "$W/x"; W=$(cd "$W" && pwd)
unzip -q "$ADDON" -d "$W/x"
cp "$HERE"/*.mjs "$W/"
bash "$HERE/make_sut.sh" "$W/x/CookingPlus_BP/scripts" "$W/sut"
cd "$W"
BAD=0
# one check: run a test, keep what it printed, and look for the line(s) that say it went well
check() {   # check <name> <how often the pattern must be found> <pattern> <command...>
  local name=$1 want=$2 pat=$3; shift 3
  if ! "$@" > "$name.out" 2>&1; then echo "FAIL $name: the test itself broke (see $W/$name.out)"; BAD=1; return; fi
  local got; got=$(grep -cE "$pat" "$name.out" || true)
  if [ "$got" != "$want" ]; then echo "FAIL $name: expected $want line(s) like /$pat/, found $got (see $W/$name.out)"; BAD=1
  elif grep "^uncaught:" "$name.out" | grep -qv "^uncaught: \[\]"; then echo "FAIL $name: the script threw something (see $W/$name.out)"; BAD=1
  else echo "OK   $name"; fi
}
# the Fridge door tapped again at every tick of its life: never a jump of more than one picture; STOP at every tick
check door_and_stop 2 '^(worst jump 1 )?bad cases 0 ' node t1_basic.mjs
# a second tap at every tick of a movement: the last picture before rest is always 14 (the end of a round)
check second_tap 5 'how often: \{"14":[0-9]+\} \|' node t6_retap.mjs
# coal under a tea (one, two) and a tap during a brew, at every tick: always at rest afterwards
check coal_and_tap 3 'not at rest afterwards: 0$' node t4_hurry.mjs
# the look around the players: stuck machines come right, cooking ones turn again, nothing else is touched
check look_around 1 'RESULT bad=0$' node t7_net.mjs
# unloading, the clock, pistons, swapped blocks, the cap of 200, two dimensions (printed for reading; only "nothing thrown" is asked)
check cases 1 '^=== S7 ' node t2_cases.mjs
# random play with pistons: after every episode everything is left alone for 40 s - then every machine must be at rest
for s in $(seq 1 "$SEEDS"); do check "random_play_$s" 1 ' episodes, 0 did not come to rest;' node t3_fuzz.mjs "$s" 40 piston; done
[ "$BAD" = 0 ] || { echo "--- NOT CLEAN (see above)"; exit 1; }
echo "--- clean"
