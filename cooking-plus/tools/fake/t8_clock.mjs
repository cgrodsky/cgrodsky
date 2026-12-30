// STAND-IN FOR THE GAME (not the game): R2 - a cooking machine moves from START until the dish is done, by the CLOCK,
// and then rests at the end of the round it is in (at most 14 ticks later). Tried with: every delay between the tap and
// START (so the dish is done at every place of a round), a game that stood still for 5 s (ticks stop, the clock runs on),
// a clock set back 4 s in the middle of a run, coal under a brewing tea.
import { sim, world, system, step, setBlock, getRaw, setLoaded, Player, ui, OW, clock, pic, blk, brief, tap, pockets, HOTDOG } from './kit.mjs';
const { __t } = await import('./sut/main.mjs');
const T = { x: 8, y: 200, z: 6 }, W = { dim: OW, x: 8, y: 200, z: 6 }, KEY = __t.stateKey(W), K = 'minecraft:overworld|8,200,6';
const cook = new Player('Cook', OW, { x: 8, y: 200, z: 8 });
let bad = 0; const ok = (name, good, detail) => { if (!good) bad++; console.log((good ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };
await step(25);
async function run(kind, setup, wait, ticks, events) {
  sim.props.clear(); __t.movingSet().clear(); __t.animating.clear(); ui.queues.clear(); clock.skew = 0;
  setBlock(OW, T, kind); setup();
  await step(8);                                   // (a second tap inside 300 ms counts as the same click)
  tap(cook, T, OW, [{ i: 3, wait }]);              // START / BREW, pressed <wait> ticks after the screen opens
  const rows = [];
  for (let i = 0; i < ticks; i++) {
    if (events && events[i]) events[i]();
    await step(1);
    let job = null; try { const st = JSON.parse(sim.props.get(KEY)); if (st.job && !st.job.fin) job = st.job; } catch (e) {}
    rows.push({ p: pic(T), cooking: !!job && Date.now() >= job.t0 && Date.now() - job.t0 < job.ms });
  }
  const first = rows.findIndex((r) => r.cooking); let lastCook = -1, lastMove = -1;
  rows.forEach((r, i) => { if (r.cooking) lastCook = i; if (r.p !== 0) lastMove = i; });
  const still = rows.slice(first, lastCook + 1).filter((r) => r.p === 0).length;      // ticks it stood still although it cooked
  const res = { cooked: first < 0 ? 0 : lastCook - first + 1, still, after: lastMove - lastCook, lastPic: lastMove < 0 ? null : rows[lastMove].p,
    rest: pic(T) === 0 && __t.animating.size === 0 && __t.movingSet().size === 0 };
  clock.skew = 0;
  return res;
}
const fine = (r) => r.cooked > 0 && r.still === 0 && r.after >= 0 && r.after <= 13 && (r.lastPic === 14 || r.lastPic === 15) && r.rest;   // (13 = pictures 2..14: the rest of a round; a whole round more would be 14)
const hot = () => pockets(cook, HOTDOG), tea = (h) => () => { __t.saveState(W, { m: 'cp:teapot', w: 4, h }); pockets(cook, [['minecraft:sugar', 5], ['minecraft:coal', 5]]); };

// 1. a Microwave, nothing special, START pressed 2..16 ticks after the tap (the dish is done at every place of a round)
let wrong = [], afters = [];
for (let wait = 2; wait <= 16; wait++) { const r = await run('cp:microwave', hot, wait, 380); afters.push(r.after); if (!fine(r) || r.cooked !== 300) wrong.push({ wait, ...r }); }
ok('a Microwave turns from START until the dish is done (300 ticks) and then only finishes the round it is in - never a whole round more', wrong.length === 0 && Math.min(...afters) === 0 && Math.max(...afters) === 13,
  'ticks of movement after the dish was done, per START delay 2..16: ' + afters.join(' ') + ' | wrong: ' + JSON.stringify(wrong.slice(0, 2)));

// 2. the game stood still for 5 s in the middle (ticks stop, the clock runs on): the dish is done 100 ticks sooner than planned
let r = await run('cp:microwave', hot, 2, 380, { 100: () => { clock.skew += 5000; } });
ok('the game stood still for 5 s during a run: the plate stops with the dish, not with the ticks that were planned', fine(r) && r.cooked < 210, JSON.stringify(r));

// 3. the clock is set back 4 s in the middle: the dish takes 80 ticks longer than planned - the plate turns on without a stop
r = await run('cp:microwave', hot, 2, 460, { 100: () => { clock.skew -= 4000; } });
ok('the clock was set back 4 s during a run: the plate turns on until the dish is done, without standing still in between', fine(r) && r.cooked > 370, JSON.stringify(r));

// 4. coal under a brewing tea (the rest of it goes faster): the Teapot stops with the tea
wrong = []; let n = 0;
for (const h of [1, 3]) for (const c of [20, 40, 61, 83]) {
  r = await run('cp:teapot', tea(h), 2, 420, { [c]: () => tap(cook, T, OW, [10]) }); n++;
  if (!fine(r)) wrong.push({ heat: h, coalAt: c, ...r });
}
ok('coal under a brewing tea: the Teapot moves until the tea is done and then rests at the end of its round', wrong.length === 0, n + ' brews; wrong: ' + JSON.stringify(wrong.slice(0, 3)));
console.log('uncaught:', JSON.stringify(sim.log), '| RESULT bad=' + bad);
