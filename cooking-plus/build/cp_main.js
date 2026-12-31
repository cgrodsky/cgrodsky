import { world, system } from "@minecraft/server";
import * as mc from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import * as mcui from "@minecraft/server-ui";
import { SPILL, TWINS, WARE } from "./cp_plates.js";              // made by build_cp_pack.py: which dish a food goes on or in
import { UI_BTN, UI_FLAG, UI_SCREENS } from "./cp_ui.js";      // made by build/cp_ui.py: the painted machine screens

// A machine block moves by showing one model after another: the block state "cp:anim" picks the model
// (0 = the machine at rest, 1..15 = one round of its movement; see build/cpmodel.py NF). One picture
// every tick, 20 a second. A round is 15 ticks - as long as the 5 pictures of 3 ticks each took up to
// v0.20.2 - so a machine still moves exactly as long as before.
//   plain:  1, 2, ... 15, 1, 2, ... for as many rounds as asked, then 0.   (plate, blades, steam, fire, toast)
//           It only ever comes to rest at the END of a round (picture 15 is next to the rest pose), so nothing
//           jumps back - also when a second tap, more fire or the end of a cook changed how long it goes.
//   swing:  1 ... 15 once (the Fridge door opens), it stays on 15, and 14 ... 1, 0 to be shut when the time is up.
// A movement that starts on a block that is NOT at rest (its own chain of steps was lost: the place was unloaded,
// a piston pushed the block, the world was closed) goes on from the picture the block stands on. So nothing
// ever jumps: a door shuts from as far as it is open, a round is played on from where it is.
const ANIM_ROUND = 15;
const animating = new Map();        // place key -> ticks still to play. A second call makes the running chain longer, it never starts a second one.
function locKey(block) { const l = block.location; return `${block.dimension.id}|${l.x},${l.y},${l.z}`; }

// A movement can be cut off: its chunk is unloaded while it runs, or the world is closed. The block then stands
// on the picture it was left on - a door half open, the Microwave's light on - and nothing moves it on (the
// chain of steps is gone). So the places of the movements that have not come to their end are written down
// in the world ("cp:moving"), and tidyMoving() below puts each of them right as soon as it is loaded again.
const MOVING_KEY = "cp:moving", MOVING_MAX = 200;
let moving = null;                  // Set of place keys, read from the world at first use
function movingSet() {
    if (!moving) {
        const set = new Set();
        let raw;
        try { raw = world.getDynamicProperty(MOVING_KEY); } catch (e) { return set; }   // the world is not ready yet: ask again next time
        try { if (typeof raw === "string") for (const k of JSON.parse(raw)) if (typeof k === "string") set.add(k); } catch (e) {}
        moving = set;
    }
    return moving;
}
function noteMoving(k, on) {
    const set = movingSet();
    if (on === set.has(k)) return;
    if (on) { set.add(k); while (set.size > MOVING_MAX) set.delete(set.values().next().value); } else set.delete(k);
    try { world.setDynamicProperty(MOVING_KEY, set.size ? JSON.stringify([...set]) : undefined); } catch (e) {}
}

function animate(block, cycles, swing, ticks) {                      // ticks (if given): play exactly that many, in place of whole rounds
    const k = locKey(block), total = ticks > 0 ? ticks : (cycles || 4) * ANIM_ROUND;
    if (animating.has(k)) { if (animating.get(k) < total) animating.set(k, total); return; }
    animating.set(k, total);
    noteMoving(k, true);
    const dim = block.dimension, loc = { x: block.location.x, y: block.location.y, z: block.location.z };
    let step = 0, pos = 0, kind;    // pos: how far a swinging door is open (0 shut .. 15 wide open); kind: the block this movement belongs to
    try {                           // not at rest: go on from the picture it stands on
        kind = block.typeId;
        const at = block.permutation.getState("cp:anim");
        if (at > 0 && at <= ANIM_ROUND) { if (swing) pos = at; else step = at % ANIM_ROUND; }
    } catch (e) {}
    // Is the machine at this place cooking right now? A run goes by the device's clock, this movement by game
    // ticks - and the two drift apart when the game stands still (the app in the background), runs slowly, or
    // the tea gets more fire. So every tick asks. A machine that is cooking moves for as long as it cooks,
    // whatever number of ticks was planned; when it is done it finishes the round it is in (so the plate and the
    // steam come back to where they rest, without a jump) and stands still.
    let ran = false, seen, job = null, back;
    function cooking(tid) {
        try {
            const raw = world.getDynamicProperty(`cpm:${k}`);
            if (raw !== seen) {
                seen = raw; job = null; back = undefined;
                const st = typeof raw === "string" ? JSON.parse(raw) : null;
                if (st && st.m === tid && st.job && !st.job.fin && Number.isFinite(st.job.t0) && Number.isFinite(st.job.ms)) job = st.job;
            }
            if (!job) return false;
            const now = Date.now();
            if (now >= job.t0) return now - job.t0 < job.ms;
            if (back === undefined) back = now;                       // the clock was set back: the run will count from now (see settle) - so does this
            return now >= back && now - back < job.ms;
        } catch (e) { return false; }
    }
    function stop() {
        animating.delete(k);
        try {
            const b = dim.getBlock(loc);
            if (!b) return;                                           // not loaded any more: tidyMoving() ends it later
            if (b.typeId === kind && b.permutation.getState("cp:anim") !== 0) b.setPermutation(b.permutation.withState("cp:anim", 0));
            noteMoving(k, false);
        } catch (e) {}
    }
    function tick() {
        let b; try { b = dim.getBlock(loc); } catch (e) { animating.delete(k); return; }
        if (!b) { animating.delete(k); return; }                      // not loaded any more: the place stays written down
        // The machine is gone - or a command put another kind of block there, and that one must not be shown this
        // machine's pictures (a Toaster does not swing like a door). A moving machine that stands there now, or
        // next door, on a picture is found by the look that follows and goes to rest its own way.
        if (b.typeId !== kind) { animating.delete(k); noteMoving(k, false); pushedAway(dim, loc); return; }
        let left = animating.get(k) || 0;                         // ticks left, this one included
        if (left <= 0) { stop(); return; }                            // stopAnimation(): at rest at once
        if (!swing) {
            if (cooking(b.typeId)) { ran = true; if (left < 2) left = 2; }
            else if (ran) {                                           // done: no further round (the one on its way is finished below)
                ran = false; left = 1;
                if (step % ANIM_ROUND === 0) { stop(); return; }
            }
        }
        let frame;
        if (!swing) frame = 1 + step % ANIM_ROUND;
        else { if (left <= pos) pos--; else if (pos < ANIM_ROUND) pos++; frame = pos; }   // shut just in time, else open (again) and wait
        try { if (b.permutation.getState("cp:anim") !== frame) b.setPermutation(b.permutation.withState("cp:anim", frame)); } catch (e) {}   // (a door that stands open is not written again every tick)
        step++;
        if (left - 1 > 0 || (!swing && frame !== ANIM_ROUND)) { animating.set(k, Math.max(1, left - 1)); system.runTimeout(tick, 1); }   // (a round is always played to its end)
        else stop();
    }
    tick();
}
function stopAnimation(block) { const k = locKey(block); if (animating.has(k)) animating.set(k, 0); }   // at rest with the next tick
// The machine left its place while it moved: a piston pushed or pulled it. It arrives next door two ticks later,
// on the picture it was on - a door open, a light on - and no chain of steps knows it there. So a moment later
// (and once more, should the game take longer): a moving machine next door - or back at the old place, pushed
// there and straight back - that stands on a picture without a chain of its own is put right. (Any kind: a
// command may have changed the machine while it moved.)
function pushedAway(dim, loc) {
    const look = () => {
        for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0, 0, 0]]) {
            try {
                const n = dim.getBlock({ x: loc.x + dx, y: loc.y + dy, z: loc.z + dz });
                const meta = n ? MACHINE_META[n.typeId] : undefined;
                if (!meta || !meta.anim) continue;
                const nk = locKey(n);
                if (!animating.has(nk) && n.permutation.getState("cp:anim") !== 0) putRight(n, nk);
            } catch (e) {}
        }
    };
    system.runTimeout(look, 4); system.runTimeout(look, 12);
}

// A moving machine that has no chain of steps: if it is cooking it moves on for the time that is left, else it
// goes to rest - picture by picture: a door shuts from as far as it is open, a round is played to its end.
function putRight(b, k) {
    const tid = b.typeId, meta = MACHINE_META[tid];
    if (!meta || !meta.anim) return;
    let pic;
    try { pic = b.permutation.getState("cp:anim"); } catch (e) { noteMoving(k, false); return; }
    let left = 0;
    if (LIVE_MACHINES.has(tid)) {
        try {
            const raw = world.getDynamicProperty(`cpm:${k}`), st = typeof raw === "string" ? JSON.parse(raw) : null;
            if (st && st.m === tid && st.job && !st.job.fin && Number.isFinite(st.job.t0) && Number.isFinite(st.job.ms)) {
                left = Math.min(st.job.ms, st.job.t0 + st.job.ms - Date.now());    // (never longer than a whole run: a clock that was set back)
                if (pic === 0 && Date.now() < st.job.t0) left = 0;                 // at rest, and its run only counts from the next look at its menu
            }
        } catch (e) {}
    }
    if (left > 0) { animate(b, Math.ceil(left / 750), meta.swing); return; }
    const more = pic > 0 && pic <= ANIM_ROUND ? (meta.swing ? pic : ANIM_ROUND - pic) : 0;   // pictures still to show on the way to rest
    if (more > 0) { animate(b, 0, meta.swing, more); return; }                             // (its chain takes the note off at the end)
    if (pic !== 0) { try { b.setPermutation(b.permutation.withState("cp:anim", 0)); } catch (e) {} }   // picture 15 of a round is next to the rest pose
    noteMoving(k, false);
}
// Every second: a place that is written down as moving but has no chain of steps (see above). If it is loaded
// again, the machine there is put right.
function tidyMoving() {
    for (const k of [...movingSet()]) {
        if (animating.has(k)) continue;
        const m = /^(.+)\|(-?\d+),(-?\d+),(-?\d+)$/.exec(k);
        if (!m) { noteMoving(k, false); continue; }
        const w = { dim: m[1], x: +m[2], y: +m[3], z: +m[4] };
        let b, tid;
        try { b = world.getDimension(w.dim).getBlock({ x: w.x, y: w.y, z: w.z }); tid = b ? b.typeId : undefined; } catch (e) { continue; }
        if (!b) continue;                                             // not loaded now: look again later
        const meta = MACHINE_META[tid];
        if (!meta || !meta.anim) { noteMoving(k, false); pushedAway(b.dimension, b.location); continue; }   // no longer one of the moving machines (pushed away while nothing moved it?)
        putRight(b, k);                                               // (takes the note off, or starts a chain that will)
    }
}
system.runInterval(() => { try { tidyMoving(); } catch (e) {} }, 20);

// The second net, for what no note knows: the game was killed before the note was on disk, an older version of
// this pack left a machine on one of its pictures, a piston pushed one that was written down ... Once a second
// the moving machines around every player are looked at, and one that has no chain of steps is put right: on a
// picture although nothing moves it -> rest; cooking although it stands still -> it moves.
const NEAR = 16, NEAR_Y = 8;        // blocks each way (a box of 33 x 17 x 33 around the player)
let movingKinds = null;
function lookAround() {
    if (typeof mc.BlockVolume !== "function") return;
    if (!movingKinds) movingKinds = Object.keys(MACHINE_META).filter((id) => MACHINE_META[id].anim);
    const looked = new Set();       // several players in one kitchen: each machine is looked at once
    for (const p of world.getPlayers()) {
        try {
            const dim = p.dimension, l = p.location;
            if (typeof dim.getBlocks !== "function") return;
            const x = Math.floor(l.x), y = Math.floor(l.y), z = Math.floor(l.z);
            let lo = y - NEAR_Y, hi = y + NEAR_Y;
            try { const r = dim.heightRange; if (r) { lo = Math.max(lo, r.min); hi = Math.min(hi, r.max - 1); } } catch (e) {}
            if (lo > hi) continue;
            const found = dim.getBlocks(new mc.BlockVolume({ x: x - NEAR, y: lo, z: z - NEAR }, { x: x + NEAR, y: hi, z: z + NEAR }), { includeTypes: movingKinds }, true);
            for (const at of found.getBlockLocationIterator()) {
                try {
                    const k = `${dim.id}|${at.x},${at.y},${at.z}`;      // (the same text as locKey() gives)
                    if (looked.has(k)) continue;
                    looked.add(k);
                    if (animating.has(k)) continue;
                    const b = dim.getBlock(at);
                    if (b) putRight(b, k);
                } catch (e) {}
            }
        } catch (e) {}
    }
}
system.runInterval(() => { try { lookAround(); } catch (e) {} }, 20);

function invOf(player) {
    const c = player.getComponent("minecraft:inventory");
    return c ? c.container : undefined;
}

// Is this player / block still there? (isValid is a property on current script APIs, a method on old ones.)
function alive(x) {
    try { const v = x.isValid; return typeof v === "function" ? v.call(x) === true : v !== false; } catch (e) { return false; }
}

// Give an item to a player, spawning any overflow so nothing is lost. One stack at a time: the game cuts an
// ItemStack down to the item's stack size without saying so (2 milk buckets would come back as 1).
function giveItem(player, typeId, count) {
    try {
        const inv = invOf(player);
        let n = count || 1;
        while (n > 0) {
            const stack = new mc.ItemStack(typeId, 1), k = Math.min(n, stack.maxAmount || 1);
            stack.amount = k; n -= k;
            const left = inv ? inv.addItem(stack) : stack;
            if (left) player.dimension.spawnItem(left, player.location);
        }
    } catch (e) {}
}
// The same for a machine that was broken: its things drop where it stood.
function dropAt(dim, loc, typeId, count) {
    try {
        let n = count || 1;
        while (n > 0) {
            const stack = new mc.ItemStack(typeId, 1), k = Math.min(n, stack.maxAmount || 1);
            stack.amount = k; n -= k;
            dim.spawnItem(stack, { x: loc.x + 0.5, y: loc.y + 0.5, z: loc.z + 0.5 });
        }
    } catch (e) {}
}

// Same name, two items: the Fridge hands out its own Egg, Carrot and Salmon (cp:...), while the recipes ask
// for the vanilla ones - and the recipes that want an Apple ask for the Fridge one. Either kind counts, so
// "You need: 1x Egg" can no longer come up while the player is holding Eggs.
const TWIN = { "minecraft:egg": "cp:egg", "minecraft:carrot": "cp:carrot", "minecraft:salmon": "cp:salmon", "cp:apple": "minecraft:apple" };

// Count how many of an item a container holds (across all stacks).
function countItem(container, typeId) {
    let n = 0;
    for (let i = 0; i < container.size; i++) {
        const it = container.getItem(i);
        if (it && (it.typeId === typeId || it.typeId === TWIN[typeId])) n += it.amount;
    }
    return n;
}

// Remove `need` of an item from a container, across stacks. Returns leftover not removed.
// took (optional): gets [item id, how many] of what was REALLY taken (the Fridge's Egg where the recipe says Egg),
// so that a machine that is stopped or broken can give exactly that back.
function removeItem(container, typeId, need, took) {
    for (let i = 0; i < container.size && need > 0; i++) {
        const it = container.getItem(i);
        if (!it || (it.typeId !== typeId && it.typeId !== TWIN[typeId])) continue;
        const take = Math.min(it.amount, need);
        need -= take;
        if (took) { const t = took.find((x) => x[0] === it.typeId); if (t) t[1] += take; else took.push([it.typeId, take]); }
        if (it.amount === take) container.setItem(i);          // clear slot
        else { it.amount -= take; container.setItem(i, it); }
    }
    return need;
}

