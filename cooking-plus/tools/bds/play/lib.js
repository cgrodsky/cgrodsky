// Shared helpers for the real-engine testers (my own code - not part of any pack under test).
import { world, system, ItemStack, GameMode, Direction } from '@minecraft/server';
import * as gt from '@minecraft/server-gametest';
export const out = s => console.warn('[TESTER] ' + s);
export const j = x => { try { return JSON.stringify(x); } catch { return String(x); } };
export const C = { x: 8, y: 200, z: 8 };                 // players stand around here, on a stone floor at y=199
export const pos = (dx, dy, dz) => ({ x: C.x + dx, y: C.y + dy, z: C.z + dz });
export const k = l => l.x + ',' + l.y + ',' + l.z;
export const short = id => id.replace('minecraft:', 'mc:');

export function floor(dim, x0, x1, z0, z1) {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) dim.setBlockType({ x, y: C.y - 1, z }, 'minecraft:stone');
}
export function spawn(dim, name, mode, at) {
  const p = at || C;
  return gt.spawnSimulatedPlayer({ dimension: dim, x: p.x + 0.5, y: p.y, z: p.z + 0.5 }, name, mode || GameMode.Creative);
}
export const cont = sp => sp.getComponent('minecraft:inventory').container;
export function invMap(sp) {
  const c = cont(sp), m = new Map();
  for (let i = 0; i < c.size; i++) { const it = c.getItem(i); if (it) m.set(it.typeId, (m.get(it.typeId) || 0) + it.amount); }
  return m;
}
export const fmt = m => [...m.entries()].sort().map(([id, n]) => n + 'x ' + short(id)).join(', ') || 'nothing';
export const invList = sp => fmt(invMap(sp));
export function give(sp, id, n) {                      // put n of an item into the inventory, respecting stack size; returns what did not fit
  const c = cont(sp); let left = n; const max = new ItemStack(id, 1).maxAmount;
  while (left > 0) { const take = Math.min(left, max); const rest = c.addItem(new ItemStack(id, take)); left -= take; if (rest) return left + rest.amount; }
  return 0;
}
export function dropMap(dim, at, r) {
  const m = new Map();
  const q = { type: 'minecraft:item' }; if (at) { q.location = { x: at.x + 0.5, y: at.y + 0.5, z: at.z + 0.5 }; q.maxDistance = r || 3; }
  for (const e of dim.getEntities(q)) { try { const st = e.getComponent('minecraft:item').itemStack; m.set(st.typeId, (m.get(st.typeId) || 0) + st.amount); } catch (er) { } }
  return m;
}
export const drops = (dim, at, r) => fmt(dropMap(dim, at, r));
export function dropsAt(dim, at, r) {
  const res = []; const q = { type: 'minecraft:item' }; if (at) { q.location = { x: at.x + 0.5, y: at.y + 0.5, z: at.z + 0.5 }; q.maxDistance = r || 3; }
  for (const e of dim.getEntities(q)) { try { const st = e.getComponent('minecraft:item').itemStack; const l = e.location; res.push(st.amount + 'x ' + short(st.typeId) + ' at ' + l.x.toFixed(1) + ',' + l.y.toFixed(1) + ',' + l.z.toFixed(1)); } catch (er) { } }
  return res.join(' ; ') || 'nothing';
}
export function clearDrops(dim, at, r) {
  const q = { type: 'minecraft:item' }; if (at) { q.location = { x: at.x + 0.5, y: at.y + 0.5, z: at.z + 0.5 }; q.maxDistance = r || 3; }
  for (const e of dim.getEntities(q)) { try { e.remove(); } catch (er) { } }
}
export function st(dim, l) { try { const b = dim.getBlock(l); if (!b) return 'UNLOADED'; const s = b.permutation.getAllStates(); return short(b.typeId) + (Object.keys(s).length ? j(s) : ''); } catch (e) { return 'ERR ' + e; } }

