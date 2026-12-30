// Play test for the LIVE parts of the painted machines (since v0.20.3), run on a real Bedrock Dedicated Server by:
//   run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/live_machines.js
// verdicts: 40
//
// The gadgets on Cam's pictures are real: the Teapot has a water tank (a Water Bucket fills it) and a fire
// (Coal; LOW / MED / HI = how fast it brews), the Coffee Machine a POWER meter (Redstone Dust), the Microwave a
// 15 second clock, STOP and a power switch, the Water Filter a 3 second bar. What a machine holds belongs to the
// block. Here simulated players use all of that; the buttons are pressed BY NUMBER (see painted_menus.js):
//   Teapot 3 BREW, 4 the tea, 9 the water, 10 the fire | Coffee Machine 3 BREW, 4 POWER
//   Microwave 3 START, 4 the dish, 5 STOP, 6 the switch | Water Filter 3 FILTER
// The title of each screen carries what the picture has to draw (flags, see FLAG in build/cp_ui.py):
//   g = cups of water, h = heat, s = flames, m = power bars, n = switch, j = 0 idle / 1 running / 2 done,
//   q = how far a run is (Teapot: the fire it brews on, then the step of 32 as two digits; Water Filter: the
//   step of 32; Microwave: whole seconds), t = a gauge that changed with the last press and is shown moving:
//   t<1 water, 2 heat, 3 flames, 4 power bars, 5 the switch><old value><new value>.
//   Whether the game DRAWS that is not tested here (no screen).
import { out, j, C, floor, spawn, cont, menuKit, waitMs, drops, dropMap, invMap, fmt, clearDrops, st, start, ItemStack, GameMode, Direction } from './lib.js';
const T = { x: C.x, y: C.y, z: 6 };
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };

