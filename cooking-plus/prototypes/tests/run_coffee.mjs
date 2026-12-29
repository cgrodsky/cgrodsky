import { sim, ItemStack, advance, fire, ui, clock, check, done, makePlayer, setBlock, removeBlock, tap, last, dim } from './harness.mjs';
const seen = t => String(t ?? '').replace(/\u00a7./g, '').replace(/\s+/g, ' ');   // a title the way the player reads it
const target = process.argv[2];
await import('./' + target);          // top level runs in "early execution": any world access here throws
sim.early = false;
const KEY = 'cpcoffee:minecraft:overworld:5,64,5';
const st = () => { try { return JSON.parse(sim.props.get(KEY) ?? '{}'); } catch { return 'UNPARSEABLE'; } };
const p = makePlayer('cam');
const M = setBlock(5, 64, 5, 'cp:coffee_machine');
const shown = () => ui.shown.length;

console.log('\n[1] loading');
check('script loads without touching the world at top level', true);
check('one interval registered (or none in old script)', sim.intervals.length <= 1);

console.log('\n[2] placing a machine never inherits old data');
sim.props.set(KEY, JSON.stringify({ water: 9, output: 'latte', speed: 3 }));
fire('a.place', { block: M, dimension: dim, player: p });
check('stale data wiped on place', sim.props.get(KEY) === undefined, sim.props.get(KEY));
sim.props.delete(KEY);

console.log('\n[3] empty-hand tap opens the menu');
ui.script = ['Close'];
let r = await tap(p, M);
check('tap is cancelled (nothing vanilla happens)', r.cancelled[0] === true);
check('exactly one form shown', shown() === 1, shown());
check('title reads COFFEE MACHINE', seen(last(ui.shown)?.title) === 'COFFEE MACHINE', last(ui.shown)?.title);
check('six buttons in the expected order', JSON.stringify(last(ui.shown)?.buttons.map(b => b.split(' ')[0])) === JSON.stringify(['Brew', 'Collect', 'Recipes', 'Machine', 'Upgrades', 'Close']), last(ui.shown)?.buttons);
check('brew button has the drink icon', last(ui.shown)?.icons[0] === 'textures/items/black_coffee');
check('body shows empty tank', /Water: 0 \/ 4/.test(last(ui.shown)?.body), last(ui.shown)?.body);
check('no form title contains a Cooking Plus painted-UI marker (in any upper/lower case)', !ui.shown.some(f => /coffee machine|fridge|microwave|teapot|water filter/i.test(f.title)), ui.shown.map(f => f.title));

console.log('\n[4] holding the button does not re-open the menu');
let before = shown(); ui.script = ['Close'];
r = await tap(p, M, { held: 8 });
check('held tap: every repeat is cancelled', r.cancelled.every(x => x === true), r.cancelled);
check('held tap: menu opened once only', shown() - before === 1, shown() - before);

console.log('\n[5] filling with a water bucket');
p.c.put('minecraft:water_bucket', 1, 0); before = shown(); ui.script = [];
r = await tap(p, M, { held: 6, face: 'East' });
check('filled from a SIDE face', st().water === 4, st());
check('water bucket became an empty bucket', p.c.getItem(0)?.typeId === 'minecraft:bucket', p.c.getItem(0));
check('filling did not pop the menu open', shown() === before, shown() - before);
check('player was told', p.msgs.some(m => /filled/i.test(m)), last(p.msgs));
p.c.put('minecraft:water_bucket', 1, 0); const nMsg = p.msgs.length;
await tap(p, M);
check('already full: bucket is NOT wasted', p.c.getItem(0)?.typeId === 'minecraft:water_bucket', p.c.getItem(0));
check('already full: player is told', p.msgs.length > nMsg && /full/i.test(last(p.msgs)), last(p.msgs));
p.c.setItem(0, undefined);

console.log('\n[6] recipe pages');
ui.script = ['Recipes', 'Next page', 'Next page', 'Iced Coffee', 'Close']; before = shown();
await tap(p, M);
const seq = ui.shown.slice(before).map(f => seen(f.title));
check('paging stays inside the recipe list', JSON.stringify(seq) === JSON.stringify(['COFFEE MACHINE', 'DRINK RECIPES', 'DRINK RECIPES', 'DRINK RECIPES', 'COFFEE MACHINE']), seq);
check('main menu now offers the chosen drink', last(ui.shown).buttons[0] === 'Brew Iced Coffee', last(ui.shown).buttons[0]);
ui.script = ['Recipes', 'Previous page', 'Back', 'Close']; before = shown();
await tap(p, M);
check('previous from the chosen page works and shows 4 drinks + 3 nav buttons', ui.shown[before + 2]?.buttons.length === 7, ui.shown[before + 2]?.buttons);

