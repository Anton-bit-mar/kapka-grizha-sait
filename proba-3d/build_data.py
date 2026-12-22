#!/usr/bin/env python3
"""Подготвя данните за пробния 3D сайт от същите източници като основния.

Употреба:  python3 proba-3d/build_data.py
Чете generator/danni и generator/masla.py, пише proba-3d/data.json и proba-3d/img/.
"""
import colorsys, json, math, os, re, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.join(HERE, "..", "generator")
sys.path.insert(0, GEN)
import build as B
import masla as M

# Латинското име, което стои на етикета на шишето
LABEL = {
    2: "Arborvitae", 3: "Basil", 4: "Bergamot", 5: "Black Pepper", 6: "Cardamom", 7: "Blue Tansy", 8: "Cassia",
    9: "Cedarwood", 10: "Cilantro", 11: "Cinnamon Bark", 12: "Clary Sage", 13: "Clove", 14: "Copaiba",
    15: "Coriander", 16: "Cypress", 17: "Douglas Fir", 18: "Eucalyptus", 19: "Fennel", 20: "Frankincense",
    21: "Geranium", 22: "Ginger", 23: "Grapefruit", 24: "Helichrysum", 25: "Green Mandarin", 26: "Juniper Berry",
    27: "Lavender", 28: "Lemon", 29: "Lemongrass", 30: "Lime", 31: "Marjoram", 32: "Melaleuca", 33: "Melissa",
    34: "Myrrh", 35: "Oregano", 36: "Patchouli", 37: "Peppermint", 38: "Pink Pepper", 39: "Petitgrain",
    40: "Peppermint", 41: "Roman Chamomile", 42: "Rosemary", 43: "Sandalwood", 44: "Hawaiian Sandalwood",
    45: "Siberian Fir", 46: "Spearmint", 47: "Spikenard", 48: "Tangerine", 49: "Thyme", 50: "Vetiver",
    51: "Wild Orange", 52: "Turmeric", 53: "Yarrow | Pom", 54: "Wintergreen", 55: "Ylang Ylang", 98: "Magnolia",
}
# Кое 3D растение стои до шишето; без запис тук се взема по ароматната група
PLANT = {
    2: "conifer", 3: "basil", 5: "pepper", 6: "pepper", 7: "daisy:#3f6fc4", 8: "cinnamon", 9: "log", 10: "basil", 11: "cinnamon",
    12: "spike:#b79ad6", 13: "clove", 15: "pepper", 16: "conifer", 17: "conifer", 18: "eucalyptus", 19: "needle",
    20: "resin:#e0a044", 14: "resin:#d98b2f", 34: "resin:#8c3a1c", 22: "ginger:#d9b27a", 52: "ginger:#e08a1e",
    21: "flower:#e86f9f", 24: "daisy:#f0b91f", 26: "conifer", 27: "spike:#7b5bc4", 29: "grass", 31: "basil", 32: "needle",
    33: "mint", 35: "basil", 36: "basil", 38: "pepper:#d8486a", 41: "daisy:#ffffff", 42: "needle", 43: "log", 44: "log", 45: "conifer",
    47: "grass", 49: "needle", 50: "grass", 53: "daisy:#ffffff", 54: "eucalyptus", 55: "flower:#f2d23c", 57: "log",
    60: "mint", 61: "log", 66: "mint", 67: "clove", 74: "clove", 75: "clove", 76: "cinnamon", 101: "clove", 103: "cinnamon",
    78: "spike:#7b5bc4", 81: "spike:#7b5bc4", 95: "spike:#7b5bc4", 104: "spike:#7b5bc4", 115: "spike:#7b5bc4", 79: "needle", 83: "grass", 84: "grass",
    94: "flower:#fffdf2", 98: "flower:#fbe3ec", 100: "flower:#fffaf0", 106: "flower:#d83a5e", 88: "eucalyptus", 58: "eucalyptus",
    4: "citrus:#c6cf3a", 23: "citrus:#f39a4a:#ea5f52", 25: "citrus:#6fae3c:#f0a33a", 28: "citrus:#fbd62b", 30: "citrus:#7dbb35:#c9dd7a",
    39: "citrus:#f0952b", 48: "citrus:#f27a1f", 51: "citrus:#f98d1d", 71: "needle",
    97: "needle", 93: "resin:#e0a044", 105: "mint", 37: "mint", 46: "mint", 40: "mint", 102: "basil",
}
# Етикети, чийто цвят снимката бърка с кехлибареното стъкло
COLOUR = {19: (134, 146, 88), 45: (104, 130, 96), 79: (214, 222, 210), 80: (222, 190, 186)}
# Шишета с друга форма: за тях оставаме на истинската снимка
NO_3D = {40, 53, 64, 71, 75, 80, 84}
FAM_PLANT = {"citrus": "citrus:#f98d1d", "floral": "flower:#e79ac0", "wood": "conifer", "herb": "basil",
             "spice": "cinnamon", "mint": "mint", "resin": "resin:#d99a4a"}


def to_oklch(rgb):
    lin = [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in (x / 255 for x in rgb)]
    r, g, b = lin
    l = (.4122214708 * r + .5363325363 * g + .0514459929 * b) ** (1 / 3)
    m = (.2119034982 * r + .6806995451 * g + .1073969566 * b) ** (1 / 3)
    s = (.0883024619 * r + .2817188376 * g + .6299787005 * b) ** (1 / 3)
    L = .2104542553 * l + .793617785 * m - .0040720468 * s
    a = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s
    bb = .0259040371 * l + .7827717662 * m - .808675766 * s
    return L, math.hypot(a, bb), math.degrees(math.atan2(bb, a)) % 360


