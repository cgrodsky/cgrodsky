// Play test: a tap that a machine took must not ALSO use the thing in the hand (throw the egg, drink the milk,
// eat the bread). Run by:  run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/held_items.js
// verdicts: 42
//
// A simulated player cannot do what a real player's tap does in one go (tap the block, then "use item"):
// startBuild() only taps, useItemInSlot() only uses. So the two halves are tested apart:
//   A. "use" alone while the crosshair is on a machine            -> must be blocked (crosshair rule)
//   B. the same on plain stone / while sneaking / with a mob in front of the machine -> must work as always
//   C. a machine too far away for the crosshair rule is tapped, "use" follows 0-2 ticks later -> blocked (timing rule)
//      ... and 10 ticks later, or after a sneak-tap (which the machine does not take) -> works as always
// The tap in C is a one-tick press of the use button (startBuild / stopBuild). After useItemInSlotOnBlock() the
// game refuses useItemInSlot() for about 10 ticks whatever the block is, so that call cannot be used here.
import { out, j, C, floor, spawn, cont, invList, short, recordEvents, takeEventList, sendEvent, start, world, system, ItemStack, GameMode, Direction, gt } from './lib.js';
recordEvents();
const NEAR = { x: C.x, y: C.y, z: 6 }, FAR = { x: C.x, y: C.y, z: 0 };
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };
function clearArea(dim) { for (let x = C.x - 3; x <= C.x + 3; x++) for (let z = 0; z <= 11; z++) for (let y = C.y; y <= C.y + 2; y++) dim.setBlockType({ x, y, z }, 'minecraft:air'); }
const others = dim => dim.getEntities({ excludeTypes: ['minecraft:player'] });
function killAll(dim) { for (const e of others(dim)) { try { e.remove(); } catch (er) { } } }
function entList(dim) { const m = {}; for (const e of others(dim)) { try { m[short(e.typeId)] = (m[short(e.typeId)] || 0) + 1; } catch (er) { } } return j(m); }

// [item, count, ticks to keep "using" it]
const ITEMS = [['minecraft:egg', 16, 2], ['minecraft:snowball', 16, 2], ['minecraft:ender_pearl', 16, 2], ['minecraft:splash_potion', 1, 2], ['minecraft:experience_bottle', 16, 2],
               ['minecraft:milk_bucket', 1, 44], ['minecraft:potion', 1, 44], ['minecraft:honey_bottle', 4, 50], ['minecraft:bread', 3, 44], ['cp:apple', 3, 44],
               ['minecraft:glow_berries', 8, 44], ['minecraft:fishing_rod', 1, 2], ['minecraft:bow', 1, 25]];

