// STAND-IN FOR THE GAME (not the game): coal under a brewing Teapot at every moment of the brew, once and twice; a tap
// during a run; STOP. Looked at: how far the end of the block's movement is from the end of the job.
import { sim, world, system, step, setBlock, getRaw, setLoaded, Player, ui, OW, clock, pic, blk, brief, tap, pockets } from './kit.mjs';
const { __t } = await import('./sut/main.mjs');
const T = { x: 8, y: 200, z: 6 }, W = { dim: OW, x: 8, y: 200, z: 6 }, KEY = __t.stateKey(W);
const cook = new Player('Cook', OW, { x: 8, y: 200, z: 8 });
const stock = () => pockets(cook, [['minecraft:sugar', 5], ['minecraft:coal', 5]]);
await step(25);
async function brew(h, coalAt, extraTapAt) {
  sim.props.clear(); __t.movingSet().clear(); __t.animating.clear();
  setBlock(OW, T, 'cp:teapot'); __t.saveState(W, { m: 'cp:teapot', w: 4, h }); stock();
  tap(cook, T, OW, [3]);                         // BREW (pressed 2 ticks after the screen opens)
  const t0 = sim.tick; let lastMove = -1, jobEnd = null, list = [];
  for (let i = 0; i < 420; i++) {
    await step(1);
    for (const c of coalAt) if (i === c) tap(cook, T, OW, [10]);        // coal (the tap also asks for 5 rounds)
    if (extraTapAt !== undefined && i === extraTapAt) tap(cook, T, OW, []);
    const v = pic(T); list.push(v); if (v !== 0) lastMove = sim.tick;
    try { const st = JSON.parse(sim.props.get(KEY)); if (st.job) jobEnd = (st.job.t0 + st.job.ms - clock.base) / 50; } catch (e) {}
  }
  return { diff: lastMove - jobEnd, jobTicks: Math.round(jobEnd - t0), left: __t.animating.size + __t.movingSet().size, end: pic(T) };
}
let worst = { early: 0, late: 0 }, n = 0, notRest = 0;
for (const h of [1, 3, 4, 6]) for (let c = 6; c < 190; c += 3) {
  const r = await brew(h, [c]); n++;
  if (r.left || r.end !== 0) notRest++;
  if (r.diff < worst.early) { worst.early = r.diff; worst.earlyCase = `heat ${h}, coal at tick ${c}: ${JSON.stringify(r)}`; }
  if (r.diff > worst.late) { worst.late = r.diff; worst.lateCase = `heat ${h}, coal at tick ${c}: ${JSON.stringify(r)}`; }
}
console.log(`one coal: ${n} brews; movement ends between ${worst.early} and +${worst.late} ticks from the end of the tea; not at rest afterwards: ${notRest}`);
console.log('   earliest:', worst.earlyCase); console.log('   latest:  ', worst.lateCase);
worst = { early: 0, late: 0 }; n = 0; notRest = 0;
for (const h of [1, 2, 3]) for (let c = 6; c < 150; c += 7) for (let d = 12; d < 100; d += 11) {
  const r = await brew(h, [c, c + d]); n++;
  if (r.left || r.end !== 0) notRest++;
  if (r.diff < worst.early) { worst.early = r.diff; worst.earlyCase = `heat ${h}, coal at ${c} and ${c + d}: ${JSON.stringify(r)}`; }
  if (r.diff > worst.late) { worst.late = r.diff; worst.lateCase = `heat ${h}, coal at ${c} and ${c + d}: ${JSON.stringify(r)}`; }
}
console.log(`two coals: ${n} brews; movement ends between ${worst.early} and +${worst.late} ticks from the end of the tea; not at rest afterwards: ${notRest}`);
console.log('   earliest:', worst.earlyCase); console.log('   latest:  ', worst.lateCase);
worst = { early: 0, late: 0 }; n = 0; notRest = 0;
for (const h of [1, 4, 9]) for (let c = 6; c < 200; c += 4) {
  const r = await brew(h, [], c); n++;
  if (r.left || r.end !== 0) notRest++;
  if (r.diff < worst.early) { worst.early = r.diff; worst.earlyCase = `heat ${h}, tap at ${c}: ${JSON.stringify(r)}`; }
  if (r.diff > worst.late) { worst.late = r.diff; worst.lateCase = `heat ${h}, tap at ${c}: ${JSON.stringify(r)}`; }
}
console.log(`a plain tap during the brew: ${n} brews; movement ends between ${worst.early} and +${worst.late} ticks from the end of the tea; not at rest afterwards: ${notRest}`);
console.log('   earliest:', worst.earlyCase); console.log('   latest:  ', worst.lateCase);
console.log('uncaught:', sim.log.slice(0, 3));
