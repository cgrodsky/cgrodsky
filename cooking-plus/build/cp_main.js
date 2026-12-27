import { world, system } from "@minecraft/server";
import * as mc from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

// Step a block's cp:anim state through 0..4 repeatedly to play the animation.
const animating = new Set();        // location keys with a chain in progress (don't stack)
function locKey(block) { const l = block.location; return `${l.x},${l.y},${l.z}`; }

function animate(block, cycles) {
    const k = locKey(block);
    if (animating.has(k)) return;   // a chain is already running on this block
    animating.add(k);
    const dim = block.dimension, loc = { x: block.location.x, y: block.location.y, z: block.location.z };
    const total = (cycles || 4) * 5;
    let step = 0;
    function stop() {
        animating.delete(k);
        try { const b = dim.getBlock(loc); if (b && b.typeId && b.typeId.startsWith("cp:")) b.setPermutation(b.permutation.withState("cp:anim", 0)); } catch (e) {}
    }
    function tick() {
        let b; try { b = dim.getBlock(loc); } catch (e) { animating.delete(k); return; }
        if (!b || !b.typeId || !b.typeId.startsWith("cp:")) { animating.delete(k); return; }
        try { b.setPermutation(b.permutation.withState("cp:anim", step % 5)); } catch (e) {}
        step++;
        if (step < total) system.runTimeout(tick, 3); else stop();
    }
    tick();
}

function invOf(player) {
    const c = player.getComponent("minecraft:inventory");
    return c ? c.container : undefined;
}

// Give an item to a player, spawning any overflow so nothing is lost.
function giveItem(player, typeId, count) {
    try {
        const inv = invOf(player);
        const left = inv.addItem(new mc.ItemStack(typeId, count || 1));
        if (left) player.dimension.spawnItem(left, player.location);
    } catch (e) {}
}

// Count how many of an item a container holds (across all stacks).
function countItem(container, typeId) {
    let n = 0;
    for (let i = 0; i < container.size; i++) {
        const it = container.getItem(i);
        if (it && it.typeId === typeId) n += it.amount;
    }
    return n;
}

// Remove `need` of an item from a container, across stacks. Returns leftover not removed.
function removeItem(container, typeId, need) {
    for (let i = 0; i < container.size && need > 0; i++) {
        const it = container.getItem(i);
        if (!it || it.typeId !== typeId) continue;
        const take = Math.min(it.amount, need);
        need -= take;
        if (it.amount === take) container.setItem(i);          // clear slot
        else { it.amount -= take; container.setItem(i, it); }
    }
    return need;
}

// Pretty item name for chat ("cp:hot_chocolate" -> "Hot Chocolate").
function pretty(id) {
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
    for (const [id, n] of recipe.inputs) removeItem(c, id, n);
    giveItem(player, recipe.out, recipe.n || 1);
    player.sendMessage(`§aMade §f${recipe.n && recipe.n > 1 ? recipe.n + "x " : ""}${pretty(recipe.out)}§a!`);
    return true;
}

// Fruit trees & bushes: block id -> the fruit it drops. Picking gives a bunch (3-6).
const TREES = {
    // tall fruit trees
    "cp:apple_tree": "cp:apple",
    "cp:lemon_tree": "cp:lemon",
    "cp:orange_tree": "cp:orange",
    "cp:cherry_tree": "cp:cherries",
    "cp:banana_tree": "cp:banana",
    // bushes / plants
    "cp:berry_bush": "cp:strawberry",
    "cp:grape_vine": "cp:grapes",
    "cp:pineapple_plant": "cp:pineapple",
    "cp:watermelon_plant": "cp:watermelon",
};

