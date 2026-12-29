// Cooking Plus - Coffee Machine (v1.4.1)
//
// How it works in game:
//   * Tap the machine while holding a water bucket to fill the water tank.
//   * Tap the machine with anything else to open the menu.
//   * Pick a recipe, press Brew, and come back when it is done to collect the drink.
//   * Sneak + tap with a block in your hand to build against the machine like a normal block.
import { world, system, ItemStack } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';

const MACHINE = 'cp:coffee_machine';

const RECIPES = [
  {"id": "black_coffee", "name": "Black Coffee", "ingredients": {"cp:coffee_beans": 1}},
  {"id": "espresso", "name": "Espresso", "ingredients": {"cp:coffee_beans": 1}},
  {"id": "double_espresso", "name": "Double Espresso", "ingredients": {"cp:coffee_beans": 2}},
  {"id": "americano", "name": "Americano", "ingredients": {"cp:coffee_beans": 1}},
  {"id": "macchiato", "name": "Macchiato", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1}},
  {"id": "latte", "name": "Latte", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1}},
  {"id": "cappuccino", "name": "Cappuccino", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1}},
  {"id": "flat_white", "name": "Flat White", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1}},
  {"id": "cafe_mocha", "name": "Cafe Mocha", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1, "minecraft:sugar": 1, "minecraft:cocoa_beans": 1}},
  {"id": "caramel_macchiato", "name": "Caramel Macchiato", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1, "minecraft:sugar": 1, "cp:flavor_syrup": 1}},
  {"id": "iced_coffee", "name": "Iced Coffee", "ingredients": {"cp:coffee_beans": 1, "minecraft:ice": 1}},
  {"id": "cold_brew", "name": "Cold Brew", "ingredients": {"cp:coffee_beans": 1}},
  {"id": "nitro_cold_brew", "name": "Nitro Cold Brew", "ingredients": {"cp:coffee_beans": 1}},
  {"id": "iced_latte", "name": "Iced Latte", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1, "minecraft:ice": 1}},
  {"id": "frappuccino", "name": "Frappuccino", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1, "minecraft:sugar": 1, "minecraft:ice": 1}},
  {"id": "affogato", "name": "Affogato", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1}},
  {"id": "cortado", "name": "Cortado", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1}},
  {"id": "turkish_coffee", "name": "Turkish Coffee", "ingredients": {"cp:coffee_beans": 1}},
  {"id": "cream_coffee", "name": "Cream Coffee", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1, "minecraft:sugar": 1}},
  {"id": "cafe_au_lait", "name": "Cafe au Lait", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1}},
  {"id": "pumpkin_spice_latte", "name": "Pumpkin Spice Latte", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1, "minecraft:sugar": 1, "cp:flavor_syrup": 1, "minecraft:pumpkin": 1}},
  {"id": "dirty_matcha_latte", "name": "Dirty Matcha Latte", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1, "minecraft:dried_kelp": 1}},
  {"id": "vienna_coffee", "name": "Vienna Coffee", "ingredients": {"cp:coffee_beans": 1, "minecraft:milk_bucket": 1, "minecraft:sugar": 1}},
  {"id": "red_eye", "name": "Red Eye", "ingredients": {"cp:coffee_beans": 2}}
];

const PER_PAGE = 4;
const PAGES = Math.max(1, Math.ceil(RECIPES.length / PER_PAGE));
const MAX_LEVEL = 3;
const BY_ID = new Map(RECIPES.map(r => [r.id, r]));
const DRINKS = new Set(RECIPES.map(r => 'cp:' + r.id));

// ---------------------------------------------------------------- small helpers
const ok = x => { try { return typeof x?.isValid === 'function' ? x.isValid() : !!x?.isValid; } catch { return false; } };
const nice = id => String(id).split(':').pop().split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const drinkName = id => BY_ID.get(id)?.name ?? nice(id);
const inv = p => p.getComponent('minecraft:inventory')?.container;
const tell = (p, msg) => { try { p.sendMessage('§6[Coffee]§r ' + msg); } catch {} };
const ding = (p, sound) => { try { p.playSound(sound); } catch {} };
const bar = (p, msg) => { try { p.onScreenDisplay.setActionBar(msg); } catch {} };
const isCreative = p => { try { return String(p.getGameMode()).toLowerCase() === 'creative'; } catch { return false; } };

