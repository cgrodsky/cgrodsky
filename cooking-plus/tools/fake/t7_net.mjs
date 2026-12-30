// STAND-IN FOR THE GAME (not the game): the second net - the look around the players for machines that stand on a picture
// (or cook) although no chain of steps moves them and no note knows them.
import { sim, world, system, step, setBlock, getRaw, setLoaded, Player, ui, OW, NE, clock, pic, blk, brief, watch, tap, pockets, HOTDOG } from './kit.mjs';
const { __t } = await import('./sut/main.mjs');
const notes = () => 'animating=' + JSON.stringify([...__t.animating]) + ' moving=' + JSON.stringify([...__t.movingSet()]) + ' saved=' + sim.props.get('cp:moving');
const cook = new Player('Cook', OW, { x: 8, y: 200, z: 8 });
let bad = 0; const ok = (name, good, detail) => { if (!good) bad++; console.log((good ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };
await step(25);
const NEARP = { x: 8, y: 200, z: 6 }, EDGE = { x: 24, y: 208, z: -8 }, OUT = { x: 25, y: 200, z: 6 }, HIGH = { x: 8, y: 209, z: 6 }, NETH = { x: 8, y: 200, z: 6 };

// every kind, every picture, near the player: within a second it is on its way to rest - picture by picture, never a jump:
// the Fridge door shuts from as far as it is open (p-1 ... 1, 0), the others play their round to its end (p+1 ... 14, 0)
let worst = 0, wrong = [];
for (const kind of ['cp:fridge', 'cp:microwave', 'cp:teapot', 'cp:toaster', 'cp:oven', 'cp:blender']) for (let p = 1; p <= 15; p++) {
  setBlock(OW, NEARP, kind, { 'cp:anim': p });
  const l = await watch(40, NEARP); const n = l.findIndex(v => v !== p);
  const way = []; if (kind === 'cp:fridge') for (let v = p - 1; v >= 0; v--) way.push(v); else { for (let v = p + 1; v <= 14; v++) way.push(v); way.push(0); }
  const good = n >= 0 && way.every((v, i) => l[n + i] === v) && l.slice(n + way.length).every(v => v === 0);
  if (!good) wrong.push(kind + ' ' + p + ': ' + brief(l)); else worst = Math.max(worst, n + 1);
}
ok('a machine near a player that stands on a picture (nothing moves it, nothing is written down) is on its way to rest within a second - the door shuts picture by picture, a round is played to its end, nothing jumps', wrong.length === 0 && worst <= 20,
  '6 kinds x 15 pictures; slowest start: ' + worst + ' ticks; wrong: ' + JSON.stringify(wrong.slice(0, 3)) + ' ' + notes());

// the corners of the box, just outside it, another dimension
setBlock(OW, EDGE, 'cp:fridge', { 'cp:anim': 15 }); setBlock(OW, OUT, 'cp:fridge', { 'cp:anim': 15 }); setBlock(OW, HIGH, 'cp:oven', { 'cp:anim': 4 }); setBlock(NE, NETH, 'cp:blender', { 'cp:anim': 9 });
await step(45);
ok('the box is 16 blocks each way and 8 up and down around the player; outside it and in another dimension nothing is touched',
  pic(EDGE) === 0 && pic(OUT) === 15 && pic(HIGH) === 4 && pic(NETH, NE) === 9, JSON.stringify({ corner: pic(EDGE), oneFurther: pic(OUT), nineUp: pic(HIGH), nether: pic(NETH, NE) }));
cook.location = { x: 16.5, y: 204.2, z: 6.5 }; await step(40);
ok('... until the player comes near', pic(OUT) === 0 && pic(HIGH) === 0, JSON.stringify({ oneFurther: pic(OUT), nineUp: pic(HIGH) }));
cook.location = { x: 8, y: 200, z: 8 };
for (const l of [EDGE, OUT, HIGH]) setBlock(OW, l, 'minecraft:air'); setBlock(NE, NETH, 'minecraft:air');

// a cooking Microwave that stands still (the note and the chain are gone - as after a kill): it turns again, until the dish is done
sim.props.clear(); __t.movingSet().clear();
setBlock(OW, NEARP, 'cp:microwave'); pockets(cook, HOTDOG);
tap(cook, NEARP, OW, [3]); await step(60);
const key = 'minecraft:overworld|8,200,6';
__t.animating.delete(key); sim.timers = sim.timers.filter(t => t.every); sim.props.delete('cp:moving'); __t.movingSet().clear();   // the chain, the bell and the note: gone
setBlock(OW, NEARP, 'cp:microwave', { 'cp:anim': 0 });
const job = JSON.parse(sim.props.get('cpm:' + key)).job, endTick = (job.t0 + job.ms - clock.base) / 50;
const at = sim.tick; let l = await watch(320, NEARP); let first = l.findIndex(v => v !== 0), last = -1; l.forEach((v, i) => { if (v !== 0) last = i; });
ok('a Microwave that cooks but stands still (at rest, no chain, no note) turns again within a second and stops when the dish is done',
  first >= 0 && first < 20 && Math.abs(at + 1 + last - endTick) <= 15 && l[last] >= 14 && pic(NEARP) === 0 && __t.animating.size === 0 && __t.movingSet().size === 0,
  'it turned again after ' + (first + 1) + ' ticks; the dish was done at tick ' + endTick + ', the last picture not 0 at tick ' + (at + 1 + last) + ' (picture ' + l[last] + ') ' + notes());

// the same, but left on a picture, and the clock was set back an hour meanwhile: it moves for one run at most, then rests - it does not start over and over
sim.props.clear(); __t.movingSet().clear(); ui.queues.clear();
setBlock(OW, NEARP, 'cp:microwave'); pockets(cook, HOTDOG);
tap(cook, NEARP, OW, [3]); await step(60);
__t.animating.delete(key); sim.timers = sim.timers.filter(t => t.every); sim.props.delete('cp:moving'); __t.movingSet().clear();
setBlock(OW, NEARP, 'cp:microwave', { 'cp:anim': 6 });
clock.skew -= 3600000;
l = await watch(900, NEARP); last = -1; l.forEach((v, i) => { if (v !== 0) last = i; });
const st2 = JSON.parse(sim.props.get('cpm:' + key));
ok('... left on a picture, and the device clock was set back an hour: it moves for one run at most and then rests for good (the dish waits for the next look at the menu)',
  last >= 280 && last <= 335 && pic(NEARP) === 0 && __t.animating.size === 0 && __t.movingSet().size === 0 && !!st2.job && !st2.job.fin,
  'pictures not 0 until tick ' + (last + 1) + ' of 900: ' + brief(l).slice(0, 60) + ' ... ' + brief(l.slice(last - 3)) + ' saved=' + JSON.stringify(st2.job).slice(0, 60) + ' ' + notes());
clock.skew = 0;

// a machine on picture 0 that does not cook: never touched (no write)
sim.props.clear(); __t.movingSet().clear(); ui.queues.clear();
for (const [i, kind] of ['cp:fridge', 'cp:microwave', 'cp:teapot', 'cp:toaster', 'cp:oven', 'cp:blender', 'cp:coffee', 'cp:water_filter'].entries()) setBlock(OW, { x: 4 + i, y: 200, z: 10 }, kind);
setBlock(OW, NEARP, 'minecraft:air');
const sets = sim.permSets, writes = sim.writes, scans = sim.scans; await step(200);
ok('machines at rest are looked at once a second and never changed; nothing is written', sim.permSets === sets && sim.writes === writes && sim.scans - scans === 10,
  'looks in 200 ticks: ' + (sim.scans - scans) + ', blocks set: ' + (sim.permSets - sets) + ', properties written: ' + (sim.writes - writes));

// no players: no look at all
sim.players.clear(); const s2 = sim.scans; setBlock(OW, NEARP, 'cp:fridge', { 'cp:anim': 15 }); await step(100);
ok('nobody in the world: nothing is looked at, the machine stays as it is', sim.scans === s2 && pic(NEARP) === 15, 'looks: ' + (sim.scans - s2) + ', picture ' + pic(NEARP));
console.log('uncaught:', JSON.stringify(sim.log), '| RESULT bad=' + bad);
