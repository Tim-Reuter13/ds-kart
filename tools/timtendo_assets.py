# Timtendo – neue Codex-Bilder -> Spiel-Assets (Raster-Blaetter auf Magenta + Fotos)
#  art/werwars_src/tasks/s_*.png   -> site/werwars/assets/tasks/<name>.webp   (freigestellt)
#  art/werwars_src/tasks/bg_*.png  -> site/werwars/assets/tasks/bg_*.jpg
#  art/werwars_src/ui/blood.png    -> site/werwars/assets/ui/blood_0..7.webp
#  art/werwars_src/ui/icons.png    -> site/werwars/assets/ui/ic_<name>.webp
#  art/werwars_src/ui/*.png (Rest) -> site/werwars/assets/ui/<name>.jpg
#  art/kart_src/items*.png         -> site/img/items/<name>.webp
#  art/kart_src/poster_*.png       -> site/img/posters/<name>.jpg
#  art/kart_src/track_*.png, menu_kart.png -> site/img/tracks/<name>.jpg
import os, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from werwars_sprites import key

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
A = lambda *p: os.path.join(ROOT, *p)

SHEETS = [
    ("art/werwars_src/tasks/s_food.png", 4, 3, "site/werwars/assets/tasks", ["bun_bottom", "bun_top", "patty", "cheese", "lettuce", "tomato", "onion", "pickle", "bacon", "burger", "fries", "cup"]),
    ("art/werwars_src/tasks/s_trash.png", 4, 3, "site/werwars/assets/tasks", ["t_cup", "t_fries", "t_juice", "t_box", "t_wrap", "t_takeaway", "t_pizza", "t_plastic", "t_glass", "t_beer", "t_can", "t_jar"]),
    ("art/werwars_src/tasks/s_shop.png", 4, 3, "site/werwars/assets/tasks", ["choc", "pretzel", "soda", "juice", "oilcan", "sponge", "gummy", "water", "teddy", "yoyo", "toycar", "balloon"]),
    ("art/werwars_src/tasks/s_parts.png", 4, 3, "site/werwars/assets/tasks", ["kite", "coin", "carkey", "sock", "candy", "headphones", "brakepad", "gear", "bolt", "battery", "screwdriver", "bulb"]),
    ("art/werwars_src/tasks/s_misc.png", 4, 3, "site/werwars/assets/tasks", ["extinguisher", "wrench", "chain", "dust", "ball_r", "ball_b", "ball_y", "ball_g", "keytag", "fuse", "lugnut", "tyre"]),
    ("art/werwars_src/tasks/s_money.png", 4, 2, "site/werwars/assets/tasks", ["note10", "note5", "coin2", "coin1", "coin50", "coin20", "coin10", "coin5"]),
    # Blut wird gemalt (blood.js) - die Codex-Blutbilder sahen nach Marmelade aus
    ("art/werwars_src/ui/icons.png", 4, 3, "site/werwars/assets/ui", ["ic_report", "ic_bell", "ic_kill", "ic_sab", "ic_hatch", "ic_hide", "ic_cams", "ic_map", "ic_use", "ic_light", "ic_door", "ic_chat"]),
    ("art/kart_src/items.png", 4, 3, "site/img/items", ["vape", "kippe", "pack", "energy", "kurze", "jaegi", "kasten", "blitzer", "amt", "doener", "pfand", "box"]),
    ("art/kart_src/items_kids.png", 4, 2, "site/img/items", ["kid_vape", "kid_kippe", "kid_pack", "kid_energy", "kid_kurze", "kid_jaegi", "kid_kasten", "kid_bubble"]),
]

def cut(path, cols, rows, outdir, names, size=320):
    p = A(path)
    if not os.path.exists(p): print("fehlt:", path); return
    os.makedirs(A(outdir), exist_ok=True)
    rgba = key(Image.open(p))
    W, H = rgba.size
    for i, n in enumerate(names):
        cx, cy = i % cols, i // cols
        box = (int(cx * W / cols), int(cy * H / rows), int((cx + 1) * W / cols), int((cy + 1) * H / rows))
        c = rgba.crop(box)
        al = np.asarray(c)[..., 3]
        ys, xs = np.where(al > 30)
        if not len(xs): print("leer:", n); continue
        c = c.crop((max(0, xs.min() - 3), max(0, ys.min() - 3), min(c.width, xs.max() + 4), min(c.height, ys.max() + 4)))
        c.thumbnail((size, size), Image.LANCZOS)
        c.save(A(outdir, n + ".webp"), quality=86, alpha_quality=90, method=6)
    print(os.path.basename(path), "->", len(names))

def photo(src, dst, w=1280, q=80):
    if not os.path.exists(A(src)): print("fehlt:", src); return
    im = Image.open(A(src)).convert("RGB")
    if im.width > w: im = im.resize((w, int(im.height * w / im.width)), Image.LANCZOS)
    os.makedirs(os.path.dirname(A(dst)), exist_ok=True)
    im.save(A(dst), quality=q, optimize=True)

for s in SHEETS: cut(*s)
td = A("art/werwars_src/tasks")
n = 0
for f in sorted(os.listdir(td)):
    if f.startswith("bg_") and f.endswith(".png"): photo("art/werwars_src/tasks/" + f, "site/werwars/assets/tasks/" + f[:-4] + ".jpg", 1100, 76); n += 1
print("Aufgaben-Hintergruende:", n)
for f in ["role_crew", "role_traitor", "meeting", "win_crew", "win_traitor"]: photo(f"art/werwars_src/ui/{f}.png", f"site/werwars/assets/ui/{f}.jpg", 1600, 80)
for f in ["dorffest", "feuerwehr", "fasnet", "flohmarkt", "baggersee", "kart"]: photo(f"art/kart_src/poster_{f}.png", f"site/img/posters/{f}.jpg", 900, 80)
for f in ["schemmerhofen", "maecces", "baggersee", "gp"]: photo(f"art/kart_src/track_{f}.png", f"site/img/tracks/{f}.jpg", 1100, 80)
photo("art/kart_src/menu_kart.png", "site/img/tracks/menu_kart.jpg", 1600, 80)
print("fertig")