function count(c, id) {
  let n = 0;
  for (let i = 0; i < c.size; i++) { const it = c.getItem(i); if (it?.typeId === id) n += it.amount; }
  return n;
}
function take(c, id, n) {
  for (let i = 0; i < c.size && n > 0; i++) {
    const it = c.getItem(i);
    if (it?.typeId !== id) continue;
    const q = Math.min(n, it.amount);
    n -= q;
    if (q === it.amount) c.setItem(i, undefined);
    else { it.amount -= q; c.setItem(i, it); }
  }
}
// Put an item in the player's inventory; anything that does not fit drops at their feet.
function give(p, id, amount = 1) {
  try {
    const stack = new ItemStack(id, amount);
    const c = inv(p);
    const left = c ? c.addItem(stack) : stack;
    if (left) p.dimension.spawnItem(left, p.location);
  } catch (e) { console.warn('[coffee] could not give ' + id + ': ' + e); }
}

// ---------------------------------------------------------------- saved data
// One JSON string per machine, saved on the world under a key made from where the machine is.
//   { water, speed, capacity, efficiency, sel, output, brew: { id, start, end } }
const keyAt = (dimId, l) => 'cpcoffee:' + dimId + ':' + l.x + ',' + l.y + ',' + l.z;
const keyOf = block => keyAt(block.dimension.id, block.location);
function load(k) {
  try {
    const v = JSON.parse(world.getDynamicProperty(k) || '{}');
    return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  } catch { return {}; }
}
function save(k, s) { try { world.setDynamicProperty(k, JSON.stringify(s)); } catch (e) { console.warn('[coffee] save failed: ' + e); } }
function wipe(k) { try { world.setDynamicProperty(k, undefined); } catch {} }

const lvl = (s, u) => Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(s[u]) || 0)));
const tank = s => 4 + lvl(s, 'capacity') * 2;                       // how much water fits
const water = s => Math.max(0, Math.min(tank(s), Math.floor(Number(s.water) || 0)));
const brewSecs = s => 20 - lvl(s, 'speed') * 4;                     // 20s, 16s, 12s, 8s
const saveChance = s => lvl(s, 'efficiency') * 25;                  // % chance a brew uses no water
const selOf = s => { const n = Math.floor(Number(s.sel) || 0); return (n >= 0 && n < RECIPES.length) ? n : 0; };

// What a recipe costs on this machine (Efficiency 2+ saves one bean on double-bean drinks).
function needFor(r, s) {
  const need = { ...r.ingredients };
  if (lvl(s, 'efficiency') >= 2 && need['cp:coffee_beans'] > 1) need['cp:coffee_beans'] -= 1;
  return need;
}

// A brew is saved as real-world milliseconds, so it keeps going while the menu is closed.
// settle() turns a finished brew into a drink waiting in the cup. Returns true if it changed anything.
function settle(k, s) {
  const b = s.brew;
  if (!b) return false;
  if (!BY_ID.has(b.id)) { delete s.brew; save(k, s); return true; }
  const now = Date.now(), start = Number(b.start), end = Number(b.end);
  // If the saved times make no sense (damaged data, or the device clock was changed) the drink is simply done,
  // so a machine can never get stuck "brewing" forever.
  const broken = !Number.isFinite(start) || !Number.isFinite(end) || end < start || end - start > 60000 || now < start - 5000;
  if (broken || now >= end) { s.output = b.id; delete s.brew; save(k, s); return true; }
  return false;
}
const percent = s => {
  const b = s.brew;
  if (!b) return 100;
  return Math.max(0, Math.min(99, Math.floor((Date.now() - b.start) / Math.max(1, b.end - b.start) * 100)));
};
const secsLeft = s => (s.brew ? Math.max(1, Math.ceil((s.brew.end - Date.now()) / 1000)) : 0);

// ---------------------------------------------------------------- menus
// Shows a form and gives back the answer, or null if it was closed.
async function ask(p, form) {
  try { const r = await form.show(p); return r.canceled ? null : r; } catch { return null; }
}
function machineStillThere(dim, loc) {
  try { return dim.getBlock(loc)?.typeId === MACHINE; } catch { return false; }
}
const GONE = 'The coffee machine is gone.';

const menuOpen = new Set();    // ids of players who have the machine menu open right now
const watchers = new Map();    // machine key -> who started the brew (for the progress bar)

