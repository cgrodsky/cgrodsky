// STAND-IN FOR THE GAME (not the game): a plain machine tapped again at every tick of its movement (through the mod's own
// tapMachine): on which picture does it stand just before it goes to rest?
import { sim, world, system, step, setBlock, getRaw, setLoaded, Player, ui, OW, clock, pic, blk, brief, tap, pockets } from './kit.mjs';
const which = process.argv[2] === 'fix' ? './sut_fix/main.mjs' : './sut/main.mjs';
const { __t } = await import(which);
const T = { x: 8, y: 200, z: 6 };
const cook = new Player('Cook', OW, { x: 8, y: 200, z: 8 });
await step(25);
for (const kind of ['cp:toaster', 'cp:blender', 'cp:microwave', 'cp:oven', 'cp:teapot']) {
  const ends = {}, lens = [];
  const n = __t.MACHINE_META[kind].anim * 15;
  for (let at = 7; at < n; at++) {                       // (a second tap inside 300 ms is taken as the same click)
    sim.props.clear(); __t.movingSet().clear(); __t.animating.clear(); setBlock(OW, T, kind);
    await step(8);
    __t.tapMachine(blk(T), cook, kind, false);
    const list = [pic(T)];
    for (let i = 1; i < n + 140; i++) {
      await step(1);
      if (i === at) __t.tapMachine(blk(T), cook, kind, false);
      list.push(pic(T));
    }
    let b = list.length - 1; while (b >= 0 && list[b] === 0) b--;
    ends[list[b]] = (ends[list[b]] || 0) + 1; lens.push(b + 1 - at);
    if (__t.animating.size || __t.movingSet().size) console.log('NOT AT REST', kind, at);
  }
  console.log(kind.padEnd(13), 'second tap at each tick', 7, '..', n - 1, '| last picture before rest -> how often:', JSON.stringify(ends), '| ticks of movement after the second tap:', Math.min(...lens), '..', Math.max(...lens));
}
console.log('uncaught:', sim.log.slice(0, 3));
