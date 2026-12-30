// helpers for the tests that run against the stand-in (server.mjs)
import { sim, world, system, step, setBlock, getRaw, setLoaded, Player } from './server.mjs';
import { ui } from './server-ui.mjs';
export const OW = 'minecraft:overworld', NE = 'minecraft:nether';
// the script's clock follows the fake's ticks: 50 ms a tick, plus a skew the test can move
export const clock = { base: 1800000000000, skew: 0 };
Date.now = () => clock.base + sim.tick * 50 + clock.skew;
export const pic = (l, d) => { const r = getRaw(d || OW, l); return r.typeId.startsWith('cp:') ? (r.states['cp:anim'] === undefined ? r.typeId : r.states['cp:anim']) : r.typeId; };
export const blk = (l, d) => world.getDimension(d || OW).getBlock(l);
export function brief(list) {
  const parts = []; let i = 0;
  while (i < list.length) {
    let n = 1; while (i + n < list.length && list[i + n] === list[i]) n++;
    if (n > 1) { parts.push(list[i] + 'x' + n); i += n; continue; }
    let d = 0, m = 1;
    if (i + 1 < list.length && Math.abs(list[i + 1] - list[i]) === 1) { d = list[i + 1] - list[i]; while (i + m < list.length && list[i + m] - list[i + m - 1] === d && (i + m + 1 >= list.length || list[i + m + 1] !== list[i + m])) m++; }
    parts.push(m > 2 ? list[i] + '..' + list[i + m - 1] : String(list[i])); i += m > 2 ? m : 1;
  }
  return parts.join(' ');
}
export async function watch(n, l, d) { const list = []; for (let i = 0; i < n; i++) { await step(1); list.push(pic(l, d)); } return list; }
// a tap as the game sends it: the before-event, first event of the press
export function tap(player, l, d, answers) {
  ui.queues.set(player.name, (answers || []).slice());
  const e = { block: blk(l, d), player, itemStack: undefined, isFirstEvent: true, cancel: false };
  world.beforeEvents.playerInteractWithBlock.fire(e);
  return e;
}
export function pockets(p, items) { p.container.clearAll(); let i = 9; for (const [id, n] of items) p.container.slots[i++] = { typeId: id, amount: n }; }
export const HOTDOG = [['cp:bread_loaf', 1], ['minecraft:porkchop', 1], ['cp:ketchup', 1]];
export { sim, world, system, step, setBlock, getRaw, setLoaded, Player, ui };