// NOTE about form titles: the main Cooking Plus pack repaints any menu whose title contains the words
// "Coffee Machine" (it hides the buttons and turns the whole screen into button 1). These titles are
// in CAPITALS and have TWO spaces between the words, so they can never match - whether or not the
// game treats upper and lower case as the same. Keep both when changing a title.
const T_MAIN = 'COFFEE  MACHINE';
const T_INFO = 'COFFEE  MACHINE INFO';
async function menu(p, block) {
  if (menuOpen.has(p.id)) return;
  menuOpen.add(p.id);
  try {
    const dim = block.dimension, loc = block.location, k = keyOf(block);
    const there = () => machineStillThere(dim, loc);     // someone may break the machine while a menu is open
    while (true) {
      if (!ok(p) || !there()) return;
      const s = load(k);
      settle(k, s);
      const c = inv(p);
      if (!c) return;
      const r = RECIPES[selOf(s)];
      const need = needFor(r, s);

      const lines = [];
      lines.push('Water: ' + water(s) + ' / ' + tank(s) + (water(s) < 1 ? '  (tap me with a water bucket)' : ''));
      if (s.brew) lines.push('Status: Brewing ' + drinkName(s.brew.id) + ' ' + percent(s) + '% (' + secsLeft(s) + 's left)');
      else if (s.output) lines.push('Status: ' + drinkName(s.output) + ' is ready - press Collect!');
      else lines.push('Status: Ready');
      lines.push('');
      lines.push('Recipe: ' + r.name);
      for (const [id, n] of Object.entries(need)) {
        const have = count(c, id);
        lines.push('  ' + nice(id) + ': ' + have + ' / ' + n + (have >= n ? ' §2(ok)§r' : ' §4(need more)§r'));
      }
      lines.push('');
      lines.push('Speed ' + lvl(s, 'speed') + '/' + MAX_LEVEL + ' | Capacity ' + lvl(s, 'capacity') + '/' + MAX_LEVEL + ' | Efficiency ' + lvl(s, 'efficiency') + '/' + MAX_LEVEL);

      const form = new ActionFormData()
        .title(T_MAIN)
        .body(lines.join('\n'))
        .button('Brew ' + r.name, 'textures/items/' + r.id)
        .button(s.output ? 'Collect ' + drinkName(s.output) : 'Collect drink')
        .button('Recipes')
        .button('Machine info / tips')
        .button('Upgrades')
        .button('Close');
      const a = await ask(p, form);
      if (!a || a.selection === 5) return;
      if (!there()) { tell(p, GONE); return; }
      if (a.selection === 0) { if (startBrew(p, k, r, loc, dim.id)) return; continue; }   // menu closes once a brew starts
      if (a.selection === 1) { collect(p, k); continue; }
      if (a.selection === 2) { await chooseRecipe(p, k, there); continue; }
      if (a.selection === 3) { await showInfo(p); continue; }
      if (a.selection === 4) { await upgradeMenu(p, k, there); continue; }
      return;
    }
  } catch (e) {
    console.warn('[coffee] menu error: ' + e);
  } finally {
    menuOpen.delete(p.id);
  }
}

function startBrew(p, k, r, loc, dimId) {
  const s = load(k);
  settle(k, s);
  const c = inv(p);
  if (!c) return false;
  if (s.brew) { tell(p, 'Still brewing ' + drinkName(s.brew.id) + ' (' + percent(s) + '%). Come back in ' + secsLeft(s) + 's.'); return false; }
  if (s.output) { tell(p, 'The cup is full. Collect the ' + drinkName(s.output) + ' first.'); return false; }
  if (water(s) < 1) { tell(p, 'No water! Tap the machine while holding a water bucket.'); return false; }
  const need = needFor(r, s);
  const missing = [];
  for (const [id, n] of Object.entries(need)) { const have = count(c, id); if (have < n) missing.push((n - have) + ' ' + nice(id)); }
  if (missing.length) { tell(p, 'Missing: ' + missing.join(', ') + '.'); return false; }

  for (const [id, n] of Object.entries(need)) {
    take(c, id, n);
    if (id === 'minecraft:milk_bucket') give(p, 'minecraft:bucket', n);   // hand the empty bucket back
  }
  const savedWater = Math.random() * 100 < saveChance(s);
  s.water = water(s) - (savedWater ? 0 : 1);
  const secs = brewSecs(s), now = Date.now();
  s.brew = { id: r.id, start: now, end: now + secs * 1000 };
  save(k, s);
  watchers.set(k, { pid: p.id, dimId, x: loc.x, y: loc.y, z: loc.z });
  tell(p, 'Brewing ' + r.name + '... ready in ' + secs + ' seconds.' + (savedWater ? ' (Efficiency saved the water!)' : ''));
  ding(p, 'random.fizz');
  return true;
}

