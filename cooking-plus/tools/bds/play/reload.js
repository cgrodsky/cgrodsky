// Play test: what the machines hold must survive closing the world. Run on a real Bedrock Dedicated Server by:
//   run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/reload.js
// starts: 2
// verdicts: 1 6
// (the server is started twice on the same world.) The first start uses the machines and
// leaves things in them, the second start looks whether everything is still there:
//   Teapot         one tea brewed and taken            -> 3 cups of water, heat 8
//   Coffee Machine one coffee made                     -> 4 power bars
//   Water Filter   filtered, the bucket left inside    -> the bucket still waits in it
//   Microwave      a Hot Dog started, then the world is closed -> done when the world is back (the clock is the real time)
//   Microwave 2    a ten-minute cook (planted through the test hook; a real one takes 15 s) -> still cooking, STOP gives it back
// Buttons are pressed BY NUMBER, see painted_menus.js / live_machines.js.
import { out, j, C, floor, spawn, cont, menuKit, waitMs, st, start, world, GameMode } from './lib.js';
const SPOT = {
  tea: { id: 'cp:teapot', at: { x: C.x, y: C.y, z: 6 } },
  coffee: { id: 'cp:coffee', at: { x: C.x + 2, y: C.y, z: 6 } },
  mw: { id: 'cp:microwave', at: { x: C.x - 2, y: C.y, z: 6 } },
  filter: { id: 'cp:water_filter', at: { x: C.x, y: C.y, z: 10 } },
  mw2: { id: 'cp:microwave', at: { x: C.x - 2, y: C.y, z: 10 } },
};
const LONG = 600000;
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };

