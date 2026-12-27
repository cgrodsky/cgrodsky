# Cooking Plus — Master List (Machines, Tools & Items)

*The full lineup. No icons here yet — this is the design list. Everything is
grouped by the machine that makes it, with recipes and food effects.*

Namespaces: blocks/items use `cp:` (e.g. `cp:grill`, `cp:hot_chocolate`).
Status key:  🟩 model built · 🟨 model planned · 🖼️ GUI done · ⬜ GUI planned

---

## 🧱 MACHINES (9)

| Machine | What it does | In → Out | Animation | Status |
|---|---|---|---|---|
| **Grill** | Grills raw meat & veg over charcoal | raw food + charcoal → grilled food | flames flicker through grates, food sizzles, smoke | 🟨 🖼️ |
| **Oven** | Bakes dishes at a set temperature | ingredients + heat → baked dish | door glows, timer counts, racks | 🟨 ⬜ |
| **Toaster** | Toasts bread, set browning level | bread → toast (light/med/dark) | toast lowers, coils glow red, **pops up** when done | 🟨 ⬜ |
| **Microwave** | Fast reheating & quick meals | food → hot food | plate **spins**, inside light on, door | 🟨 ⬜ |
| **Coffee Machine** | Brews hot & iced drinks | beans + water (+milk) → drink | liquid pours, steam rises, drip | 🟨 ⬜ |
| **Blender** | Smoothies, shakes, juices, soups | fruit/liquid → blended drink | **blades spin**, contents churn, lid rattles | 🟨 ⬜ |
| **Vending Machine** | Buy snacks & drinks with coins | coin/emerald → snack | dispense flap opens, product drops | 🟩 ⬜ |
| **Water Filter** | Cleans dirty/salt water | dirty water + charcoal → clean water | water drips through filter, bar fills | 🟨 🖼️(ref) |
| **Trash Can** | Deletes unwanted items forever | item → *gone* | **lid flips open**, item drops in | 🟨 ⬜ |

> All machines are **custom blocks** (`cp:` namespace) with stepped block-state
> animations (`cp:anim [0..4]`, one geometry frame per step, driven by a
> `system.runTimeout` chain — the same trick Admin Essentials uses for the shop).
> Interaction uses the global `playerInteractWithBlock` event (no Custom
> Component V2 — those vanish at format 1.21.80), opening a server-UI form.

---

## 🔪 TOOLS

| Tool | What it does |
|---|---|
| **Chef Knife** | Right-click an ingredient to **slice/chop/dice** it (whole → prepped). Durability-based. |
| **Cutting Board** (block) | Place ingredients to prep without a knife swing; batch chopping. |
| **Rolling Pin** | Turns dough → flat dough (for pizza, pie crust, pasta). |
| **Frying Pan** (held) | Quick stove-top fry when no machine is around. |

---

## 🍳 ITEMS BY MACHINE

### Base Ingredients (crafted / found / bought)
Flour · Dough · Sugar · Salt · Butter · Milk · Cream · Cheese · Cheese Slice ·
Cocoa Powder · Chocolate Bar · Coffee Beans · Ground Coffee · Water Bottle ·
Ice Cubes · Cooking Oil · Yeast · Tomato · **Lemon** 🖼️ · Lemon Slices ·
Apple Slices · Vanilla · Cinnamon · Honey Jar · Berries · Banana · Potato ·
Corn Cob · Bun · Bread Slice · Patty (raw) · Egg · Bacon (raw)

### 🔪 Chef Knife — prepped
| Output | From |
|---|---|
| Bread Slice | Bread |
| Cheese Slice | Cheese block |
| Lemon Slices | Lemon |
| Apple Slices | Apple |
| Chopped Tomato | Tomato |
| Diced Potato | Potato |
| Minced Meat | Raw Beef |
| Bacon Strips | Raw Porkchop |

### 🔥 Grill
| Output | Recipe | Effect |
|---|---|---|
| Grilled Steak | Raw Beef + charcoal | +4 hunger, strong saturation |
| Burger Patty | Minced Meat + charcoal | base for burgers |
| Grilled Chicken | Raw Chicken + charcoal | +3 hunger |
| Hot Dog (sausage) | Raw Sausage + charcoal | +3 hunger |
| Grilled Corn | Corn Cob + charcoal | +2 hunger |
| Grilled Cheese Sandwich | 2 Bread + Cheese Slice | +4 hunger, comfort |
| Kebab | Minced Meat + Chopped Tomato + stick | +5 hunger |
| Grilled Veggies | Potato + Corn + Tomato | +3 hunger, saturation |

