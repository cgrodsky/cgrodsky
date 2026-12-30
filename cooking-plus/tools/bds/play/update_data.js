// Play test: what the Coffee Machine and the Water Filter HOLD across the update from v0.20.3 to v0.20.4 - the
// step that turned the two from plain cubes into his models with a facing. Written by a review of v0.20.4.
// Run with the v0.20.3 file as the older add-on (the first start expects the two blocks WITHOUT a state; with
// a later file as OLD_ADDON its first verdict fails) and with the test hook in the old pack too:
//   HOOK_OLD=1 OLD_ADDON=<cooking-plus v0.20.3 .mcaddon> run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/update_data.js
// starts: 2
// needs: OLD_ADDON
// verdicts: 1 5
import { out, j, C, floor, spawn, menuKit, waitMs, st, start, world, GameMode, dropMap, invMap, fmt, clearDrops } from './lib.js';
const SPOT = {
  coffee: { id: 'cp:coffee', at: { x: C.x + 2, y: C.y, z: 6 } },
  filter: { id: 'cp:water_filter', at: { x: C.x, y: C.y, z: 10 } },
  filter2: { id: 'cp:water_filter', at: { x: C.x - 2, y: C.y, z: 10 } },
};
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };
function* run(dim) {
  const second = world.getDynamicProperty('ud:phase') === 1;
  floor(dim, C.x - 10, C.x + 10, 0, 16);
  yield 5;
  const cook = spawn(dim, 'Cook', GameMode.Survival);
  const K = {}; for (const [name, s] of Object.entries(SPOT)) K[name] = menuKit(dim, s.at, [cook]);
  const { info, is, show, pockets } = K.coffee;
  const saved = function* () { const m = {}; for (const name of Object.keys(SPOT)) m[name] = yield* K[name].machine(); return m; };
  const blocks = () => Object.values(SPOT).map(s => st(dim, s.at));
  yield 20;
  let r, f, m;
  if (!second) {
    out('FIRST START (older add-on + hook): use the machines, leave things in them');
    K.coffee.clearArea(); yield 2; yield* K.coffee.wipe();
    for (const s of Object.values(SPOT)) dim.setBlockType(s.at, s.id);
    yield 6;
    pockets(cook, [['minecraft:cocoa_beans', 1], ['minecraft:sugar', 1]]);
    const coffee = yield* K.coffee.tap(cook, [3]);
    pockets(cook, [['minecraft:water_bucket', 1]]);
    const f1 = yield* K.filter.tap(cook, [3]);
    pockets(cook, [['minecraft:water_bucket', 1]]);
    const f2 = yield* K.filter2.tap(cook, [3]); yield* waitMs(3300);
    m = yield* saved();
    verdict('first start (old): coffee made (4 bars left), two filters hold a bucket; the blocks have NO state',
      j(blocks()) === j(['cp:coffee', 'cp:water_filter', 'cp:water_filter']) && coffee.inv === '1x cp:coffee_cup' && !!m.coffee && m.coffee.p === 4
      && !!m.filter && !!m.filter.job && !!m.filter2 && !!m.filter2.job, j({ blocks: blocks(), coffee: coffee.inv, f1: f1.inv, f2: f2.inv, saved: m }));
    world.setDynamicProperty('ud:left', JSON.stringify(m)); world.setDynamicProperty('ud:phase', 1);
    out('RESULT pass=' + pass + ' fail=' + fail);
    return;
  }
  out('SECOND START (new add-on): ' + j(blocks()));
  const left = JSON.parse(world.getDynamicProperty('ud:left'));
  yield 160;                                              // longer than one sweep for machines that are gone (100 ticks)
  m = yield* saved();
  verdict('after the update + one sweep: same blocks (now turned "south"), everything they held is still saved, nothing dropped',
    j(blocks()) === j(['cp:coffee{"minecraft:cardinal_direction":"south"}', 'cp:water_filter{"minecraft:cardinal_direction":"south"}', 'cp:water_filter{"minecraft:cardinal_direction":"south"}'])
    && j(m) === j(left) && fmt(dropMap(dim)) === 'nothing', j({ blocks: blocks(), saved: m, left, drops: fmt(dropMap(dim)) }));
  pockets(cook, []);
  r = yield* K.coffee.tap(cook, []);
  verdict('coffee machine after the update: the painted screen opens, POWER still shows 4 bars',
    r.n === 1 && is(r.forms[0], 'Coffee Machine', 'm4') && r.forms[0].b[4] === 'Power: 4 of 10\nTap: add Redstone Dust', show(r));
  r = yield* K.filter.tap(cook, [3]); f = r.forms;
  verdict('water filter after the update: the bucket still waits (TAKE) and is handed out once',
    r.n === 2 && is(f[0], 'Water Filter', 'j2') && f[0].b[3] === 'TAKE' && is(f[1], 'Water Filter', 'j0') && r.inv === '1x cp:filtered_water_bucket', show(r));
  pockets(cook, []); clearDrops(dim);
  K.filter2.home(cook); yield 6;
  let ok; try { ok = cook.breakBlock(SPOT.filter2.at); } catch (e) { ok = 'THREW ' + e; }
  yield 30;
  const got = new Map([...dropMap(dim).entries()]); for (const [id, n] of invMap(cook)) got.set(id, (got.get(id) || 0) + n);
  m = yield* K.filter2.machine();
  verdict('the other water filter broken after the update: its bucket drops out, the block drops itself, the saved data is gone',
    (got.get('cp:filtered_water_bucket') || 0) === 1 && (got.get('cp:water_filter') || 0) === 1 && m === undefined, j({ breakBlock: ok, got: fmt(got), saved: m, block: st(dim, SPOT.filter2.at) }));
  // a new one put down by script where the old stood, and one set with a facing: both are machines as painted
  dim.setBlockType(SPOT.filter2.at, 'cp:water_filter'); yield 6;
  r = yield* K.filter2.tap(cook, []);
  verdict('a new Water Filter at that place opens as painted (nothing in it)', r.n === 1 && is(r.forms[0], 'Water Filter', 'j0'), show(r) + ' ' + st(dim, SPOT.filter2.at));
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
