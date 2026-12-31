// Play test for the Vending Machine's crafting recipe (Cam's picture IMG_1870), made by the game itself in Crafter
// blocks on a real Bedrock Dedicated Server:
//   run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/vending_recipe.js
// verdicts: 3
// Every one of the 16 colours x wool / concrete x every trapdoor the game knows, 32 Crafters at a time.
import { out, j, C, floor, dropMap, clearDrops, fmt, start } from './lib.js';
import { ItemTypes } from '@minecraft/server';
const COLOURS = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
const I = 'minecraft:iron_ingot', R = 'minecraft:redstone', CH = 'minecraft:chest', G = 'minecraft:glass';
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };
const spot = i => ({ x: C.x - 9 + (i % 8) * 2, y: C.y, z: 2 + Math.floor(i / 8) * 3 });
function* craft(dim, grids) {                       // each grid in a Crafter of its own; what came out of all of them
  clearDrops(dim); let bad = 0;
  grids.forEach((g, i) => dim.setBlockType(spot(i), 'minecraft:crafter')); yield 2;
  grids.forEach((g, i) => { const s = spot(i); g.forEach((id, n) => { try { if (id && dim.runCommand(`replaceitem block ${s.x} ${s.y} ${s.z} slot.container ${n} ${id} 1`).successCount !== 1) bad++; } catch (e) { bad++; } }); });
  yield 2;
  grids.forEach((g, i) => { const s = spot(i); dim.setBlockType({ x: s.x, y: s.y + 1, z: s.z }, 'minecraft:redstone_block'); }); yield 14;
  const got = fmt(dropMap(dim));
  grids.forEach((g, i) => { const s = spot(i); dim.setBlockType({ x: s.x, y: s.y + 1, z: s.z }, 'minecraft:air'); dim.setBlockType(s, 'minecraft:air'); }); yield 1;
  clearDrops(dim); return { got, bad };
}
function* run(dim) {
  floor(dim, C.x - 10, C.x + 10, 0, 16); yield 5;
  const doors = ItemTypes.getAll().map(t => t.id).filter(t => /trapdoor$/.test(t));
  const grid = (a, b, t) => [a, CH, I, R, G, R, I, t, b];
  const want = COLOURS.map(c => '2x cp:vending_' + c).sort((a, b) => a.slice(3) < b.slice(3) ? -1 : 1).join(', ');
  const wrong = []; let n = 0;
  for (const t of doors) {
    const gs = COLOURS.flatMap(c => ['wool', 'concrete'].map(m => { const w = 'minecraft:' + c + '_' + m; return grid(w, w, t); }));
    const r = yield* craft(dim, gs); n += gs.length; if (r.got !== want || r.bad) wrong.push([t, r]);
  }
  verdict('every trapdoor of the game (22), every colour, wool or concrete: the machine of that colour, one each', doors.length === 22 && n === 704 && !wrong.length, n + ' crafts, ' + doors.length + ' trapdoors ' + j(wrong));
  const w = 'minecraft:red_wool', t = 'minecraft:trapdoor';
  let r = yield* craft(dim, [grid(w, 'minecraft:blue_wool', t), grid(w, w, null), grid(w, w, 'minecraft:wooden_door'), grid(null, w, t), [w, G, I, R, CH, R, I, t, w]]);
  verdict('two colours, no trapdoor, a missing wool, chest and glass swapped: nothing comes out', r.got === 'nothing', j(r));
  r = yield* craft(dim, [[I, CH, w, R, G, R, w, t, I]]);
  verdict('the picture the other way round (left and right swapped) works too, as with the game\'s own recipes', r.got === '1x cp:vending_red', j(r));
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
