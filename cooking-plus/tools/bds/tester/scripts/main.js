// Prints what the real server registered for every cp: item and block.
import { world, ItemStack, ItemTypes, BlockTypes } from '@minecraft/server';
const out = s => console.warn('[TESTER] ' + s);
world.afterEvents.worldLoad.subscribe(() => {
  try {
    const items = ItemTypes.getAll().map(t => t.id).filter(id => id.startsWith('cp:')).sort();
    out('ITEMCOUNT ' + items.length);
    let bad = 0; const rows = [];
    for (const id of items) {
      try { const s = new ItemStack(id, 1); rows.push(id + '=' + JSON.stringify(s.localizationKey) + '/max' + s.maxAmount + '/food' + (s.getComponent('minecraft:food') ? 1 : 0)); }
      catch (e) { bad++; out('ITEM FAIL ' + id + ' ' + e); }
    }
    for (let i = 0; i < rows.length; i += 8) out('ITEMS ' + rows.slice(i, i + 8).join(' ; '));
    const blocks = BlockTypes.getAll().map(t => t.id).filter(id => id.startsWith('cp:')).sort();
    out('BLOCKCOUNT ' + blocks.length + ' ' + blocks.join(','));
    out('BAD ' + bad);
  } catch (e) { out('TESTER ERROR ' + e + ' ' + (e && e.stack)); }
  out('DONE');
});
