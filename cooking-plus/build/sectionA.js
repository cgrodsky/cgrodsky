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
    "cp:fridge":       { title: "Fridge",          body: "§7Grab a cold ingredient, or assemble:", anim: 5 },
    "cp:coffee":       { title: "Coffee Machine",  body: "§7Brew a hot drink:",               anim: 0 },
    "cp:water_filter": { title: "Water Filter",    body: "§7Filter water:",                   anim: 0 },
    "cp:vending":      { title: "Vending Machine", body: "§7Buy a treat (1 emerald each):",   anim: 0 },
};
const RECIPES = {
    "cp:blender": [
        rcp("Flour §8(2 wheat)",                     "cp:flour",           [["minecraft:wheat", 2]]),
        rcp("Butter §8(milk bucket)",                "cp:butter",          [["minecraft:milk_bucket", 1]]),
        rcp("Cocoa Powder §8(2 cocoa beans)",        "cp:cocoa_powder",    [["minecraft:cocoa_beans", 2]]),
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
        rcp("Clean Water §8(charcoal)",              "minecraft:potion",   [["minecraft:charcoal", 1]]),
    ],
    "cp:vending": [
        rcp("Cola §8(1 emerald)",                    "cp:cola",            [["minecraft:emerald", 1]]),
        rcp("Potato Chips §8(1 emerald)",            "cp:potato_chips",    [["minecraft:emerald", 1]]),
        rcp("Candy Cane §8(1 emerald)",              "cp:candy_cane",      [["minecraft:emerald", 1]]),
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
world.afterEvents.playerInteractWithBlock.subscribe((ev) => {
    if (ev.isFirstEvent === false) return;   // drop hold-repeats (fire every tick while held)
    const block = ev.block, player = ev.player;
    if (!block || !block.typeId || !block.typeId.startsWith("cp:") || !player) return;
    const meta = MACHINE_META[block.typeId];
    if (!meta) return;
    const dk = `${player.id}:${block.typeId}:${locKey(block)}`;
    const now = Date.now(), last = lastTap.get(dk) || 0;
    if (now - last < 300) return;            // collapse the 3-7 fires of one click
    lastTap.set(dk, now);
    if (meta.anim) animate(block, meta.anim);
    const opts = (RECIPES[block.typeId] || []).slice();
    opts.push({ t: "§9📖 Recipe Book", book: true });
    opts.push({ t: "Close" });
    menu(player, meta.title, meta.body, opts);
});