function* run(dim) {
  const second = world.getDynamicProperty('reload:phase') === 1;
  floor(dim, C.x - 10, C.x + 10, 0, 16);
  yield 5;
  const cook = spawn(dim, 'Cook', GameMode.Survival);
  const K = {}; for (const [name, s] of Object.entries(SPOT)) K[name] = menuKit(dim, s.at, [cook]);
  const { info, is, show, pockets } = K.tea;
  const saved = function* () { const m = {}; for (const name of Object.keys(SPOT)) m[name] = yield* K[name].machine(); return m; };
  const standing = () => Object.values(SPOT).every(s => st(dim, s.at).startsWith(s.id));
  yield 20;
  let r, f, m;

  if (!second) {
    out('FIRST START: use the machines, leave things in them');
    K.tea.clearArea(); yield 2; yield* K.tea.wipe();
    for (const s of Object.values(SPOT)) dim.setBlockType(s.at, s.id);
    yield 6;
    pockets(cook, [['minecraft:sugar', 1]]);
    r = yield* K.tea.tap(cook, [3]); yield* waitMs(3300);
    const tea = yield* K.tea.tap(cook, [3]);
    pockets(cook, [['minecraft:cocoa_beans', 1], ['minecraft:sugar', 1]]);
    const coffee = yield* K.coffee.tap(cook, [3]);
    pockets(cook, [['minecraft:water_bucket', 1]]);
    const filter = yield* K.filter.tap(cook, [3]); yield* waitMs(3300);
    pockets(cook, [['cp:bread_loaf', 1], ['minecraft:porkchop', 1], ['cp:ketchup', 1]]);
    const mw = yield* K.mw.tap(cook, [3]);
    yield* K.mw2.setMachine('cp:microwave', { job: { out: 'cp:corn_dog', n: 1, name: 'Corn Dog', took: [['minecraft:stick', 1]], t0: Date.now(), ms: LONG, by: cook.id, tier: 1 } });
    m = yield* saved();
    verdict('first start: a tea was brewed and taken, a coffee made, a bucket filtered and left inside, a Hot Dog started, a long cook planted',
      standing() && tea.inv === '1x cp:tea' && coffee.inv === '1x cp:coffee_cup' && filter.inv === 'nothing' && mw.inv === 'nothing'
      && !!m.tea && m.tea.w === 3 && m.tea.h === 8 && !m.tea.job && !!m.coffee && m.coffee.p === 4
      && !!m.filter && !!m.filter.job && m.filter.job.out === 'cp:filtered_water_bucket' && !!m.mw && !!m.mw.job && m.mw.job.out === 'cp:hot_dog' && m.mw.job.ms === 15000
      && Date.now() - m.mw.job.t0 < 12000                              // the Hot Dog is still cooking when the world closes
      && !!m.mw2 && !!m.mw2.job && m.mw2.job.ms === LONG, j({ tea: tea.inv, coffee: coffee.inv, filter: filter.inv, mw: mw.inv, saved: m }));
    world.setDynamicProperty('reload:phase', 1); world.setDynamicProperty('reload:t', Date.now());
    out('RESULT pass=' + pass + ' fail=' + fail);
    return;
  }

  const away = Date.now() - world.getDynamicProperty('reload:t');
  out('SECOND START: the world was closed for ' + Math.round(away / 1000) + ' s');
  m = yield* saved();
  verdict('after the restart the five machines stand where they were and everything they held is still saved',
    standing() && !!m.tea && m.tea.w === 3 && m.tea.h === 8 && !m.tea.job && !!m.coffee && m.coffee.p === 4
    && !!m.filter && !!m.filter.job && m.filter.job.out === 'cp:filtered_water_bucket' && !!m.mw && !!m.mw.job && m.mw.job.out === 'cp:hot_dog'
    && !!m.mw2 && !!m.mw2.job && m.mw2.job.ms === LONG, j({ blocks: Object.values(SPOT).map(s => st(dim, s.at)), saved: m }));

  pockets(cook, []);
  r = yield* K.tea.tap(cook, []);
  verdict('teapot after the restart: the tank still shows 3 cups, the fire 8 heat',
    r.n === 1 && is(r.forms[0], 'Teapot', 'g3h8s3j0') && r.forms[0].b[9] === 'Water: 3 of 4\nTap: fill it with a Water Bucket', show(r));
  r = yield* K.coffee.tap(cook, []);
  verdict('coffee machine after the restart: POWER still shows 4 bars',
    r.n === 1 && is(r.forms[0], 'Coffee Machine', 'm4') && r.forms[0].b[4] === 'Power: 4 of 10\nTap: add Redstone Dust', show(r));
  r = yield* K.filter.tap(cook, [3]); f = r.forms;
  verdict('water filter after the restart: the bucket still waits in it (Ready / TAKE) and TAKE hands it out once',
    r.n === 2 && is(f[0], 'Water Filter', 'j2') && f[0].b[3] === 'TAKE' && info(f[0]) === 'Filtered Water\n\u00a72Ready!\u00a7r Tap TAKE'
    && is(f[1], 'Water Filter', 'j0') && r.inv === '1x cp:filtered_water_bucket', show(r));
  pockets(cook, []);
  if (m.mw && m.mw.job) yield* waitMs(Math.max(0, m.mw.job.t0 + 15300 - Date.now()));   // (the server can be back in 5 seconds)
  r = yield* K.mw.tap(cook, [4]); f = r.forms; m = yield* K.mw.machine();
  verdict('microwave after the restart: the Hot Dog that was cooking when the world closed gets done (the clock is the real time); the dish hands it out once',
    r.n === 2 && is(f[0], 'Microwave', 'n1j2') && f[0].b[3] === 'TAKE' && f[0].b[4] === 'Hot Dog' && info(f[0]) === 'Hot Dog\n\u00a72Ready!\u00a7r Tap TAKE'
    && is(f[1], 'Microwave', 'n1j0') && info(f[1]) === 'Hot Dog\n\u00a72Made\u00a7r Hot Dog!' && r.inv === '1x cp:hot_dog' && !!m && !m.job, show(r) + ' away=' + away + ' saved=' + j(m));
  pockets(cook, []);
  // the plain list (sneak + empty hand) names the seconds that are left; the painted screen has its clock for that
  r = yield* K.mw2.tap(cook, [3], { sneak: true });
  const left = +((/Not done:\u00a7r (\d+) s left/.exec(info(r.forms[1])) || [])[1]), want = (LONG - away) / 1000;
  const listed = r.n === 2 && r.forms[0].title === '\u00a7eCooking Plus' && info(r.forms[0]) === 'Corn Dog\nCooking...' && r.forms[0].b[3] === 'WAIT', shownList = show(r);
  r = yield* K.mw2.tap(cook, [3, 5]); f = r.forms; m = yield* K.mw2.machine();
  verdict('a long cook after the restart: still cooking, the plain list says how long is left (counted through the time the world was closed), STOP gives the things back',
    listed && r.n === 3 && is(f[0], 'Microwave', /^n1j1q[01]$/) && info(f[0]) === 'Corn Dog\nReady at 00:00' && f[0].b[3] === 'TAKE' && info(f[1]) === 'Corn Dog\n\u00a74Wait\u00a7r until it says 00:00'
    && left <= want + 1 && left >= want - 40 && info(f[2]) === 'Hot Dog\n\u00a74Stopped.\u00a7r Items are back.' && is(f[2], 'Microwave', 'n1j0')
    && r.inv === '1x mc:stick' && !!m && !m.job, shownList + ' | ' + show(r) + ' left=' + left + ' want about ' + Math.round(want) + ' saved=' + j(m));
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
