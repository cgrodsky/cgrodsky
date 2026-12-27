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

function menu(player, title, body, buttons) {
    const f = new ActionFormData().title(title).body(body);
    for (const b of buttons) f.button(b);
    system.run(() => {
        f.show(player).then((r) => {
            if (r.canceled || r.selection === undefined) return;
            const pick = buttons[r.selection];
            if (pick && pick !== "Close") player.sendMessage(`§aCooking Plus: §f${pick}§a — recipe coming soon!`);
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
        menu(player, "§dBlender", "§7Pick a drink to blend!", ["Berry Smoothie", "Choco Milkshake", "Lemonade", "Tomato Soup", "Close"]);
    } else if (block.typeId === "cp:toaster") {
        animate(block, 3);
        menu(player, "§6Toaster", "§7What are we toasting?", ["Toast", "Bagel", "Garlic Bread", "Pop-Tart", "Close"]);
    } else if (block.typeId === "cp:microwave") {
        animate(block, 3);
        menu(player, "§eMicrowave", "§7What are we heating up?", ["Leftovers", "Popcorn", "Hot Cocoa", "Frozen Dinner", "Close"]);
    } else if (block.typeId === "cp:oven") {
        animate(block, 4);
        menu(player, "§cOven", "§7What are we cooking?", ["Bake Pizza", "Roast Chicken", "Bake Cake", "Cookies", "Close"]);
    } else if (block.typeId === "cp:teapot") {
        animate(block, 5);
        menu(player, "§3Teapot", "§7Brew a cup of tea!", ["Green Tea", "Black Tea", "Herbal Tea", "Hot Water", "Close"]);
    } else if (block.typeId === "cp:fridge") {
        animate(block, 5);
        menu(player, "§bFridge", "§7Cold storage — keeps food fresh!", ["Grab a Snack", "Store Food", "Close"]);
    } else if (block.typeId === "cp:vending") {
        menu(player, "§bVending Machine", "§7Grab a snack!", ["Chips", "Cola", "Candy Bar", "Energy Drink", "Close"]);
    }
});

console.warn("[CookingPlus] loaded");
