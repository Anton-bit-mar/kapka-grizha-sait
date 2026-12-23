"""3D частите в сайта: шишето на началната и в страниците на маслата, дифузерът за смесване и плавното скролване.

Включват се от CONFIG["site_3d"] в build.py. Моделите и сцените са в tri_d/ (three.js, без външни 3D файлове).
"""
import glob, hashlib, json, os, re, shutil, sys

B = sys.modules["__main__"] if hasattr(sys.modules["__main__"], "TOP10") else __import__("build")
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tri_d")
DATA = {p["id"]: p for p in json.load(open(os.path.join(HERE, "data.json"), encoding="utf-8"))}
CODE = ("site3d.js", "worker.js", "scene.js", "models.js")
MIX = [27, 28, 37, 20, 51, 32, 81, 74, 63, 79, 9, 58]
PRESETS = [("Сладък сън", [27, 20]), ("Фокус и концентрация", [28, 37, 20]), ("Пролет и цъфтеж", [28, 37, 27]), ("Студените месеци", [20, 28, 32, 74])]
esc = B.esc
LAZY = ' loading="lazy"'


def short(p):
    return esc(p["n"].replace("dōTERRA ", "").replace("™", ""))


def swap(html, old, new):
    assert html.count(old) == 1, (html.count(old), old[:80])
    return html.replace(old, new)


def deco(r, name, cls):
    return f'<img class="deco d3 {cls}" src="{r}assets/3d/ill/{name}.webp" alt="" aria-hidden="true" loading="lazy">'


def view(r, i, name, lazy=True):
    """Платното и готовата картинка на същата сцена, която се вижда, докато 3D се зареди (или вместо него)."""
    return (f'<div class="s3-view"><picture class="s3-still"><source media="(max-width: 820px), (pointer: coarse)" srcset="{r}assets/3d/poster/m/{i}.webp">'
            f'<img src="{r}assets/3d/poster/{i}.webp" alt="{esc(name)}" width="1200" height="840"{LAZY if lazy else ""}></picture>'
            f'<canvas aria-hidden="true"></canvas></div>')


def story(byid):
    chips = "".join(f'<button class="chip" type="button" data-id="{i}" aria-pressed="{str(i == 27).lower()}" style="--p:{DATA[i]["pal"]["bg"]}">{short(DATA[i])}</button>'
                    for i in B.TOP10 if i in DATA)
    uses = "".join(f'<div class="s3-use" data-k="{k}"><h3>{B.ICONS[B.USES[k][1]]}{esc(B.USES[k][0])}</h3><p>{esc(B.USES[k][2])}</p><p class="own"></p></div>' for k in "ATK")
    p = byid[27]
    return f"""
<div class="s3-story" id="v-3d"><script>/* преди първото рисуване, за да не подскача страницата */
if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'OffscreenCanvas' in window && 'transferControlToOffscreen' in HTMLCanvasElement.prototype) document.currentScript.parentNode.classList.add('live');</script><div class="s3-pin">
  <i class="bok b1"></i><i class="bok b2"></i><i class="bok b3"></i><i class="bok b4"></i><i class="bok b5"></i>
  {view("", 27, "")}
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
  <div class="s3-mixbox"><i class="bok b1"></i><i class="bok b2"></i><i class="bok b3"></i><picture class="s3-still"><source media="(max-width: 820px), (pointer: coarse)" srcset="{r}assets/3d/poster/m/difuzer.webp"><img src="{r}assets/3d/poster/difuzer.webp" alt="Дифузер в разрез: вода, диск и цветна пара" width="960" height="672" loading="lazy"></picture><canvas aria-hidden="true"></canvas></div>
</div></div>
"""


class Site3D(B.Site):
    def __init__(self, *a):
        super().__init__(*a)
        B.deco = deco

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
                        + view(r, p["id"], p["dname"], False) +
                        '<div class="s3-tools" hidden><span role="group" aria-label="Изглед"><button type="button" data-v="3d" aria-pressed="true">3D</button><button type="button" data-v="img" aria-pressed="false">Снимка</button></span>'
                        '<button type="button" class="s3-flip">Обърнете</button></div>')
        super().page(path, title, body, depth, desc, active)
        f = os.path.join(self.out, path)
        html = open(f, encoding="utf-8").read()
        html = swap(html, "</head>", f'<link rel="stylesheet" href="{r}assets/3d/site3d.css?v={self.v3d}">\n</head>')
        code = f'<script defer src="{r}assets/3d/lib/lenis.min.js"></script>\n<script defer src="{r}assets/3d/skrol.js?v={self.v3d}"></script>\n'
        if "s3-" in body:
            code += f'<script type="module" src="{r}assets/3d/site3d.js?v={self.v3d}"></script>\n'
        html = swap(html, "</body>", code + "</body>")
        open(f, "w", encoding="utf-8").write(html)

    @property
    def v3d(self):
        """Един номер за всички 3D файлове: сменя се при всяка промяна, за да не смесва браузърът стари и нови."""
        if not hasattr(self, "_v3d"):
            h = hashlib.md5()
            for f in sorted(glob.glob(os.path.join(HERE, "*.*"))):
                h.update(open(f, "rb").read())
            self._v3d = h.hexdigest()[:8]
        return self._v3d

    def build_assets(self, *a):
        super().build_assets(*a)
        d = os.path.join(self.out, "assets", "3d")
        shutil.rmtree(d, ignore_errors=True)
        os.makedirs(d)
        for f in ("lib", "fonts", "ill", "poster"):
            shutil.copytree(os.path.join(HERE, f), os.path.join(d, f))
        for f in ("site3d.css", "skrol.js"):
            shutil.copy(os.path.join(HERE, f), d)
        for f in CODE:
            t = open(os.path.join(HERE, f), encoding="utf-8").read()
            t = re.sub(r"'\./(\w+\.js)'", rf"'./\1?v={self.v3d}'", t)
            open(os.path.join(d, f), "w", encoding="utf-8").write(t)
        oils = {i: {**p, "u": self.byid[i]["slug"], "img": self.byid[i]["imgfile"]} for i, p in DATA.items()}
        rows = ",\n".join(f"{i}:{json.dumps(o, ensure_ascii=False, separators=(',', ':'))}" for i, o in oils.items())
        with open(os.path.join(d, "oils.js"), "w", encoding="utf-8") as f:
            f.write("export default {\n" + rows + "\n};\n")
