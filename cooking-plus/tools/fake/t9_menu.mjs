// STAND-IN FOR THE GAME (not the game): the CALLERS of the movement code, through the mod's own menus -
// STOP (stopRun), a late START (startRun), a tap on the Fridge (tapMachine: its door swings), coal (hurry).
import { sim, world, system, step, setBlock, getRaw, setLoaded, Player, ui, OW, clock, pic, blk, brief, tap, pockets, HOTDOG } from './kit.mjs';
const { __t } = await import('./sut/main.mjs');
import { BlockPermutation } from './server.mjs';
let badAsk = [];                     // a picture outside 0..15 asked from the game (the stand-in throws; the real game may give "some other" picture)
const ws = BlockPermutation.prototype.withState;
BlockPermutation.prototype.withState = function (n, v) { if (n === 'cp:anim' && !(Number.isInteger(v) && v >= 0 && v <= 15)) badAsk.push(v); return ws.call(this, n, v); };
const T = { x: 8, y: 200, z: 6 }, W = { dim: OW, x: 8, y: 200, z: 6 }, KEY = __t.stateKey(W);
const cook = new Player('Cook', OW, { x: 8, y: 200, z: 8 });
let bad = 0; const ok = (name, good, detail) => { if (!good) bad++; console.log((good ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };
const jobNow = () => { try { return JSON.parse(sim.props.get(KEY)).job || null; } catch (e) { return null; } };
const fresh = (kind) => { sim.props.clear(); __t.movingSet().clear(); __t.animating.clear(); ui.queues.clear(); clock.skew = 0; setBlock(OW, T, kind); };
await step(25);

// 1. STOP in the Microwave's menu, pressed at 15 different places of a round: at rest with the next tick
let wrong = [], slow = 0;
for (let at = 40; at < 55; at++) {
  fresh('cp:microwave'); pockets(cook, HOTDOG); await step(8);
  tap(cook, T, OW, [3]); await step(at);
  const had = !!jobNow();
  tap(cook, T, OW, [5]);                                   // STOP is button 5 of the Microwave's screen
  let gone = -1, rest = -1; const list = [];
  for (let i = 0; i < 40; i++) { await step(1); list.push(pic(T)); if (gone < 0 && !jobNow()) gone = i; if (gone >= 0 && rest < 0 && pic(T) === 0) rest = i; }
  const moved = list.slice(rest).some((v) => v !== 0);
  if (!had || gone < 0 || rest < 0 || rest - gone > 1 || moved || __t.animating.size || __t.movingSet().size) wrong.push({ at, had, gone, rest, list: brief(list) });
  slow = Math.max(slow, rest - gone);
}
ok('STOP in the menu: the plate is at rest with the next tick, wherever in its round it was', wrong.length === 0, '15 places of a round; slowest: ' + slow + ' tick(s) after the press; wrong: ' + JSON.stringify(wrong.slice(0, 2)));

// 2. START pressed 70..89 ticks after the tap (the 3 rounds of the tap are long over): the plate turns at once
wrong = [];
for (let wait = 70; wait < 90; wait++) {
  fresh('cp:microwave'); pockets(cook, HOTDOG); await step(8);
  tap(cook, T, OW, [{ i: 3, wait }]);
  let started = -1, moving = -1;
  for (let i = 0; i < 130; i++) { await step(1); if (started < 0 && jobNow()) started = i; if (started >= 0 && moving < 0 && pic(T) !== 0) moving = i; }
  if (started < 0 || moving < 0 || moving - started > 1) wrong.push({ wait, started, moving });
  __t.stopAnimation(blk(T)); await step(3);
}
ok('START pressed long after the tap: the plate turns with that very tick (it does not wait for the next look around)', wrong.length === 0, '20 delays; wrong: ' + wrong.length + ' ' + JSON.stringify(wrong.slice(0, 3)));

// 3. a tap on the Fridge (through tapMachine): the door swings - open, held, shut - never a jump
fresh('cp:fridge'); await step(8);
tap(cook, T, OW, []);
const door = [pic(T)]; for (let i = 0; i < 110; i++) { await step(1); door.push(pic(T)); }
const jump = Math.max(...door.slice(1).map((v, i) => Math.abs(v - door[i])));
const open = door.filter((v) => v === 15).length, shown = door.filter((v) => v !== 0).length;
ok('a tap on the Fridge: its door opens (1..15), stays open and shuts (14..0) - no jump of more than one picture; 5 rounds = 74 pictures, 46 of them wide open', jump === 1 && open === 46 && shown === 74 && door[door.length - 1] === 0 && __t.animating.size === 0 && __t.movingSet().size === 0,
  brief(door) + ' | biggest jump ' + jump + ', wide open for ' + open + ' ticks, ' + shown + ' pictures in all');

// 4. coal under a brewing tea: the part that is brewed stays brewed (the run does not start over), the rest goes faster
wrong = []; let tries = 0;
for (const h of [1, 3]) for (const c of [20, 40, 61, 83]) {
  fresh('cp:teapot'); __t.saveState(W, { m: 'cp:teapot', w: 4, h }); pockets(cook, [['minecraft:sugar', 5], ['minecraft:coal', 5]]); await step(8);
  tap(cook, T, OW, [3]); await step(c);
  const before = jobNow(); tap(cook, T, OW, [10]);
  let after = null, done0 = 0, done1 = 0;
  for (let i = 0; i < 6 && !after; i++) { await step(1); const j = jobNow(); if (j && before && (j.t0 !== before.t0 || j.ms !== before.ms)) { after = j; done0 = (Date.now() - before.t0) / before.ms; done1 = (Date.now() - j.t0) / j.ms; } }
  tries++;
  if (!before || !after || !(after.ms < before.ms) || Math.abs(done0 - done1) > 0.02) wrong.push({ heat: h, coalAt: c, before: before && [before.t0 - clock.base, before.ms], after: after && [after.t0 - clock.base, after.ms], done0: +done0.toFixed(3), done1: +done1.toFixed(3) });
  __t.stopAnimation(blk(T)); await step(3);
}
ok('coal under a brewing tea: as much of the tea is done after the press as before it, and the rest takes the shorter time', wrong.length === 0, tries + ' brews; wrong: ' + JSON.stringify(wrong.slice(0, 2)));
// 5. a second tap makes the movement longer (the Fridge's door stays open longer, a Toaster plays on for the rounds of a tap)
const again = [];
for (const [kind, at, least] of [['cp:fridge', 40, 110], ['cp:toaster', 20, 64]]) {
  fresh(kind); await step(8);
  tap(cook, T, OW, []); let shownN = 0;
  for (let i = 0; i < 200; i++) { await step(1); if (i === at) tap(cook, T, OW, []); if (pic(T) !== 0) shownN++; }
  again.push({ kind, secondTapAt: at, picturesShown: shownN, atLeast: least, good: shownN >= least && pic(T) === 0 && __t.animating.size === 0 });
}
ok('a second tap makes the movement longer: the time of a whole tap counts again from the second tap', again.every((a) => a.good), JSON.stringify(again));
// 6. how long a tap moves a machine: the rounds of its table, 15 ticks each (numbers typed in by hand: 15 x rounds - 1 pictures)
const WANT = { 'cp:toaster': 44, 'cp:microwave': 44, 'cp:oven': 59, 'cp:teapot': 74, 'cp:blender': 74 }, taps = [];
for (const kind of Object.keys(WANT)) {
  fresh(kind); await step(8);
  tap(cook, T, OW, []); let got = 0; for (let i = 0; i < 130; i++) { await step(1); if (pic(T) !== 0) got++; }
  taps.push({ kind, pictures: got, want: WANT[kind], good: got === WANT[kind] && pic(T) === 0 && __t.animating.size === 0 });
}
ok('a tap moves a machine for the rounds in its table (3: Toaster, Microwave; 4: Oven; 5: Teapot, Blender), 15 ticks a round', taps.every((t) => t.good), JSON.stringify(taps));
ok('no picture outside 0..15 was ever asked for', badAsk.length === 0, 'asked: ' + JSON.stringify(badAsk.slice(0, 5)));
console.log('uncaught:', JSON.stringify(sim.log), '| RESULT bad=' + bad);
