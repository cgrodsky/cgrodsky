// Cooking Plus - Water Filter prototype (v1.2)
//
// The prototype uses a normal ACACIA PLANKS block as the "water filter".
//   * Hold a water bucket and tap acacia planks  -> the filter menu opens.
//   * An Unfiltered Water Bucket can be filtered the same way.
//   * Tap acacia planks with an empty hand       -> a short hint above the hotbar (no pop-up, because
//                                                   every acacia plank in the world counts as a filter).
//   * Holding anything else, or sneaking         -> acacia planks act like normal planks.
//   * You can always break acacia planks like normal.
import { world, system, ItemStack } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';

const FILTER_BLOCK = 'minecraft:acacia_planks';
const WATER = 'minecraft:water_bucket';
const FILTERED = 'cp:filtered_water_bucket';
const UNFILTERED = 'cp:unfiltered_water_bucket';
const FILTER_SECONDS = 3;

const busy = new Set();        // ids of players who are using a filter right now
const lastTap = new Map();     // player id -> tick of their last tap, so one tap only counts once

const ok = x => { try { return typeof x?.isValid === 'function' ? x.isValid() : !!x?.isValid; } catch { return false; } };
const inv = p => p.getComponent('minecraft:inventory')?.container;
const tell = (p, msg) => { try { p.sendMessage('§b[Water Filter]§r ' + msg); } catch {} };
const bar = (p, msg) => { try { p.onScreenDisplay.setActionBar(msg); } catch {} };
const ding = (p, sound) => { try { p.playSound(sound); } catch {} };

// Shows a form and gives back the answer, or null if it was closed.
async function ask(p, form) {
  try { const r = await form.show(p); return r.canceled ? null : r; } catch { return null; }
}

const EFFECTS_TEXT = 'Filtered water: Regeneration I (5s)\nUnfiltered water: Nausea I (5s)';
const HINT = 'Water filter: hold a water bucket, then tap.';
const SNEAK_TIP = 'Tip: sneak + tap to pour water on the planks like normal.';

// NOTE about the form title: the main Cooking Plus pack repaints any menu whose title contains the
// words "Water Filter" (it hides the buttons). This title is in CAPITALS and has TWO spaces between
// the words, so it can never match - whether or not the game treats upper and lower case as the
// same. Keep both when changing the title.
const TITLE = 'WATER  FILTER';
async function useFilter(p) {
  if (busy.has(p.id)) return;
  busy.add(p.id);
  try {
    const c = inv(p);
    if (!c) return;
    const slot = p.selectedSlotIndex;

    const input = c.getItem(slot)?.typeId;                // what goes into the filter
    if (input !== WATER && input !== UNFILTERED) { bar(p, HINT); return; }

    const form = new ActionFormData().title(TITLE)
      .body((input === WATER ? 'What should the filter do with your water bucket?' : 'Filter your unfiltered water?') + '\n\n' + EFFECTS_TEXT +
        (input === WATER ? '\n\n' + SNEAK_TIP : ''))
      .button('Filter water (' + FILTER_SECONDS + 's)', 'textures/items/filtered_water_bucket');
    if (input === WATER) form.button('Keep unfiltered', 'textures/items/unfiltered_water_bucket');
    form.button('Close');
    const a = await ask(p, form);
    if (!a) return;
    const filtering = a.selection === 0;
    if (!filtering && !(input === WATER && a.selection === 1)) return;       // Close

    if (filtering) {
      for (let i = FILTER_SECONDS; i > 0; i--) {
        if (!ok(p)) return;
        bar(p, 'Filtering... ' + i + 's');
        await system.waitTicks(20);
      }
    }
    if (!ok(p)) return;
    if (c.getItem(slot)?.typeId !== input) {
      tell(p, 'Keep the water bucket in your hand until it is done. Nothing was changed.');
      return;
    }
    c.setItem(slot, new ItemStack(filtering ? FILTERED : UNFILTERED, 1));
    bar(p, filtering ? 'Filtered water ready!' : 'Unfiltered water ready!');
    ding(p, 'bucket.fill_water');
  } catch (e) {
    console.warn('[water filter] ' + e);
  } finally {
    busy.delete(p.id);
  }
}

function tap(p, block) {
  try {
    if (!ok(p) || !ok(block) || block.typeId !== FILTER_BLOCK) return;
    const t = system.currentTick;
    const before = lastTap.get(p.id);
    if (before !== undefined && t - before >= 0 && t - before < 4) return;
    lastTap.set(p.id, t);
    useFilter(p);
  } catch (e) { console.warn('[water filter] tap error: ' + e); }
}

world.beforeEvents.playerInteractWithBlock.subscribe(e => {
  try {
    if (e.block.typeId !== FILTER_BLOCK) return;
    const p = e.player;
    if (p.isSneaking) return;                                   // sneaking: normal planks
    const held = e.itemStack?.typeId;
    if (held !== undefined && held !== WATER && held !== UNFILTERED) return;   // holding something else: normal planks
    if (held !== undefined) e.cancel = true;                    // do not pour the bucket out (an empty hand has nothing to cancel)
    if (e.isFirstEvent === false) return;                       // holding the button repeats this event - only react once
    const block = e.block;
    system.run(() => tap(p, block));                            // world changes are not allowed inside a before-event
  } catch (e2) { console.warn('[water filter] interact error: ' + e2); }
});

world.afterEvents.playerLeave.subscribe(e => { busy.delete(e.playerId); lastTap.delete(e.playerId); });

world.afterEvents.itemCompleteUse.subscribe(e => {
  try {
    const id = e.itemStack.typeId;
    if (id === FILTERED) e.source.addEffect('regeneration', 100, { amplifier: 0 });
    else if (id === UNFILTERED) e.source.addEffect('nausea', 100, { amplifier: 0 });
  } catch {}
});
