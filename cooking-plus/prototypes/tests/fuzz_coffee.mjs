// Randomised conservation test for the coffee script.
// usage: node fuzz_coffee.mjs <built.js> [seeds] [steps]      (STRICT=0 turns the invalid-player checks off)
//
// Three players hammer two machines: tapping with random items, answering forms in a random order
// (every form stays open until the fuzzer answers it), breaking / exploding / placing machines,
// leaving and rejoining, letting time pass. After every step the books must balance:
//   * saved data only exists where a machine stands
//   * every started brew is exactly one drink somewhere (in a machine, an inventory or on the floor)
//   * every ingredient that left an inventory is explained by a started brew (and the other way round)
//   * iron ingots, water buckets, milk buckets and empty buckets are conserved
//   * water and upgrade levels stay in range, a machine never holds a brew and a finished drink at once
//   * at the end every player can still open a menu (no lock left behind)
import { readFileSync } from 'node:fs';
import { sim, ItemStack, advance, fire, clock, makePlayer, setBlock, removeBlock, dim } from './harness.mjs';
import { ActionFormData } from '@minecraft/server-ui';
const target = process.argv[2];
const SEEDS = Number(process.argv[3] ?? 40), STEPS = Number(process.argv[4] ?? 400);
await import('./' + target);
sim.early = false;

const src = readFileSync(new URL('./' + target, import.meta.url), 'utf8');
const RECIPES = JSON.parse(src.match(/const RECIPES = (\[[\s\S]*?\n\]);/)[1]);
const BY_NAME = new Map(RECIPES.map(r => [r.name, r]));
const DRINKS = new Set(RECIPES.map(r => 'cp:' + r.id));
const BEANS = 'cp:coffee_beans', MILK = 'minecraft:milk_bucket', WATERB = 'minecraft:water_bucket', BUCKET = 'minecraft:bucket', INGOT = 'minecraft:iron_ingot';
const EXACT = ['minecraft:sugar', 'minecraft:ice', 'cp:flavor_syrup', 'minecraft:cocoa_beans', 'minecraft:pumpkin', 'minecraft:dried_kelp', MILK];

// ---- STRICT mode: behave like the real 2.0.0 API for players that are gone (everything throws)
let unhandled = 0;
process.on('unhandledRejection', e => { unhandled++; console.log('  UNHANDLED REJECTION: ' + e); });
const STRICT = process.env.STRICT !== '0';
function harden(p) {
  if (!STRICT) return p;
  const c = p.c, rawGet = p.getComponent;
  const gone = () => { if (!p.isValid) throw new Error('InvalidEntityError: player is not valid'); };
  for (const m of ['getItem', 'setItem', 'addItem']) { const f = c[m].bind(c); c[m] = (...a) => { gone(); return f(...a); }; }
  const size = c.size; Object.defineProperty(c, 'size', { get() { gone(); return size; } });
  p.getComponent = id => { gone(); return rawGet(id); };
  for (const m of ['sendMessage', 'playSound', 'getGameMode', 'addEffect']) { const f = p[m].bind(p); p[m] = (...a) => { gone(); return f(...a); }; }
  const osd = p.onScreenDisplay; const sab = osd.setActionBar; osd.setActionBar = m => { gone(); return sab(m); };
  for (const prop of ['location', 'dimension', 'selectedSlotIndex']) { let v = p[prop]; Object.defineProperty(p, prop, { get() { gone(); return v; }, set(x) { v = x; } }); }
  return p;
}

// ---- every form stays open until the fuzzer answers it
const pending = [];   // { p, buttons, title, resolve, reject }
ActionFormData.prototype.show = function (p) {
  if (!p || !p.isValid) return Promise.reject(new Error('player invalid'));
  return new Promise((resolve, reject) => pending.push({ p, title: this._t, buttons: this._btn.map(b => b.t), resolve, reject }));
};
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const LOCS = [{ x: 5, y: 64, z: 5 }, { x: -3, y: 70, z: 9 }];
const keyOf = l => 'cpcoffee:minecraft:overworld:' + l.x + ',' + l.y + ',' + l.z;
const blockAt = l => sim.blocks.get(l.x + ',' + l.y + ',' + l.z);
const plain = m => m.replace(/§./g, '');
const isMain = t => /^COFFEE\s+MACHINE$/.test(plain(String(t)));   // the main menu (not Recipes / Upgrades / Info)