// Growth: cp:stage 0=baby, 1=unripe, 2=ripe. A chain steps the stage up over time,
// re-fetching by coords. `growing` makes re-arming idempotent: the timers live only in
// memory, so a chunk unload / world reload stops a chain — we RE-ARM on interact so a
// stalled tree never stays stuck. Each step re-reads the live stage (clamped +1), so
// overlapping re-arms can't skip or corrupt a stage.
const growing = new Set();
function scheduleGrow(block) {
    const dim = block.dimension, loc = { x: block.location.x, y: block.location.y, z: block.location.z };
    const k = `${loc.x},${loc.y},${loc.z}`;
    if (growing.has(k)) return;                                 // a chain is already running here
    growing.add(k);
    function step() {
        let b; try { b = dim.getBlock(loc); } catch (e) { growing.delete(k); return; }
        if (!b || !TREES[b.typeId]) { growing.delete(k); return; }
        let s = 0; try { s = b.permutation.getState("cp:stage"); } catch (e) {}
        if (s >= 2) { growing.delete(k); return; }              // already ripe
        try { b.setPermutation(b.permutation.withState("cp:stage", s + 1)); } catch (e) {}
        if (s + 1 < 2) system.runTimeout(step, 500 + Math.floor(Math.random() * 400));
        else growing.delete(k);
    }
    system.runTimeout(step, 500 + Math.floor(Math.random() * 400));   // ~25-45s per stage
}

// When a plant is placed it starts as a baby (stage 0) and grows on its own.
world.afterEvents.playerPlaceBlock.subscribe((ev) => {
    const b = ev.block;
    if (b && TREES[b.typeId]) scheduleGrow(b);
});

// title MUST be the plain machine name ("Teapot", "Fridge", "Water Filter",
// "Coffee Machine") — the JSON-UI server_form override matches that exact string
// to paint Cam's GUI image as the menu background. No color codes in the title.
function menu(player, title, body, options) {
    const f = new ActionFormData().title(title).body(body || "");
    for (const o of options) f.button(o.t);
    system.run(() => {
        f.show(player).then((r) => {
            if (r.canceled || r.selection === undefined) return;
            const o = options[r.selection];
            if (!o || o.t === "Close") return;
            if (o.recipe) craft(player, o.recipe);                 // real recipe: consume inputs -> output
            else if (o.give) { giveItem(player, o.give, o.n || 1); player.sendMessage(`§aHere's your ${pretty(o.give)}!`); }
            else player.sendMessage(`§aCooking Plus: §f${o.t} §7— coming soon!`);
        }).catch(() => {});
    });
}

