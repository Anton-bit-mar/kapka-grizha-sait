#!/usr/bin/env python3
"""Пробен вариант: сегашният сайт с вградени 3D анимации.

    python3 proba-3d/v-saita/build.py /tmp/sait-3d [--kasi]

Използва generator/build.py както е и само добавя 3D частите отгоре, затова живият сайт (sait/) не се променя.
"""
import glob, json, os, re, shutil, sys
HERE = os.path.dirname(os.path.abspath(__file__))
P3D = os.path.dirname(HERE)
GEN = os.path.join(os.path.dirname(P3D), "generator")
sys.path.insert(0, GEN)
import build as B

DATA = {p["id"]: p for p in json.load(open(os.path.join(P3D, "data.json"), encoding="utf-8"))["products"] if p.get("o") and p.get("m")}
MIX = [27, 28, 37, 20, 51, 32, 81, 74, 63, 79, 9, 58]
PRESETS = [("Сладък сън", [27, 20]), ("Фокус и концентрация", [28, 37, 20]), ("Пролет и цъфтеж", [28, 37, 27]), ("Студените месеци", [20, 28, 32, 74])]
esc = B.esc


def short(p):
    return esc(p["n"].replace("dōTERRA ", "").replace("™", ""))


def swap(html, old, new):
    assert html.count(old) == 1, (html.count(old), old[:80])
    return html.replace(old, new)


def deco(r, name, cls):
    return f'<img class="deco d3 {cls}" src="{r}assets/3d/ill/{name}.webp" alt="" aria-hidden="true" loading="lazy">'


def story(byid):
    chips = "".join(f'<button class="chip" type="button" data-id="{i}" aria-pressed="{str(i == 27).lower()}" style="--p:{DATA[i]["pal"]["bg"]}">{short(DATA[i])}</button>'
                    for i in B.TOP10 if i in DATA)
    uses = "".join(f'<div class="s3-use" data-k="{k}"><h3>{B.ICONS[B.USES[k][1]]}{esc(B.USES[k][0])}</h3><p>{esc(B.USES[k][2])}</p><p class="own"></p></div>' for k in "ATK")
    p = byid[27]
    return f"""
<div class="s3-story" id="v-3d"><div class="s3-pin">
  <i class="bok b1"></i><i class="bok b2"></i><i class="bok b3"></i><i class="bok b4"></i><i class="bok b5"></i>
  <canvas class="s3-stage" role="img" aria-label="3D модел на избраното масло. Плъзнете настрани, за да го завъртите."></canvas>
  <img class="s3-still" src="images/{p["imgfile"]}" alt="" loading="lazy">
  <div class="wrap s3-in">
    <div class="s3-now">
      <p class="script">разгледайте отблизо</p>
      <h2>От шишето до капката</h2>
      <div aria-live="polite"><p class="s3-name">{esc(p["dname"])}</p><p class="s3-aroma">{esc(DATA[27]["o"]["a"])}</p></div>
      <div class="actions"><a class="btn s3-go" href="produkti/{p["slug"]}.html">Вижте маслото</a><button class="btn ghost s3-flip" type="button">Обърнете го</button></div>
    </div>
    <div class="s3-uses">{uses}</div>
    <div class="s3-pick"><p>Изберете масло и превъртете надолу, за да видите пътя на капката</p><div class="chips" role="group" aria-label="Изберете масло">{chips}</div></div>
  </div>
</div></div>
"""


def mixer(r, head="h2"):
    chips = "".join(f'<button class="chip" type="button" data-id="{i}" aria-pressed="false" style="--p:{DATA[i]["pal"]["bg"]}">{short(DATA[i])}</button>' for i in MIX)
    pre = "".join(f'<button class="chip-link" type="button" data-ids="{",".join(map(str, ids))}">{esc(n)}</button>' for n, ids in PRESETS)
    return f"""
<div class="wrap block s3-wrapmix"><div class="s3-mix" data-r="{r}">
  <div class="s3-mixtxt">
    <p class="script">дифузер</p>
    <{head}>Смесете аромат за дома</{head}>
    <p class="lead">Изберете до четири масла и вижте как парата сменя цвета си.</p>
    <div class="s3-oils" role="group" aria-label="Масла за дифузера">{chips}</div>
    <div class="s3-out" aria-live="polite"></div>
    <p class="s3-pre-h">Комбинации за начало</p>
    <div class="chip-links s3-pre">{pre}</div>
  </div>
  <div class="s3-mixbox"><i class="bok b1"></i><i class="bok b2"></i><i class="bok b3"></i><canvas role="img" aria-label="3D модел на дифузер. Парата взема цвета на избраните масла."></canvas></div>
</div></div>
"""


