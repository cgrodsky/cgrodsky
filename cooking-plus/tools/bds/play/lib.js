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

// ---------- helpers for the machine-menu scenarios (painted_menus.js, live_machines.js) ----------
// The copy of the pack under test carries hook.js: it answers the menus from a queue and tells us (script
// events) which menus, chat lines, sounds, action-bar lines and commands the mod sends.
export const MARK = '\u00a7c\u00a7p\u00a7u\u00a7i';
export const plain = t => t.replace(/\u00a7./g, '');
// a painted title = <marker><screen number>§r + <flags> + §r<name with §r inside>.
// -> { n: 2, flags: "g4h9s3j0", name: "Teapot" }, or null for any other title
export function paintedTitle(title) {
  const m = /^\u00a7c\u00a7p\u00a7u\u00a7i\u00a7(\d)\u00a7r((?:\u00a7[g-qs-z](?:\u00a7[0-9a-f])+)*)(\u00a7r.*)$/.exec(title || '');
  return m ? { n: +m[1], flags: m[2].replace(/\u00a7/g, ''), name: plain(m[3]) } : null;
}
export function* waitMs(ms) { const t = Date.now(); while (Date.now() - t < ms) yield 0; }

// T = where the machine under test stands; players = every simulated player (the ones not tapping are parked away)
export function menuKit(dim, T, players) {
  const kit = { forms: [], all: [], sounds: [], msgs: [], bars: [], cmds: [], reals: [], state: null };
  const KEY = 'cpm:' + dim.id + '|' + T.x + ',' + T.y + ',' + T.z;
  system.afterEvents.scriptEventReceive.subscribe(ev => {
    try {
      if (!ev.id.startsWith('cptest:')) return;
      const d = JSON.parse(ev.message);
      if (ev.id === 'cptest:form') { kit.forms.push(d); kit.all.push(d); }
      else if (ev.id === 'cptest:state_is') kit.state = d;
      else if (ev.id === 'cptest:sound') kit.sounds.push(d);
      else if (ev.id === 'cptest:msg') kit.msgs.push(d);
      else if (ev.id === 'cptest:bar') kit.bars.push(d);
      else if (ev.id === 'cptest:cmd') kit.cmds.push(d);
      else if (ev.id === 'cptest:real') kit.reals.push(d);
    } catch (e) { if (ev.id !== 'cptest:state' && ev.id !== 'cptest:dump') out('bad event ' + ev.id + ' ' + e); }
  });
  kit.KEY = KEY;
  kit.clearArea = () => { for (let x = C.x - 3; x <= C.x + 3; x++) for (let z = 5; z <= 11; z++) for (let y = C.y; y <= C.y + 2; y++) dim.setBlockType({ x, y, z }, 'minecraft:air'); };
  kit.park = (who, i) => who.teleport({ x: C.x + 5.5 + (i || 0), y: C.y, z: 14.5 }, { rotation: { x: 0, y: 0 } });
  kit.home = who => who.teleport({ x: C.x + 0.5, y: C.y, z: 8.5 }, { rotation: { x: 0, y: 180 } });
  // what the mod has saved for the machine at T (undefined = nothing: a machine as painted)
  kit.machine = function* () { kit.state = null; sendEvent('cptest:state', 'machine'); yield 4; return kit.state ? kit.state.machines[KEY] : 'NO ANSWER'; };
  kit.setMachine = function* (mid, set) { sendEvent('cptest:machine', { mid, w: { dim: dim.id, x: T.x, y: T.y, z: T.z }, set }); yield 3; };
  kit.wipe = function* () { sendEvent('cptest:machine', { wipe: true }); yield 3; };
  // move the MOD's clock: clock(-600000) = the device clock was set back 10 minutes; clock(0) = right again.
  // (The tester's own Date.now stays the real time.)
  kit.clock = function* (ms) { sendEvent('cptest:clock', { ms }); yield 3; };
  // a new block of that kind at T, put there by script: the mod is not told, so what the machine held stays
  kit.place = function* (bid) { kit.clearArea(); yield 2; dim.setBlockType(T, bid); clearDrops(dim); yield 2; };
  // empty the player's pockets and put these things into the backpack (the hand stays empty)
  kit.pockets = (who, items) => { const c = cont(who); c.clearAll(); let slot = 9; for (const [id, n] of items) c.setItem(slot++, new ItemStack(id, n)); };
  // One tap with an empty hand on the block at T; the screens that come up are answered with `answers`
  // (a button number, { i: number, wait: ticks }, 'busy', 'reject' or 'cancel'); one more 'cancel' ends it.
  kit.tap = function* (who, answers, o) {
    o = o || {};
    players.forEach((p, i) => { if (p !== who) kit.park(p, i); }); kit.home(who); yield 6;
    who.selectedSlotIndex = 0;
    sendEvent('cptest:answer', { p: who.name, reset: true, a: answers.concat(['cancel']) });
    who.lookAtBlock(T); yield 6; who.isSneaking = !!o.sneak; yield 3;
    for (const a of [kit.forms, kit.sounds, kit.msgs, kit.bars, kit.cmds, kit.reals]) a.length = 0;
    try { who.startBuild(0); } catch (e) { out('startBuild threw ' + e); }
    yield 1; try { who.stopBuild(); } catch (e) { }
    if (o.during) yield* o.during();
    yield 14 + answers.reduce((n, a) => n + 8 + ((a && a.wait) || 0), 0);
    who.isSneaking = false; yield 2;
    const mine = kit.forms.filter(f => f.p === who.name);
    const res = { n: mine.length, forms: mine, inv: invList(who), sounds: kit.sounds.map(s => s.id + '@' + s.at), msgs: kit.msgs.filter(m => m.p === who.name).map(m => m.m), cmds: kit.cmds.slice(), bars: kit.bars.map(b => b.m) };
    out('TAP by ' + who.name + (o.sneak ? ' (sneaking)' : '') + ' on ' + st(dim, T) + ' answers=' + j(answers) + ' -> ' + mine.length + ' screens, inv=' + res.inv + ' sounds=' + j(res.sounds));
    mine.forEach((f, i) => { const pt = paintedTitle(f.title); out('   screen ' + i + ': ' + (pt ? 'PAINTED ' + pt.n + ' [' + pt.flags + '] ' + pt.name : j(f.title)) + ' buttons=' + f.buttons + ' pictures=' + f.pictures + ' b=' + j(f.b)); });
    return res;
  };
  // the old "visit": a new block, fresh pockets, one tap
  kit.visit = function* (who, bid, items, answers, o) {
    yield* kit.place(bid); kit.pockets(who, items);
    const r = yield* kit.tap(who, answers, o);
    yield 30;                                                 // let the machine's animation finish
    return r;
  };
  kit.info = f => (f && f.b[1]) || '';
  kit.is = (f, name, flags) => { const pt = f && paintedTitle(f.title); return !!pt && pt.name === name && (flags === undefined || (flags instanceof RegExp ? flags.test(pt.flags) : pt.flags === flags)); };
  kit.show = r => j({ n: r.n, inv: r.inv, info: r.forms.map(kit.info), titles: r.forms.map(f => { const pt = paintedTitle(f.title); return pt ? pt.name + '[' + pt.flags + ']' : f.title; }), sounds: r.sounds, msgs: r.msgs });
  return kit;
}
export { world, system, ItemStack, GameMode, Direction, gt };
