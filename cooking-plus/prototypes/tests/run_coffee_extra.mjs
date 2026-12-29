// Extra edge cases for the coffee script: machine broken while a menu is open, two players at once,
// explosions, clock changes, damaged save data, full inventory.
import { sim, ItemStack, advance, fire, ui, clock, check, done, makePlayer, setBlock, removeBlock, tap, last, dim } from './harness.mjs';
const target = process.argv[2];
await import('./' + target);
sim.early = false;
const KEY = 'cpcoffee:minecraft:overworld:5,64,5';
const st = () => { const v = sim.props.get(KEY); if (v === undefined) return undefined; try { return JSON.parse(v); } catch { return 'UNPARSEABLE'; } };
const shown = () => ui.shown.length;
const breakAt = (b, by) => { removeBlock(b); fire('a.break', { block: { location: { ...b.location }, typeId: 'minecraft:air' }, dimension: dim, player: by, brokenBlockPermutation: { type: { id: 'cp:coffee_machine' } } }); };
const explodeAt = (b) => { removeBlock(b); fire('a.explode', { block: { location: { ...b.location }, typeId: 'minecraft:air' }, dimension: dim, explodedBlockPermutation: { type: { id: 'cp:coffee_machine' } } }); };

const A = makePlayer('cam');
const B = makePlayer('friend');

// ---------------------------------------------------------------------------------------------
console.log('\n[X1] machine destroyed while the UPGRADE sub-menu is open');
let M = setBlock(5, 64, 5, 'cp:coffee_machine');
fire('a.place', { block: M, dimension: dim, player: A });
A.c.put('minecraft:iron_ingot', 5);
ui.script = ['Upgrades', 'Speed', 'HOLD'];           // buy speed 1, then the upgrade form stays open
await tap(A, M);
check('setup: speed 1 bought, 4 ingots left', st()?.speed === 1 && A.c.n('minecraft:iron_ingot') === 4, [st(), A.c.n('minecraft:iron_ingot')]);
let sp = sim.spawned.length;
breakAt(M, B);                                       // friend breaks the machine while cam is in the upgrade menu
check('break refunds 1 ingot and wipes data', sim.spawned.slice(sp).some(d => d.id === 'minecraft:iron_ingot' && d.n === 1) && st() === undefined, [sim.spawned.slice(sp), st()]);
ui.script = ['Capacity', 'Back'];                    // cam now presses Capacity on the still-open form, then (form re-shows) Back
ui.held.shift()?.('Capacity'); await advance(3);
const ghostIngots = A.c.n('minecraft:iron_ingot');
check('GHOST UPGRADE: no ingot is taken once the machine is gone', ghostIngots === 4, 'ingots now ' + ghostIngots);
check('GHOST UPGRADE: no saved data is re-created for the missing machine', st() === undefined, st());
await advance(5);
// clean up whatever is left
sim.props.delete(KEY); ui.script = []; ui.held.length = 0; A.c.clear();
await advance(5);

// ---------------------------------------------------------------------------------------------
console.log('\n[X2] machine destroyed while the RECIPE sub-menu is open');
M = setBlock(5, 64, 5, 'cp:coffee_machine');
fire('a.place', { block: M, dimension: dim, player: A });
ui.script = ['Recipes', 'HOLD'];
await tap(A, M);
breakAt(M, B);
ui.held.shift()?.('Espresso'); await advance(3);
check('GHOST RECIPE: no saved data is re-created for the missing machine', st() === undefined, st());
sim.props.delete(KEY); ui.script = []; ui.held.length = 0;
await advance(5);