function* run(dim) {
  floor(dim, C.x - 10, C.x + 10, -2, 16);
  yield 5;
  sendEvent('cptest:cfg', { delay: 2 });
  const forms = [];
  system.afterEvents.scriptEventReceive.subscribe(ev => { if (ev.id === 'cptest:form') { try { forms.push(JSON.parse(ev.message).title); } catch (e) { } } });
  const sp = spawn(dim, 'Holder', GameMode.Survival);
  yield 20;
  const home = () => sp.teleport({ x: C.x + 0.5, y: C.y, z: 8.5 }, { rotation: { x: 0, y: 180 } });
  const c = cont(sp);
  const hungry = function* () { sp.addEffect('hunger', 200, { amplifier: 255 }); let n = 0; const h = () => sp.getComponent('minecraft:player.hunger').currentValue; while (h() > 10 && n++ < 200) yield 0; try { sp.removeEffect('hunger'); } catch (e) { } yield 2; };

  // one "use" of the item in slot 0; reports whether the game really used it
  function* useCase(o) {
    clearArea(dim); killAll(dim); yield 2;
    dim.setBlockType(o.at, o.block); c.clearAll(); home(); yield 8;
    yield* hungry();
    c.setItem(0, new ItemStack(o.item, o.count)); if (o.item === 'minecraft:bow') c.setItem(9, new ItemStack('minecraft:arrow', 8));
    sp.selectedSlotIndex = 0;
    sendEvent('cptest:answer', { p: sp.name, reset: true, a: ['cancel', 'cancel', 'cancel'] });
    sp.lookAtBlock(o.at); yield 6; sp.isSneaking = !!o.sneak; yield 3;
    let mob = null;
    const ml = { x: C.x + 0.5, y: C.y, z: o.mobZ || 7.5 };       // 7.5 = between the player and the machine; the mob must be tall enough to be in the line of sight
    if (o.mob) {
      mob = dim.spawnEntity(o.mob, ml);
      // about 7 of 100 cows and villagers come out as a baby, too small for this line of sight: take a grown one
      for (let n = 0; n < 40 && mob.getComponent('minecraft:is_baby'); n++) { mob.remove(); mob = dim.spawnEntity(o.mob, ml); }
      for (let i = 0; i < 4; i++) { try { mob.teleport(ml); } catch (e) { } yield 0; }
    }
    const inv0 = invList(sp), ent0 = entList(dim);
    takeEventList(sp.name); forms.length = 0;
    let tap = '-', use = '-';
    if (o.tapFirst !== undefined) {                             // one-tick press of the use button, then wait
      try { sp.startBuild(0); tap = 'pressed'; } catch (e) { tap = 'THREW ' + e; }
      yield 0;                                                  // "yield 0" = the next tick
      try { sp.stopBuild(); } catch (e) { }
      for (let i = 0; i < o.tapFirst; i++) yield 0;
    }
    try { use = sp.useItemInSlot(0); } catch (e) { use = 'THREW ' + e; }
    for (let i = 0; i < o.ticks; i++) { if (mob) { try { mob.teleport(ml); } catch (e) { } } yield 0; }
    try { sp.stopUsingItem(); } catch (e) { }
    yield 6;
    const evs = takeEventList(sp.name).map(e => e.replace(/^t\d+ /, '').replace(/,face=\w+/, ''));
    sp.isSneaking = false; yield 2;
    const res = { tap, use, menus: forms.slice(), inv0, inv1: invList(sp), ent0, ent1: entList(dim),
                  asked: evs.filter(e => e.startsWith('BEFORE-itemUse')).length, used: evs.filter(e => e.startsWith('AFTER-itemUse')).length };
    res.unchanged = res.inv0 === res.inv1 && res.ent0 === res.ent1;
    if (mob) { try { mob.remove(); } catch (e) { } }
    out('CASE ' + o.name + ' | ' + j(res));
    yield 10;
    return res;
  }
  const blocked = r => r.asked >= 1 && r.used === 0 && r.unchanged;
  const worked = r => r.used >= 1;

  // ---- A: crosshair on a machine, standing: nothing may be used ----
  for (const [item, count, ticks] of ITEMS) {
    const r = yield* useCase({ name: 'A ' + short(item), block: 'cp:fridge', at: NEAR, item, count, ticks });
    verdict('A. crosshair on the fridge, standing, use ' + short(item) + ': NOT used', blocked(r), j(r));
  }
  let r;
  r = yield* useCase({ name: 'A hot plate egg', block: 'cp:hot_plate', at: NEAR, item: 'minecraft:egg', count: 16, ticks: 2 });
  verdict('A. crosshair on the hot plate, standing, use mc:egg: NOT used', blocked(r), j(r));
  r = yield* useCase({ name: 'A cocoa pod snowball', block: 'cp:cocoa_pod_block', at: NEAR, item: 'minecraft:snowball', count: 16, ticks: 2 });
  verdict('A. crosshair on the cocoa pod, standing, use mc:snowball: NOT used', blocked(r), j(r));

  // ---- B: everything else works as always ----
  for (const [item, count, ticks] of [['minecraft:egg', 16, 2], ['minecraft:milk_bucket', 1, 44], ['minecraft:bread', 3, 44], ['minecraft:bow', 1, 25]]) {
    r = yield* useCase({ name: 'B stone ' + short(item), block: 'minecraft:stone', at: NEAR, item, count, ticks });
    verdict('B. crosshair on plain stone, use ' + short(item) + ': used like normal', worked(r), j(r));
    r = yield* useCase({ name: 'B sneak ' + short(item), block: 'cp:fridge', at: NEAR, item, count, ticks, sneak: true });
    verdict('B. SNEAKING, crosshair on the fridge, use ' + short(item) + ': used like normal', worked(r), j(r));
    r = yield* useCase({ name: 'B plate ' + short(item), block: 'cp:plate', at: NEAR, item, count, ticks });
    verdict('B. crosshair on a decoration plate, use ' + short(item) + ': used like normal', worked(r), j(r));
  }
  for (const mob of ['minecraft:cow', 'minecraft:villager_v2', 'minecraft:armor_stand']) {
    r = yield* useCase({ name: 'B mob ' + short(mob), block: 'cp:fridge', at: NEAR, item: 'minecraft:snowball', count: 16, ticks: 2, mob });
    verdict('B. a ' + short(mob) + ' stands in front of the fridge, use mc:snowball: thrown like normal', worked(r), j(r));
  }

  // the same with the mob right at the machine: the game cuts the search distance down to a whole number, so a
  // mob that touches the front was missed from many standing distances (v0.20.1)
  for (const [mob, mobZ] of [['minecraft:cow', 7.35], ['minecraft:villager_v2', 7.2], ['minecraft:armor_stand', 7.15]]) {
    r = yield* useCase({ name: 'B mob close ' + short(mob), block: 'cp:fridge', at: NEAR, item: 'minecraft:snowball', count: 16, ticks: 2, mob, mobZ });
    verdict('B. a ' + short(mob) + ' touches the front of the fridge, use mc:snowball: thrown like normal', worked(r), j(r));
  }
  r = yield* useCase({ name: 'B mob BEHIND', block: 'cp:fridge', at: NEAR, item: 'minecraft:snowball', count: 16, ticks: 2, mob: 'minecraft:cow', mobZ: 5.5 });
  verdict('A. a mc:cow stands right BEHIND the fridge, use mc:snowball: NOT used (the machine is what the crosshair is on)', blocked(r), j(r));

  // ---- C: the timing rule on its own (machine 8 blocks away: the crosshair rule cannot see it) ----
  r = yield* useCase({ name: 'C far, no tap', block: 'cp:fridge', at: FAR, item: 'minecraft:egg', count: 16, ticks: 2 });
  verdict('C. fridge 8 blocks away, no tap, use mc:egg: thrown like normal (too far for the crosshair rule)', worked(r), j(r));
  for (const k of [0, 1, 2]) {
    r = yield* useCase({ name: 'C far, tap then use +' + k, block: 'cp:fridge', at: FAR, item: 'minecraft:egg', count: 16, ticks: 2, tapFirst: k });
    verdict('C. far fridge takes a tap, use mc:egg ' + k + ' tick(s) later: menu opens, egg NOT thrown', r.menus.length === 1 && blocked(r), j(r));
  }
  r = yield* useCase({ name: 'C far, tap then use +0, milk', block: 'cp:blender', at: FAR, item: 'minecraft:milk_bucket', count: 1, ticks: 44, tapFirst: 0 });
  verdict('C. far blender takes a tap, use mc:milk_bucket right after: menu opens, milk NOT drunk', r.menus.length === 1 && blocked(r), j(r));
  r = yield* useCase({ name: 'C far, tap then use +10', block: 'cp:fridge', at: FAR, item: 'minecraft:egg', count: 16, ticks: 2, tapFirst: 10 });
  verdict('C. far fridge takes a tap, use mc:egg 10 ticks later: thrown like normal', r.menus.length === 1 && worked(r), j(r));
  r = yield* useCase({ name: 'C far, SNEAK tap then use +1', block: 'cp:fridge', at: FAR, item: 'minecraft:egg', count: 16, ticks: 2, tapFirst: 1, sneak: true });
  verdict('C. SNEAK-tap on the far fridge (not taken), use mc:egg 1 tick later: no menu, thrown like normal', r.menus.length === 0 && worked(r), j(r));
  r = yield* useCase({ name: 'C far stone, tap then use +1', block: 'minecraft:stone', at: FAR, item: 'minecraft:egg', count: 16, ticks: 2, tapFirst: 1 });
  verdict('C. tap on far plain stone, use mc:egg 1 tick later: thrown like normal', r.menus.length === 0 && worked(r), j(r));
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
