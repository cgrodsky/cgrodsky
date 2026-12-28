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
    if (!arr.some((e) => e.id === id)) arr.push({ id, t: now });
    recentEats.set(player.id, arr);
    const distinct = new Set(arr.map((e) => e.id)).size;
    if (distinct === 5) {
        try {
            player.addEffect("saturation", 100, { amplifier: 1 });
            player.addEffect("regeneration", 200, { amplifier: 1 });
            player.addEffect("absorption", 1200, { amplifier: 0 });
            player.playSound("random.levelup");
        } catch (e) {}
        player.sendMessage("§6§lFull Course Meal!§r §7You ate 5 different dishes — bonus hearts!");
    }
}
world.afterEvents.itemCompleteUse.subscribe((ev) => {
    const stack = ev.itemStack, player = ev.source;
    if (!stack || !player || !stack.typeId || !stack.typeId.startsWith("cp:")) return;
    const fx = FOOD_FX[stack.typeId];
    if (fx) {
        for (const [id, dur, amp] of fx) {
            try { player.addEffect(id, dur, { amplifier: amp, showParticles: true }); } catch (e) {}
        }
    }
    try { checkCombo(player, stack.typeId); } catch (e) {}
});