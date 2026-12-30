// Play test: how the machine BLOCKS move (not the menus). Run on a real Bedrock Dedicated Server by:
//   run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/block_motion.js
// verdicts: 25
// A machine block moves by showing one model after another: its block state "cp:anim" picks the model
// (0 = at rest, 1..15 = one round of the movement, one picture every tick). The tester reads that state
// every tick and compares the whole list with what is meant:
//   - all six moving machines know all 16 pictures;
//   - a tap: Microwave, Toaster, Oven, Teapot and Blender play 1..15 round after round, for as long as
//     the 5 pictures of v0.20.2 took, and end on 0; nothing is left out and nothing jumps;
//   - the Fridge door opens once (1..15), stays open, and is shut (14..1, 0) when the time is up; a tap
//     while it is on its way shut opens it again from where it is;
//   - a machine that stands on a picture although nothing moves it (a v0.20.2 world left it like that, or the
//     game was killed) goes back to rest by itself as soon as a player is near; one that cooks although it
//     stands still starts to move; far from every player nothing is touched;
//   - a cooking Microwave keeps turning for the whole 15 seconds, and STOP ends it at once;
//   - coal under a brewing Teapot: the steam goes on until the (now faster) tea is done, not shorter;
//   - a machine that cooks moves by the CLOCK, not by a count of ticks: when the game stood still while the
//     dish got done (the clock jumps ahead) the block comes to rest at once; when the clock is set back it
//     moves until the dish is really done; and it always ends at the end of a round - no jump back to rest;
//   - a piston pushes a machine that is moving: at its new place it goes back to rest (door shut, light off)
//     and works like any other;
//   - a command puts another kind of machine where one is moving: the new block is never shown the old one's
//     pictures.
// What this cannot show: how the pictures LOOK (no screen). cooking-plus/build/cpmodel.py draws them.
import { out, j, C, floor, spawn, menuKit, start, sendEvent, world, system, GameMode, st, clearDrops } from './lib.js';
import { BlockPermutation } from '@minecraft/server';
const T = { x: C.x, y: C.y, z: 6 };
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };

// the block's picture number, read once every tick
function watch(dim) {
  const list = [];
  const h = system.runInterval(() => { try { list.push(dim.getBlock(T).permutation.getState('cp:anim')); } catch (e) { list.push('?'); } }, 1);
  return { list, stop: () => { system.clearRun(h); return list; } };
}
// what stands at another place, every tick: the picture number of a machine, else the block's name
function watchAt(dim, at) {
  const list = [];
  const h = system.runInterval(() => { try { const b = dim.getBlock(at); const v = b.permutation.getState('cp:anim'); list.push(v === undefined ? b.typeId.replace('minecraft:', '') : v); } catch (e) { list.push('?'); } }, 1);
  return { list, stop: () => { system.clearRun(h); return list; } };
}
// the same, with the (real) time of the first and of the last tick on which the block was not at rest
function watchClock(dim) {
  const w = watch(dim); let first = 0, last = 0;
  const h = system.runInterval(() => { try { if (dim.getBlock(T).permutation.getState('cp:anim') !== 0) { if (!first) first = Date.now(); last = Date.now(); } } catch (e) { } }, 1);
  return { stop: () => { system.clearRun(h); return { list: w.stop(), first, last }; } };
}
// "0x12 1..15 1..15 1..14 0x40": runs of the same number and of numbers counting up or down by one
function brief(list) {
  const parts = []; let i = 0;
  while (i < list.length) {
    let n = 1; while (i + n < list.length && list[i + n] === list[i]) n++;
    if (n > 1) { parts.push(list[i] + 'x' + n); i += n; continue; }
    let d = 0, m = 1;
    if (i + 1 < list.length && Math.abs(list[i + 1] - list[i]) === 1) { d = list[i + 1] - list[i]; while (i + m < list.length && list[i + m] - list[i + m - 1] === d && (i + m + 1 >= list.length || list[i + m + 1] !== list[i + m])) m++; }
    parts.push(m > 2 ? list[i] + '..' + list[i + m - 1] : String(list[i])); i += m > 2 ? m : 1;
  }
  return parts.join(' ');
}
// the part where the machine moves: from the first picture that is not 0 to the last one
function moving(list) { let a = list.findIndex(v => v !== 0), b = list.length - 1; while (b >= 0 && list[b] === 0) b--; return a < 0 ? [] : list.slice(a, b + 1); }
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const count = (from, to) => { const r = []; for (let v = from; from <= to ? v <= to : v >= to; v += from <= to ? 1 : -1) r.push(v); return r; };
const rounds = n => { let r = []; for (let i = 0; i < n - 1; i++) r = r.concat(count(1, 15)); return r.concat(count(1, 14)); };   // the very last picture of the last round is 0 already
const restAfter = list => { let n = 0; for (let i = list.length - 1; i >= 0 && list[i] === 0; i--) n++; return n; };
// the pictures a machine that stands on picture p with nothing moving it must show on its way to rest - never a jump:
// the Fridge door shuts from as far as it is open, the others play their round to its end (the last picture, 15, is rest already)
const wayToRest = (bid, p) => bid === 'cp:fridge' ? count(p - 1, 0) : (p >= 14 ? [0] : count(p + 1, 14).concat([0]));
// list = that picture for a while, then exactly that way, then rest: gives the tick it set off, or -1
function wentToRest(list, bid, p) {
  const go = list.findIndex(v => v !== p), way = wayToRest(bid, p);
  return go > 0 && same(list.slice(go, go + way.length), way) && list.slice(go + way.length).every(v => v === 0) ? go : -1;
}

