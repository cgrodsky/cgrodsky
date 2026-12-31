"""Writes the five things of Cam's vending picture as items (cooking-plus/items/cp_<name>.png), 96 x 96, his pixels."""
import os
from PIL import Image
import cp_vend_art as VA
HERE = os.path.dirname(os.path.abspath(__file__)); im = Image.open(os.path.join(HERE, "cp_gui_vending.png")).convert("RGB")
for k, name in enumerate(VA.ITEMS):
    t = VA.lift_item(im, k); out = Image.new("RGBA", (96, 96), (0, 0, 0, 0)); assert max(t.size) <= 96
    out.paste(t, ((96 - t.width) // 2, (96 - t.height) // 2)); out.save(os.path.join(HERE, "..", "items", "cp_%s.png" % name))