// Item name for chat. Cooking Plus items carry their real name ("Mayonnaise" for cp:mayo_jar) as their
// localizationKey; for everything else the name is made from the id ("minecraft:cooked_beef" -> "Cooked Beef").
function pretty(id) {
    try { const k = new mc.ItemStack(id, 1).localizationKey; if (k && !k.includes(".")) return k; } catch (e) {}
    return id.replace(/^[^:]*:/, "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// Run a recipe: check inputs, consume them, give the output. Returns true on success.
function craft(player, recipe) {
    const c = invOf(player);
    if (!c) return false;
    if (recipe.tool && countItem(c, recipe.tool) < 1) {       // tool required but NOT consumed
        player.sendMessage(`§cYou need a §f${pretty(recipe.tool)}§c for that.`);
        return false;
    }
    const missing = recipe.inputs.filter(([id, n]) => countItem(c, id) < n);
    if (missing.length) {
        player.sendMessage("§cYou need: §f" + missing.map(([id, n]) => `${n}x ${pretty(id)}`).join(", "));
        return false;
    }
    try { new mc.ItemStack(recipe.out, recipe.n || 1); }           // validate output BEFORE consuming inputs (no silent loss on a bad id)
    catch (e) { player.sendMessage("§cThat recipe seems broken — nothing was used."); return false; }
    for (const [id, n] of recipe.inputs) removeItem(c, id, n);
    for (const [id, n] of recipe.inputs) if (id === "minecraft:milk_bucket") giveItem(player, "minecraft:bucket", n);   // hand the empty buckets back
    giveItem(player, recipe.out, recipe.n || 1);
    player.sendMessage(`§aMade §f${recipe.n && recipe.n > 1 ? recipe.n + "x " : ""}${pretty(recipe.out)}§a!`);
    return true;
}

// NOTE: fruit trees/bushes (growth system) and the fruit basket were REMOVED at Cam's request (v0.3)
// — they used generated art (2D tree, basket wicker), not Cam's own images. Restore from git
// (commit 3f252fe) if Cam sends textures. Fruit now comes from the Fridge/Vending/recipes + creative.

// Pictures for menu buttons and painted slots. A Cooking Plus item's picture is always at
// textures/items/cp_<name>. The vanilla ones were checked against Mojang's 1.26.70 pack.
const VANILLA_ICON = {
    "minecraft:sugar": "textures/items/sugar",            "minecraft:cocoa_beans": "textures/items/dye_powder_brown",
    "minecraft:kelp": "textures/items/kelp",              "minecraft:fern": "textures/blocks/fern_carried",
    "minecraft:dandelion": "textures/blocks/flower_dandelion", "minecraft:allium": "textures/blocks/flower_allium",
    "minecraft:cactus": "textures/blocks/cactus_side",
};
function iconOf(id) {
    if (!id) return undefined;
    return id.startsWith("cp:") ? "textures/items/cp_" + id.slice(3) : VANILLA_ICON[id];
}
// One menu button for a recipe / handout, with the picture of what it gives.
function addButton(form, text, id) {
    const ic = iconOf(id);
    if (ic) form.button(text, ic); else form.button(text);
}
function itemOf(o) { return o.give || (o.recipe && o.recipe.out); }
// "Hot Dog §8(bread+pork+ketchup)" -> name "Hot Dog", needs "bread+pork+ketchup"
function labelOf(o) {
    const m = /^(.*?)\s*(?:§8)?\((.*)\)$/.exec(o.t);
    return m ? { name: m[1], needs: m[2] } : { name: o.t, needs: "" };
}
function missing(player, recipe) {
    const c = invOf(player);
    return c ? recipe.inputs.filter(([id, n]) => countItem(c, id) < n) : [];
}
// "Need: Bread Loaf, Porkchop" for a painted screen's info line (px wide). The names follow the button's own
// colour (§r), so they stay readable when the button turns green under the mouse. If the line is too long to
// show whole, the recipe's short text takes its place in red ("bread+pork+ketchup"): nothing is cut off.
function needNote(miss, o, px) {
    const full = "§4Need:§r " + miss.map(([id, n]) => (n > 1 ? n + " " : "") + pretty(id)).join(", ");
    const short = labelOf(o).needs;
    return (textWidth(full) <= (px || 9999) || !short) ? full : "§4" + short;
}
// How wide a text is in Minecraft's font, in menu pixels (colour codes take no room), and a cut that fits.
// The painted screens' info button shows two lines; a longer line would push the second one out of sight.
const NARROW = { i: 2, l: 3, t: 4, I: 4, f: 5, k: 5, " ": 4, "!": 2, ".": 2, ",": 2, ":": 2, ";": 2, "'": 3, "|": 2,
                 "(": 5, ")": 5, "[": 4, "]": 4, "*": 5, '"': 5, "<": 5, ">": 5, "@": 7, "~": 7 };
function textWidth(t) {
    let w = 0;
    for (let i = 0; i < t.length; i++) { if (t[i] === "§") { i++; continue; } w += NARROW[t[i]] || 6; }
    return w;
}
function fitText(t, px) {
    if (textWidth(t) <= px) return t;
    let cut = t;
    while (cut.length > 1 && textWidth(cut + "...") > px) cut = cut.slice(0, -1);
    return cut.replace(/§$/, "") + "...";
}
// Do what a menu entry stands for: make the recipe, or hand the item out. Says how it went: ok, and one short
// line (the painted screens show it; the chat gets the same messages as always).
function makeNow(player, o, px) {
    const name = labelOf(o).name;
    if (o.recipe) {
        const miss = missing(player, o.recipe);
        if (craft(player, o.recipe)) return { ok: true, note: `§2Made§r ${o.recipe.n > 1 ? o.recipe.n + "x " : ""}${name}!` };
        return { ok: false, note: miss.length ? needNote(miss, o, px) : "§4That did not work." };
    }
    giveItem(player, o.give, o.n || 1);
    player.sendMessage(`§aHere's your ${pretty(o.give)}!`);
    return { ok: true, note: `§2Took:§r ${name}` };
}
function useOption(player, o, px) { return makeNow(player, o, px).note; }

// A plain Minecraft list. Its title must NOT start with the painted-screen marker (see build/cp_ui.py),
// or the resource pack would paint a machine picture over it.
function menu(player, title, body, options) {
    const f = new ActionFormData().title(title).body(body || "");
    for (const o of options) addButton(f, o.t, itemOf(o));
    system.run(() => {
        if (!alive(player)) return;                                // the player left in the meantime (show() throws then)
        f.show(player).then((r) => {
            if (r.canceled || r.selection === undefined) return;
            const o = options[r.selection];
            if (!o || o.t === "Close") return;
            if (o.recipe || o.give) useOption(player, o);          // real recipe: consume inputs -> output; handout: give it
            else if (o.book) showCookbook(player);
            else player.sendMessage(`§aCooking Plus: §f${o.t} §7— coming soon!`);
        }).catch(() => {});
    });
}

// ================= what a machine holds (v0.20.3) =================
// The Teapot's water and heat, the Coffee Machine's power, the Microwave's switch and whatever a machine is
// busy with belong to the BLOCK, not to the player: one world dynamic property per machine, named after its
// place. No property = a machine as Cam painted it (tank full, fire on HI, 5 power bars, switched on, empty).
//   st.w   Teapot: cups of water (a Water Bucket fills the tank)      st.h   Teapot: heat (a Coal gives 3, a tea uses 1)
//   st.p   Coffee Machine: power bars (Redstone Dust gives 2, a drink uses 1)      st.on  Microwave: the switch
//   st.job what a timed machine is busy with: { out, n, name: the recipe's name on the screen, took: what was
//          taken from the player, t0: start, ms: how long, by: who started it, tier: the fire it started on,
//          fin: the run's end was booked }
// Time is the real clock (Date.now), so a run goes on while the menu is closed and across a world reload.
const HEX = "0123456789abcdef";
const TIER = ["OFF", "LOW", "MED", "HI"];
const WORKING = { "cp:teapot": "Brewing...", "cp:microwave": "Cooking...", "cp:water_filter": "Filtering..." };   // the plain list
// A painted screen stays open while the machine runs, and its picture shows how far it is (the clock, the bars).
// The words beside the picture cannot change while it is open, so they say nothing that is only true for a
// moment: no "Cooking...", no seconds - they stay right when the run ends under the open screen.
const WHEN_READY = { "cp:teapot": "Ready when the bar is full", "cp:microwave": "Ready at 00:00", "cp:water_filter": "Ready when the bar is full" };
const NOT_YET = { "cp:teapot": "§4Wait§r until the bar is full", "cp:microwave": "§4Wait§r until it says 00:00", "cp:water_filter": "§4Wait§r until the bar is full" };   // TAKE pressed too early
// Vending Machines (v0.20.6): cp:vending and one block per wool colour. All of them are the same machine.
const COLOURS = ["white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray", "light_gray", "cyan", "purple", "blue", "brown", "green", "red", "black"];
const VENDS = new Set(["cp:vending", ...COLOURS.map((c) => "cp:vending_" + c)]);
const LIVE_MACHINES = new Set(Object.keys(UI_SCREENS).filter((mid) => UI_SCREENS[mid].live));
function tierOf(h, live) { return h > 0 ? Math.ceil(3 * h / live.heat) : 0; }     // the Teapot's fire: 0 out, 1 LOW, 2 MED, 3 HI
function whereOf(block) { const l = block.location; return { dim: block.dimension.id, x: l.x, y: l.y, z: l.z }; }
function stateKey(w) { return `cpm:${w.dim}|${w.x},${w.y},${w.z}`; }
function blockAt(w) { try { return world.getDimension(w.dim).getBlock({ x: w.x, y: w.y, z: w.z }); } catch (e) { return undefined; } }
// Is that machine still standing there? (Broken, blown up or in an unloaded chunk: no.)
function machineAt(mid, w) { try { const b = blockAt(w); return !!b && b.typeId === mid; } catch (e) { return false; } }
function loadState(mid, w) {
    let st = null;
    try { const raw = world.getDynamicProperty(stateKey(w)); if (typeof raw === "string") st = JSON.parse(raw); } catch (e) {}
    if (!st || typeof st !== "object" || st.m !== mid) st = { m: mid };
    const live = (UI_SCREENS[mid] && UI_SCREENS[mid].live) || {};
    const num = (v, hi, start) => (Number.isFinite(v) ? Math.max(0, Math.min(hi, Math.floor(v))) : start);
    if (mid === "cp:teapot") { st.w = num(st.w, live.water, live.water); st.h = num(st.h, live.heat, live.heat); }
    if (mid === "cp:coffee") st.p = num(st.p, live.bars, live.start);
    if (mid === "cp:microwave") st.on = st.on === 0 ? 0 : 1;
    if (VENDS.has(mid)) {                                             // c: diamonds in it; buy: what is being bought { out, t0, ms, back, by }
        st.c = num(st.c, VEND_MAX, 0);
        const b = st.buy;
        if (b && !(typeof b.out === "string" && Number.isFinite(b.t0) && Number.isFinite(b.ms) && Number.isFinite(b.back))) delete st.buy;
    }
    const j = st.job;
    if (j && !(typeof j.out === "string" && Array.isArray(j.took) && Number.isFinite(j.t0) && Number.isFinite(j.ms))) delete st.job;
    return st;
}
function saveState(w, st) { try { world.setDynamicProperty(stateKey(w), JSON.stringify(st)); } catch (e) {} }
function clearState(w) { try { world.setDynamicProperty(stateKey(w), undefined); } catch (e) {} }
// Bring a machine up to date with the clock. Returns 0 = nothing in it, 1 = running, 2 = done (the result waits).
function settle(mid, w, st) {
    const job = st.job;
    if (!job) return 0;
    if (job.fin) return 2;                                           // its end is booked: done, whatever the clock says now
    const now = Date.now();
    if (now < job.t0) { job.t0 = now; saveState(w, st); }             // the clock was set back: count from now
    if (now - job.t0 < job.ms) return 1;
    job.fin = 1;                                                     // just finished: book what the run used up
    if (mid === "cp:teapot") st.h = Math.max(0, st.h - 1);
    saveState(w, st);
    return 2;
}
// What a run is called on the screen: the recipe's own name ("Green Tea"; the item itself is a "Green Tea Bag").
function jobName(job) { return (typeof job.name === "string" && job.name) || pretty(job.out); }
function secsLeft(job) { return Math.max(1, Math.ceil((job.ms - (Date.now() - job.t0)) / 1000)); }
function soundAt(w, id, volume) {
    try { world.getDimension(w.dim).playSound(id, { x: w.x + 0.5, y: w.y + 0.5, z: w.z + 0.5 }, volume ? { volume } : undefined); } catch (e) {}
}
function stopSoundNear(w, id) {
    try {
        for (const p of world.getDimension(w.dim).getPlayers({ location: { x: w.x, y: w.y, z: w.z }, maxDistance: 48 })) {
            try { p.runCommand("stopsound @s " + id); } catch (e) {}
        }
    } catch (e) {}
}
function beep(player) { try { player.playSound("cp.microwave_button"); } catch (e) {} }

// Start a timed machine: take the ingredients now, the result waits in the machine when the time is up.
// Returns nothing when it started, else one short line saying why not.
function startRun(player, mid, w, st, o, px) {
    const live = UI_SCREENS[mid].live, recipe = o.recipe, c = invOf(player);
    if (!recipe || !c) return "§4That did not work.";
    if (mid === "cp:microwave" && !st.on) return "§4It is off.§r Tap the switch";
    if (mid === "cp:teapot" && st.w < 1) return "§4No water!§r Tap the tank";
    if (mid === "cp:teapot" && st.h < 1) return "§4No heat!§r Tap the fire";
    const miss = missing(player, recipe);
    if (miss.length) {
        player.sendMessage("§cYou need: §f" + miss.map(([id, n]) => `${n}x ${pretty(id)}`).join(", "));
        return needNote(miss, o, px);
    }
    try { new mc.ItemStack(recipe.out, 1); }                         // a bad id must not cost the ingredients
    catch (e) { player.sendMessage("§cThat recipe seems broken — nothing was used."); return "§4That did not work."; }
    const took = [];
    for (const [id, n] of recipe.inputs) removeItem(c, id, n, took);
    const tier = mid === "cp:teapot" ? tierOf(st.h, live) : 1;
    const ms = 1000 * live.secs[mid === "cp:teapot" ? tier - 1 : 0];
    st.job = { out: recipe.out, n: recipe.n || 1, name: labelOf(o).name, took, t0: Date.now(), ms, by: player.id, tier };
    if (mid === "cp:teapot") st.w -= 1;
    saveState(w, st);
    if (mid === "cp:microwave") soundAt(w, "cp.microwave_run");     // Cam's sound: 15 s of hum, then the beeps
    else if (mid === "cp:teapot") soundAt(w, "random.fizz", 0.5);
    else soundAt(w, "bucket.empty_water");
    const block = blockAt(w);
    if (block && MACHINE_META[mid].anim) animate(block, Math.ceil(ms / 750));   // one round of the block's animation = 15 ticks
    ringWhenDone(mid, w, st.job.t0, Math.ceil(ms / 50) + 2, 0);
    return undefined;
}
// More fire under a tea that is brewing: the part still to go takes the time of the new fire. The flames and the
// bar on the screen follow by themselves - both are drawn from the job.
function hurry(mid, w, st, live) {
    const job = st.job, tier = tierOf(st.h, live);
    if (!job || job.fin || tier <= job.tier) return;
    const now = Date.now(), ms = 1000 * live.secs[tier - 1];
    const done = Math.max(0, Math.min(1, (now - job.t0) / job.ms));    // how much of the tea is brewed already
    const t0 = Math.round(now - done * ms);
    job.t0 = t0 === job.t0 ? t0 - 1 : t0; job.ms = ms; job.tier = tier;   // never the old start: the older timer must not ring too
    const left = Math.max(0, job.t0 + ms - now);
    ringWhenDone(mid, w, job.t0, Math.ceil(left / 50) + 2, 0);       // (the older timer sees another t0 and does nothing)
}                                                                    // (the block's own movement follows by itself: it asks the clock every tick, see animate)
// When the time is up: a "ding" at the machine (the Microwave's own beeps are part of its sound) and a line
// for the player who started it. Lost on a world reload - the result waits in the machine all the same.
function ringWhenDone(mid, w, t0, ticks, tries) {
    system.runTimeout(() => {
        try {
            if (!machineAt(mid, w)) return;
            const st = loadState(mid, w);
            if (!st.job || st.job.t0 !== t0) return;                 // stopped, taken or started again by now
            if (settle(mid, w, st) !== 2) {                          // not yet (the clock was set back, or a tick early): come back when it is
                const left = st.job.ms - (Date.now() - st.job.t0);
                if (tries < 4) ringWhenDone(mid, w, st.job.t0, Math.max(5, Math.ceil(left / 50) + 2), tries + 1);
                return;
            }
            if (mid !== "cp:microwave") soundAt(w, "random.orb", 0.6);
            const p = world.getEntity(st.job.by);
            if (p && alive(p)) p.onScreenDisplay.setActionBar(`§a${jobName(st.job)} is ready!`);
        } catch (e) {}
    }, ticks);
}
// Take the finished thing out of a machine. Returns the line for the info button.
function takeResult(player, w, st) {
    const job = st.job;
    delete st.job; saveState(w, st);                                 // first: whatever happens next, it is handed out once
    try { new mc.ItemStack(job.out, 1); }
    catch (e) { for (const [id, n] of job.took) giveItem(player, id, n); return "§4That did not work."; }
    giveItem(player, job.out, job.n);
    for (const [id, n] of job.took) if (id === "minecraft:milk_bucket") giveItem(player, "minecraft:bucket", n);   // the empty buckets
    const many = job.n > 1 ? job.n + "x " : "";
    player.sendMessage(`§aMade §f${many}${pretty(job.out)}§a!`);
    try { player.playSound("random.pop"); } catch (e) {}
    return `§2Made§r ${many}${jobName(job)}!`;
}
// Stop a running machine: everything that went in comes back.
function stopRun(player, w, st) {
    const job = st.job;
    delete st.job; saveState(w, st);
    for (const [id, n] of job.took) giveItem(player, id, n);
    stopSoundNear(w, "cp.microwave_run");
    const b = blockAt(w); if (b) stopAnimation(b);
}
// A machine was broken, blown up or replaced: what it held drops where it stood (the finished dish, or the
// ingredients if it was still running), and its place is forgotten.
function spill(dim, loc) {
    const w = { dim: dim.id, x: loc.x, y: loc.y, z: loc.z };
    let mid = null;
    try { const raw = world.getDynamicProperty(stateKey(w)); if (typeof raw === "string") mid = JSON.parse(raw).m; } catch (e) {}
    if (!mid) { clearState(w); return; }
    const st = LIVE_MACHINES.has(mid) || VENDS.has(mid) ? loadState(mid, w) : {};
    clearState(w);
    if (st.c > 0) dropAt(dim, loc, "minecraft:diamond", st.c);       // a Vending Machine: the diamonds in it ...
    if (st.buy) { dropAt(dim, loc, st.buy.out, 1); if (st.buy.back > 0) dropAt(dim, loc, "minecraft:diamond", st.buy.back); }   // ... and what was paid already
    const job = st.job;
    if (!job) return;
    let out = !!job.fin || Date.now() - job.t0 >= job.ms;
    if (out) { try { new mc.ItemStack(job.out, 1); } catch (e) { out = false; } }
    if (out) {
        dropAt(dim, loc, job.out, job.n);
        for (const [id, n] of job.took) if (id === "minecraft:milk_bucket") dropAt(dim, loc, "minecraft:bucket", n);
    } else for (const [id, n] of job.took) dropAt(dim, loc, id, n);
    if (mid === "cp:microwave") stopSoundNear(w, "cp.microwave_run");
}
// The place of this machine still holds what ANOTHER kind of machine left there (a command swapped the
// block): that drops out before this machine is used.
function claim(mid, w) {
    try {
        const raw = world.getDynamicProperty(stateKey(w));
        if (typeof raw === "string" && JSON.parse(raw).m !== mid) spill(world.getDimension(w.dim), w);
    } catch (e) {}
}
// A machine can also go away without a player breaking it: a piston pushes it, a command replaces it (seen on a
// real 1.26.71 server: a piston does push these blocks, and what they held stayed behind at the old place for
// good). So every few seconds each place that has something saved is looked at: if that machine no longer
// stands there - and the place is loaded - what it held drops out there.
const SWEEP_TICKS = 100;
system.runInterval(() => {
    try {
        for (const id of world.getDynamicPropertyIds()) {
            const m = /^cpm:(.+)\|(-?\d+),(-?\d+),(-?\d+)$/.exec(id);
            if (!m) continue;
            const w = { dim: m[1], x: +m[2], y: +m[3], z: +m[4] };
            const b = blockAt(w);
            if (!b) continue;                                        // not loaded now: look again later
            let tid, mid = null;
            try { tid = b.typeId; } catch (e) { continue; }
            try { mid = JSON.parse(world.getDynamicProperty(id)).m; } catch (e) {}
            if (tid !== mid) spill(world.getDimension(w.dim), w);
        }
    } catch (e) {}
}, SWEEP_TICKS);

// ================= painted machine screens (v0.20.3) =================
// Five machines open with Cam's picture as the whole menu. It is an ordinary form: the resource pack
// (ui/server_form.json) draws the picture for its title and ties tap spots on the picture to the form's
// buttons BY NUMBER. So the buttons below must stay in exactly this order (UI_BTN, from build/cp_ui.py):
//   0 "<"   1 the info line (opens the full list)   2 ">"   3 the make button
//   then: a "craft" screen sends the result slot and its ingredient slots (only if the picture has them),
//         the Fridge ("store") sends the 27 shelves of the page,
//   last: the screen's live parts (scr.extras: the Teapot's water and fire, the POWER meter, STOP, the switch).
// The title is  <screen marker> + <flags> + <name>. The flags tell the picture what the machine holds and how
// far a run is (colour codes again, see FLAGS in build/cp_ui.py): the picture draws the tank, the flames, the
// power bars, the clock and the bars from them.
// Every press closes the form; it is opened again at once with the new state. In a world without the
// resource pack the very same form is a normal list with readable buttons. plain = that list on purpose
// (sneak + empty hand): a title without the marker, so the resource pack leaves it alone.
const uiSel = new Map();            // "<player id>|<machine>" -> chosen recipe (craft) / page (store)
const lastPress = new Map();        // player id -> tick of the last button press in a machine menu
const uiWorks = new Set();          // players from whom a press on a painted screen has arrived
const uiHinted = new Set();         // players who were told about the plain list
function flag(what, ...values) { return "§" + UI_FLAG[what] + values.map((v) => "§" + HEX[v]).join(""); }
// What the picture shows of a machine's gauges (the numbers that go into the title).
function gauges(mid, st, phase, live) {
    if (mid === "cp:teapot") return { water: st.w, heat: st.h, flames: phase === 1 ? st.job.tier : tierOf(st.h, live) };
    if (mid === "cp:coffee") return { bars: st.p };
    if (mid === "cp:microwave") return { on: st.on };
    return {};
}
// now = gauges() of this screen. was = gauges() of the screen this one replaces (a press closed it): a gauge
// that changed is shown moving from its old value to the new one.
function liveFlags(mid, scr, st, phase, now, was) {
    const live = scr.live;
    let f = "";
    for (const what in now) f += flag(what, now[what]);
    if (scr.timed) {
        f += flag("run", phase);
        if (phase === 1) {                                           // how far it is: the picture goes on from there by itself
            const k = Math.max(0, Math.min(live.steps - 1, Math.floor((Date.now() - st.job.t0) * live.steps / st.job.ms)));
            const digits = live.digits === 2 ? [k >> 4, k & 15] : [k];
            f += mid === "cp:teapot" ? flag("step", st.job.tier, ...digits) : flag("step", ...digits);
        }
    }
    if (was) {
        for (const what in now) {
            const move = live.moves && live.moves[what];
            if (move && was[what] !== undefined && move.pairs.includes(`${was[what]}>${now[what]}`)) f += flag("move", move.kind, was[what], now[what]);
        }
    }
    return f;
}
// The words of a live part's button: what pointing at it shows, and what the plain list shows.
function extraText(mid, what, st, live) {
    if (what === "water") return `Water: ${st.w} of ${live.water}` + (st.w < live.water ? "\nTap: fill it with a Water Bucket" : "");
    if (what === "fuel") return `Heat: ${TIER[tierOf(st.h, live)]}` + (st.h <= live.heat - 3 ? "\nTap: add Coal" : "");
    if (what === "stop") return "STOP";
    if (mid === "cp:coffee") return `Power: ${st.p} of ${live.bars}` + (st.p < live.bars ? "\nTap: add Redstone Dust" : "");
    return `Power switch: ${st.on ? "ON" : "OFF"}`;
}
// A press on a live part. Returns the line for the info button (false = close the menu).
function useExtra(player, mid, w, st, phase, what) {
    const live = UI_SCREENS[mid].live, c = invOf(player);
    if (!c) return undefined;
    if (what === "water") {
        if (st.w >= live.water) return "The tank is full.";
        const id = ["minecraft:water_bucket", "cp:filtered_water_bucket"].find((x) => countItem(c, x) > 0);
        if (!id) return "§4Need:§r Water Bucket";
        removeItem(c, id, 1); giveItem(player, "minecraft:bucket", 1);
        st.w = live.water; saveState(w, st); soundAt(w, "bucket.empty_water");
        return "§2Filled§r the tank.";
    }
    if (what === "fuel") {
        if (st.h > live.heat - 3) return "Hot enough already.";
        const id = ["minecraft:coal", "minecraft:charcoal"].find((x) => countItem(c, x) > 0);
        if (!id) return "§4Need:§r Coal";
        removeItem(c, id, 1);
        st.h = Math.min(live.heat, st.h + 3);
        if (phase === 1) hurry(mid, w, st, live);                    // a tea is brewing: the rest of it goes faster
        saveState(w, st); soundAt(w, "fire.ignite");
        return `§2Heat:§r ${TIER[tierOf(st.h, live)]}`;
    }
    if (what === "power" && mid === "cp:coffee") {
        if (st.p >= live.bars) return "Power is full.";
        if (countItem(c, "minecraft:redstone") < 1) return "§4Need:§r Redstone Dust";
        removeItem(c, "minecraft:redstone", 1);
        st.p = Math.min(live.bars, st.p + 2); saveState(w, st); soundAt(w, "random.click");
        return `§2Power:§r ${st.p} of ${live.bars}`;
    }
    if (what === "power") {                                          // the Microwave's switch
        beep(player);
        st.on = st.on ? 0 : 1;
        if (!st.on && phase === 1) { stopRun(player, w, st); return "§4Off.§r Items are back."; }   // stopRun saves
        saveState(w, st);
        return st.on ? "§2Switched on." : "§4Switched off.";
    }
    if (what === "stop") {
        beep(player);
        if (phase === 0) return false;                               // nothing in it: STOP closes the menu
        if (phase === 2) return "§2Ready!§r Tap TAKE";
        stopRun(player, w, st);
        return "§4Stopped.§r Items are back.";
    }
    return undefined;
}
// The make button (or the result slot) of a craft screen. Returns the line for the info button.
function pressMake(player, mid, w, st, phase, o, px, plain) {
    const scr = UI_SCREENS[mid];
    if (!scr.timed) {                                                // the Coffee Machine: made at once, one power bar per drink
        if (st.p < 1) return "§4No power!§r Tap POWER";
        const made = makeNow(player, o, px);
        if (made.ok) { st.p -= 1; saveState(w, st); soundAt(w, "cp.coffee_pour"); }   // Cam's sound
        return made.note;
    }
    let note;
    if (phase === 1) note = plain ? `§4Not done:§r ${secsLeft(st.job)} s left` : NOT_YET[mid];
    else if (phase === 2) note = takeResult(player, w, st);
    else note = startRun(player, mid, w, st, o, px);
    if (mid === "cp:microwave" && (phase !== 0 || note !== undefined)) beep(player);   // (a start has the click of its own sound)
    return note;
}
// A button press arrived: for a moment after it the player is back in the world (the next screen is on its
// way). A click in that moment must not break the machine or use the thing in the hand - see the guards below.
function pressed(player, painted) {
    try { const t = system.currentTick; lastPress.set(player.id, t); machineTap.set(player.id, t); } catch (e) {}
    if (!painted || uiWorks.has(player.id)) return;
    uiWorks.add(player.id);
    try { player.setDynamicProperty("cp:ui_ok", true); } catch (e) {}
}
// A painted screen was closed without a single press, and no press has ever come from this player: maybe the
// picture does not work on that device. Say once how to get the plain list.
function closedHint(player, r) {
    try {
        if (uiWorks.has(player.id) || uiHinted.has(player.id)) return;
        if (r.cancelationReason !== undefined && String(r.cancelationReason) !== "UserClosed") return;   // "busy": it was never on screen
        if (player.getDynamicProperty("cp:ui_ok") === true) { uiWorks.add(player.id); return; }
        uiHinted.add(player.id);
        player.sendMessage("§7Menu not working? Sneak and tap the machine with an empty hand for a simple list.");
    } catch (e) {}
}
function openPainted(player, mid, w, note, plain, was) {
    const scr = UI_SCREENS[mid], list = RECIPES[mid] || [];
    if (!scr || !list.length || !alive(player) || !machineAt(mid, w)) return;
    const key = `${player.id}|${mid}`, store = scr.kind === "store", live = scr.live;
    const st = loadState(mid, w), shown = scr.timed ? settle(mid, w, st) : 0, job = shown ? st.job : null;
    const now = gauges(mid, st, shown, live);
    const count = store ? Math.ceil(list.length / scr.slots) : list.length;   // pages / recipes to step through
    const at = (((uiSel.get(key) || 0) % count) + count) % count;
    uiSel.set(key, at);
    const px = plain ? 184 : scr.infoW;
    const two = (a, b) => fitText(a, px) + "\n" + fitText(b, px);
    const blank = plain ? "§8-" : "";                                // an empty slot: no button on the picture, a dash in the plain list
    const f = new ActionFormData()
        .title(plain ? "§eCooking Plus" : scr.mark + liveFlags(mid, scr, st, shown, now, was) + scr.name)
        .body(plain ? `§l${MACHINE_META[mid].title}§r\n${MACHINE_META[mid].body}` : "");
    const shelf = [];                                                // store: what each shelf of this page holds
    const slot = [];                                                 // craft: which ingredient sits in which painted slot
    f.button("<");
    if (store) {
        f.button(two(`Page ${at + 1} of ${count}`, note || "tap a food, or here for a list"));
        f.button(">");
        for (let i = 0; i < scr.slots; i++) {
            const o = list[at * scr.slots + i];
            shelf.push(o);
            if (o) addButton(f, labelOf(o).name, itemOf(o)); else f.button(blank);
        }
    } else {
        const o = list[at], L = labelOf(o);
        const name = job ? jobName(job) : L.name;                    // busy: the screen shows what is in the machine
        let line = note;
        if (!line) {
            const miss = (!shown && o.recipe) ? missing(player, o.recipe) : [];
            line = shown === 1 ? (plain ? WORKING[mid] : WHEN_READY[mid]) : shown === 2 ? "§2Ready!§r Tap TAKE" : miss.length ? needNote(miss, o, px) : L.needs;
        }
        f.button(two(name, line));
        f.button(">");
        f.button(shown === 1 && plain ? "WAIT" : shown ? "TAKE" : scr.make);   // (painted: TAKE from the start - a press too early says "not done")
        if (scr.out) addButton(f, name, job ? job.out : itemOf(o));  // the result slot of the picture
        if (scr.ings) {                                              // the ingredient slots of the picture
            for (let i = 0; i < scr.ings; i++) slot.push(null);
            for (const inp of (job ? job.took : (o.recipe ? o.recipe.inputs : []))) {
                let s = scr.ingSlot[inp[0]];
                if (s === undefined || slot[s]) s = scr.ingOrder.find((x) => !slot[x]);
                if (s !== undefined) slot[s] = inp;                  // more ingredients than slots: the info line names them all
            }
            for (const inp of slot) {
                if (inp) addButton(f, (inp[1] > 1 ? inp[1] + "x " : "") + pretty(inp[0]), inp[0]); else f.button(blank);
            }
        }
    }
    for (const x of scr.extras) f.button(extraText(mid, x, st, live));
    try {
        f.show(player).then((r) => {
            if (r.canceled || r.selection === undefined) { if (!plain) closedHint(player, r); return; }
            pressed(player, !plain);
            if (!alive(player) || !machineAt(mid, w)) return;        // the machine is gone: nothing happens, no new screen
            const i = r.selection, again = (n) => openPainted(player, mid, w, n, plain, now);   // (now = what this screen showed)
            claim(mid, w);                                           // (a command may have swapped the machine while the screen was open)
            const cur = loadState(mid, w), phase = scr.timed ? settle(mid, w, cur) : 0;   // read again: someone else may have used it meanwhile
            const busy = phase === 1 ? (scr.extras.includes("stop") ? "§4Busy:§r wait or stop it" : "§4Busy:§r please wait")
                : phase === 2 ? "§4First§r tap TAKE" : null;
            if (i >= scr.x0) {
                // STOP and the switch end a run only if THIS screen showed that very run. (On a screen opened before
                // someone else pressed START, STOP still means "close": it must not hand their things to this player.)
                if (mid === "cp:microwave" && phase === 1 && !(job && cur.job.t0 === job.t0)) again();
                else { const n = useExtra(player, mid, w, cur, phase, scr.extras[i - scr.x0]); if (n !== false) again(n); }
            }
            else if (i === UI_BTN.prev || i === UI_BTN.next) { if (!busy) uiSel.set(key, at + (i === UI_BTN.prev ? -1 : 1)); again(busy || undefined); }
            else if (i === UI_BTN.info) { if (busy) again(busy); else pickFromList(player, mid, w, plain); }
            else if (store) { const o = shelf[i - UI_BTN.store0]; again(o ? useOption(player, o, px) : undefined); }
            else if (i === UI_BTN.make || i === UI_BTN.out) {
                // the screen showed another state than the machine has now (someone else took or started it): only show it
                if (phase !== shown && !(shown === 1 && phase === 2)) again();
                else again(pressMake(player, mid, w, cur, phase, list[at], px, plain));
            } else {                                                 // an ingredient slot: say how many of it the player has
                const inp = slot[i - UI_BTN.ing0], c = invOf(player);
                if (!inp || !c || phase) { again(); return; }
                const have = countItem(c, inp[0]);
                again(`${have >= inp[1] ? "§2" : "§4"}${pretty(inp[0])}:§r ${have} of ${inp[1]}`);
            }
        }).catch(() => {});
    } catch (e) {}
}
// The full list of a painted machine (the info line opens it). Picking an entry goes back to the picture:
// a recipe becomes the chosen one there (the make button makes it), a Fridge food is handed out at once.
function pickFromList(player, mid, w, plain) {
    const scr = UI_SCREENS[mid], meta = MACHINE_META[mid], list = RECIPES[mid] || [];
    if (!alive(player) || !machineAt(mid, w)) return;
    const store = scr.kind === "store";
    const f = new ActionFormData().title("§eCooking Plus").body(`§l${meta.title}§r\n${meta.body}`);
    for (const o of list) addButton(f, o.t, itemOf(o));
    f.button("§9📖 Recipe Book");
    f.button("Back");
    try {
        f.show(player).then((r) => {
            const i = (r.canceled || r.selection === undefined) ? -1 : r.selection;
            if (i >= 0) pressed(player, false);
            if (!alive(player) || !machineAt(mid, w)) return;
            if (i === list.length) { showCookbook(player); return; }
            const o = list[i], key = `${player.id}|${mid}`;
            if (!o) { if (!(plain && store)) openPainted(player, mid, w, undefined, plain); return; }   // Back, or the list was closed: the picture again
            if (store) {
                uiSel.set(key, Math.floor(i / scr.slots));
                const note = useOption(player, o);
                if (plain) pickFromList(player, mid, w, true); else openPainted(player, mid, w, note);
            } else { uiSel.set(key, i); openPainted(player, mid, w, undefined, plain); }
        }).catch(() => {});
    } catch (e) {}
}

// ================= the Vending Machine (v0.20.6, Cam's picture) =================
// Two screens: the shop, and "PURCHASING..." for the two seconds a sale takes. Diamonds put in stay in the machine
// (saved in the world) until something is bought or the slot gives them back. What a sale costs and gives is booked
// at the press on PURCHASE, so closing the menu, leaving or closing the world can neither lose nor double it.
const VEND_MAX = 99;
const vendOpen = new Map();         // player id -> the sale (its t0) whose "PURCHASING..." screen is open; "done" = it is over
function places(n) { return n > 9 ? [Math.floor(n / 10), n % 10] : [n, 10]; }        // the two digit places (10 = nothing in it)
function vendFlags(item, paid, back) {
    const p = places(paid), b = places(back);
    return flag("item", item) + flag("paid1", p[0]) + flag("paid2", p[1]) + flag("back1", b[0]) + flag("back2", b[1]);
}
// A sale whose time is up: hand it over. force = the timer says so, whatever the clock says.
function vendSettle(player, w, st, force) {
    const b = st.buy;
    if (!b) return false;
    const now = Date.now();
    if (now < b.t0) { b.t0 = now; saveState(w, st); }                 // the clock was set back
    if (!force && now - b.t0 < b.ms) return false;
    delete st.buy; saveState(w, st);                                 // first: it is handed out once
    giveItem(player, b.out, 1);
    if (b.back > 0) giveItem(player, "minecraft:diamond", b.back);
    try { player.playSound("random.pop"); } catch (e) {}
    return true;
}
function vendBuy(player, mid, w, st, k) {
    const scr = UI_SCREENS["cp:vending"], ms = 1000 * scr.secs, paid = st.c, t0 = Date.now(), back = paid - scr.prices[k];
    st.c = 0; st.buy = { out: scr.items[k], t0, ms, back, paid, k, by: player.id };
    saveState(w, st); soundAt(w, "random.click");
    vendOpen.set(player.id, t0);
    vendRun(player, mid, w);
    system.runTimeout(() => {
        try {
            const p = world.getEntity(player.id);
            if (!p || !alive(p)) { vendOpen.delete(player.id); return; }    // gone: it waits in the machine
            const cur = machineAt(mid, w) ? loadState(mid, w) : null;
            if (cur && cur.buy && cur.buy.by === player.id) vendSettle(p, w, cur, true);
            if (vendOpen.get(p.id) !== t0) return;                   // the screen was closed meanwhile: leave the player alone
            vendOpen.set(p.id, "done");
            try { mcui.uiManager.closeAllForms(p); } catch (e) {}     // (if that is not there, the player's own X goes on from here)
        } catch (e) {}
    }, Math.ceil(ms / 50) + 2);
}
function vendRun(player, mid, w) {
    const scr = UI_SCREENS["cp:vending#run"], st = loadState(mid, w), b = st.buy;
    if (!b) return;
    const steps = UI_SCREENS["cp:vending"].steps, k = Math.max(0, Math.min(steps - 1, Math.floor((Date.now() - b.t0) * steps / b.ms)));
    const f = new ActionFormData().title(scr.mark + vendFlags(b.k || 0, b.paid || 0, b.back) + flag("run", 1) + flag("step", k) + scr.name).body("");
    f.button("<"); f.button(fitText(pretty(b.out), scr.infoW) + "\nPlease wait");
    const over = () => {                                             // the screen went away
        const how = vendOpen.get(player.id);
        vendOpen.delete(player.id);
        return how === "done";
    };
    try {
        f.show(player).then((r) => {
            if (!alive(player)) { vendOpen.delete(player.id); return; }
            if (!r.canceled) {
                pressed(player, true);
                if (vendOpen.get(player.id) !== "done" && machineAt(mid, w) && loadState(mid, w).buy) { vendRun(player, mid, w); return; }
            }
            if (over()) openVend(player, mid, w, { msg: 1, back: b.back, note: "§2Enjoy!" });
        }).catch(() => { vendOpen.delete(player.id); });
    } catch (e) { vendOpen.delete(player.id); }
}
// v: what this screen shows besides what the machine holds: { msg: his message (1 thank you, 2 not enough), back: the change just given, note: the info line }
function openVend(player, mid, w, v) {
    const scr = UI_SCREENS["cp:vending"], key = `${player.id}|cp:vending`;
    if (!alive(player) || !machineAt(mid, w)) return;
    const st = loadState(mid, w), n = scr.items.length;
    let show = v || {};
    if (vendSettle(player, w, st)) show = { msg: 1, note: "§2Here you go!" };          // a sale that was cut off
    const k = (((uiSel.get(key) || 0) % n) + n) % n, back = Math.min(VEND_MAX, show.back || 0);
    uiSel.set(key, k);
    const f = new ActionFormData().title(scr.mark + vendFlags(k, st.c, back) + (show.msg ? flag("msg", show.msg) : "") + scr.name).body("");
    f.button("<"); f.button(fitText(show.note || pretty(scr.items[k]), scr.infoW) + "\n" + fitText("tap here for more things", scr.infoW));
    f.button(">"); f.button(scr.make);
    for (const x of scr.extras) {
        f.button(x === "back" ? "Get your diamonds back" : x.startsWith("row") ? pretty(scr.items[+x.slice(3)]) : `Put in ${scr.coins[+x.slice(4)]}`);
    }
    try {
        f.show(player).then((r) => {
            if (r.canceled || r.selection === undefined) { closedHint(player, r); return; }
            pressed(player, true);
            if (!alive(player) || !machineAt(mid, w)) return;
            claim(mid, w);
            const i = r.selection, cur = loadState(mid, w), c = invOf(player), x = scr.extras[i - scr.x0];
            const again = (o) => openVend(player, mid, w, o);
            if (i === UI_BTN.prev || i === UI_BTN.next) { uiSel.set(key, k + (i === UI_BTN.prev ? n - 1 : 1)); again(); }
            else if (i === UI_BTN.info) vendList(player, mid, w, false);
            else if (x && x.startsWith("row")) { uiSel.set(key, +x.slice(3)); again(); }
            else if (cur.buy) again({ note: "§4Busy:§r please wait" });
            else if (i === UI_BTN.make) {
                if (cur.c < scr.prices[k]) { try { player.playSound("note.bass"); } catch (e) {} again({ msg: 2 }); }
                else vendBuy(player, mid, w, cur, k);
            } else if (x === "back") {
                const had = cur.c;
                cur.c = 0; saveState(w, cur);
                if (had) { giveItem(player, "minecraft:diamond", had); soundAt(w, "random.click"); }
                again({ back: had });
            } else if (x) {                                          // 1, 5, 10, 25, 50, 64 diamonds go in
                const add = scr.coins[+x.slice(4)], have = c ? countItem(c, "minecraft:diamond") : 0;
                if (cur.c + add > VEND_MAX) again({ note: `§4Full:§r ${VEND_MAX} is the most` });
                else if (have < add) again({ note: `§4You have only ${have}` });
                else {
                    removeItem(c, "minecraft:diamond", add);
                    cur.c += add; saveState(w, cur); soundAt(w, "random.click");
                    again();
                }
            } else again();
        }).catch(() => {});
    } catch (e) {}
}
// Everything the machine sells as a plain list (the five of his screen and the things for emeralds), paid from the pockets.
function vendList(player, mid, w, plain) {
    const meta = MACHINE_META["cp:vending"], list = RECIPES["cp:vending"];
    if (!alive(player) || !machineAt(mid, w)) return;
    const st = loadState(mid, w);
    if (vendSettle(player, w, st)) player.sendMessage("§aHere is what you bought.");
    const f = new ActionFormData().title("§eCooking Plus").body(`§l${meta.title}§r\n${meta.body}` + (st.c ? `\n§7Diamonds in the machine: ${st.c}` : ""));
    for (const o of list) addButton(f, o.t, itemOf(o));
    f.button("§9📖 Recipe Book"); f.button("Get your diamonds back"); f.button("Back");
    try {
        f.show(player).then((r) => {
            const i = (r.canceled || r.selection === undefined) ? -1 : r.selection;
            if (i >= 0) pressed(player, false);
            if (!alive(player) || !machineAt(mid, w)) return;
            if (i === list.length) { showCookbook(player); return; }
            if (i === list.length + 1) {
                claim(mid, w);
                const cur = loadState(mid, w), had = cur.c;
                cur.c = 0; saveState(w, cur);
                if (had) giveItem(player, "minecraft:diamond", had);
            } else if (list[i]) useOption(player, list[i]);
            else { if (!plain) openVend(player, mid, w); return; }
            vendList(player, mid, w, plain);
        }).catch(() => {});
    } catch (e) {}
}

// Open a machine: the painted screen if it has one, else the plain list. Sneak + empty hand on a painted
// machine gives the same menu as a plain list (a way in that needs nothing from the resource pack).
function openMachine(player, mid, plain, block) {
    if (VENDS.has(mid)) {
        const w = whereOf(block);
        claim(mid, w);
        if (plain) vendList(player, mid, w, true); else openVend(player, mid, w);
        return;
    }
    const meta = MACHINE_META[mid];
    if (!meta) return;
    const scr = UI_SCREENS[mid];
    if (scr) {
        const w = whereOf(block);
        claim(mid, w);
        if (plain && scr.kind === "store") pickFromList(player, mid, w, true);   // the Fridge: the whole list at once
        else openPainted(player, mid, w, undefined, plain);
        return;
    }
    const opts = (RECIPES[mid] || []).slice();
    opts.push({ t: "§9📖 Recipe Book", book: true });
    opts.push({ t: "Close" });
    menu(player, meta.title, meta.body, opts);
}

const lastTap = new Map();          // debounce the multi-fire-per-click (MCPE-182172)

// ================= data-driven machine recipes (v0.5) =================
// recipe opt: { t:label, recipe:{ out:"cp:id", n?:count, inputs:[["id",count],...] } }
// give   opt: { t:label, give:"cp:id" }    — free handout (Fridge)
// Base ingredients come from the Fridge (pantry) or creative; processed items
// (flour, dough, butter, cheese, sauce, pasta) are themselves craftable below,
// so the whole tree is self-consistent. Every id here is validated by build QA.
function rcp(label, out, inputs, n) { return { t: label, recipe: { out, inputs, n: n || 1 } }; }
function gv(label, give) { return { t: label, give }; }
const MACHINE_META = {
    "cp:blender":      { title: "Blender",         body: "§7Blend, grind or juice:",         anim: 5 },
    "cp:toaster":      { title: "Toaster",         body: "§7Toast / fry something crispy:",   anim: 3 },
    "cp:microwave":    { title: "Microwave",       body: "§7Heat up a hot dish:",             anim: 3 },
    "cp:oven":         { title: "Oven",            body: "§7Bake something:",                 anim: 4 },
    "cp:teapot":       { title: "Teapot",          body: "§7Brew a cup of tea:",              anim: 5 },
    "cp:fridge":       { title: "Fridge",          body: "§7Grab a cold ingredient, or assemble:", anim: 5, swing: true },   // its door opens once and shuts when the time is up
    "cp:coffee":       { title: "Coffee Machine",  body: "§7Brew a hot drink:",               anim: 0 },
    "cp:water_filter": { title: "Water Filter",    body: "§7Filter water:",                   anim: 0 },
    "cp:vending":      { title: "Vending Machine", body: "§7Buy a treat:",                   anim: 0 },
};
const RECIPES = {
    "cp:blender": [
        rcp("BBQ Sauce \u00a78(2 tomato + sugar)", "cp:bbq_sauce", [["cp:tomato", 2], ["minecraft:sugar", 1]]),
        rcp("Hot Sauce \u00a78(tomato + pepper)", "cp:hot_sauce", [["cp:tomato", 1], ["cp:bell_pepper", 1]]),
        rcp("Ketchup \u00a78(2 tomato)", "cp:ketchup", [["cp:tomato", 2]]),
        rcp("Mustard \u00a78(2 sunflower seeds)", "cp:mustard", [["cp:sunflower_seeds", 2]]),
        rcp("Mayonnaise \u00a78(egg + oil)", "cp:mayo_jar", [["minecraft:egg", 1], ["cp:cooking_oil", 1]]),
        rcp("Soy Sauce \u00a78(2 edamame)", "cp:soy_sauce", [["cp:edamame", 2]]),
        rcp("Cooking Oil \u00a78(2 corn kernels)", "cp:cooking_oil", [["cp:corn_kernels", 2]]),
        rcp("Olive Oil \u00a78(2 pine nuts)", "cp:olive_oil", [["cp:pine_nuts", 2]]),
        rcp("Maple Syrup \u00a78(3 sugar)", "cp:maple_syrup", [["minecraft:sugar", 3]]),
        rcp("Honey \u00a78(2 honeycomb)", "cp:honey", [["minecraft:honeycomb", 2]]),
        rcp("Salt \u00a78(prismarine shard)", "cp:salt", [["minecraft:prismarine_shard", 1]]),
        rcp("Pink Salt \u00a78(amethyst shard)", "cp:pink_salt", [["minecraft:amethyst_shard", 1]]),
        rcp("Black Pepper \u00a78(2 chia seeds)", "cp:black_pepper", [["cp:chia_seeds", 2]]),
        rcp("Sugar Cube \u00a78(2 sugar)", "cp:sugar_cube", [["minecraft:sugar", 2]]),
        rcp("Yeast \u00a78(flour + sugar)", "cp:yeast", [["cp:flour", 1], ["minecraft:sugar", 1]]),
        rcp("Cheese \u00a78(milk bucket)", "cp:cheese", [["minecraft:milk_bucket", 1]]),
        rcp("Banana Bunch \u00a78(3 banana)", "cp:banana_bunch", [["cp:banana", 3]]),
        rcp("Peeled Banana \u00a78(banana)", "cp:peeled_banana", [["cp:banana", 1]]),
        rcp("Cracked Coconut \u00a78(coconut)", "cp:coconut_cracked", [["cp:coconut", 1]]),
        rcp("Coconut Half \u00a78(cracked coconut)", "cp:coconut_half", [["cp:coconut_cracked", 1]]),
        rcp("Halved Orange \u00a78(orange)", "cp:orange_halved", [["cp:orange", 1]]),
        rcp("Peeled Orange \u00a78(halved orange)", "cp:orange_peeled", [["cp:orange_halved", 1]]),
        rcp("Peeled Tangerine \u00a78(mandarin)", "cp:tangerine_peeled", [["cp:mandarin", 1]]),
        rcp("Sliced Tomato \u00a78(tomato)", "cp:tomato_sliced", [["cp:tomato", 1]]),
        rcp("Pizza Bite \u00a78(pizza slice)", "cp:pizza_bite", [["cp:pizza_slice", 1]]),
        rcp("Half Pizza \u00a78(whole pizza)", "cp:pizza_half", [["cp:pizza_whole", 1]], 2),
        rcp("Limeade \u00a78(lime + sugar)", "cp:limeade", [["cp:lime", 1], ["minecraft:sugar", 1]]),
        rcp("Flour §8(2 wheat)",                     "cp:flour",           [["minecraft:wheat", 2]]),
        rcp("Butter §8(milk bucket)",                "cp:butter",          [["minecraft:milk_bucket", 1]]),
        rcp("Cocoa Powder §8(2 cocoa beans)",        "cp:cocoa_powder",    [["minecraft:cocoa_beans", 2]]),
        rcp("Cocoa Powder §8(cocoa pod)",            "cp:cocoa_powder",    [["cp:cocoa_pod", 1]], 2),
        rcp("Cocoa Powder §8(cut cocoa pod)",        "cp:cocoa_powder",    [["cp:cocoa_pod_cut", 1]], 2),
        rcp("Cheese Wheel §8(2 milk bucket)",        "cp:cheese_wheel",    [["minecraft:milk_bucket", 2]]),
        rcp("Cheese Wedge §8(cheese wheel)",         "cp:cheese_wedge",    [["cp:cheese_wheel", 1]], 2),
        rcp("Cheese Slice §8(cheese wedge)",         "cp:cheese_slice",    [["cp:cheese_wedge", 1]], 2),
        rcp("Shredded Cheese §8(cheese wedge)",      "cp:shredded_cheese", [["cp:cheese_wedge", 1]]),
        rcp("Shredded Coconut §8(coconut)",          "cp:shredded_coconut",[["cp:coconut", 1]]),
        rcp("Corn Kernels §8(corn)",                 "cp:corn_kernels",    [["cp:corn", 1]]),
        rcp("Tomato Sauce §8(2 tomato)",             "cp:tomato_sauce",    [["cp:tomato", 2]]),
        rcp("Apple Juice §8(2 apple)",               "cp:apple_juice",     [["cp:apple", 2]]),
        rcp("Strawberry Jam §8(strawberry + sugar)", "cp:strawberry_jam",  [["cp:strawberry", 1], ["minecraft:sugar", 1]]),
        rcp("Smoothie §8(strawberry + banana)",      "cp:smoothie",        [["cp:strawberry", 1], ["cp:banana", 1]]),
        rcp("Milkshake §8(milk + sugar)",            "cp:milkshake",       [["minecraft:milk_bucket", 1], ["minecraft:sugar", 1]]),
        rcp("Lemonade §8(lemon + sugar)",            "cp:lemonade",        [["cp:lemon", 1], ["minecraft:sugar", 1]]),
        rcp("Fruit Punch §8(apple+orange+pineapple)","cp:fruit_punch",     [["cp:apple", 1], ["cp:orange", 1], ["cp:pineapple", 1]]),
        rcp("Cola §8(2 sugar + cherries)",           "cp:cola",            [["minecraft:sugar", 2], ["cp:cherries", 1]]),
        rcp("Stardust Shake §8(2 sugar + glowstone)","cp:stardust_shake",  [["minecraft:sugar", 2], ["minecraft:glowstone_dust", 1]]),
        rcp("Pumpkin Spice Shake §8(pumpkin+sugar)", "cp:pumpkin_shake",   [["minecraft:pumpkin", 1], ["minecraft:sugar", 1]]),
        rcp("Void-Berry Jam §8(chorus + sugar)",     "cp:voidberry_jam",   [["minecraft:chorus_fruit", 1], ["minecraft:sugar", 1]]),
    ],
    "cp:toaster": [
        rcp("Toast §8(bread loaf)",                  "cp:toast",           [["cp:bread_loaf", 1]]),
        rcp("French Fries §8(potato)",               "cp:fries",           [["minecraft:potato", 1]]),
        rcp("Potato Chips §8(potato)",               "cp:potato_chips",    [["minecraft:potato", 1]]),
        rcp("Onion Rings §8(onion)",                 "cp:onion_rings",     [["cp:onion", 1]]),
        rcp("Garlic Bread §8(bread + garlic)",       "cp:garlic_bread",    [["cp:bread_loaf", 1], ["cp:garlic", 1]]),
        rcp("Toaster Pastry §8(dough + jam)",        "cp:toaster_pastry",  [["cp:dough", 1], ["cp:strawberry_jam", 1]]),
        rcp("Honeycomb Cracker §8(wheat+honeycomb)", "cp:honeycomb_cracker",[["minecraft:wheat", 1], ["minecraft:honeycomb", 1]]),
    ],
    "cp:microwave": [
        rcp("Hot Dog \u00a78(bread+pork+ketchup)", "cp:hot_dog", [["cp:bread_loaf", 1], ["minecraft:porkchop", 1], ["cp:ketchup", 1]]),
        rcp("Corn Dog \u00a78(pork+dough+corn)", "cp:corn_dog", [["minecraft:porkchop", 1], ["cp:dough", 1], ["cp:corn", 1]]),
        rcp("Chicken Nuggets \u00a78(chicken+flour+egg)", "cp:chicken_nuggets", [["minecraft:chicken", 1], ["cp:flour", 1], ["minecraft:egg", 1]], 2),
        rcp("Burrito \u00a78(dough+beef+rice)", "cp:burrito", [["cp:dough", 1], ["minecraft:beef", 1], ["cp:fried_rice", 1]]),
        rcp("Samosa \u00a78(dough+potato+peas)", "cp:samosa", [["cp:dough", 1], ["minecraft:potato", 1], ["cp:pea_pod", 1]]),
        rcp("Falafel \u00a78(edamame+garlic+flour)", "cp:falafel", [["cp:edamame", 1], ["cp:garlic", 1], ["cp:flour", 1]], 2),
        rcp("Dumplings \u00a78(dough+pork+cabbage)", "cp:dumplings", [["cp:dough", 1], ["minecraft:porkchop", 1], ["cp:cabbage", 1]], 2),
        rcp("Pierogi \u00a78(dough+potato+cheese)", "cp:pierogi", [["cp:dough", 1], ["minecraft:potato", 1], ["cp:cheese_wedge", 1]], 2),
        rcp("Bamboo Ramen \u00a78(pasta+bamboo+bowl)", "cp:bamboo_ramen", [["cp:pasta", 1], ["minecraft:bamboo", 1], ["minecraft:bowl", 1]]),
        rcp("Bone Broth \u00a78(2 bone+bowl)", "cp:bone_broth", [["minecraft:bone", 2], ["minecraft:bowl", 1]]),
        rcp("Sea Pickle Pasta \u00a78(pasta+sea pickle+oil)", "cp:sea_pickle_pasta", [["cp:pasta", 1], ["minecraft:sea_pickle", 1], ["cp:olive_oil", 1]]),
        rcp("Squid Noodles \u00a78(pasta+squid+bowl)", "cp:squid_noodles", [["cp:pasta", 1], ["cp:squid", 1], ["minecraft:bowl", 1]]),
        rcp("Paella \u00a78(fried rice+shrimp+clam)", "cp:paella", [["cp:fried_rice", 1], ["cp:shrimp", 1], ["cp:clam", 1]]),
        rcp("Seafood Boil \u00a78(crab+lobster+shrimp)", "cp:seafood_boil", [["cp:crab", 1], ["cp:lobster", 1], ["cp:shrimp", 1]]),
        rcp("Fried Fish \u00a78(cod+flour+oil)", "cp:fried_fish", [["minecraft:cod", 1], ["cp:flour", 1], ["cp:cooking_oil", 1]]),
        rcp("Turtle Omelet \u00a78(2 egg+kelp+cheese)", "cp:turtle_omelet", [["minecraft:egg", 2], ["minecraft:kelp", 1], ["cp:cheese_slice", 1]]),
        rcp("Deviled Eggs \u00a78(2 boiled egg+mayo+mustard)", "cp:deviled_eggs", [["cp:boiled_egg", 2], ["cp:mayo_jar", 1], ["cp:mustard", 1]], 2),
        rcp("Corn Cob \u00a78(corn+butter)", "cp:corn_cob", [["cp:corn", 1], ["cp:butter", 1]]),
        rcp("Cooked Shrimp §8(raw shrimp)",          "cp:cooked_shrimp",   [["cp:shrimp", 1]]),
        rcp("Cooked Bacon §8(raw bacon)",            "cp:bacon_cooked",    [["cp:bacon_raw", 1]]),
        rcp("Popcorn §8(corn kernels)",              "cp:popcorn",         [["cp:corn_kernels", 1]]),
        rcp("Scrambled Eggs §8(2 egg)",              "cp:scrambled_eggs",  [["minecraft:egg", 2]]),
        rcp("Boiled Egg §8(egg)",                    "cp:boiled_egg",      [["minecraft:egg", 1]]),
        rcp("Omelette §8(2 egg + cheese slice)",     "cp:omelette",        [["minecraft:egg", 2], ["cp:cheese_slice", 1]]),
        rcp("Tomato Soup §8(sauce + bowl)",          "cp:tomato_soup",     [["cp:tomato_sauce", 1], ["minecraft:bowl", 1]]),
        rcp("Chicken Noodle Soup §8(pasta+chicken+bowl)","cp:chicken_noodle_soup",[["cp:pasta", 1], ["minecraft:chicken", 1], ["minecraft:bowl", 1]]),
        rcp("Beef Stew §8(beef+potato+carrot+bowl)", "cp:beef_stew",       [["minecraft:beef", 1], ["minecraft:potato", 1], ["minecraft:carrot", 1], ["minecraft:bowl", 1]]),
        rcp("Chili §8(beef + sauce + bowl)",         "cp:chili",           [["minecraft:beef", 1], ["cp:tomato_sauce", 1], ["minecraft:bowl", 1]]),
        rcp("Mac & Cheese §8(pasta + cheese wedge)", "cp:mac_and_cheese",  [["cp:pasta", 1], ["cp:cheese_wedge", 1]]),
        rcp("Ramen §8(pasta + egg + bowl)",          "cp:ramen",           [["cp:pasta", 1], ["minecraft:egg", 1], ["minecraft:bowl", 1]]),
        rcp("Curry §8(chicken + sauce + bowl)",      "cp:curry",           [["minecraft:chicken", 1], ["cp:tomato_sauce", 1], ["minecraft:bowl", 1]]),
        rcp("Fried Rice §8(egg + carrot + peas)",    "cp:fried_rice",      [["minecraft:egg", 1], ["minecraft:carrot", 1], ["cp:pea_pod", 1]]),
        rcp("Spaghetti & Meatballs §8(pasta+beef+sauce)","cp:spaghetti_meatballs",[["cp:pasta", 1], ["minecraft:beef", 1], ["cp:tomato_sauce", 1]]),
        rcp("Nachos §8(chips + cheese wedge)",       "cp:nachos",          [["cp:potato_chips", 1], ["cp:cheese_wedge", 1]]),
        rcp("Hot Chocolate §8(cocoa + sugar)",       "cp:hot_chocolate",   [["minecraft:cocoa_beans", 1], ["minecraft:sugar", 1]]),
        rcp("Nether Wart Stew §8(wart+red mush+bowl)","cp:nether_stew",    [["minecraft:nether_wart", 1], ["minecraft:red_mushroom", 1], ["minecraft:bowl", 1]]),
        rcp("Volcanic Curry §8(potato+carrot+magma)","cp:volcanic_curry",  [["minecraft:potato", 1], ["minecraft:carrot", 1], ["minecraft:magma_cream", 1]]),
        rcp("Spider Eye Kebab §8(2 spider eye+stick)","cp:spider_kebab",   [["minecraft:spider_eye", 2], ["minecraft:stick", 1]]),
    ],
    "cp:oven": [
        rcp("Cheeseburger \u00a78(bread+beef+cheese)", "cp:cheeseburger", [["cp:bread_loaf", 1], ["minecraft:beef", 1], ["cp:cheese_slice", 1]]),
        rcp("Hamburger \u00a78(bread+beef+lettuce)", "cp:hamburger", [["cp:bread_loaf", 1], ["minecraft:beef", 1], ["cp:lettuce", 1]]),
        rcp("Sliders \u00a78(bread+beef+onion)", "cp:sliders", [["cp:bread_loaf", 1], ["minecraft:beef", 1], ["cp:onion", 1]], 2),
        rcp("Chicken Drumstick \u00a78(chicken+bbq)", "cp:chicken_drumstick", [["minecraft:chicken", 1], ["cp:bbq_sauce", 1]]),
        rcp("Kebab \u00a78(beef+pepper+onion)", "cp:kebab", [["minecraft:beef", 1], ["cp:bell_pepper", 1], ["cp:onion", 1]]),
        rcp("Taco \u00a78(dough+beef+lettuce)", "cp:taco", [["cp:dough", 1], ["minecraft:beef", 1], ["cp:lettuce", 1]]),
        rcp("Quesadilla \u00a78(dough+cheese+pepper)", "cp:quesadilla", [["cp:dough", 1], ["cp:shredded_cheese", 1], ["cp:bell_pepper", 1]]),
        rcp("Empanada \u00a78(dough+chicken+onion)", "cp:empanada", [["cp:dough", 1], ["minecraft:chicken", 1], ["cp:onion", 1]]),
        rcp("Tome Sandwich \u00a78(2 bread+cheese+beef)", "cp:tome_sandwich", [["cp:bread_loaf", 2], ["cp:cheese_slice", 1], ["minecraft:beef", 1]]),
        rcp("Crimson Pastry \u00a78(dough + crimson fungus + sugar)", "cp:crimson_pastry", [["cp:dough", 1], ["minecraft:crimson_fungus", 1], ["minecraft:sugar", 1]]),
        rcp("Warped Tart \u00a78(dough+warped fungus+sugar)", "cp:warped_tart", [["cp:dough", 1], ["minecraft:warped_fungus", 1], ["minecraft:sugar", 1]]),
        rcp("Golden Apple \u00a78(apple + 2 gold ingots)", "cp:golden_apple", [["cp:apple", 1], ["minecraft:gold_ingot", 2]]),
        rcp("Prismarine Pretzel \u00a78(dough + prismarine shard)", "cp:prismarine_pretzel", [["cp:dough", 1], ["minecraft:prismarine_shard", 1]]),
        rcp("Mushroom Bread \u00a78(dough + mushroom)", "cp:mushroom_bread", [["cp:dough", 1], ["minecraft:brown_mushroom", 1]]),
        rcp("Mycelium Muffin \u00a78(dough+mushroom+sugar)", "cp:mycelium_muffin", [["cp:dough", 1], ["minecraft:red_mushroom", 1], ["minecraft:sugar", 1]]),
        rcp("Dough §8(flour + egg)",                 "cp:dough",           [["cp:flour", 1], ["minecraft:egg", 1]]),
        rcp("Pasta §8(flour + egg)",                 "cp:pasta",           [["cp:flour", 1], ["minecraft:egg", 1]], 2),
        rcp("Bread Loaf §8(dough)",                  "cp:bread_loaf",      [["cp:dough", 1]]),
        rcp("Baguette §8(dough)",                    "cp:baguette",        [["cp:dough", 1]]),
        rcp("Bagel §8(dough)",                       "cp:bagel",           [["cp:dough", 1]]),
        rcp("Pretzel §8(dough)",                     "cp:pretzel",         [["cp:dough", 1]]),
        rcp("Croissant §8(dough + butter)",          "cp:croissant",       [["cp:dough", 1], ["cp:butter", 1]]),
        rcp("Biscuit §8(dough + butter)",            "cp:biscuit",         [["cp:dough", 1], ["cp:butter", 1]]),
        rcp("Muffin §8(dough + sugar + blueberries)","cp:muffin",          [["cp:dough", 1], ["minecraft:sugar", 1], ["cp:blueberries", 1]]),
        rcp("Cinnamon Roll §8(dough + sugar)",       "cp:cinnamon_roll",   [["cp:dough", 1], ["minecraft:sugar", 1]]),
        rcp("Waffle §8(flour + egg + sugar)",        "cp:waffle",          [["cp:flour", 1], ["minecraft:egg", 1], ["minecraft:sugar", 1]]),
        rcp("Pancakes §8(egg + wheat + sugar)",      "cp:pancakes",        [["minecraft:egg", 1], ["minecraft:wheat", 1], ["minecraft:sugar", 1]]),
        rcp("Quiche §8(dough + egg + cheese wedge)", "cp:quiche",          [["cp:dough", 1], ["minecraft:egg", 1], ["cp:cheese_wedge", 1]]),
        rcp("Strawberry Donut §8(dough+sugar+strawberry)","cp:strawberry_donut",[["cp:dough", 1], ["minecraft:sugar", 1], ["cp:strawberry", 1]]),
        rcp("Chocolate Donut §8(dough+sugar+cocoa)", "cp:chocolate_donut", [["cp:dough", 1], ["minecraft:sugar", 1], ["cp:cocoa_powder", 1]]),
        rcp("Whole Pizza §8(dough+sauce+cheese)",    "cp:pizza_whole",     [["cp:dough", 1], ["cp:tomato_sauce", 1], ["cp:cheese_wedge", 1]]),
        rcp("Pizza Slice §8(dough+sauce+cheese slice)","cp:pizza_slice",   [["cp:dough", 1], ["cp:tomato_sauce", 1], ["cp:cheese_slice", 1]], 2),
        rcp("Lasagna §8(pasta + sauce + cheese wedge)", "cp:lasagna",         [["cp:pasta", 1], ["cp:tomato_sauce", 1], ["cp:cheese_wedge", 1]]),
        rcp("Cheesecake §8(cheese wheel+sugar+dough)","cp:cheesecake",     [["cp:cheese_wheel", 1], ["minecraft:sugar", 1], ["cp:dough", 1]]),
        rcp("Cherry Pie §8(cherries+dough+sugar)",   "cp:cherry_pie",      [["cp:cherries", 1], ["cp:dough", 1], ["minecraft:sugar", 1]]),
        rcp("Brownie §8(cocoa + sugar + flour)",     "cp:brownie",         [["cp:cocoa_powder", 1], ["minecraft:sugar", 1], ["cp:flour", 1]]),
        rcp("Macarons §8(sugar + egg + cocoa)",      "cp:macarons",        [["minecraft:sugar", 1], ["minecraft:egg", 1], ["cp:cocoa_powder", 1]]),
        rcp("Flan §8(egg + sugar + milk)",           "cp:flan",            [["minecraft:egg", 1], ["minecraft:sugar", 1], ["minecraft:milk_bucket", 1]]),
        rcp("Gingerbread Man §8(dough+cocoa+sugar)", "cp:gingerbread_man", [["cp:dough", 1], ["cp:cocoa_powder", 1], ["minecraft:sugar", 1]]),
        rcp("S'more §8(cocoa + sugar + bread)",      "cp:smore",           [["cp:cocoa_powder", 1], ["minecraft:sugar", 1], ["cp:bread_loaf", 1]]),
        rcp("Fried Egg §8(egg)",                     "cp:fried_egg",       [["minecraft:egg", 1]]),
        rcp("Aether Fruit Pie §8(apple + wheat + sugar)","cp:aether_pie",  [["cp:apple", 1], ["minecraft:wheat", 1], ["minecraft:sugar", 1]]),
        rcp("Ender Doughnut §8(dough+sugar+ender pearl)","cp:ender_doughnut",[["cp:dough", 1], ["minecraft:sugar", 1], ["minecraft:ender_pearl", 1]]),
        rcp("Obsidian Cake Slice §8(3 wheat+egg+sugar)","cp:obsidian_cake",[["minecraft:wheat", 3], ["minecraft:egg", 1], ["minecraft:sugar", 1]]),
    ],
    "cp:teapot": [
        rcp("Tea \u00a78(sugar)", "cp:tea", [["minecraft:sugar", 1]]),
        rcp("Green Tea §8(sugar)",                   "cp:green_tea",       [["minecraft:sugar", 1]]),
        rcp("Citrus Tea §8(lemon + orange)",         "cp:citrus_tea",      [["cp:lemon", 1], ["cp:orange", 1]]),
        rcp("Berry Tea §8(strawberry + cherries)",   "cp:berry_tea",       [["cp:strawberry", 1], ["cp:cherries", 1]]),
        rcp("Black Tea §8(2 sugar)",                 "cp:black_tea",       [["minecraft:sugar", 2]]),
        rcp("Chai Tea §8(sugar + cocoa)",            "cp:chai_tea",        [["minecraft:sugar", 1], ["minecraft:cocoa_beans", 1]]),
        rcp("Matcha Tea §8(sugar + kelp)",           "cp:matcha_tea",      [["minecraft:sugar", 1], ["minecraft:kelp", 1]]),
        rcp("Mint Tea §8(sugar + fern)",             "cp:mint_tea",        [["minecraft:sugar", 1], ["minecraft:fern", 1]]),
        rcp("Chamomile Tea §8(sugar + dandelion)",   "cp:chamomile_tea",   [["minecraft:sugar", 1], ["minecraft:dandelion", 1]]),
        rcp("Lavender Tea §8(sugar + allium)",       "cp:lavender_tea",    [["minecraft:sugar", 1], ["minecraft:allium", 1]]),
        rcp("Cactus Flower Tea §8(cactus + sugar)",  "cp:cactus_tea",      [["minecraft:cactus", 1], ["minecraft:sugar", 1]]),
        rcp("Hot Chocolate §8(cocoa + sugar)",       "cp:hot_chocolate",   [["minecraft:cocoa_beans", 1], ["minecraft:sugar", 1]]),
    ],
    "cp:fridge": [                           // the free food first, then what the Fridge puts together (a full page of 27 starts with food)
        gv("Tomato",       "cp:tomato"),       gv("Lettuce",      "cp:lettuce"),
        gv("Cucumber",     "cp:cucumber"),     gv("Onion",        "cp:onion"),
        gv("Garlic",       "cp:garlic"),       gv("Corn",         "cp:corn"),
        gv("Pea Pod",      "cp:pea_pod"),      gv("Strawberry",   "cp:strawberry"),
        gv("Banana",       "cp:banana"),       gv("Apple",        "cp:apple"),
        gv("Orange",       "cp:orange"),       gv("Lemon",        "cp:lemon"),
        gv("Cherries",     "cp:cherries"),     gv("Pineapple",    "cp:pineapple"),
        gv("Coconut",      "cp:coconut"),      gv("Blueberries",  "cp:blueberries"),
        gv("Raw Shrimp",   "cp:shrimp"),       gv("Raw Bacon",    "cp:bacon_raw"),
        gv("Watermelon",   "cp:watermelon"),   gv("Moon Cheese",  "cp:moon_cheese"),
        gv("Apricot", "cp:apricot"),   gv("Bilberry", "cp:bilberry"),
        gv("Black Grapes", "cp:black_grapes"),   gv("Blackberry", "cp:blackberry"),
        gv("Blackcurrant", "cp:blackcurrant"),   gv("Breadfruit", "cp:breadfruit"),
        gv("Cranberry", "cp:cranberry"),   gv("Date", "cp:date"),
        gv("Dragon Fruit", "cp:dragon_fruit"),   gv("Durian", "cp:durian"),
        gv("Elderberry", "cp:elderberry"),   gv("Fig", "cp:fig"),
        gv("Golden Raspberry", "cp:golden_raspberry"),   gv("Gooseberry", "cp:gooseberry"),
        gv("Grapefruit", "cp:grapefruit"),   gv("Grapes", "cp:grapes"),
        gv("Guava", "cp:guava"),   gv("Jackfruit", "cp:jackfruit"),
        gv("Kiwi", "cp:kiwi"),   gv("Lime", "cp:lime"),
        gv("Lingonberry", "cp:lingonberry"),   gv("Lychee", "cp:lychee"),
        gv("Mandarin", "cp:mandarin"),   gv("Mango", "cp:mango"),
        gv("Mangosteen", "cp:mangosteen"),   gv("Nectarine", "cp:nectarine"),
        gv("Papaya", "cp:papaya"),   gv("Passion Fruit", "cp:passion_fruit"),
        gv("Peach", "cp:peach"),   gv("Pear", "cp:pear"),
        gv("Persimmon", "cp:persimmon"),   gv("Plum", "cp:plum"),
        gv("Pomegranate", "cp:pomegranate"),   gv("Prickly Pear", "cp:prickly_pear"),
        gv("Quince", "cp:quince"),   gv("Rambutan", "cp:rambutan"),
        gv("Raspberry", "cp:raspberry"),   gv("Red Grapes", "cp:red_grapes"),
        gv("Redcurrant", "cp:redcurrant"),   gv("Rhubarb", "cp:rhubarb"),
        gv("Star Fruit", "cp:star_fruit"),   gv("Artichoke", "cp:artichoke"),
        gv("Asparagus", "cp:asparagus"),   gv("Bell Pepper", "cp:bell_pepper"),
        gv("Bok Choy", "cp:bok_choy"),   gv("Broccoli", "cp:broccoli"),
        gv("Brussels Sprout", "cp:brussels_sprout"),   gv("Cabbage", "cp:cabbage"),
        gv("Carrot", "cp:carrot"),   gv("Cauliflower", "cp:cauliflower"),
        gv("Celery", "cp:celery"),   gv("Eggplant", "cp:eggplant"),
        gv("Edamame", "cp:edamame"),   gv("Fennel", "cp:fennel"),
        gv("Green Beans", "cp:green_beans"),   gv("Kale", "cp:kale"),
        gv("Leek", "cp:leek"),   gv("Okra", "cp:okra"),
        gv("Parsnip", "cp:parsnip"),   gv("Radish", "cp:radish"),
        gv("Red Onion", "cp:red_onion"),   gv("Spinach", "cp:spinach"),
        gv("Sweet Potato", "cp:sweet_potato"),   gv("Turnip", "cp:turnip"),
        gv("Watercress", "cp:watercress"),   gv("Yam", "cp:yam"),
        gv("Zucchini", "cp:zucchini"),   gv("Button Mushroom", "cp:button_mushroom"),
        gv("Chanterelle", "cp:chanterelle"),   gv("Cremini Mushroom", "cp:cremini_mushroom"),
        gv("Enoki", "cp:enoki"),   gv("Morel", "cp:morel"),
        gv("Portobello", "cp:portobello_mushroom"),   gv("Truffle", "cp:truffle"),
        gv("Acorn", "cp:acorn"),   gv("Chestnut", "cp:chestnut"),
        gv("Chia Seeds", "cp:chia_seeds"),   gv("Pine Nuts", "cp:pine_nuts"),
        gv("Pumpkin Seeds", "cp:pumpkin_seeds"),   gv("Sunflower Seeds", "cp:sunflower_seeds"),
        gv("Clam", "cp:clam"),   gv("Crab", "cp:crab"),
        gv("Lobster", "cp:lobster"),   gv("Oyster", "cp:oyster"),
        gv("Salmon", "cp:salmon"),   gv("Scallops", "cp:scallops"),
        gv("Squid", "cp:squid"),   gv("Fresh Egg", "cp:egg"),
        rcp("Strawberry Popsicle \u00a78(strawberry + sugar)", "cp:popsicle_strawberry", [["cp:strawberry", 1], ["minecraft:sugar", 1]]),
        rcp("Slime Jello \u00a78(slime ball + sugar)", "cp:slime_jello", [["minecraft:slime_ball", 1], ["minecraft:sugar", 1]]),
        rcp("Salad §8(lettuce+tomato+cucumber)",     "cp:salad",         [["cp:lettuce", 1], ["cp:tomato", 1], ["cp:cucumber", 1]]),
        rcp("Sandwich §8(bread+cheese slice+lettuce)","cp:sandwich",     [["cp:bread_loaf", 1], ["cp:cheese_slice", 1], ["cp:lettuce", 1]]),
        rcp("Seaweed Salad §8(3 kelp)",              "cp:seaweed_salad", [["minecraft:kelp", 3]]),
        rcp("Sushi §8(salmon + kelp + cucumber)",    "cp:sushi",         [["minecraft:salmon", 1], ["minecraft:kelp", 1], ["cp:cucumber", 1]]),
        rcp("Ice Cream Cone §8(milk + sugar)",       "cp:ice_cream_cone",[["minecraft:milk_bucket", 1], ["minecraft:sugar", 1]]),
        rcp("Popsicle §8(apple juice + sugar)",      "cp:popsicle",      [["cp:apple_juice", 1], ["minecraft:sugar", 1]]),
    ],
    "cp:coffee": [
        rcp("Coffee §8(cocoa beans + sugar)",        "cp:coffee_cup",      [["minecraft:cocoa_beans", 1], ["minecraft:sugar", 1]]),
        rcp("Hot Chocolate §8(cocoa + sugar + milk)","cp:hot_chocolate",   [["minecraft:cocoa_beans", 1], ["minecraft:sugar", 1], ["minecraft:milk_bucket", 1]]),
        rcp("Milkshake §8(milk + sugar)",            "cp:milkshake",       [["minecraft:milk_bucket", 1], ["minecraft:sugar", 1]]),
    ],
    "cp:water_filter": [
        rcp("Filtered Water §8(water bucket)",       "cp:filtered_water_bucket", [["minecraft:water_bucket", 1]]),
    ],
    "cp:vending": [                                                  // the first five = his screen, in its order (UI_SCREENS items / prices)
        rcp("Soda Can §8(5 diamonds)",               "cp:soda_can",        [["minecraft:diamond", 5]]),
        rcp("Bottled Water §8(4 diamonds)",          "cp:bottled_water",   [["minecraft:diamond", 4]]),
        rcp("Chips §8(6 diamonds)",                  "cp:chips",           [["minecraft:diamond", 6]]),
        rcp("Chocolate Bar §8(7 diamonds)",          "cp:chocolate_bar",   [["minecraft:diamond", 7]]),
        rcp("Energy Drink §8(10 diamonds)",          "cp:energy_drink",    [["minecraft:diamond", 10]]),
        rcp("Machete §8(5 emeralds)", "cp:machete", [["minecraft:emerald", 5]]),
        rcp("Cast Iron Teapot §8(3 emeralds)", "cp:teapot_cast_iron", [["minecraft:emerald", 3]]),
        rcp("Ceramic Teapot §8(3 emeralds)", "cp:teapot_ceramic", [["minecraft:emerald", 3]]),
        rcp("Copper Teapot §8(3 emeralds)", "cp:teapot_copper", [["minecraft:emerald", 3]]),
        rcp("Cola §8(1 emerald)",                    "cp:cola",            [["minecraft:emerald", 1]]),
        rcp("Potato Chips §8(1 emerald)",            "cp:potato_chips",    [["minecraft:emerald", 1]]),
        rcp("Candy Cane §8(1 emerald)",              "cp:candy_cane",      [["minecraft:emerald", 1]]),
        rcp("Caviar §8(1 emerald)", "cp:caviar", [["minecraft:emerald", 1]]),
        rcp("Lapis Lollipop §8(1 emerald)",          "cp:lapis_lollipop",  [["minecraft:emerald", 1]]),
        rcp("Coral Fruit Snack §8(1 emerald)",       "cp:coral_snack",     [["minecraft:emerald", 1]]),
        rcp("Axolotl Gummies §8(1 emerald)",         "cp:axolotl_gummy",   [["minecraft:emerald", 1]]),
        rcp("Amethyst Truffle §8(1 emerald)",        "cp:amethyst_truffle",[["minecraft:emerald", 1]]),
        rcp("Dragon Scale Jerky §8(1 emerald)",      "cp:dragon_jerky",    [["minecraft:emerald", 1]]),
        rcp("Neptune's Taco §8(1 emerald)",          "cp:neptunes_taco",   [["minecraft:emerald", 1]]),
        rcp("Rainbow Sushi Roll §8(1 emerald)",      "cp:rainbow_sushi",   [["minecraft:emerald", 1]]),
        rcp("Magma Cream Tart §8(1 emerald)",        "cp:magma_tart",      [["minecraft:emerald", 1]]),
    ],
};
// In-game Recipe Book: lists every recipe grouped by machine.
function showCookbook(player) {
    let body = "§7Tap a machine to cook. Full recipe list:\n";
    for (const mid of Object.keys(MACHINE_META)) {
        const list = RECIPES[mid];
        if (!list || !list.length) continue;
        body += `\n§6§l${MACHINE_META[mid].title}§r\n`;
        for (const o of list) {
            if (o.recipe) {
                const ins = o.recipe.inputs.map(([id, n]) => `${n > 1 ? n + "x " : ""}${pretty(id)}`).join(" + ");
                body += `§f${pretty(o.recipe.out)} §8= §7${ins}\n`;
            } else if (o.give) {
                body += `§f${pretty(o.give)} §8(free)\n`;
            }
        }
    }
    menu(player, "Recipe Book", body, [{ t: "Close" }]);
}

// ================= hot plate grilling (v0.12) =================
// The hot plate is a griddle: hold a raw food and tap it -> it cooks for ~8s (burner glows via Cam's
// _on textures) -> the cooked food pops out on top. Every output below is a vanilla item or a verified
// Cooking Plus item (cp:fried_egg, cp:bacon_cooked). Egg is intentionally NOT grillable (right-click
// throws an egg, which would fight the tap), so eggs still fry via the oven recipe.
const GRILL = {
    "minecraft:beef":     "minecraft:cooked_beef",
    "minecraft:chicken":  "minecraft:cooked_chicken",
    "minecraft:porkchop": "minecraft:cooked_porkchop",
    "minecraft:mutton":   "minecraft:cooked_mutton",
    "minecraft:rabbit":   "minecraft:cooked_rabbit",
    "minecraft:cod":      "minecraft:cooked_cod",
    "minecraft:salmon":   "minecraft:cooked_salmon",
    "cp:salmon":          "minecraft:cooked_salmon",     // the Fridge's Salmon (the recipes take it as salmon too, see TWIN)
    "minecraft:potato":   "minecraft:baked_potato",
    "cp:bacon_raw":       "cp:bacon_cooked",
};
const COOK_MS = 8000;     // 8 seconds — wall-clock (system.currentTick RESETS on world reload, so never use it for deadlines)
function grillKey(dimId, l) { return `${dimId}|${Math.floor(l.x)},${Math.floor(l.y)},${Math.floor(l.z)}`; }
function loadGrills() { try { return JSON.parse(world.getDynamicProperty("cp:grills") || "{}"); } catch (e) { return {}; } }
function saveGrills(g) { try { world.setDynamicProperty("cp:grills", JSON.stringify(g)); } catch (e) {} }
// Read the player's currently-held stack + where it lives, so we can consume exactly one on grill.
function heldStack(player) {
    try {
        const inv = invOf(player); if (!inv) return null;
        const slot = (player.selectedSlotIndex !== undefined ? player.selectedSlotIndex : player.selectedSlot) || 0;
        return { inv, slot, item: inv.getItem(slot) };
    } catch (e) { return null; }
}
// Every second, finish any plates whose timer is up: pop the cooked item out + turn the burner off.
system.runInterval(() => {
    const grills = loadGrills();
    const keys = Object.keys(grills);
    if (!keys.length) return;
    let changed = false;
    for (const key of keys) {
        const g = grills[key];
        if (!g || Date.now() < g.ready) continue;
        const bar = key.indexOf("|");
        const dimId = key.slice(0, bar);
        const parts = key.slice(bar + 1).split(",").map(Number);
        const x = parts[0], y = parts[1], z = parts[2];
        let dim; try { dim = world.getDimension(dimId); } catch (e) { continue; }
        let block; try { block = dim.getBlock({ x, y, z }); } catch (e) { continue; }   // unloaded chunk -> retry later
        if (!block) continue;
        if (block.typeId === "cp:hot_plate") {
            try { dim.spawnItem(new mc.ItemStack(g.out, 1), { x: x + 0.5, y: y + 1.1, z: z + 0.5 }); } catch (e) {}
            try { block.setPermutation(block.permutation.withState("cp:on", false)); } catch (e) {}
        } else if (g.in) {                     // plate removed by non-player means (TNT/command) -> refund raw, don't void it
            try { dim.spawnItem(new mc.ItemStack(g.in, 1), { x: x + 0.5, y: y + 1.1, z: z + 0.5 }); } catch (e) {}
        }
        delete grills[key]; changed = true;    // done (or the plate is gone) -> clear the entry
    }
    if (changed) saveGrills(grills);
}, 20);

// If a hot plate is broken while cooking, give the raw food back instead of voiding it.
// A broken Teapot, Microwave or Water Filter drops what was in it (see spill).
world.afterEvents.playerBreakBlock.subscribe((ev) => {
    try {
        const id = ev.brokenBlockPermutation && ev.brokenBlockPermutation.type.id;
        if (LIVE_MACHINES.has(id) || VENDS.has(id)) { spill(ev.dimension, ev.block.location); return; }
        if (id === "cp:slushy_maker") { slushRunsOut(ev.dimension, ev.block.location, ev.brokenBlockPermutation); return; }
        if (id !== "cp:hot_plate") return;
        const l = ev.block.location, key = grillKey(ev.dimension.id, l);
        const grills = loadGrills(), g = grills[key];
        if (!g) return;
        if (g.in) { try { ev.dimension.spawnItem(new mc.ItemStack(g.in, 1), { x: l.x + 0.5, y: l.y + 0.5, z: l.z + 0.5 }); } catch (e) {} }
        delete grills[key]; saveGrills(grills);
    } catch (e) {}
});
try {                                    // the same for a machine that is blown up
    world.afterEvents.blockExplode.subscribe((ev) => {
        try {
            const id = ev.explodedBlockPermutation.type.id;
            if (LIVE_MACHINES.has(id) || VENDS.has(id)) spill(ev.dimension, ev.block.location);
            else if (id === "cp:slushy_maker") slushRunsOut(ev.dimension, ev.block.location, ev.explodedBlockPermutation);
        } catch (e) {}
    });
} catch (e) {}
// A machine put down is a new machine (as painted). Should its place still hold something from a machine that
// went away unseen a moment ago (a piston, a command - see the sweep above), that drops out first.
world.afterEvents.playerPlaceBlock.subscribe((ev) => {
    try { if (LIVE_MACHINES.has(ev.block.typeId) || VENDS.has(ev.block.typeId)) spill(ev.dimension, ev.block.location); } catch (e) {}
});

// Blocks whose tap belongs to the script: the nine machines, the hot plate, the cocoa pod, the Chocolate
// Fountain, the Air Fryer and the Slushy Maker. (The placeable foods, plates, mugs, the log, the Knife Block and the other decoration blocks stay
// ordinary blocks.)
const TAP_BLOCKS = new Set(["cp:blender", "cp:toaster", "cp:microwave", "cp:oven", "cp:teapot",
    "cp:fridge", "cp:coffee", "cp:water_filter", "cp:vending", "cp:hot_plate", "cp:cocoa_pod_block",
    "cp:chocolate_fountain", "cp:air_fryer", "cp:slushy_maker", ...VENDS]);   // (the Slushy Maker has its own rules, see tapSlushy)
// Chocolate Fountain (v0.20.4, Cam's model and pictures): a tap switches it on - the chocolate flows (the
// block's "on" look is his model with the 8 moving pictures). While it runs, a tap with one of these in the
// hand dips one of them; a tap with an empty hand or with Liquid Chocolate switches it off again (the note in
// his zip: "Use an empty hand to toggle ... Liquid chocolate also toggles"); a tap with anything else does
// nothing - so the dipped food that is in the hand after the last one of a stack does not switch it off.
const DIPS = {
    "cp:strawberry":    "cp:chocolate_dipped_strawberry",
    "cp:marshmallow":   "cp:chocolate_dipped_marshmallow",
    "minecraft:apple":  "cp:chocolate_dipped_apple",
    "cp:apple":         "cp:chocolate_dipped_apple",       // the Fridge's Apple
    "minecraft:cookie": "cp:chocolate_dipped_cookie",
};
function flipOn(block) {                 // the "cp:on" look of a block, switched over
    block.setPermutation(block.permutation.withState("cp:on", block.permutation.getState("cp:on") !== true));
}

// ---- Slushy Maker (v0.20.5, the way Cam described it) ----
// cp:on = power, cp:red / cp:blue = cups of slush left in each tank (0..4).
//   empty hand:         switches it on / off (no mixture needed for that)
//   Slushy Mixture:     fills BOTH tanks to the top and is used up (nothing happens when both are full)
//   Empty Slushy Cup:   if it is on, fills the cup from the tank that was tapped; that tank goes down by one
//   anything else:      nothing
// Switched off, the slush stands still.
const SLUSH_FULL = 4;
const LEFT_OF = { south: [1, 0, "East", "West"], north: [-1, 0, "West", "East"], east: [0, -1, "North", "South"], west: [0, 1, "South", "North"] };
// "minecraft:cardinal_direction" = the way the player looked who put it down -> the way to the red tank (his left): x, z, that side, the other side
function tapsRedTank(block, face, at) {
    const l = LEFT_OF[block.permutation.getState("minecraft:cardinal_direction")] || LEFT_OF.south;
    if (String(face) === l[2]) return true;
    if (String(face) === l[3]) return false;
    return (at.x - 0.5) * l[0] + (at.z - 0.5) * l[1] > 0;
}
function takeOne(player, h) {            // one of the held stack is used up (not in Creative)
    if (String(player.getGameMode()).toLowerCase() === "creative") return;
    if (h.item.amount > 1) { h.item.amount -= 1; h.inv.setItem(h.slot, h.item); } else h.inv.setItem(h.slot);
}
function tapSlushy(block, player, red) {
    const h = heldStack(player), id = h && h.item ? h.item.typeId : undefined, p = block.permutation;
    const say = (text) => { try { player.onScreenDisplay.setActionBar(text); } catch (e) {} };
    if (!id) { flipOn(block); return; }
    if (id === "cp:slushy_mixture") {
        if (p.getState("cp:red") === SLUSH_FULL && p.getState("cp:blue") === SLUSH_FULL) { say("Both tanks are full"); return; }
        block.setPermutation(p.withState("cp:red", SLUSH_FULL).withState("cp:blue", SLUSH_FULL));
        takeOne(player, h);
        return;
    }
    if (id !== "cp:empty_slushy_cup") return;
    if (p.getState("cp:on") !== true) { say("Turn it on first (empty hand)"); return; }
    const key = red ? "cp:red" : "cp:blue", left = p.getState(key);
    if (!(left > 0)) { say(`No ${red ? "red" : "blue"} slush left - tap with Slushy Mixture`); return; }
    block.setPermutation(p.withState(key, left - 1));
    takeOne(player, h);
    giveItem(player, red ? "cp:red_slushy" : "cp:blue_slushy", 1);
}

// A broken Slushy Maker with slush in it: a little red and blue runs out over the floor, gets thin and is gone after
// a few seconds. The puddles are blocks ("cp:slush_spill"), so their places are written into the world: after the
// world was closed or the place unloaded in between, they are taken away as soon as they are loaded again.
const SPILL_KEY = "cp:spills", SPILL_MAX = 120, SPILL_TICKS = 100;
let spills = null;                       // place key -> tick at which the puddle starts to go (0 = at once)
function spillMap() {
    if (!spills) {
        const m = new Map(); let raw;
        try { raw = world.getDynamicProperty(SPILL_KEY); } catch (e) { return m; }
        try { if (typeof raw === "string") for (const k of JSON.parse(raw)) if (typeof k === "string") m.set(k, 0); } catch (e) {}
        spills = m;
    }
    return spills;
}
function saveSpills() { try { world.setDynamicProperty(SPILL_KEY, spills.size ? JSON.stringify([...spills.keys()]) : undefined); } catch (e) {} }
function slushRunsOut(dim, loc, perm) {
    const amount = { red: perm.getState("cp:red") || 0, blue: perm.getState("cp:blue") || 0 };
    if (!amount.red && !amount.blue) return;
    const l = LEFT_OF[perm.getState("minecraft:cardinal_direction")] || LEFT_OF.south, dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    // where slush coming to x, y, z comes to rest: straight down to the floor, at most 4 blocks. undefined: no room there
    const rest = (x, y, z) => {
        let b = dim.getBlock({ x, y, z });
        if (!b || !b.isAir) return undefined;
        for (let i = 0; i < 4; i++) {
            const d = dim.getBlock({ x, y: y - 1, z });
            if (!d) return undefined;
            if (!d.isAir) return d.isLiquid || d.typeId === "cp:slush_spill" ? undefined : b;   // (not onto water or lava, not onto another puddle)
            b = d; y--;
        }
        return undefined;
    };
    const flow = {};                     // flavour -> the places its slush can start from (its own side first, then where the machine stood)
    for (const f of ["red", "blue"]) { const s = f === "red" ? 1 : -1; flow[f] = [[loc.x + l[0] * s, loc.y, loc.z + l[1] * s], [loc.x, loc.y, loc.z]]; }
    const step = (n) => {
        let more = false;
        for (const f of n % 2 ? ["blue", "red"] : ["red", "blue"]) {
            try {
                while (amount[f] > 0 && flow[f].length) {
                    const [x, y, z] = flow[f].shift(), b = rest(x, y, z);
                    if (!b || spillMap().size >= SPILL_MAX) continue;
                    b.setPermutation(mc.BlockPermutation.resolve("cp:slush_spill", { "cp:flavor": f, "cp:height": n < 1 ? 3 : n < 3 ? 2 : 1 }));
                    const at = b.location;
                    spillMap().set(locKey(b), system.currentTick + SPILL_TICKS); saveSpills();
                    for (const [dx, dz] of dirs) flow[f].push([at.x + dx, at.y, at.z + dz]);
                    amount[f]--;
                    break;
                }
            } catch (e) { amount[f] = 0; }
            if (amount[f] > 0 && flow[f].length) more = true;
        }
        if (more) system.runTimeout(() => step(n + 1), 5);           // it spreads block by block, as water does
    };
    step(0);
}
system.runInterval(() => {
    const m = spillMap();
    if (!m.size) return;
    let changed = false;
    for (const [k, at] of [...m]) {
        if (system.currentTick < at) continue;
        const w = /^(.+)\|(-?\d+),(-?\d+),(-?\d+)$/.exec(k);
        try {
            const b = w ? world.getDimension(w[1]).getBlock({ x: +w[2], y: +w[3], z: +w[4] }) : null;
            if (w && !b) continue;                                   // not loaded now: look again later
            if (b && b.typeId === "cp:slush_spill") {
                const h = b.permutation.getState("cp:height");
                if (at > 0 && h > 1) { b.setPermutation(b.permutation.withState("cp:height", h - 1)); continue; }   // thinner with every look
                b.setType("minecraft:air");
            }
        } catch (e) { continue; }
        m.delete(k); changed = true;
    }
    if (changed) saveSpills();
}, 10);

const machineTap = new Map();            // player id -> tick of the last tap a machine took from that player
// After a button press in a machine menu the player is back in the world for a moment, until the next screen
// is there. In Creative a fast second click in that moment would break the machine: not for half a second.
const PRESS_GUARD_TICKS = 10;
world.beforeEvents.playerBreakBlock.subscribe((ev) => {
    try {
        const t = lastPress.get(ev.player.id);
        if (t !== undefined && Math.abs(system.currentTick - t) <= PRESS_GUARD_TICKS && TAP_BLOCKS.has(ev.block.typeId)) ev.cancel = true;
    } catch (e) {}
});

// ---- plates, bowls, mugs, glasses (v0.20.5, Cam: "you have to put a plate down or whatever you put that on or in") ----
// A placeable food goes on (or in) its dish: tap the empty dish with the food in the hand and the dish turns into the
// food's block, which shows both. On the bare ground it cannot be put (bottles and jars can). A drink or a runny dish on
// a PLATE spills over it; a tap with an empty hand picks that plate up, and drinking it brings the plate to the mouth.
const DISHES = new Set(Object.values(WARE));
const DISH_NAME = { "cp:plate": "plate", "cp:bowl": "bowl", "cp:mug": "mug", "cp:drinking_glass": "drinking glass", "cp:serving_tray": "serving tray" };
const EMPTIED = { "minecraft:milk_bucket": "minecraft:bucket", "minecraft:water_bucket": "minecraft:bucket" };
// blocks of the game that do something when they are tapped: a tap on one with food in the hand still does that
const OPENS = /chest|barrel|shulker|furnace|smoker|table|anvil|door|gate|button|lever|crafter|dispenser|dropper|hopper|bed$|stonecutter|loom|grindstone|brewing|beacon|lectern|jukebox|noteblock|comparator|repeater|cauldron|composter|campfire|sign|frame|bell|flower_pot|shelf|cake|respawn_anchor|daylight|command_block/;
function hint(player, text) { try { player.onScreenDisplay.setActionBar(text); } catch (e) {} }
function dishHint(player, food) { const d = DISH_NAME[WARE[food]]; hint(player, `Put a ${d} down first, then put it ${d === "plate" || d === "serving tray" ? "on" : "in"} there`); }
function plateTap(ev, block, player, tid, sneaking) {                // true: this tap is dealt with
    const id = ev.itemStack ? ev.itemStack.typeId : undefined;
    const food = id ? TWINS[id] || (id.startsWith("cp:placed_") ? id : undefined) : undefined, dish = food ? WARE[food] : undefined;
    let job;
    if (!sneaking && DISHES.has(tid) && id) {
        if (dish === tid) job = () => serve(block, player, tid, id, food);
        else if (tid === "cp:plate" && SPILL[id]) job = () => spillOnPlate(block, player, id);
        else if (dish) job = () => dishHint(player, food);
    } else if (!sneaking && !id && tid.startsWith("cp:spilled_plate_")) job = () => pickUpPlate(block, player, tid);
    if (!job && dish && food === id && (sneaking || (!TAP_BLOCKS.has(tid) && !(tid.startsWith("minecraft:") && OPENS.test(tid))))) job = () => dishHint(player, food);
    if (!job) return false;
    ev.cancel = true;
    try { machineTap.set(player.id, system.currentTick); } catch (e) {}    // the food must not be eaten by the same tap
    if (ev.isFirstEvent !== false) system.run(() => { try { if (alive(player) && alive(block) && block.typeId === tid) job(); } catch (e) {} });
    return true;
}
function facingOf(player) {              // the way the player looks, as the game writes it down for a block that is put there
    const y = ((player.getRotation().y % 360) + 360) % 360;
    return y < 45 || y >= 315 ? "south" : y < 135 ? "west" : y < 225 ? "north" : "east";
}
function serve(block, player, tid, id, food) {
    const h = heldStack(player);
    if (!h || !h.item || h.item.typeId !== id) return;
    block.setPermutation(mc.BlockPermutation.resolve(food, { "minecraft:cardinal_direction": facingOf(player), "cp:dish": food === id ? 1 : 2 }));
    takeOne(player, h);
}
function spillOnPlate(block, player, id) {
    const h = heldStack(player);
    if (!h || !h.item || h.item.typeId !== id) return;
    let empty = EMPTIED[id];
    try { const f = h.item.getComponent("minecraft:food"); if (f && f.usingConvertsTo) empty = f.usingConvertsTo; } catch (e) {}
    block.setPermutation(mc.BlockPermutation.resolve("cp:spilled_plate_" + SPILL[id], { "minecraft:cardinal_direction": facingOf(player) }));
    const creative = String(player.getGameMode()).toLowerCase() === "creative";
    takeOne(player, h);
    if (empty && !creative) giveItem(player, typeof empty === "string" ? empty : empty.id || empty.typeId, 1);
}
function pickUpPlate(block, player, tid) {
    const h = heldStack(player);
    if (!h || h.item) return;
    block.setType("minecraft:air");
    h.inv.setItem(h.slot, new mc.ItemStack(tid, 1));                 // (the item has the block's name)
    hint(player, "Hold use to drink it off the plate");
}
// The net under it: a food that got onto the ground another way (the tap went to a block that opens something) goes back.
world.afterEvents.playerPlaceBlock.subscribe((ev) => {
    try {
        const id = ev.block.typeId;
        if (!WARE[id]) return;
        ev.block.setType("minecraft:air");
        if (String(ev.player.getGameMode()).toLowerCase() !== "creative") giveItem(ev.player, id, 1);
        dishHint(ev.player, id);
    } catch (e) {}
});

// The BEFORE event is the one the game sends for EVERY tap on a block. The "after" event only comes when the
// tap did something by itself (a block was placed, a bucket poured), so with it a tap with an empty hand or
// with food was never seen and the machines only opened together with a stray block. Checked on a real
// 1.26.71 server (v0.20). Cancelling the tap keeps the held block / bucket from being used on the machine.
// The world cannot be changed inside a before-event, so the real work runs a moment later in tapMachine().
world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
    const block = ev.block, player = ev.player;
    if (!block || !player) return;
    let tid, sneaking = false;
    try { tid = block.typeId; sneaking = player.isSneaking === true; } catch (e) { return; }
    if (!ev.cancel && plateTap(ev, block, player, tid, sneaking)) return;
    if (!TAP_BLOCKS.has(tid)) return;
    if (ev.cancel) return;                   // another add-on (land protection) already refused this tap: the machine stays shut
    if (sneaking && ev.itemStack) return;    // sneak + something in the hand: build against the machine like any other block
    ev.cancel = true;                        // on every event, also while the button is held
    try { machineTap.set(player.id, system.currentTick); } catch (e) {}   // the held item must not be used by this tap (see the itemUse guard)
    if (ev.isFirstEvent === false) return;   // button still held: one press counts once
    let red = false;
    try { if (tid === "cp:slushy_maker") red = tapsRedTank(block, ev.blockFace, ev.faceLocation); } catch (e) {}
    system.run(() => tapMachine(block, player, tid, sneaking, red));
});
function tapMachine(block, player, tid, sneaking, red) {
    if (!alive(player) || !alive(block)) return;                       // the player left / the chunk unloaded in the meantime
    try { if (block.typeId !== tid) return; } catch (e) { return; }    // the block was swapped in the meantime
    const dk = `${player.id}:${block.typeId}:${locKey(block)}`;
    const now = Date.now(), last = lastTap.get(dk) || 0;
    if (now >= last && now - last < 300) return;   // collapse the 3-7 fires of one click (a clock set back must not lock the block)
    lastTap.set(dk, now);
    if (lastTap.size > 200) for (const [key, at] of lastTap) if (!(now >= at && now - at < 300)) lastTap.delete(key);   // (old entries are of no use: the map must not grow for ever)
    if (block.typeId === "cp:hot_plate") {   // griddle: tap with raw food -> cook it; tap empty-handed -> toggle glow
        system.run(() => { try {
            const key = grillKey(block.dimension.id, block.location);
            const grills = loadGrills();
            if (grills[key]) { player.sendMessage("§7The hot plate is already cooking something…"); return; }
            const h = heldStack(player);
            const raw = h && h.item && GRILL[h.item.typeId];
            if (raw) {
                const inId = h.item.typeId;                          // remember the raw input (for break-refund)
                block.setPermutation(block.permutation.withState("cp:on", true));   // state write FIRST (the step most likely to throw)
                grills[key] = { out: raw, in: inId, ready: Date.now() + COOK_MS };  // record the cook
                saveGrills(grills);
                let creative = false; try { creative = String(player.getGameMode()).toLowerCase() === "creative"; } catch (e) {}
                if (!creative) {                                     // consume one raw food LAST, so nothing is lost if a step above throws
                    const it = h.item;
                    if (it.amount > 1) { it.amount -= 1; h.inv.setItem(h.slot, it); }
                    else h.inv.setItem(h.slot);
                }
                player.sendMessage(`§eCooking §f${pretty(inId)}§e…`);
            } else {                                                 // nothing grillable in hand -> just flip the burner
                const on = block.permutation.getState("cp:on") === true;
                block.setPermutation(block.permutation.withState("cp:on", !on));
            }
        } catch (e) {} });
        return;
    }
    if (block.typeId === "cp:cocoa_pod_block") {   // harvest: bare hand -> whole pod; machete -> cut pod (sliced open)
        const h = heldStack(player);
        const machete = !!(h && h.item && h.item.typeId === "cp:machete");
        system.run(() => { try {
            const loc = { x: block.location.x + 0.5, y: block.location.y + 1.1, z: block.location.z + 0.5 };  // pop out the top, not inside the block
            const drop = machete ? "cp:cocoa_pod_cut" : "cp:cocoa_pod";
            block.dimension.spawnItem(new mc.ItemStack(drop, 1), loc);
            if (machete) { try { block.dimension.playSound("cp.knife_cut", block.location); } catch (e) {} }   // Cam's sound (one of his six chops)
        } catch (e) {} });
        return;
    }
    if (tid === "cp:chocolate_fountain") {
        try {
            const h = heldStack(player), it = h && h.item, out = it ? DIPS[it.typeId] : undefined;
            if (block.permutation.getState("cp:on") !== true) flipOn(block);          // off: any tap switches it on
            else if (out) {
                new mc.ItemStack(out, 1);                            // (the dipped food can be made: asked BEFORE anything is taken)
                let creative = false; try { creative = String(player.getGameMode()).toLowerCase() === "creative"; } catch (e) {}
                if (!creative) {                                     // one of the stack goes into the chocolate
                    if (it.amount > 1) { it.amount -= 1; h.inv.setItem(h.slot, it); }
                    else h.inv.setItem(h.slot);
                }
                giveItem(player, out, 1);
            } else if (!it || it.typeId === "cp:liquid_chocolate") flipOn(block);     // running: an empty hand (or Liquid Chocolate) switches it off
        } catch (e) {}
        return;
    }
    if (tid === "cp:slushy_maker") { try { tapSlushy(block, player, red); } catch (e) {} return; }
    if (tid === "cp:air_fryer") {        // his two fronts (idle / active): a tap switches between them
        try { flipOn(block); } catch (e) {}
        return;
    }
    const meta = MACHINE_META[VENDS.has(tid) ? "cp:vending" : tid];
    if (!meta) return;
    if (meta.anim) animate(block, meta.anim, meta.swing);
    openMachine(player, tid, sneaking, block);   // sneak + empty hand: the plain list instead of the painted screen
}