### 🍕 Oven
| Output | Recipe | Effect |
|---|---|---|
| Bread Loaf | Dough | +3 hunger |
| Baguette | Flat Dough + Flour | +3 hunger |
| Pizza (whole) | Flat Dough + Tomato + Cheese Slice + topping | +8 hunger (per slice) |
| Pizza Slice | 1/4 Pizza | +2 hunger each |
| Cake Slice | Flour + Sugar + Egg + Milk | +2 hunger |
| Cupcake | Flour + Sugar + Egg + frosting | +2, Speed I (sugar rush) |
| Cookie Batch | Flour + Sugar + Chocolate | +2 each |
| Apple Pie | Flat Dough + Apple Slices + Sugar | +5 hunger |
| Pumpkin Pie | Flat Dough + Pumpkin + Sugar | +5 hunger |
| Lasagna | Pasta + Minced Meat + Cheese + Tomato | +9 hunger |
| Croissant | Flat Dough + Butter | +3, saturation |
| Muffin | Flour + Sugar + Berries | +3 |

### 🍞 Toaster
| Output | Recipe | Effect |
|---|---|---|
| Toast | Bread Slice | +2 hunger |
| Buttered Toast | Toast + Butter | +3, saturation |
| Jam Toast | Toast + Berries/Honey | +3, Speed I |
| French Toast | Bread Slice + Egg + Cinnamon | +4 |
| Bagel | Dough (ring) | +3 |
| Waffle | Flour + Egg + Milk | +4, +Regen I |
| Pop-Tart | Flat Dough + Berries | +3, Speed I |

### 🍲 Microwave
| Output | Recipe | Effect |
|---|---|---|
| Popcorn | Corn Cob | +2, fun |
| Mac & Cheese | Pasta + Cheese Slice | +5 hunger |
| Instant Noodles | Noodle Cup + Water | +4 |
| Melted Cheese | Cheese Slice | ingredient |
| Baked Potato (fast) | Potato | +3 |
| Hot Pocket | Flat Dough + Cheese + Minced Meat | +4 |
| Reheated Leftovers | any cooked dish | restores + saturation |

### ☕ Coffee Machine
| Output | Recipe | Effect |
|---|---|---|
| Coffee | Ground Coffee + Water | Speed I (20s) |
| Espresso | 2 Ground Coffee + Water | Speed II (15s), Haste I |
| Latte | Espresso + Milk | Speed I, saturation |
| Cappuccino | Espresso + Cream | Speed I, Jump Boost I |
| Mocha | Espresso + Cocoa + Milk | Speed I, Regen I |
| Iced Coffee | Coffee + Ice | Speed I, Fire Resist (short) |
| **Hot Chocolate** 🖼️ | Cocoa + Milk + Sugar | Regen I, warmth (cozy) |
| Tea | Leaves + Water | Regen I |

### 🥤 Blender
| Output | Recipe | Effect |
|---|---|---|
| Berry Smoothie | Berries + Milk + Ice | Regen I, +4 |
| Banana Smoothie | Banana + Milk | +4, saturation |
| Tropical Smoothie | Banana + Lemon + Ice | Regen I, Water Breathing (short) |
| Choco Milkshake | Chocolate + Milk + Ice | +5, Speed I |
| Strawberry Milkshake | Berries + Cream + Ice | +5 |
| Fruit Juice | any Fruit + Water | +2, Regen I |
| **Lemonade** | Lemon Slices + Sugar + Water + Ice | refreshment, Speed I |
| Tomato Soup | Tomato + Water + Cream | +6, saturation, warmth |
| Pumpkin Soup | Pumpkin + Cream | +6 |
| Protein Shake | Milk + Egg + Honey | Strength I (short), +4 |
| Slushie | Ice + Berries + Sugar | fun, Speed I |

### 🏪 Vending Machine (buy with Coin/Emerald)
Chips · Candy Bar · Chocolate Bar · Cola · Orange Soda · Energy Drink ·
Gum · Pretzel · Cookie Pack · Water Bottle · Juice Box
*(Energy Drink: Haste I + Jump Boost I. Soda: Speed I + sugar crash after.)*

### 💧 Water Filter
| Output | Recipe |
|---|---|
| Clean Water Bottle | Dirty Water + Charcoal Filter |
| Clean Water Bottle | Salt Water + Charcoal Filter |
| (consumes) Charcoal Filter | Charcoal + Paper |

### 🍔 Assembled Meals (combine on Cutting Board / crafting)
Burger (Bun + Patty) · Cheeseburger (+Cheese Slice) · Bacon Burger ·
Hot Dog (Bun + Sausage) · Sandwich (2 Bread + fillings) · Club Sandwich ·
Taco (Shell + Minced Meat + Cheese + Tomato) · Breakfast Plate
(Egg + Bacon + Toast) · Lunchbox (any 3 foods, portable combo).

---

## 📊 Rough totals
- **9 machines** + **4 tools**
- **~30 base ingredients**, **~8 knife-prepped**, and **~75 cooked foods/drinks**
- **~115 new items** total across the mod.

*Items marked 🖼️ already have ChatGPT/Cam art saved in `assets/`. Everything else
needs a 16×16 icon + (for machines) a block texture — see `TEXTURE-SPEC.md`.*
