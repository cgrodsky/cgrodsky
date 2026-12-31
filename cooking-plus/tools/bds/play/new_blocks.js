// Play test: the blocks and items that came with v0.20.4 (Cam's models). Run on a real Bedrock Dedicated Server by:
//   run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/new_blocks.js
// verdicts: 31
// - the 170 placeable foods, the Slushy Maker, the Chocolate Fountain, the Air Fryer and the Knife Block are in
//   the game, can be put down and turned four ways; a player who puts one down gets it turned the way he looks
// - Chocolate Fountain: a tap switches it on; while it runs a tap with a strawberry / marshmallow / apple /
//   cookie in the hand dips ONE of them (Survival: one is used up; Creative: none; full pockets: the dipped one
//   lies at the player's feet); a tap with an empty hand or with Liquid Chocolate switches it off; a tap with
//   anything else leaves it running
// - Air Fryer: a tap switches it on and off
// - Slushy Maker (v0.20.5): an empty hand switches it on / off; Slushy Mixture fills both tanks and is used up; an
//   Empty Slushy Cup is filled from the tank that was tapped, only while it is on, and that tank goes down by one;
//   anything else does nothing; broken with slush in it, a little red and blue runs out and dries up by itself
// - Knife Block and the foods are ordinary blocks: a tap does nothing
// - the tap on a fountain does not also throw the egg in the hand; a tap another add-on refused switches nothing
// - the four crafting recipes from his files, made by the game itself in a Crafter block (how: a review found it -
//   `replaceitem block <x y z> slot.container <n> <item>` fills a Crafter, a redstone block on top makes it craft)
import { out, j, C, floor, spawn, cont, invMap, fmt, dropMap, clearDrops, st, start, world, system, ItemStack, GameMode, Direction } from './lib.js';
import { BlockPermutation, BlockTypes } from '@minecraft/server';
const T = { x: C.x, y: C.y, z: 6 };
const MACHINES = ['cp:slushy_maker', 'cp:chocolate_fountain', 'cp:air_fryer', 'cp:knife_block', 'cp:coffee', 'cp:water_filter',
  'cp:deep_fryer', 'cp:stand_mixer', 'cp:pasta_press', 'cp:waffle_iron', 'cp:popcorn_maker'];
const NEW_ITEMS = ['cp:marshmallow', 'cp:liquid_chocolate', 'cp:chocolate_dipped_strawberry', 'cp:chocolate_dipped_marshmallow', 'cp:chocolate_dipped_apple',
  'cp:chocolate_dipped_cookie', 'cp:liquid_sugar', 'cp:fruit_syrup', 'cp:ice', 'cp:slushy_mixture', 'cp:empty_slushy_cup', 'cp:straws', 'cp:red_slushy', 'cp:blue_slushy'];
const NEW_FOOD = ['cp:marshmallow', 'cp:chocolate_dipped_strawberry', 'cp:chocolate_dipped_marshmallow', 'cp:chocolate_dipped_apple', 'cp:chocolate_dipped_cookie', 'cp:red_slushy', 'cp:blue_slushy'];
// what goes into the chocolate -> what comes out (typed in here by hand, as he said it and as his zip's note lists it)
const DIPS = [['cp:strawberry', 'cp:chocolate_dipped_strawberry'], ['cp:marshmallow', 'cp:chocolate_dipped_marshmallow'], ['minecraft:apple', 'cp:chocolate_dipped_apple'],
  ['cp:apple', 'cp:chocolate_dipped_apple'], ['minecraft:cookie', 'cp:chocolate_dipped_cookie']];
const WAYS = ['north', 'south', 'east', 'west'];
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };
const knows = id => { try { new ItemStack(id, 1); return true; } catch (e) { return false; } };
const forms = [];
system.afterEvents.scriptEventReceive.subscribe(ev => { if (ev.id === 'cptest:form') forms.push(ev.message); });
// the tester pack plays a protection add-on for the player "Stranger" (as in protected.js)
world.beforeEvents.playerInteractWithBlock.subscribe(e => { try { if (e.player.name === 'Stranger' && e.block.typeId.startsWith('cp:')) e.cancel = true; } catch (err) { } });