console.log('\n[7] brewing');
ui.script = ['Brew', 'Close']; before = shown(); let m0 = p.msgs.length;
await tap(p, M);
check('no ingredients: clear message naming what is missing', /Coffee Beans/.test(p.msgs.slice(m0).join('|')) && /Ice/.test(p.msgs.slice(m0).join('|')), p.msgs.slice(m0));
check('no ingredients: nothing started', !st().brew && !st().output, st());
p.c.put('cp:coffee_beans', 3); p.c.put('minecraft:ice', 2);
ui.script = ['Brew']; before = shown(); m0 = p.msgs.length; const bars0 = p.bars.length;
await tap(p, M);
check('ingredients used', p.c.n('cp:coffee_beans') === 2 && p.c.n('minecraft:ice') === 1, [p.c.n('cp:coffee_beans'), p.c.n('minecraft:ice')]);
check('one water used', st().water === 3, st().water);
check('menu closes after starting a brew (player is not frozen)', shown() - before === 1 && ui.script.length === 0, shown() - before);
check('drink is NOT collectable yet', !st().output, st());
await advance(20);
ui.script = ['Collect', 'Close']; before = shown(); m0 = p.msgs.length;
await tap(p, M);
check('machine can be opened during brewing', shown() - before >= 1, shown() - before);
check('collect during brewing gives nothing', p.c.n('cp:iced_coffee') === 0, p.c.n('cp:iced_coffee'));
clock.now += 21_000; await advance(20);
check('brew finishes by itself', st().output === 'iced_coffee' || p.c.n('cp:iced_coffee') === 1, st());
check('player gets a progress bar / ready message', p.bars.length > bars0, p.bars.slice(-2));
ui.script = ['Collect', 'Close'];
await tap(p, M);
check('collected exactly one Iced Coffee', p.c.n('cp:iced_coffee') === 1, p.c.n('cp:iced_coffee'));
check('cup is empty afterwards', !st().output && !st().brew, st());

console.log('\n[8] milk drinks give the bucket back');
p.c.put('minecraft:milk_bucket', 1);
ui.script = ['Recipes', 'Previous page', 'Latte', 'Brew'];
await tap(p, M);
check('latte brewing', st().brew?.id === 'latte' || st().output === 'latte', st());
check('milk bucket used, empty bucket returned', p.c.n('minecraft:milk_bucket') === 0 && p.c.n('minecraft:bucket') === 1, [p.c.n('minecraft:milk_bucket'), p.c.n('minecraft:bucket')]);
clock.now += 21_000; await advance(20);
for (let i = 0; i < p.c.size; i++) if (!p.c.slots[i]) p.c.slots[i] = { typeId: 'minecraft:dirt', amount: 64 };
const sp0 = sim.spawned.length; ui.script = ['Collect', 'Close'];
await tap(p, M);
check('full inventory: drink drops at your feet instead of vanishing', sim.spawned.slice(sp0).some(s => s.id === 'cp:latte'), sim.spawned.slice(sp0));
p.c.slots = p.c.slots.map(s => (s && s.typeId === 'minecraft:dirt') ? undefined : s);

console.log('\n[9] upgrades');
ui.script = ['Upgrades', 'Speed', 'Back', 'Close']; m0 = p.msgs.length;
await tap(p, M);
check('no ingot: told why, nothing bought', !(st().speed > 0) && p.msgs.length > m0, [st().speed, p.msgs.slice(m0)]);
p.c.put('minecraft:iron_ingot', 10);
ui.script = ['Upgrades', 'Speed', 'Speed', 'Speed', 'Speed', 'Capacity', 'Efficiency', 'Efficiency', 'Back', 'Close']; m0 = p.msgs.length;
await tap(p, M);
check('levels: speed 3, capacity 1, efficiency 2', st().speed === 3 && st().capacity === 1 && st().efficiency === 2, st());
check('4th speed click costs nothing (6 ingots spent)', p.c.n('minecraft:iron_ingot') === 4, p.c.n('minecraft:iron_ingot'));
ui.script = ['Recipes', 'Previous page', 'Double Espresso', 'Close'];
await tap(p, M);
check('efficiency 2: double espresso needs 1 bean', /Recipe: Double Espresso\n  Coffee Beans: 1 \/ 1 /.test(last(ui.shown).body), last(ui.shown).body);
clock.rnd = 0.1; ui.script = ['Brew']; const w0 = st().water;
await tap(p, M);
check('double espresso brew started with 1 bean', st().brew?.id === 'double_espresso' && p.c.n('cp:coffee_beans') === 0, [st(), p.c.n('cp:coffee_beans')]);
check('efficiency can save the water', !!st().brew && st().water === w0, [w0, st().water]);
check('speed 3 = 8 second brew', Math.round(((st().brew?.end ?? 0) - (st().brew?.start ?? 0)) / 1000) === 8, st().brew);
clock.rnd = 0.99;