const lastTap = new Map();          // debounce the multi-fire-per-click (MCPE-182172)
world.afterEvents.playerInteractWithBlock.subscribe((ev) => {
    if (ev.isFirstEvent === false) return;   // drop hold-repeats (fire every tick while held)
    const block = ev.block, player = ev.player;
    if (!block || !block.typeId || !block.typeId.startsWith("cp:") || !player) return;
    const dk = `${player.id}:${block.typeId}:${locKey(block)}`;
    const now = Date.now(), last = lastTap.get(dk) || 0;
    if (now - last < 300) return;            // collapse the 3-7 fires of one click
    lastTap.set(dk, now);
    if (block.typeId === "cp:blender") {
        animate(block, 5);
        menu(player, "Blender", "§7Blend a drink (needs the ingredients):", [
            { t: "Fruit Punch §8(apple+orange+pineapple)", recipe: { out: "cp:fruit_punch", inputs: [["cp:apple", 1], ["cp:orange", 1], ["cp:pineapple", 1]] } },
            { t: "Limeade §8(lemon + sugar)", recipe: { out: "cp:limeade", inputs: [["cp:lemon", 1], ["minecraft:sugar", 1]] } },
            { t: "Cola §8(2 sugar + cherries)", recipe: { out: "cp:cola", inputs: [["minecraft:sugar", 2], ["cp:cherries", 1]] } },
            { t: "Chocolate Milk §8(cocoa + sugar)", recipe: { out: "cp:chocolate_milk", inputs: [["minecraft:cocoa_beans", 1], ["minecraft:sugar", 1]] } },
            { t: "Close" }]);
    } else if (block.typeId === "cp:toaster") {
        animate(block, 3);
        menu(player, "Toaster", "§7Toast something:", [
            { t: "French Fries §8(potato)", recipe: { out: "cp:fries", inputs: [["minecraft:potato", 1]] } },
            { t: "Close" }]);
    } else if (block.typeId === "cp:microwave") {
        animate(block, 3);
        menu(player, "Microwave", "§7Heat something up:", [
            { t: "Hot Chocolate §8(cocoa + sugar)", recipe: { out: "cp:hot_chocolate", inputs: [["minecraft:cocoa_beans", 1], ["minecraft:sugar", 1]] } },
            { t: "Close" }]);
    } else if (block.typeId === "cp:oven") {
        animate(block, 4);
        menu(player, "Oven", "§7Bake something:", [
            { t: "Whole Pizza §8(2 wheat + egg)", recipe: { out: "cp:pizza_whole", inputs: [["minecraft:wheat", 2], ["minecraft:egg", 1]] } },
            { t: "Cut into 4 Slices §8(1 whole pizza)", recipe: { out: "cp:pizza_slice", n: 4, inputs: [["cp:pizza_whole", 1]] } },
            { t: "Fried Egg §8(egg)", recipe: { out: "cp:fried_egg", inputs: [["minecraft:egg", 1]] } },
            { t: "Pancakes §8(egg+wheat+sugar)", recipe: { out: "cp:pancakes", inputs: [["minecraft:egg", 1], ["minecraft:wheat", 1], ["minecraft:sugar", 1]] } },
            { t: "Close" }]);
    } else if (block.typeId === "cp:teapot") {
        animate(block, 5);
        menu(player, "Teapot", "§7Brew a cup:", [
            { t: "Citrus Tea §8(lemon + orange)", recipe: { out: "cp:citrus_tea", inputs: [["cp:lemon", 1], ["cp:orange", 1]] } },
            { t: "Berry Tea §8(strawberry + cherries)", recipe: { out: "cp:berry_tea", inputs: [["cp:strawberry", 1], ["cp:cherries", 1]] } },
            { t: "Green Tea §8(sugar)", recipe: { out: "cp:green_tea", inputs: [["minecraft:sugar", 1]] } },
            { t: "Hot Chocolate §8(cocoa + sugar)", recipe: { out: "cp:hot_chocolate", inputs: [["minecraft:cocoa_beans", 1], ["minecraft:sugar", 1]] } },
            { t: "Close" }]);
    } else if (block.typeId === "cp:fridge") {
        animate(block, 5);
        menu(player, "Fridge", "§7Grab a cold snack (free):", [
            { t: "Apple", give: "cp:apple" }, { t: "Watermelon", give: "cp:watermelon" },
            { t: "Chocolate Milk", give: "cp:chocolate_milk" }, { t: "Cola", give: "cp:soda_cola" },
            { t: "Limeade", give: "cp:limeade" }, { t: "Close" }]);
    } else if (block.typeId === "cp:coffee") {
        menu(player, "Coffee Machine", "§7Brew a drink:", [
            { t: "Hot Chocolate §8(cocoa + sugar)", recipe: { out: "cp:hot_chocolate", inputs: [["minecraft:cocoa_beans", 1], ["minecraft:sugar", 1]] } },
            { t: "Coffee" }, { t: "Latte" }, { t: "Close" }]);
    } else if (block.typeId === "cp:water_filter") {
        menu(player, "Water Filter", "§7Filter water:", [
            { t: "Clean Water §8(charcoal)", recipe: { out: "minecraft:potion", inputs: [["minecraft:charcoal", 1]] } },
            { t: "Close" }]);
    } else if (block.typeId === "cp:vending") {
        menu(player, "Vending Machine", "§7Buy a soda (1 emerald each):", [
            { t: "Cola §8(1 emerald)", recipe: { out: "cp:soda_cola", inputs: [["minecraft:emerald", 1]] } },
            { t: "Cherry Cola §8(1 emerald)", recipe: { out: "cp:soda_cherry", inputs: [["minecraft:emerald", 1]] } },
            { t: "Vanilla Cola §8(1 emerald)", recipe: { out: "cp:soda_vanilla", inputs: [["minecraft:emerald", 1]] } },
            { t: "Zero Cola §8(1 emerald)", recipe: { out: "cp:soda_zero", inputs: [["minecraft:emerald", 1]] } },
            { t: "Lemon-Lime §8(1 emerald)", recipe: { out: "cp:soda_lemonlime", inputs: [["minecraft:emerald", 1]] } },
            { t: "Orange Soda §8(1 emerald)", recipe: { out: "cp:soda_orange", inputs: [["minecraft:emerald", 1]] } },
            { t: "Grape Soda §8(1 emerald)", recipe: { out: "cp:soda_grape", inputs: [["minecraft:emerald", 1]] } },
            { t: "Root Beer §8(1 emerald)", recipe: { out: "cp:soda_rootbeer", inputs: [["minecraft:emerald", 1]] } },
            { t: "Cream Soda §8(1 emerald)", recipe: { out: "cp:soda_cream", inputs: [["minecraft:emerald", 1]] } },
            { t: "Ginger Ale §8(1 emerald)", recipe: { out: "cp:soda_ginger", inputs: [["minecraft:emerald", 1]] } },
            { t: "Close" }]);
    } else if (block.typeId === "cp:cutting_board") {
        menu(player, "Cutting Board", "§7Prep food (needs a knife):", [
            { t: "Fruit Salad §8(apple+orange+grapes +knife)", recipe: { out: "cp:salad", tool: "cp:knife", inputs: [["cp:apple", 1], ["cp:orange", 1], ["cp:grapes", 1]] } },
            { t: "Slice Pizza §8(1 whole pizza +knife)", recipe: { out: "cp:pizza_slice", n: 4, tool: "cp:knife", inputs: [["cp:pizza_whole", 1]] } },
            { t: "Close" }]);
    } else if (TREES[block.typeId]) {
        const fruit = TREES[block.typeId];
        let s = 0; try { s = block.permutation.getState("cp:stage"); } catch (e) {}
        if (s >= 2) {                                                     // ripe — full harvest
            try { block.setPermutation(block.permutation.withState("cp:stage", 0)); } catch (e) { return; }  // reset FIRST (no dupe)
            giveItem(player, fruit, 3 + Math.floor(Math.random() * 4));   // a bunch: 3-6
            scheduleGrow(block);
            try { player.dimension.playSound("block.sweet_berry_bush.pick", block.location); } catch (e) {}
        } else if (s === 1) {                                            // unripe — pick early, only 1
            try { block.setPermutation(block.permutation.withState("cp:stage", 0)); } catch (e) { return; }
            giveItem(player, fruit, 1);
            scheduleGrow(block);
            try { player.onScreenDisplay.setActionBar("§eYou picked it early — only got 1! Let it ripen next time."); } catch (e) {}
        } else {                                                         // baby — too young; re-arm growth in case it stalled
            scheduleGrow(block);
            try { player.onScreenDisplay.setActionBar("§7Too young to pick — let it grow!"); } catch (e) {}
        }
    }
});