function* run(dim) {
  floor(dim, C.x - 10, C.x + 10, 0, 16);
  yield 5;
  const cook = spawn(dim, 'Cook', GameMode.Survival), maker = spawn(dim, 'Maker', GameMode.Creative), stranger = spawn(dim, 'Stranger', GameMode.Survival);
  const all = [cook, maker, stranger];
  yield 20;
  const clearArea = () => { for (let x = C.x - 3; x <= C.x + 3; x++) for (let z = 3; z <= 11; z++) for (let y = C.y; y <= C.y + 2; y++) dim.setBlockType({ x, y, z }, 'minecraft:air'); };
  const put = function* (id) { clearArea(); yield 2; dim.setBlockType(T, id); clearDrops(dim); yield 2; };
  const isOn = () => { try { return dim.getBlock(T).permutation.getState('cp:on'); } catch (e) { return 'ERR ' + e; } };
  const has = who => { const m = invMap(who); for (const [id, n] of dropMap(dim)) m.set(id, (m.get(id) || 0) + n); return fmt(m); };
  // one tap on the block at T with `hand` ([id, n] or nothing) in the hand
  const tap = function* (who, hand, o) {
    o = o || {};
    all.forEach((p, i) => { if (p !== who) p.teleport({ x: C.x + 5.5 + i, y: C.y, z: 14.5 }, { rotation: { x: 0, y: 0 } }); });
    who.teleport({ x: C.x + 0.5, y: C.y, z: 8.5 }, { rotation: { x: 0, y: 180 } }); yield 6;
    if (!o.keep) { cont(who).clearAll(); if (hand) cont(who).setItem(0, new ItemStack(hand[0], hand[1])); }
    who.selectedSlotIndex = 0; who.lookAtBlock(T); yield 6; who.isSneaking = !!o.sneak; yield 3;
    forms.length = 0;
    try { who.startBuild(0); } catch (e) { out('startBuild threw ' + e); }
    yield 1; try { who.stopBuild(); } catch (e) { }
    yield 14; who.isSneaking = false; yield 2;
    return { on: isOn(), has: has(who), menus: forms.length, hand: (() => { const it = cont(who).getItem(0); return it ? it.amount + 'x ' + it.typeId : 'empty'; })() };
  };

  // ---- 1-3: what is in the game
  const placed = BlockTypes.getAll().map(t => t.id).filter(id => id.startsWith('cp:placed_')).sort();
  verdict('the 170 placeable foods are in the game, each as a block and as the thing to put it down with',
    placed.length === 170 && placed.every(knows) && MACHINES.every(knows), placed.length + ' blocks cp:placed_..., no item for: ' + j(placed.concat(MACHINES).filter(id => !knows(id))));
  const wrong = [];
  for (const id of MACHINES.concat(placed)) {
    for (const w of WAYS) {
      try {
        dim.setBlockType(T, 'minecraft:air');
        dim.getBlock(T).setPermutation(BlockPermutation.resolve(id, { 'minecraft:cardinal_direction': w }));
        const b = dim.getBlock(T);
        if (b.typeId !== id || b.permutation.getState('minecraft:cardinal_direction') !== w) wrong.push(id + ' ' + w + ' -> ' + st(dim, T));
      } catch (e) { wrong.push(id + ' ' + w + ' ' + e); }
    }
    if (wrong.length > 12) break;
  }
  verdict('every new block can stand turned each of the four ways (state read back)', wrong.length === 0, (MACHINES.length + placed.length) + ' blocks x 4 ways, wrong: ' + j(wrong));
  const food = id => { try { return !!new ItemStack(id, 1).getComponent('minecraft:food'); } catch (e) { return false; } };
  verdict('the new items are in the game (the 5 new foods and the 2 filled cups can be eaten / drunk; the sheet\'s Filtered Water was left out: the mod has his bucket)',
    NEW_ITEMS.every(knows) && NEW_FOOD.every(food) && !knows('cp:filtered_water') && knows('cp:filtered_water_bucket') && NEW_ITEMS.filter(food).length === NEW_FOOD.length,
    'missing: ' + j(NEW_ITEMS.filter(id => !knows(id))) + ' food: ' + j(NEW_ITEMS.filter(food)));

  // ---- 4-12: the Chocolate Fountain
  yield* put('cp:chocolate_fountain');
  const off0 = isOn();
  let r = yield* tap(cook, null);
  verdict('Chocolate Fountain: it stands switched off; a tap with an empty hand switches it on (no menu, nothing handed out)',
    off0 === false && r.on === true && r.menus === 0 && r.has === 'nothing', 'before ' + off0 + ' after ' + j(r));
  r = yield* tap(cook, ['cp:strawberry', 3]);
  verdict('while it runs: a tap with 3 strawberries dips ONE - 2 strawberries and 1 dipped strawberry, the fountain runs on',
    r.on === true && r.has === '1x cp:chocolate_dipped_strawberry, 2x cp:strawberry' && r.hand === '2x cp:strawberry' && r.menus === 0, j(r));
  const dips = [];
  for (const [inn, outt] of DIPS) { r = yield* tap(cook, [inn, 2]); dips.push([inn, r.on, r.has]); }
  verdict('strawberry, marshmallow, apple (Minecraft\'s and the Fridge\'s) and cookie each give their dipped food, one at a time',
    dips.every((d, i) => d[1] === true && d[2] === fmt(new Map([[DIPS[i][0], 1], [DIPS[i][1], 1]]))), j(dips));
  r = yield* tap(cook, ['cp:marshmallow', 1]);
  const again = yield* tap(cook, null, { keep: true });       // the dipped marshmallow is in the hand now: one more tap
  verdict('the last one of a stack: the dipped one takes its place in the hand - and a tap with it does not switch the fountain off',
    r.on === true && r.has === '1x cp:chocolate_dipped_marshmallow' && r.hand === '1x cp:chocolate_dipped_marshmallow' && again.on === true && again.has === r.has, j(r) + ' then: ' + j(again));
  const stick = yield* tap(cook, ['minecraft:stick', 4]), sword = yield* tap(cook, ['minecraft:diamond_sword', 1]);
  r = yield* tap(cook, null);
  verdict('while it runs a tap with something else (a stick, a sword) does nothing; a tap with an empty hand switches it off',
    stick.on === true && stick.has === '4x mc:stick' && sword.on === true && sword.has === '1x mc:diamond_sword' && r.on === false && r.has === 'nothing', j([stick, sword, r]));
  r = yield* tap(cook, ['cp:strawberry', 3]);
  verdict('switched off: a tap with strawberries switches it on and dips nothing', r.on === true && r.has === '3x cp:strawberry', j(r));
  cont(cook).clearAll(); for (let i = 1; i < cont(cook).size; i++) cont(cook).setItem(i, new ItemStack('minecraft:stone', 64));
  cont(cook).setItem(0, new ItemStack('cp:strawberry', 2));
  r = yield* tap(cook, null, { keep: true });
  const lying = fmt(dropMap(dim));
  verdict('full pockets: the dipped strawberry lies at the player\'s feet, nothing is lost', r.on === true && r.hand === '1x cp:strawberry' && lying === '1x cp:chocolate_dipped_strawberry', j(r.hand) + ' lying: ' + lying);
  clearDrops(dim);
  r = yield* tap(maker, ['cp:strawberry', 1]);
  verdict('Creative: the strawberry is not used up, a dipped one is handed out', r.on === true && r.has === '1x cp:chocolate_dipped_strawberry, 1x cp:strawberry', j(r));
  r = yield* tap(cook, ['minecraft:cobblestone', 5], { sneak: true });
  const built = [];
  for (let x = T.x - 1; x <= T.x + 1; x++) for (let y = T.y; y <= T.y + 1; y++) for (let z = T.z - 1; z <= T.z + 1; z++) { const b = dim.getBlock({ x, y, z }); if (b.typeId === 'minecraft:cobblestone') built.push(x + ',' + y + ',' + z); }
  verdict('sneak + a block in the hand builds against the fountain like against any block; the fountain stays as it is', r.on === true && built.length === 1 && r.hand === '4x minecraft:cobblestone', j(r) + ' built at ' + j(built));
  yield* put('cp:chocolate_fountain'); yield* tap(cook, null);
  const before = isOn();
  r = yield* tap(stranger, ['cp:strawberry', 3]);
  const r2 = yield* tap(stranger, null);
  verdict('a tap that another add-on refused (land protection) dips nothing and switches nothing', before === true && r.on === true && r.has === '3x cp:strawberry' && r2.on === true, j(r) + ' then empty hand: ' + j(r2));

  // ---- 13-15: the other blocks
  for (const [id, name] of [['cp:air_fryer', 'Air Fryer']]) {
    yield* put(id);
    const a = isOn(), b = (yield* tap(cook, null)), c = (yield* tap(cook, ['minecraft:bread', 2])), d = (yield* tap(maker, null));
    verdict(name + ': a tap switches it on, the next one off, the next one on - nothing is taken from the hand, no menu',
      a === false && b.on === true && c.on === false && c.has === '2x mc:bread' && d.on === true && b.menus + c.menus + d.menus === 0, j([a, b, c, d]));
  }
  // ---- the Slushy Maker
  const slush = () => { const p = dim.getBlock(T).permutation; return [p.getState('cp:on'), p.getState('cp:red'), p.getState('cp:blue')].join(' '); };
  const setS = (on, red, blue, way) => dim.getBlock(T).setPermutation(BlockPermutation.resolve('cp:slushy_maker', { 'cp:on': on, 'cp:red': red, 'cp:blue': blue, 'minecraft:cardinal_direction': way || 'north' }));
  // a tap on one tank: side -1 = the player's left, 1 = his right (he stands in front of the machine, that was put down looking `way`)
  const LOOK = { north: [0, -1, 180], south: [0, 1, 0], east: [1, 0, -90], west: [-1, 0, 90] };
  const tapSide = function* (who, hand, side, way, o) {
    const [dx, dz, yaw] = LOOK[way || 'north'], rx = -dz, rz = dx;      // r: the way to his right
    all.forEach((p, i) => { if (p !== who) p.teleport({ x: C.x + 5.5 + i, y: C.y, z: 14.5 }, { rotation: { x: 0, y: 0 } }); });
    who.teleport({ x: T.x + 0.5 - dx * 2, y: C.y, z: T.z + 0.5 - dz * 2 }, { rotation: { x: 0, y: yaw } }); yield 6;
    if (!(o && o.keep)) { cont(who).clearAll(); if (hand) cont(who).setItem(0, new ItemStack(hand[0], hand[1])); }
    who.selectedSlotIndex = 0; yield 2; clearDrops(dim);
    const at = { x: T.x + 0.5 - dx * 0.44 + rx * 0.25 * side, y: T.y + 0.6, z: T.z + 0.5 - dz * 0.44 + rz * 0.25 * side };
    who.lookAtLocation(at); yield 6;
    try { who.startBuild(0); } catch (e) { out('startBuild threw ' + e); }
    yield 1; try { who.stopBuild(); } catch (e) { }
    yield 12;
    return slush() + ' | ' + has(who);
  };
  yield* put('cp:slushy_maker'); setS(false, 0, 0);
  const s1 = [];
  for (const h of [null, null, ['minecraft:bread', 2], ['minecraft:stick', 1], ['cp:straws', 1], null, ['minecraft:bread', 2]]) s1.push(yield* tapSide(cook, h, -1));
  verdict('Slushy Maker: an empty hand switches it on and off without any mixture; bread, a stick, straws in the hand switch nothing',
    j(s1) === j(['true 0 0 | nothing', 'false 0 0 | nothing', 'false 0 0 | 2x mc:bread', 'false 0 0 | 1x mc:stick', 'false 0 0 | 1x cp:straws', 'true 0 0 | nothing', 'true 0 0 | 2x mc:bread']), j(s1));
  const s2 = [yield* tapSide(cook, ['cp:empty_slushy_cup', 2], -1), yield* tapSide(cook, ['cp:empty_slushy_cup', 2], 1)];
  verdict('Slushy Maker on but empty: a cup is not filled, nothing is taken', s2.every(r => r === 'true 0 0 | 2x cp:empty_slushy_cup'), j(s2));
  setS(false, 1, 3);
  const s3 = [yield* tapSide(cook, ['cp:slushy_mixture', 2], 1), yield* tapSide(cook, ['cp:slushy_mixture', 2], 1), yield* tapSide(cook, ['cp:empty_slushy_cup', 2], 1)];
  setS(true, 0, 4); s3.push(yield* tapSide(cook, ['cp:slushy_mixture', 1], -1)); setS(true, 2, 0); s3.push(yield* tapSide(maker, ['cp:slushy_mixture', 1], -1));
  verdict('Slushy Mixture fills both tanks (on or off) and one is used up (not in Creative); both full: none is used; switched off no cup is filled',
    j(s3) === j(['false 4 4 | 1x cp:slushy_mixture', 'false 4 4 | 2x cp:slushy_mixture', 'false 4 4 | 2x cp:empty_slushy_cup', 'true 4 4 | nothing', 'true 4 4 | 1x cp:slushy_mixture']), j(s3));
  const s4 = [];
  for (const way of WAYS) { setS(true, 4, 4, way); yield 2; for (const side of [-1, 1]) s4.push(way + (side < 0 ? ' left ' : ' right ') + (yield* tapSide(cook, ['cp:empty_slushy_cup', 2], side, way))); }
  verdict('a cup is filled from the tank that was tapped - left = red, right = blue, however the machine is turned - and only that tank goes down',
    s4.every((r, i) => r === WAYS[i >> 1] + (i % 2 ? ' right true 3 3 | 1x cp:blue_slushy, 1x cp:empty_slushy_cup' : ' left true 3 4 | 1x cp:empty_slushy_cup, 1x cp:red_slushy')), j(s4));
  setS(true, 4, 2);
  const s5 = []; cont(cook).clearAll();
  for (let i = 0; i < 5; i++) s5.push((yield* tapSide(cook, ['cp:empty_slushy_cup', 1], -1)));
  verdict('red gives four cups, then none; the blue tank keeps its slush', j(s5) === j(['true 3 2 | 1x cp:red_slushy', 'true 2 2 | 1x cp:red_slushy', 'true 1 2 | 1x cp:red_slushy', 'true 0 2 | 1x cp:red_slushy', 'true 0 2 | 1x cp:empty_slushy_cup']), j(s5));
  const s6 = [yield* tapSide(cook, ['cp:blue_slushy', 1], 1), yield* tapSide(maker, ['cp:empty_slushy_cup', 1], 1), yield* tapSide(stranger, ['cp:empty_slushy_cup', 1], 1), yield* tapSide(stranger, null, 1)];
  verdict('a filled cup is not filled again; Creative keeps the empty cup and gets a filled one; a refused tap (land protection) takes and switches nothing',
    j(s6) === j(['true 0 2 | 1x cp:blue_slushy', 'true 0 1 | 1x cp:blue_slushy, 1x cp:empty_slushy_cup', 'true 0 1 | 1x cp:empty_slushy_cup', 'true 0 1 | nothing']), j(s6));
  clearArea(); cont(cook).clearAll(); cont(cook).setItem(0, new ItemStack('cp:red_slushy', 1)); cook.selectedSlotIndex = 0; cook.teleport({ x: C.x + 0.5, y: C.y, z: 8.5 }, { rotation: { x: -60, y: 0 } }); yield 5;
  try { cook.useItemInSlot(0); } catch (e) { out('use threw ' + e); } yield 45; try { cook.stopUsingItem(); } catch (e) { } yield 3;
  verdict('a slushy can be drunk with a full stomach and leaves the empty cup', has(cook) === '1x cp:empty_slushy_cup', has(cook));
  // broken with slush in it
  const puddles = () => { const m = { red: [], blue: [] }; for (let x = C.x - 8; x <= C.x + 8; x++) for (let z = 0; z <= 14; z++) for (let y = C.y - 1; y <= C.y + 3; y++) { const b = dim.getBlock({ x, y, z }); if (b.typeId === 'cp:slush_spill') m[b.permutation.getState('cp:flavor')].push([x - T.x, y - T.y, z - T.z].join(',')); } return m; };
  const breakIt = function* (red, blue, way) {
    yield* put('cp:slushy_maker'); setS(true, red, blue, way); yield 2;
    all.forEach((p, i) => { if (p !== maker) p.teleport({ x: C.x + 5.5 + i, y: C.y, z: 14.5 }, { rotation: { x: 0, y: 0 } }); });
    maker.teleport({ x: C.x + 0.5, y: C.y, z: 9.5 }, { rotation: { x: 0, y: 180 } }); cont(maker).clearAll(); yield 20;
    maker.lookAtBlock(T); yield 3; try { maker.breakBlock(T); } catch (e) { out('breakBlock threw ' + e); }
    yield 3; const first = puddles(); yield 30; return [dim.getBlock(T).typeId, first, puddles()];
  };
  const b1 = yield* breakIt(4, 4, 'north'), b2 = [];
  verdict('broken full: red runs out to the left, blue to the right, first one block each, then four each', b1[0] !== 'cp:slushy_maker' && j(b1[1]) === j({ red: ['-1,0,0'], blue: ['1,0,0'] }) && b1[2].red.length === 4 && b1[2].blue.length === 4, j(b1));
  yield 130; const dry = puddles(), lies = dropMap(dim).get('cp:slush_spill') || 0;
  verdict('the puddles are gone by themselves after a few seconds and leave nothing', dry.red.length + dry.blue.length === 0 && lies === 0, j(dry) + ' items ' + lies);
  b2.push(yield* breakIt(0, 0, 'north')); b2.push(yield* breakIt(1, 0, 'south')); yield 140;
  verdict('broken empty nothing runs out; with one cup of red left one red puddle, on the other side when it is turned round', j(b2[0][2]) === j({ red: [], blue: [] }) && j(b2[1][2]) === j({ red: ['1,0,0'], blue: [] }), j(b2));
  yield* put('cp:slushy_maker'); setS(true, 2, 2, 'north'); maker.teleport({ x: C.x + 6.5, y: C.y, z: 14.5 }); yield 2;
  dim.createExplosion({ x: T.x + 0.5, y: T.y + 1.6, z: T.z + 0.5 }, 2, { breaksBlocks: true }); yield 30;
  const boom = [dim.getBlock(T).typeId, puddles()]; floor(dim, C.x - 10, C.x + 10, 0, 16); yield 140; const gone = puddles();
  verdict('blown up it runs out too, and dries up', boom[0] !== 'cp:slushy_maker' && boom[1].red.length + boom[1].blue.length > 0 && gone.red.length + gone.blue.length === 0, j(boom) + ' later ' + j(gone));
  clearDrops(dim);
  const plain = [];
  for (const id of ['cp:knife_block', 'cp:deep_fryer', 'cp:popcorn_maker', 'cp:placed_burger', 'cp:placed_cappuccino', 'cp:placed_smoothie', 'cp:placed_honey_jar']) {
    yield* put(id); const s0 = st(dim, T); r = yield* tap(cook, null); plain.push([id, s0 === st(dim, T), r.menus, r.has]);
  }
  verdict('Knife Block and placeable foods are ordinary blocks: a tap with an empty hand changes nothing and opens nothing', plain.every(p => p[1] && p[2] === 0 && p[3] === 'nothing'), j(plain));

  // ---- 16: the thing in the hand is not used by the tap
  const eggs = [];
  for (const [id, on] of [['cp:chocolate_fountain', true], ['cp:slushy_maker', false], ['cp:knife_block', null]]) {
    yield* put(id); if (on) dim.getBlock(T).setPermutation(dim.getBlock(T).permutation.withState('cp:on', true));
    all.forEach((p, i) => { if (p !== cook) p.teleport({ x: C.x + 5.5 + i, y: C.y, z: 14.5 }, { rotation: { x: 0, y: 0 } }); });
    cook.teleport({ x: C.x + 0.5, y: C.y, z: 8.5 }, { rotation: { x: 0, y: 180 } }); yield 6;
    cont(cook).clearAll(); cont(cook).setItem(0, new ItemStack('minecraft:egg', 16)); cook.selectedSlotIndex = 0; cook.lookAtBlock(T); yield 8;
    let use; try { use = cook.useItemInSlot(0); } catch (e) { use = 'THREW ' + e; }
    yield 3; try { cook.stopUsingItem(); } catch (e) { } yield 8;
    const it = cont(cook).getItem(0); eggs.push([id, it ? it.amount : 0]);
    for (const e of dim.getEntities({ excludeTypes: ['minecraft:player'] })) { try { e.remove(); } catch (er) { } }
  }
  verdict('"use" with eggs in the hand while looking at the fountain or the Slushy Maker throws nothing; at the Knife Block (an ordinary block) the egg flies as always',
    eggs[0][1] === 16 && eggs[1][1] === 16 && eggs[2][1] === 15, j(eggs));

  // ---- 17: a player puts one down: it is turned the way the player looks
  const looks = [];
  for (const [way, yaw, dx, dz] of [['north', 180, 0, -1], ['south', 0, 0, 1], ['east', -90, 1, 0], ['west', 90, -1, 0]]) {
    for (const id of ['cp:slushy_maker', 'cp:placed_honey_jar']) {
      clearArea(); yield 2;
      all.forEach((p, i) => { if (p !== maker) p.teleport({ x: C.x + 5.5 + i, y: C.y, z: 14.5 }, { rotation: { x: 0, y: 0 } }); });
      maker.teleport({ x: C.x + 0.5, y: C.y, z: 7.5 }, { rotation: { x: 30, y: yaw } }); yield 8;
      cont(maker).clearAll(); cont(maker).setItem(0, new ItemStack(id, 1)); maker.selectedSlotIndex = 0; yield 2;
      const F = { x: C.x + dx, y: C.y - 1, z: 7 + dz }, up = { x: F.x, y: C.y, z: F.z };
      let did; try { did = maker.useItemInSlotOnBlock(0, F, Direction.Up); } catch (e) { did = 'THREW ' + e; }
      yield 6;
      let got; try { const b = dim.getBlock(up); got = b.typeId === id ? b.permutation.getState('minecraft:cardinal_direction') : b.typeId; } catch (e) { got = 'ERR ' + e; }
      looks.push([id, way, got]);
    }
  }
  verdict('a player puts a block down: it stands turned the way the player looks (north, south, east, west)', looks.every(l => l[1] === l[2]), j(looks));

  // ---- 18-19: breaking them
  const broke = [];
  for (const [id, on] of [['cp:slushy_maker', true], ['cp:chocolate_fountain', true], ['cp:placed_burger', null], ['cp:knife_block', null]]) {
    yield* put(id); if (on) dim.getBlock(T).setPermutation(dim.getBlock(T).permutation.withState('cp:on', true));
    all.forEach((p, i) => p.teleport({ x: C.x + 5.5 + i, y: C.y, z: 14.5 }, { rotation: { x: 0, y: 0 } })); yield 4;
    clearDrops(dim);
    try { dim.runCommand('setblock ' + T.x + ' ' + T.y + ' ' + T.z + ' air destroy'); } catch (e) { broke.push([id, 'ERR ' + e]); continue; }
    yield 6; broke.push([id, fmt(dropMap(dim))]); clearDrops(dim);
  }
  verdict('broken, each drops itself (a running Slushy Maker or fountain too)', broke.every(b => b[1] === '1x ' + b[0]), j(broke));
  yield* put('cp:chocolate_fountain');
  const a1 = yield* tap(cook, ['minecraft:stick', 2]), a2 = yield* tap(cook, ['cp:liquid_chocolate', 2]), a3 = yield* tap(cook, ['cp:liquid_chocolate', 2]);
  verdict('switched off, a tap with anything (a stick) switches it on; Liquid Chocolate switches it off and on like an empty hand, and none is used up',
    a1.on === true && a1.has === '2x mc:stick' && a2.on === false && a2.has === '2x cp:liquid_chocolate' && a3.on === true && a3.has === '2x cp:liquid_chocolate', j([a1, a2, a3]));
  // ---- 21: his crafting recipes
  all.forEach((p, i) => p.teleport({ x: C.x + 5.5 + i, y: C.y, z: 14.5 }, { rotation: { x: 0, y: 0 } })); yield 4;
  const I = 'minecraft:iron_ingot', R = 'minecraft:redstone', K = 'minecraft:cobblestone', S = 'minecraft:stick', P = 'minecraft:oak_planks', _ = null;
  const CRAFTS = [                                             // [what, the nine places of the grid, what must come out]
    ['Hot Plate (III / IRI / CCC)', [I, I, I, I, R, I, K, K, K], '1x cp:hot_plate'],
    ['Machete ("  I" / " I " / "S  ")', [_, _, I, _, I, _, S, _, _], '1x cp:machete'],
    ['Garlic Bread (ciabatta, butter, garlic)', ['cp:placed_ciabatta', 'cp:butter', 'cp:garlic', _, _, _, _, _, _], '2x cp:garlic_bread'],
    // (the milk bucket is used up: the game refuses a second kind of result - the empty bucket - in a recipe "in any order")
    ['Tiramisu (brioche, espresso, milk, cocoa beans, sugar)', ['cp:placed_brioche', 'cp:placed_espresso', 'minecraft:milk_bucket', 'minecraft:cocoa_beans', 'minecraft:sugar', _, _, _, _], '1x cp:placed_tiramisu'],
    ['Empty Slushy Cup (his picture: a bottle over three quartz slabs)', [_, _, _, _, 'minecraft:glass_bottle', _, 'minecraft:quartz_slab', 'minecraft:quartz_slab', 'minecraft:quartz_slab'], '16x cp:empty_slushy_cup'],
    ['the same with smooth quartz slabs', [_, _, _, _, 'minecraft:glass_bottle', _, 'minecraft:smooth_quartz_slab', 'minecraft:smooth_quartz_slab', 'minecraft:smooth_quartz_slab'], '16x cp:empty_slushy_cup'],
    ['control: sticks from two planks (a recipe of the game)', [_, P, _, _, P, _, _, _, _], '4x mc:stick'],
    ['control: Garlic Bread without the garlic', ['cp:placed_ciabatta', 'cp:butter', _, _, _, _, _, _, _], 'nothing'],
    ['control: Tiramisu without the espresso', ['cp:placed_brioche', 'minecraft:milk_bucket', 'minecraft:cocoa_beans', 'minecraft:sugar', _, _, _, _, _], 'nothing'],
  ];
  const made = [];
  for (const [name, grid, want] of CRAFTS) {
    clearArea(); yield 2; clearDrops(dim);
    dim.setBlockType(T, 'minecraft:crafter'); yield 4;
    const filled = grid.map((id, i) => { if (!id) return 1; try { return dim.runCommand('replaceitem block ' + T.x + ' ' + T.y + ' ' + T.z + ' slot.container ' + i + ' ' + id + ' 1').successCount; } catch (e) { return 'ERR ' + String(e).slice(0, 60); } });
    yield 4; dim.setBlockType({ x: T.x, y: T.y + 1, z: T.z }, 'minecraft:redstone_block'); yield 30;
    const got = fmt(dropMap(dim)).split(', ').sort().join(', ');
    clearDrops(dim); dim.setBlockType({ x: T.x, y: T.y + 1, z: T.z }, 'minecraft:air'); yield 2;
    try { dim.runCommand('setblock ' + T.x + ' ' + T.y + ' ' + T.z + ' air destroy'); } catch (e) { }
    yield 6;                                                   // what is still inside the Crafter drops with it
    made.push([name, got, want, filled.every(f => f === 1) ? 'filled' : 'NOT filled: ' + j(filled), 'left inside: ' + fmt(dropMap(dim)).split(', ').filter(x => x !== '1x mc:crafter').sort().join(', ')]);
    clearDrops(dim);
  }
  clearArea();
  verdict('the game crafts his four recipes - Hot Plate, Machete, 2 Garlic Bread, Tiramisu - and the cups, and not without an ingredient; nothing stays in the grid after a craft',
    made.every(m => m[1] === m[2] && m[3] === 'filled' && (m[2] === 'nothing') === (m[4] !== 'left inside: ')), j(made.map(m => m.slice(0, 2).concat(m.slice(3)))));
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
