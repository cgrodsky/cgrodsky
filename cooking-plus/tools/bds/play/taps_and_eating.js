// Play test for the tap rules (since v0.20), run by run_play.sh on a real Bedrock Dedicated Server:
// verdicts: 21
//   not sneaking            = the machine takes the tap: its menu opens, nothing in the hand is placed, poured or eaten
//   sneak + item in hand    = the machine is a normal block (build against it / eat)
//   sneak + empty hand      = straight to the plain list menu
// The menus are answered (closed) by hook.js inside the copy of the pack; it reports each one with a script event.
import { out, j, C, floor, spawn, cont, invList, invMap, fmt, give, drops, dropMap, clearDrops, st, short, recordEvents, takeEventList, sendEvent, start, world, system, ItemStack, GameMode, Direction, gt } from './lib.js';
recordEvents();
const hunger = sp => { try { return sp.getComponent('minecraft:player.hunger').currentValue; } catch (e) { return -1; } };
const T = { x: C.x, y: C.y, z: 6 }, FRONT = { x: C.x, y: C.y, z: 7 };
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };

// Empty the test spot before every case, three blocks high: a pack that lets a held block be placed can leave
// one at eye level, and the next case would then look at that block instead of the machine.
function clearArea(dim) {
  for (let x = C.x - 3; x <= C.x + 3; x++) for (let z = 5; z <= 11; z++) for (let y = C.y; y <= C.y + 2; y++) dim.setBlockType({ x, y, z }, 'minecraft:air');
}

