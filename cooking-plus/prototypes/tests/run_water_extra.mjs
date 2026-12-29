// Extra edge cases for the water filter: bucket swapped or emptied during the countdown, two players,
// planks broken mid-filter, player leaving, held button.
import { sim, ItemStack, advance, fire, ui, check, done, makePlayer, setBlock, removeBlock, tap, last } from './harness.mjs';
const target = process.argv[2];
await import('./' + target);
sim.early = false;
const A = makePlayer('cam');
const B = makePlayer('friend');
const F = setBlock(1, 64, 1, 'minecraft:acacia_planks');
const shown = () => ui.shown.length;
const total = (p) => p.c.n('minecraft:water_bucket') + p.c.n('cp:filtered_water_bucket') + p.c.n('cp:unfiltered_water_bucket') + p.c.n('minecraft:bucket');

console.log('\n[W1] swap in a second bucket during the countdown (dup attempt)');
A.c.put('minecraft:water_bucket', 1, 0); A.c.put('minecraft:water_bucket', 1, 9);
ui.script = ['Filter water']; await tap(A, F); await advance(20);
// move bucket #1 to slot 20, put bucket #2 into the hand slot
A.c.setItem(20, A.c.getItem(0)); A.c.setItem(0, A.c.getItem(9)); A.c.setItem(9, undefined);
await advance(70);
check('exactly one bucket converted, 2 buckets total', A.c.n('cp:filtered_water_bucket') === 1 && A.c.n('minecraft:water_bucket') === 1 && total(A) === 2, [A.c.n('cp:filtered_water_bucket'), A.c.n('minecraft:water_bucket')]);
A.c.clear();

console.log('\n[W2] pour the water out during the countdown');
A.c.put('minecraft:water_bucket', 1, 0);
ui.script = ['Filter water']; await tap(A, F); await advance(20);
A.c.setItem(0, new ItemStack('minecraft:bucket', 1));
const m0 = A.msgs.length; await advance(70);
check('empty bucket is left alone and the player is told', A.c.getItem(0)?.typeId === 'minecraft:bucket' && A.msgs.length > m0, [A.c.getItem(0), A.msgs.slice(m0)]);
A.c.clear();

console.log('\n[W3] hotbar slot changed during countdown (bucket stays in its slot)');
A.c.put('minecraft:water_bucket', 1, 0);
ui.script = ['Filter water']; await tap(A, F); await advance(20);
A.selectedSlotIndex = 3; await advance(70);
console.log('     slot0 =', A.c.getItem(0)?.typeId, '(player is now holding slot 3)');
check('still exactly one bucket-ish item', total(A) === 1, total(A));
A.selectedSlotIndex = 0; A.c.clear();

console.log('\n[W4] two players at the same planks at the same time');
A.c.put('minecraft:water_bucket', 1, 0); B.c.put('minecraft:water_bucket', 1, 0);
ui.script = ['Filter water']; await tap(A, F);
ui.script = ['Keep unfiltered']; await tap(B, F);
await advance(70);
check('each player gets their own result', A.c.getItem(0)?.typeId === 'cp:filtered_water_bucket' && B.c.getItem(0)?.typeId === 'cp:unfiltered_water_bucket', [A.c.getItem(0), B.c.getItem(0)]);
A.c.clear(); B.c.clear();

console.log('\n[W5] planks destroyed during the countdown');
A.c.put('minecraft:water_bucket', 1, 0);
ui.script = ['Filter water']; await tap(A, F); await advance(20);
removeBlock(F); await advance(70);
console.log('     after planks were broken mid-filter, hand holds', A.c.getItem(0)?.typeId);
check('nothing lost when planks vanish', total(A) === 1, total(A));
A.c.clear();
const F2 = setBlock(1, 64, 1, 'minecraft:acacia_planks');

console.log('\n[W6] form promise rejects (player quit) -> lock released');
A.c.put('minecraft:water_bucket', 1, 0);
ui.script = ['HOLD']; await tap(A, F2);
A.isValid = false; fire('a.leave', { playerId: A.id, playerName: A.name });
ui.held.shift()?.('CANCEL'); await advance(5);
A.isValid = true;
let before = shown(); ui.script = ['Close']; await tap(A, F2);
check('usable again after re-join', shown() - before === 1, shown() - before);
A.c.clear();

console.log('\n[W7] holding the use button with a water bucket for the whole flow');
A.c.put('minecraft:water_bucket', 1, 0);
ui.script = ['Keep unfiltered']; before = shown();
const r = await tap(A, F2, { held: 12 });
check('all repeats cancelled while the bucket is still a water/unfiltered bucket', r.cancelled.every(x => x === true), r.cancelled);
check('only one menu', shown() - before === 1, shown() - before);
A.c.clear();

console.log('\n[W8] empty hand, held');
before = shown(); ui.script = []; const hints0 = A.bars.length;
const r2 = await tap(A, F2, { held: 6 });
check('no menu and exactly one hint', shown() - before === 0 && A.bars.length - hints0 === 1, [shown() - before, A.bars.slice(hints0)]);

console.log('\n[W9] stacked water buckets cannot exist, but a stacked custom bucket? (max stack 1 in JSON)');
// nothing to assert - documented only
console.log('\n[W10] an event without the isFirstEvent flag still opens the menu');
{
  A.c.clear(); A.c.put('minecraft:water_bucket', 1, 0); A.selectedSlotIndex = 0; ui.script = ['Close']; await advance(10);
  const n0 = ui.shown.length;
  const ev = { block: F2, player: A, blockFace: 'North', itemStack: A.c.getItem(0), cancel: false };
  fire('b.interact', ev); await advance(4);
  check('menu opened and the tap was cancelled', ui.shown.length - n0 === 1 && ev.cancel === true, [ui.shown.length - n0, ev.cancel]);
  A.c.clear();
}
done(target + ' (extra)');
