// Play test: the corners of the live machine parts. Run on a real Bedrock Dedicated Server by:
//   run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/edge_cases.js
// verdicts: 12
// These cases came out of a review that changed the script in small wrong ways and looked which changes no
// test noticed. Each case here fails on at least one of those wrong scripts:
//   X1  the step of a run as the title says it: letter digits, odd steps, the last step
//   X2  a brew that uses up the last heat of a fire level: the flames go DOWN (also down to no fire at all)
//   X3  the plain list (sneak + empty hand): the tank and the fire work there too, the title stays plain
//   X4  the make button with only SOME of the things, or not enough of one
//   X5  a live part pressed on a screen that is out of date (someone else used the machine meanwhile)
//   X6  coal under a tea that is half done: the bar goes on from the same place
//   X7  a finished tea that waits shows the fire as it is NOW; "Back" from the list shows nothing moving
// Buttons are pressed BY NUMBER, see painted_menus.js / live_machines.js.
import { out, j, C, floor, spawn, cont, menuKit, waitMs, st, start, ItemStack, GameMode, Direction } from './lib.js';
const T = { x: C.x, y: C.y, z: 6 };
const LIST = '\u00a7eCooking Plus';
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };

function* run(dim) {
  floor(dim, C.x - 10, C.x + 10, 0, 16);
  yield 5;
  const cook = spawn(dim, 'Cook', GameMode.Survival), guest = spawn(dim, 'Guest', GameMode.Survival);
  const K = menuKit(dim, T, [cook, guest]);
  const { tap, info, is, show } = K;
  yield 20;
  let r, f, m;
  const fresh = function* (bid) { yield* K.wipe(); yield* K.place(bid); };
  const hotDog = [['cp:bread_loaf', 1], ['minecraft:porkchop', 1], ['cp:ketchup', 1]];
  const planted = (ms, gone, more) => Object.assign({ out: 'cp:tea', n: 1, name: 'Tea', took: [['minecraft:sugar', 1]], t0: Date.now() - gone, ms, by: 'nobody', tier: 1 }, more || {});

  // ---- X1: the step as the title says it, at values with a letter digit, an odd one, the last one ----
  const steps = [];
  for (const [bid, name, set, want] of [
    ['cp:teapot', 'Teapot', { w: 3, h: 2, job: () => planted(320000, 136000) }, 'g3h2s1j1q10d'],                       // step 13
    ['cp:teapot', 'Teapot', { w: 3, h: 2, job: () => planted(320000, 276000) }, 'g3h2s1j1q11b'],                       // step 27
    ['cp:water_filter', 'Water Filter', { job: () => planted(320000, 96000, { out: 'cp:filtered_water_bucket', name: 'Filtered Water' }) }, 'j1q09'],   // step 9
    ['cp:water_filter', 'Water Filter', { job: () => planted(320000, 314000, { out: 'cp:filtered_water_bucket', name: 'Filtered Water' }) }, 'j1q1f'],  // step 31, the last
    ['cp:microwave', 'Microwave', { on: 1, job: () => planted(150000, 136000, { out: 'cp:hot_dog', name: 'Hot Dog' }) }, 'n1j1qd'],       // second 13
    ['cp:microwave', 'Microwave', { on: 1, job: () => planted(150000, 144000, { out: 'cp:hot_dog', name: 'Hot Dog' }) }, 'n1j1qe']]) {    // second 14, the last
    yield* fresh(bid); K.pockets(cook, []);
    yield* K.setMachine(bid, Object.assign({}, set, { job: set.job() }));
    r = yield* tap(cook, []);
    steps.push({ want, ok: r.n === 1 && is(r.forms[0], name, want), got: show(r) });
  }
  verdict('X1 the step of a run: letter digits, odd steps, the last step (Teapot 0d and 1b, Water Filter 09 and 1f, Microwave d and e)', steps.every(s => s.ok), j(steps.map(s => [s.want, s.ok, s.got])));

  // ---- X2: a brew that uses up the last heat of a fire level: the flames go DOWN when it is done ----
  yield* fresh('cp:teapot'); yield* K.setMachine('cp:teapot', { w: 4, h: 7 }); K.pockets(cook, [['minecraft:sugar', 2]]);
  r = yield* tap(cook, [3, { i: 4, wait: 75 }]);
  f = r.forms;
  verdict('X2a teapot on heat 7 (HI): the tea taken from the open screen leaves heat 6 = MED, and the title shows heat AND flames moving down',
    r.n === 3 && is(f[0], 'Teapot', 'g4h7s3j0') && is(f[1], 'Teapot', /^g3h7s3j1q30[01]t143$/) && is(f[2], 'Teapot', 'g3h6s2j0t276t332') && r.inv === '1x cp:tea, 1x mc:sugar', show(r));
  yield* K.setMachine('cp:teapot', { w: 4, h: 1 });
  r = yield* tap(cook, [3]);
  yield* waitMs(9600);                                                // LOW: 9 seconds
  r = yield* tap(cook, [3]);
  f = r.forms;
  verdict('X2b teapot on its last heat: when the tea is done the fire is out - the Ready screen shows no flames (heat 0), and so does the screen after TAKE',
    r.n === 2 && is(f[0], 'Teapot', 'g3h0s0j2') && is(f[1], 'Teapot', 'g3h0s0j0') && f[0].b[10] === 'Heat: OFF\nTap: add Coal', show(r));

  // ---- X3: the plain list (sneak + empty hand): a press on a live part stays a plain list ----
  yield* fresh('cp:teapot'); yield* K.setMachine('cp:teapot', { w: 0, h: 3 }); K.pockets(cook, [['minecraft:water_bucket', 1], ['minecraft:coal', 1]]);
  r = yield* tap(cook, [9, 10], { sneak: true });
  f = r.forms; m = yield* K.machine();
  verdict('X3 plain list of the teapot: the tank and the fire work there too, and every screen keeps the plain title (no flags at all)',
    r.n === 3 && f.every(x => x.title === LIST) && info(f[1]) === 'Tea\n\u00a72Filled\u00a7r the tank.' && info(f[2]) === 'Tea\n\u00a72Heat:\u00a7r MED' && r.inv === '1x mc:bucket' && !!m && m.w === 4 && m.h === 6, show(r) + ' saved=' + j(m));

  // ---- X4: the make button with only SOME of the ingredients ----
  yield* fresh('cp:microwave'); K.pockets(cook, [['cp:bread_loaf', 1], ['cp:ketchup', 1]]);
  r = yield* tap(cook, [3]);
  f = r.forms; m = yield* K.machine();
  verdict('X4 microwave with two of the three things: START starts nothing, takes nothing and names the missing one',
    r.n === 2 && is(f[1], 'Microwave', 'n1j0') && info(f[1]) === 'Hot Dog\n\u00a74Need:\u00a7r Porkchop' && f[1].b[3] === 'START' && r.inv === '1x cp:bread_loaf, 1x cp:ketchup' && m === undefined
    && r.msgs.filter(x => x.startsWith('\u00a7cYou need: ')).length === 1 && !r.sounds.some(x => /microwave_run/.test(x)), show(r) + ' saved=' + j(m));

  // ---- X5: a live part pressed on a screen that is out of date ----
  yield* fresh('cp:teapot'); yield* K.setMachine('cp:teapot', { w: 4, h: 3 }); K.pockets(cook, [['minecraft:coal', 1]]);
  r = yield* tap(cook, [{ i: 10, wait: 14 }], { during: function* () { yield 6; yield* K.setMachine('cp:teapot', { w: 3, job: { out: 'cp:green_tea', n: 1, name: 'Green Tea', took: [['minecraft:sugar', 1]], t0: Date.now(), ms: 9000, by: 'someone', tier: 1 } }); } });
  f = r.forms; m = yield* K.machine();
  verdict('X5a someone else started the teapot while my screen was open; my Coal goes under THEIR tea (it is not lost, it brews on MED now)',
    r.n === 2 && is(f[0], 'Teapot', 'g4h3s1j0') && is(f[1], 'Teapot', /^g3h6s2j1q20[0-9a-f]t143t236t312$/) && info(f[1]) === 'Green Tea\n\u00a72Heat:\u00a7r MED' && r.inv === 'nothing'
    && !!m && !!m.job && m.job.out === 'cp:green_tea' && m.job.tier === 2 && m.job.ms === 6000 && m.h === 6 && m.w === 3, show(r) + ' saved=' + j(m));
  yield* fresh('cp:microwave'); K.pockets(cook, []);
  yield* K.setMachine('cp:microwave', { on: 1, job: planted(15000, 12000, { out: 'cp:hot_dog', name: 'Hot Dog', took: hotDog }) });   // 3 seconds to go
  r = yield* tap(cook, [{ i: 5, wait: 70 }]);                         // STOP pressed on that screen 3.5 seconds later: the dish is done
  f = r.forms; m = yield* K.machine();
  verdict('X5b microwave: STOP pressed on a screen that still showed the run after the dish got done gives nothing back - the dish stays in it',
    r.n === 2 && is(f[0], 'Microwave', /^n1j1q[cde]$/) && is(f[1], 'Microwave', 'n1j2') && info(f[1]) === 'Hot Dog\n\u00a72Ready!\u00a7r Tap TAKE' && r.inv === 'nothing' && !!m && !!m.job && m.job.out === 'cp:hot_dog', show(r) + ' saved=' + j(m));
  // X5c: my screen shows a run; it is stopped and someone starts ANOTHER one; my STOP must not end theirs
  const theirs = () => ({ out: 'cp:hot_dog', n: 1, name: 'Hot Dog', took: hotDog, t0: Date.now(), ms: 15000, by: 'someone', tier: 1 });
  yield* fresh('cp:microwave'); K.pockets(cook, []);
  yield* K.setMachine('cp:microwave', { on: 1, job: theirs() });
  yield 10;
  r = yield* tap(cook, [{ i: 5, wait: 14 }], { during: function* () { yield 6; yield* K.setMachine('cp:microwave', { job: theirs() }); } });
  f = r.forms; m = yield* K.machine();
  verdict('X5c microwave: STOP on a screen that showed an EARLIER run does not end the run someone started since (their things stay in it)',
    r.n === 2 && is(f[0], 'Microwave', /^n1j1q[01]$/) && is(f[1], 'Microwave', /^n1j1q[01]$/) && r.inv === 'nothing' && !!m && !!m.job && m.on === 1, show(r) + ' saved=' + j(m));
  // ---- X4b: enough KINDS of things but not enough of one (Black Tea needs 2 sugar; the player has 1) ----
  yield* fresh('cp:teapot'); K.pockets(cook, [['minecraft:sugar', 1]]);
  r = yield* tap(cook, [2, 2, 2, 2, 3, 0, 0, 0, 0]);                  // four recipes on: Black Tea; BREW; and back to Tea
  f = r.forms; m = yield* K.machine();
  verdict('X4b teapot, Black Tea (2 sugar) with ONE sugar: BREW starts nothing and takes nothing',
    r.n === 10 && info(f[4]).startsWith('Black Tea\n') && f[4].b[3] === 'BREW' && is(f[5], 'Teapot', 'g4h9s3j0') && info(f[5]).startsWith('Black Tea\n\u00a74Need:\u00a7r') && f[5].b[3] === 'BREW'
    && info(f[9]).startsWith('Tea\n') && r.inv === '1x mc:sugar' && m === undefined && r.msgs.filter(x => x.startsWith('\u00a7cYou need: ')).length === 1 && !r.sounds.some(x => /fizz/.test(x)), show(r) + ' saved=' + j(m));
  // ---- X6: coal under a tea that is half done: the bar goes on from the same place on the faster fire ----
  yield* fresh('cp:teapot'); K.pockets(cook, [['minecraft:coal', 1]]);
  yield* K.setMachine('cp:teapot', { w: 3, h: 3, job: planted(288000, 146000) });       // LOW; 146 of 288 s = step 16 (hex 10) of 32
  r = yield* tap(cook, [10]);
  f = r.forms; m = yield* K.machine();
  verdict('X6 coal under a tea that is half done: the title keeps the step (10) and now names the MED fire; the rest takes half of 6 seconds',
    r.n === 2 && is(f[0], 'Teapot', 'g3h3s1j1q110') && is(f[1], 'Teapot', 'g3h6s2j1q210t236t312') && r.inv === 'nothing' && !!m && !!m.job && m.job.ms === 6000 && m.job.tier === 2 && m.h === 6, show(r) + ' saved=' + j(m));
  // ---- X7a: a tea brewed on HI with heat 7: when it is done the fire has dropped to MED ----
  yield* fresh('cp:teapot'); yield* K.setMachine('cp:teapot', { w: 4, h: 7 }); K.pockets(cook, [['minecraft:sugar', 2]]);
  r = yield* tap(cook, [3, { i: 1, wait: 75 }, 4]);
  f = r.forms; m = yield* K.machine();
  verdict('X7a teapot, a brew that ends with the fire one step lower: the waiting tea shows the fire as it is NOW (MED), heat and flames are shown moving, and after TAKE nothing moves',
    r.n === 4 && is(f[0], 'Teapot', 'g4h7s3j0') && is(f[1], 'Teapot', /^g3h7s3j1q30[01]t143$/) && is(f[2], 'Teapot', 'g3h6s2j2t276t332') && info(f[2]) === 'Tea\n\u00a74First\u00a7r tap TAKE'
    && is(f[3], 'Teapot', 'g3h6s2j0') && r.inv === '1x cp:tea, 1x mc:sugar' && !!m && !m.job && m.h === 6, show(r) + ' saved=' + j(m));
  // ---- X7b: the full list and back: the picture comes again with no move ----
  yield* fresh('cp:teapot'); K.pockets(guest, []);
  r = yield* tap(guest, [1, 13, 1, 'cancel']);
  f = r.forms;
  verdict('X7b teapot: "Back" in the list and closing the list both go back to the picture as it was - no gauge is shown moving',
    r.n === 5 && is(f[0], 'Teapot', 'g4h9s3j0') && f[1].title === LIST && is(f[2], 'Teapot', 'g4h9s3j0') && f[3].title === LIST && is(f[4], 'Teapot', 'g4h9s3j0'), show(r));
  yield* K.wipe();
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