function* run(dim) {
  floor(dim, C.x - 10, C.x + 10, 0, 16);
  yield 5;
  sendEvent('cptest:cfg', { delay: 2 });
  const forms = [];                                           // titles of the menus the mod opened, as its hook reports them
  system.afterEvents.scriptEventReceive.subscribe(ev => { if (ev.id === 'cptest:form') { try { forms.push(JSON.parse(ev.message).title); } catch (e) { } } });
  const sp = spawn(dim, 'Sneaky', GameMode.Survival);
  yield 20;
  const home = () => sp.teleport({ x: C.x + 0.5, y: C.y, z: 8.5 }, { rotation: { x: 0, y: 180 } });
  home(); yield 8;
  const c = cont(sp);

  function* tapCase(bid, item, count, sneak, how) {
    clearArea(dim); yield 2;
    dim.setBlockType(T, bid); c.clearAll(); clearDrops(dim); home(); yield 8;
    if (item) c.setItem(0, new ItemStack(item, count));
    sp.selectedSlotIndex = 0;
    sendEvent('cptest:answer', { p: sp.name, reset: true, a: ['cancel', 'cancel'] });
    sp.lookAtBlock(T); yield 6;
    sp.isSneaking = sneak; yield 3;
    takeEventList(sp.name); forms.length = 0;
    out('CASE-BEGIN ' + bid + ' | ' + (item ? short(item) : 'empty hand') + ' | ' + (sneak ? 'SNEAKING' : 'standing') + ' | ' + how);
    let r;
    if (how === 'tap' && item) { try { r = sp.useItemInSlotOnBlock(0, T, Direction.South); } catch (e) { r = 'THREW ' + e; } yield 12; }
    else { try { sp.startBuild(0); } catch (e) { r = 'THREW ' + e; } yield (how === 'hold' ? 12 : 1); try { sp.stopBuild(); } catch (e) { } yield 12; }
    const evs = takeEventList(sp.name).map(e => e.replace(/^t\d+ /, '').replace(/,face=\w+/, ''));
    sp.isSneaking = false; yield 2;
    const res = { evs, menus: forms.slice(), front: st(dim, FRONT), block: st(dim, T), inv: invList(sp), before: evs.filter(e => e.startsWith('BEFORE-interact')).length, after: evs.filter(e => e.startsWith('AFTER-interact')).length, placed: evs.filter(e => e.startsWith('placeBlock')).length };
    out('CASE-END   menus=' + j(res.menus) + ' | front=' + res.front + ' | block=' + res.block + ' | inv=' + res.inv + ' | events: BEFORE x' + res.before + ', AFTER x' + res.after + ', placed x' + res.placed);
    yield 30;                                                 // let any animation finish
    return res;
  }

  const one = (r, title) => r.menus.length === 1 && r.menus[0] === title, none = r => r.menus.length === 0;
  // a painted machine screen: the title starts with the marker the resource pack looks for, then the name (colour codes between the letters)
  const painted = (r, name) => r.menus.length === 1 && r.menus[0].startsWith('\u00a7c\u00a7p\u00a7u\u00a7i') && r.menus[0].replace(/\u00a7./g, '') === name;
  let r;
  r = yield* tapCase('cp:fridge', null, 0, false, 'press');           verdict('standing + empty hand on fridge: picture menu opens, nothing placed', painted(r, 'Fridge') && r.placed === 0 && r.front === 'mc:air', j(r));
  r = yield* tapCase('cp:fridge', null, 0, true, 'press');            verdict('SNEAK + empty hand on fridge: plain list menu opens, nothing placed', one(r, '\u00a7eCooking Plus') && r.placed === 0 && r.front === 'mc:air', j(r));
  r = yield* tapCase('cp:fridge', 'minecraft:stone', 8, false, 'tap'); verdict('standing + stone on fridge: menu opens, stone NOT placed, 8 left', painted(r, 'Fridge') && r.placed === 0 && r.front === 'mc:air' && r.inv === '8x mc:stone', j(r));
  r = yield* tapCase('cp:fridge', 'minecraft:stone', 8, true, 'tap');  verdict('SNEAK + stone on fridge: placed, 7 left, no menu', none(r) && r.placed === 1 && r.front.startsWith('mc:stone') && r.inv === '7x mc:stone', j(r));
  r = yield* tapCase('cp:fridge', 'minecraft:stone', 8, true, 'hold'); verdict('SNEAK + stone on fridge, button held: placed, no menu', none(r) && r.placed >= 1 && r.front.startsWith('mc:stone'), j(r));
  r = yield* tapCase('cp:fridge', 'minecraft:stone', 8, false, 'hold'); verdict('standing + stone on fridge, button held: ONE menu, NOT placed', painted(r, 'Fridge') && r.placed === 0 && r.front === 'mc:air' && r.inv === '8x mc:stone', j(r));
  r = yield* tapCase('cp:fridge', 'minecraft:feather', 3, true, 'tap'); verdict('SNEAK + feather on fridge: nothing happens', none(r) && r.placed === 0 && r.front === 'mc:air', j(r));
  r = yield* tapCase('cp:blender', 'minecraft:water_bucket', 1, false, 'tap'); verdict('standing + water bucket on blender: menu opens, not poured', one(r, 'Blender') && r.front === 'mc:air' && r.inv === '1x mc:water_bucket', j(r));
  r = yield* tapCase('cp:blender', 'minecraft:water_bucket', 1, true, 'tap');  verdict('SNEAK + water bucket on blender: poured like on a normal block, no menu', none(r) && r.front.startsWith('mc:water') && r.inv === '1x mc:bucket', j(r));
  r = yield* tapCase('cp:hot_plate', 'minecraft:beef', 3, true, 'tap');  verdict('SNEAK + raw beef on hot plate: not put on the plate', r.block === 'cp:hot_plate{"cp:on":false}' && r.inv === '3x mc:beef', j(r));
  r = yield* tapCase('cp:hot_plate', 'minecraft:beef', 3, false, 'tap'); verdict('standing + raw beef on hot plate: one goes on the plate', r.block === 'cp:hot_plate{"cp:on":true}' && r.inv === '2x mc:beef', j(r));
  yield 200;                                                  // let the cook finish
  r = yield* tapCase('cp:cocoa_pod_block', 'minecraft:stone', 8, true, 'tap'); verdict('SNEAK + stone on cocoa pod: placed, no pod', r.placed === 1 && (dropMap(dim).get('cp:cocoa_pod') || 0) + (invMap(sp).get('cp:cocoa_pod') || 0) === 0, j(r) + ' drops=' + drops(dim));
  r = yield* tapCase('cp:plate', 'minecraft:stone', 8, false, 'tap');  verdict('standing + stone on a decoration plate: placed as always', r.placed === 1, j(r));

  // ---- eating while aiming at a machine ----
  function* eatCase(bid, food, sneak) {
    clearArea(dim); yield 2;
    dim.setBlockType(T, bid); c.clearAll(); clearDrops(dim); home(); yield 8;
    if (hunger(sp) > 12) { sp.addEffect('hunger', 200, { amplifier: 255 }); let n = 0; while (hunger(sp) > 10 && n++ < 200) yield 0; try { sp.removeEffect('hunger'); } catch (e) { } yield 2; }
    c.setItem(0, new ItemStack(food, 3)); sp.selectedSlotIndex = 0;
    sp.lookAtBlock(T); yield 6; sp.isSneaking = sneak; yield 3;
    takeEventList(sp.name);
    const h0 = hunger(sp);
    let view = '?'; try { const v = sp.getBlockFromViewDirection({ maxDistance: 6, includePassableBlocks: false }); view = v && v.block ? v.block.typeId : 'nothing'; } catch (e2) { view = 'ERR'; }
    const at = sp.location.x.toFixed(1) + ',' + sp.location.y.toFixed(1) + ',' + sp.location.z.toFixed(1);
    let r2; try { r2 = sp.useItemInSlot(0); } catch (e) { r2 = 'THREW ' + e; }
    yield 44; try { sp.stopUsingItem(); } catch (e) { } yield 2;
    sp.isSneaking = false;
    const evs = takeEventList(sp.name).map(e => e.replace(/^t\d+ /, ''));
    const ate = evs.filter(e => e.startsWith('itemCompleteUse')).length, started = evs.filter(e => e.startsWith('itemStartUse')).length;
    const left = invMap(sp).get(food) || 0;
    yield 10;
    return { ate, started, left, h0, h1: hunger(sp), block: st(dim, T), view, at, sneakingNow: sneak };
  }
  let e;
  e = yield* eatCase('cp:fridge', 'minecraft:bread', false);    verdict('standing, bread, aiming at fridge: NOT eaten', e.ate === 0 && e.left === 3, j(e));
  e = yield* eatCase('cp:fridge', 'minecraft:bread', true);     verdict('SNEAK, bread, aiming at fridge: eaten like normal', e.ate === 1 && e.left === 2, j(e));
  e = yield* eatCase('cp:hot_plate', 'minecraft:beef', false);  verdict('standing, raw beef, aiming at hot plate: NOT eaten', e.ate === 0 && e.left === 3, j(e));
  e = yield* eatCase('cp:hot_plate', 'cp:bacon_raw', false);    verdict('standing, raw bacon (mod food), aiming at hot plate: NOT eaten', e.ate === 0 && e.left === 3, j(e));
  e = yield* eatCase('cp:cocoa_pod_block', 'cp:apple', false);  verdict('standing, mod apple, aiming at cocoa pod: NOT eaten', e.ate === 0, j(e));
  e = yield* eatCase('cp:plate', 'minecraft:bread', false);     verdict('standing, bread, aiming at a decoration plate: eaten', e.ate === 1 && e.left === 2, j(e));
  e = yield* eatCase('minecraft:stone', 'minecraft:bread', false); verdict('standing, bread, aiming at stone: eaten', e.ate === 1 && e.left === 2, j(e));
  e = yield* eatCase('minecraft:stone', 'cp:apple', false);     verdict('standing, mod apple, aiming at stone: eaten', e.ate === 1, j(e));
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