class Site3D(B.Site):
    def page(self, path, title, body, depth, desc="", active=""):
        r = "../" * depth
        if path == self.home:
            body = swap(body, '\n<section class="wrap promos">', story(self.byid) + '\n<section class="wrap promos">')
            guides = '<section class="band"><div class="wrap block">\n  <div class="head-row"><div><p class="script">научи</p>'
            body = swap(body, guides, mixer(r) + guides)
        if path == "nauchi/difuzer.html":
            body = swap(body, '<section class="wrap block"><h2>Прочетете още</h2>', mixer(r) + '<section class="wrap block"><h2>Прочетете още</h2>')
        m = re.match(r"produkti/(.+)\.html$", path)
        p = m and next(x for x in self.p if x["slug"] == m[1])
        if p and p["id"] in DATA:
            d = DATA[p["id"]]
            body = swap(body, '<div class="prod-img">', f'<div class="prod-img s3-prod" data-oil="{p["id"]}" style="--p:{d["pal"]["bg"]}">'
                        '<canvas role="img" aria-label="3D модел на шишето. Плъзнете настрани, за да го завъртите."></canvas>'
                        '<div class="s3-tools" hidden><span role="group" aria-label="Изглед"><button type="button" data-v="3d" aria-pressed="true">3D</button><button type="button" data-v="img" aria-pressed="false">Снимка</button></span>'
                        '<button type="button" class="s3-flip">Обърнете</button></div>')
        super().page(path, title, body, depth, desc, active)
        f = os.path.join(self.out, path)
        html = open(f, encoding="utf-8").read()
        html = swap(html, "</head>", f'<link rel="stylesheet" href="{r}assets/3d/site3d.css">\n</head>')
        if "s3-" in body:
            html = swap(html, "</body>", f'<script type="module" src="{r}assets/3d/site3d.js"></script>\n</body>')
        if path == self.home:
            html = swap(html, "</title>", '</title>\n<meta name="claude:search" content="Пробен вариант на сайта за етерични масла с 3D анимации: шише, което се върти, капка, която пада при превъртане, и дифузер за смесване на аромати. Каталог, ръководства и масла по нужда на български.">')
        open(f, "w", encoding="utf-8").write(html)

    def assets_3d(self):
        d = os.path.join(self.out, "assets", "3d")
        for f in ("models.js", "scene.js", "lib"):
            s = os.path.join(P3D, f)
            (shutil.copytree if os.path.isdir(s) else shutil.copy)(s, os.path.join(d, f))
        os.makedirs(os.path.join(d, "fonts"))
        for s in glob.glob(os.path.join(P3D, "fonts", "*semi-condensed*")):
            shutil.copy(s, os.path.join(d, "fonts"))
        for f in ("site3d.js", "site3d.css"):
            shutil.copy(os.path.join(HERE, f), d)
        shutil.copytree(os.path.join(HERE, "ill"), os.path.join(d, "ill"))
        oils = {}
        for i, p in DATA.items():
            q = self.byid[i]
            oils[i] = {k: p[k] for k in ("id", "n", "lab", "lat", "s", "m", "pl", "pal")}
            oils[i].update(u=q["slug"], img=q["imgfile"], o={k: p["o"][k] for k in ("a", "u", "s", "pair")})
        rows = ",\n".join(f"{i}:{json.dumps(o, ensure_ascii=False, separators=(',', ':'))}" for i, o in oils.items())
        with open(os.path.join(d, "oils.js"), "w", encoding="utf-8") as f:
            f.write("export default {\n" + rows + "\n};\n")
        for f in ("CNAME", "robots.txt", "sitemap.xml"):  # само за живия сайт
            if os.path.exists(os.path.join(self.out, f)):
                os.remove(os.path.join(self.out, f))


def merge_others(s):
    """Прегледът побира до 512 файла: продуктите без 3D отиват на една страница, produkti/drugi.html#p121."""
    ids = [p["id"] for p in s.p if p["id"] not in DATA]
    folder, arts = os.path.join(s.out, "produkti"), []
    for i in ids:
        f = os.path.join(folder, f"{i}.html")
        html = open(f, encoding="utf-8").read()
        a, z = html.index('<article class="wrap block product">'), html.index("\n</main>")
        arts.append(f'<div class="s3-one" id="p{i}">{html[a:z]}</div>')
        shell = html[:a], html[z:]
        os.remove(f)
    page = shell[0] + "\n".join(arts) + shell[1]
    page = re.sub(r"<title>.*?</title>", "<title>Продукти</title>", page, count=1)
    open(os.path.join(folder, "drugi.html"), "w", encoding="utf-8").write(page)
    alt = "|".join(map(str, ids))
    for f in glob.glob(s.out + "/**/*.html", recursive=True):
        t = open(f, encoding="utf-8").read()
        n = re.sub(rf"produkti/({alt})\.html", r"produkti/drugi.html#p\1", t)
        if n != t:
            open(f, "w", encoding="utf-8").write(n)
    f = os.path.join(s.out, "assets", "site.js")
    t, k = re.subn(r"produkti/' \+ ([\w.\[\]]+) \+ '\.html", r"produkti/' + page3d(\1) + '", open(f, encoding="utf-8").read())
    assert k == 4, k
    open(f, "w", encoding="utf-8").write(f"function page3d(i) {{ return {json.dumps(ids)}.indexOf(+i) < 0 ? i + '.html' : 'drugi.html#p' + i; }}\n" + t)


def main():
    out = os.path.abspath(sys.argv[1])
    assert not os.path.exists(out) or os.path.exists(os.path.join(out, "assets", "3d")), "папката съществува и не е от този скрипт"
    shutil.rmtree(out, ignore_errors=True)
    B.deco = deco
    data = os.path.join(GEN, "danni")
    prods = B.load(data)
    if "--kasi" in sys.argv:  # къси имена на файловете, само за прегледа
        for p in prods:
            p["slug"], p["imgfile"] = str(p["id"]), f"{p['id']}{os.path.splitext(p['imgfile'])[1]}"
    s = Site3D(prods, out, False)
    s.news = []
    os.makedirs(os.path.join(out, "assets", "3d"))
    s.build_assets(os.path.join(GEN, "assets"), data)
    for f in ("home", "catalog", "groups", "categories", "collections", "products", "static", "start", "learn", "az", "needs"):
        getattr(s, "build_" + f)()
    s.assets_3d()
    if "--kasi" in sys.argv:
        merge_others(s)
    print("ok", len(glob.glob(out + "/**/*.*", recursive=True)), "файла,", len(DATA), "масла с 3D ->", out)


if __name__ == "__main__":
    main()
