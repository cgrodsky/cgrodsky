// Play test: what UPDATING the add-on does to a world. Run on a real Bedrock Dedicated Server by:
//   OLD_ADDON=<the older cooking-plus.mcaddon> run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/update.js
// starts: 2
// needs: OLD_ADDON
// verdicts: 2 11
// (the older file: e.g. `git show <commit>:cooking-plus.mcaddon > old.mcaddon`).
// The first start runs with the OLDER file: the tester puts down every block of the mod, leaves six machines
// in the middle of a movement and fills a chest with the mod's food. The server is stopped, the NEW add-on's
// files are put where the old ones were (the world's own pack list is not touched - it still names the old
// version), and the second start looks at the same world:
//   - the world runs the new version (it knows an item that only the new one has)
//   - every block still stands, as the same block, on the picture it was left on
//   - the chest still holds the food
//   - the machines left in the middle of a movement (the older version had no way back for them) go back to
//     rest by themselves as soon as a player is near, and a tap then moves them the new way
// Why this matters: v0.20.3 gave the moving machines 16 pictures instead of 5 (block state "cp:anim").
import { out, j, C, floor, spawn, menuKit, st, start, world, system, ItemStack, GameMode } from './lib.js';
import { BlockPermutation } from '@minecraft/server';
const BLOCKS = ['cp:blender', 'cp:bowl', 'cp:cocoa_leaves', 'cp:cocoa_log', 'cp:cocoa_pod_block', 'cp:coffee', 'cp:drinking_glass', 'cp:fridge', 'cp:hot_plate', 'cp:microwave',
  'cp:mug', 'cp:oven', 'cp:plate', 'cp:sauce_boat', 'cp:serving_tray', 'cp:teapot', 'cp:toaster', 'cp:vending', 'cp:water_filter'];