function* run(dim) {
  floor(dim, C.x - 10, C.x + 10, 0, 16);
  yield 5;
  const cook = spawn(dim, 'Cook', GameMode.Survival);
  const K = menuKit(dim, T, [cook]);
  const { tap } = K;
  yield 20;
  const MACHINES = [['cp:microwave', 3], ['cp:toaster', 3], ['cp:oven', 4], ['cp:teapot', 5], ['cp:blender', 5], ['cp:fridge', 5]];
  // 40 blocks from the machine: the mod looks after the machines within 16 blocks of a player (see below)
  const FAR = { x: C.x + 40, y: C.y, z: 8 };
  dim.setBlockType({ x: FAR.x, y: FAR.y - 1, z: FAR.z }, 'minecraft:stone');
  function* away() { cook.teleport({ x: FAR.x + 0.5, y: FAR.y, z: FAR.z + 0.5 }); yield 5; }

  // ---- every machine knows every picture ----
  yield* away();
  for (const [bid] of MACHINES) {
    yield* K.wipe(); yield* K.place(bid);
    const got = [];
    for (let v = 0; v <= 15; v++) {
      try { dim.getBlock(T).setPermutation(BlockPermutation.resolve(bid, { 'cp:anim': v })); } catch (e) { got.push('ERR ' + e); continue; }
      yield 1;
      const b = dim.getBlock(T); got.push(b.typeId === bid ? b.permutation.getState('cp:anim') : b.typeId);
    }
    // (asking for a picture that does not exist: 1.26.71 does not refuse it when the permutation is made - shown for information)
    let over; try { over = 'resolve gives ' + BlockPermutation.resolve(bid, { 'cp:anim': 16 }).getState('cp:anim'); } catch (e) { over = 'refused'; }
    verdict(bid + ' has the pictures 0..15', same(got, count(0, 15)), j(got) + ' | picture 16: ' + over);
  }

  // ---- a tap: round after round, as long as before, nothing left out ----
  for (const [bid, n] of MACHINES.filter(m => m[0] !== 'cp:fridge')) {
    yield* K.wipe(); yield* K.place(bid); K.pockets(cook, []);
    const w = watch(dim);
    yield* tap(cook, []);
    yield 15 * n + 30;
    const list = w.stop(), mv = moving(list);
    verdict(bid + ': a tap plays ' + n + ' rounds of 15 pictures, one every tick (' + (15 * n) + ' ticks, as long as before), and ends at rest',
      same(mv, rounds(n)) && restAfter(list) >= 20, brief(list));
  }

  // ---- a second tap while a plain machine moves: longer, and still to the end of a round ----
  // (up to a first build of v0.20.3 the movement then ended wherever the count ran out: a toast that stood
  //  fully out dropped into the slot in one tick)
  { const again = [];
    for (const [bid, n, wait] of [['cp:toaster', 3, 4], ['cp:toaster', 3, 12], ['cp:blender', 5, 9], ['cp:oven', 4, 17]]) {
      yield* K.wipe(); yield* K.place(bid); K.pockets(cook, []);
      const w2 = watch(dim);
      yield* tap(cook, []);
      yield wait;
      const on = dim.getBlock(T).permutation.getState('cp:anim');      // the picture it is on when the second tap comes
      sendEvent('cptest:answer', { p: cook.name, reset: true, a: ['cancel'] });
      try { cook.startBuild(0); } catch (e) { out('startBuild threw ' + e); }
      yield 1; try { cook.stopBuild(); } catch (e) { }
      yield 15 * n + 40;
      const l2 = w2.stop(), m2 = moving(l2);
      const whole = m2.length > 0 && m2.every((v, i) => i === 0 ? v === 1 : v === m2[i - 1] % 15 + 1);
      again.push([bid, 'tapped again on picture ' + on, whole && on >= 1 && m2[m2.length - 1] === 14 && m2.length > 15 * n && restAfter(l2) >= 20, brief(l2)]);
    }
    verdict('a second tap while a plain machine moves: it goes on without a break, longer than one tap, and still ends at the end of a round (... 13, 14, rest)',
      again.every(a => a[2]), j(again)); }

  // ---- the Fridge door: open, wait, shut ----
  yield* K.wipe(); yield* K.place('cp:fridge'); K.pockets(cook, []);
  let w = watch(dim);
  yield* tap(cook, []);
  yield 110;
  let list = w.stop(), mv = moving(list);
  verdict('cp:fridge: a tap opens the door once (1..15), it stays open, and it is shut again 75 ticks after the tap (as long as before)',
    same(mv, count(1, 15).concat(new Array(45).fill(15), count(14, 1))) && restAfter(list) >= 20, brief(list));

  // a second tap while the door is on its way shut: it opens again from where it is
  yield* K.place('cp:fridge');
  w = watch(dim);
  yield* tap(cook, []);
  let waited = 0, sawOpen = false;
  while (waited++ < 120) { const v = dim.getBlock(T).permutation.getState('cp:anim'); if (v === 15) sawOpen = true; if (sawOpen && v <= 11) break; yield 0; }
  const at = dim.getBlock(T).permutation.getState('cp:anim');
  sendEvent('cptest:answer', { p: cook.name, reset: true, a: ['cancel'] });
  try { cook.startBuild(0); } catch (e) { out('startBuild threw ' + e); }
  yield 1; try { cook.stopBuild(); } catch (e) { }
  yield 130;
  list = w.stop(); mv = moving(list);
  const steps = mv.slice(1).map((v, i) => Math.abs(v - mv[i]));
  const low = Math.min(...mv.slice(20, mv.length - 20));
  verdict('cp:fridge: a tap while the door is closing opens it again from where it is - no jump - and it shuts when the new time is up',
    sawOpen && at <= 11 && at >= 1 && steps.every(s => s <= 1) && low >= 1 && low <= at && mv.filter(v => v === 15).length > 60 && restAfter(list) >= 20 && mv[mv.length - 1] === 1,
    'tapped again at picture ' + at + '; ' + brief(list));

  // ---- a machine that stands on a picture although nothing moves it ----
  // (A v0.20.2 world left it like that - that version had no way back - or the game was killed in the middle of
  //  a movement. Nothing is written down for it. The mod looks at the machines around every player once a second.)
  yield* away();
  yield* K.wipe(); yield* K.place('cp:teapot');
  dim.getBlock(T).setPermutation(BlockPermutation.resolve('cp:teapot', { 'cp:anim': 3 }));
  yield 50;
  const before = dim.getBlock(T).permutation.getState('cp:anim');      // nobody within 16 blocks: it is left alone
  w = watch(dim);
  K.home(cook);                                                        // somebody comes near
  yield 50;
  const alone = w.stop(), go0 = wentToRest(alone, 'cp:teapot', 3);
  w = watch(dim);
  yield* tap(cook, []);
  yield 110;
  list = w.stop();
  verdict('a machine left on picture 3 (by an older version, or by a kill of the game) comes to rest by itself within two seconds of a player coming near - it plays its round to the end (4, 5 ... 14, rest), no jump - and a tap then moves it as always',
    before === 3 && go0 > 0 && go0 <= 28 && restAfter(alone) >= 5
    && same(moving(list), rounds(5)) && list[0] === 0 && restAfter(list) >= 20,
    'with nobody near, 50 ticks later: ' + before + '; a player comes near: ' + brief(alone) + '; tapped: ' + brief(list));

  yield* K.wipe(); yield* K.place('cp:microwave'); K.pockets(cook, []);
  let wc = watchClock(dim);
  const made = Date.now();                                             // a dish that cooks for 6 s - and no chain of steps, nothing written down
  yield* K.setMachine('cp:microwave', { job: { out: 'cp:hot_dog', n: 1, name: 'Hot Dog', took: [['cp:bread_loaf', 1], ['minecraft:porkchop', 1], ['cp:ketchup', 1]], t0: made, ms: 6000, by: cook.id, tier: 1 } });
  yield 175;
  let got = wc.stop(); list = got.list; mv = moving(list);
  let cyc = mv.every((v, i) => i === 0 || v === mv[i - 1] % 15 + 1);
  verdict('a Microwave that cooks but stands still (no chain of steps, nothing written down - as after a kill of the game): with a player near, the plate turns again within a second and stops when the dish is done',
    cyc && mv[0] === 1 && mv.length >= 80 && got.first - made <= 1400 && mv[mv.length - 1] >= 14 && got.last - (made + 6000) >= -150 && got.last - (made + 6000) <= 900 && restAfter(list) >= 20,
    'it turned again ' + (got.first - made) + ' ms after the dish was put in, for ' + mv.length + ' ticks, and stopped ' + (got.last - (made + 6000)) + ' ms after the dish was done; ' + brief(list));

  // ---- a cooking Microwave turns for the whole 15 seconds; STOP ends it at once ----
  const hotDog = [['cp:bread_loaf', 1], ['minecraft:porkchop', 1], ['cp:ketchup', 1]];
  yield* K.wipe(); yield* K.place('cp:microwave'); K.pockets(cook, hotDog);
  wc = watchClock(dim);
  let r = yield* tap(cook, [3]);                       // START, then the menu is closed
  let m = yield* K.machine();
  let ends = m && m.job ? m.job.t0 + m.job.ms : 0;
  yield 335;
  got = wc.stop(); list = got.list; mv = moving(list);
  cyc = mv.every((v, i) => i === 0 || v === mv[i - 1] % 15 + 1);
  verdict('a cooking Microwave turns without a break for the whole 15 seconds and comes to rest when the dish is done, at the end of a round',
    r.n === 2 && cyc && mv[0] === 1 && mv.length >= 285 && mv.length <= 335 && mv[mv.length - 1] >= 14 && got.last - ends >= -150 && got.last - ends <= 900
    && restAfter(list) >= 10 && !!m && !!m.job && m.job.out === 'cp:hot_dog',
    mv.length + ' ticks of movement; it stopped ' + (got.last - ends) + ' ms after the dish was done; ' + brief(list) + ' saved=' + j(m));

  // a tap on the Microwave while it cooks (a look at its clock): the plate goes on turning until the dish is done
  yield* K.wipe(); yield* K.place('cp:microwave'); K.pockets(cook, hotDog);
  wc = watchClock(dim);
  r = yield* tap(cook, [3]);                           // START, then the menu is closed
  m = yield* K.machine();
  ends = m && m.job ? m.job.t0 + m.job.ms : 0;
  yield 80;
  const look = yield* tap(cook, []);                   // five seconds in: the menu is opened and closed again
  yield 240;
  got = wc.stop(); list = got.list; mv = moving(list);
  cyc = mv.every((v, i) => i === 0 || v === mv[i - 1] % 15 + 1);
  verdict('a look at the Microwave\'s menu while it cooks does not cut the movement short: the plate turns without a break until the dish is done',
    r.n === 2 && look.n === 1 && cyc && mv[0] === 1 && mv.length >= 285 && mv.length <= 335 && mv[mv.length - 1] >= 14 && got.last - ends >= -150 && got.last - ends <= 900 && restAfter(list) >= 10,
    mv.length + ' ticks of movement; it stopped ' + (got.last - ends) + ' ms after the dish was done; ' + brief(list));

  yield* K.wipe(); yield* K.place('cp:microwave'); K.pockets(cook, hotDog);
  w = watch(dim);
  const screens = []; const hS = system.runInterval(() => screens.push(K.forms.length), 1);     // how many screens have come up, tick by tick
  r = yield* tap(cook, [3, { i: 5, wait: 60 }]);       // START, three seconds later STOP
  yield 60;
  system.clearRun(hS);
  list = w.stop(); mv = moving(list);
  cyc = mv.every((v, i) => i === 0 || v === mv[i - 1] % 15 + 1);
  m = yield* K.machine();
  const lastMove = list.length - 1 - restAfter(list);
  let pressed = -1; for (let i = 1; i < screens.length; i++) if (screens[i] === 3 && screens[i - 1] === 2) pressed = i;       // the screen after STOP comes up
  verdict('STOP ends the movement at once: the plate stands still (picture 0) within three ticks of the press and stays there',
    r.n === 3 && cyc && mv.length >= 55 && pressed > 0 && lastMove - pressed >= -3 && lastMove - pressed <= 3 && restAfter(list) >= 40 && (!m || !m.job),
    mv.length + ' ticks of movement; the last moving picture came ' + (lastMove - pressed) + ' ticks after the screen that follows STOP; ' + brief(list) + ' saved=' + j(m));

  // ---- coal under a brewing Teapot: the tea is done sooner, and the steam stops WITH the tea ----
  // (LOW fire brews 9 s; with coal right after BREW the rest goes at MED speed: done about 6 s after BREW)
  yield* K.wipe(); yield* K.place('cp:teapot'); yield* K.setMachine('cp:teapot', { w: 4, h: 3 }); K.pockets(cook, [['minecraft:sugar', 1], ['minecraft:coal', 1]]);
  wc = watchClock(dim);
  r = yield* tap(cook, [3, 10]);                       // BREW, then coal on the same screen
  m = yield* K.machine();
  ends = m && m.job ? m.job.t0 + m.job.ms : 0;
  yield 190;
  got = wc.stop(); list = got.list; mv = moving(list);
  cyc = mv.every((v, i) => i === 0 || v === mv[i - 1] % 15 + 1);
  verdict('coal under a brewing Teapot: the steam goes on until the faster tea is done (about 6 s after BREW) and then comes to rest, at the end of a round',
    r.n === 3 && !!m && !!m.job && m.job.tier === 2 && m.job.ms === 6000 && cyc && mv[0] === 1 && mv.length >= 105 && mv.length <= 150 && mv[mv.length - 1] >= 14
    && got.last - ends >= -150 && got.last - ends <= 900 && restAfter(list) >= 20,
    mv.length + ' ticks of movement; it stopped ' + (got.last - ends) + ' ms after the tea was done; ' + brief(list) + ' saved=' + j(m));

  // ---- the game stood still while the dish got done (the app in the background): the clock is 20 s further on ----
  yield* K.wipe(); yield* K.place('cp:microwave'); K.pockets(cook, hotDog);
  wc = watchClock(dim);
  r = yield* tap(cook, [3]);                           // START: 15 s by the clock, 300 ticks planned
  yield 40;
  const jumpAt = Date.now();
  yield* K.clock(20000);                               // the mod's clock jumps 20 s ahead: the dish is done
  yield 60;
  got = wc.stop(); list = got.list; mv = moving(list);
  cyc = mv.every((v, i) => i === 0 || v === mv[i - 1] % 15 + 1);
  const took = yield* tap(cook, [4]);                  // the Hot Dog is there to take
  const emptied = yield* K.machine();
  yield* K.clock(0);
  yield 70;
  verdict('the game stood still while the Microwave cooked (its clock is 20 s further on): the plate finishes its round and stands still - it does not turn on for the planned 300 ticks',
    r.n === 2 && cyc && mv.length >= 40 && mv.length <= 110 && mv[mv.length - 1] >= 14 && got.last - jumpAt >= 0 && got.last - jumpAt <= 1100 && restAfter(list) >= 20
    && took.n === 2 && (!emptied || !emptied.job),
    mv.length + ' ticks of movement; it stopped ' + (got.last - jumpAt) + ' ms after the clock jumped; ' + brief(list) + ' | then the dish was taken: saved=' + j(emptied));

  // ---- the device clock is set back while a tea brews: the steam goes on until the tea is REALLY done ----
  // (HI fire: 3 s. One second in, the clock is set back 10 minutes; the mod then counts the tea's 3 s from the
  //  moment it next looks at the machine, so the tea is done later than planned - and the block must follow.)
  const BACK = -600000;
  yield* K.wipe(); yield* K.place('cp:teapot'); yield* K.setMachine('cp:teapot', { w: 4, h: 9 }); K.pockets(cook, [['minecraft:sugar', 1]]);
  wc = watchClock(dim);
  r = yield* tap(cook, [3]);                           // BREW on HI: 3 s, 60 ticks planned
  yield 12;
  yield* K.clock(BACK);
  yield 230;                                           // (at most: 3 s until its bell looks, then 3 s more, then a round)
  got = wc.stop(); list = got.list; mv = moving(list);
  cyc = mv.every((v, i) => i === 0 || v === mv[i - 1] % 15 + 1);
  m = yield* K.machine();
  const realEnd = m && m.job ? m.job.t0 + m.job.ms - BACK : 0;        // the saved times are on the mod's clock, which is 10 minutes behind
  yield* K.clock(0);
  verdict('the device clock is set back 10 minutes while a tea brews: the steam goes on until the tea is really done - not shorter, and not for 10 minutes',
    r.n === 2 && cyc && mv.length >= 70 && mv.length <= 215 && mv[mv.length - 1] >= 14 && !!m && !!m.job && got.last - realEnd >= -150 && got.last - realEnd <= 900 && restAfter(list) >= 15,
    mv.length + ' ticks of movement (60 were planned); it stopped ' + (got.last - realEnd) + ' ms after the tea was done; ' + brief(list) + ' saved=' + j(m));

  // ---- a piston pushes a machine while it moves: at its new place it comes to rest, and works ----
  // (The block arrives next door on the picture it was on. Nothing tells a script where it went.)
  const T2 = { x: T.x + 1, y: T.y, z: T.z }, K2 = menuKit(dim, T2, [cook]);
  function* push() {                                   // a piston west of the machine, looking east, and a redstone block behind it
    const P = { x: T.x - 1, y: T.y, z: T.z };
    dim.setBlockType(P, 'minecraft:piston'); const b = dim.getBlock(P); b.setPermutation(b.permutation.withState('facing_direction', 4));
    yield 2; dim.setBlockType({ x: T.x - 2, y: T.y, z: T.z }, 'minecraft:redstone_block');
  }
  yield* K.wipe(); yield* K.place('cp:fridge'); K.pockets(cook, []);
  yield* tap(cook, []);                                // the door swings open (and would stay open for about 3 s)
  let atPush = st(dim, T);
  let w2 = watchAt(dim, T2);
  yield* push();
  yield 30;
  let soon = st(dim, T2), list2 = w2.stop();
  const open2 = list2.filter(v => typeof v === 'number' && v !== 0).length;
  const shut2 = wentToRest(list2.filter(v => typeof v === 'number'), 'cp:fridge', 15);      // (the ticks it stood open there before it began to shut)
  w2 = watchAt(dim, T2);
  r = yield* K2.tap(cook, []);                         // tapped at its new place: the door opens and shuts as always
  yield 100;
  let again = w2.stop();
  verdict('a piston pushes a Fridge whose door is open: at its new place the door shuts within a second - picture by picture (14, 13 ... 1, rest), no jump - and a tap there opens and shuts it as always',
    atPush === 'cp:fridge{"cp:anim":15}' && soon === 'cp:fridge{"cp:anim":0}' && shut2 > 0 && shut2 <= 6 && open2 <= 20 && r.n === 1
    && same(moving(again), count(1, 15).concat(Array(45).fill(15), count(14, 1))) && st(dim, T2) === 'cp:fridge{"cp:anim":0}' && !st(dim, T).startsWith('cp:'),
    'before the push: ' + atPush + '; at the new place: ' + brief(list2) + '; tapped there: ' + r.n + ' screen, ' + brief(again) + '; old place now: ' + st(dim, T));
  K.clearArea(); clearDrops(dim); yield 3;

  yield* K.wipe(); yield* K.place('cp:microwave'); K.pockets(cook, hotDog);
  r = yield* tap(cook, [3]);                           // START: the plate turns, the light is on
  yield 10;
  atPush = st(dim, T);
  w2 = watchAt(dim, T2);
  yield* push();
  yield 40;
  soon = st(dim, T2); list2 = w2.stop();
  const lit = list2.filter(v => typeof v === 'number' && v !== 0).length;
  const nums2 = list2.filter(v => typeof v === 'number'), on2 = nums2[0];                  // the picture it arrived on
  const end2 = wentToRest(nums2, 'cp:microwave', on2);     // (arrived on 14 or 15: the way to rest is the one step to 0)
  yield 120;                                           // (the sweep hands back what was in it, at the old place)
  const n2 = yield* K.machine();
  verdict('a piston pushes a cooking Microwave: at its new place the plate turns on to the end of its round (no jump) and then stands still with the light off, within a second (what was in it drops where it stood)',
    r.n === 2 && /^cp:microwave\{"cp:anim":([1-9]|1[0-5])\}$/.test(atPush) && soon === 'cp:microwave{"cp:anim":0}' && end2 > 0 && end2 <= 6 && lit <= 20 && st(dim, T2) === 'cp:microwave{"cp:anim":0}'
    && !st(dim, T).startsWith('cp:') && n2 === undefined,
    'before the push: ' + atPush + '; at the new place: ' + brief(list2) + '; 8 s later: ' + st(dim, T2) + ', saved for the old place: ' + j(n2 === undefined ? 'nothing' : n2));
  K.clearArea(); clearDrops(dim); yield 3;

  // ---- a command puts ANOTHER kind of machine where one is moving ----
  // (/setblock, /fill or /clone by an operator; no event tells a script. The movement belongs to the machine it
  //  started on: the new block must never be shown that machine's pictures - a Toaster does not swing like a door.)
  yield* K.wipe(); yield* K.place('cp:fridge'); K.pockets(cook, []);
  yield* tap(cook, []);                                // the door swings open and stands open
  const doorWas = st(dim, T);
  dim.setBlockType(T, 'cp:toaster');                   // a Toaster, at rest
  w = watch(dim);
  yield 60;
  const toast = w.stop();
  // a cooking Microwave becomes an Oven that stands on the picture the Microwave was on
  yield* K.wipe(); yield* K.place('cp:microwave'); K.pockets(cook, hotDog);
  r = yield* tap(cook, [3]);                           // START
  yield 10;
  const mwOn = dim.getBlock(T).permutation.getState('cp:anim'), ovenOn = mwOn >= 14 ? 5 : mwOn;      // (from 14 or 15 the way to rest is one step: take a picture that shows more)
  dim.getBlock(T).setPermutation(BlockPermutation.resolve('cp:oven', { 'cp:anim': ovenOn }));
  w = watch(dim);
  yield 70;
  const oven = w.stop(), goOven = wentToRest(oven, 'cp:oven', ovenOn);
  yield 110;                                           // (the sweep hands back what the Microwave held)
  const left3 = yield* K.machine();
  verdict('a command puts another kind of machine where one is moving: a Toaster set where a Fridge door stands open stays at rest - it is never shown the door\'s pictures - and an Oven set on the picture of a cooking Microwave plays its round to the end within a second and rests; it does not go on turning as if the dish were its own',
    doorWas === 'cp:fridge{"cp:anim":15}' && toast.length >= 55 && toast.every(v => v === 0) && r.n === 2 && mwOn >= 1 && mwOn <= 15
    && goOven > 0 && goOven <= 22 && st(dim, T) === 'cp:oven{"cp:anim":0}' && left3 === undefined,
    'the Fridge was on ' + doorWas + '; the Toaster set there showed: ' + brief(toast) + '; the Microwave was on picture ' + mwOn + ', the Oven set there on ' + ovenOn + ' showed: ' + brief(oven) + '; saved for the place afterwards: ' + j(left3 === undefined ? 'nothing' : left3));
  K.clearArea(); clearDrops(dim); yield 3;

  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