def to_hex(L, C, h):
    while True:
        a, b = C * math.cos(math.radians(h)), C * math.sin(math.radians(h))
        l, m, s = (L + .3963377774 * a + .2158037573 * b) ** 3, (L - .1055613458 * a - .0638541728 * b) ** 3, (L - .0894841775 * a - 1.291485548 * b) ** 3
        lin = (4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
               -.0041960863 * l - .7034186147 * m + 1.707614701 * s)
        if C < .005 or all(-.001 <= c <= 1.001 for c in lin):
            break
        C -= .004
    out = [min(1, max(0, c)) for c in lin]
    out = [12.92 * c if c <= .0031308 else 1.055 * c ** (1 / 2.4) - .055 for c in out]
    return "#%02x%02x%02x" % tuple(round(c * 255) for c in out)


def label_colour(path):
    """Преобладаващият цвят на етикета: най-честият наситен цвят в средата на снимката."""
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    im = im.crop((int(w * .2), int(h * .38), int(w * .85), int(h * .9)))
    im.thumbnail((100, 160), Image.NEAREST)  # стига за цвета, а е много по-бързо
    bins = {}
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            hh, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
            if a < 200 or l < .3 or l > .93 or s < .22:
                continue
            k = (r >> 4, g >> 4, b >> 4)
            n, t = bins.get(k, (0, (0, 0, 0)))
            bins[k] = (n + 1, (t[0] + r, t[1] + g, t[2] + b))
    if not bins:
        return (190, 150, 110)
    n, t = max(bins.values())
    return tuple(c // n for c in t)


def palette(rgb):
    L, C, h = to_oklch(rgb)
    return {"c": "#%02x%02x%02x" % rgb,
            "bg": to_hex(min(.9, max(.8, L + .05)), min(C, .15), h),   # полето на страницата
            "ink": to_hex(.27, min(.08, max(C, .03)), h),               # текст върху него
            "deep": to_hex(.43, min(.15, max(C, .04)), h)}              # бутони и връзки върху бяло


def label_name(p):
    if p["id"] in LABEL:
        return LABEL[p["id"]]
    n = re.sub(r"\s*\([^)]*\)|™|dōTERRA\s*|\s*Спрей|\s*Beadlets", "", p["dname"], flags=re.I).strip()
    return n


def strip(s):
    return re.sub(r"\s+", " ", s or "").strip()


def main():
    prods = B.load(os.path.join(GEN, "danni"))
    out = []
    for p in prods:
        im = Image.open(p["imgsrc"]).convert("RGBA")
        box = im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
        im = im.crop(box) if box else im
        im.thumbnail((420, 520))
        im.save(os.path.join(HERE, "img", f"{p['id']}.webp"), quality=82)
        o = M.O.get(p["id"])
        d = {"id": p["id"], "n": p["dname"], "t": p["dtype"], "g": p["category"], "s": p.get("size") or "",
             "d": strip(p["description"]), "b": p["benefits"], "w": im.width, "h": im.height}
        for k, src in (("dir", "directions"), ("warn", "warnings"), ("ing", "ingredients")):
            v = p.get(src)
            if v:
                d[k] = v if isinstance(v, list) else strip(v)
        if o:
            d["lat"] = p.get("latin_name") or ""
            d["lab"] = label_name(p)
            d["o"] = {k: o[k] for k in ("f", "a", "part", "u", "tip", "pair", "n", "s")}
            if p["id"] in M.EMO:
                d["emo"] = M.EMO[p["id"]]
            d["m"] = "" if p["id"] in NO_3D else "kids" if p["id"] in range(114, 120) else "roll" if "рол-он" in d["s"] else "bottle" if d["s"] in ("5 ml", "15 ml") else ""
            parent = M.TOUCH_PARENT.get(p["id"], p["id"])
            d["pl"] = PLANT.get(p["id"]) or PLANT.get(parent) or FAM_PLANT[o["f"]]
            d["pal"] = palette(COLOUR.get(p["id"]) or label_colour(p["imgsrc"]))
            d["pal"]["h"] = round(to_oklch(tuple(int(d["pal"]["c"][i:i + 2], 16) for i in (1, 3, 5)))[2])
        d["q"] = B.SEARCH_ALIAS.get(p["id"], "")
        out.append(d)
    data = {
        "products": out,
        "families": [{"k": k, "n": n, "d": d} for k, n, d in M.FAMILIES],
        "needs": [{"k": k, "n": n, "d": d} for k, n, _, d in M.NEEDS],
        "safety": M.SAFETY, "general": M.GENERAL_SAFETY,
        "uses": {k: {"n": v[0], "d": v[2]} for k, v in M.USES.items()},
        "guides": [{"slug": g["slug"], "n": g["title"], "d": g["lead"], "oils": g.get("oils", []), "body": g["body"]} for g in M.GUIDES],
        "groups": [{"k": s, "n": n, "cats": c} for s, n, _, c in B.GROUPS],
        "top": B.TOP10, "why": B.TOP10_WHY,
        "cfg": {k: B.CONFIG[k] for k in ("phone", "facebook", "instagram", "shop_url")},
    }
    with open(os.path.join(HERE, "data.json"), "w", encoding="utf-8") as f:
        f.write(json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace('{"id":', '\n{"id":'))
    print(len(out), "продукта")


if __name__ == "__main__":
    main()
