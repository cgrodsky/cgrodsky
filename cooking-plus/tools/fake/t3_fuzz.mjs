// STAND-IN FOR THE GAME (not the game): random play on a few machines; after every episode everything is loaded and left
// alone for 40 s - then no machine may stand on a picture other than 0, no chain may run and nothing may be
// written down as moving. Pistons take part when the third argument is "piston"; a moved clock and the cap of 200 do not.
import { sim, world, system, step, setBlock, getRaw, setLoaded, Player, ui, OW, NE, clock, pic, blk, brief, tap, pockets } from './kit.mjs';
let seed = +(process.argv[2] || 1); const EPISODES = +(process.argv[3] || 60);
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
let inst = 0, __t, pushes = 0; const PISTON = process.argv[4] === 'piston';
async function boot() {      // a fresh copy of the script = the world opened (again): its timers and listeners are new
  sim.timers = [];
  for (const g of [world.beforeEvents, world.afterEvents]) for (const e of Object.values(g)) e._subs.length = 0;
  ({ __t } = await import('./sut/main.mjs?i=' + (inst++)));
}
await boot();
const PLACES = [{ d: OW, l: { x: 8, y: 200, z: 6 } }, { d: OW, l: { x: 9, y: 200, z: 6 } }, { d: OW, l: { x: 40, y: 200, z: 6 } }, { d: NE, l: { x: 8, y: 200, z: 6 } }];
const KINDS = ['cp:fridge', 'cp:microwave', 'cp:teapot', 'cp:toaster', 'cp:oven', 'cp:blender', 'cp:coffee'];
const MOVING = new Set(KINDS.slice(0, 6));
const cook = new Player('Cook', OW, { x: 8, y: 200, z: 8 });
const stock = () => pockets(cook, [['minecraft:sugar', 20], ['minecraft:coal', 20], ['cp:bread_loaf', 5], ['minecraft:porkchop', 5], ['cp:ketchup', 5], ['minecraft:water_bucket', 1], ['minecraft:redstone', 9]]);
const ANSW = { 'cp:teapot': [3, 9, 10, 0, 2], 'cp:microwave': [3, 5, 6, 0, 2], 'cp:fridge': [0, 2, 3, 4, 10], 'cp:coffee': [3, 4, 0], 'cp:toaster': [0, 1], 'cp:oven': [0, 1], 'cp:blender': [0, 5] };
let bad = 0;
const stat = { jobsSeen: 0, jobNoChain: 0, restNotZero: 0, chainAfterJob: 0, worst: { jobNoChain: 0, restNotZero: 0, chainAfterJob: 0 }, ex: {} };
const run = PLACES.map(() => ({ jobNoChain: 0, restNotZero: 0, chainAfterJob: 0, lastTap: -999, hadJob: false }));
const curHist = [];
sim.afterTick = () => {
  PLACES.forEach((p, i) => {
    const R = run[i], raw = getRaw(p.d, p.l), key = `${p.d}|${p.l.x},${p.l.y},${p.l.z}`;
    if (!loaded(p) || !MOVING.has(raw.typeId)) { R.jobNoChain = R.restNotZero = R.chainAfterJob = 0; return; }
    let job = null; try { const st = JSON.parse(sim.props.get('cpm:' + key)); if (st.m === raw.typeId && st.job && !st.job.fin && Date.now() < st.job.t0 + st.job.ms) job = st.job; } catch (e) {}
    const chain = __t.animating.has(key);
    if (job && !R.hadJob) stat.jobsSeen++;
    R.hadJob = !!job;
    R.jobNoChain = job && !chain ? R.jobNoChain + 1 : 0;
    R.restNotZero = !chain && raw.states['cp:anim'] !== 0 ? R.restNotZero + 1 : 0;
    R.chainAfterJob = chain && !job && sim.tick - R.lastTap > 80 ? R.chainAfterJob + 1 : 0;
    for (const what of ['jobNoChain', 'restNotZero', 'chainAfterJob']) if (R[what] > stat.worst[what]) { stat.worst[what] = R[what]; stat.ex[what] = `place ${i} ${raw.typeId} at tick ${sim.tick}: ` + curHist.slice(-8).join(' ; '); }
  });
};
const loaded = (p) => !!blk(p.l, p.d);
for (let ep = 0; ep < EPISODES; ep++) {
  const hist = curHist; curHist.length = 0;
  sim.blocks.clear();
  for (const p of PLACES) { setLoaded(p.d, p.l, true); setBlock(p.d, p.l, pick(KINDS)); }
  await step(3);
  const nOps = 5 + Math.floor(rnd() * 25);
  for (let i = 0; i < nOps; i++) {
    const p = pick(PLACES), r = rnd(), kind = getRaw(p.d, p.l).typeId;
    if (r < 0.5) {
      if (loaded(p) && KINDS.includes(kind)) {
        stock(); const n = Math.floor(rnd() * 4), ans = [];
        for (let k = 0; k < n; k++) { const a = pick(ANSW[kind]); ans.push(rnd() < 0.3 ? { i: a, wait: 1 + Math.floor(rnd() * 80) } : a); }
        tap(cook, p.l, p.d, ans); run[PLACES.indexOf(p)].lastTap = sim.tick + ans.reduce((n, a) => n + (a.wait || 2) + 2, 0); hist.push(`t${sim.tick} tap ${kind}@${PLACES.indexOf(p)} ${JSON.stringify(ans)}`);
      }
    } else if (r < 0.62) { setLoaded(p.d, p.l, false); hist.push(`t${sim.tick} unload@${PLACES.indexOf(p)}`); }
    else if (r < 0.76) { setLoaded(p.d, p.l, true); hist.push(`t${sim.tick} load@${PLACES.indexOf(p)}`); }
    else if (r < 0.84) {
      if (loaded(p) && kind !== 'minecraft:air') {           // a player breaks it; sometimes puts a new one there a little later
        setBlock(p.d, p.l, 'minecraft:air');
        world.afterEvents.playerBreakBlock.fire({ brokenBlockPermutation: { type: { id: kind } }, dimension: world.getDimension(p.d), block: blk(p.l, p.d), player: cook });
        hist.push(`t${sim.tick} break ${kind}@${PLACES.indexOf(p)}`);
        if (rnd() < 0.7) { await step(1 + Math.floor(rnd() * 30)); if (loaded(p)) { const k2 = pick(KINDS); setBlock(p.d, p.l, k2); world.afterEvents.playerPlaceBlock.fire({ dimension: world.getDimension(p.d), block: blk(p.l, p.d), player: cook }); hist.push(`t${sim.tick} place ${k2}@${PLACES.indexOf(p)}`); } }
      }
    } else if (r < 0.9) { if (loaded(p)) { const k2 = pick(KINDS); setBlock(p.d, p.l, k2, MOVING.has(k2) && MOVING.has(kind) ? { 'cp:anim': getRaw(p.d, p.l).states['cp:anim'] || 0 } : {}); hist.push(`t${sim.tick} command-swap ${kind}->${k2}@${PLACES.indexOf(p)}`); } }
    else if (r < 0.95) { await boot(); for (const R of run) R.jobNoChain = R.restNotZero = R.chainAfterJob = 0; hist.push(`t${sim.tick} WORLD CLOSED AND OPENED`); }   // (the three stretches count from the opening of the world: every opening starts the mod's once-a-second sweeps anew)
    else if (PISTON && loaded(p) && MOVING.has(kind)) {
      const to = { x: p.l.x + 100 + pushes++, y: p.l.y, z: p.l.z + 1 };   // (somewhere free; for the script only "next door" matters, so use a true neighbour)
      const nb = { x: p.l.x, y: p.l.y, z: p.l.z + 1 };
      if (getRaw(p.d, nb).typeId === 'minecraft:air') {
        const was = getRaw(p.d, p.l); setBlock(p.d, p.l, 'minecraft:moving_block'); setBlock(p.d, nb, 'minecraft:moving_block');
        await step(2); setBlock(p.d, p.l, 'minecraft:air'); sim.blocks.set(`${p.d}|${nb.x},${nb.y},${nb.z}`, was);
        hist.push(`t${sim.tick} piston pushed ${kind}@${PLACES.indexOf(p)} to z+1 (picture ${was.states['cp:anim']})`);
      }
    }
    await step(Math.floor(rnd() * rnd() * 120));
  }
  for (const p of PLACES) setLoaded(p.d, p.l, true);
  ui.queues.clear();
  await step(800);
  const left = [...sim.blocks.entries()].filter(([k, b]) => MOVING.has(b.typeId) && b.states['cp:anim'] !== 0).map(([k, b]) => `${b.typeId} at ${k} on picture ${b.states['cp:anim']}`);
  const saved = sim.props.get('cp:moving');
  if (left.length || __t.animating.size || __t.movingSet().size || saved !== undefined || sim.log.length) {
    bad++;
    if (bad <= 4) { console.log(`EPISODE ${ep} (seed arg ${process.argv[2] || 1}) NOT AT REST:`, left, 'animating', JSON.stringify([...__t.animating]), 'moving', JSON.stringify([...__t.movingSet()]), 'saved', saved, 'uncaught', sim.log.slice(0, 2)); console.log('   ' + hist.join('\n   ')); }
    sim.log.length = 0;
  }
  // forget this episode
  for (const id of [...sim.props.keys()]) sim.props.delete(id);
  __t.movingSet().clear(); __t.animating.clear(); sim.timers = sim.timers.filter((t) => t.every);
}
console.log(`seed ${process.argv[2] || 1}: ${EPISODES} episodes, ${bad} did not come to rest; jobs seen ${stat.jobsSeen}; longest stretch (ticks) of: a running job without movement ${stat.worst.jobNoChain}, a resting machine not on picture 0 ${stat.worst.restNotZero}, movement with no job and no tap in the last 4 s ${stat.worst.chainAfterJob}`);
for (const k in stat.ex) console.log('   worst ' + k + ': ' + stat.ex[k]);
