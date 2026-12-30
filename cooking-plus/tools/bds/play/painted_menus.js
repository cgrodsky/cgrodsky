// Play test for the painted machine screens (since v0.20.3), run on a real Bedrock Dedicated Server by:
//   run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/painted_menus.js
// verdicts: 29
//
// A painted screen is an ordinary form whose buttons have fixed numbers (see build/cp_ui.py):
//   0 "<"   1 info line   2 ">"   3 make   4 result slot   5.. ingredient slots   then the screen's live parts
//   (Fridge: 3.. = its 27 shelves)
// The resource pack ties the tap spots on Cam's pictures to those numbers. There is no screen here, so this
// test presses the buttons BY NUMBER, the way those tap spots do, and checks what the script does with it:
// what the next screen says and what ends up in the inventory. (How the game DRAWS the screen is not tested.)
// The live parts themselves (water, fire, power, the clock, the switch, breaking a busy machine) are played in
// live_machines.js.
import { out, j, C, floor, spawn, menuKit, paintedTitle, MARK, sendEvent, start, GameMode } from './lib.js';
const T = { x: C.x, y: C.y, z: 6 };
const OLD_NAMES = /Fridge|Teapot|Microwave|Coffee Machine|Water Filter/;   // what resource packs up to v0.20.2 looked for in a title
const LIST = '\u00a7eCooking Plus';                                         // the title of every plain list
const HINT = '\u00a77Menu not working? Sneak and tap the machine with an empty hand for a simple list.';
// what the flags of each screen may look like (screen number -> pattern); "q" (how far a run is) only while running
const FLAGS = { 1: /^$/, 2: /^g[0-4]h[0-9]s[0-3](j[02]|j1q[1-3][01][0-9a-f])(t1[0-4][0-4])?(t2[0-9][0-9])?(t3[0-3][0-3])?$/, 3: /^m[0-9a](t4[0-9a][0-9a])?$/,
  4: /^n[01](j[02]|j1q[0-9a-e])(t5(01|10))?$/, 5: /^(j[02]|j1q[01][0-9a-f])$/ };
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };

