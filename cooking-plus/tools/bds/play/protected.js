// Play test: a second add-on that refuses a tap (land protection, like Admin Essentials on claimed land) keeps a
// machine shut. Run on a real Bedrock Dedicated Server by:
//   run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/protected.js
// verdicts: 4
// Here the tester pack plays the protection add-on: its own listener cancels every tap by the player "Stranger".
// A machine holds things since v0.20.3 (a finished dish, ingredients), so a tap that another add-on refused
// must not open it.
//
// What this needs from the game: the protecting add-on's listener must run BEFORE Cooking Plus's, and the
// "cancel" it sets must be visible to the next add-on. The test prints which add-on ran first. With the packs
// the other way round (PACK_ORDER=mod-first run_play.sh ...) it shows what happens then.
import { out, j, C, floor, spawn, menuKit, start, world, GameMode } from './lib.js';
const T = { x: C.x, y: C.y, z: 6 };
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };
const seen = [];
world.beforeEvents.playerInteractWithBlock.subscribe((e) => {
  try {
    if (!e.block.typeId.startsWith('cp:')) return;
    seen.push({ who: e.player.name, first: e.isFirstEvent, cancelledAlready: e.cancel });
    if (e.player.name === 'Stranger') e.cancel = true;                // "this is not your land"
  } catch (err) { seen.push({ err: String(err) }); }
});

function* run(dim) {
  floor(dim, C.x - 10, C.x + 10, 0, 16);
  yield 5;
  const owner = spawn(dim, 'Owner', GameMode.Survival), stranger = spawn(dim, 'Stranger', GameMode.Survival);
  const K = menuKit(dim, T, [owner, stranger]);
  const { tap, info, is, show } = K;
  yield 20;
  const hotDog = [['cp:bread_loaf', 1], ['minecraft:porkchop', 1], ['cp:ketchup', 1]];
  const done = () => ({ out: 'cp:hot_dog', n: 1, name: 'Hot Dog', took: hotDog, t0: Date.now() - 20000, ms: 15000, by: owner.id, tier: 1, fin: 1 });
  yield* K.wipe(); yield* K.place('cp:microwave'); yield* K.setMachine('cp:microwave', { job: done() });
  K.pockets(owner, []); K.pockets(stranger, []);

  seen.length = 0;
  let r = yield* tap(owner, []);
  const mine = seen.filter(s => s.who === 'Owner' && s.first !== false);
  const modFirst = mine.length > 0 && mine.every(s => s.cancelledAlready === true);
  out('INFO the Owner\'s tap as the tester pack saw it: ' + j(mine) + ' -> ' + (modFirst ? 'Cooking Plus ran FIRST (its cancel is already set when the other add-on looks)'
    : 'the other add-on ran first (or one add-on cannot see the cancel of another)'));
  verdict('the owner\'s tap opens the microwave as always', r.n === 1 && is(r.forms[0], 'Microwave', 'n1j2') && info(r.forms[0]) === 'Hot Dog\n\u00a72Ready!\u00a7r Tap TAKE', show(r));

  seen.length = 0;
  r = yield* tap(stranger, [3]);                                      // would be TAKE
  let m = yield* K.machine();
  verdict('a tap that the other add-on refused opens nothing: the stranger gets no menu and the Hot Dog stays in the microwave',
    r.n === 0 && r.inv === 'nothing' && !!m && !!m.job && m.job.out === 'cp:hot_dog', show(r) + ' saved=' + j(m) + ' seen=' + j(seen.filter(s => s.who === 'Stranger').slice(0, 3)));

  // sneaking with an empty hand (the plain list) is refused the same way
  r = yield* tap(stranger, [3], { sneak: true });
  m = yield* K.machine();
  verdict('the same with sneak + empty hand (the plain list)', r.n === 0 && r.inv === 'nothing' && !!m && !!m.job, show(r) + ' saved=' + j(m));

  r = yield* tap(owner, [3]);
  m = yield* K.machine();
  verdict('the owner then takes the Hot Dog', r.n === 2 && r.inv === '1x cp:hot_dog' && !!m && !m.job, show(r) + ' saved=' + j(m));
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
