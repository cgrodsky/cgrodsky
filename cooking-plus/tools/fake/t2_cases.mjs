// STAND-IN FOR THE GAME (not the game): interrupted movements, the clock, pistons, swapped blocks, the cap, two dimensions.
import { sim, world, system, step, setBlock, getRaw, setLoaded, Player, ui, OW, NE, clock, pic, blk, brief, watch, tap, pockets, HOTDOG } from './kit.mjs';
const { __t } = await import('./sut/main.mjs');
const T = { x: 8, y: 200, z: 6 };
const notes = () => 'animating=' + JSON.stringify([...__t.animating]) + ' moving=' + JSON.stringify([...__t.movingSet()]) + ' saved=' + sim.props.get('cp:moving');
const cook = new Player('Cook', OW, { x: 8, y: 200, z: 8 });
await step(25);

console.log('\n=== S1 unload while a Blender moves, load again');
setBlock(OW, T, 'cp:blender'); __t.animate(blk(T), 400);
await step(12); console.log('moving on', pic(T), notes());
setLoaded(OW, T, false); await step(30); console.log('away:', notes());
setLoaded(OW, T, true); const l1 = await watch(25, T); console.log('back:', brief(l1), notes());

console.log('\n=== S2 a cooking Microwave: START, unload after 3 s, back after 5 s more');
setBlock(OW, T, 'cp:microwave'); pockets(cook, HOTDOG);
tap(cook, T, OW, [3]); await step(10);
console.log('job:', sim.props.get(__t.stateKey({ dim: OW, x: T.x, y: T.y, z: T.z })), notes());
await step(50); setLoaded(OW, T, false); await step(100); console.log('away:', pic(T), notes());
setLoaded(OW, T, true);
let l2 = await watch(260, T);
const job = JSON.parse(sim.props.get(__t.stateKey({ dim: OW, x: T.x, y: T.y, z: T.z }))).job;
const endTick = (job.t0 + job.ms - clock.base) / 50;
let lastMove = -1; l2.forEach((v, i) => { if (v !== 0) lastMove = i; });
console.log('back:', brief(l2).slice(0, 200), '... | job ends at tick', endTick, '| last picture not 0 at tick', sim.tick - l2.length + 1 + lastMove, notes());

console.log('\n=== S3 the same, but the clock is set back one hour while the place is unloaded');
sim.props.clear(); __t.movingSet().clear(); 
setBlock(OW, T, 'cp:microwave'); pockets(cook, HOTDOG);
tap(cook, T, OW, [3]); await step(60);
setLoaded(OW, T, false); await step(40);
clock.skew = -3600000;                      // the device clock now runs an hour behind
setLoaded(OW, T, true); await step(25);
console.log('one second after it is loaded again:', notes());
console.log('   picture', pic(T), '| ticks the movement will still take:', [...__t.animating][0] && [...__t.animating][0][1], '= minutes:', ([...__t.animating][0] ? ([...__t.animating][0][1] / 1200).toFixed(1) : '-'));
// the player opens the menu (settle() starts the 15 s again from the new clock), waits, takes the hot dog
tap(cook, T, OW, []); await step(10);
console.log('   after a look at the menu, saved:', sim.props.get(__t.stateKey({ dim: OW, x: T.x, y: T.y, z: T.z })));
await step(320);
tap(cook, T, OW, [3]); await step(12);     // TAKE
console.log('   after TAKE: hot dogs in the pocket:', cook.container.count('cp:hot_dog'), '| saved:', sim.props.get(__t.stateKey({ dim: OW, x: T.x, y: T.y, z: T.z })), '| picture now', pic(T));
const l3 = await watch(600, T);
console.log('   the next 30 s after TAKE: pictures not 0:', l3.filter((v) => v !== 0).length, 'of 600 |', notes().slice(0, 120));
clock.skew = 0; __t.stopAnimation(blk(T)); await step(3);

console.log('\n=== S4 a piston pushes a cooking Microwave one block east (the fake moves the block as the game does: moving_block for 2 ticks, then the block with its state at the new place)');
sim.props.clear(); __t.movingSet().clear();
setBlock(OW, T, 'cp:microwave'); pockets(cook, HOTDOG);
tap(cook, T, OW, [3]); await step(40);
const T2 = { x: T.x + 1, y: T.y, z: T.z };
const was = getRaw(OW, T); setBlock(OW, T, 'minecraft:moving_block'); setBlock(OW, T2, 'minecraft:moving_block');
await step(2); setBlock(OW, T, 'minecraft:air'); sim.blocks.set(`${OW}|${T2.x},${T2.y},${T2.z}`, was);
await step(200);
console.log('10 s later: old place', pic(T), '| new place: picture', pic(T2), '|', notes());

console.log('\n=== S5 a command swaps a moving machine for another cp: block');
for (const [from, to, swing] of [['cp:microwave', 'cp:fridge', false], ['cp:fridge', 'cp:microwave', true], ['cp:blender', 'cp:coffee', false], ['cp:blender', 'cp:hot_plate', false], ['cp:blender', 'minecraft:stone', false]]) {
  sim.props.clear(); __t.movingSet().clear();
  setBlock(OW, T, from); __t.animate(blk(T), 5, swing); await step(20);
  setBlock(OW, T, to);
  const l5 = await watch(100, T);
  console.log(from, '->', to, ':', brief(l5).slice(0, 110), '|', notes(), '| uncaught', sim.log.length);
}

console.log('\n=== S6 more than 200 machines moving at once (the cap), then all of them unloaded');
sim.props.clear(); __t.movingSet().clear();
const many = []; for (let i = 0; i < 260; i++) many.push({ x: 1000 + 2 * i, y: 64, z: 0 });
for (const l of many) { setBlock(OW, l, 'cp:toaster'); __t.animate(blk(l), 40); }
await step(5);
console.log('260 started: chains', __t.animating.size, '| written down', __t.movingSet().size, '| length of the saved text', (sim.props.get('cp:moving') || '').length);
for (const l of many) setLoaded(OW, l, false);
await step(30);
for (const l of many) setLoaded(OW, l, true);
await step(45);
const stuck = many.filter((l) => pic(l) !== 0);
console.log('unloaded and loaded again: machines left on a picture:', stuck.length, 'of 260 (first:', stuck[0] && JSON.stringify(stuck[0]), 'picture', stuck[0] && pic(stuck[0]), ') |', notes().slice(0, 80));

console.log('\n=== S7 the same place in two dimensions');
sim.props.clear(); __t.movingSet().clear();
setBlock(OW, T, 'cp:toaster'); setBlock(NE, T, 'cp:toaster');
__t.animate(blk(T, OW), 2); __t.animate(blk(T, NE), 6);
const a = [], b = []; for (let i = 0; i < 100; i++) { await step(1); a.push(pic(T, OW)); b.push(pic(T, NE)); }
console.log('overworld:', brief(a)); console.log('nether:   ', brief(b), '|', notes());
console.log('\nuncaught:', sim.log);