// six machines left in the middle of a movement (the old version knew the pictures 0..4), where the player can reach them
const MID = [['cp:fridge', 4, -2, 6], ['cp:microwave', 2, 0, 6], ['cp:teapot', 3, 2, 6], ['cp:toaster', 4, -2, 10], ['cp:oven', 3, 0, 10], ['cp:blender', 2, 2, 10]];   // (not picture 1: the new movement starts with 1, the test could not tell the two apart)
const ROUNDS = { 'cp:microwave': 3, 'cp:toaster': 3, 'cp:oven': 4, 'cp:teapot': 5, 'cp:blender': 5 };
const FOOD = [['cp:hot_dog', 3], ['cp:tea', 1], ['cp:bread_loaf', 5], ['cp:ketchup', 2]];
// Since v0.20.4 the Coffee Machine and the Water Filter are his models and turn to face the player. One that an
// older version put down had no such state: it must come back as the same block, not turned ("south").
// The same since v0.20.5 for the four dishes, since v0.20.6 for the Vending Machine.
const TURNS = ['cp:coffee', 'cp:water_filter', 'cp:bowl', 'cp:drinking_glass', 'cp:mug', 'cp:plate', 'cp:vending'];
const kept = s => TURNS.includes(s) ? s + '{"minecraft:cardinal_direction":"south"}' : s;
const NEW_ITEM = 'cp:soda_can';                          // only v0.20.6 and later have it (OLD_ADDON must be older than that)
// Blocks only v0.20.4 has (an older OLD_ADDON: left out). v0.20.5 gave them more states: they must keep the ones they had.
const LATER = [['cp:placed_burger', {}], ['cp:placed_latte', {}], ['cp:placed_smoothie', {}], ['cp:slushy_maker', { 'cp:on': true }], ['cp:slushy_maker', { 'cp:on': false }], ['cp:chocolate_fountain', { 'cp:on': true }], ['cp:knife_block', {}]];
const laterAt = i => ({ x: C.x - 9 + i * 2, y: C.y, z: 0 });
const states = b => b.permutation.getAllStates();
const CHEST = { x: C.x + 6, y: C.y, z: 8 };
const rowAt = i => ({ x: C.x - 9 + i, y: C.y, z: 2 });
const midAt = m => ({ x: C.x + m[2], y: C.y, z: m[3] });
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };
const knows = id => { try { new ItemStack(id, 1); return true; } catch (e) { return false; } };
const chestList = dim => { const c = dim.getBlock(CHEST).getComponent('minecraft:inventory').container; const l = []; for (let i = 0; i < c.size; i++) { const it = c.getItem(i); if (it) l.push([it.typeId, it.amount]); } return l; };
const count = (from, to) => { const r = []; for (let v = from; from <= to ? v <= to : v >= to; v += from <= to ? 1 : -1) r.push(v); return r; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

function* run(dim) {
  const second = world.getDynamicProperty('update:phase') === 1;
  floor(dim, C.x - 10, C.x + 10, 0, 16);
  yield 5;
  if (!second) {
    out('FIRST START (the older add-on): put down every block, leave machines mid-movement, fill a chest');
    verdict('the first start runs the OLDER version (it does not know ' + NEW_ITEM + ' yet)', !knows(NEW_ITEM), 'knows it: ' + knows(NEW_ITEM));
    const notThere = [];
    BLOCKS.forEach((id, i) => { try { dim.setBlockType(rowAt(i), id); } catch (e) { notThere.push(id); } });
    for (const m of MID) { dim.setBlockType(midAt(m), m[0]); dim.getBlock(midAt(m)).setPermutation(BlockPermutation.resolve(m[0], { 'cp:anim': m[1] })); }
    const later = LATER.map(([id, how], i) => { if (!knows(id)) return null; dim.getBlock(laterAt(i)).setPermutation(BlockPermutation.resolve(id, { ...how, 'minecraft:cardinal_direction': 'east' })); return states(dim.getBlock(laterAt(i))); });
    dim.setBlockType(CHEST, 'minecraft:chest');
    yield 5;
    const c = dim.getBlock(CHEST).getComponent('minecraft:inventory').container;
    FOOD.forEach(([id, n], i) => c.setItem(i, new ItemStack(id, n)));
    yield 20;
    const left = { row: BLOCKS.map((id, i) => st(dim, rowAt(i))), mid: MID.map(m => st(dim, midAt(m))), chest: chestList(dim), later };
    verdict('every block of the mod stands, and the six machines are on the pictures they were left on',
      notThere.length === 0 && left.row.every((s, i) => s.startsWith(BLOCKS[i])) && MID.every((m, i) => left.mid[i].startsWith(m[0]) && left.mid[i].includes('"cp:anim":' + m[1])) && same(left.chest.map(String), FOOD.map(String)),
      'not in this version: ' + j(notThere) + ' | ' + j(left));
    world.setDynamicProperty('update:left', JSON.stringify(left)); world.setDynamicProperty('update:phase', 1);
    out('RESULT pass=' + pass + ' fail=' + fail);
    return;
  }

  out('SECOND START (the new add-on, put where the old one was)');
  const left = JSON.parse(world.getDynamicProperty('update:left'));
  yield 40;                                                 // (nobody is in the world yet: the new version leaves everything as it finds it)
  verdict('the world now runs the NEW version (it knows ' + NEW_ITEM + ')', knows(NEW_ITEM), 'knows it: ' + knows(NEW_ITEM));
  const want = left.row.map(kept);
  const now = { row: BLOCKS.map((id, i) => st(dim, rowAt(i))), mid: MID.map(m => st(dim, midAt(m))), chest: chestList(dim) };
  const laterKept = LATER.map(([id], i) => { const b = dim.getBlock(laterAt(i)), o = left.later[i]; return !o || (b.typeId === id && Object.keys(o).every(k => b.permutation.getState(k) === o[k])); });
  verdict('every block still stands, as the same block and in the same state (one that turns to face the player only now: not turned)', same(now.row, want) && laterKept.every(Boolean), 'blocks of v0.20.4: ' + (left.later.some(Boolean) ? j(laterKept) + ' ' + j(LATER.map((l, i) => left.later[i] && states(dim.getBlock(laterAt(i))))) : 'not in the older file') + ' | ' + j(now.row.map((s, i) => s === left.row[i] ? 'same' : left.row[i] + ' -> ' + s)));
  verdict('the six machines left in the middle of a movement are still on the picture they were left on (nobody is in the world yet)', same(now.mid, left.mid), j(now.mid.map((s, i) => s === left.mid[i] ? s : left.mid[i] + ' -> ' + s)));
  verdict('the chest still holds the mod\'s food', same(now.chest.map(String), left.chest.map(String)), j(now.chest));

  // a player joins: the machines the older version left standing in the middle of a movement come to rest by themselves
  const seen = MID.map(() => []);
  const hs = system.runInterval(() => { MID.forEach((m, i) => { try { seen[i].push(dim.getBlock(midAt(m)).permutation.getState('cp:anim')); } catch (e) { seen[i].push('?'); } }); }, 1);
  const cook = spawn(dim, 'Cook', GameMode.Survival);
  yield 60;
  system.clearRun(hs);
  // each stands on its picture for a moment (the mod looks once a second) and then goes to rest picture by picture - never a
  // jump: the Fridge door shuts from as far as it is open, the others play their round to its end
  const ways = MID.map(m => m[0] === 'cp:fridge' ? count(m[1] - 1, 0) : (m[1] >= 14 ? [0] : count(m[1] + 1, 14).concat([0])));
  const setOff = MID.map((m, i) => seen[i].findIndex(v => v !== m[1]));
  const rested = MID.map((m, i) => { const l = seen[i], go = setOff[i], way = ways[i];
    return go > 0 && go + way.length <= 45 && same(l.slice(go, go + way.length), way) && l.slice(go + way.length).every(v => v === 0); });
  const blocksNow = BLOCKS.map((id, i) => st(dim, rowAt(i)));
  verdict('a player joins: within 45 ticks the six machines have come to rest by themselves - picture by picture, no jump (the door shuts, a round is played to its end) - and no other block changed',
    rested.every(Boolean) && same(blocksNow, want), j(MID.map((m, i) => m[0] + ': ' + m[1] + ' for ' + setOff[i] + ' ticks, then ' + (rested[i] ? ways[i].length + ' pictures to rest' : j(seen[i].slice(0, 60))))) + ' | other blocks the same: ' + same(blocksNow, want));

  // a tap on each of them: it moves the new way and comes to rest
  for (const m of MID) {
    const at = midAt(m), K = menuKit(dim, at, [cook]);
    K.pockets(cook, []);
    const list = [];
    const h = system.runInterval(() => { try { list.push(dim.getBlock(at).permutation.getState('cp:anim')); } catch (e) { list.push('?'); } }, 1);
    yield* K.tap(cook, []);
    yield 110;
    system.clearRun(h);
    const from = list.findIndex(v => v !== 0); let to = list.length - 1; while (to >= 0 && list[to] === 0) to--;
    const mv = from < 0 ? [] : list.slice(from, to + 1);
    let want = [];
    if (m[0] === 'cp:fridge') want = count(1, 15).concat(new Array(45).fill(15), count(14, 1));
    else { for (let i = 0; i < ROUNDS[m[0]] - 1; i++) want = want.concat(count(1, 15)); want = want.concat(count(1, 14)); }
    verdict(m[0] + ' (left on picture ' + m[1] + ' by the older version, at rest again by now): a tap moves it through the new pictures and it comes to rest',
      from > 0 && same(mv, want) && list.length - 1 - to >= 20 && st(dim, at).includes('"cp:anim":0'), 'moved for ' + mv.length + ' ticks, highest picture ' + Math.max(...mv, 0) + ', now ' + st(dim, at));
  }
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