// event recorder (the tester's own listeners; they never cancel anything). One list per player name.
const evlog = new Map();
let recording = false;
function push(name, s) { let a = evlog.get(name); if (!a) { a = []; evlog.set(name, a); } a.push('t' + system.currentTick + ' ' + s); }
export function recordEvents() {
  if (recording) return; recording = true;
  const it = s => (s ? short(s.typeId) : 'empty');
  const nm = p => { try { return p.name; } catch (e) { return '(gone)'; } };
  world.beforeEvents.playerInteractWithBlock.subscribe(e => { try { push(nm(e.player), 'BEFORE-interact(' + short(e.block.typeId) + ',first=' + e.isFirstEvent + ',item=' + it(e.itemStack) + ',face=' + e.blockFace + ')'); } catch (er) { push('?', 'before-err ' + er); } });
  world.afterEvents.playerInteractWithBlock.subscribe(e => { try { push(nm(e.player), 'AFTER-interact(' + short(e.block.typeId) + ',first=' + e.isFirstEvent + ',item=' + it(e.itemStack) + ')'); } catch (er) { push('?', 'after-err ' + er); } });
  world.beforeEvents.itemUse.subscribe(e => { try { push(nm(e.source), 'BEFORE-itemUse(' + it(e.itemStack) + ')'); } catch (er) { } });
  world.afterEvents.itemUse.subscribe(e => { try { push(nm(e.source), 'AFTER-itemUse(' + it(e.itemStack) + ')'); } catch (er) { } });
  world.afterEvents.itemStartUse.subscribe(e => { try { push(nm(e.source), 'itemStartUse(' + it(e.itemStack) + ')'); } catch (er) { } });
  world.afterEvents.itemCompleteUse.subscribe(e => { try { push(nm(e.source), 'itemCompleteUse(' + it(e.itemStack) + ')'); } catch (er) { } });
  world.afterEvents.playerPlaceBlock.subscribe(e => { try { push(nm(e.player), 'placeBlock(' + short(e.block.typeId) + '@' + k(e.block.location) + ')'); } catch (er) { } });
  world.afterEvents.playerBreakBlock.subscribe(e => { try { push(nm(e.player), 'breakBlock(' + short(e.brokenBlockPermutation.type.id) + ')'); } catch (er) { } });
}
export function takeEventList(name) { const a = evlog.get(name) || []; evlog.set(name, []); return a; }
export function takeEvents(name) {                     // compact text: the first events, then counts
  const a = takeEventList(name);
  if (!a.length) return 'none';
  const cnt = (re) => a.filter(x => re.test(x)).length;
  if (a.length <= 6) return a.join(' | ');
  return a.slice(0, 3).join(' | ') + ' | ... total ' + a.length + ' events: BEFORE-interact x' + cnt(/BEFORE-interact/) + ' (first=true x' + cnt(/BEFORE-interact.*first=true/) + '), AFTER-interact x' + cnt(/AFTER-interact/) + ' (first=true x' + cnt(/AFTER-interact.*first=true/) + '), placeBlock x' + cnt(/placeBlock/);
}

// run several generators side by side (one per test station). "yield n" = come back after n+1 ticks, same as the main loop.
export function* parallel(gens) {
  const s = gens.map(g => ({ g, wait: 0, done: false }));
  while (s.some(x => !x.done)) {
    for (const x of s) {
      if (x.done) continue;
      if (x.wait > 0) { x.wait--; continue; }
      let r; try { r = x.g.next(); } catch (e) { out('STATION ERROR ' + e + ' ' + (e && e.stack)); x.done = true; continue; }
      if (r.done) x.done = true; else x.wait = r.value | 0;
    }
    yield 0;
  }
}
export function sendEvent(id, obj) { system.sendScriptEvent(id, typeof obj === 'string' ? obj : JSON.stringify(obj)); }

export function start(run, opts) {
  const o = opts || {};
  world.afterEvents.worldLoad.subscribe(() => {
    const dim = world.getDimension('overworld');
    try { dim.runCommand('tickingarea add circle ' + C.x + ' ' + C.y + ' ' + C.z + ' 4 gt true'); } catch (e) { out('tickingarea: ' + e); }
    for (const c of ['gamerule domobspawning false', 'gamerule dodaylightcycle false', 'time set 6000', 'gamerule doweathercycle false', 'gamerule sendcommandfeedback false', 'gamerule commandblockoutput false']) { try { dim.runCommand(c); } catch (e) { out('setup cmd failed: ' + c + ' ' + e); } }
    let tries = 0, gen = null, wait = 0, stepped = false;
    const h = system.runInterval(() => {
      if (!gen) {
        tries++;
        let ok = true;
        for (const p of (o.need || [C])) { let b; try { b = dim.getBlock(p); } catch (e) { b = undefined; } if (!b) ok = false; }
        if (!ok) { if (tries > 600) { system.clearRun(h); out('chunks never loaded'); out('DONE'); } return; }
        gen = run(dim);
      }
      if (wait > 0) { wait--; return; }
      try {
        const r = gen.next();
        stepped = true;
        if (r.done) { system.clearRun(h); out('DONE'); return; }
        wait = r.value | 0;
      } catch (e) {
        // A scenario builds its floor first. On a busy machine a chunk at the edge of that floor can still be
        // missing although the middle is there: start the scenario again a tick later (seen with 4 servers at once).
        if (!stepped && tries <= 600 && String(e).includes('UnloadedChunk')) { gen = null; return; }
        system.clearRun(h); out('TEST ERROR ' + e + ' ' + (e && e.stack)); out('DONE');
      }
    }, 1);
  });
}
export { world, system, ItemStack, GameMode, Direction, gt };