function* run(dim) {
  floor(dim, C.x - 10, C.x + 10, 0, 16);
  yield 5;
  const cook = spawn(dim, 'Cook', GameMode.Survival), guest = spawn(dim, 'Guest', GameMode.Survival), breaker = spawn(dim, 'Breaker', GameMode.Creative);
  const K = menuKit(dim, T, [cook, guest, breaker]);
  const { tap, info, is, show } = K;
  yield 20;
  let r, f, m;
  const fresh = function* (bid) { yield* K.wipe(); yield* K.place(bid); };
  const has = (list, x) => list.includes(x);
  // the Breaker (Creative) breaks the block at T with one hit; -> what the block is afterwards
  const smash = function* () {
    [cook, guest].forEach((p, i) => K.park(p, i)); cont(breaker).clearAll(); K.home(breaker); yield 4;
    breaker.lookAtBlock(T); yield 4;
    let ok; try { ok = breaker.breakBlock(T); } catch (e) { ok = 'THREW ' + e; }
    yield 3; try { breaker.stopBreakingBlock(); } catch (e) { }
    yield 6;
    return st(dim, T);
  };
  // what came out of the machine at T: lying there, or already picked up by the player standing next to it
  const fallen = (who) => { const all = dropMap(dim, T, 5); for (const [id, n] of invMap(who)) all.set(id, (all.get(id) || 0) + n); return fmt(all); };

  // ================= Teapot: one whole brew =================
  yield* fresh('cp:teapot'); K.pockets(cook, [['minecraft:sugar', 3], ['minecraft:cocoa_beans', 1]]);
  r = yield* tap(cook, [3, 3, 0, 1, 2]);
  f = r.forms; m = yield* K.machine();
  verdict('teapot: BREW takes the sugar and one cup of water and starts a 3 second run (fire on HI); the screen now says when it is ready (TAKE is there from the start) and shows what is inside',
    is(f[0], 'Teapot', 'g4h9s3j0') && f[0].b[3] === 'BREW' && is(f[1], 'Teapot', /^g3h9s3j1q30[01]t143$/) && is(f[2], 'Teapot', /^g3h9s3j1q3[01][0-9a-f]$/) && info(f[1]) === 'Tea\nReady when the bar is full' && f[1].b[3] === 'TAKE' && f[1].b[4] === 'Tea' && f[1].b[7] === 'Sugar'
    && f[1].b[9] === 'Water: 3 of 4\nTap: fill it with a Water Bucket' && has(r.sounds, 'random.fizz@world')
    && !!m && !!m.job && m.job.out === 'cp:tea' && m.job.ms === 3000 && m.job.tier === 3 && j(m.job.took) === '[["minecraft:sugar",1]]' && m.job.by === cook.id && m.w === 3, show(r) + ' saved=' + j(m));
  verdict('teapot, while it brews: a press on TAKE says to wait until the bar is full (no number - the bar on the picture shows how far it is); "<", the info line and ">" are locked with a note (a Teapot has no STOP: "please wait"); nothing more is taken',
    info(f[2]) === 'Tea\n\u00a74Wait\u00a7r until the bar is full' && f[2].b[3] === 'TAKE' && [3, 4, 5].every(i => is(f[i], 'Teapot') && info(f[i]) === 'Tea\n\u00a74Busy:\u00a7r please wait') && r.n === 6
    && r.inv === '1x mc:cocoa_beans, 2x mc:sugar', show(r));
  yield* waitMs(2200);
  verdict('teapot: when the time is up there is a "ding" at the machine and a line for the player who started it',
    K.sounds.some(s => s.id === 'random.orb' && s.at === 'world') && K.bars.some(b => b.m === '\u00a7aTea is ready!'), j({ sounds: K.sounds, bars: K.bars }));
  r = yield* tap(cook, [3]);
  f = r.forms; m = yield* K.machine();
  verdict('teapot: later the screen says Ready / TAKE (one heat used up: 9 -> 8); TAKE hands the tea out and the teapot is idle again',
    r.n === 2 && is(f[0], 'Teapot', 'g3h8s3j2') && info(f[0]) === 'Tea\n\u00a72Ready!\u00a7r Tap TAKE' && f[0].b[3] === 'TAKE' && f[0].b[4] === 'Tea' && f[0].i[4] === 'textures/items/cp_tea'
    && is(f[1], 'Teapot', 'g3h8s3j0') && info(f[1]) === 'Tea\n\u00a72Made\u00a7r Tea!' && f[1].b[3] === 'BREW' && r.inv === '1x cp:tea, 1x mc:cocoa_beans, 2x mc:sugar'
    && has(r.msgs, '\u00a7aMade \u00a7fTea\u00a7a!') && has(r.sounds, 'random.pop@Cook') && !!m && !m.job && m.w === 3 && m.h === 8, show(r) + ' saved=' + j(m));

  // the usual way: press BREW, keep the screen open, tap the tea when the bar is full
  K.pockets(guest, [['minecraft:sugar', 2]]);
  r = yield* tap(guest, [3, { i: 4, wait: 75 }]);
  f = r.forms;
  verdict('teapot: the screen stays open while it brews; a tap on the tea after the time is up takes it (the next player finds the tank and fire as the last one left them)',
    r.n === 3 && is(f[0], 'Teapot', 'g3h8s3j0') && is(f[1], 'Teapot', /^g2h8s3j1q30[01]t132$/) && is(f[2], 'Teapot', 'g2h7s3j0t287') && info(f[2]) === 'Tea\n\u00a72Made\u00a7r Tea!'
    && r.inv === '1x cp:tea, 1x mc:sugar' && has(r.sounds, 'random.orb@world') && has(r.bars, '\u00a7aTea is ready!'), show(r));

  // ================= Teapot: the water tank =================
  yield* K.setMachine('cp:teapot', { w: 0, h: 9 }); K.pockets(cook, [['minecraft:sugar', 2], ['minecraft:water_bucket', 1]]);
  r = yield* tap(cook, [3, 9, 9]);
  f = r.forms;
  verdict('teapot with an empty tank: BREW says "No water!" and takes nothing; a tap on the tank pours the Water Bucket in (the empty bucket comes back); a full tank takes no more',
    r.n === 4 && is(f[0], 'Teapot', 'g0h9s3j0') && f[0].b[9] === 'Water: 0 of 4\nTap: fill it with a Water Bucket' && info(f[1]) === 'Tea\n\u00a74No water!\u00a7r Tap the tank'
    && is(f[2], 'Teapot', 'g4h9s3j0t104') && info(f[2]) === 'Tea\n\u00a72Filled\u00a7r the tank.' && f[2].b[9] === 'Water: 4 of 4' && is(f[3], 'Teapot', 'g4h9s3j0') && info(f[3]) === 'Tea\nThe tank is full.'
    && r.inv === '1x mc:bucket, 2x mc:sugar' && r.sounds.filter(s => s === 'bucket.empty_water@world').length === 1, show(r));
  yield* K.setMachine('cp:teapot', { w: 2 }); K.pockets(cook, []);
  r = yield* tap(cook, [9]);
  const noBucket = is(r.forms[0], 'Teapot', 'g2h9s3j0') && info(r.forms[1]) === 'Tea\n\u00a74Need:\u00a7r Water Bucket' && r.inv === 'nothing', shown1 = show(r);
  yield* K.setMachine('cp:teapot', { w: 1 }); K.pockets(cook, [['cp:filtered_water_bucket', 1]]);
  r = yield* tap(cook, [9]);
  m = yield* K.machine();
  verdict('teapot: without a bucket the tank says what it needs; a Filtered Water Bucket fills it too',
    noBucket && is(r.forms[1], 'Teapot', 'g4h9s3j0t114') && info(r.forms[1]) === 'Tea\n\u00a72Filled\u00a7r the tank.' && r.inv === '1x mc:bucket' && !!m && m.w === 4, shown1 + ' | ' + show(r));

  // ================= Teapot: the fire =================
  yield* K.setMachine('cp:teapot', { w: 4, h: 0 }); K.pockets(cook, [['minecraft:sugar', 1], ['minecraft:coal', 1], ['minecraft:charcoal', 1]]);
  r = yield* tap(cook, [3, 10, 10, 10]);
  f = r.forms;
  verdict('teapot with the fire out: no flames, BREW says "No heat!"; a tap on the fire burns a Coal (LOW, 1 flame), then the Charcoal (MED, 2 flames); then nothing is left to burn',
    r.n === 5 && is(f[0], 'Teapot', 'g4h0s0j0') && f[0].b[10] === 'Heat: OFF\nTap: add Coal' && info(f[1]) === 'Tea\n\u00a74No heat!\u00a7r Tap the fire'
    && is(f[2], 'Teapot', 'g4h3s1j0t203t301') && info(f[2]) === 'Tea\n\u00a72Heat:\u00a7r LOW' && is(f[3], 'Teapot', 'g4h6s2j0t236t312') && is(f[4], 'Teapot', 'g4h6s2j0') && info(f[3]) === 'Tea\n\u00a72Heat:\u00a7r MED' && f[3].b[10] === 'Heat: MED\nTap: add Coal'
    && info(f[4]) === 'Tea\n\u00a74Need:\u00a7r Coal' && r.inv === '1x mc:sugar' && r.sounds.filter(s => s === 'fire.ignite@world').length === 2, show(r));
  yield* K.setMachine('cp:teapot', { h: 7 }); K.pockets(cook, [['minecraft:coal', 1]]);
  r = yield* tap(cook, [10]);
  verdict('teapot with the fire on HI: it takes no more coal', is(r.forms[0], 'Teapot', 'g4h7s3j0') && r.forms[0].b[10] === 'Heat: HI' && info(r.forms[1]) === 'Tea\nHot enough already.' && r.inv === '1x mc:coal', show(r));
  yield* K.setMachine('cp:teapot', { w: 4, h: 2 }); K.pockets(guest, [['minecraft:sugar', 1]]);
  r = yield* tap(guest, [3]);
  m = yield* K.machine();
  const low = is(r.forms[1], 'Teapot', /^g3h2s1j1q10[01]t143$/) && !!m && !!m.job && m.job.ms === 9000 && m.job.tier === 1, shownLow = show(r) + ' saved=' + j(m);
  yield* K.wipe(); yield* K.setMachine('cp:teapot', { w: 4, h: 5 }); K.pockets(guest, [['minecraft:sugar', 1]]);
  r = yield* tap(guest, [3]);
  m = yield* K.machine();
  verdict('teapot: the fire sets the speed - LOW brews 9 seconds, MED 6 (HI 3)',
    low && is(r.forms[1], 'Teapot', /^g3h5s2j1q20[01]t143$/) && !!m && !!m.job && m.job.ms === 6000 && m.job.tier === 2, shownLow + ' | ' + show(r) + ' saved=' + j(m));

  // more fire under a tea that is brewing: the rest of it goes faster, flames and heat bar agree
  yield* K.wipe(); yield* K.setMachine('cp:teapot', { w: 4, h: 3 }); K.pockets(cook, [['minecraft:sugar', 1], ['minecraft:coal', 1]]);
  const tCoal = Date.now();
  r = yield* tap(cook, [3, 10]);
  f = r.forms; m = yield* K.machine();
  const hurried = r.n === 3 && is(f[0], 'Teapot', 'g4h3s1j0') && is(f[1], 'Teapot', /^g3h3s1j1q10[01]t143$/) && is(f[2], 'Teapot', /^g3h6s2j1q20[0-4]t236t312$/) && info(f[2]) === 'Tea\n\u00a72Heat:\u00a7r MED'
    && f[2].b[10] === 'Heat: MED\nTap: add Coal' && r.inv === 'nothing' && !!m && !!m.job && m.job.ms === 6000 && m.job.tier === 2 && m.h === 6
    && m.job.t0 >= tCoal - 200 && m.job.t0 <= Date.now(), shownCoal = show(r) + ' saved=' + j(m);
  const endsAt = m && m.job ? m.job.t0 + m.job.ms : 0;
  // the plain list (sneak + empty hand) of a running machine: it has no picture, so its words say what is going on, with the seconds
  r = yield* tap(cook, [3], { sneak: true });
  const listed = r.n === 2 && r.forms[0].title === '\u00a7eCooking Plus' && info(r.forms[0]) === 'Tea\nBrewing...' && r.forms[0].b[3] === 'WAIT'
    && /^Tea\n\u00a74Not done:\u00a7r [1-5] s left$/.test(info(r.forms[1])) && r.forms[1].b[3] === 'WAIT', shownList = show(r);
  while (Date.now() < tCoal + 12500) yield 0;                         // past the new end (6 s) AND the old one (9 s)
  const dings = K.sounds.filter(s => s.id === 'random.orb' && s.at === 'world').length;
  r = yield* tap(cook, [3]);
  m = yield* K.machine();
  verdict('teapot: a Coal put on while a tea brews on LOW makes the fire MED at once (2 flames) and the rest of the tea brews at that speed: done after about 6 seconds instead of 9, with one "ding"',
    hurried && endsAt > tCoal + 5000 && endsAt < tCoal + 9000 && dings === 1 && r.n === 2 && is(r.forms[0], 'Teapot', 'g3h5s2j2') && is(r.forms[1], 'Teapot', 'g3h5s2j0') && r.inv === '1x cp:tea'
    && !!m && !m.job && m.h === 5, shownCoal + ' | ends ' + (endsAt - tCoal) + ' ms after the start, dings=' + dings + ' | ' + show(r) + ' saved=' + j(m));
  verdict('the plain list of a running teapot says Brewing... / WAIT, and a press says how many seconds are left', listed, shownList);

  // ================= Coffee Machine: the POWER meter =================
  yield* fresh('cp:coffee'); K.pockets(cook, [['minecraft:cocoa_beans', 1], ['minecraft:sugar', 2], ['minecraft:milk_bucket', 1], ['minecraft:redstone', 2]]);
  r = yield* tap(cook, [3, 2, 2, 3, 4, 4]);
  f = r.forms;
  verdict('coffee machine: each drink is made at once and uses one power bar (5 -> 4 -> 3); the milk bucket comes back; a tap on POWER puts in one Redstone Dust = 2 bars',
    r.n === 7 && is(f[0], 'Coffee Machine', 'm5') && info(f[0]) === 'Coffee\ncocoa beans + sugar' && is(f[1], 'Coffee Machine', 'm4t454') && is(f[2], 'Coffee Machine', 'm4') && info(f[1]) === 'Coffee\n\u00a72Made\u00a7r Coffee!'
    && info(f[3]) === 'Milkshake\nmilk + sugar' && is(f[4], 'Coffee Machine', 'm3t443') && info(f[4]) === 'Milkshake\n\u00a72Made\u00a7r Milkshake!'
    && is(f[5], 'Coffee Machine', 'm5t435') && info(f[5]) === 'Milkshake\n\u00a72Power:\u00a7r 5 of 10' && is(f[6], 'Coffee Machine', 'm7t457') && info(f[6]) === 'Milkshake\n\u00a72Power:\u00a7r 7 of 10'
    && r.inv === '1x cp:coffee_cup, 1x cp:milkshake, 1x mc:bucket' && r.sounds.filter(s => s === 'cp.coffee_pour@world').length === 2 && r.sounds.filter(s => s === 'random.click@world').length === 2, show(r));
  yield* K.setMachine('cp:coffee', { p: 0 }); K.pockets(cook, [['minecraft:cocoa_beans', 1], ['minecraft:sugar', 1]]);
  r = yield* tap(cook, [0, 0, 3, 4]);
  f = r.forms;
  verdict('coffee machine without power: BREW says "No power!" and uses nothing; POWER says it needs Redstone Dust',
    r.n === 5 && is(f[0], 'Coffee Machine', 'm0') && f[0].b[4] === 'Power: 0 of 10\nTap: add Redstone Dust' && info(f[2]) === 'Coffee\ncocoa beans + sugar' && info(f[3]) === 'Coffee\n\u00a74No power!\u00a7r Tap POWER'
    && info(f[4]) === 'Coffee\n\u00a74Need:\u00a7r Redstone Dust' && r.inv === '1x mc:cocoa_beans, 1x mc:sugar', show(r));
  yield* K.setMachine('cp:coffee', { p: 9 }); K.pockets(cook, [['minecraft:redstone', 2]]);
  r = yield* tap(cook, [4, 4, 3]);
  f = r.forms;
  verdict('coffee machine: the meter stops at 10 bars and then takes no more dust; a drink that cannot be made costs no power',
    r.n === 4 && is(f[1], 'Coffee Machine', 'mat49a') && is(f[2], 'Coffee Machine', 'ma') && info(f[1]) === 'Coffee\n\u00a72Power:\u00a7r 10 of 10' && f[1].b[4] === 'Power: 10 of 10' && info(f[2]) === 'Coffee\nPower is full.'
    && is(f[3], 'Coffee Machine', 'ma') && info(f[3]) === 'Coffee\n\u00a74Need:\u00a7r Cocoa Beans, Sugar' && r.inv === '1x mc:redstone', show(r));

  // ================= Microwave: START, the clock, STOP, the switch =================
  const hotDog = [['cp:bread_loaf', 1], ['minecraft:porkchop', 1], ['cp:ketchup', 1]], hotDogInv = '1x cp:bread_loaf, 1x cp:ketchup, 1x mc:porkchop';
  yield* fresh('cp:microwave'); K.pockets(cook, hotDog);
  r = yield* tap(cook, [3, 3, 5]);
  f = r.forms;
  verdict('microwave: START takes the three things and runs 15 seconds (Cam\'s sound); START again says to wait until the clock says 00:00 (the clock on the picture counts); STOP gives everything back and stops the sound',
    r.n === 4 && is(f[0], 'Microwave', 'n1j0') && info(f[0]) === 'Hot Dog\nbread+pork+ketchup' && is(f[1], 'Microwave', 'n1j1q0') && info(f[1]) === 'Hot Dog\nReady at 00:00' && f[1].b[3] === 'TAKE' && f[1].b[4] === 'Hot Dog'
    && info(f[2]) === 'Hot Dog\n\u00a74Wait\u00a7r until it says 00:00' && is(f[3], 'Microwave', 'n1j0') && info(f[3]) === 'Hot Dog\n\u00a74Stopped.\u00a7r Items are back.' && f[3].b[3] === 'START'
    && r.inv === hotDogInv && has(r.sounds, 'cp.microwave_run@world') && r.sounds.filter(s => s === 'cp.microwave_button@Cook').length === 2
    && r.cmds.length >= 1 && r.cmds.every(c => c.cmd === 'stopsound @s cp.microwave_run' && c.ok === true), show(r) + ' cmds=' + j(r.cmds));
  r = yield* tap(cook, [6, 3, 6, 3, 6]);
  f = r.forms; m = yield* K.machine();
  verdict('microwave: the switch turns it off (START then refuses) and on again; switched off while it cooks, it stops and gives everything back',
    r.n === 6 && is(f[1], 'Microwave', 'n0j0t510') && info(f[1]) === 'Hot Dog\n\u00a74Switched off.' && f[1].b[6] === 'Power switch: OFF' && is(f[2], 'Microwave', 'n0j0') && info(f[2]) === 'Hot Dog\n\u00a74It is off.\u00a7r Tap the switch'
    && is(f[3], 'Microwave', 'n1j0t501') && info(f[3]) === 'Hot Dog\n\u00a72Switched on.' && f[3].b[6] === 'Power switch: ON' && is(f[4], 'Microwave', 'n1j1q0')
    && is(f[5], 'Microwave', 'n0j0t510') && info(f[5]) === 'Hot Dog\n\u00a74Off.\u00a7r Items are back.' && r.inv === hotDogInv && !!m && m.on === 0 && !m.job, show(r) + ' saved=' + j(m));
  yield* K.setMachine('cp:microwave', { on: 1 });
  r = yield* tap(cook, [5]);
  verdict('microwave with nothing in it: STOP closes the menu', r.n === 1 && has(r.sounds, 'cp.microwave_button@Cook') && r.inv === hotDogInv, show(r));
  r = yield* tap(cook, [3]);
  const t0 = Date.now(), started = r.n === 2 && is(r.forms[1], 'Microwave', 'n1j1q0') && r.inv === 'nothing', shownStart = show(r);
  yield* waitMs(5500);
  r = yield* tap(cook, [0]);
  const mid = r.n === 2 && is(r.forms[0], 'Microwave', /^n1j1q[5-9a]$/) && info(r.forms[0]) === 'Hot Dog\nReady at 00:00'
    && is(r.forms[1], 'Microwave', /^n1j1q[5-9a]$/) && info(r.forms[1]) === 'Hot Dog\n\u00a74Busy:\u00a7r wait or stop it', shownMid = show(r);
  while (Date.now() - t0 < 15300) yield 0;
  const rang = K.bars.some(b => b.m === '\u00a7aHot Dog is ready!') && !K.sounds.some(s => s.id === 'random.orb');
  r = yield* tap(cook, [6, 6]);
  verdict('microwave with a finished dish inside: the switch can still be turned off and on, the dish stays in it',
    r.n === 3 && is(r.forms[0], 'Microwave', 'n1j2') && is(r.forms[1], 'Microwave', 'n0j2t510') && info(r.forms[1]) === 'Hot Dog\n\u00a74Switched off.' && r.forms[1].b[3] === 'TAKE'
    && is(r.forms[2], 'Microwave', 'n1j2t501') && info(r.forms[2]) === 'Hot Dog\n\u00a72Switched on.' && r.inv === 'nothing', show(r));
  r = yield* tap(cook, [5, 4]);
  f = r.forms;
  verdict('microwave, a whole run: half way the clock has moved on ("<" is locked: wait or stop it); after 15 seconds it says Ready / TAKE (STOP no longer stops it); a tap on the dish hands out the Hot Dog',
    started && mid && rang && r.n === 3 && is(f[0], 'Microwave', 'n1j2') && info(f[0]) === 'Hot Dog\n\u00a72Ready!\u00a7r Tap TAKE' && f[0].b[3] === 'TAKE' && info(f[1]) === 'Hot Dog\n\u00a72Ready!\u00a7r Tap TAKE'
    && is(f[2], 'Microwave', 'n1j0') && info(f[2]) === 'Hot Dog\n\u00a72Made\u00a7r Hot Dog!' && r.inv === '1x cp:hot_dog', j({ started, mid, rang }) + ' ' + shownStart + ' | ' + shownMid + ' | ' + show(r));

  // ================= Water Filter =================
  yield* fresh('cp:water_filter'); K.pockets(cook, [['minecraft:water_bucket', 1]]);
  r = yield* tap(cook, [3, 3, { i: 3, wait: 75 }]);
  f = r.forms;
  verdict('water filter: FILTER takes the Water Bucket and runs 3 seconds; then the same button hands out the Filtered Water Bucket',
r.n === 4 && is(f[0], 'Water Filter', 'j0') && info(f[0]) === 'Filtered Water\nwater bucket' && is(f[1], 'Water Filter', /^j1q0[01]$/) && info(f[1]) === 'Filtered Water\nReady when the bar is full' && f[1].b[3] === 'TAKE'
    && info(f[2]) === 'Filtered Water\n\u00a74Wait\u00a7r until the bar is full' && is(f[3], 'Water Filter', 'j0') && info(f[3]) === 'Filtered Water\n\u00a72Made\u00a7r Filtered Water!'
    && r.inv === '1x cp:filtered_water_bucket' && has(r.sounds, 'bucket.empty_water@world') && has(r.sounds, 'random.orb@world') && has(r.sounds, 'random.pop@Cook'), show(r));
  // drink it (not while aiming at a machine: a machine takes the tap)
  K.clearArea(); yield 3;
  { const c = cont(cook); c.clearAll(); c.setItem(0, new ItemStack('cp:filtered_water_bucket', 1)); cook.selectedSlotIndex = 0; K.home(cook); yield 6;
    let res; try { res = cook.useItemInSlot(0); } catch (e) { res = 'THREW ' + e; }
    yield 44; try { cook.stopUsingItem(); } catch (e) { } yield 4;
    let fx = null; try { const e = cook.getEffect('regeneration'); fx = e ? { amp: e.amplifier, left: e.duration } : null; } catch (e) { fx = 'ERR ' + e; }
    const inv = K.pockets && [...Array(cont(cook).size).keys()].map(i => cont(cook).getItem(i)).filter(Boolean).map(s => s.amount + 'x ' + s.typeId).join(', ');
    verdict('filtered water bucket: it can be drunk; the empty bucket stays in the hand and the player gets Regeneration for a moment',
      inv === '1x minecraft:bucket' && !!fx && fx.amp === 0 && fx.left > 0 && fx.left <= 100, j({ res, inv, fx })); }

  // ================= a busy machine that is broken, blown up or replaced =================
  yield* fresh('cp:teapot'); yield* K.setMachine('cp:teapot', { w: 4, h: 1 }); K.pockets(guest, [['minecraft:sugar', 1]]);
  r = yield* tap(guest, [3]);
  let after = yield* smash(); m = yield* K.machine();
  verdict('teapot broken while it brews: the sugar drops out, the machine\'s place is forgotten',
    r.n === 2 && is(r.forms[1], 'Teapot', /^g3h1s1j1q10[01]t143$/) && after === 'mc:air' && fallen(breaker) === '1x mc:sugar' && m === undefined, show(r) + ' after=' + after + ' fallen=' + fallen(breaker) + ' saved=' + j(m));
  yield* K.place('cp:teapot'); K.pockets(guest, [['minecraft:sugar', 1]]);
  r = yield* tap(guest, [3]);
  yield* waitMs(2400);
  after = yield* smash(); m = yield* K.machine();
  verdict('teapot broken after the tea is done: the tea drops out (a teapot put down by script is a new one: full tank, fire on HI)',
    r.n === 2 && is(r.forms[0], 'Teapot', 'g4h9s3j0') && after === 'mc:air' && fallen(breaker) === '1x cp:tea' && m === undefined, show(r) + ' after=' + after + ' fallen=' + fallen(breaker) + ' saved=' + j(m));
  yield* K.place('cp:microwave'); K.pockets(cook, hotDog);
  r = yield* tap(cook, [3]);
  K.cmds.length = 0;
  after = yield* smash(); m = yield* K.machine();
  verdict('microwave broken while it cooks: the three things drop out and its sound is stopped',
    r.n === 2 && after === 'mc:air' && fallen(breaker) === hotDogInv && m === undefined && K.cmds.some(c => c.cmd === 'stopsound @s cp.microwave_run' && c.ok === true), show(r) + ' after=' + after + ' fallen=' + fallen(breaker) + ' cmds=' + j(K.cmds));

  // a fast second click right after a menu press must not break the machine (in Creative one click breaks a block)
  yield* K.place('cp:fridge'); K.pockets(breaker, []);
  let early = '?', late = '?';
  r = yield* tap(breaker, [{ i: 2, wait: 4 }], { during: function* () {
    yield 8; try { breaker.breakBlock(T); } catch (e) { early = 'THREW ' + e; }
    yield 2; try { breaker.stopBreakingBlock(); } catch (e) { } early = st(dim, T);
    yield 16; try { breaker.breakBlock(T); } catch (e) { late = 'THREW ' + e; }
    yield 3; try { breaker.stopBreakingBlock(); } catch (e) { } yield 3; late = st(dim, T);
  } });
  verdict('a click right after a menu press does not break the machine; a second later it breaks as always',
    r.n >= 1 && early.startsWith('cp:fridge') && late === 'mc:air', j({ early, late }) + ' ' + show(r));

  // blown up
  for (let x = T.x - 4; x <= T.x + 4; x++) for (let z = T.z - 4; z <= T.z + 4; z++) dim.setBlockType({ x, y: C.y - 1, z }, 'minecraft:obsidian');
  yield* fresh('cp:teapot'); yield* K.setMachine('cp:teapot', { w: 4, h: 1 }); K.pockets(guest, [['minecraft:sugar', 1]]);
  r = yield* tap(guest, [3]);
  [cook, guest, breaker].forEach((p, i) => K.park(p, i)); yield 4;
  let boom; try { boom = dim.createExplosion({ x: T.x + 0.5, y: T.y + 2.2, z: T.z + 0.5 }, 3, { breaksBlocks: true }); } catch (e) { boom = 'THREW ' + e; }
  yield 12; m = yield* K.machine();
  verdict('teapot blown up while it brews: the sugar drops out, the machine\'s place is forgotten',
    r.n === 2 && st(dim, T) === 'mc:air' && (dropMap(dim, T, 5).get('minecraft:sugar') || 0) === 1 && m === undefined, j({ boom, block: st(dim, T), drops: drops(dim, T, 5), saved: m }) + ' ' + show(r));
  floor(dim, C.x - 10, C.x + 10, 0, 16); yield 3;

  // a machine went away unseen (a piston, a command) and left something; a new one is put in its place by hand
  K.clearArea(); clearDrops(dim); yield 3;
  yield* K.wipe(); yield* K.setMachine('cp:teapot', { w: 1, h: 2, job: { out: 'cp:green_tea', n: 1, took: [['minecraft:sugar', 1]], t0: Date.now() - 60000, ms: 3000, by: 'nobody', tier: 1 } });
  { const c = cont(cook); c.clearAll(); c.setItem(0, new ItemStack('cp:teapot', 1)); cook.selectedSlotIndex = 0; [guest, breaker].forEach((p, i) => K.park(p, i + 1)); K.home(cook); yield 6;
    cook.lookAtBlock({ x: T.x, y: T.y - 1, z: T.z }); yield 6;
    let res; try { res = cook.useItemInSlotOnBlock(0, { x: T.x, y: T.y - 1, z: T.z }, Direction.Up); } catch (e) { res = 'THREW ' + e; }
    yield 10; }
  m = yield* K.machine();
  const placed = st(dim, T), dropped = fallen(cook);
  r = yield* tap(cook, []);
  verdict('a teapot put down by a player is a new machine (full tank, fire on HI); what an old one had left at that place drops out first',
    placed.startsWith('cp:teapot') && dropped === '1x cp:green_tea' && m === undefined && r.n === 1 && is(r.forms[0], 'Teapot', 'g4h9s3j0'), j({ placed, dropped, saved: m }) + ' ' + show(r));

  // ================= a machine that goes away without being broken =================
  yield* fresh('cp:microwave'); K.pockets(cook, [['cp:bread_loaf', 1], ['minecraft:porkchop', 1], ['cp:ketchup', 1]]);
  r = yield* tap(cook, [3]);                                          // cooking for 15 seconds: the three things are inside
  const inside = yield* K.machine();                                  // (read BEFORE the push: the sweep may come at any moment after it)
  [cook, guest, breaker].forEach((p, i) => K.park(p, i)); yield 2;
  { const P = { x: T.x - 1, y: T.y, z: T.z };                         // a piston west of it, looking east, and a redstone block behind the piston
    dim.setBlockType(P, 'minecraft:piston'); const b = dim.getBlock(P); b.setPermutation(b.permutation.withState('facing_direction', 4));
    yield 2; dim.setBlockType({ x: T.x - 2, y: T.y, z: T.z }, 'minecraft:redstone_block'); yield 20; }
  const pushedTo = st(dim, { x: T.x + 1, y: T.y, z: T.z }), oldPlace = st(dim, T);
  yield* waitMs(6500);
  m = yield* K.machine();
  const pushedLater = st(dim, { x: T.x + 1, y: T.y, z: T.z });
  verdict('a piston pushes a cooking microwave away: within a few seconds its three things drop out where it stood, nothing stays saved for the empty place, and the pushed machine stands still',
    pushedTo.startsWith('cp:microwave') && pushedLater === 'cp:microwave{"cp:anim":0}' && !oldPlace.startsWith('cp:microwave') && !!inside && !!inside.job && inside.job.out === 'cp:hot_dog' && m === undefined
    && drops(dim, T, 4) === '1x cp:bread_loaf, 1x cp:ketchup, 1x mc:porkchop',
    j({ pushedTo, pushedLater, oldPlace, savedBefore: inside, savedLater: m === undefined ? 'nothing' : m, drops: drops(dim, T, 4) }));
  K.clearArea(); clearDrops(dim); yield 3;
  yield* fresh('cp:microwave'); K.pockets(cook, [['cp:bread_loaf', 1], ['minecraft:porkchop', 1], ['cp:ketchup', 1]]);
  r = yield* tap(cook, [3]);                                          // cooking
  const cooking = yield* K.machine();
  dim.setBlockType(T, 'cp:teapot'); yield 2;                          // a command puts a teapot in its place
  r = yield* tap(cook, []);
  m = yield* K.machine();
  verdict('a command swaps a cooking microwave for a teapot: the first tap on the teapot drops what the microwave held, and the teapot is a new machine',
    !!cooking && !!cooking.job && cooking.m === 'cp:microwave' && r.n === 1 && is(r.forms[0], 'Teapot', 'g4h9s3j0') && m === undefined
    && fallen(cook) === '1x cp:bread_loaf, 1x cp:ketchup, 1x mc:porkchop', j({ before: cooking, saved: m, fallen: fallen(cook) }) + ' ' + show(r));
  K.clearArea(); clearDrops(dim); yield 3;

  // ================= two players, one machine =================
  yield* fresh('cp:teapot'); K.pockets(cook, [['minecraft:sugar', 1]]);
  r = yield* tap(cook, [{ i: 3, wait: 14 }], { during: function* () { yield 6; yield* K.setMachine('cp:teapot', { w: 3, job: { out: 'cp:green_tea', n: 1, name: 'Green Tea', took: [['minecraft:sugar', 1]], t0: Date.now(), ms: 3000, by: 'someone', tier: 3 } }); } });
  f = r.forms;
  const stale1 = r.n === 2 && is(f[0], 'Teapot', 'g4h9s3j0') && is(f[1], 'Teapot', /^g3h9s3j1q30[0-9a-f]t143$/) && info(f[1]) === 'Green Tea\nReady when the bar is full' && f[1].b[4] === 'Green Tea' && r.inv === '1x mc:sugar', shownStale = show(r);
  yield* waitMs(2600);
  r = yield* tap(cook, [3]);
  verdict('someone else started the teapot while my screen was open: my BREW takes nothing and shows their tea brewing; when it is done anyone can take it',
    stale1 && r.n === 2 && info(r.forms[0]) === 'Green Tea\n\u00a72Ready!\u00a7r Tap TAKE' && info(r.forms[1]) === 'Tea\n\u00a72Made\u00a7r Green Tea!' && r.inv === '1x cp:green_tea, 1x mc:sugar', shownStale + ' | ' + show(r));
  yield* fresh('cp:teapot'); K.pockets(cook, [['minecraft:sugar', 2]]);
  r = yield* tap(cook, [3, { i: 3, wait: 14 }], { during: function* () { yield 12; yield* K.setMachine('cp:teapot', { job: null }); } });
  f = r.forms;
  verdict('someone else emptied the teapot while my screen still showed a tea brewing: my press starts nothing and takes nothing',
    r.n === 3 && is(f[1], 'Teapot', /^g3h9s3j1q30[01]t143$/) && is(f[2], 'Teapot', 'g3h9s3j0') && info(f[2]) === 'Tea\nsugar' && f[2].b[3] === 'BREW' && r.inv === '1x mc:sugar', show(r));

  // STOP and the switch on a screen from before someone else pressed START
  const theirs = () => ({ out: 'cp:hot_dog', n: 1, name: 'Hot Dog', took: hotDog, t0: Date.now(), ms: 15000, by: 'someone', tier: 1 });
  yield* fresh('cp:microwave'); K.pockets(cook, []);
  r = yield* tap(cook, [{ i: 5, wait: 14 }], { during: function* () { yield 6; yield* K.setMachine('cp:microwave', { job: theirs() }); } });
  m = yield* K.machine();
  const oldStop = r.n === 2 && is(r.forms[0], 'Microwave', 'n1j0') && is(r.forms[1], 'Microwave', /^n1j1q[01]$/) && info(r.forms[1]) === 'Hot Dog\nReady at 00:00'
    && r.inv === 'nothing' && !!m && !!m.job && m.on === 1, shownOldStop = show(r) + ' saved=' + j(m);
  yield* fresh('cp:microwave');
  r = yield* tap(cook, [{ i: 6, wait: 14 }, 5], { during: function* () { yield 6; yield* K.setMachine('cp:microwave', { job: theirs() }); } });
  f = r.forms; m = yield* K.machine();
  verdict('microwave: STOP or the switch pressed on a screen from BEFORE someone else started cooking only shows their run (their things stay in it, it stays on); STOP on the screen that shows the run stops it',
    oldStop && r.n === 3 && is(f[0], 'Microwave', 'n1j0') && is(f[1], 'Microwave', /^n1j1q[01]$/) && info(f[1]) === 'Hot Dog\nReady at 00:00'
    && is(f[2], 'Microwave', 'n1j0') && info(f[2]) === 'Hot Dog\n\u00a74Stopped.\u00a7r Items are back.' && r.inv === hotDogInv && !!m && !m.job && m.on === 1, shownOldStop + ' | ' + show(r) + ' saved=' + j(m));

  // ================= the device clock is set back while the world is open =================
  yield* fresh('cp:teapot'); K.pockets(cook, [['minecraft:sugar', 2]]);
  r = yield* tap(cook, []);
  yield* K.clock(-600000);                                            // ten minutes back
  r = yield* tap(cook, [3]);                                          // the same player, the same teapot: it must still open; BREW (3 s)
  const opens = r.n === 2 && is(r.forms[1], 'Teapot', /^g3h9s3j1q30[0-3]t143$/), shownOpens = show(r);
  yield* waitMs(1000);
  K.sounds.length = 0; K.bars.length = 0;
  yield* K.clock(-610000);                                            // and ten seconds more while the tea brews: it counts on from there
  yield* waitMs(4200);
  const rung = K.sounds.filter(s => s.id === 'random.orb' && s.at === 'world').length === 1 && K.bars.some(b => b.m === '\u00a7aTea is ready!'), heard = j({ sounds: K.sounds, bars: K.bars });
  r = yield* tap(cook, [3]);
  verdict('the clock is set back while the world is open: the teapot the player tapped last still opens, and a tea brewing at that moment still gets done with its "ding" (3 seconds from then)',
    opens && rung && r.n === 2 && is(r.forms[0], 'Teapot', 'g3h8s3j2') && r.inv === '1x cp:tea, 1x mc:sugar', shownOpens + ' | ' + heard + ' | ' + show(r));
  yield* K.clock(0);
  yield* fresh('cp:microwave'); K.pockets(cook, []);
  yield* K.setMachine('cp:microwave', { job: { out: 'cp:hot_dog', n: 1, name: 'Hot Dog', took: hotDog, t0: Date.now() - 20000, ms: 15000, by: cook.id, tier: 1, fin: 1 } });
  yield* K.clock(-60000);                                             // a minute back: the dish was done long before
  r = yield* tap(cook, [5]);
  const stays = r.n === 2 && is(r.forms[0], 'Microwave', 'n1j2') && info(r.forms[0]) === 'Hot Dog\n\u00a72Ready!\u00a7r Tap TAKE' && r.forms[0].b[3] === 'TAKE'
    && info(r.forms[1]) === 'Hot Dog\n\u00a72Ready!\u00a7r Tap TAKE' && r.inv === 'nothing', shownStays = show(r);
  after = yield* smash(); m = yield* K.machine();
  verdict('a finished dish stays finished when the clock is set back: the screen says Ready / TAKE, STOP gives nothing back, and breaking the microwave drops the Hot Dog (not the three things)',
    stays && after === 'mc:air' && fallen(breaker) === '1x cp:hot_dog' && m === undefined, shownStays + ' after=' + after + ' fallen=' + fallen(breaker) + ' saved=' + j(m));
  yield* K.clock(0);

  // ================= the make button without the ingredients: nothing starts =================
  for (const [bid, name, want] of [['cp:teapot', 'Teapot', 'Tea\n\u00a74Need:\u00a7r Sugar'], ['cp:microwave', 'Microwave', 'Hot Dog\n\u00a74bread+pork+ketchup'],
    ['cp:water_filter', 'Water Filter', 'Filtered Water\n\u00a74Need:\u00a7r Water Bucket']]) {
    yield* fresh(bid); K.pockets(cook, []);
    r = yield* tap(cook, [3, 3]);
    m = yield* K.machine();
    verdict(name + ' with empty pockets: the make button starts nothing, takes nothing and says what is missing (in chat too); a second press the same',
      r.n === 3 && info(r.forms[1]) === want && info(r.forms[2]) === want && r.forms[2].b[3] !== 'TAKE' && r.inv === 'nothing' && m === undefined
      && r.msgs.filter(x => x.startsWith('\u00a7cYou need: ')).length === 2 && !r.sounds.some(x => /fizz|microwave_run|empty_water/.test(x))
      && is(r.forms[2], name, bid === 'cp:teapot' ? 'g4h9s3j0' : bid === 'cp:microwave' ? 'n1j0' : 'j0'), show(r) + ' saved=' + j(m));
  }

  // ================= how far a run is, as the title says it =================
  // (runs planted with a long time, so one step is 10 seconds: the tap comes a second or two after the planting)
  const planted = (ms, gone, more) => Object.assign({ out: 'cp:tea', n: 1, name: 'Tea', took: [['minecraft:sugar', 1]], t0: Date.now() - gone, ms, by: 'nobody', tier: 1 }, more || {});
  yield* fresh('cp:teapot'); K.pockets(cook, []);
  yield* K.setMachine('cp:teapot', { w: 3, h: 2, job: planted(320000, 186000) });        // 32 steps of 10 s: 186 s in = step 18 (hex 12)
  r = yield* tap(cook, []);
  const stepTea = r.n === 1 && is(r.forms[0], 'Teapot', 'g3h2s1j1q112'), shownTea = show(r);
  yield* fresh('cp:water_filter');
  yield* K.setMachine('cp:water_filter', { job: planted(320000, 186000, { out: 'cp:filtered_water_bucket', name: 'Filtered Water' }) });
  r = yield* tap(cook, []);
  const stepFilter = r.n === 1 && is(r.forms[0], 'Water Filter', 'j1q12'), shownFilter = show(r);
  yield* fresh('cp:microwave');
  yield* K.setMachine('cp:microwave', { on: 1, job: planted(150000, 76000, { out: 'cp:hot_dog', name: 'Hot Dog' }) });   // 15 steps of 10 s: 76 s in = step 7
  r = yield* tap(cook, []);
  verdict('the title says the step a run is IN (never the next one): Teapot and Water Filter count 32 steps, the Microwave 15 whole seconds',
    stepTea && stepFilter && r.n === 1 && is(r.forms[0], 'Microwave', 'n1j1q7'), shownTea + ' | ' + shownFilter + ' | ' + show(r));
  yield* K.wipe();

  // ================= the machete on a cocoa pod plays Cam's cutting sound =================
  yield* K.place('cp:cocoa_pod_block');
  { const c = cont(cook); c.clearAll(); c.setItem(0, new ItemStack('cp:machete', 1)); cook.selectedSlotIndex = 0; [guest, breaker].forEach((p, i) => K.park(p, i + 1)); K.home(cook); yield 6;
    cook.lookAtBlock(T); yield 6; K.sounds.length = 0;
    let res; try { res = cook.useItemInSlotOnBlock(0, T, Direction.South); } catch (e) { res = 'THREW ' + e; }
    yield 12;
    verdict('cocoa pod cut with the machete: a cut pod pops out with the knife sound',
      K.sounds.some(s => s.id === 'cp.knife_cut' && s.at === 'world') && fallen(cook) === '1x cp:cocoa_pod_cut, 1x cp:machete', j({ res, sounds: K.sounds, fallen: fallen(cook) })); }
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
