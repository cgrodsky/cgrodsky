// Play test: what goes INTO a machine and what comes OUT of it, run on a real Bedrock Dedicated Server by:
//   run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/hand_out.js
// verdicts: 10
//
// - a recipe that gives two (Chicken Nuggets), a recipe that takes two of one thing (Bone Broth, Black Tea)
// - the Fridge's own Egg where a recipe says Egg: it counts, and STOP gives back exactly what was taken
// - a recipe picked from the full list (the info line opens it)
// - full pockets: whatever a machine hands out then drops at the player's feet - nothing is lost
// The buttons are pressed BY NUMBER (see painted_menus.js): 0 "<", 1 the info line, 2 ">", 3 the make button,
// 4 the dish, 5.. the ingredient slots; Microwave 5 STOP; Fridge 3.. the shelves.
import { out, j, C, floor, spawn, cont, menuKit, drops, clearDrops, start, ItemStack, GameMode } from './lib.js';
const T = { x: C.x, y: C.y, z: 6 };
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };

function* run(dim) {
  floor(dim, C.x - 10, C.x + 10, 0, 16);
  yield 5;
  const cook = spawn(dim, 'Cook', GameMode.Survival), guest = spawn(dim, 'Guest', GameMode.Survival);
  const K = menuKit(dim, T, [cook, guest]);
  const { tap, info, is, show } = K;
  yield 20;
  let r, f, m;
  const fresh = function* (bid) { yield* K.wipe(); yield* K.place(bid); };
  const LIST = '\u00a7eCooking Plus';
  // every slot of the player holds 64 dirt: nothing more fits
  const stuff = (who) => { const c = cont(who); c.clearAll(); for (let i = 0; i < c.size; i++) c.setItem(i, new ItemStack('minecraft:dirt', 64)); return c.size * 64 + 'x mc:dirt'; };
  const done = (o) => Object.assign({ n: 1, t0: Date.now() - 20000, ms: 15000, by: cook.id, tier: 1, fin: 1 }, o);

  // ================= two come out; the Fridge's Egg counts; STOP gives back what was really taken =================
  yield* fresh('cp:microwave'); K.pockets(cook, [['minecraft:chicken', 1], ['cp:flour', 1], ['cp:egg', 1]]);
  r = yield* tap(cook, [2, 2, 3]);
  f = r.forms; m = yield* K.machine();
  verdict('microwave: ">" twice goes to Chicken Nuggets; START takes the chicken, the flour and the Fridge\'s Egg (the recipe says Egg) and remembers which egg it was',
    r.n === 4 && info(f[0]) === 'Hot Dog\n\u00a74bread+pork+ketchup' && info(f[1]) === 'Corn Dog\n\u00a74pork+dough+corn' && info(f[2]) === 'Chicken Nuggets\nchicken+flour+egg'
    && is(f[3], 'Microwave', 'n1j1q0') && f[3].b[4] === 'Chicken Nuggets' && f[3].i[4] === 'textures/items/cp_chicken_nuggets' && r.inv === 'nothing'
    && !!m && !!m.job && m.job.out === 'cp:chicken_nuggets' && m.job.n === 2 && j(m.job.took) === '[["minecraft:chicken",1],["cp:flour",1],["cp:egg",1]]', show(r) + ' saved=' + j(m));
  r = yield* tap(cook, [5]);
  verdict('microwave: STOP gives back the chicken, the flour and the SAME kind of egg',
    r.n === 2 && info(r.forms[1]) === 'Chicken Nuggets\n\u00a74Stopped.\u00a7r Items are back.' && r.inv === '1x cp:egg, 1x cp:flour, 1x mc:chicken', show(r));
  K.pockets(cook, [['minecraft:chicken', 1], ['cp:flour', 1], ['minecraft:egg', 1]]);
  r = yield* tap(cook, [3]);
  m = yield* K.machine();
  const began = r.n === 2 && r.inv === 'nothing' && !!m && !!m.job && m.job.n === 2, shownBegan = show(r);
  yield* K.setMachine('cp:microwave', { job: Object.assign({}, m && m.job, { t0: Date.now() - 20000 }) });   // (15 seconds later)
  r = yield* tap(cook, [3]);
  m = yield* K.machine();
  verdict('microwave: Chicken Nuggets cooked to the end hand out TWO',
    began && r.n === 2 && is(r.forms[0], 'Microwave', 'n1j2') && info(r.forms[1]) === 'Chicken Nuggets\n\u00a72Made\u00a7r 2x Chicken Nuggets!' && r.msgs.includes('\u00a7aMade \u00a7f2x Chicken Nuggets\u00a7a!') && r.inv === '2x cp:chicken_nuggets'
    && (m === undefined || !m.job), shownBegan + ' | ' + show(r) + ' saved=' + j(m));

  // ================= a recipe picked from the full list; it takes two of one thing =================
  K.pockets(cook, [['minecraft:bone', 3], ['minecraft:bowl', 1]]);
  r = yield* tap(cook, [1, 9, 3]);
  f = r.forms; m = yield* K.machine();
  verdict('microwave: the info line opens the full list; Bone Broth picked there is the dish START makes: 2 of the 3 bones and the bowl go in',
    r.n === 4 && f[1].title === LIST && f[1].b[9] === 'Bone Broth \u00a78(2 bone+bowl)' && info(f[2]) === 'Bone Broth\n2 bone+bowl' && f[2].b[4] === 'Bone Broth' && f[2].i[4] === 'textures/items/cp_bone_broth'
    && is(f[3], 'Microwave', 'n1j1q0') && r.inv === '1x mc:bone' && !!m && !!m.job && m.job.out === 'cp:bone_broth' && j(m.job.took) === '[["minecraft:bone",2],["minecraft:bowl",1]]', show(r) + ' saved=' + j(m));
  r = yield* tap(cook, [5]);
  verdict('microwave: STOP gives both bones and the bowl back', r.n === 2 && r.inv === '3x mc:bone, 1x mc:bowl', show(r));

  // ================= Teapot: a tea that takes two sugar =================
  yield* fresh('cp:teapot'); K.pockets(guest, [['minecraft:sugar', 1]]);
  r = yield* tap(guest, [1, 4, 3]);
  f = r.forms; m = yield* K.machine();
  const oneSugar = r.n === 4 && f[1].title === LIST && f[1].b[4] === 'Black Tea \u00a78(2 sugar)' && info(f[2]) === 'Black Tea\n\u00a74Need:\u00a7r 2 Sugar' && f[2].b[7] === '2x Sugar' && info(f[3]) === 'Black Tea\n\u00a74Need:\u00a7r 2 Sugar'
    && r.msgs.includes('\u00a7cYou need: \u00a7f2x Sugar') && is(f[3], 'Teapot', 'g4h9s3j0') && r.inv === '1x mc:sugar' && m === undefined, shownOne = show(r) + ' saved=' + j(m);
  K.pockets(guest, [['minecraft:sugar', 3]]);
  r = yield* tap(guest, [3]);
  m = yield* K.machine();
  verdict('teapot: Black Tea (picked from the list) wants 2 sugar - with one it starts nothing, with three it takes two',
    oneSugar && r.n === 2 && info(r.forms[0]) === 'Black Tea\n2 sugar' && is(r.forms[1], 'Teapot', /^g3h9s3j1q30[0-9ab]t143$/) && r.forms[1].b[7] === '2x Sugar' && r.inv === '1x mc:sugar'
    && !!m && !!m.job && m.job.out === 'cp:black_tea' && j(m.job.took) === '[["minecraft:sugar",2]]', shownOne + ' | ' + show(r) + ' saved=' + j(m));

  // ================= full pockets: what a machine hands out drops at the player's feet =================
  yield* fresh('cp:microwave'); clearDrops(dim);
  yield* K.setMachine('cp:microwave', { job: done({ out: 'cp:chicken_nuggets', n: 2, name: 'Chicken Nuggets', took: [['minecraft:chicken', 1], ['cp:flour', 1], ['cp:egg', 1]] }) });
  let full = stuff(cook);
  r = yield* tap(cook, [3]);
  m = yield* K.machine();
  verdict('full pockets, TAKE: both Chicken Nuggets drop at the player\'s feet, the microwave is empty again',
    r.n === 2 && is(r.forms[0], 'Microwave', 'n1j2') && r.inv === full && drops(dim, T, 5) === '2x cp:chicken_nuggets' && (m === undefined || !m.job), show(r) + ' drops=' + drops(dim, T, 5) + ' saved=' + j(m));
  clearDrops(dim);
  yield* K.setMachine('cp:microwave', { job: { out: 'cp:bone_broth', n: 1, name: 'Bone Broth', took: [['minecraft:bone', 2], ['minecraft:bowl', 1]], t0: Date.now(), ms: 15000, by: cook.id, tier: 1 } });
  full = stuff(cook);
  r = yield* tap(cook, [5]);
  m = yield* K.machine();
  verdict('full pockets, STOP: the two bones and the bowl drop at the player\'s feet',
    r.n === 2 && is(r.forms[0], 'Microwave', /^n1j1q[01]$/) && r.inv === full && drops(dim, T, 5) === '2x mc:bone, 1x mc:bowl' && (m === undefined || !m.job), show(r) + ' drops=' + drops(dim, T, 5) + ' saved=' + j(m));
  clearDrops(dim);
  yield* fresh('cp:fridge'); full = stuff(cook);
  r = yield* tap(cook, [3]);
  verdict('full pockets, Fridge: the food drops at the player\'s feet',
    r.n === 2 && info(r.forms[1]) === 'Page 1 of 5\n\u00a72Took:\u00a7r Tomato' && r.inv === full && drops(dim, T, 5) === '1x cp:tomato', show(r) + ' drops=' + drops(dim, T, 5));
  clearDrops(dim);
  yield* fresh('cp:water_filter');
  yield* K.setMachine('cp:water_filter', { job: done({ out: 'cp:filtered_water_bucket', name: 'Filtered Water', took: [['minecraft:water_bucket', 1]], ms: 3000 }) });
  full = stuff(cook);
  r = yield* tap(cook, [3]);
  verdict('full pockets, Water Filter: the Filtered Water Bucket drops at the player\'s feet',
    r.n === 2 && is(r.forms[0], 'Water Filter', 'j2') && r.inv === full && drops(dim, T, 5) === '1x cp:filtered_water_bucket', show(r) + ' drops=' + drops(dim, T, 5));
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
