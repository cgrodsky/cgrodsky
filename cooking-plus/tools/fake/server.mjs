// A small stand-in for @minecraft/server, written for these tests. NOT the game.
// Only what cp_main.js touches. Blocks live in sim.blocks; a chunk can be marked unloaded.
export const sim = {
  tick: 0, timers: [], nextId: 1, blocks: new Map(), props: new Map(), unloaded: new Set(), log: [],
  writes: 0, permSets: 0, subs: {}, players: new Map(), items: [], sounds: [], throwOnProp: false,
  types: {
    'minecraft:air': {}, 'minecraft:stone': {}, 'minecraft:moving_block': {},
    'cp:fridge': { 'cp:anim': 16 }, 'cp:microwave': { 'cp:anim': 16 }, 'cp:teapot': { 'cp:anim': 16 },
    'cp:toaster': { 'cp:anim': 16 }, 'cp:oven': { 'cp:anim': 16 }, 'cp:blender': { 'cp:anim': 16 },
    'cp:coffee': {}, 'cp:water_filter': {}, 'cp:vending': {}, 'cp:hot_plate': { 'cp:on': 2 }, 'cp:plate': {},
  },
};
const key = (d, l) => `${d}|${l.x},${l.y},${l.z}`;
const chunkKey = (d, l) => `${d}|${Math.floor(l.x / 16)},${Math.floor(l.z / 16)}`;
export function setBlock(dimId, l, typeId, states) { sim.blocks.set(key(dimId, l), { typeId, states: Object.assign({}, defaults(typeId), states || {}) }); }
function defaults(typeId) { const o = {}; const t = sim.types[typeId] || {}; for (const s in t) o[s] = s === 'cp:on' ? false : 0; return o; }
export function getRaw(dimId, l) { return sim.blocks.get(key(dimId, l)) || { typeId: 'minecraft:air', states: {} }; }
export function setLoaded(dimId, l, on) { const c = chunkKey(dimId, l); if (on) sim.unloaded.delete(c); else sim.unloaded.add(c); }
class Permutation {
  constructor(typeId, states) { this.type = { id: typeId }; this._s = Object.assign({}, states); }
  withState(name, value) {
    const t = sim.types[this.type.id] || {};
    if (!(name in t)) throw new Error(`Failed to resolve block state '${name}' for ${this.type.id}`);
    if (name === 'cp:on') { if (typeof value !== 'boolean') throw new Error('bad value'); }
    else if (!Number.isInteger(value) || value < 0 || value >= t[name]) throw new Error(`value ${value} out of range for ${name}`);
    return new Permutation(this.type.id, Object.assign({}, this._s, { [name]: value }));
  }
  getState(name) { return this._s[name]; }
  getAllStates() { return Object.assign({}, this._s); }
}
class Block {
  constructor(dim, l) { this.dimension = dim; this.location = { x: l.x, y: l.y, z: l.z }; }
  get _loaded() { return !sim.unloaded.has(chunkKey(this.dimension.id, this.location)); }
  get isValid() { return this._loaded; }
  get typeId() { if (!this._loaded) throw new Error('LocationInUnloadedChunkError'); return getRaw(this.dimension.id, this.location).typeId; }
  get permutation() { if (!this._loaded) throw new Error('LocationInUnloadedChunkError'); const r = getRaw(this.dimension.id, this.location); return new Permutation(r.typeId, r.states); }
  setPermutation(p) {
    if (!this._loaded) throw new Error('LocationInUnloadedChunkError');
    sim.permSets++;
    sim.blocks.set(key(this.dimension.id, this.location), { typeId: p.type.id, states: Object.assign({}, p._s) });
    if (sim.onSet) sim.onSet(this.dimension.id, this.location, p);
  }
}
class Dimension {
  constructor(id) { this.id = id; }
  get heightRange() { return this.id === 'minecraft:nether' ? { min: 0, max: 128 } : { min: -64, max: 320 }; }   // as measured on 1.26.71 (CLAUDE.md)
  getBlock(l) { if (sim.unloaded.has(chunkKey(this.id, l))) return undefined; return new Block(this, l); }
  getBlocks(vol, filter, allowUnloaded) {      // (added for the look around the players: the machines of some kinds inside a box)
    sim.scans = (sim.scans || 0) + 1;
    const lo = { x: Math.min(vol.from.x, vol.to.x), y: Math.min(vol.from.y, vol.to.y), z: Math.min(vol.from.z, vol.to.z) };
    const hi = { x: Math.max(vol.from.x, vol.to.x), y: Math.max(vol.from.y, vol.to.y), z: Math.max(vol.from.z, vol.to.z) };
    const types = new Set((filter && filter.includeTypes) || []), list = [];
    for (const [k, b] of sim.blocks) {
      const i = k.lastIndexOf('|'); if (k.slice(0, i) !== this.id || !types.has(b.typeId)) continue;
      const [x, y, z] = k.slice(i + 1).split(',').map(Number);
      if (x < lo.x || x > hi.x || y < lo.y || y > hi.y || z < lo.z || z > hi.z) continue;
      if (sim.unloaded.has(chunkKey(this.id, { x, y, z }))) { if (!allowUnloaded) throw new Error('UnloadedChunksError'); continue; }
      list.push({ x, y, z });
    }
    return { getBlockLocationIterator: () => list[Symbol.iterator]() };
  }
  spawnItem(stack, loc) { sim.items.push({ dim: this.id, id: stack.typeId, n: stack.amount, loc }); }
  playSound(id, loc, o) { sim.sounds.push({ id, loc }); }
  getPlayers() { return []; }
  getEntities() { return []; }
  runCommand() { return { successCount: 1 }; }
}
const dims = new Map();
function ev() { const subs = []; return { subscribe(cb) { subs.push(cb); return cb; }, unsubscribe() {}, _subs: subs, fire(e) { for (const s of subs) s(e); } }; }
export const world = {
  getDimension(id) { const full = id.includes(':') ? id : 'minecraft:' + id; if (!['minecraft:overworld', 'minecraft:nether', 'minecraft:the_end'].includes(full)) throw new Error('no such dimension ' + id); if (!dims.has(full)) dims.set(full, new Dimension(full)); return dims.get(full); },
  getDynamicProperty(k) { if (sim.throwOnProp) throw new Error('world not ready'); return sim.props.get(k); },
  setDynamicProperty(k, v) { if (sim.throwOnProp) throw new Error('world not ready'); sim.writes++; if (typeof v === 'string' && v.length > 32767) throw new Error('string too long'); if (v === undefined) sim.props.delete(k); else sim.props.set(k, v); },
  getDynamicPropertyIds() { return [...sim.props.keys()]; },
  getEntity(id) { return sim.players.get(id); },
  getPlayers() { return [...sim.players.values()]; },
  beforeEvents: { playerInteractWithBlock: ev(), playerBreakBlock: ev(), itemUse: ev() },
  afterEvents: { playerBreakBlock: ev(), blockExplode: ev(), playerPlaceBlock: ev(), itemCompleteUse: ev(), playerLeave: ev(), worldLoad: ev(), playerInteractWithBlock: ev() },
};
export const system = {
  get currentTick() { return sim.tick; },
  run(cb) { return this.runTimeout(cb, 1); },
  runTimeout(cb, n) { const id = sim.nextId++; sim.timers.push({ id, due: sim.tick + Math.max(1, n | 0), cb }); return id; },
  runInterval(cb, n) { const id = sim.nextId++; sim.timers.push({ id, due: sim.tick + Math.max(1, n | 0), cb, every: Math.max(1, n | 0) }); return id; },
  clearRun(id) { sim.timers = sim.timers.filter((t) => t.id !== id); },
  sendScriptEvent() {},
  afterEvents: { scriptEventReceive: ev() },
};
// one game tick: everything that is due, in the order it was asked for; then let promises settle
export async function step(n) {
  for (let i = 0; i < (n || 1); i++) {
    sim.tick++;
    const due = sim.timers.filter((t) => t.due <= sim.tick).sort((a, b) => a.due - b.due || a.id - b.id);
    for (const t of due) {
      if (!sim.timers.includes(t)) continue;
      if (t.every) t.due = sim.tick + t.every; else sim.timers.splice(sim.timers.indexOf(t), 1);
      try { t.cb(); } catch (e) { sim.log.push('UNCAUGHT in timer: ' + (e && e.stack || e)); }
    }
    for (let j = 0; j < 8; j++) await Promise.resolve();
    await new Promise((r) => setImmediate(r));
    if (sim.afterTick) sim.afterTick();
  }
}
export class ItemStack {
  constructor(typeId, amount) { if (typeof typeId !== 'string' || !/^[a-z_]+:[a-z0-9_]+$/.test(typeId)) throw new Error('bad item'); this.typeId = typeId; this.maxAmount = /bucket/.test(typeId) && typeId !== 'minecraft:bucket' ? 1 : 64; this.amount = Math.min(amount || 1, this.maxAmount); this.localizationKey = 'item.' + typeId; }
  isStackableWith(o) { return o.typeId === this.typeId; }
  getComponent() { return undefined; }
  hasTag() { return false; }
}
class Container {
  constructor() { this.size = 36; this.slots = new Array(36).fill(undefined); }
  getItem(i) { const s = this.slots[i]; if (!s) return undefined; const c = new ItemStack(s.typeId, s.amount); return c; }
  setItem(i, it) { this.slots[i] = it ? { typeId: it.typeId, amount: it.amount } : undefined; }
  addItem(it) { let n = it.amount; for (let i = 0; i < this.size && n > 0; i++) { const s = this.slots[i]; if (s && s.typeId === it.typeId && s.amount < it.maxAmount) { const k = Math.min(n, it.maxAmount - s.amount); s.amount += k; n -= k; } } for (let i = 0; i < this.size && n > 0; i++) { if (!this.slots[i]) { const k = Math.min(n, it.maxAmount); this.slots[i] = { typeId: it.typeId, amount: k }; n -= k; } } if (n > 0) { const l = new ItemStack(it.typeId, n); return l; } return undefined; }
  count(id) { return this.slots.reduce((a, s) => a + (s && s.typeId === id ? s.amount : 0), 0); }
  clearAll() { this.slots.fill(undefined); }
}
export class Player {
  constructor(name, dimId, loc) { this.id = 'P' + name; this.name = name; this.typeId = 'minecraft:player'; this.isValid = true; this.isSneaking = false; this.dimension = world.getDimension(dimId || 'overworld'); this.location = loc || { x: 0, y: 0, z: 0 }; this.container = new Container(); this.msgs = []; this.bar = []; this.props = new Map(); this.selectedSlotIndex = 0; this.onScreenDisplay = { setActionBar: (t) => this.bar.push(t) }; sim.players.set(this.id, this); }
  getComponent(n) { return n === 'minecraft:inventory' ? { container: this.container } : undefined; }
  sendMessage(m) { this.msgs.push(m); }
  playSound() {}
  runCommand() { return { successCount: 1 }; }
  getGameMode() { return 'Survival'; }
  getDynamicProperty(k) { return this.props.get(k); }
  setDynamicProperty(k, v) { this.props.set(k, v); }
  getBlockFromViewDirection() { return undefined; }
  getEntitiesFromViewDirection() { return []; }
  getHeadLocation() { return this.location; }
}
export const Entity = Player, Dimension_ = Dimension;
export { Dimension, Block, Permutation as BlockPermutation };
export const ScreenDisplay = class {};
export class BlockVolume { constructor(from, to) { this.from = from; this.to = to; } }
export function reset() { sim.tick = 0; sim.timers = []; sim.blocks.clear(); sim.props.clear(); sim.unloaded.clear(); sim.log = []; sim.writes = 0; sim.permSets = 0; sim.players.clear(); sim.items = []; sim.sounds = []; }