console.log('\n[10] breaking the machine');
clock.now += 9_000; await advance(20);
const sp1 = sim.spawned.length;
removeBlock(M);
fire('a.break', { block: { location: { x: 5, y: 64, z: 5 }, typeId: 'minecraft:air' }, dimension: dim, player: p, brokenBlockPermutation: { type: { id: 'cp:coffee_machine' } } });
const dropped = sim.spawned.slice(sp1);
check('the drink inside drops', dropped.some(d => d.id === 'cp:double_espresso'), dropped);
check('upgrade ingots come back (6)', dropped.some(d => d.id === 'minecraft:iron_ingot' && d.n === 6), dropped);
check('machine data is forgotten', sim.props.get(KEY) === undefined, sim.props.get(KEY));

console.log('\n[11] other situations');
const M2 = setBlock(5, 64, 5, 'cp:coffee_machine');
fire('a.place', { block: M2, dimension: dim, player: p });
p.isSneaking = true; p.c.put('minecraft:dirt', 5, 0); before = shown();
r = await tap(p, M2);
check('sneak + block in hand: behaves like a normal block (not cancelled, no menu)', r.cancelled[0] === false && shown() === before, [r.cancelled, shown() - before]);
p.isSneaking = false; p.c.setItem(0, undefined);
before = shown(); ui.script = ['Close'];
fire('a.interact', { block: M2, player: p, blockFace: 'Up', isFirstEvent: true, beforeItemStack: undefined, itemStack: undefined }); await advance(3);
check('safety net: after-event alone still opens the menu', shown() - before === 1, shown() - before);
await advance(10);
const q = makePlayer('friend'); before = shown(); ui.script = ['HOLD', 'Close'];
await tap(p, M2);                       // cam's menu stays open
await tap(p, M2);                       // cam taps again while it is open
check('same player cannot stack two menus', ui.shown.slice(before).filter(f => f.player === 'cam').length === 1, ui.shown.slice(before).map(f => f.player));
await tap(q, M2);
check('a second player is not locked out', ui.shown.slice(before).some(f => f.player === 'friend'), ui.shown.slice(before).map(f => f.player));
removeBlock(M2); const props0 = sim.props.get(KEY);
ui.held.shift()?.('Brew'); await advance(3);
check('machine broken while menu open: no crash, nothing changes', sim.props.get(KEY) === props0, [props0, sim.props.get(KEY)]);
const M3 = setBlock(5, 64, 5, 'cp:coffee_machine');
for (const junk of ['not json', '[1,2]', '{"output":"bogus","water":"x","sel":999}']) {
  sim.props.set(KEY, junk); ui.script = ['Collect', 'Close']; before = shown();
  await tap(p, M3); await advance(10);
  check('survives damaged save data: ' + junk, shown() - before >= 1, shown() - before);
}
fire('a.use', { itemStack: new ItemStack('cp:latte', 1), source: p });
fire('a.use', { itemStack: new ItemStack('minecraft:dirt', 1), source: p });
check('drinking gives Speed for 5s, other items do not', JSON.stringify(p.effects) === JSON.stringify([['speed', 100, { amplifier: 0 }]]), p.effects);

console.log('\n[titles] every screen, checked against the big mod\'s painted menus');
{ const q = makePlayer('Titles'); const M4 = setBlock(9, 64, 9, 'cp:coffee_machine');
  ui.script = ['Machine info', 'Back', 'Upgrades', 'Back', 'Recipes', 'Back', 'Close']; const from = shown();
  await tap(q, M4); await advance(5);
  const mine = ui.shown.slice(from).map(f => seen(f.title));
  check('info, upgrades and recipe screens all opened', JSON.stringify(mine) === JSON.stringify(['COFFEE MACHINE', 'COFFEE MACHINE INFO', 'COFFEE MACHINE', 'UPGRADE STATUS', 'COFFEE MACHINE', 'DRINK RECIPES', 'COFFEE MACHINE']), mine); }
{ const all = [...new Set(ui.shown.map(f => f.title))];
  check('no title of the whole run can trigger a painted menu, even if upper/lower case is ignored', all.length >= 4 && !all.some(t => /coffee machine|fridge|microwave|teapot|water filter/i.test(t)), all); }
fire('a.leave', { playerId: p.id, playerName: p.name });
check('player leaving does not crash', true);
done(target);