// ---------------------------------------------------------------------------------------------
console.log('\n[X3] two players, one machine: brew + collect races');
M = setBlock(5, 64, 5, 'cp:coffee_machine');
fire('a.place', { block: M, dimension: dim, player: A });
sim.props.set(KEY, JSON.stringify({ water: 4 }));
A.c.put('cp:coffee_beans', 2); B.c.put('cp:coffee_beans', 2);
ui.script = ['HOLD']; await tap(A, M);               // both have the main menu open
ui.script = ['HOLD']; await tap(B, M);
check('both menus open', ui.held.length === 2, ui.held.length);
const [ansA, ansB] = ui.held.splice(0, 2);
ansA('Brew'); ansB('Brew'); ui.script = ['Close', 'Close'];
await advance(3);
check('only ONE brew started and only one bean set was taken', A.c.n('cp:coffee_beans') + B.c.n('cp:coffee_beans') === 3 && !!st()?.brew && st().water === 3, [A.c.n('cp:coffee_beans'), B.c.n('cp:coffee_beans'), st()]);
clock.now += 21_000; await advance(20);
ui.script = ['HOLD']; await tap(A, M);
ui.script = ['HOLD']; await tap(B, M);
const [cA, cB] = ui.held.splice(0, 2);
ui.script = ['Close', 'Close'];
cA('Collect'); cB('Collect'); await advance(3);
check('only ONE drink came out', A.c.n('cp:black_coffee') + B.c.n('cp:black_coffee') === 1, [A.c.n('cp:black_coffee'), B.c.n('cp:black_coffee')]);
A.c.clear(); B.c.clear(); await advance(5);

// ---------------------------------------------------------------------------------------------
console.log('\n[X4] break mid-brew: exactly one drink, nothing afterwards');
sim.props.set(KEY, JSON.stringify({ water: 4, speed: 2, efficiency: 1 }));
A.c.put('cp:coffee_beans', 1);
ui.script = ['Brew']; await tap(A, M);
check('brewing', !!st()?.brew, st());
sp = sim.spawned.length; const bars = A.bars.length;
breakAt(M, A);
let drops = sim.spawned.slice(sp);
check('one drink + 3 ingots dropped', drops.filter(d => d.id === 'cp:black_coffee').length === 1 && drops.some(d => d.id === 'minecraft:iron_ingot' && d.n === 3), drops);
clock.now += 30_000; await advance(40);
check('no late "ready" notice and no data comes back', st() === undefined && !A.bars.slice(bars).some(b => /ready/.test(b)), [st(), A.bars.slice(bars)]);
fire('a.break', { block: { location: { x: 5, y: 64, z: 5 }, typeId: 'minecraft:air' }, dimension: dim, player: A, brokenBlockPermutation: { type: { id: 'cp:coffee_machine' } } });
check('a second break event drops nothing more', sim.spawned.length === sp + drops.length, sim.spawned.slice(sp));
A.c.clear();

// ---------------------------------------------------------------------------------------------
console.log('\n[X5] explosion path');
M = setBlock(5, 64, 5, 'cp:coffee_machine');
fire('a.place', { block: M, dimension: dim, player: A });
sim.props.set(KEY, JSON.stringify({ water: 2, output: 'latte', capacity: 3 }));
sp = sim.spawned.length; explodeAt(M);
drops = sim.spawned.slice(sp);
check('explosion: drink + 3 ingots, data wiped', drops.some(d => d.id === 'cp:latte') && drops.some(d => d.id === 'minecraft:iron_ingot' && d.n === 3) && st() === undefined, [drops, st()]);

// ---------------------------------------------------------------------------------------------
console.log('\n[X6] player leaves while the menu is open -> lock is released');
M = setBlock(5, 64, 5, 'cp:coffee_machine');
fire('a.place', { block: M, dimension: dim, player: A });
ui.script = ['HOLD']; await tap(A, M);
A.isValid = false;
fire('a.leave', { playerId: A.id, playerName: A.name });
// the real API rejects the show() promise with FormRejectError(PlayerQuit)
const held = ui.held.shift(); held && held('CANCEL'); await advance(3);
A.isValid = true;
let before = shown(); ui.script = ['Close']; await tap(A, M);
check('after re-joining the same player can open the menu again', shown() - before === 1, shown() - before);

// ---------------------------------------------------------------------------------------------
console.log('\n[X7] clocks');
sim.props.set(KEY, JSON.stringify({ water: 4 }));
A.c.put('cp:coffee_beans', 3);
ui.script = ['Brew']; await tap(A, M);
const b0 = st().brew;
clock.now -= 3_600_000;                               // device clock jumps back one hour
ui.script = ['Collect', 'Close']; await tap(A, M);
check('clock jumped backwards: brew does not hang (finishes)', A.c.n('cp:black_coffee') === 1 && !st().brew, [st(), A.c.n('cp:black_coffee')]);
clock.now += 3_600_000;
sim.props.set(KEY, JSON.stringify({ water: 4, brew: { id: 'latte' } }));   // damaged: no start/end
before = shown(); ui.script = ['Collect', 'Brew', 'Close']; const m0 = A.msgs.length; await tap(A, M);
console.log('     damaged brew without times ->', last(ui.shown).body.split('\n')[1], '|', A.msgs.slice(m0).join(' | '));
check('damaged brew {id} without start/end does not hang the machine: the latte comes out', A.c.n('cp:latte') === 1 && st().brew?.id !== 'latte', [st(), A.c.n('cp:latte')]);
sim.props.delete(KEY); A.c.clear();