let problems = 0;
const seen = new Map(), badSeeds = new Set();
function problem(seed, step, what, detail) {
  badSeeds.add(seed); problems++;
  const n = (seen.get(what) ?? 0) + 1; seen.set(what, n);
  if (n <= 2) console.log(`  PROBLEM seed=${seed} step=${step}: ${what}  ${detail !== undefined ? JSON.stringify(detail) : ''}`);
}
const cover = { brews: 0, milkBrews: 0, collects: 0, fills: 0, upgrades: 0, savedWater: 0, beanDiscount: 0, destroyedWithDrink: 0, destroyedWithIngots: 0, destroys: 0, ghostTries: 0 };

for (let seed = 1; seed <= SEEDS; seed++) {
  sim.props.clear(); sim.players.length = 0; sim.blocks.clear(); sim.spawned.length = 0; pending.length = 0;
  const R = rng(seed * 7919);
  const pick = arr => arr[Math.floor(R() * arr.length)];
  const players = ['a' + seed, 'b' + seed, 'c' + seed].map(n => harden(makePlayer(n)));
  const given = new Map();
  const log = [];
  function giveStuff(p) {
    // count what really went in (the harness put() adds what fits, then throws)
    const add = (id, n) => { const b = p.c.n(id); try { p.c.put(id, n); } catch { } given.set(id, (given.get(id) ?? 0) + p.c.n(id) - b); };
    add(BEANS, 6); add('minecraft:sugar', 2); add('minecraft:ice', 2); add('cp:flavor_syrup', 1); add('minecraft:cocoa_beans', 1);
    add('minecraft:pumpkin', 1); add('minecraft:dried_kelp', 1); add(INGOT, 3); add(MILK, 1); add(WATERB, 1);
  }
  players.forEach(giveStuff);
  for (const l of LOCS) { const b = setBlock(l.x, l.y, l.z, 'cp:coffee_machine'); fire('a.place', { block: b, dimension: dim, player: players[0] }); }

  const present = pred => {
    let n = 0;
    for (const p of players) for (const s of p.c.slots) if (s && pred(s.typeId)) n += s.amount;
    for (const d of sim.spawned) if (pred(d.id)) n += d.n;
    return n;
  };
  const allMsgs = () => players.flatMap(p => p.msgs.map(plain));

  function invariants(step) {
    const tail = { last: log.slice(-8) };
    let embedded = 0, embIngots = 0;
    for (const l of LOCS) {
      const raw = sim.props.get(keyOf(l));
      if (raw === undefined) continue;
      if (blockAt(l)?.typeId !== 'cp:coffee_machine') problem(seed, step, 'saved data without a machine', { raw, ...tail });
      const s = JSON.parse(raw);
      if (s.output && s.brew) problem(seed, step, 'machine holds output AND brew', s);
      if (s.output || s.brew) embedded++;
      embIngots += (s.speed || 0) + (s.capacity || 0) + (s.efficiency || 0);
      if ((s.water ?? 0) < 0 || (s.water ?? 0) > 4 + (s.capacity || 0) * 2) problem(seed, step, 'water out of range', s);
      for (const u of ['speed', 'capacity', 'efficiency']) if ((s[u] || 0) > 3 || (s[u] || 0) < 0) problem(seed, step, 'level out of range', s);
    }
    const msgs = allMsgs();
    const started = msgs.map(m => /\] Brewing (.+?)\.\.\. ready in/.exec(m)?.[1]).filter(Boolean);
    const fills = msgs.filter(m => /\] Water tank filled/.test(m)).length;
    // drinks
    const drinks = present(id => DRINKS.has(id)) + embedded;
    if (drinks !== started.length) problem(seed, step, 'drinks != brews started', { drinks, brews: started.length, ...tail });
    // ingredients
    const exact = new Map(EXACT.map(id => [id, 0])); let beanMin = 0, beanMax = 0;
    for (const name of started) {
      const r = BY_NAME.get(name);
      if (!r) { problem(seed, step, 'brew message names an unknown recipe', name); continue; }
      for (const [id, n] of Object.entries(r.ingredients)) {
        if (id === BEANS) { beanMax += n; beanMin += n > 1 ? n - 1 : n; } else exact.set(id, exact.get(id) + n);
      }
    }
    for (const id of EXACT) {
      const used = (given.get(id) ?? 0) - present(x => x === id);
      if (used !== exact.get(id)) problem(seed, step, 'ingredient not balanced: ' + id, { used, expected: exact.get(id), ...tail });
    }
    const beansUsed = (given.get(BEANS) ?? 0) - present(x => x === BEANS);
    if (beansUsed < beanMin || beansUsed > beanMax) problem(seed, step, 'beans not balanced', { beansUsed, beanMin, beanMax, ...tail });
    // buckets
    const waterUsed = (given.get(WATERB) ?? 0) - present(x => x === WATERB);
    if (waterUsed !== fills) problem(seed, step, 'water buckets != fills', { waterUsed, fills, ...tail });
    const empties = present(x => x === BUCKET);
    if (empties !== exact.get(MILK) + fills) problem(seed, step, 'empty buckets not balanced', { empties, milk: exact.get(MILK), fills, ...tail });
    // ingots
    const ing = present(id => id === INGOT) + embIngots;
    if (ing !== (given.get(INGOT) ?? 0)) problem(seed, step, 'ingots not conserved', { have: ing, given: given.get(INGOT), ...tail });
  }

  for (let step = 0; step < STEPS; step++) {
    const r = R();
    const free = players.filter(p => p.isValid && !pending.some(f => f.p === p));
    if (r < 0.30 && free.length) {                      // tap a machine
      const p = pick(free), l = pick(LOCS), b = blockAt(l);
      if (b) {
        p.selectedSlotIndex = Math.floor(R() * 9);
        const x = R();
        if (x < 0.35) {                                 // the player moves a water bucket into the hand first
          const j = p.c.slots.findIndex(s => s?.typeId === WATERB);
          if (j >= 0) { const h = p.selectedSlotIndex; [p.c.slots[h], p.c.slots[j]] = [p.c.slots[j], p.c.slots[h]]; }
        } else if (x < 0.6) {                           // ... or just reshuffles the inventory
          const j = Math.floor(R() * 36), h = p.selectedSlotIndex; [p.c.slots[h], p.c.slots[j]] = [p.c.slots[j], p.c.slots[h]];
        }
        p.isSneaking = R() < 0.12;
        const item = p.c.getItem(p.selectedSlotIndex);
        const ev = { block: b, player: p, blockFace: 'Up', isFirstEvent: R() < 0.93, itemStack: item, cancel: false };
        fire('b.interact', ev);
        if (!ev.cancel || R() < 0.2) fire('a.interact', { block: b, player: p, blockFace: 'Up', isFirstEvent: true, beforeItemStack: item, itemStack: item });
        log.push(`tap ${p.name} slot${p.selectedSlotIndex}=${item?.typeId ?? 'empty'}${p.isSneaking ? ' sneak' : ''}`);
        await advance(1 + Math.floor(R() * 5));
      }
    } else if (r < 0.64 && pending.length) {            // answer a form
      const i = Math.floor(R() * pending.length), f = pending.splice(i, 1)[0];
      if (R() < 0.10) { f.resolve({ canceled: true, cancelationReason: 'UserClosed' }); log.push(`close ${f.p.name} ${f.title}`); }
      else {
        let sel = Math.floor(R() * f.buttons.length);
        if (isMain(f.title) && R() < 0.45) sel = R() < 0.55 ? 0 : 1;      // lean towards Brew / Collect
        if (!isMain(f.title) && !LOCS.every(blockAt)) cover.ghostTries++;
        f.resolve({ canceled: false, selection: sel }); log.push(`press ${f.p.name} ${f.title} -> ${f.buttons[sel]}`);
      }
      await advance(1);
    } else if (r < 0.75) {                              // time passes
      clock.now += Math.floor(R() * 26000); clock.rnd = R();
      await advance(1 + Math.floor(R() * 25));
      log.push('time');
    } else if (r < 0.80) {                              // break / explode
      const l = pick(LOCS), b = blockAt(l);
      if (b) {
        const before = sim.spawned.length;
        removeBlock(b);
        if (R() < 0.7) fire('a.break', { block: { location: { ...l }, typeId: 'minecraft:air' }, dimension: dim, player: pick(players), brokenBlockPermutation: { type: { id: 'cp:coffee_machine' } } });
        else fire('a.explode', { block: { location: { ...l }, typeId: 'minecraft:air' }, dimension: dim, explodedBlockPermutation: { type: { id: 'cp:coffee_machine' } } });
        cover.destroys++;
        const dropped = sim.spawned.slice(before);
        if (dropped.some(d => DRINKS.has(d.id))) cover.destroyedWithDrink++;
        if (dropped.some(d => d.id === INGOT)) cover.destroyedWithIngots++;
        log.push('destroy ' + keyOf(l));
        await advance(1);
      }
    } else if (r < 0.88) {                              // place
      const l = pick(LOCS);
      if (!blockAt(l)) { const b = setBlock(l.x, l.y, l.z, 'cp:coffee_machine'); fire('a.place', { block: b, dimension: dim, player: pick(players) }); log.push('place ' + keyOf(l)); await advance(1); }
    } else if (r < 0.91) {                              // leave / rejoin
      const p = pick(players);
      if (p.isValid) {
        p.isValid = false; fire('a.leave', { playerId: p.id, playerName: p.name });
        for (let i = pending.length - 1; i >= 0; i--) if (pending[i].p === p) pending.splice(i, 1)[0].reject(new Error('PlayerQuit'));
        log.push('leave ' + p.name);
      } else { p.isValid = true; log.push('join ' + p.name); }
      await advance(1);
    } else if (r < 0.95) {                              // pick up what is on the floor
      const p = pick(players.filter(x => x.isValid).concat(players[0]));
      for (let i = sim.spawned.length - 1; i >= 0; i--) {
        const d = sim.spawned[i];
        try { const left = p.c.addItem(new ItemStack(d.id, d.n)); if (!left) sim.spawned.splice(i, 1); else d.n = left.amount; } catch { }
      }
      log.push('pickup ' + p.name);
    } else {                                            // more supplies
      giveStuff(pick(players)); log.push('supplies');
    }
    invariants(step);
  }
  // coverage
  const msgs = allMsgs();
  for (const m of msgs) {
    const name = /\] Brewing (.+?)\.\.\. ready in/.exec(m)?.[1];
    if (name) { cover.brews++; if (BY_NAME.get(name)?.ingredients[MILK]) cover.milkBrews++; if (/Efficiency saved the water/.test(m)) cover.savedWater++; }
    if (/\] You got a /.test(m)) cover.collects++;
    if (/\] Water tank filled/.test(m)) cover.fills++;
    if (/upgraded to level/.test(m)) cover.upgrades++;
  }
  {                                                     // how many beans the Efficiency 2+ discount saved in this seed
    let beanMax = 0;
    for (const m of msgs) { const name = /\] Brewing (.+?)\.\.\. ready in/.exec(m)?.[1]; if (name) beanMax += BY_NAME.get(name)?.ingredients[BEANS] ?? 0; }
    cover.beanDiscount += beanMax - ((given.get(BEANS) ?? 0) - present(x => x === BEANS));
  }
  // locks: close everything, then everybody must be able to open a menu
  for (const p of players) p.isValid = true;
  while (pending.length) { pending.shift().resolve({ canceled: true }); await advance(1); }
  await advance(10);
  for (const l of LOCS) if (!blockAt(l)) { const b = setBlock(l.x, l.y, l.z, 'cp:coffee_machine'); fire('a.place', { block: b, dimension: dim, player: players[0] }); }
  for (const p of players) {
    p.isSneaking = false; p.selectedSlotIndex = 0;
    const hold = p.c.slots[0]; p.c.slots[0] = undefined;
    const b = blockAt(LOCS[0]);
    fire('b.interact', { block: b, player: p, blockFace: 'Up', isFirstEvent: true, itemStack: undefined, cancel: false });
    await advance(6);
    const mine = pending.filter(f => f.p === p);
    if (mine.length !== 1) problem(seed, 'end', 'player cannot open exactly one menu at the end (lock leak?)', { name: p.name, forms: mine.length });
    for (const f of mine) { pending.splice(pending.indexOf(f), 1); f.resolve({ canceled: true }); }
    await advance(2);
    p.c.slots[0] = hold;
  }
}
console.log(`\n${target}: fuzz ${SEEDS} seeds x ${STEPS} steps -> ${problems} invariant violations`);
for (const [k, v] of seen) console.log(`   ${v} x ${k}`);
console.log('   seeds with at least one violation: ' + badSeeds.size + ' of ' + SEEDS);
console.log('   coverage: ' + JSON.stringify(cover));
console.log('   unhandled promise rejections: ' + unhandled + (STRICT ? '  (strict invalid-player mode)' : ''));
process.exitCode = (problems || unhandled) ? 1 : 0;
