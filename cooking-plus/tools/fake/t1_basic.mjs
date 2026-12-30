// STAND-IN FOR THE GAME (not the game): the picture order and the length of a movement, for every caller.
import { sim, world, system, step, setBlock, getRaw, setLoaded, Player, reset } from './server.mjs';
import { ui } from './server-ui.mjs';
const { __t } = await import('./sut/main.mjs');
const OW = 'minecraft:overworld';
const T = { x: 8, y: 200, z: 6 };
const pic = (l, d) => { const r = getRaw(d || OW, l || T); return r.typeId.startsWith('cp:') ? r.states['cp:anim'] : r.typeId; };
function brief(list) {
  const parts = []; let i = 0;
  while (i < list.length) {
    let n = 1; while (i + n < list.length && list[i + n] === list[i]) n++;
    if (n > 1) { parts.push(list[i] + 'x' + n); i += n; continue; }
    let d = 0, m = 1;
    if (i + 1 < list.length && Math.abs(list[i + 1] - list[i]) === 1) { d = list[i + 1] - list[i]; while (i + m < list.length && list[i + m] - list[i + m - 1] === d && (i + m + 1 >= list.length || list[i + m + 1] !== list[i + m])) m++; }
    parts.push(m > 2 ? list[i] + '..' + list[i + m - 1] : String(list[i])); i += m > 2 ? m : 1;
  }
  return parts.join(' ');
}
async function watch(n, l) { const list = []; for (let i = 0; i < n; i++) { await step(1); list.push(pic(l)); } return list; }
const blk = (l, d) => world.getDimension(d || OW).getBlock(l || T);

await step(5);
console.log('--- plain, each tap length (animate called at tick boundary; pictures read after each tick)');
for (const [bid, n] of [['cp:microwave', 3], ['cp:toaster', 3], ['cp:oven', 4], ['cp:teapot', 5], ['cp:blender', 5]]) {
  setBlock(OW, T, bid);
  __t.animate(blk(), n);
  const first = pic();
  const list = [first].concat(await watch(15 * n + 10));
  const moving = list.filter((v) => v !== 0).length;
  console.log(bid, 'first picture right after the call:', first, '| pictures not 0:', moving, '|', brief(list), '| moving left:', JSON.stringify([...__t.movingSet()]), 'saved:', sim.props.get('cp:moving'));
}
console.log('--- v0.20.2 for comparison: (cycles*5) steps of 3 ticks; the last step is overwritten by 0 in the same tick =>', [3, 4, 5].map((c) => c + ' rounds: ' + (3 * (c * 5 - 1)) + ' ticks from first set to rest (new: ' + (15 * c - 1) + ')').join('; '));
console.log('--- swing');
setBlock(OW, T, 'cp:fridge');
__t.animate(blk(), 5, true);
let list = [pic()].concat(await watch(90));
console.log('fridge tap:', brief(list));
console.log('--- swing, tapped again at each tick of its life: biggest jump between two pictures, final picture, total length');
let worst = 0, bad = [];
for (let at = 0; at <= 76; at++) {
  setBlock(OW, T, 'cp:fridge');
  __t.animate(blk(), 5, true);
  const l2 = [pic()];
  for (let i = 0; i < at; i++) { await step(1); l2.push(pic()); }
  __t.animate(blk(), 5, true);     // the second tap (comes before the chain's own step of the next tick)
  l2.push(pic());
  for (let i = 0; i < 100; i++) { await step(1); l2.push(pic()); }
  const jumps = l2.slice(1).map((v, i) => Math.abs(v - l2[i]));
  const mx = Math.max(...jumps);
  if (mx > 1 || l2[l2.length - 1] !== 0 || __t.animating.size || __t.movingSet().size) bad.push({ at, mx, end: l2[l2.length - 1], seq: brief(l2) });
  worst = Math.max(worst, mx);
}
console.log('worst jump', worst, 'bad cases', bad.length, bad.slice(0, 5));
console.log('--- stopAnimation at each phase of a plain run');
bad = [];
for (let at = 0; at < 46; at++) {
  setBlock(OW, T, 'cp:microwave');
  __t.animate(blk(), 3);
  for (let i = 0; i < at; i++) await step(1);
  __t.stopAnimation(blk());
  const l3 = await watch(5);
  if (!(l3[0] === 0 || (l3[1] === 0)) || l3.slice(2).some((v) => v !== 0) || __t.animating.size || __t.movingSet().size) bad.push({ at, l3 });
}
console.log('bad cases', bad.length, bad.slice(0, 3));
console.log('uncaught:', sim.log);
