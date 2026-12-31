// Play test for the Vending Machine (since v0.20.6), run on a real Bedrock Dedicated Server by:
//   run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/vending.js
// verdicts: 21
//
// Buttons of his screen, BY NUMBER: 0 / 2 the arrows, 1 the info line, 3 PURCHASE, 4..8 the five things,
// 9..14 put in 1 5 10 25 50 64 diamonds, 15 the slot (diamonds back).
// Title flags: v = the thing picked, w x = the two digits of PAY WITH DIAMONDS, y z = of CHANGE (a = no digit), s = a message.
// The answer 'open' = the "PURCHASING..." window stays open until the mod closes it.
import { out, j, C, floor, spawn, cont, menuKit, dropMap, invMap, fmt, st, start, ItemStack, GameMode, Direction } from './lib.js';
const T = { x: C.x, y: C.y, z: 6 }, D = 'minecraft:diamond';
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };
const COLOURS = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
function* run(dim) {
  floor(dim, C.x - 10, C.x + 10, 0, 16);
  yield 5;
  const cook = spawn(dim, 'Cook', GameMode.Survival), guest = spawn(dim, 'Guest', GameMode.Survival), breaker = spawn(dim, 'Breaker', GameMode.Creative);
  const K = menuKit(dim, T, [cook, guest, breaker]);
  const { tap, info, is, show } = K, SHOP = 'Vending Machine', RUN = 'Purchasing';
  yield 20;
  let r, f, m;
  const fresh = function* (bid) { yield* K.wipe(); yield* K.place(bid || 'cp:vending'); };
  const smash = function* () {
    [cook, guest].forEach((p, i) => K.park(p, i)); cont(breaker).clearAll(); K.home(breaker); yield 4;
    breaker.lookAtBlock(T); yield 4; try { breaker.breakBlock(T); } catch (e) { out('THREW ' + e); }
    yield 3; try { breaker.stopBreakingBlock(); } catch (e) { }
    yield 6; return st(dim, T);
  };
  const fallen = () => { const all = dropMap(dim, T, 5); for (const [id, n] of invMap(breaker)) all.set(id, (all.get(id) || 0) + n); return fmt(all); };

  yield* fresh(); K.pockets(cook, [[D, 30]]);
  r = yield* tap(cook, [5, 6, 2, 2, 2, 0]); f = r.forms;
  verdict('his screen opens with 16 buttons on the first thing, 0 diamonds in, 0 change', is(f[0], SHOP, 'v0w0xay0za') && f[0].buttons === 16 && f[0].pictures === 0 && f[0].b[3] === 'BUY' && f[0].b[4] === 'Soda Can' && f[0].b[8] === 'Energy Drink' && f[0].b[9] === 'Put in 1', show(r));
  verdict('a tap on a thing picks it; the arrows go one on / back and around', is(f[1], SHOP, 'v1w0xay0za') && is(f[2], SHOP, 'v2w0xay0za') && is(f[3], SHOP, 'v3w0xay0za') && is(f[4], SHOP, 'v4w0xay0za') && is(f[5], SHOP, 'v0w0xay0za') && is(f[6], SHOP, 'v4w0xay0za'), show(r));
  verdict('looking around costs nothing', r.inv === '30x mc:diamond' && r.n === 7, show(r));
  r = yield* tap(cook, [4, 3, 11, 11, 9, 12]); f = r.forms; m = yield* K.machine();
  verdict('PURCHASE without diamonds in the machine: his message "Not enough diamonds"', is(f[2], SHOP, 'v0w0xay0zas2'), show(r));
  verdict('10 + 10 + 1 diamonds go in: 10, 20, 21 on the screen, out of the pockets, saved in the machine', is(f[3], SHOP, 'v0w1x0y0za') && is(f[4], SHOP, 'v0w2x0y0za') && is(f[5], SHOP, 'v0w2x1y0za') && r.inv === '9x mc:diamond' && !!m && m.c === 21, show(r) + j(m));
  verdict('25 with only 9 left: it says so and takes nothing', is(f[6], SHOP, 'v0w2x1y0za') && info(f[6]).startsWith('\u00a74You have only 9'), show(r));
  // a whole sale
  r = yield* tap(cook, [3, 'open'], { during: function* () { yield 70; } }); f = r.forms; m = yield* K.machine();
  verdict('PURCHASE opens the PURCHASING window: you pay 21, change 16, the bar at its start', is(f[1], RUN, 'v0w2x1y1z6j1q0') && f[1].buttons === 2, show(r));
  verdict('after two seconds the mod closes it and the shop is back: thank you, change 16, nothing left in the machine', K.cmds.some(c => c.cmd === 'closeAllForms Cook') && is(f[2], SHOP, 'v0w0xay1z6s1') && !!m && !m.c && !m.buy, show(r) + j(m));
  verdict('one Soda Can and the 16 diamonds change are in the pockets, and only those', r.inv === '1x cp:soda_can, 25x mc:diamond', show(r));
  // the player closes the window at once
  r = yield* tap(cook, [5, 10, 3, 'cancel'], { during: function* () { yield 70; } }); f = r.forms; m = yield* K.machine();
  verdict('the PURCHASING window closed too early: the Bottled Water and the change come all the same, no screen pops up', r.n === 4 && r.inv === '1x cp:bottled_water, 1x cp:soda_can, 24x mc:diamond'.replace('24x', '21x') && !m.buy && !m.c, show(r) + j(m));
  // the slot gives back
  r = yield* tap(cook, [10, 15]); f = r.forms;
  verdict('the slot gives the diamonds back and CHANGE shows them', is(f[2], SHOP, 'v1w0xay5za') && r.inv === '1x cp:bottled_water, 1x cp:soda_can, 21x mc:diamond', show(r));
  // never above 99
  K.pockets(cook, [[D, 64], [D, 64]]);
  r = yield* tap(cook, [14, 13, 12, 11, 9]); f = r.forms; m = yield* K.machine();
  verdict('99 is the most: 64, then 50 is refused, 25 = 89, 10 = 99, 1 is refused', is(f[1], SHOP, 'v1w6x4y0za') && info(f[2]).startsWith('\u00a74Full') && is(f[3], SHOP, 'v1w8x9y0za') && is(f[4], SHOP, 'v1w9x9y0za') && info(f[5]).startsWith('\u00a74Full') && m.c === 99 && r.inv === '29x mc:diamond', show(r) + j(m));
  // another player
  K.pockets(guest, []); r = yield* tap(guest, []);
  verdict('another player sees the same 99 diamonds in the machine, and his own choice', is(r.forms[0], SHOP, 'v0w9x9y0za'), show(r));
  r = { left: yield* smash() }; const f1 = fallen(); m = yield* K.machine();
  verdict('a broken machine drops the diamonds that were in it', f1.includes('99x mc:diamond') && m === undefined, f1 + j(r) + j(m));
  // broken in the middle of a sale
  yield* fresh(); K.pockets(cook, [[D, 10]]);
  r = yield* tap(cook, [8, 11, 3, 'open'], { during: function* () { yield 14; } });
  yield* K.wipe(); yield* K.place('cp:vending'); yield* K.setMachine('cp:vending', { buy: { out: 'cp:chips', t0: Date.now(), ms: 600000, back: 3, paid: 9, k: 2, by: 'nobody' } });
  yield* smash(); const f2 = fallen();
  verdict('broken in the middle of a sale: the thing and the change drop', /1x cp:chips/.test(f2) && /3x mc:diamond/.test(f2), f2);
  // a sale that was cut off (the player left, the world closed)
  yield* fresh(); K.pockets(cook, []); yield* K.setMachine('cp:vending', { buy: { out: 'cp:chips', t0: Date.now() - 60000, ms: 2000, back: 3, paid: 9, k: 2, by: 'nobody' } });
  r = yield* tap(cook, []); const again = yield* tap(cook, []);
  verdict('a sale that was cut off is handed over at the next tap - once', r.inv === '1x cp:chips, 3x mc:diamond' && again.inv === r.inv && is(r.forms[0], SHOP, /s1$/), show(r) + show(again));
  // the full list
  yield* fresh(); K.pockets(cook, [[D, 5], ['minecraft:emerald', 1]]);
  r = yield* tap(cook, [1, 0, 9, 23]); f = r.forms;
  verdict('the info line opens the list of all 21 things; it sells for diamonds and for emeralds from the pockets', f[1] && f[1].buttons === 24 && f[1].pictures === 21 && r.inv === '1x cp:cola, 1x cp:soda_can' && is(f[4], SHOP), show(r));
  K.pockets(cook, []);
  r = yield* tap(cook, [], { sneak: true });
  verdict('sneak + empty hand: the plain list at once', r.n === 1 && r.forms[0].buttons === 24, show(r));
  // the 16 colours
  let good = 0; const bad = [];
  for (const c of COLOURS) { yield* fresh('cp:vending_' + c); K.pockets(cook, [[D, 5]]); r = yield* tap(cook, [10, 15]); if (st(dim, T).startsWith('cp:vending_' + c) && r.n === 3 && is(r.forms[1], SHOP, /w5xa/) && r.inv === '5x mc:diamond') good++; else bad.push(c + show(r)); }
  verdict('all 16 colours stand there and work the same', good === 16, good + ' ' + j(bad));
  yield* fresh('cp:vending_red'); yield* K.setMachine('cp:vending_red', { c: 7 }); yield* smash(); const f3 = fallen();
  verdict('a coloured machine drops its diamonds too', /7x mc:diamond/.test(f3), f3);
  // put down by a player: it faces the player
  yield* K.wipe(); K.clearArea(); K.home(cook); yield 5; cont(cook).setItem(0, new ItemStack('cp:vending_pink', 1)); cook.selectedSlotIndex = 0; yield 3;
  try { cook.useItemInSlotOnBlock(0, { x: T.x, y: T.y - 1, z: T.z }, Direction.Up); } catch (e) { out('THREW ' + e); }
  yield 6; const b = dim.getBlock(T);
  verdict('put down by a player it turns to face them', b.typeId === 'cp:vending_pink' && b.permutation.getState('minecraft:cardinal_direction') === 'north', st(dim, T));
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
