// Randomised conservation test for the water filter script.
// usage: node fuzz_water.mjs <built.js> [seeds] [steps]
import { sim, ItemStack, advance, fire, ui, makePlayer, setBlock, removeBlock } from './harness.mjs';
import { ActionFormData } from '@minecraft/server-ui';
const target = process.argv[2];
const SEEDS = Number(process.argv[3] ?? 40), STEPS = Number(process.argv[4] ?? 400);
await import('./' + target);
sim.early = false;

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
const _makePlayer = makePlayer;

const pending = [];
ActionFormData.prototype.show = function (p) {
  if (!p || !p.isValid) return Promise.reject(new Error('player invalid'));
  return new Promise((resolve, reject) => pending.push({ p, title: this._t, buttons: this._btn.map(b => b.t), resolve, reject }));
};
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const KINDS = ['minecraft:water_bucket', 'cp:filtered_water_bucket', 'cp:unfiltered_water_bucket', 'minecraft:bucket'];
let problems = 0; const seen = new Map();
const cover = { filtered: 0, unfiltered: 0, refusedSwap: 0 };
const problem = (seed, step, what, detail) => { problems++; const n = (seen.get(what) ?? 0) + 1; seen.set(what, n); if (n <= 3) console.log(`  PROBLEM seed=${seed} step=${step}: ${what} ${JSON.stringify(detail)}`); };

for (let seed = 1; seed <= SEEDS; seed++) {
  sim.players.length = 0; sim.blocks.clear(); pending.length = 0;
  const R = rng(seed * 104729), pick = a => a[Math.floor(R() * a.length)];
  const players = ['a' + seed, 'b' + seed].map(n => harden(_makePlayer(n)));
  const F = setBlock(1, 64, 1, 'minecraft:acacia_planks');
  let given = 0; const log = [];
  for (const p of players) { p.c.put('minecraft:water_bucket', 1, 0); p.c.put('minecraft:water_bucket', 1, 1); p.c.put('minecraft:dirt', 5, 2); given += 2; }
  const total = () => players.reduce((a, p) => a + KINDS.reduce((x, k) => x + p.c.n(k), 0), 0);
  for (let step = 0; step < STEPS; step++) {
    const r = R();
    const free = players.filter(p => p.isValid && !pending.some(f => f.p === p));
    if (r < 0.35 && free.length) {
      const p = pick(free); p.selectedSlotIndex = Math.floor(R() * 4); p.isSneaking = R() < 0.1;
      const item = p.c.getItem(p.selectedSlotIndex);
      const ev = { block: F, player: p, blockFace: 'Up', isFirstEvent: R() < 0.9, itemStack: item, cancel: false };
      fire('b.interact', ev); log.push(`tap ${p.name} ${item?.typeId ?? 'empty'} cancel=${ev.cancel}`);
      await advance(1 + Math.floor(R() * 3));
    } else if (r < 0.6 && pending.length) {
      const f = pending.splice(Math.floor(R() * pending.length), 1)[0];
      if (R() < 0.15) f.resolve({ canceled: true }); else { const sel = Math.floor(R() * f.buttons.length); f.resolve({ canceled: false, selection: sel }); log.push(`press ${f.p.name} ${f.buttons[sel]}`); }
      await advance(1);
    } else if (r < 0.8) {
      await advance(1 + Math.floor(R() * 40)); log.push('time');
    } else if (r < 0.9) {            // shuffle inventory: swap two slots, or use up a bucket
      const p = pick(players.filter(x => x.isValid).concat(players.filter(x => x.isValid)).concat([null])); if (!p) continue;
      const a = Math.floor(R() * 4), b = Math.floor(R() * 4);
      const x = p.c.getItem(a), y = p.c.getItem(b); p.c.setItem(a, y); p.c.setItem(b, x); log.push(`swap ${p.name} ${a}<->${b}`);
      if (R() < 0.3) { const s = Math.floor(R() * 4), it = p.c.getItem(s); if (it && KINDS.includes(it.typeId) && it.typeId !== 'minecraft:bucket') { p.c.setItem(s, new ItemStack('minecraft:bucket', 1)); log.push(`drink/pour ${p.name} slot${s}`); } }
      if (R() < 0.3) { const s = Math.floor(R() * 4), it = p.c.getItem(s); if (it?.typeId === 'minecraft:bucket' && it.amount === 1) { p.c.setItem(s, new ItemStack('minecraft:water_bucket', 1)); log.push(`refill ${p.name} slot${s}`); } }
    } else {
      const p = pick(players);
      if (p.isValid) { p.isValid = false; fire('a.leave', { playerId: p.id, playerName: p.name }); for (let i = pending.length - 1; i >= 0; i--) if (pending[i].p === p) pending.splice(i, 1)[0].reject(new Error('PlayerQuit')); log.push('leave ' + p.name); }
      else { p.isValid = true; log.push('join ' + p.name); }
      await advance(1);
    }
    if (total() !== given) problem(seed, step, 'bucket count changed', { have: total(), given, last: log.slice(-8) });
    { const dirt = players.reduce((a, p) => a + p.c.n('minecraft:dirt'), 0); if (dirt !== 5 * players.length) problem(seed, step, 'another item was overwritten (dirt count changed)', { dirt, last: log.slice(-8) }); }
    for (const p of players) for (const s of p.c.slots) if (s && KINDS.includes(s.typeId) && s.typeId !== 'minecraft:bucket' && s.amount !== 1) problem(seed, step, 'stacked bucket', s);
  }
  for (const p of players) {
    cover.filtered += p.bars.filter(m => /Filtered water ready/.test(m)).length;
    cover.unfiltered += p.bars.filter(m => /Unfiltered water ready/.test(m)).length;
    cover.refusedSwap += p.msgs.filter(m => /Nothing was changed/.test(m)).length;
  }
  for (const p of players) p.isValid = true;
  while (pending.length) { pending.shift().resolve({ canceled: true }); await advance(1); }
  await advance(90);
  for (const p of players) {
    // an empty hand only shows a hint, so the lock check taps with a water bucket (taken away again afterwards)
    const wb = new ItemStack('minecraft:water_bucket', 1);
    p.isSneaking = false; p.selectedSlotIndex = 8; p.c.setItem(8, wb);
    fire('b.interact', { block: F, player: p, blockFace: 'Up', isFirstEvent: true, itemStack: wb, cancel: false });
    await advance(6);
    const mine = pending.filter(f => f.p === p);
    if (mine.length !== 1) problem(seed, 'end', 'lock leak: player cannot open the filter', { name: p.name, forms: mine.length });
    for (const f of mine) { pending.splice(pending.indexOf(f), 1); f.resolve({ canceled: true }); }
    await advance(2);
    p.c.setItem(8, undefined);
  }
}
console.log(`\n${target}: fuzz ${SEEDS} seeds x ${STEPS} steps -> ${problems} invariant violations`);
for (const [k, v] of seen) console.log(`   ${v} x ${k}`);
console.log('   coverage: ' + JSON.stringify(cover));
console.log('   unhandled promise rejections: ' + unhandled + (STRICT ? '  (strict invalid-player mode)' : ''));
process.exitCode = (problems || unhandled) ? 1 : 0;