// ---------------------------------------------------------------------------------------------
console.log('\n[X8] full inventory + milk recipe');
sim.props.set(KEY, JSON.stringify({ water: 4, sel: 5 }));       // Latte
A.c.clear();
A.c.put('cp:coffee_beans', 1, 0); A.c.put('minecraft:milk_bucket', 1, 1);
for (let i = 2; i < 36; i++) A.c.put('minecraft:dirt', 64, i);
sp = sim.spawned.length;
ui.script = ['Brew']; await tap(A, M);
check('latte started', st()?.brew?.id === 'latte', st());
check('empty bucket is in the inventory or on the floor (not lost)', A.c.n('minecraft:bucket') + sim.spawned.slice(sp).filter(d => d.id === 'minecraft:bucket').reduce((a, d) => a + d.n, 0) === 1, [A.c.n('minecraft:bucket'), sim.spawned.slice(sp)]);
A.c.clear(); sim.props.delete(KEY);

// ---------------------------------------------------------------------------------------------
console.log('\n[X9] before + after event both firing for one tap (dedupe)');
sim.props.set(KEY, JSON.stringify({ water: 0 }));
A.c.clear(); A.c.put('minecraft:water_bucket', 1, 0);
{
  const item = A.c.getItem(0);
  const ev = { block: M, player: A, blockFace: 'Up', isFirstEvent: true, itemStack: item, cancel: false };
  fire('b.interact', ev);
  fire('a.interact', { block: M, player: A, blockFace: 'Up', isFirstEvent: true, beforeItemStack: item, itemStack: item });
  await advance(4);
}
check('fill happened once, bucket swapped once, no menu', st().water === 4 && A.c.getItem(0)?.typeId === 'minecraft:bucket', [st(), A.c.getItem(0)]);
A.c.clear(); sim.props.delete(KEY);

// ---------------------------------------------------------------------------------------------
console.log('\n[X10] creative player filling');
A.mode = 'Creative'; A.c.put('minecraft:water_bucket', 1, 0);
await advance(10); await tap(A, M);
check('creative: tank filled, bucket kept', st()?.water === 4 && A.c.getItem(0)?.typeId === 'minecraft:water_bucket', [st(), A.c.getItem(0)]);
A.mode = 'Survival'; A.c.clear(); sim.props.delete(KEY);

// ---------------------------------------------------------------------------------------------
console.log('\n[X11] efficiency maths');
sim.props.set(KEY, JSON.stringify({ water: 1, efficiency: 3, sel: 23 }));   // Red Eye (2 beans)
A.c.put('cp:coffee_beans', 1);
clock.rnd = 0.7499; ui.script = ['Brew']; await tap(A, M);
check('eff 3: red eye for 1 bean, 74.99 roll saves the water', st()?.brew?.id === 'red_eye' && st().water === 1 && A.c.n('cp:coffee_beans') === 0, [st(), A.c.n('cp:coffee_beans')]);
clock.now += 21_000; await advance(20); ui.script = ['Collect', 'Close']; await tap(A, M);
A.c.put('cp:coffee_beans', 1);
clock.rnd = 0.75; ui.script = ['Brew']; await tap(A, M);
check('eff 3: 75.0 roll uses the water', st()?.brew?.id === 'red_eye' && st().water === 0, st());
clock.rnd = 0.99;
// ---------------------------------------------------------------------------------------------
console.log('\n[X12] an event without the isFirstEvent flag still opens the menu (once)');
sim.props.delete(KEY); A.c.clear(); ui.script = ['Close']; await advance(10);
{
  const n0 = ui.shown.length;
  const ev = { block: M, player: A, blockFace: 'North', itemStack: undefined, cancel: false };
  fire('b.interact', ev); await advance(1);
  fire('b.interact', { ...ev, cancel: false }); await advance(4);
  check('menu opened exactly once and the tap was cancelled', ui.shown.length - n0 === 1 && ev.cancel === true, [ui.shown.length - n0, ev.cancel]);
}
done(target + ' (extra)');