// Apply food effects when a player finishes eating a Cooking Plus food.
const FOOD_FX = {
    "cp:golden_apple":  [["absorption", 2400, 0], ["regeneration", 100, 1]],
    "cp:orange":        [["regeneration", 100, 0]],
    "cp:salad":         [["regeneration", 120, 0]],
    "cp:salmon":        [["water_breathing", 300, 0]],
    "cp:seafood_boil":  [["water_breathing", 400, 0]],
    "cp:scallops":      [["water_breathing", 200, 0]],
    "cp:pancakes":      [["speed", 200, 0]],
    "cp:fruit_punch":   [["speed", 200, 0]],
    "cp:cola":          [["speed", 300, 0]],
    "cp:limeade":       [["speed", 200, 0]],
    "cp:hot_chocolate": [["regeneration", 140, 0], ["fire_resistance", 300, 0]],
    "cp:chocolate_milk":[["regeneration", 120, 0]],
    "cp:soda_cola":     [["speed", 300, 0]],
    "cp:soda_cherry":   [["speed", 300, 0]],
    "cp:soda_vanilla":  [["speed", 300, 0]],
    "cp:soda_zero":     [["speed", 200, 0]],
    "cp:soda_lemonlime":[["speed", 300, 0]],
    "cp:soda_orange":   [["speed", 300, 0]],
    "cp:soda_grape":    [["speed", 300, 0]],
    "cp:soda_rootbeer": [["speed", 300, 0]],
    "cp:soda_cream":    [["speed", 300, 0]],
    "cp:soda_ginger":   [["regeneration", 100, 0]],
};
world.afterEvents.itemCompleteUse.subscribe((ev) => {
    const stack = ev.itemStack, player = ev.source;
    if (!stack || !player) return;
    const fx = FOOD_FX[stack.typeId];
    if (!fx) return;
    for (const [id, dur, amp] of fx) {
        try { player.addEffect(id, dur, { amplifier: amp, showParticles: true }); } catch (e) {}
    }
});

console.warn("[CookingPlus] loaded");
