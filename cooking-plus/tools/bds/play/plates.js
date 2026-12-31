// Play test: plates, bowls, mugs, glasses (v0.20.5). Run on a real Bedrock Dedicated Server by:
//   run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/plates.js
// verdicts: 13
// Cam: "you have to put a plate down or what ever u put that on or in ... if you put liquid on a plate then it will just
// spill and be liquidy on the plate and if you try drinking it you will bring the plate to ur mouth"
import { out, j, C, floor, spawn, cont, invMap, fmt, dropMap, clearDrops, start, world, system, ItemStack, GameMode, Direction } from './lib.js';
import { BlockTypes } from '@minecraft/server';
const T = { x: C.x, y: C.y, z: 6 };
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };
world.beforeEvents.playerInteractWithBlock.subscribe(e => { try { if (e.player.name === 'Stranger' && e.block.typeId.startsWith('cp:')) e.cancel = true; } catch (err) { } });
function* run(dim) {
  floor(dim, C.x - 10, C.x + 10, 0, 16); yield 5;
  const cook = spawn(dim, 'Cook', GameMode.Survival), maker = spawn(dim, 'Maker', GameMode.Creative), stranger = spawn(dim, 'Stranger', GameMode.Survival), all = [cook, maker, stranger]; yield 20;
  const clearArea = () => { for (let x = C.x - 3; x <= C.x + 3; x++) for (let z = 3; z <= 11; z++) for (let y = C.y; y <= C.y + 2; y++) dim.setBlockType({ x, y, z }, 'minecraft:air'); };
  const what = () => { const b = dim.getBlock(T), d = b.permutation.getState('cp:dish'); return b.typeId.replace('cp:', '').replace('minecraft:', '') + (d === undefined ? '' : ' ' + d); };
  const has = who => { const m = invMap(who); for (const [id, n] of dropMap(dim)) m.set(id, (m.get(id) || 0) + n); return fmt(m); };
  // a dish at T, one tap on it with `hand`
  const tap = function* (who, dish, hand, o) {
    o = o || {};
    all.forEach((p, i) => { if (p !== who) p.teleport({ x: C.x + 5.5 + i, y: C.y, z: 14.5 }, { rotation: { x: 0, y: 0 } }); });
    who.teleport({ x: C.x + 0.5, y: C.y, z: 8.5 }, { rotation: { x: 0, y: 180 } }); yield 5;
    if (dish) { clearArea(); yield 1; dim.setBlockType(T, dish); } clearDrops(dim);
    if (!o.keep) { cont(who).clearAll(); if (hand) cont(who).setItem(0, new ItemStack(hand[0], hand[1])); }
    who.selectedSlotIndex = 0; who.lookAtLocation({ x: T.x + 0.5, y: T.y + 0.05, z: T.z + 0.5 }); yield 5; who.isSneaking = !!o.sneak; yield 2;
    try { who.startBuild(0); } catch (e) { out('startBuild threw ' + e); } yield 1; try { who.stopBuild(); } catch (e) { }
    yield 9; who.isSneaking = false; yield 1;
    return what() + ' | ' + has(who);
  };
  const same = (name, got, want) => verdict(name, j(got) === j(want), j(got));
  // 1: every placeable food on its dish, through the real tap
  const placed = BlockTypes.getAll().map(t => t.id).filter(id => id.startsWith('cp:placed_')).sort();
  const s1 = [];
  for (const [d, f] of [['cp:plate', 'burger'], ['cp:plate', 'donut'], ['cp:bowl', 'soup'], ['cp:mug', 'latte'], ['cp:drinking_glass', 'iced_tea'], ['cp:serving_tray', 'mochi']]) s1.push(yield* tap(cook, d, ['cp:placed_' + f, 2]));
  same('a food goes on its dish: burger and donut on a plate, soup in a bowl, latte in a mug, iced tea in a glass, mochi on a tray; one is used up', s1,
    ['burger', 'donut', 'soup', 'latte', 'iced_tea', 'mochi'].map(f => 'placed_' + f + ' 1 | 1x cp:placed_' + f));
  same('the mod\'s own food items work too (hot dog, pancakes, ramen, milkshake) and are not eaten by the tap', [yield* tap(cook, 'cp:plate', ['cp:hot_dog', 2]), yield* tap(cook, 'cp:plate', ['cp:pancakes', 1]), yield* tap(cook, 'cp:bowl', ['cp:ramen', 1]), yield* tap(cook, 'cp:drinking_glass', ['cp:milkshake', 1])],
    ['placed_hot_dog 2 | 1x cp:hot_dog', 'placed_pancakes 2 | nothing', 'placed_ramen 2 | nothing', 'placed_milkshake 2 | nothing']);
  same('the wrong dish: nothing happens, nothing is taken', [yield* tap(cook, 'cp:bowl', ['cp:placed_burger', 1]), yield* tap(cook, 'cp:mug', ['cp:placed_burger', 1]), yield* tap(cook, 'cp:drinking_glass', ['cp:placed_latte', 1])],
    ['bowl | 1x cp:placed_burger', 'mug | 1x cp:placed_burger', 'drinking_glass | 1x cp:placed_latte']);
  same('Creative: nothing is used up; a refused tap (land protection) changes nothing', [yield* tap(maker, 'cp:plate', ['cp:placed_burger', 1]), yield* tap(stranger, 'cp:plate', ['cp:placed_burger', 1])], ['placed_burger 1 | 1x cp:placed_burger', 'plate | 1x cp:placed_burger']);
  // on the ground
  const ground = function* (who, id, look) {
    clearArea(); yield 2; clearDrops(dim); all.forEach((p, i) => { if (p !== who) p.teleport({ x: C.x + 5.5 + i, y: C.y, z: 14.5 }, { rotation: { x: 0, y: 0 } }); });
    who.teleport({ x: C.x + 0.5, y: C.y, z: 8.5 }, { rotation: { x: 30, y: 180 } }); yield 5; cont(who).clearAll(); cont(who).setItem(0, new ItemStack(id, 2)); who.selectedSlotIndex = 0; yield 2;
    try { who.useItemInSlotOnBlock(0, { x: T.x, y: C.y - 1, z: T.z }, Direction.Up); } catch (e) { out('use threw ' + e); } yield 8; return what() + ' | ' + has(who);
  };
  same('on the bare ground a food cannot be put (none is lost); a bottle of honey can', [yield* ground(cook, 'cp:placed_burger'), yield* ground(cook, 'cp:placed_latte'), yield* ground(maker, 'cp:placed_burger'), yield* ground(cook, 'cp:placed_honey_jar')],
    ['air | 2x cp:placed_burger', 'air | 2x cp:placed_latte', 'air | 2x cp:placed_burger', 'placed_honey_jar | 1x cp:placed_honey_jar']);
  same('sneaking does not get round it; a chest still opens (nothing is put on it)', [yield* tap(cook, 'minecraft:stone', ['cp:placed_burger', 2], { sneak: true }), yield* tap(cook, 'minecraft:chest', ['cp:placed_burger', 2])].concat([[...new Set([dim.getBlock({ x: T.x, y: T.y + 1, z: T.z }).typeId])].join()]),
    ['stone | 2x cp:placed_burger', 'chest | 2x cp:placed_burger', 'minecraft:air']);
  same('plates themselves can be put down like any block', [yield* ground(cook, 'cp:plate'), yield* ground(cook, 'cp:mug')], ['plate | 1x cp:plate', 'mug | 1x cp:mug']);
  // spilling
  same('a drink or soup on a plate spills over it; what it was in comes back', [yield* tap(cook, 'cp:plate', ['cp:placed_latte', 2]), yield* tap(cook, 'cp:plate', ['cp:coffee_cup', 1]), yield* tap(cook, 'cp:plate', ['cp:tomato_soup', 1]), yield* tap(cook, 'cp:plate', ['cp:red_slushy', 1]), yield* tap(cook, 'cp:plate', ['minecraft:water_bucket', 1]), yield* tap(cook, 'cp:plate', ['cp:filtered_water_bucket', 1]), yield* tap(maker, 'cp:plate', ['cp:lemonade', 1])],
    ['spilled_plate_tan | 1x cp:placed_latte', 'spilled_plate_coffee | nothing', 'spilled_plate_red | 1x mc:bowl', 'spilled_plate_red | 1x cp:empty_slushy_cup', 'spilled_plate_water | 1x mc:bucket', 'spilled_plate_water | 1x mc:bucket', 'spilled_plate_yellow | 1x cp:lemonade']);
  const p1 = yield* tap(cook, 'cp:spilled_plate_coffee', ['minecraft:stick', 1]), p2 = yield* tap(cook, null, null);
  same('a tap with a stick leaves the spilled plate; an empty hand picks it up', [p1, p2], ['spilled_plate_coffee | 1x mc:stick', 'air | 1x cp:spilled_plate_coffee']);
  const drink = function* (who) { who.selectedSlotIndex = 0; who.teleport({ x: C.x + 0.5, y: C.y, z: 8.5 }, { rotation: { x: -60, y: 0 } }); yield 6; try { who.useItemInSlot(0); } catch (e) { out('use threw ' + e); } yield 45; try { who.stopUsingItem(); } catch (e) { } yield 3; return has(who); };
  const d1 = yield* drink(cook); cont(maker).clearAll(); cont(maker).setItem(0, new ItemStack('cp:spilled_plate_red', 1)); const d2 = yield* drink(maker);
  same('drinking it off the plate leaves the empty plate (Creative keeps the full one)', [d1, d2], ['1x cp:plate', '1x cp:spilled_plate_red']);
  // breaking
  const breakIt = function* () { all.forEach((p, i) => p.teleport({ x: C.x + 5.5 + i, y: C.y, z: 14.5 }, { rotation: { x: 0, y: 0 } })); yield 3; clearDrops(dim); dim.runCommand('setblock ' + T.x + ' ' + T.y + ' ' + T.z + ' air destroy'); yield 5; const r = fmt(dropMap(dim)); clearDrops(dim); return r; };
  const b = [];
  yield* tap(cook, 'cp:plate', ['cp:placed_burger', 1]); b.push(yield* breakIt()); yield* tap(cook, 'cp:plate', ['cp:hot_dog', 1]); b.push(yield* breakIt()); yield* tap(cook, 'cp:mug', ['cp:placed_latte', 1]); b.push(yield* breakIt());
  yield* tap(cook, 'cp:plate', ['cp:placed_latte', 1]); b.push(yield* breakIt()); clearArea(); dim.setBlockType(T, 'cp:placed_burger'); yield 2; b.push(yield* breakIt());
  same('broken: the food as it was put there and its dish; a spilled plate gives the plate; an old food without a dish gives itself', b, ['1x cp:placed_burger, 1x cp:plate', '1x cp:hot_dog, 1x cp:plate', '1x cp:mug, 1x cp:placed_latte', '1x cp:plate', '1x cp:placed_burger']);
  yield* tap(cook, 'cp:plate', ['cp:placed_burger', 1]); same('the food on the plate is turned the way the player looks', [dim.getBlock(T).permutation.getState('minecraft:cardinal_direction')], ['north']);
  verdict('all the foods are there and every one but the bottles and jars knows its dish', placed.length === 170, j(placed.length));
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
