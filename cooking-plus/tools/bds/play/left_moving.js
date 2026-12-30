// Play test: a machine whose movement is CUT OFF. Run on a real Bedrock Dedicated Server by:
//   run_play.sh <bds_base> <new folder> cooking-plus/tools/bds/play/left_moving.js
// starts: 2
// verdicts: 3 4
// A machine block moves because the script shows one picture after another. If the script cannot go on - the
// part of the world is unloaded, or the world is closed - the block is saved on the picture it was on: a Fridge
// door half open, a Microwave with its light on. The mod writes the places of all movements that have not
// come to their end into the world ("cp:moving") and puts each right as soon as it is loaded again.
// First start:
//   - a movement that ends by itself leaves nothing written down;
//   - a Blender far away is set moving and its part of the world is unloaded: when it is loaded again the
//     block goes back to rest without anybody touching it;
//   - then six machines are set moving and the test ends while they move (the runner stops the server
//     about two seconds later, which saves the world).
// Second start (nobody taps anything, and the only player stands 40 blocks away - so it is the written list
// that puts them right, not the mod's look around the players):
//   - Fridge, Blender, Toaster, Oven: back to rest within three seconds;
//   - a Teapot whose tea got done while the world was closed: back to rest;
//   - a Microwave that is still cooking (a 40 second cook): turns again, and stands still when it is done;
//   - nothing is written down as moving any more.
import { out, j, C, floor, spawn, menuKit, waitMs, st, start, sendEvent, world, system, GameMode } from './lib.js';
const SPOT = {
  fridge: { id: 'cp:fridge', at: { x: C.x - 2, y: C.y, z: 6 } },
  blender: { id: 'cp:blender', at: { x: C.x, y: C.y, z: 6 } },
  toaster: { id: 'cp:toaster', at: { x: C.x + 2, y: C.y, z: 6 } },
  tea: { id: 'cp:teapot', at: { x: C.x - 2, y: C.y, z: 10 } },
  mw: { id: 'cp:microwave', at: { x: C.x + 2, y: C.y, z: 10 } },
  oven: { id: 'cp:oven', at: { x: C.x, y: C.y, z: 10 } },
};
const ASIDE = { x: C.x + 40, y: C.y, z: 8 };             // 40 blocks from the machines: further than the mod looks around a player
const FAR = { x: C.x + 320, y: C.y, z: 8 };              // (20 chunks away: loaded only while the tester holds it)
const LONG = 40000;
// The tea: long enough to be still brewing when the server stops (about two seconds after the first start's last
// line), short enough to be done before the world is back (five to six seconds after that line). A machine that is
// cooking moves exactly as long as it cooks - so "left moving" means "still cooking when the world closed".
const TEA = 7500;
let pass = 0, fail = 0;
const verdict = (name, ok, detail) => { if (ok) pass++; else fail++; out((ok ? 'OK   ' : 'FAIL ') + name + ' | ' + detail); };
const pic = (dim, at) => { try { const b = dim.getBlock(at); return b ? b.permutation.getState('cp:anim') : 'unloaded'; } catch (e) { return 'unloaded'; } };
const key = (dim, at) => dim.id + '|' + at.x + ',' + at.y + ',' + at.z;
// a list of pictures, one a tick, of a machine on its way to rest: never a jump. A door moves by one picture at a time;
// a round is played on, one picture after the other, and rest (0) follows picture 14 (or 15, which looks like rest).
const noJump = (list, door) => list.every((b, i) => { if (typeof b !== 'number') return false; if (i === 0) return true; const a = list[i - 1];
  return b === a || (door ? Math.abs(b - a) === 1 : (b === a + 1 || (b === 0 && a >= 14))); });

