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

// Is this player / block still there? (isValid is a property on current script APIs, a method on old ones.)
function alive(x) {
    try { const v = x.isValid; return typeof v === "function" ? v.call(x) === true : v !== false; } catch (e) { return false; }
}

// Give an item to a player, spawning any overflow so nothing is lost.
function giveItem(player, typeId, count) {
    try {
        const inv = invOf(player);
        const left = inv.addItem(new mc.ItemStack(typeId, count || 1));
        if (left) player.dimension.spawnItem(left, player.location);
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
function removeItem(container, typeId, need) {
    for (let i = 0; i < container.size && need > 0; i++) {
        const it = container.getItem(i);
        if (!it || (it.typeId !== typeId && it.typeId !== TWIN[typeId])) continue;
        const take = Math.min(it.amount, need);
        need -= take;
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
    if (recipe.cmd) {                                              // output given via command (items ItemStack can't build, e.g. potions)
        let ok = false;
        try { player.runCommand(recipe.cmd); ok = true; } catch (e) { ok = false; }
        if (!ok) { player.sendMessage("§cThat recipe seems broken — nothing was used."); return false; }
        for (const [id, n] of recipe.inputs) removeItem(c, id, n);
        player.sendMessage(`§aMade §f${recipe.name || pretty(recipe.out)}§a!`);
        return true;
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

// title MUST be the plain machine name ("Teapot", "Fridge", "Water Filter",
// "Coffee Machine") — the JSON-UI server_form override matches that exact string
// to paint Cam's GUI image as the menu background. No color codes in the title.
function menu(player, title, body, options) {
    const f = new ActionFormData().title(title).body(body || "");
    for (const o of options) f.button(o.t);
    system.run(() => {
        if (!alive(player)) return;                                // the player left in the meantime (show() throws then)
        f.show(player).then((r) => {
            if (r.canceled || r.selection === undefined) return;
            const o = options[r.selection];
            if (!o || o.t === "Close") return;
            if (o.recipe) craft(player, o.recipe);                 // real recipe: consume inputs -> output
            else if (o.give) { giveItem(player, o.give, o.n || 1); player.sendMessage(`§aHere's your ${pretty(o.give)}!`); }
            else if (o.book) showCookbook(player);
            else player.sendMessage(`§aCooking Plus: §f${o.t} §7— coming soon!`);
        }).catch(() => {});
    });
}

// v0.8 EXACT UI: machines that have one of Cam's painted GUI images.
const GUI_MACHINES = new Set(["cp:teapot","cp:fridge","cp:water_filter","cp:coffee","cp:microwave"]);
// Open a machine. For GUI machines: show Cam's PNG as the WHOLE menu (the server_form.json override
// hides Minecraft's box/title/buttons for a machine-name title and paints the image, with one
// invisible full-image tap-zone = button index 0). Tapping the art opens the recipe picker, whose
// title has NO machine name so it stays a normal list. Non-GUI machines keep the plain list.
function openMachine(player, mid, skipImage) {
    const meta = MACHINE_META[mid];
    if (!meta) return;
    const opts = (RECIPES[mid] || []).slice();
    opts.push({ t: "§9📖 Recipe Book", book: true });
    opts.push({ t: "Close" });
    const gui = GUI_MACHINES.has(mid);
    // non-GUI machine, OR sneak+tap fallback on a GUI machine -> go straight to the recipe list
    // (the sneak fallback guarantees machines stay usable even if the invisible tap-zone needs tuning)
    if (!gui || skipImage) {
        if (gui) menu(player, "§eCooking Plus", `§l${meta.title}§r\n${meta.body}`, opts);
        else menu(player, meta.title, meta.body, opts);
        return;
    }
    // GUI machine: Cam's PNG IS the whole menu; tapping the art (invisible button 0) opens the list
    const entry = new ActionFormData().title(meta.title).body("").button("");
    system.run(() => {
        if (!alive(player)) return;                                // the player left in the meantime
        entry.show(player).then((r) => {
            if (r.canceled || r.selection === undefined) return;
            menu(player, "§eCooking Plus", `§l${meta.title}§r\n${meta.body}`, opts);
        }).catch(() => {});
    });
}

const lastTap = new Map();          // debounce the multi-fire-per-click (MCPE-182172)

// ================= data-driven machine recipes (v0.5) =================
// recipe opt: { t:label, recipe:{ out:"cp:id", n?:count, inputs:[["id",count],...] } }
// give   opt: { t:label, give:"cp:id" }    — free handout (Fridge)
// Base ingredients come from the Fridge (pantry) or creative; processed items
// (flour, dough, butter, cheese, sauce, pasta) are themselves craftable below,
// so the whole tree is self-consistent. Every id here is validated by build QA.
// name: what the chat calls a result that is handed out by command (the Water Filter's potion is "Clean Water", not "Potion")
function rcp(label, out, inputs, n, cmd) { return { t: label, recipe: { out, inputs, n: n || 1, cmd, name: cmd ? label.replace(/ §8.*$/, "") : undefined } }; }
function gv(label, give) { return { t: label, give }; }
const MACHINE_META = {
    "cp:blender":      { title: "Blender",         body: "§7Blend, grind or juice:",         anim: 5 },
    "cp:toaster":      { title: "Toaster",         body: "§7Toast / fry something crispy:",   anim: 3 },
    "cp:microwave":    { title: "Microwave",       body: "§7Heat up a hot dish:",             anim: 3 },
    "cp:oven":         { title: "Oven",            body: "§7Bake something:",                 anim: 4 },
    "cp:teapot":       { title: "Teapot",          body: "§7Brew a cup of tea:",              anim: 5 },
    "cp:fridge":       { title: "Fridge",          body: "§7Grab a cold ingredient, or assemble:", anim: 5 },
    "cp:coffee":       { title: "Coffee Machine",  body: "§7Brew a hot drink:",               anim: 0 },
    "cp:water_filter": { title: "Water Filter",    body: "§7Filter water:",                   anim: 0 },
    "cp:vending":      { title: "Vending Machine", body: "§7Buy a treat (1 emerald each):",   anim: 0 },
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
        rcp("Crimson Pastry \u00a78(dough+crimson fungus+sugar)", "cp:crimson_pastry", [["cp:dough", 1], ["minecraft:crimson_fungus", 1], ["minecraft:sugar", 1]]),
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
        rcp("Lasagna §8(pasta+sauce+cheese wedge)",  "cp:lasagna",         [["cp:pasta", 1], ["cp:tomato_sauce", 1], ["cp:cheese_wedge", 1]]),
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
    "cp:fridge": [
        rcp("Strawberry Popsicle \u00a78(strawberry + sugar)", "cp:popsicle_strawberry", [["cp:strawberry", 1], ["minecraft:sugar", 1]]),
        rcp("Slime Jello \u00a78(slime ball + sugar)", "cp:slime_jello", [["minecraft:slime_ball", 1], ["minecraft:sugar", 1]]),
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
        rcp("Clean Water §8(charcoal)",              "minecraft:potion",   [["minecraft:charcoal", 1]], 1, "give @s potion 1 0"),
    ],
    "cp:vending": [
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
                body += `§f${o.recipe.name || pretty(o.recipe.out)} §8= §7${ins}\n`;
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
world.afterEvents.playerBreakBlock.subscribe((ev) => {
    try {
        if (!ev.brokenBlockPermutation || ev.brokenBlockPermutation.type.id !== "cp:hot_plate") return;
        const l = ev.block.location, key = grillKey(ev.dimension.id, l);
        const grills = loadGrills(), g = grills[key];
        if (!g) return;
        if (g.in) { try { ev.dimension.spawnItem(new mc.ItemStack(g.in, 1), { x: l.x + 0.5, y: l.y + 0.5, z: l.z + 0.5 }); } catch (e) {} }
        delete grills[key]; saveGrills(grills);
    } catch (e) {}
});

// Blocks whose tap belongs to the script: the nine machines, the hot plate and the cocoa pod.
// (Plates, mugs, the log and the other decoration blocks stay ordinary blocks.)
const TAP_BLOCKS = new Set(["cp:blender", "cp:toaster", "cp:microwave", "cp:oven", "cp:teapot",
    "cp:fridge", "cp:coffee", "cp:water_filter", "cp:vending", "cp:hot_plate", "cp:cocoa_pod_block"]);
const machineTap = new Map();            // player id -> tick of the last tap a machine took from that player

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
    if (!TAP_BLOCKS.has(tid)) return;
    if (sneaking && ev.itemStack) return;    // sneak + something in the hand: build against the machine like any other block
    ev.cancel = true;                        // on every event, also while the button is held
    try { machineTap.set(player.id, system.currentTick); } catch (e) {}   // the held item must not be used by this tap (see the itemUse guard)
    if (ev.isFirstEvent === false) return;   // button still held: one press counts once
    system.run(() => tapMachine(block, player, tid, sneaking));
});
function tapMachine(block, player, tid, sneaking) {
    if (!alive(player) || !alive(block)) return;                       // the player left / the chunk unloaded in the meantime
    try { if (block.typeId !== tid) return; } catch (e) { return; }    // the block was swapped in the meantime
    const dk = `${player.id}:${block.typeId}:${locKey(block)}`;
    const now = Date.now(), last = lastTap.get(dk) || 0;
    if (now - last < 300) return;            // collapse the 3-7 fires of one click
    lastTap.set(dk, now);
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
            if (machete) { try { block.dimension.playSound("mob.sheep.shear", block.location); } catch (e) {} }
        } catch (e) {} });
        return;
    }
    const meta = MACHINE_META[tid];
    if (!meta) return;
    if (meta.anim) animate(block, meta.anim);
    openMachine(player, tid, sneaking);      // sneak + empty hand: skip the painted picture, straight to the list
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
    "cp:hot_chocolate": [["regeneration", 140, 0], ["fire_resistance", 300, 0]],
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
world.afterEvents.playerLeave.subscribe((ev) => { try { machineTap.delete(ev.playerId); } catch (e) {} });

console.log("[CookingPlus] loaded");
