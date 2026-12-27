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

// Give an item to a player, spawning any overflow so nothing is lost.
function giveItem(player, typeId, count) {
    try {
        const inv = player.getComponent("minecraft:inventory").container;
        const left = inv.addItem(new mc.ItemStack(typeId, count || 1));
        if (left) player.dimension.spawnItem(left, player.location);
    } catch (e) {}
}

// Regrow a fruit tree: re-fetch by coords after a delay and flip cp:ripe back to 1.
function scheduleRegrow(block, delayTicks) {
    const dim = block.dimension, loc = { x: block.location.x, y: block.location.y, z: block.location.z };
    system.runTimeout(() => {
        try {
            const b = dim.getBlock(loc);
            if (b && (b.typeId === "cp:apple_tree" || b.typeId === "cp:lemon_tree"))
                b.setPermutation(b.permutation.withState("cp:ripe", 1));
        } catch (e) {}
    }, delayTicks || (900 + Math.floor(Math.random() * 600)));   // ~45-75s
}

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
            if (o.give) {
                giveItem(player, o.give, o.n || 1);
                player.sendMessage(`§aCooking Plus: §fhere's your ${o.t}!`);
            } else {
                player.sendMessage(`§aCooking Plus: §f${o.t} §7— coming soon!`);
            }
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
        menu(player, "Blender", "§7Blend a drink:", [
            { t: "Fruit Punch", give: "cp:fruit_punch" }, { t: "Limeade", give: "cp:limeade" },
            { t: "Berry Smoothie", give: "cp:fruit_punch" }, { t: "Close" }]);
    } else if (block.typeId === "cp:toaster") {
        animate(block, 3);
        menu(player, "Toaster", "§7Pop something in:", [
            { t: "French Fries", give: "cp:fries" }, { t: "Toast" }, { t: "Bagel" }, { t: "Close" }]);
    } else if (block.typeId === "cp:microwave") {
        animate(block, 3);
        menu(player, "Microwave", "§7Heat something up:", [
            { t: "Hot Chocolate", give: "cp:hot_chocolate" }, { t: "Leftovers" }, { t: "Popcorn" }, { t: "Close" }]);
    } else if (block.typeId === "cp:oven") {
        animate(block, 4);
        menu(player, "Oven", "§7Bake something:", [
            { t: "Whole Pizza", give: "cp:pizza_whole" }, { t: "Pizza Slice", give: "cp:pizza_slice" },
            { t: "Fried Egg", give: "cp:fried_egg" }, { t: "Close" }]);
    } else if (block.typeId === "cp:teapot") {
        animate(block, 5);
        menu(player, "Teapot", "§7Brew a cup:", [
            { t: "Green Tea", give: "cp:green_tea" }, { t: "Black Tea", give: "cp:black_tea" },
            { t: "Chai Tea", give: "cp:chai_tea" }, { t: "Hot Chocolate", give: "cp:hot_chocolate" }, { t: "Close" }]);
    } else if (block.typeId === "cp:fridge") {
        animate(block, 5);
        menu(player, "Fridge", "§7Grab a cold snack:", [
            { t: "Apple", give: "cp:apple" }, { t: "Watermelon", give: "cp:watermelon" },
            { t: "Cola", give: "cp:cola" }, { t: "Limeade", give: "cp:limeade" }, { t: "Close" }]);
    } else if (block.typeId === "cp:coffee") {
        menu(player, "Coffee Machine", "§7Brew a drink:", [
            { t: "Hot Chocolate", give: "cp:hot_chocolate" }, { t: "Coffee" }, { t: "Latte" }, { t: "Close" }]);
    } else if (block.typeId === "cp:water_filter") {
        menu(player, "Water Filter", "§7Filter your water:", [
            { t: "Clean Water", give: "minecraft:potion" }, { t: "Close" }]);
    } else if (block.typeId === "cp:vending") {
        menu(player, "Vending Machine", "§7Grab a snack:", [
            { t: "Cola", give: "cp:cola" }, { t: "Fruit Punch", give: "cp:fruit_punch" },
            { t: "Chips" }, { t: "Close" }]);
    } else if (block.typeId === "cp:apple_tree" || block.typeId === "cp:lemon_tree") {
        const fruit = block.typeId === "cp:apple_tree" ? "cp:apple" : "cp:lemon";
        let ripe = 0; try { ripe = block.permutation.getState("cp:ripe"); } catch (e) {}
        if (ripe) {
            giveItem(player, fruit, 1 + Math.floor(Math.random() * 2));   // 1-2 fruit
            try { block.setPermutation(block.permutation.withState("cp:ripe", 0)); } catch (e) {}
            scheduleRegrow(block);
            player.dimension.playSound("block.sweet_berry_bush.pick", block.location);
        } else {
            player.onScreenDisplay.setActionBar("§7No fruit yet — give it a little time…");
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