function collect(p, k) {
  const s = load(k);
  settle(k, s);
  if (s.brew) { tell(p, 'Still brewing ' + drinkName(s.brew.id) + ' (' + percent(s) + '%). Come back in ' + secsLeft(s) + 's.'); return; }
  if (!s.output) { tell(p, 'Nothing to collect yet. Pick a recipe and press Brew.'); return; }
  const id = s.output;
  delete s.output;
  save(k, s);
  if (!BY_ID.has(id)) return;
  give(p, 'cp:' + id);
  tell(p, 'You got a ' + drinkName(id) + '!');
  ding(p, 'random.pop');
}

async function chooseRecipe(p, k, there) {
  let page = Math.floor(selOf(load(k)) / PER_PAGE);
  while (true) {
    const list = RECIPES.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
    const f = new ActionFormData().title('DRINK RECIPES').body('Page ' + (page + 1) + ' of ' + PAGES + '. Tap a drink to choose it.');
    for (const x of list) f.button(x.name, 'textures/items/' + x.id);
    f.button('Next page').button('Previous page').button('Back');
    const z = await ask(p, f);
    if (!z) return;
    if (!there()) { tell(p, GONE); return; }               // never save data for a machine that was broken meanwhile
    const i = z.selection;
    if (i < list.length) { const s = load(k); s.sel = page * PER_PAGE + i; save(k, s); return; }
    if (i === list.length) page = (page + 1) % PAGES;
    else if (i === list.length + 1) page = (page + PAGES - 1) % PAGES;
    else return;
  }
}

async function showInfo(p) {
  await ask(p, new ActionFormData().title(T_INFO).body(
    'Tap the machine while holding a water bucket to fill the tank.\n\n' +
    'Open the menu, choose a recipe, then press Brew. Brewing keeps going after the menu closes - come back and press Collect when it is done.\n\n' +
    'Every drink restores hunger and gives Speed for 5 seconds.\n\n' +
    'Upgrades cost 1 iron ingot per level. If you break the machine it drops its drink and gives the upgrade ingots back.'
  ).button('Back'));
}

const UPGRADES = [
  { key: 'speed', name: 'Speed', about: s => 'brew time ' + brewSecs(s) + 's (4s faster per level)' },
  { key: 'capacity', name: 'Capacity', about: s => 'water tank holds ' + tank(s) + ' (+2 per level)' },
  { key: 'efficiency', name: 'Efficiency', about: s => saveChance(s) + '% chance a brew uses no water (+25% per level). Level 2+: double-bean drinks need 1 bean less' },
];
async function upgradeMenu(p, k, there) {
  while (true) {
    if (!ok(p) || !there()) return;
    const c = inv(p);
    if (!c) return;
    const s = load(k);
    const body = ['Each level costs 1 iron ingot. You have ' + count(c, 'minecraft:iron_ingot') + '.', ''];
    for (const u of UPGRADES) body.push(u.name + ' ' + lvl(s, u.key) + '/' + MAX_LEVEL + ': ' + u.about(s));
    const f = new ActionFormData().title('UPGRADE STATUS').body(body.join('\n'));
    for (const u of UPGRADES) f.button(u.name + ' ' + lvl(s, u.key) + '/' + MAX_LEVEL + (lvl(s, u.key) >= MAX_LEVEL ? ' (MAX)' : ''));
    f.button('Back');
    const z = await ask(p, f);
    if (!z || z.selection >= UPGRADES.length) return;
    if (!there()) { tell(p, GONE); return; }               // machine broken meanwhile: keep the ingot, save nothing
    const u = UPGRADES[z.selection];
    const now = load(k);                                    // re-read: someone else may have changed it
    if (lvl(now, u.key) >= MAX_LEVEL) { tell(p, u.name + ' is already at max level.'); continue; }
    if (count(c, 'minecraft:iron_ingot') < 1) { tell(p, 'You need 1 iron ingot for that upgrade.'); continue; }
    take(c, 'minecraft:iron_ingot', 1);
    now[u.key] = lvl(now, u.key) + 1;
    save(k, now);
    tell(p, u.name + ' upgraded to level ' + now[u.key] + '!');
    ding(p, 'random.levelup');
  }
}

// ---------------------------------------------------------------- tapping the machine
const lastTap = new Map();     // player id -> tick of their last tap, so one tap only counts once

