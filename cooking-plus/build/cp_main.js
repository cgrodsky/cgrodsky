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
    try { new mc.ItemStack(recipe.out, recipe.n || 1); }           // validate output BEFORE consuming inputs (no silent loss on a bad id)
    catch (e) { player.sendMessage("§cThat recipe seems broken — nothing was used."); return false; }
    for (const [id, n] of recipe.inputs) removeItem(c, id, n);
    giveItem(player, recipe.out, recipe.n || 1);
    player.sendMessage(`§aMade §f${recipe.n && recipe.n > 1 ? recipe.n + "x " : ""}${pretty(recipe.out)}§a!`);
    return true;
}

// NOTE: fruit trees/bushes (growth system) and the fruit basket were REMOVED at Cam's request (v0.3)
// — they used generated art (2D tree, basket wicker), not Cam's own images. Restore from git
// (commit 3f252fe) if Cam sends textures. Fruit now comes from the Fridge/Vending/recipes + creative.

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
            { t: "Stardust Shake §8(2 sugar + glowstone dust)", recipe: { out: "cp:stardust_shake", inputs: [["minecraft:sugar", 2], ["minecraft:glowstone_dust", 1]] } },
            { t: "Pumpkin Spice Shake §8(pumpkin + sugar)", recipe: { out: "cp:pumpkin_shake", inputs: [["minecraft:pumpkin", 1], ["minecraft:sugar", 1]] } },
            { t: "Void-Berry Jam §8(chorus fruit + sugar)", recipe: { out: "cp:voidberry_jam", inputs: [["minecraft:chorus_fruit", 1], ["minecraft:sugar", 1]] } },
            { t: "Close" }]);
    } else if (block.typeId === "cp:toaster") {
        animate(block, 3);
        menu(player, "Toaster", "§7Toast something:", [
            { t: "French Fries §8(potato)", recipe: { out: "cp:fries", inputs: [["minecraft:potato", 1]] } },
            { t: "Tomed Sandwich §8(bread + egg)", recipe: { out: "cp:tome_sandwich", inputs: [["minecraft:bread", 1], ["minecraft:egg", 1]] } },
            { t: "Honeycomb Cracker §8(wheat + honeycomb)", recipe: { out: "cp:honeycomb_cracker", inputs: [["minecraft:wheat", 1], ["minecraft:honeycomb", 1]] } },
            { t: "Close" }]);
    } else if (block.typeId === "cp:microwave") {
        animate(block, 3);
        menu(player, "Microwave", "§7Heat up a hot dish:", [
            { t: "Hot Chocolate §8(cocoa + sugar)", recipe: { out: "cp:hot_chocolate", inputs: [["minecraft:cocoa_beans", 1], ["minecraft:sugar", 1]] } },
            { t: "Nether Wart Stew §8(nether wart + red mushroom + bowl)", recipe: { out: "cp:nether_stew", inputs: [["minecraft:nether_wart", 1], ["minecraft:red_mushroom", 1], ["minecraft:bowl", 1]] } },
            { t: "Bone Broth §8(bone + bowl)", recipe: { out: "cp:bone_broth", inputs: [["minecraft:bone", 1], ["minecraft:bowl", 1]] } },
            { t: "Volcanic Curry §8(potato + carrot + magma cream)", recipe: { out: "cp:volcanic_curry", inputs: [["minecraft:potato", 1], ["minecraft:carrot", 1], ["minecraft:magma_cream", 1]] } },
            { t: "Bamboo Ramen §8(bamboo + egg + bowl)", recipe: { out: "cp:bamboo_ramen", inputs: [["minecraft:bamboo", 1], ["minecraft:egg", 1], ["minecraft:bowl", 1]] } },
            { t: "Sea Pickle Pasta §8(wheat + sea pickle)", recipe: { out: "cp:sea_pickle_pasta", inputs: [["minecraft:wheat", 1], ["minecraft:sea_pickle", 1]] } },
            { t: "Glow Squid Ink Noodles §8(wheat + ink sac)", recipe: { out: "cp:squid_noodles", inputs: [["minecraft:wheat", 1], ["minecraft:ink_sac", 1]] } },
            { t: "Turtle Egg Omelet §8(2 egg)", recipe: { out: "cp:turtle_omelet", inputs: [["minecraft:egg", 2]] } },
            { t: "Spider Eye Kebab §8(2 spider eye + stick)", recipe: { out: "cp:spider_kebab", inputs: [["minecraft:spider_eye", 2], ["minecraft:stick", 1]] } },
            { t: "Close" }]);
    } else if (block.typeId === "cp:oven") {
        animate(block, 4);
        menu(player, "Oven", "§7Bake something:", [
            { t: "Whole Pizza §8(2 wheat + egg)", recipe: { out: "cp:pizza_whole", inputs: [["minecraft:wheat", 2], ["minecraft:egg", 1]] } },
            { t: "Fried Egg §8(egg)", recipe: { out: "cp:fried_egg", inputs: [["minecraft:egg", 1]] } },
            { t: "Pancakes §8(egg+wheat+sugar)", recipe: { out: "cp:pancakes", inputs: [["minecraft:egg", 1], ["minecraft:wheat", 1], ["minecraft:sugar", 1]] } },
            { t: "Aether Fruit Pie §8(apple + wheat + sugar)", recipe: { out: "cp:aether_pie", inputs: [["cp:apple", 1], ["minecraft:wheat", 1], ["minecraft:sugar", 1]] } },
            { t: "Obsidian Cake Slice §8(3 wheat + egg + sugar)", recipe: { out: "cp:obsidian_cake", inputs: [["minecraft:wheat", 3], ["minecraft:egg", 1], ["minecraft:sugar", 1]] } },
            { t: "Mushroom Bread §8(wheat + brown + red mushroom)", recipe: { out: "cp:mushroom_bread", inputs: [["minecraft:wheat", 1], ["minecraft:brown_mushroom", 1], ["minecraft:red_mushroom", 1]] } },
            { t: "Mycelium Muffin §8(wheat + sugar + brown mushroom)", recipe: { out: "cp:mycelium_muffin", inputs: [["minecraft:wheat", 1], ["minecraft:sugar", 1], ["minecraft:brown_mushroom", 1]] } },
            { t: "Crimson Fungus Pastry §8(wheat + crimson fungus)", recipe: { out: "cp:crimson_pastry", inputs: [["minecraft:wheat", 1], ["minecraft:crimson_fungus", 1]] } },
            { t: "Warped Fungus Tart §8(wheat + warped fungus)", recipe: { out: "cp:warped_tart", inputs: [["minecraft:wheat", 1], ["minecraft:warped_fungus", 1]] } },
            { t: "Prismarine Pretzel §8(wheat + 2 sugar)", recipe: { out: "cp:prismarine_pretzel", inputs: [["minecraft:wheat", 1], ["minecraft:sugar", 2]] } },
            { t: "Ender Doughnut §8(wheat + sugar + ender pearl)", recipe: { out: "cp:ender_doughnut", inputs: [["minecraft:wheat", 1], ["minecraft:sugar", 1], ["minecraft:ender_pearl", 1]] } },
            { t: "Close" }]);
    } else if (block.typeId === "cp:teapot") {
        animate(block, 5);
        menu(player, "Teapot", "§7Brew a cup:", [
            { t: "Citrus Tea §8(lemon + orange)", recipe: { out: "cp:citrus_tea", inputs: [["cp:lemon", 1], ["cp:orange", 1]] } },
            { t: "Berry Tea §8(strawberry + cherries)", recipe: { out: "cp:berry_tea", inputs: [["cp:strawberry", 1], ["cp:cherries", 1]] } },
            { t: "Green Tea §8(sugar)", recipe: { out: "cp:green_tea", inputs: [["minecraft:sugar", 1]] } },
            { t: "Cactus Flower Tea §8(cactus + sugar)", recipe: { out: "cp:cactus_tea", inputs: [["minecraft:cactus", 1], ["minecraft:sugar", 1]] } },
            { t: "Hot Chocolate §8(cocoa + sugar)", recipe: { out: "cp:hot_chocolate", inputs: [["minecraft:cocoa_beans", 1], ["minecraft:sugar", 1]] } },
            { t: "Close" }]);
    } else if (block.typeId === "cp:fridge") {
        animate(block, 5);
        menu(player, "Fridge", "§7Grab a cold snack (free):", [
            { t: "Apple", give: "cp:apple" }, { t: "Watermelon", give: "cp:watermelon" }, { t: "Pear", give: "cp:pear" },
            { t: "Moon Cheese Wheel", give: "cp:moon_cheese" }, { t: "Slime Jello", give: "cp:slime_jello" },
            { t: "Cola", give: "cp:cola" }, { t: "Limeade", give: "cp:limeade" }, { t: "Salad", give: "cp:salad" }, { t: "Close" }]);
    } else if (block.typeId === "cp:coffee") {
        menu(player, "Coffee Machine", "§7Brew a drink:", [
            { t: "Hot Chocolate §8(cocoa + sugar)", recipe: { out: "cp:hot_chocolate", inputs: [["minecraft:cocoa_beans", 1], ["minecraft:sugar", 1]] } },
            { t: "Close" }]);
    } else if (block.typeId === "cp:water_filter") {
        menu(player, "Water Filter", "§7Filter water:", [
            { t: "Clean Water §8(charcoal)", recipe: { out: "minecraft:potion", inputs: [["minecraft:charcoal", 1]] } },
            { t: "Close" }]);
    } else if (block.typeId === "cp:vending") {
        menu(player, "Vending Machine", "§7Buy a treat (1 emerald each):", [
            { t: "Cola §8(1 emerald)", recipe: { out: "cp:cola", inputs: [["minecraft:emerald", 1]] } },
            { t: "Candy Cane §8(1 emerald)", recipe: { out: "cp:candy_cane", inputs: [["minecraft:emerald", 1]] } },
            { t: "Lapis Lollipop §8(1 emerald)", recipe: { out: "cp:lapis_lollipop", inputs: [["minecraft:emerald", 1]] } },
            { t: "Coral Fruit Snack §8(1 emerald)", recipe: { out: "cp:coral_snack", inputs: [["minecraft:emerald", 1]] } },
            { t: "Axolotl Gummies §8(1 emerald)", recipe: { out: "cp:axolotl_gummy", inputs: [["minecraft:emerald", 1]] } },
            { t: "Amethyst Truffle §8(1 emerald)", recipe: { out: "cp:amethyst_truffle", inputs: [["minecraft:emerald", 1]] } },
            { t: "Dragon Scale Jerky §8(1 emerald)", recipe: { out: "cp:dragon_jerky", inputs: [["minecraft:emerald", 1]] } },
            { t: "Neptune's Taco §8(1 emerald)", recipe: { out: "cp:neptunes_taco", inputs: [["minecraft:emerald", 1]] } },
            { t: "Rainbow Sushi Roll §8(1 emerald)", recipe: { out: "cp:rainbow_sushi", inputs: [["minecraft:emerald", 1]] } },
            { t: "Magma Cream Tart §8(1 emerald)", recipe: { out: "cp:magma_tart", inputs: [["minecraft:emerald", 1]] } },
            { t: "Close" }]);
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
    // foods cut from Cam's own food sheet
    "cp:stardust_shake":  [["speed", 300, 0], ["night_vision", 600, 0]],
    "cp:pumpkin_shake":   [["speed", 200, 0]],
    "cp:dragon_jerky":    [["fire_resistance", 600, 0], ["strength", 200, 0]],
    "cp:magma_tart":      [["fire_resistance", 400, 0]],
    "cp:volcanic_curry":  [["fire_resistance", 300, 0]],
    "cp:nether_stew":     [["fire_resistance", 300, 0], ["regeneration", 100, 0]],
    "cp:turtle_omelet":   [["water_breathing", 400, 0]],
    "cp:sea_pickle_pasta":[["water_breathing", 300, 0]],
    "cp:squid_noodles":   [["water_breathing", 300, 0], ["night_vision", 400, 0]],
    "cp:bamboo_ramen":    [["regeneration", 160, 0], ["saturation", 100, 0]],
    "cp:bone_broth":      [["regeneration", 160, 0]],
    "cp:amethyst_truffle":[["regeneration", 140, 0]],
    "cp:voidberry_jam":   [["regeneration", 120, 0]],
    "cp:cactus_tea":      [["regeneration", 100, 0]],
    "cp:axolotl_gummy":   [["regeneration", 80, 0]],
    "cp:ender_doughnut":  [["speed", 300, 0]],
    "cp:slime_jello":     [["jump_boost", 300, 0]],
    "cp:moon_cheese":     [["jump_boost", 200, 0]],
    "cp:spider_kebab":    [["strength", 200, 0]],
    "cp:aether_pie":      [["absorption", 600, 0]],
    "cp:obsidian_cake":   [["resistance", 300, 0]],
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

// ---- stop a held FOOD from being eaten when you right-click an interactive machine ----
// playerInteractWithBlock is an afterEvent (can't cancel item use), so holding a food and tapping a
// machine to open its menu would eat the food. itemUse is a beforeEvent where cancel IS allowed;
// cancel it (food only) while aiming at a machine. The interact afterEvent still opens the menu.
const INTERACT_BLOCKS = new Set(["cp:blender", "cp:toaster", "cp:microwave", "cp:oven", "cp:teapot",
    "cp:fridge", "cp:coffee", "cp:water_filter", "cp:vending"]);
world.beforeEvents.itemUse.subscribe((ev) => {
    const p = ev.source; if (!p || !p.getBlockFromViewDirection) return;
    const stack = ev.itemStack;
    let food = null;
    try { food = stack && stack.getComponent && stack.getComponent("minecraft:food"); } catch (e) {}
    if (!food) return;                                   // ONLY guard food — never block ender pearls, potions, bows, snowballs, etc.
    try {
        const hit = p.getBlockFromViewDirection({ maxDistance: 6, includePassableBlocks: false });  // match interaction reach
        const tid = hit && hit.block && hit.block.typeId;
        if (tid && INTERACT_BLOCKS.has(tid)) ev.cancel = true;
    } catch (e) {}
});

console.warn("[CookingPlus] loaded");