// ================= food powers + combo meals (v0.5) =================
// Eating a Cooking Plus food can grant a themed effect: [effectId, durationTicks, amplifier]
const FOOD_FX = {
    // --- drinks: energy / refreshment ---
    "cp:coffee_cup":    [["speed", 600, 0], ["haste", 600, 1]],
    "cp:tea":           [["regeneration", 120, 0]],
    "cp:green_tea":     [["regeneration", 120, 0]],
    "cp:black_tea":     [["speed", 300, 0]],
    "cp:matcha_tea":    [["haste", 400, 0], ["regeneration", 100, 0]],
    "cp:chai_tea":      [["fire_resistance", 200, 0]],
    "cp:mint_tea":      [["speed", 300, 0]],
    "cp:chamomile_tea": [["regeneration", 160, 0]],
    "cp:lavender_tea":  [["regeneration", 160, 0], ["slow_falling", 200, 0]],
    "cp:citrus_tea":    [["regeneration", 120, 0]],
    "cp:berry_tea":     [["regeneration", 120, 0]],
    "cp:cactus_tea":    [["regeneration", 100, 0]],
    "cp:milkshake":     [["saturation", 100, 0], ["speed", 200, 0]],
    "cp:smoothie":      [["saturation", 120, 0], ["speed", 200, 0]],
    "cp:lemonade":      [["speed", 300, 0]],
    "cp:apple_juice":   [["regeneration", 100, 0]],
    "cp:fruit_punch":   [["speed", 200, 0]],
    "cp:cola":          [["speed", 300, 0]],
    "cp:limeade":       [["speed", 200, 0]],
    "cp:soda_can":      [["speed", 300, 0]],
    "cp:energy_drink":  [["speed", 600, 1], ["haste", 600, 0]],
    "cp:hot_chocolate": [["regeneration", 140, 0], ["fire_resistance", 300, 0]],
    "cp:filtered_water_bucket": [["regeneration", 100, 0]],        // as in Cam's own Water Filter add-on: Regeneration for 5 seconds
    // --- hot comfort dishes: healing ---
    "cp:tomato_soup":          [["regeneration", 160, 0]],
    "cp:chicken_noodle_soup":  [["regeneration", 200, 0], ["saturation", 60, 0]],
    "cp:beef_stew":            [["regeneration", 160, 0], ["saturation", 80, 0]],
    "cp:ramen":                [["regeneration", 160, 0], ["saturation", 60, 0]],
    "cp:mac_and_cheese":       [["saturation", 80, 0]],
    "cp:bamboo_ramen":         [["regeneration", 160, 0], ["saturation", 100, 0]],
    "cp:bone_broth":           [["regeneration", 160, 0]],
    // --- spicy: fire / strength ---
    "cp:chili":          [["fire_resistance", 300, 0], ["strength", 150, 0]],
    "cp:curry":          [["fire_resistance", 300, 0], ["strength", 150, 0]],
    "cp:volcanic_curry": [["fire_resistance", 300, 0]],
    "cp:nether_stew":    [["fire_resistance", 300, 0], ["regeneration", 100, 0]],
    "cp:dragon_jerky":   [["fire_resistance", 600, 0], ["strength", 200, 0]],
    "cp:magma_tart":     [["fire_resistance", 400, 0]],
    // --- seafood: water breathing ---
    "cp:cooked_shrimp":  [["water_breathing", 300, 0]],
    "cp:fried_fish":     [["water_breathing", 300, 0]],
    "cp:sushi":          [["water_breathing", 400, 0]],
    "cp:seaweed_salad":  [["water_breathing", 300, 0]],
    "cp:paella":         [["water_breathing", 300, 0], ["saturation", 60, 0]],
    "cp:caviar":         [["water_breathing", 400, 0]],
    "cp:lobster":        [["water_breathing", 200, 0]],
    "cp:crab":           [["water_breathing", 200, 0]],
    "cp:oyster":         [["water_breathing", 200, 0]],
    "cp:clam":           [["water_breathing", 200, 0]],
    "cp:squid":          [["water_breathing", 200, 0]],
    "cp:salmon":         [["water_breathing", 300, 0]],
    "cp:scallops":       [["water_breathing", 200, 0]],
    "cp:seafood_boil":   [["water_breathing", 400, 0]],
    "cp:squid_noodles":  [["water_breathing", 300, 0], ["night_vision", 400, 0]],
    "cp:sea_pickle_pasta":[["water_breathing", 300, 0]],
    "cp:turtle_omelet":  [["water_breathing", 400, 0]],
    "cp:rainbow_sushi":  [["water_breathing", 400, 0], ["night_vision", 400, 0]],
    "cp:neptunes_taco":  [["water_breathing", 400, 0]],
    // --- hearty meat: strength ---
    "cp:cheeseburger":       [["strength", 160, 0], ["saturation", 60, 0]],
    "cp:hamburger":          [["strength", 160, 0]],
    "cp:hot_dog":            [["strength", 120, 0]],
    "cp:sliders":            [["strength", 120, 0]],
    "cp:corn_dog":           [["strength", 120, 0]],
    "cp:chicken_nuggets":    [["strength", 120, 0]],
    "cp:chicken_drumstick":  [["strength", 140, 0]],
    "cp:kebab":              [["strength", 160, 0]],
    "cp:spaghetti_meatballs":[["strength", 140, 0], ["saturation", 60, 0]],
    "cp:spider_kebab":       [["strength", 200, 0]],
    "cp:bacon_cooked":       [["strength", 120, 0]],
    // --- veggies: special ---
    "cp:carrot":        [["night_vision", 300, 0]],
    "cp:golden_apple":  [["absorption", 2400, 0], ["regeneration", 100, 1]],
    "cp:orange":        [["regeneration", 100, 0]],
    "cp:salad":         [["regeneration", 120, 0]],
    // --- desserts: sugar rush ---
    "cp:cherry_pie":      [["speed", 200, 0]],
    "cp:cheesecake":      [["speed", 200, 0], ["saturation", 40, 0]],
    "cp:brownie":         [["haste", 300, 0]],
    "cp:macarons":        [["speed", 160, 0]],
    "cp:flan":            [["regeneration", 100, 0]],
    "cp:ice_cream_cone":  [["speed", 160, 0]],
    "cp:cinnamon_roll":   [["speed", 200, 0]],
    "cp:strawberry_donut":[["speed", 200, 0]],
    "cp:chocolate_donut": [["haste", 240, 0]],
    "cp:waffle":          [["speed", 160, 0]],
    "cp:pancakes":        [["speed", 200, 0]],
    "cp:smore":           [["speed", 160, 0]],
    "cp:gingerbread_man": [["speed", 200, 0]],
    "cp:popsicle":        [["speed", 160, 0]],
    "cp:popsicle_strawberry":[["speed", 160, 0]],
    "cp:honey":           [["regeneration", 100, 0]],
    "cp:ender_doughnut":  [["speed", 300, 0]],
    // --- jello / cheese: jump ---
    "cp:slime_jello":   [["jump_boost", 300, 0]],
    "cp:moon_cheese":   [["jump_boost", 200, 0]],
    // --- misc fantasy ---
    "cp:stardust_shake":  [["speed", 300, 0], ["night_vision", 600, 0]],
    "cp:pumpkin_shake":   [["speed", 200, 0]],
    "cp:amethyst_truffle":[["regeneration", 140, 0]],
    "cp:voidberry_jam":   [["regeneration", 120, 0]],
    "cp:axolotl_gummy":   [["regeneration", 80, 0]],
    "cp:aether_pie":      [["absorption", 600, 0]],
    "cp:obsidian_cake":   [["resistance", 300, 0]],
};
// Combo meals: eat 5 DIFFERENT Cooking Plus foods within 2 minutes for a bonus.
const recentEats = new Map();   // playerId -> [{id, t}]
function checkCombo(player, id) {
    const now = Date.now();
    let arr = (recentEats.get(player.id) || []).filter((e) => now - e.t < 120000);
    const existing = arr.find((e) => e.id === id);
    if (existing) existing.t = now;                  // refresh window on re-eat so a long combo doesn't expire
    else arr.push({ id, t: now });
    const distinct = new Set(arr.map((e) => e.id)).size;
    if (distinct >= 5) {
        try {
            player.addEffect("saturation", 100, { amplifier: 1 });
            player.addEffect("regeneration", 200, { amplifier: 1 });
            player.addEffect("absorption", 1200, { amplifier: 0 });
            player.playSound("random.levelup");
        } catch (e) {}
        player.sendMessage("§6§lFull Course Meal!§r §7You ate 5 different dishes — bonus hearts!");
        arr = [];                                    // consume the combo so it can't re-fire on the next bite
    }
    recentEats.set(player.id, arr);
}
// Bite-states: eating a food stage leaves the next stage (the held 3D model changes because it's now a new item).
const BITE_CHAIN = { "cp:apple": "cp:apple_bitten", "cp:apple_bitten": "cp:apple_core" };
const BITE_DISH = { "cp:apple_bitten": "cp:apple", "cp:apple_core": "cp:apple" };   // the three bites of one apple are one dish
world.afterEvents.itemCompleteUse.subscribe((ev) => {
    const stack = ev.itemStack, player = ev.source;
    if (!stack || !player || !stack.typeId || !stack.typeId.startsWith("cp:")) return;
    const fx = FOOD_FX[stack.typeId];
    if (fx) {
        for (const [id, dur, amp] of fx) {
            try { player.addEffect(id, dur, { amplifier: amp, showParticles: true }); } catch (e) {}
        }
    }
    try { checkCombo(player, BITE_DISH[stack.typeId] || stack.typeId); } catch (e) {}
    // Creative: the dish is not used up, but the game still hands out the empty bowl of a soup (using_converts_to;
    // it does not do that for its own stews). Take that extra bowl back - a PLAIN one only: a renamed bowl is
    // the player's own, never the one the game just added (v0.20.1 took the first bowl it found, renamed or not).
    try { const _f = stack.getComponent("minecraft:food"); if (_f && _f.usingConvertsTo && String(player.getGameMode()).toLowerCase() === "creative") {
        const _c = invOf(player), _plain = new mc.ItemStack(_f.usingConvertsTo, 1);
        for (let i = 0; i < _c.size; i++) {
            const it = _c.getItem(i);
            if (!it || !it.isStackableWith(_plain)) continue;
            if (it.amount > 1) { it.amount -= 1; _c.setItem(i, it); } else _c.setItem(i);
            break;
        }
    } } catch (e) {}
    const _next = BITE_CHAIN[stack.typeId];                         // leave the next bite stage
    if (_next) { try {
        const _inv = invOf(player), _slot = player.selectedSlotIndex;
        if (String(player.getGameMode()).toLowerCase() === "creative") { /* nothing was used up: hand out nothing */ }
        else if (_inv && _slot !== undefined && !_inv.getItem(_slot)) _inv.setItem(_slot, new mc.ItemStack(_next, 1));   // last one eaten: the next stage stays in the hand
        else giveItem(player, _next, 1);
    } catch (e) {} }
});