function* run(dim) {
  floor(dim, C.x - 10, C.x + 10, 0, 16);
  yield 5;
  sendEvent('cptest:cfg', { delay: 2 });
  const cook = spawn(dim, 'Cook', GameMode.Survival), guest = spawn(dim, 'Guest', GameMode.Survival), newbie = spawn(dim, 'Newbie', GameMode.Survival);
  const K = menuKit(dim, T, [cook, guest, newbie]);
  const { visit, tap, info, is, show } = K;
  yield 20;
  let r, f;

  // ---------------- Fridge: take, turn pages, a recipe shelf, an empty shelf ----------------
  r = yield* visit(cook, 'cp:fridge', [], [3, 2, 0, 0, 5, 11]);
  f = r.forms;
  verdict('fridge: the painted screen opens with 3 + 27 buttons, a picture on every food, no flags in the title',
    is(f[0], 'Fridge', '') && f[0].buttons === 30 && f[0].pictures === 27 && f[0].b[0] === '<' && f[0].b[2] === '>' && info(f[0]) === 'Page 1 of 5\ntap a food, or here for a list'
    && f[0].b[3] === 'Tomato' && f[0].i[3] === 'textures/items/cp_tomato' && f[0].b[5] === 'Cucumber' && f[0].i[0] === '' && f[0].i[1] === '', show(r));
  verdict('fridge: the first shelf (button 3) hands out a Tomato and the screen comes back saying so',
    is(f[1], 'Fridge', '') && info(f[1]) === 'Page 1 of 5\n\u00a72Took:\u00a7r Tomato' && r.msgs.includes("\u00a7aHere's your Tomato!"), show(r));
  verdict('fridge: ">" goes to page 2, "<" back to page 1, "<" again wraps to page 5 (the two frozen recipes come first there)',
    info(f[2]).startsWith('Page 2 of 5\n') && f[2].b[3] === 'Date' && info(f[3]).startsWith('Page 1 of 5\n') && info(f[4]).startsWith('Page 5 of 5\n')
    && f[4].b[3] === 'Strawberry Popsicle' && f[4].b[4] === 'Slime Jello' && f[4].b[5] === 'Salad', show(r));
  verdict('fridge: page 5 has 8 foods, the other shelves are empty buttons without a picture',
    !!f[4] && f[4].buttons === 30 && f[4].pictures === 8 && f[4].b[10] === 'Popsicle' && f[4].b[11] === '' && f[4].i[11] === '', show(r));
  verdict('fridge: a recipe shelf without the ingredients says what is needed and gives nothing',
    info(f[5]) === 'Page 5 of 5\n\u00a74Need:\u00a7r Lettuce, Cucumber', show(r));
  verdict('fridge: an empty shelf does nothing; 7 screens in all; only the Tomato was handed out',
    info(f[6]) === 'Page 5 of 5\ntap a food, or here for a list' && r.n === 7 && r.inv === '1x cp:tomato', show(r));

  // ---------------- Teapot: the slots, next, the list, an ingredient slot ----------------
  r = yield* visit(cook, 'cp:teapot', [['minecraft:sugar', 3], ['minecraft:cocoa_beans', 1]], [2, 1, 5, 7, 6]);
  f = r.forms;
  verdict('teapot: 11 buttons: "<", info, ">", BREW, the tea, 4 ingredient slots (sugar in SWEET), the water, the fire; the title says tank 4, heat 9, 3 flames, idle',
    is(f[0], 'Teapot', 'g4h9s3j0') && f[0].buttons === 11 && j(f[0].b) === j(['<', 'Tea\nsugar', '>', 'BREW', 'Tea', '', '', 'Sugar', '', 'Water: 4 of 4', 'Heat: HI'])
    && f[0].i[4] === 'textures/items/cp_tea' && f[0].i[7] === 'textures/items/sugar' && f[0].pictures === 2, show(r));
  verdict('teapot: ">" shows the next tea', info(f[1]) === 'Green Tea\nsugar' && f[1].b[4] === 'Green Tea' && f[1].i[4] === 'textures/items/cp_green_tea', show(r));
  verdict('teapot: the info line (button 1) opens the full list: plain title, 12 teas + Recipe Book + Back, pictures on the teas',
    !!f[2] && f[2].title === LIST && f[2].buttons === 14 && f[2].pictures === 12 && f[2].b[5] === 'Chai Tea \u00a78(sugar + cocoa)', show(r));
  verdict('teapot: picking Chai Tea in the list goes back to the picture with Chai chosen (cocoa in BASE, sugar in SWEET)',
    is(f[3], 'Teapot', 'g4h9s3j0') && info(f[3]) === 'Chai Tea\nsugar + cocoa' && f[3].b[5] === 'Cocoa Beans' && f[3].b[7] === 'Sugar' && f[3].b[6] === '' && f[3].b[8] === ''
    && f[3].i[5] === 'textures/items/dye_powder_brown', show(r));
  verdict('teapot: a tap on an ingredient slot says how many the player has', info(f[4]) === 'Chai Tea\n\u00a72Sugar:\u00a7r 3 of 1', show(r));
  verdict('teapot: a tap on an empty slot does nothing; looking around used nothing up',
    info(f[5]) === 'Chai Tea\nsugar + cocoa' && r.n === 6 && r.inv === '1x mc:cocoa_beans, 3x mc:sugar', show(r));

  // the list closed -> back to the picture; the teapot remembers the chosen tea for this player only
  r = yield* visit(cook, 'cp:teapot', [], [1, 'cancel']);
  f = r.forms;
  verdict('teapot: it still shows Chai Tea for this player (now with what is missing); closing the list goes back to the picture',
    r.n === 3 && is(f[0], 'Teapot', 'g4h9s3j0') && info(f[0]) === 'Chai Tea\n\u00a74Need:\u00a7r Sugar, Cocoa Beans' && f[1].title === LIST && is(f[2], 'Teapot', 'g4h9s3j0') && r.inv === 'nothing', show(r));
  r = yield* visit(guest, 'cp:teapot', [], [1, 13]);
  f = r.forms;
  verdict('teapot: another player starts at the first tea; "Back" in the list goes back to the picture too',
    r.n === 3 && is(f[0], 'Teapot', 'g4h9s3j0') && info(f[0]) === 'Tea\n\u00a74Need:\u00a7r Sugar' && f[1].title === LIST && f[1].b[11] === 'Hot Chocolate \u00a78(cocoa + sugar)' && is(f[2], 'Teapot', 'g4h9s3j0') && info(f[2]) === info(f[0]), show(r));

  // ---------------- the other three painted machines: what their screens hold ----------------
  r = yield* visit(cook, 'cp:microwave', [], [2, 0]);
  f = r.forms;
  verdict('microwave: 7 buttons: "<", info, ">", START, the dish, STOP, the switch; switched on, idle',
    r.n === 3 && is(f[0], 'Microwave', 'n1j0') && j(f[0].b) === j(['<', 'Hot Dog\n\u00a74bread+pork+ketchup', '>', 'START', 'Hot Dog', 'STOP', 'Power switch: ON']) && f[0].i[4] === 'textures/items/cp_hot_dog'
    && f[0].pictures === 1 && info(f[1]).startsWith('Corn Dog\n') && f[1].b[4] === 'Corn Dog' && info(f[2]) === info(f[0]), show(r));
  r = yield* visit(cook, 'cp:coffee', [], [2, 2, 2]);
  f = r.forms;
  verdict('coffee machine: 5 buttons: "<", info, ">", BREW, the POWER meter (5 of 10 bars); three drinks, ">" wraps around',
    r.n === 4 && is(f[0], 'Coffee Machine', 'm5') && j(f[0].b) === j(['<', 'Coffee\n\u00a74Need:\u00a7r Cocoa Beans, Sugar', '>', 'BREW', 'Power: 5 of 10\nTap: add Redstone Dust']) && f[0].pictures === 0
    && info(f[1]).startsWith('Hot Chocolate\n') && info(f[2]).startsWith('Milkshake\n') && info(f[3]) === info(f[0]), show(r));
  r = yield* visit(cook, 'cp:water_filter', [['minecraft:water_bucket', 1]], [0, 2, 1, 0]);
  f = r.forms;
  verdict('water filter: 4 buttons: "<", info, ">", FILTER; one recipe, so "<" and ">" stay put; its list has that one recipe',
    r.n === 5 && is(f[0], 'Water Filter', 'j0') && j(f[0].b) === j(['<', 'Filtered Water\nwater bucket', '>', 'FILTER']) && info(f[1]) === info(f[0]) && info(f[2]) === info(f[0])
    && f[3].title === LIST && f[3].buttons === 3 && f[3].b[0] === 'Filtered Water \u00a78(water bucket)' && f[3].i[0] === 'textures/items/cp_filtered_water_bucket' && is(f[4], 'Water Filter', 'j0')
    && r.inv === '1x mc:water_bucket', show(r));

  // ---------------- sneak + empty hand: the same menus as plain lists ----------------
  r = yield* visit(guest, 'cp:teapot', [['minecraft:sugar', 1]], [2, 0, 7], { sneak: true });
  f = r.forms;
  verdict('teapot, SNEAK + empty hand: the very same 11 buttons under the plain title, a dash on every empty slot; they work the same',
    r.n === 4 && f.every(x => x.title === LIST) && j(f[0].b) === j(['<', 'Tea\nsugar', '>', 'BREW', 'Tea', '\u00a78-', '\u00a78-', 'Sugar', '\u00a78-', 'Water: 4 of 4', 'Heat: HI'])
    && info(f[1]) === 'Green Tea\nsugar' && info(f[2]) === 'Tea\nsugar' && info(f[3]) === 'Tea\n\u00a72Sugar:\u00a7r 1 of 1' && r.inv === '1x mc:sugar', show(r));
  r = yield* visit(cook, 'cp:fridge', [], [0, 117], { sneak: true });
  f = r.forms;
  verdict('fridge, SNEAK + empty hand: the whole list (116 foods + Recipe Book + Back); a pick hands the food out and the list comes back; Back closes it',
    r.n === 2 && f[0].title === LIST && f[0].buttons === 118 && f[0].pictures === 116 && f[0].b[0] === 'Tomato' && f[1].title === LIST && f[1].buttons === 118 && r.inv === '1x cp:tomato', show(r));

  // ---------------- a machine without a painted screen ----------------
  r = yield* visit(cook, 'cp:blender', [['cp:tomato', 2], ['minecraft:sugar', 1]], [0]);
  f = r.forms;
  verdict('blender: plain list titled "Blender" with a picture on each of its 49 recipes; a pick makes it',
    r.n === 1 && f[0].title === 'Blender' && f[0].buttons === 51 && f[0].pictures === 49 && f[0].i[0] === 'textures/items/cp_bbq_sauce' && r.inv === '1x cp:bbq_sauce', show(r));

  // ---------------- "the picture does not work on my device": the one-time hint ----------------
  r = yield* visit(newbie, 'cp:teapot', [], ['busy']);
  const busyMsgs = r.msgs.slice(), busyN = r.n;
  r = yield* visit(newbie, 'cp:teapot', [], []);
  const firstMsgs = r.msgs.slice();
  r = yield* visit(newbie, 'cp:teapot', [], []);
  verdict('a player who closes a painted screen without ever having pressed anything is told ONCE about the plain list (not when the game could not show it)',
    busyN === 1 && !busyMsgs.includes(HINT) && firstMsgs.filter(m => m === HINT).length === 1 && !r.msgs.includes(HINT), j({ busyMsgs, firstMsgs, third: r.msgs }));
  r = yield* visit(cook, 'cp:teapot', [], []);
  verdict('a player whose presses did arrive is never told', r.n === 1 && !r.msgs.includes(HINT), show(r));
  r = yield* visit(newbie, 'cp:teapot', [], ['reject']);
  verdict('a screen the game refuses outright: nothing happens, no error', r.n === 1 && r.inv === 'nothing', show(r));

  // ---------------- a press that arrives after the machine is gone ----------------
  yield* K.place('cp:coffee'); K.pockets(cook, [['minecraft:cocoa_beans', 1], ['minecraft:sugar', 1]]);
  r = yield* tap(cook, [{ i: 3, wait: 20 }], { during: function* () { yield 8; dim.setBlockType(T, 'minecraft:air'); } });
  verdict('coffee machine removed while its screen is open: the BREW press makes nothing, uses nothing, opens nothing',
    r.n === 1 && r.inv === '1x mc:cocoa_beans, 1x mc:sugar' && !r.sounds.some(s => s.startsWith('cp.coffee_pour')), show(r));
  yield* K.place('cp:teapot'); K.pockets(cook, []);
  r = yield* tap(cook, [{ i: 1, wait: 20 }, 0], { during: function* () { yield 8; dim.setBlockType(T, 'minecraft:air'); } });
  verdict('teapot removed while its screen is open: the list does not open', r.n === 1, show(r));

  // ---------------- titles: what the resource pack tells screens apart by ----------------
  const titles = [...new Set(K.all.map(x => x.title))], paintedOnes = titles.filter(t => t.startsWith(MARK)), others = titles.filter(t => !t.startsWith(MARK));
  const parsed = paintedOnes.map(paintedTitle), names = { 1: 'Fridge', 2: 'Teapot', 3: 'Coffee Machine', 4: 'Microwave', 5: 'Water Filter' };
  verdict('every painted title = marker + screen number + flags of the right shape + name; all five screens were seen',
    parsed.every(p => p && names[p.n] === p.name && FLAGS[p.n].test(p.flags)) && [1, 2, 3, 4, 5].every(n => parsed.some(p => p && p.n === n)), j(parsed));
  verdict('no painted title holds a machine name an OLD resource pack looks for; no other title holds the marker',
    paintedOnes.every(t => !OLD_NAMES.test(t)) && others.every(t => !t.includes(MARK)) && others.includes(LIST) && others.includes('Blender'), j({ paintedOnes, others }));

  // ---------------- the real game takes every kind of screen ----------------
  // Up to here the hook answered instead of the game. Now each form is ALSO handed to the real engine: it must
  // take it (it then waits for a player who never presses - a simulated player has no screen).
  sendEvent('cptest:cfg', { delay: 2, real: true }); yield 4;
  const taken = [];
  for (const [bid, answers, o] of [['cp:fridge', [], {}], ['cp:teapot', [1], {}], ['cp:coffee', [], {}], ['cp:microwave', [], {}], ['cp:water_filter', [], {}], ['cp:teapot', [], { sneak: true }], ['cp:fridge', [], { sneak: true }], ['cp:blender', [], {}]]) {
    r = yield* visit(cook, bid, [], answers, o);
    for (const x of K.reals) taken.push({ t: paintedTitle(x.title) ? 'painted ' + paintedTitle(x.title).n : x.title, buttons: x.buttons, ok: x.ok, err: x.err });
  }
  sendEvent('cptest:cfg', { delay: 2, real: false }); yield 4;
  const want = ['painted 1', 'painted 2', LIST, 'painted 2', 'painted 3', 'painted 4', 'painted 5', LIST, LIST, 'Blender'];
  verdict('the real engine accepts all of them: five painted screens, the recipe list, the plain teapot menu, the plain Fridge list, the Blender list',
    taken.length === want.length && taken.every((x, i) => x.ok === true && x.t === want[i]), j(taken));

  // ---------------- a player who leaves is forgotten ----------------
  K.state = null; sendEvent('cptest:state', 'before'); yield 4;
  const before = K.state ? K.state.uiSel.map(e => e[0]) : null, pressBefore = K.state ? K.state.lastPress : -1;
  const gid = guest.id, cid = cook.id;
  try { guest.disconnect(); } catch (e) { out('disconnect threw ' + e); }
  yield 10;
  K.state = null; sendEvent('cptest:state', 'after'); yield 4;
  const after = K.state ? K.state.uiSel.map(e => e[0]) : null, pressAfter = K.state ? K.state.lastPress : -1;
  verdict('the script remembers a chosen recipe per player and machine, and forgets a player who leaves',
    !!before && !!after && before.some(k => k.startsWith(gid + '|')) && before.some(k => k.startsWith(cid + '|')) && !after.some(k => k.startsWith(gid + '|')) && after.some(k => k.startsWith(cid + '|'))
    && pressAfter === pressBefore - 1, j({ before, after, gid, cid, pressBefore, pressAfter }));
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