function tap(p, block) {
  try {
    if (!ok(p) || !ok(block) || block.typeId !== MACHINE) return;
    const t = system.currentTick;
    const before = lastTap.get(p.id);
    if (before !== undefined && t - before >= 0 && t - before < 4) return;
    lastTap.set(p.id, t);

    const c = inv(p);
    if (!c) return;
    const slot = p.selectedSlotIndex;
    if (c.getItem(slot)?.typeId === 'minecraft:water_bucket') {
      const k = keyOf(block);
      const s = load(k);
      settle(k, s);
      if (water(s) >= tank(s)) { tell(p, 'The water tank is already full (' + tank(s) + ' / ' + tank(s) + ').'); return; }
      s.water = tank(s);
      save(k, s);
      if (!isCreative(p)) c.setItem(slot, new ItemStack('minecraft:bucket', 1));
      tell(p, 'Water tank filled! (' + s.water + ' / ' + tank(s) + ')');
      ding(p, 'bucket.empty_water');
      return;
    }
    menu(p, block);
  } catch (e) { console.warn('[coffee] tap error: ' + e); }
}

world.beforeEvents.playerInteractWithBlock.subscribe(e => {
  try {
    if (e.block.typeId !== MACHINE) return;
    const p = e.player;
    if (p.isSneaking && e.itemStack) return;       // sneak + item: act like a normal block
    e.cancel = true;                               // do not pour the bucket / place a block on it
    if (e.isFirstEvent === false) return;          // holding the button repeats this event - only react once
    const block = e.block;
    system.run(() => tap(p, block));               // world changes are not allowed inside a before-event
  } catch (e2) { console.warn('[coffee] interact error: ' + e2); }
});

// Safety net: if the event above did not run for some reason, this one still opens the machine.
world.afterEvents.playerInteractWithBlock.subscribe(e => {
  try {
    if (e.block.typeId !== MACHINE || e.isFirstEvent === false) return;
    if (e.player.isSneaking && (e.beforeItemStack ?? e.itemStack)) return;
    tap(e.player, e.block);
  } catch {}
});

// ---------------------------------------------------------------- brewing progress + "it's ready!"
system.runInterval(() => {
  if (watchers.size === 0) return;
  for (const [k, w] of [...watchers]) {
    try {
      const s = load(k);
      const p = world.getAllPlayers().find(x => x.id === w.pid);
      if (s.brew && !settle(k, s)) {
        const close = p && p.dimension.id === w.dimId &&
          Math.abs(p.location.x - w.x) < 10 && Math.abs(p.location.y - w.y) < 10 && Math.abs(p.location.z - w.z) < 10;
        if (close) bar(p, 'Brewing ' + drinkName(s.brew.id) + '  ' + percent(s) + '%');
        continue;
      }
      watchers.delete(k);
      if (p && s.output) { bar(p, '§a' + drinkName(s.output) + ' is ready!§r Tap the coffee machine to collect it.'); ding(p, 'random.orb'); }
    } catch { watchers.delete(k); }
  }
}, 10);

// ---------------------------------------------------------------- breaking / placing machines
// When a machine is destroyed: drop the drink that was inside, give upgrade ingots back, forget its data.
function dropEverything(dim, loc) {
  const k = keyAt(dim.id, loc);
  try {
    const s = load(k);
    const at = { x: loc.x + 0.5, y: loc.y + 0.5, z: loc.z + 0.5 };
    const drink = s.output ?? s.brew?.id;
    if (drink && BY_ID.has(drink)) { try { dim.spawnItem(new ItemStack('cp:' + drink, 1), at); } catch {} }
    const ingots = lvl(s, 'speed') + lvl(s, 'capacity') + lvl(s, 'efficiency');
    if (ingots > 0) { try { dim.spawnItem(new ItemStack('minecraft:iron_ingot', ingots), at); } catch {} }
  } catch {}
  wipe(k);
  watchers.delete(k);
}
world.afterEvents.playerBreakBlock.subscribe(e => {
  try { if (e.brokenBlockPermutation.type.id === MACHINE) dropEverything(e.dimension, e.block.location); } catch {}
});
world.afterEvents.blockExplode.subscribe(e => {
  try { if (e.explodedBlockPermutation.type.id === MACHINE) dropEverything(e.dimension, e.block.location); } catch {}
});
// A newly placed machine always starts empty (never inherits data left behind at that spot).
world.afterEvents.playerPlaceBlock.subscribe(e => {
  try { if (e.block.typeId === MACHINE) { const k = keyOf(e.block); wipe(k); watchers.delete(k); } } catch {}
});
world.afterEvents.playerLeave.subscribe(e => { menuOpen.delete(e.playerId); lastTap.delete(e.playerId); });

// ---------------------------------------------------------------- drinking
world.afterEvents.itemCompleteUse.subscribe(e => {
  try { if (DRINKS.has(e.itemStack.typeId)) e.source.addEffect('speed', 100, { amplifier: 0 }); } catch {}
});