// ---- a tap that a machine took must not ALSO use the thing in the hand ----
// Cancelling the tap on the block (above) does not stop the game from then USING the held item: for a block
// with nothing built in, a real player's tap is followed by "use item". Food would be eaten, an egg or a
// snowball thrown, milk drunk - while the menu opens. itemUse is a separate before-event. It is cancelled
//   1. for a few ticks after a machine took a tap from that player (machineTap, set in the tap handler), and
//   2. while the crosshair is on a machine and the player is not sneaking (covers a "use" that arrives before
//      the tap). A mob or a player standing in front of the machine takes the click, so nothing is blocked then.
// Sneaking with something in the hand keeps a machine an ordinary block: no tap is taken, nothing is blocked.
// (Up to v0.20 only food was guarded, so tapping the oven with eggs in the hand threw an egg.)
const USE_BLOCK_TICKS = 4;
function aimsAtMachine(p) {
    const hit = p.getBlockFromViewDirection({ maxDistance: 6, includePassableBlocks: true });   // grass, flowers and torches count; water does not
    if (!hit || !hit.block || !TAP_BLOCKS.has(hit.block.typeId)) return false;
    try {                                // something alive in front of the machine? then the click is not the machine's
        const eye = p.getHeadLocation(), b = hit.block.location, f = hit.faceLocation || { x: 0.5, y: 0.5, z: 0.5 }, face = String(hit.face);
        // faceLocation is only the part after the decimal point of the hit position: on the east / top / south face of
        // a full block it reads 0 where the hit is 1 block further along (seen on a real 1.26.71 server)
        const hx = b.x + (face === "East" && f.x < 1e-4 ? 1 : f.x), hy = b.y + (face === "Up" && f.y < 1e-4 ? 1 : f.y), hz = b.z + (face === "South" && f.z < 1e-4 ? 1 : f.z);
        const dist = Math.hypot(hx - eye.x, hy - eye.y, hz - eye.z);
        // the game cuts maxDistance down to a whole number (1.99 acts as 1), so round up; the ray stops at the machine anyway
        for (const h of p.getEntitiesFromViewDirection({ maxDistance: Math.ceil(dist) })) {
            let living = false;
            try { living = !!(h && h.entity && h.entity.getComponent("minecraft:health")); } catch (e) {}
            if (living) return false;    // (dropped items, XP orbs and arrows have no health: they do not count)
        }
    } catch (e) {}
    return true;
}
world.beforeEvents.itemUse.subscribe((ev) => {
    const p = ev.source;
    try {
        if (!p || p.typeId !== "minecraft:player") return;
        const t = machineTap.get(p.id);
        if (t !== undefined && Math.abs(system.currentTick - t) <= USE_BLOCK_TICKS) { ev.cancel = true; return; }
        if (p.isSneaking === true) return;               // sneaking: the machine counts as a normal block (same rule as the tap)
        if (aimsAtMachine(p)) ev.cancel = true;
    } catch (e) {}
});
world.afterEvents.playerLeave.subscribe((ev) => {
    try { machineTap.delete(ev.playerId); lastPress.delete(ev.playerId); uiWorks.delete(ev.playerId); uiHinted.delete(ev.playerId); } catch (e) {}
    try { for (const k of [...uiSel.keys()]) if (k.startsWith(ev.playerId + "|")) uiSel.delete(k); } catch (e) {}
});

console.log("[CookingPlus] loaded");
