import { world, system } from "@minecraft/server";
import * as mc from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

// Step a block's cp:anim state through 0..4 repeatedly to play the animation.
function animate(block, cycles) {
    const dim = block.dimension, loc = { x: block.location.x, y: block.location.y, z: block.location.z };
    const total = (cycles || 4) * 5;
    let step = 0;
    function tick() {
        let b; try { b = dim.getBlock(loc); } catch (e) { return; }
        if (!b || !b.typeId || !b.typeId.startsWith("cp:")) return;
        try { b.setPermutation(b.permutation.withState("cp:anim", step % 5)); } catch (e) {}
        step++;
        if (step < total) system.runTimeout(tick, 3);
        else { try { const b2 = dim.getBlock(loc); if (b2 && b2.typeId && b2.typeId.startsWith("cp:")) b2.setPermutation(b2.permutation.withState("cp:anim", 0)); } catch (e) {} }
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

world.afterEvents.playerInteractWithBlock.subscribe((ev) => {
    const block = ev.block, player = ev.player;
    if (!block || !block.typeId) return;
    if (block.typeId === "cp:blender") {
        animate(block, 5);
        menu(player, "§dBlender", "§7Pick a drink to blend!", ["Berry Smoothie", "Choco Milkshake", "Lemonade", "Tomato Soup", "Close"]);
    } else if (block.typeId === "cp:vending") {
        menu(player, "§bVending Machine", "§7Grab a snack!", ["Chips", "Cola", "Candy Bar", "Energy Drink", "Close"]);
    }
});

console.warn("[CookingPlus] loaded");