function* run(dim) {
  const second = world.getDynamicProperty('left:phase') === 1;
  floor(dim, C.x - 10, C.x + 10, 0, 16);
  if (second) dim.setBlockType({ x: ASIDE.x, y: ASIDE.y - 1, z: ASIDE.z }, 'minecraft:stone');
  yield 5;
  const cook = spawn(dim, 'Cook', GameMode.Survival, second ? ASIDE : undefined);
  const K = {}; for (const [name, s] of Object.entries(SPOT)) K[name] = menuKit(dim, s.at, [cook]);
  const notes = function* () { K.tea.state = null; sendEvent('cptest:state', 'x'); yield 4; return K.tea.state || { animating: 'NO ANSWER', moving: 'NO ANSWER' }; };
  const pics = () => { const o = {}; for (const [name, s] of Object.entries(SPOT)) o[name] = pic(dim, s.at); return o; };
  yield 20;

  if (!second) {
    out('FIRST START');
    K.tea.clearArea(); yield 2; yield* K.tea.wipe();
    for (const s of Object.values(SPOT)) dim.setBlockType(s.at, s.id);
    yield 6;

    // ---- a movement that ends by itself leaves nothing written down ----
    K.tea.pockets(cook, []);
    yield* K.toaster.tap(cook, []);
    let n = yield* notes();
    const during = { pic: pic(dim, SPOT.toaster.at), moving: n.moving, saved: n.movingSaved };
    yield 60;
    n = yield* notes();
    verdict('while a Toaster pops its place is written down as moving; when it has come to rest nothing is written down',
      during.pic !== 0 && j(during.moving) === j([key(dim, SPOT.toaster.at)]) && during.saved === j([key(dim, SPOT.toaster.at)])
      && pic(dim, SPOT.toaster.at) === 0 && j(n.moving) === '[]' && n.movingSaved === undefined && j(n.animating) === '[]',
      'during: ' + j(during) + ' | after: picture ' + pic(dim, SPOT.toaster.at) + ' moving=' + j(n.moving) + ' saved=' + j(n.movingSaved) + ' animating=' + j(n.animating));

    // ---- a part of the world that is unloaded while a machine in it moves ----
    const area = (on) => { try { dim.runCommand(on ? 'tickingarea add circle ' + FAR.x + ' ' + FAR.y + ' ' + FAR.z + ' 1 cpfar true' : 'tickingarea remove cpfar'); } catch (e) { out('tickingarea: ' + e); } };
    const loaded = () => { try { return !!dim.getBlock(FAR); } catch (e) { return false; } };
    area(true);
    let t = 0; while (!loaded() && t++ < 400) yield 0;
    const cameUp = loaded();
    if (cameUp) { dim.setBlockType({ x: FAR.x, y: FAR.y - 1, z: FAR.z }, 'minecraft:stone'); dim.setBlockType(FAR, 'cp:blender'); }
    yield 5;
    sendEvent('cptest:animate', { w: { dim: dim.id, x: FAR.x, y: FAR.y, z: FAR.z }, cycles: 400 });      // 5 minutes of movement
    yield 12;
    const farMoving = pic(dim, FAR);
    area(false);
    t = 0; while (loaded() && t++ < 1200) yield 0;       // (the game lets go of the chunk some time after the area is removed)
    const wentAway = !loaded(), waitedAway = t;
    yield 30;
    n = yield* notes();
    const cut = { animating: n.animating, moving: n.moving };
    area(true);
    t = 0; while (!loaded() && t++ < 400) yield 0;
    const leftOn = pic(dim, FAR);                          // the picture it was left on (read in the tick it came back)
    const back = [leftOn], hb = system.runInterval(() => back.push(pic(dim, FAR)), 1);
    yield 50;
    system.clearRun(hb);
    n = yield* notes();
    verdict('a Blender whose part of the world is unloaded while it moves: its place stays written down, and when it is loaded again it comes to rest by itself - it plays its round to the end, no jump',
      cameUp && typeof farMoving === 'number' && farMoving >= 1 && wentAway && j(cut.animating) === '[]' && j(cut.moving) === j([key(dim, FAR)])
      && pic(dim, FAR) === 0 && j(n.moving) === '[]' && j(n.animating) === '[]' && noJump(back, false) && back.slice(-10).every(v => v === 0),
      'loaded: ' + cameUp + ', moving on picture ' + farMoving + ', unloaded: ' + wentAway + ' after ' + waitedAway + ' ticks; while away animating=' + j(cut.animating) + ' moving=' + j(cut.moving)
      + '; back on picture ' + leftOn + ', then: ' + j(back.filter((v, i) => i === 0 || v !== back[i - 1])) + ' moving=' + j(n.moving));
    area(false);

    // ---- six machines moving when the world is closed ----
    yield* K.tea.setMachine('cp:teapot', { w: 4, h: 3 });
    K.tea.pockets(cook, [['cp:bread_loaf', 1], ['minecraft:porkchop', 1], ['cp:ketchup', 1], ['minecraft:sugar', 1]]);
    const mwTap = yield* K.mw.tap(cook, [3]);              // START: a Hot Dog, 15 s ...
    let m = yield* K.mw.machine();
    if (m && m.job) yield* K.mw.setMachine('cp:microwave', { job: Object.assign({}, m.job, { ms: LONG }) });      // ... made a 40 s cook
    const teaTap = yield* K.tea.tap(cook, [3]);            // BREW on a LOW fire: 9 s ...
    m = yield* K.tea.machine();
    if (m && m.job) yield* K.tea.setMachine('cp:teapot', { job: Object.assign({}, m.job, { ms: TEA }) });         // ... made a 7.5 s tea: done before the world is back
    for (const name of ['fridge', 'blender', 'toaster', 'oven']) sendEvent('cptest:animate', { w: Object.assign({ dim: dim.id }, SPOT[name].at), cycles: 40, swing: name === 'fridge' });
    yield 25;
    n = yield* notes();
    const now = pics(), want = Object.values(SPOT).map(s => key(dim, s.at)).sort();
    const mwSaved = yield* K.mw.machine(), teaSaved = yield* K.tea.machine();
    verdict('first start ends with six machines in the middle of a movement, all six written down as moving',
      mwTap.n === 2 && teaTap.n === 2 && Object.values(now).every(v => typeof v === 'number' && v >= 1) && j((n.moving || []).slice().sort()) === j(want)
      && !!mwSaved && !!mwSaved.job && mwSaved.job.ms === LONG && !!teaSaved && !!teaSaved.job && teaSaved.job.ms === TEA,
      'pictures: ' + j(now) + ' moving=' + j(n.moving) + ' microwave=' + j(mwSaved) + ' teapot=' + j(teaSaved));
    world.setDynamicProperty('left:phase', 1); world.setDynamicProperty('left:t', Date.now());
    world.setDynamicProperty('left:tea', teaSaved && teaSaved.job ? teaSaved.job.t0 + teaSaved.job.ms : 0);
    out('RESULT pass=' + pass + ' fail=' + fail);
    return;
  }

  // ================= second start: nobody taps anything =================
  const first = pics(), tBack = Date.now();
  const away = tBack - world.getDynamicProperty('left:t');
  const seen = {}; for (const name of Object.keys(SPOT)) seen[name] = [];
  const stamps = [];
  const h = system.runInterval(() => { for (const [name, s] of Object.entries(SPOT)) seen[name].push(pic(dim, s.at)); stamps.push(Date.now()); }, 1);
  const teaLeft = (world.getDynamicProperty('left:tea') || 0) - world.getDynamicProperty('left:t');
  out('SECOND START: the world was closed for about ' + Math.round(away / 1000) + ' s; pictures at the first look: ' + j(first)
    + ' | when the first start ended the tea had ' + teaLeft + ' ms to go (the server ran on for about 2 s after that)');
  yield 60;
  let n = yield* notes();
  const after3 = pics();
  verdict('Fridge, Blender, Toaster and Oven that were moving when the world closed: at rest within three seconds - picture by picture, no jump (the door shuts, a round is played to its end) - nobody tapped them and nobody stands near',
    ['fridge', 'blender', 'toaster', 'oven'].every(name => after3[name] === 0 && seen[name].slice(-20).every(v => v === 0) && noJump([first[name]].concat(seen[name]), name === 'fridge')) && typeof first.fridge === 'number',
    'at the first look: ' + j(first) + ', three seconds later: ' + j(after3) + '; on the way: ' + j(['fridge', 'blender', 'toaster', 'oven'].map(name => name + ' ' + [first[name]].concat(seen[name]).filter((v, i, a) => i === 0 || v !== a[i - 1]).join(' '))));
  const teaSaved = yield* K.tea.machine();
  verdict('a Teapot whose tea got done while the world was closed: back to rest (the tea still waits in it)',
    after3.tea === 0 && seen.tea.slice(-20).every(v => v === 0) && !!teaSaved && !!teaSaved.job && teaSaved.job.out === 'cp:tea', 'picture ' + after3.tea + ' saved=' + j(teaSaved));
  const mwSaved = yield* K.mw.machine();
  const ends = mwSaved && mwSaved.job ? mwSaved.job.t0 + mwSaved.job.ms : 0;
  const turning = seen.mw.slice(-30), cyc = turning.every((v, i) => v >= 1 && (i === 0 || v === turning[i - 1] % 15 + 1));
  verdict('a Microwave that is still cooking when the world is back: its plate turns again (' + Math.round((ends - Date.now()) / 1000) + ' s of the cook are left)',
    ends - Date.now() > 5000 && cyc && j(n.moving) === j([key(dim, SPOT.mw.at)]) && (n.animating || []).length === 1 && n.animating[0][0] === key(dim, SPOT.mw.at),
    'the last 30 pictures: ' + j(turning) + ' moving=' + j(n.moving) + ' animating=' + j(n.animating));
  yield* waitMs(Math.max(0, ends - Date.now()) + 2500);
  system.clearRun(h);
  let last = seen.mw.length - 1; while (last >= 0 && seen.mw[last] === 0) last--;
  const stoppedAfter = stamps[last] - ends;
  n = yield* notes();
  verdict('... and stands still when the dish is done; nothing is written down as moving any more',
    last >= 0 && stoppedAfter >= -200 && stoppedAfter <= 1500 && seen.mw.length - 1 - last >= 20 && j(n.moving) === '[]' && n.movingSaved === undefined && j(n.animating) === '[]' && Object.keys(SPOT).length === 6 && Object.values(pics()).every(v => v === 0),
    'the plate stopped ' + stoppedAfter + ' ms after the dish was done; pictures now: ' + j(pics()) + ' moving=' + j(n.moving) + ' saved=' + j(n.movingSaved));
  out('RESULT pass=' + pass + ' fail=' + fail);
}
start(run);
