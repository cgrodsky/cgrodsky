// STAND-IN FOR THE GAME (not the game): R4 / R5 where the quick set does not look - the note in the world while a
// machine moves, a second player, pistons up and down, the cap of 200, the first net without a player, STOP and a tap
// in one tick, a dish that is done and a clock set back, the top and the bottom of the world.
import { sim, world, system, step, setBlock, getRaw, setLoaded, Player, ui, OW, NE, clock, pic, blk, brief, watch, tap, pockets, HOTDOG } from './kit.mjs';
import { Dimension } from './server.mjs';
const { __t } = await import('./sut/main.mjs');
const cook = new Player('Cook', OW, { x: 8, y: 200, z: 8 });
let bad = 0; const ok = (name, good, detail) => { if (!good) bad++; console.log((good ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };
const keyOf = (l, d) => `${d || OW}|${l.x},${l.y},${l.z}`;
const saved = () => { try { return JSON.parse(sim.props.get('cp:moving') || '[]'); } catch (e) { return ['?']; } };
const fresh = () => { sim.props.clear(); __t.movingSet().clear(); __t.animating.clear(); ui.queues.clear(); clock.skew = 0; };
await step(25);
const T = { x: 8, y: 200, z: 6 }, K = keyOf(T), FAR = { x: 300, y: 100, z: 300 };
// a machine on picture p with nothing moving it goes to rest picture by picture - never a jump: the Fridge door shuts
// (p-1 ... 1, 0), the others play their round to its end (p+1 ... 14, 0). Is the list "p for at most <wait> ticks, that way, rest"?
function wentToRest(list, kind, p, wait) {
  const way = []; if (kind === 'cp:fridge') for (let v = p - 1; v >= 0; v--) way.push(v); else { for (let v = p + 1; v <= 14; v++) way.push(v); way.push(0); }
  const go = list.findIndex((v) => v !== p);
  return go >= 0 && go <= wait && way.every((v, i) => list[go + i] === v) && list.slice(go + way.length).every((v) => v === 0);
}

// 1. a Toaster moves next to a player (3 rounds): one block write per tick, the note is on as long as it moves and off with the rest pose
fresh(); setBlock(OW, T, 'cp:toaster');
let sets = sim.permSets, writes = sim.writes, noNote = 0, lateNote = 0; const l1 = [];
__t.animate(blk(T), 3);
for (let i = 0; i < 70; i++) {
  if (__t.animating.has(K) && !(__t.movingSet().has(K) && saved().includes(K))) noNote++;
  if (!__t.animating.has(K) && (__t.movingSet().size || sim.props.get('cp:moving') !== undefined)) lateNote++;
  await step(1); l1.push(pic(T));
}
ok('a machine that moves next to a player: 46 block writes for 45 ticks, 2 writes to the world (note on, note off), the note is there as long as it moves', sim.permSets - sets === 46 && sim.writes - writes === 2 && noNote === 0 && lateNote === 0,
  'block writes ' + (sim.permSets - sets) + ', world writes ' + (sim.writes - writes) + ', ticks it moved without a note ' + noNote + ', ticks a note stayed after the end ' + lateNote + ' | ' + brief(l1));

// 2. a second player far away: the look goes around every player, to all corners of the box
fresh(); const bob = new Player('Bob', OW, { x: 500.5, y: 70, z: 500.5 });
const F2 = { x: 505, y: 70, z: 498 }, F3 = { x: 484, y: 62, z: 516 };
setBlock(OW, F2, 'cp:fridge', { 'cp:anim': 15 }); setBlock(OW, F3, 'cp:oven', { 'cp:anim': 7 });
await step(40);                                          // (the look comes within 20 ticks, the way to rest takes at most 15 more)
ok('a machine left on a picture near the SECOND player (and one in the low west-south corner of his box) comes to rest within two seconds', pic(F2) === 0 && pic(F3) === 0, JSON.stringify({ near: pic(F2), corner: pic(F3) }));
sim.players.delete(bob.id); setBlock(OW, F2, 'minecraft:air'); setBlock(OW, F3, 'minecraft:air');

// 2b. a player in the Nether: the look goes into the dimension the player is in
fresh(); const nia = new Player('Nia', NE, { x: 40.5, y: 60, z: 40.5 }); const N1 = { x: 42, y: 61, z: 39 };
setBlock(NE, N1, 'cp:blender', { 'cp:anim': 9 }); setBlock(OW, N1, 'cp:blender', { 'cp:anim': 9 });
await step(40);
ok('a machine left on a picture near a player in the Nether comes right; the same place in the Overworld (nobody there) is not touched', pic(N1, NE) === 0 && pic(N1, OW) === 9, JSON.stringify({ nether: pic(N1, NE), overworld: pic(N1, OW) }));
sim.players.delete(nia.id); setBlock(NE, N1, 'minecraft:air'); setBlock(OW, N1, 'minecraft:air');

// 3. a piston pushes a Fridge with its door open, six ways, nobody within 16 blocks
let wrong = [];
for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
  fresh(); const to = { x: FAR.x + dx, y: FAR.y + dy, z: FAR.z + dz };
  setBlock(OW, FAR, 'cp:fridge'); setBlock(OW, to, 'minecraft:air');
  __t.animate(blk(FAR), 5, true); await step(20);
  const was = getRaw(OW, FAR); setBlock(OW, FAR, 'minecraft:moving_block'); setBlock(OW, to, 'minecraft:moving_block');
  await step(2); setBlock(OW, FAR, 'minecraft:air'); sim.blocks.set(keyOf(to), was);
  const l3 = await watch(40, to);                        // (it is looked for 4 and 12 ticks after the chain lost it; the door then shuts picture by picture)
  if (was.states['cp:anim'] !== 15 || !wentToRest([15].concat(l3), 'cp:fridge', 15, 14) || pic(to) !== 0 || __t.animating.size || __t.movingSet().size) wrong.push({ way: [dx, dy, dz], was: was.states['cp:anim'], then: brief(l3) });
  setBlock(OW, to, 'minecraft:air');
}
ok('a piston pushes a moving machine east, west, up, down, south or north (nobody near): next door its door shuts picture by picture, no jump, within two seconds', wrong.length === 0, 'wrong: ' + JSON.stringify(wrong));

// 3b. the same for a machine that is only WRITTEN DOWN (its chain of steps ended when the place was unloaded) and is pushed right after loading
wrong = [];
for (const [dx, dy, dz] of [[1, 0, 0], [0, 1, 0], [0, 0, -1]]) {
  fresh(); const to = { x: FAR.x + dx, y: FAR.y + dy, z: FAR.z + dz };
  setBlock(OW, FAR, 'cp:fridge'); setBlock(OW, to, 'minecraft:air');
  __t.animate(blk(FAR), 5, true); await step(20);
  setLoaded(OW, FAR, false); await step(3); setLoaded(OW, FAR, true);
  const was = getRaw(OW, FAR), chain = __t.animating.size; setBlock(OW, FAR, 'minecraft:moving_block'); setBlock(OW, to, 'minecraft:moving_block');
  await step(2); setBlock(OW, FAR, 'minecraft:air'); sim.blocks.set(keyOf(to), was);
  await step(60);
  if (chain !== 0 || was.states['cp:anim'] !== 15 || pic(to) !== 0 || __t.animating.size || __t.movingSet().size) wrong.push({ way: [dx, dy, dz], chain, was: was.states['cp:anim'], now: pic(to) });
  setBlock(OW, to, 'minecraft:air');
}
ok('... also when the machine had no chain of steps any more, only its note (unloaded, loaded, pushed at once)', wrong.length === 0, 'wrong: ' + JSON.stringify(wrong));

// 4. the cap: 260 machines move at once - at most 200 places are written into the world
fresh(); const many = []; for (let i = 0; i < 260; i++) many.push({ x: 1000 + 2 * i, y: 64, z: 0 });
for (const l of many) { setBlock(OW, l, 'cp:toaster'); __t.animate(blk(l), 40); }
await step(5);
const size = __t.movingSet().size, inWorld = saved().length, text = (sim.props.get('cp:moving') || '').length;
for (const l of many) __t.stopAnimation(blk(l)); await step(3);
ok('260 machines move at once: 200 places are written down, not more', size === 200 && inWorld === 200 && __t.animating.size === 0 && __t.movingSet().size === 0 && many.every((l) => pic(l) === 0),
  'in the script ' + size + ', in the world ' + inWorld + ' (' + text + ' characters)');
for (const l of many) setBlock(OW, l, 'minecraft:air');

// 5. the first net alone (nobody near): a movement cut off by unloading is put right within a second after loading
fresh(); setBlock(OW, FAR, 'cp:blender'); __t.animate(blk(FAR), 400); await step(12); const on = pic(FAR);
setLoaded(OW, FAR, false); await step(30); setLoaded(OW, FAR, true);
const l5 = await watch(45, FAR);
ok('a movement cut off by unloading, nobody near: within a second after the place is loaded again it plays its round to the end and rests - no jump', on !== 0 && wentToRest([on].concat(l5), 'cp:blender', on, 20) && pic(FAR) === 0 && __t.movingSet().size === 0 && sim.props.get('cp:moving') === undefined, 'was on ' + on + '; back: ' + brief(l5));

// 6. STOP and a new tap in the same tick: still ONE chain of steps (one block write per tick, pictures go on one by one)
fresh(); setBlock(OW, FAR, 'cp:toaster'); __t.animate(blk(FAR), 3); await step(10);
__t.stopAnimation(blk(FAR)); __t.animate(blk(FAR), 3);
sets = sim.permSets; const l6 = [pic(FAR)]; for (let i = 0; i < 90; i++) { await step(1); l6.push(pic(FAR)); }
const odd = l6.slice(1).map((v, i) => [l6[i], v]).filter(([a, b]) => !(b === a + 1 || (a === 15 && b === 1) || (a === 14 && b === 0) || (a === 0 && b === 0)));
const moved = l6.slice(1).filter((v) => v !== 0).length;
ok('STOP and a new tap in one tick: one chain of steps, not two', odd.length === 0 && sim.permSets - sets === moved + 2 && pic(FAR) === 0 && __t.animating.size === 0, 'block writes ' + (sim.permSets - sets) + ' for ' + (moved + 1) + ' ticks; odd steps ' + JSON.stringify(odd.slice(0, 3)) + ' | ' + brief(l6));
setBlock(OW, FAR, 'minecraft:air');

// 7. a dish that is DONE and booked ("fin") never sets the machine moving again - also when the clock is set back an hour
fresh(); setBlock(OW, T, 'cp:microwave'); pockets(cook, HOTDOG); await step(8);
tap(cook, T, OW, [3]); await step(320);
tap(cook, T, OW, []); await step(70);                    // a look at the menu books the end of the run
let fin = 0; try { fin = JSON.parse(sim.props.get('cpm:' + K)).job.fin; } catch (e) {}
setBlock(OW, T, 'cp:microwave', { 'cp:anim': 6 }); clock.skew -= 3600000;
const l7 = await watch(60, T);
ok('a done dish, the machine left on a picture, the clock set back an hour: it plays its round to the end and rests - it does not turn for another run', fin === 1 && wentToRest([6].concat(l7), 'cp:microwave', 6, 20) && pic(T) === 0, 'fin=' + fin + ' | ' + brief(l7));
await step(8); tap(cook, T, OW, []);                     // ... and a plain tap on it then plays its 3 rounds, not a whole run
const l8 = await watch(200, T), m8 = l8.filter((v) => v !== 0).length;
ok('... and a tap on it then plays the 3 rounds of a tap (about 45 ticks), not a run of 300', m8 >= 40 && m8 <= 60 && pic(T) === 0 && __t.animating.size === 0, 'ticks of movement: ' + m8);
clock.skew = 0;

// 8. the top and the bottom of the world: the look cuts its box to the world's height (the game gives no error for a box
//    that reaches outside - measured, see CLAUDE.md - so this only holds the script to its own line: the cut must not lose
//    the machines that stand at the very top and the very bottom)
fresh(); const boxes = [], real = Dimension.prototype.getBlocks;
Dimension.prototype.getBlocks = function (vol, f, a) { boxes.push([Math.min(vol.from.y, vol.to.y), Math.max(vol.from.y, vol.to.y)]); return real.call(this, vol, f, a); };
const HI = { x: 8, y: 319, z: 6 }, LO = { x: 8, y: -64, z: 6 };
cook.location = { x: 8, y: 316, z: 8 }; setBlock(OW, HI, 'cp:oven', { 'cp:anim': 4 }); await step(40);
cook.location = { x: 8, y: -60, z: 8 }; setBlock(OW, LO, 'cp:oven', { 'cp:anim': 4 }); await step(40);
Dimension.prototype.getBlocks = real; cook.location = { x: 8, y: 200, z: 8 };
const out8 = boxes.filter(([lo, hi]) => lo < -64 || hi > 319 || lo > hi);
ok('a player near the top / the bottom of the world: the machines on the highest and the lowest layer still come right, and the box asked for stays inside the world', pic(HI) === 0 && pic(LO) === 0 && boxes.length >= 2 && out8.length === 0,
  JSON.stringify({ top: pic(HI), bottom: pic(LO), looks: boxes.length, outside: out8.slice(0, 2) }));
setBlock(OW, HI, 'minecraft:air'); setBlock(OW, LO, 'minecraft:air');

// 9. a command swaps a cooking Microwave for an Oven (same place, same picture): the Microwave's movement ends with the swap; the
//    Oven is not cooking - within a second it plays the round it stands in to its end and rests. It does not go on moving as if
//    the Microwave's dish were its own (what is saved for the place goes with the sweep)
fresh(); setBlock(OW, T, 'cp:microwave'); pockets(cook, HOTDOG); await step(8);
tap(cook, T, OW, [3]); await step(50);
const p9 = pic(T); setBlock(OW, T, 'cp:oven', { 'cp:anim': p9 });
const l9 = [p9]; for (let i = 0; i < 120; i++) { await step(1); l9.push(pic(T)); }
let last9 = -1; l9.forEach((v, i) => { if (v !== 0) last9 = i; });
ok('a cooking Microwave swapped for an Oven by command: within a second the Oven plays its round to the end and rests - no jump, no further round', p9 >= 1 && p9 <= 14 && wentToRest(l9, 'cp:oven', p9, 20) && last9 <= 20 + 15 && pic(T) === 0 && __t.animating.size === 0 && __t.movingSet().size === 0,
  'on picture ' + p9 + ' at the swap; not at rest for ' + last9 + ' more ticks | ' + brief(l9).slice(0, 60));
setBlock(OW, T, 'minecraft:air');

// 10. a command puts ANOTHER kind of machine (at rest) where one is moving - while a tap moves it, and while it is on its way to
//     rest: the new block is never shown the old machine's pictures (a Toaster does not swing like a door; a Fridge door does not
//     start half open). It stays at rest.
const wrong10 = [];
for (const [from, to] of [['cp:fridge', 'cp:toaster'], ['cp:toaster', 'cp:fridge'], ['cp:blender', 'cp:fridge'], ['cp:fridge', 'cp:teapot']]) {
  for (const wait of (from === 'cp:fridge' ? [3, 9, 15, 40, 66, 70] : [1, 5, 8, 14, 15, 16, 30])) {                 // (1) a tap's movement
    fresh(); setBlock(OW, T, from); await step(3); tap(cook, T, OW, []); await step(wait);
    const before = pic(T); setBlock(OW, T, to); const l = await watch(60, T);
    if (l.some((v) => v !== 0) || __t.animating.size || __t.movingSet().size) wrong10.push({ tap: from + ' -> ' + to, wait, before, shows: brief(l).slice(0, 40), chains: __t.animating.size, notes: __t.movingSet().size });
    setBlock(OW, T, 'minecraft:air'); await step(2);
  }
  for (const left of (from === 'cp:fridge' ? [12, 5, 1] : [3, 9, 13])) for (const wait of [1, 2, 4]) {            // (2) on its way to rest
    fresh(); setLoaded(OW, T, false); await step(2); setBlock(OW, T, from, { 'cp:anim': left }); setLoaded(OW, T, true);
    let n = 0; while (pic(T) === left && n++ < 30) await step(1);
    await step(wait); const before = pic(T); setBlock(OW, T, to); const l = await watch(60, T);
    if (n > 25 || l.some((v) => v !== 0) || __t.animating.size || __t.movingSet().size) wrong10.push({ rest: from + ' -> ' + to, left, wait, before, shows: brief(l).slice(0, 40), chains: __t.animating.size, notes: __t.movingSet().size });
    setBlock(OW, T, 'minecraft:air'); await step(2);
  }
}
ok('a machine at rest that a command puts where another kind is moving (by a tap, or on its way to rest) is never shown a picture', wrong10.length === 0, wrong10.length + ' wrong ' + JSON.stringify(wrong10.slice(0, 3)));

// 11. animate() handed a block whose place is NOT loaded (no caller does that today): nothing is thrown, no chain is left
//     behind that would keep the place from ever moving again, and when the place is back the door shuts picture by picture
fresh(); setBlock(OW, T, 'cp:fridge', { 'cp:anim': 7 });
const b11 = blk(T); setLoaded(OW, T, false);
let threw11 = ''; try { __t.animate(b11, 5, true); } catch (e) { threw11 = String(e && e.message); }
await step(5);
const mid11 = __t.animating.size;
setLoaded(OW, T, true);
const l11 = [7].concat(await watch(60, T));
ok('a movement started on a block whose place is not loaded: nothing thrown, no dead chain, and back again the door shuts picture by picture', threw11 === '' && mid11 === 0 && wentToRest(l11, 'cp:fridge', 7, 25) && pic(T) === 0 && __t.animating.size === 0 && __t.movingSet().size === 0,
  JSON.stringify({ thrown: threw11, chainsWhileAway: mid11, shows: brief(l11).slice(0, 40), chains: __t.animating.size, notes: __t.movingSet().size }));
setBlock(OW, T, 'minecraft:air');
console.log('uncaught:', JSON.stringify(sim.log), '| RESULT bad=' + bad);
