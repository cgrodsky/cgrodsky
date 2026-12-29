// Shared test helpers: fake players, containers, blocks and a "tap" that behaves like the real events.
import { sim, ItemStack, advance, fire, MAX } from '@minecraft/server';
import { ui } from '@minecraft/server-ui';
export { sim, ItemStack, advance, fire, ui };

export const clock = { now: 1_000_000, rnd: 0.99 };
Date.now = () => clock.now;
Math.random = () => clock.rnd;

let fails = 0, passes = 0;
export function check(name, cond, detail = '') {
  if (cond) { passes++; console.log('  PASS  ' + name); }
  else { fails++; console.log('  FAIL  ' + name + (detail !== '' ? '   -> ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); }
}
export function done(label) { console.log(`\n${label}: ${passes} passed, ${fails} failed`); process.exitCode = fails ? 1 : 0; }

export class Container {
  constructor(n = 36) { this.size = n; this.slots = Array(n).fill(undefined); }
  getItem(i) { const s = this.slots[i]; return s ? new ItemStack(s.typeId, s.amount) : undefined; }
  setItem(i, it) { this.slots[i] = it ? { typeId: it.typeId, amount: it.amount } : undefined; }
  addItem(it) {
    let left = it.amount; const max = MAX(it.typeId);
    for (const s of this.slots) if (s && s.typeId === it.typeId && s.amount < max) { const q = Math.min(left, max - s.amount); s.amount += q; left -= q; if (!left) return undefined; }
    for (let i = 0; i < this.size; i++) if (!this.slots[i]) { const q = Math.min(left, max); this.slots[i] = { typeId: it.typeId, amount: q }; left -= q; if (!left) return undefined; }
    return new ItemStack(it.typeId, left);
  }
  n(id) { return this.slots.reduce((a, s) => a + (s && s.typeId === id ? s.amount : 0), 0); }
  put(id, amount = 1, slot) { if (slot !== undefined) { this.slots[slot] = { typeId: id, amount }; return; } const l = this.addItem(new ItemStack(id, amount)); if (l) throw new Error('test inventory full'); }
  clear() { this.slots.fill(undefined); }
}
export const dim = {
  id: 'minecraft:overworld',
  spawnItem(it, loc) { sim.spawned.push({ id: it.typeId, n: it.amount, loc }); return {}; },
  getBlock(loc) { return sim.blocks.get(loc.x + ',' + loc.y + ',' + loc.z); },
};
export function makePlayer(name) {
  const c = new Container();
  const p = {
    id: 'id_' + name, name, isValid: true, isSneaking: false, selectedSlotIndex: 0, location: { x: 5.5, y: 64, z: 3.5 }, dimension: dim,
    msgs: [], bars: [], sounds: [], effects: [], mode: 'Survival', c,
    getComponent: id => (id === 'minecraft:inventory' || id === 'inventory') ? { container: c } : undefined,
    sendMessage(m) { this.msgs.push(String(m)); }, playSound(s) { this.sounds.push(s); },
    onScreenDisplay: { setActionBar: m => p.bars.push(String(m)) },
    getGameMode() { return this.mode; }, addEffect(e, d, o) { this.effects.push([e, d, o]); },
  };
  sim.players.push(p);
  return p;
}
export function setBlock(x, y, z, typeId) { const b = { typeId, isValid: true, location: { x, y, z }, dimension: dim }; sim.blocks.set(x + ',' + y + ',' + z, b); return b; }
export function removeBlock(b) { sim.blocks.delete(b.location.x + ',' + b.location.y + ',' + b.location.z); b.isValid = false; }

// One press of the use button on a block. held = how many ticks the button stays down.
// Mirrors the game: the before-event fires every tick while held (isFirstEvent only on the first);
// if nothing cancels it, the after-event fires too.
export async function tap(p, block, { held = 1, face = 'North' } = {}) {
  const out = { cancelled: [], afterFired: 0 };
  for (let i = 0; i < held; i++) {
    const item = p.c.getItem(p.selectedSlotIndex);
    const ev = { block, player: p, blockFace: face, isFirstEvent: i === 0, itemStack: item, cancel: false, faceLocation: { x: 0, y: 0, z: 0 } };
    fire('b.interact', ev);
    out.cancelled.push(ev.cancel);
    if (!ev.cancel) { out.afterFired++; fire('a.interact', { block, player: p, blockFace: face, isFirstEvent: i === 0, beforeItemStack: item, itemStack: item, faceLocation: { x: 0, y: 0, z: 0 } }); }
    await advance(1);
  }
  await advance(3);
  return out;
}
export const last = (arr, n = 1) => arr[arr.length - n];
