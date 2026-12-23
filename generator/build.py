#!/usr/bin/env python3
"""Генератор на статичен сайт за независим консултант на dōTERRA.

Употреба:  python3 build.py <папка-с-данни> <изходна-папка> [--preview]
  <папка-с-данни> съдържа products.json и images/
  --preview  прави версия за онлайн преглед (начална страница home.html)
"""
import json, os, re, shutil, sys, html, hashlib
_AD=os.path.join(os.path.dirname(os.path.abspath(__file__)),"assets")
def _v(f):
    try: return hashlib.md5(open(os.path.join(_AD,f),"rb").read()).hexdigest()[:8]
    except OSError: return "1"
from collections import OrderedDict
from urllib.parse import quote
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from masla import (O as OILINFO, FAMILIES, NEEDS, SAFETY, GENERAL_SAFETY, USES, GUIDES, EMO, NEED_EXTRA)
FAM_NAME = {k: n for k, n, _ in FAMILIES}

# ---------------------------------------------------------------------------
# НАСТРОЙКИ – попълнете тук данните на консултанта
# Празните стойности се показват на сайта като жълто маркирани полета.
# ---------------------------------------------------------------------------
CONFIG = {
    "name": "Петя",          # напр. "Петя Иванова"
    "brand": "Капка грижа всеки ден",
    "tagline": "Малки ритуали с етерични масла за всеки ден",
    "phone": "+359 889944094",  # напр. "+359 888 123 456"
    "email": "",
    "viber": "",             # номер за Viber, ако е различен
    "facebook": "https://www.facebook.com/petya.ganozova",
    "instagram": "https://www.instagram.com/pety_sy/",
    "shop_url": "https://doterra.me/SlIUDs",          # личен линк към онлайн магазина на dōTERRA (с нейния ID)
    "enroll_url": "https://shop.doterra.com/BG/bg_BG/create-account/select-products/?linkgen=1&enrollerid=7096192",        # линк за регистрация (членство/консултант) под нея
    "referral_id": "7096192",       # нейният номер в dōTERRA (показва се при регистрацията)
    # По желание: директни линкове към конкретни продукти, по номер (id) от products.json.
    # Ако продукт няма линк тук, бутонът „Купи“ води към shop_url.
    "product_links": {
        # 27: "https://www.doterra.com/...",
    },
    "city": "",
    "photo": "assets/petya.jpg",  # път до нейна снимка, напр. "assets/petya.jpg"
    # Отзиви: [{"name": "Мария, София", "text": "..."}]
    "testimonials": [],
    "scroll_reveal": True,  # True = секциите и картите плавно изплуват при скролиране
    "site_3d": True,  # True = 3D шише, дифузер и плавно скролване (site3d.py и tri_d/)
    "tilt_cards": True,  # True = картите с продукти се накланят към мишката (само на компютър)
    "magnetic_hero": True,  # True = магнитен главен бутон в началото (само на компютър с мишка)
    "site_url": "https://kapka-grizha.com",  # собственият домейн (sitemap, robots, CNAME за GitHub Pages)
}

# ---------------------------------------------------------------------------
# ПРОФИЛИ: един генератор, няколко сайта. Профилът (JSON) подменя CONFIG,
# може да даде своя снимка и да завърти топлите цветове към друг оттенък.
#   python3 build.py danni ../sait-mihaela --profile profili/mihaela.json
# ---------------------------------------------------------------------------
PROFILE = {}
ICON_V = ""

def _shift_hex(m, shift, lo, hi, sat):
    import colorsys
    h = m.group(1)
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    hh, l, s = colorsys.rgb_to_hls(r, g, b)
    deg = hh * 360
    if s < 0.04 or not (lo <= deg <= hi):
        return m.group(0)
    r, g, b = colorsys.hls_to_rgb(((deg + shift) % 360) / 360, l, min(1, s * sat))
    return "#%02x%02x%02x" % tuple(round(x * 255) for x in (r, g, b))

def recolor(text):
    """Завърта оттенъка на топлите цветове (теракота, пясък, крем) според профила."""
    c = PROFILE.get("colors")
    if not c:
        return text
    shift, (lo, hi), sat = c.get("hue_shift", 0), c.get("hue_range", [0, 55]), c.get("saturation", 1.0)
    f = lambda m: _shift_hex(m, shift, lo, hi, sat)
    text = re.sub(r"#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b", f, text)
    def rgba(m):
        parts = [x.strip() for x in m.group(1).split(",")]
        hx = "#%02x%02x%02x" % tuple(int(x) for x in parts[:3])
        nh = re.sub(r"#([0-9a-f]{6})", f, hx)
        rgb = ", ".join(str(int(nh[i:i + 2], 16)) for i in (1, 3, 5))
        return f"rgba({rgb}, {parts[3]})"
    return re.sub(r"rgba\(([0-9 ]+,[0-9 ]+,[0-9 ]+,[0-9 .]+)\)", rgba, text)

def load_profile(path):
    with open(path, encoding="utf-8") as f:
        PROFILE.update(json.load(f))
    PROFILE["_dir"] = os.path.dirname(os.path.abspath(path))
    CONFIG.update(PROFILE.get("config", {}))
    if PROFILE.get("photo"):
        CONFIG["photo"] = "assets/" + os.path.basename(PROFILE["photo"])
    # Собствено лого на профила: знак (mark.svg) + иконки (favicon.svg и PNG) в една папка
    if PROFILE.get("logo_dir"):
        global LOGO_SVG
        with open(os.path.join(PROFILE["_dir"], PROFILE["logo_dir"], "mark.svg"), encoding="utf-8") as f:
            LOGO_SVG = '<svg class="logo-mark" viewBox="0 0 64 64" aria-hidden="true">' + f.read().strip() + '</svg>'
        # ?v= към иконките, за да не показва браузърът старата иконка от кеша
        global ICON_V
        with open(os.path.join(PROFILE["_dir"], PROFILE["logo_dir"], "favicon.svg"), "rb") as f:
            ICON_V = "?v=" + hashlib.md5(f.read()).hexdigest()[:8]

SITE_FONTS = ("https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500"
              "&family=Lora:ital,wght@0,600;1,500&family=Onest:wght@400;500;600&display=swap")

LOGO_SVG = ('<svg class="logo-mark" viewBox="0 0 64 64" aria-hidden="true">'
            '<circle cx="32" cy="32" r="30" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55"/>'
            '<path d="M32 9c7 9 13 16.5 13 24.5a13 13 0 0 1-26 0C19 25.5 25 18 32 9z" fill="none" stroke="var(--terra)" stroke-width="2.4"/>'
            '<path d="M32 44c-1-8 2-15 9-19-1 8-4 15-9 19z" fill="var(--olive)"/>'
            '<path d="M32 44c0-7-3-12-8-15 0 7 3 12 8 15z" fill="var(--olive)" opacity=".75"/>'
            '<path d="M32 55.5l-2.6-2.4c-1.8-1.6-1.3-3.9.6-4.1 1-.1 1.6.5 2 1 .4-.5 1-1.1 2-1 1.9.2 2.4 2.5.6 4.1z" fill="var(--terra)"/>'
            '</svg>')

GROUPS = [
    ("eterichni-masla", "Етерични масла",
     "Единични масла, смеси, рол-он формати и комплекти за начинаещи и напреднали.",
     ["Единични етерични масла", "Смеси от етерични масла", "Смеси Touch (рол-он)",
      "Комплекти и колекции", "Колекция за деца"]),
    ("produktovi-linii", "Продуктови линии",
     "Серии, изградени около една смес: от етеричното масло до продукти за дома и тялото.",
     ["On Guard продукти", "Deep Blue продукти", "dōTERRA Serenity продукти",
      "dōTERRA Air продукти", "HD Clear", "MetaPWR", "Healing Hands"]),
    ("grizha", "Грижа за кожата, косата и тялото",
     "Козметика с етерични масла: лице, тяло, коса и лична хигиена.",
     ["Veráge грижа за кожата", "Основна грижа за кожата", "dōTERRA СПА",
      "Salon Essentials (грижа за косата)", "Лична грижа"]),
    ("dobavki", "Хранителни добавки",
     "Основи на уелнеса, ежедневни комплекси, добавки за храносмилането, за жени и за деца.",
     ["Основи на уелнеса", "Lifelong Vitality", "Храносмилане", "Специализирани хранителни добавки",
      "dōTERRA за жени", "Хранителни добавки за деца"]),
    ("difuzeri", "Дифузери и основни продукти",
     "Дифузери, базово кокосово масло, капсули и други помощни продукти.",
     ["Дифузери", "Основна употреба"]),
]

FEATURED_IDS = [27, 28, 37, 20, 32, 51, 74, 66, 81, 1]

# Иконки (линейни SVG, оцветяват се с CSS)
def _ic(d):
    return ('<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" '
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>')
ICONS = {
    "chat": _ic('<path d="M4 5h16v11H9l-5 4z"/><path d="M12 8c1.5 1.2 1.8 3 .3 4.5-1.5-1.5-1.2-3.3-.3-4.5z"/>'),
    "tag": _ic('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.4"/><path d="M11 14l4-4"/>'),
    "heart": _ic('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'),
    "book": _ic('<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z"/><path d="M12 6v14"/>'),
    "clock": _ic('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'),
    "people": _ic('<circle cx="9" cy="9" r="3"/><circle cx="17" cy="10" r="2.4"/><path d="M3 19c0-3 3-5 6-5s6 2 6 5"/><path d="M15 15c3 0 6 1 6 4"/>'),
    "moon": _ic('<path d="M19 15A8 8 0 0 1 9 5a8 8 0 1 0 10 10z"/>'),
    "home": _ic('<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>'),
    "leaf": _ic('<path d="M5 19C5 10 11 5 20 5c0 9-5 15-14 14z"/><path d="M5 19l8-8"/>'),
    "star": _ic('<path d="M12 4l2.4 5 5.6.6-4.2 3.8 1.2 5.6L12 16.3 7 19l1.2-5.6L4 9.6 9.6 9z"/>'),
    "sprout": _ic('<path d="M12 20v-8"/><path d="M12 12C12 8 9 6 5 6c0 4 3 6 7 6z"/><path d="M12 14c0-3 2.5-5 6-5 0 3-2.5 5-6 5z"/>'),
}
ICONS.update({
    "instagram": _ic('<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.9" cy="7.1" r=".6" fill="currentColor"/>'),
    "facebook": _ic('<path d="M14 8h2.5V4.5H14c-2.5 0-4 1.6-4 4V11H7.5v3.5H10V20h3.5v-5.5H16l.5-3.5h-3V8.8c0-.5.3-.8.5-.8z"/>'),
    "viber": _ic('<path d="M12 3.5c-5 0-8 2.6-8 7.3 0 2.6.9 4.4 2.6 5.5V20l3-2.2c.8.1 1.6.2 2.4.2 5 0 8-2.6 8-7.3S17 3.5 12 3.5z"/><path d="M9.5 8.5c.4-.4 1-.3 1.2.2l.5 1.1c.1.3 0 .6-.2.8l-.4.4c.4.9 1.2 1.7 2.1 2.1l.4-.4c.2-.2.5-.3.8-.2l1.1.5c.5.2.6.8.2 1.2-.8.9-2.2.9-3.6-.1a8 8 0 0 1-2.4-2.4c-.9-1.3-.6-2.5.3-3.2z"/>'),
    "search": _ic('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
    "bag": _ic('<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>'),
    "gift": _ic('<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11"/><path d="M12 9c-2-4-6-4-6-1.5S10 9 12 9zm0 0c2-4 6-4 6-1.5S14 9 12 9z"/>'),
    "drop": _ic('<path d="M12 3.5c3.5 4.5 6 8 6 11a6 6 0 0 1-12 0c0-3 2.5-6.5 6-11z"/>'),
    "chev": _ic('<path d="M9 6l6 6-6 6"/>'),
    "chevl": _ic('<path d="M15 6l-6 6 6 6"/>'),
    "down": _ic('<path d="M6 9l6 6 6-6"/>'),
})

# „Колекции“ – продукти, събрани около една смес или една цел, независимо от категорията в каталога.
# (slug, раздел, име, фон, кратко описание за картата, по-дълъг увод за страницата, номера на продукти)
# Описанията са без медицински твърдения.
COLL_SECTIONS = [
    ("linii", "Линии около една смес", "Една любима смес и всичко, направено около нея: масло, рол-он, дражета, продукти за дома и тялото."),
    ("komplekti", "Комплекти и колекции от масла", "Готови подборки от масла, събрани по тема. Удобен начин да опитате няколко аромата наведнъж."),
    ("grizha", "Грижа и ежедневие", "Серии за кожа, коса и тяло и ежедневни комплекси, всяка с общ характер."),
]
COLLECTIONS = [
    ("on-guard", "linii", "On Guard", "peach",
     "Топла смес с див портокал, карамфил и канела, и цяла линия около нея за ръцете, устата и дома.",
     "On Guard е една от най-обичаните смеси на dōTERRA: топъл, пикантен аромат на див портокал, карамфил, канела, евкалипт и розмарин. "
     "Около нея има цяла линия: масло и рол-он, дражета, паста за зъби, пяна за ръце, почистващ концентрат и препарат за пране.",
     [74, 101, 75, 142, 149, 152, 146, 148, 147, 150, 151, 153, 145, 143]),
    ("deep-blue", "linii", "Deep Blue", "sky",
     "Охлаждаща смес за масаж след натоварен ден, като масло, рол-он, лосион и стик.",
     "Deep Blue е смес с копайба и розмарин, с приятно охлаждащо усещане при масаж след спорт или дълъг ден на крака. "
     "Има я като масло, готов рол-он, кремообразен лосион Deep Blue Rub и удобен стик за чантата, а също и като комплект.",
     [66, 68, 91, 133, 134, 217, 218, 135]),
    ("serenity", "linii", "Serenity", "lav",
     "Мека смес с лавандула за спокойни вечери и вечерния ритуал преди сън.",
     "Serenity събира лавандула, кедрово дърво, римска лайка и други меки аромати. "
     "Подходяща е за дифузера вечер, за масаж преди сън и за спокойна атмосфера у дома.",
     [81, 137, 138, 139]),
    ("air", "linii", "dōTERRA Air", "sky",
     "Свеж аромат на мента, евкалипт и лимон: масло, рол-он, стик и дражета.",
     "dōTERRA Air е бистър, ментов аромат с евкалипт, лимон и кардамон. "
     "Обичат го за дифузера, за масаж на гърдите преди сън и за стика в чантата, когато искате глътка свежест.",
     [58, 88, 130, 132, 131]),
    ("zengest", "linii", "ZenGest", "sage",
     "Смес с джинджифил, мента и резене и добавките от серията за храносмилането.",
     "ZenGest е смес с джинджифил, мента, резене, кориандър и анасон. "
     "Около нея dōTERRA прави рол-он, капсули и няколко хранителни добавки за храносмилането.",
     [87, 107, 193, 190, 194, 191, 192]),
    ("emocii", "komplekti", "Емоционална ароматерапия", "peach",
     "Шест смеси за различни настроения, всяка и като готов рол-он.",
     "Шест смеси, създадени за различни настроения: Cheer (ободряваща), Console (утешаваща), Forgive (обновяваща), "
     "Motivate (окуражаваща), Passion (вдъхновяваща) и Peace (спокойна). Всяка има и рол-он версия, а цялата серия е събрана в комплекта Essential Aromatics.",
     [62, 89, 65, 90, 70, 92, 73, 99, 76, 103, 78, 104, 110, 111]),
    ("yoga", "komplekti", "Йога колекция", "sage",
     "Align, Anchor и Arise за практика, медитация и спокойно начало на деня.",
     "Три смеси, създадени за йога и медитация: Anchor за заземяване, Align за баланс и Arise за вдъхновение. "
     "Можете да ги вземете поотделно или като колекция.",
     [57, 56, 59, 112]),
    ("touch", "komplekti", "Рол-он Touch", "lav",
     "Масла, вече разредени с кокосово масло, в удобно шишенце с топче.",
     "Серията Touch съдържа любими масла и смеси, вече разредени с фракционирано кокосово масло. "
     "Нанасят се директно върху кожата, без да мерите капки, затова са удобни за начинаещи и за носене в чантата.",
     [95, 105, 97, 93, 101, 88, 91, 107, 102, 94, 100, 106, 98, 96, 89, 90, 92, 99, 103, 104, 109, 111]),
    ("deca", "komplekti", "За деца", "peach",
     "Шест меки смеси в рол-он за детското ежедневие и добавки за деца.",
     "Колекцията за деца съдържа шест меки смеси в рол-он: Calmer, Brave, Rescuer, Steady, Stronger и Thinker. "
     "Към нея добавяме и хранителните добавки, правени специално за деца. Прочетете и как се разреждат маслата за деца.",
     [113, 115, 114, 116, 117, 118, 119, 208, 209, 210]),
    ("nachalni", "komplekti", "Комплекти за начало", "sky",
     "Готови комплекти с най-използваните масла, удобни за първа поръчка.",
     "Ако тепърва започвате, комплектът е най-лесният избор: няколко от най-използваните масла в едно. "
     "Ето комплектите, с които повечето хора започват.",
     [1, 108, 109, 110, 111, 112, 120]),
    ("verage", "grizha", "Veráge", "peach",
     "Четири стъпки грижа за лицето с растителни масла и етерично масло от безсмъртниче.",
     "Veráge е серия за ежедневна грижа за лицето: клензър, тонер, хидратиращ серум с безсмъртниче и овлажняващ крем. "
     "Може да се вземе поотделно или като пълна колекция.",
     [154, 155, 156, 157, 158]),
    ("hd-clear", "grizha", "HD Clear", "sky",
     "Пяна, лосион и смес за чиста, свежа на вид кожа на лицето.",
     "HD Clear е серия за кожа, склонна към несъвършенства: пяна за измиване, лосион за лице и смес за локално нанасяне. "
     "Трите продукта се предлагат и като комплект.",
     [168, 169, 170, 71, 171]),
    ("spa", "grizha", "dōTERRA СПА", "sage",
     "Душ-гел, лосиони, скраб, маска и балсам за устни за домашно спа.",
     "Серията СПА е за грижа за тялото у дома: душ-гел, сапун, скраб, лосиони за ръце и тяло, маска и балсам за устни. "
     "Ароматът идва от етерични масла.",
     [172, 174, 180, 175, 125, 127, 178, 188, 173, 177, 179, 176]),
    ("salon", "grizha", "Salon Essentials", "lav",
     "Шампоан, балсам и серум за коса с етерични масла.",
     "Salon Essentials е серия за грижа за косата: предпазващ шампоан, изглаждащ балсам и серум от корена до върха. "
     "Има ги и като комплекти и мостри.",
     [182, 184, 187, 181, 185, 186, 183]),
    ("lifelong-vitality", "grizha", "Lifelong Vitality", "sage",
     "Трите ежедневни хранителни добавки на dōTERRA, поотделно и в пакет.",
     "Lifelong Vitality са трите основни ежедневни комплекса на dōTERRA: Alpha CRS+, Microplex VMz и омега комплекс xEO Mega или веганският vEO Mega. "
     "Предлагат се поотделно и като пакет, включително веганска версия.",
     [206, 207, 202, 203, 204, 205]),
    ("za-zheni", "grizha", "За жени", "lav",
     "Смеси и комплекси, създадени специално за жени.",
     "Подборка от продукти на dōTERRA, създадени за жени: смесите ClaryCalm и Whisper и няколко хранителни комплекса.",
     [213, 85, 216, 215, 214]),
    ("osnovi-na-uelnesa", "grizha", "Основи на уелнеса", "sage",
     "VMG+ и омега комплексите EO Mega+: новата основа за всеки ден.",
     "„Основи на уелнеса“ е новата ежедневна основа на dōTERRA: VMG+ с витамини, минерали и зеленчуци в едно саше "
     "и омега-3 комплексът EO Mega+ от скандинавско рибено масло, в сашета или в меки дражета.",
     [219, 220, 221]),
    ("metapwr", "grizha", "MetaPWR", "peach",
     "Цитрусова смес с грейпфрут, мента и канела и добавки около нея в три лесни стъпки.",
     "MetaPWR е системата на dōTERRA за жизненост и съзнателно хранене. Стъпка 1 е сместа MetaPWR (масло, меки дражета или мини перлички), "
     "стъпка 2 е MetaPWR Assist преди най-обилното хранене, а стъпка 3 е MetaPWR Advantage с колаген и NMN. "
     "Към нея са и MetaPWR Mito2Max за енергия и MetaPWR Recharge за хидратация.",
     [222, 223, 224, 225, 226, 199, 227]),
]
COLL_ICON = {"linii": "drop", "komplekti": "gift", "grizha": "leaf"}

# „Пазарувай по повод“ – думи за търсене в каталога
PURPOSES = [("Спокойствие", "спокой"), ("Ободряване", "ободр"), ("Свежест", "свеж"), ("Почистване у дома", "почиств"),
            ("Грижа за кожата", "кожата"), ("Коса", "коса"), ("Деца", "деца"), ("Цитрусови аромати", "цитрус"),
            ("Рол-он", "рол-он"), ("Масаж", "масаж"), ("Готвене", "готв"), ("Дифузери", "дифузер")]

# Английски имена (и синоними) за търсачката: хората често търсят „lavender“, „lemon“…
SEARCH_ALIAS = {
    2: "thuja arborvitae", 3: "basil", 4: "bergamot", 5: "black pepper", 6: "cardamom", 7: "blue tansy",
    8: "cassia", 9: "cedarwood", 10: "cilantro", 11: "cinnamon bark канела", 12: "clary sage", 13: "clove",
    14: "copaiba", 15: "coriander", 16: "cypress", 17: "douglas fir", 18: "eucalyptus", 19: "fennel",
    20: "frankincense", 21: "geranium", 22: "ginger", 23: "grapefruit", 24: "helichrysum immortelle",
    25: "green mandarin", 26: "juniper berry", 27: "lavender", 28: "lemon", 29: "lemongrass", 30: "lime",
    31: "marjoram", 32: "tea tree melaleuca", 33: "melissa", 34: "myrrh", 35: "oregano", 36: "patchouli",
    37: "peppermint", 38: "розов пипер", 39: "bitter orange", 40: "peppermint beadlets", 41: "roman chamomile",
    42: "rosemary", 43: "sandalwood", 44: "hawaiian sandalwood", 45: "siberian fir", 46: "spearmint",
    47: "spikenard", 48: "tangerine", 49: "thyme", 50: "vetiver", 51: "wild orange", 52: "turmeric",
    53: "yarrow pom", 54: "wintergreen", 55: "ylang ylang", 98: "magnolia", 113: "kids collection",
    121: "diffuser", 122: "diffuser", 123: "diffuser", 124: "fractionated coconut oil", 126: "veggie caps",
    128: "deodorant", 146: "toothpaste", 148: "toothpaste", 182: "shampoo", 184: "conditioner",
    134: "deep blue rub samples мостри мостра", 133: "deep blue rub лосион крем", 217: "deep blue stick стик", 218: "deep blue kit комплект",
    199: "metapwr mito2max мито", 219: "vmg+ vmg мултивитамин витамини минерали", 220: "eo mega омега омега-3 рибено масло",
    221: "eo mega softgels омега омега-3 рибено масло дражета", 222: "metapwr метапауър smart sassy смарт сеси",
    223: "metapwr softgels дражета", 224: "metapwr beadlets перлички", 225: "metapwr assist", 226: "metapwr advantage колаген",
    227: "metapwr recharge електролити",
}

BUNDLE_ICON = {"vecher": "moon", "dom": "home", "sezon": "leaf", "deca": "star", "nachalo": "sprout"}

def deco(r, name, cls):
    return f'<img class="deco {cls}" src="{r}assets/ill/{name}.svg" alt="" aria-hidden="true" loading="lazy">'

# Начална страница и „Започни оттук“ ------------------------------------------
TOP10 = [27, 28, 37, 20, 51, 32, 81, 74, 63, 79]
TOP10_WHY = {
    27: "Мек, цветен аромат за спокойни вечери. Най-универсалното масло.",
    28: "Свеж цитрус за сутрин и за ухание в кухнята.",
    37: "Ободряващ, хладен аромат за следобедите и пътуванията.",
    20: "Топъл, дървесен аромат, който обичам в грижата за кожата.",
    51: "Сладък, весел аромат, който всички вкъщи харесват.",
    32: "Свежо масло с много приложения в грижата за кожата и дома.",
    81: "Готова смес за уютни вечери, когато искате да забавите темпото.",
    74: "Топли подправки и портокал, любим аромат за есента и зимата.",
    63: "Слънчева цитрусова смес за настроение у дома.",
    79: "Свежа смес, която освежава аромата в дома.",
}
BUNDLES = [
    {"slug": "vecher", "kicker": "вечер", "title": "Спокойна вечер", "ids": [27, 81, 9, 121],
     "text": "Меки, топли аромати за спокойния край на деня. Дифузерът създава уют, докато четете или се приготвяте за сън."},
    {"slug": "dom", "kicker": "дом", "title": "Свеж дом", "ids": [63, 79, 28, 123],
     "text": "Чисти, цитрусови аромати за кухнята, хола и когато чакате гости."},
    {"slug": "sezon", "kicker": "есен и зима", "title": "Сезонна грижа", "ids": [74, 101, 51, 32],
     "text": "Топли подправки и цитруси, които много семейства обичат през студените месеци, в дифузер или в рол-он за чантата."},
    {"slug": "deca", "kicker": "деца", "title": "За децата", "ids": [113, 115, 119, 95],
     "text": "Нежни рол-он смеси, готови за употреба, за ритуала преди лягане и за времето за домашни. Използвайте според указанията на етикета."},
    {"slug": "nachalo", "kicker": "първи стъпки", "title": "За начинаещи", "ids": [1, 121, 124],
     "text": "Трите най-популярни масла в малки шишенца, дифузер и базово масло за разреждане. Всичко за първия месец."},
]
QUIZ_IDS = [27, 95, 81, 9, 28, 63, 79, 51, 37, 72, 69, 20, 80, 32, 113, 115, 119, 74, 101, 1, 121]

# ---------------------------------------------------------------------------
TR = dict(zip("абвгдежзийклмнопрстуфхцчшщъьюя",
              ["a","b","v","g","d","e","zh","z","i","y","k","l","m","n","o","p","r","s","t",
               "u","f","h","ts","ch","sh","sht","a","y","yu","ya"]))

def slugify(s):
    s = s.lower().replace("ō", "o").replace("á", "a").replace("&", "i")
    out = "".join(TR.get(c, c) for c in s)
    return re.sub(r"[^a-z0-9]+", "-", out).strip("-")

LATIN_FIX = {
    "DDR": "DDR", "HD": "HD", "CPTG": "CPTG", "CRS": "CRS", "VMZ": "VMz", "VMz": "VMz",
    "GX": "GX", "PB": "PB", "IQ": "IQ", "JR": "Jr", "A2Z": "a2z", "MITO2MAX": "Mito2Max",
    "DIGESTTAB": "DigestTab", "DiGESTTAB": "DigestTab", "CLARYCALM": "ClaryCalm",
    "PASTTENSE": "PastTense", "INTUNE": "InTune", "TERRASHIELD": "TerraShield",
    "AROMATOUCH": "AromaTouch", "ZENGEST": "ZenGest", "TRIEASE": "TriEase",
    "TERRAZYME": "TerraZyme", "SPA": "Spa", "XEO": "xEO", "VEO": "vEO",
    "VMG": "VMG", "EO": "EO", "METAPWR": "MetaPWR", "NMN": "NMN",
}
CYR = re.compile(r"[А-Яа-яЁё]")

def nice(s):
    """Превръща ГЛАВНИ БУКВИ от каталога в четим текст."""
    if not s:
        return s
    s = s.replace("ИЛАНГ - ИЛАНГ", "ИЛАНГ-ИЛАНГ")
    parts = re.split(r"(\s+|[|(),\"„“/+-])", s)
    out, first = [], True
    for w in parts:
        if not w or re.fullmatch(r"\s+|[|(),\"„“/+-]", w):
            out.append(w); continue
        core = w.rstrip("™")
        tm = w[len(core):]
        if "ōTERRA" in core or core in ("xEO", "vEO", "VMz"):
            out.append(w)
        elif CYR.search(core):
            if core.isupper() or core == core.upper():
                core = core.lower()
                if first:
                    core = core[:1].upper() + core[1:]
                if core.lower() == "спа":
                    core = "СПА"
            out.append(core + tm)
        else:
            key = core.upper()
            if key in LATIN_FIX:
                core = LATIN_FIX[key]
            elif key in ("TO", "OF", "AND") and not first:
                core = core.lower()
            elif core.isupper():
                core = core[:1] + core[1:].lower()
            out.append(core + tm)
        first = False
    return "".join(out)

def esc(s):
    return html.escape(s or "", quote=True)

# ---------------------------------------------------------------------------
def load(src):
    prods = json.load(open(os.path.join(src, "products.json"), encoding="utf-8"))
    for p in prods:
        p["slug"] = os.path.splitext(os.path.basename(p["image"]))[0]
        p["dname"] = nice(p["name"])
        p["dtype"] = nice(p["type"])
        p["imgfile"] = os.path.basename(p["image"])
        p["imgsrc"] = os.path.join(src, p["image"])
        cut = os.path.join(src, "izrezani", p["slug"] + ".webp")
        if os.path.exists(cut):  # снимка без бял фон
            p["imgfile"], p["imgsrc"] = p["slug"] + ".webp", cut
        p["touch"] = None
        seen = re.compile(r"\s*Вижте стр\.\s*\d+\s*за\s+(.+?Touch)\s*$")
        nb = []
        for b in p["benefits"]:
            m = seen.search(b)
            if m:
                p["touch"] = m.group(1)
                b = b[:m.start()].strip()
            if b:
                nb.append(b)
        p["benefits"] = nb
    touch = [x for x in prods if x["category"] == "Смеси Touch (рол-он)"]
    for p in prods:
        if p["touch"]:
            key = p["touch"].replace("dōTERRA", "").replace("Touch", "").strip().upper()
            hit = [t for t in touch if t["name"].replace("dōTERRA", "").replace("™", "").strip().upper().split(" (")[0] == key]
            p["touch"] = hit[0] if hit else None
    return prods

# ---------------------------------------------------------------------------
# НОВИНИ: всяка публикация е един .md файл в <папка-с-данни>/novini/
# Горе в файла, между две линии ---, се пишат заглавие, дата и т.н.:
#   ---
#   title: Продукт на месеца
#   date: 2026-12-01
#   summary: Едно изречение за списъка с новини.
#   image: snimki/lavandula.jpg     (по желание, снимка от novini/snimki/)
#   products: 27, 28                (по желание, номера на продукти)
#   ---
#   Текстът на публикацията. Празен ред = нов абзац. ## Подзаглавие, - списък,
#   **удебелен**, [линк](https://...).
MONTHS = ["януари", "февруари", "март", "април", "май", "юни", "юли", "август",
          "септември", "октомври", "ноември", "декември"]

def inline_md(t):
    t = esc(t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", t)
    t = re.sub(r"(?<![*\w])\*(?!\s)(.+?)\*", r"<i>\1</i>", t)
    t = re.sub(r"\[([^\]]+)\]\((https?://[^)\s]+|[\w./#-]+)\)",
               lambda m: f'<a href="{m.group(2)}"' + (' target="_blank" rel="noopener"' if m.group(2).startswith("http") else "") + f'>{m.group(1)}</a>', t)
    return t

def md_to_html(txt):
    out, para, items = [], [], []
    def flush():
        if para: out.append("<p>" + inline_md(" ".join(para)) + "</p>"); para.clear()
        if items: out.append("<ul>" + "".join(f"<li>{inline_md(i)}</li>" for i in items) + "</ul>"); items.clear()
    for line in txt.splitlines():
        l = line.strip()
        if not l: flush(); continue
        m = re.match(r"(#{2,3})\s+(.*)", l)
        if m: flush(); out.append(f"<h{len(m.group(1))}>{inline_md(m.group(2))}</h{len(m.group(1))}>"); continue
        m = re.match(r"[-*]\s+(.*)", l)
        if m:
            if para: flush()
            items.append(m.group(1)); continue
        if items: flush()
        para.append(l)
    flush()
    return "\n".join(out)

def load_news(src, prods):
    d = os.path.join(src, "novini")
    news = []
    if not os.path.isdir(d):
        return news
    for f in sorted(os.listdir(d)):
        if not f.endswith(".md"):
            continue
        raw = open(os.path.join(d, f), encoding="utf-8").read()
        meta, text = {}, raw
        m = re.match(r"---\s*\n(.*?)\n---\s*\n?(.*)", raw, re.S)
        if m:
            text = m.group(2)
            for line in m.group(1).splitlines():
                if ":" in line:
                    k, v = line.split(":", 1)
                    meta[k.strip().lower()] = v.strip().strip('"')
        if meta.get("draft", "").lower() in ("true", "da", "да", "yes"):
            continue
        date = meta.get("date", "")[:10]
        try:
            y, mo, dd = (int(x) for x in date.split("-"))
            date_bg = f"{dd} {MONTHS[mo - 1]} {y}"
        except Exception:
            date_bg = date
        slug = slugify(os.path.splitext(f)[0])
        n = {"slug": slug, "title": meta.get("title", slug), "date": date, "date_bg": date_bg,
             "summary": meta.get("summary", ""), "html": md_to_html(text),
             "example": meta.get("example", "").lower() in ("true", "da", "да", "yes"),
             "products": [int(x) for x in re.findall(r"\d+", meta.get("products", ""))],
             "img": "", "imgsrc": ""}
        img = meta.get("image", "")
        if img and os.path.exists(os.path.join(d, img)):
            n["imgsrc"] = os.path.join(d, img)
            n["img"] = "novini/snimki/" + os.path.basename(img)
        elif n["products"]:
            hit = [p for p in prods if p["id"] == n["products"][0]]
            if hit:
                n["img"] = "images/" + hit[0]["imgfile"]
        news.append(n)
    news.sort(key=lambda n: n["date"], reverse=True)
    return news

class Site:
    def __init__(self, prods, out, preview):
        self.p, self.out, self.preview = prods, out, preview
        self.home = "home.html" if preview else "index.html"
        self.cat_slug = {}
        for gslug, gname, gdesc, cats in GROUPS:
            for c in cats:
                self.cat_slug[c] = slugify(c)
        missing = {p["category"] for p in prods} - set(self.cat_slug)
        assert not missing, missing
        self.by_cat = OrderedDict((c, []) for g in GROUPS for c in g[3])
        for p in prods:
            self.by_cat[p["category"]].append(p)
        for p in prods:  # продукт може да се показва и в още категории (products.json: "also_in")
            for c in p.get("also_in", []):
                self.by_cat[c].append(p)
        self.byid = {p["id"]: p for p in prods}
        self.coll_of = {}  # номер на продукт -> колекции, в които е
        for c in COLLECTIONS:
            bad = [i for i in c[6] if i not in self.byid]
            assert not bad, (c[0], bad)
            for i in c[6]:
                self.coll_of.setdefault(i, []).append(c)

    # -- helpers -------------------------------------------------------------
    def ph(self, key, label):
        v = CONFIG.get(key)
        return esc(v) if v else f'<span class="ph">{esc(label)}</span>'

    def buy_url(self, p=None):
        if p is not None:
            u = CONFIG.get("product_links", {}).get(p["id"])
            if u:
                return u
        return CONFIG["shop_url"]

    def ext_btn(self, url, label, r, fallback, cls="btn"):
        """Бутон към личен линк; ако линкът още липсва, води към обяснителна страница."""
        if url:
            return f'<a class="{cls}" href="{esc(url)}" target="_blank" rel="noopener">{label}</a>'
        return f'<a class="{cls}" href="{r}{fallback}" title="Линкът още не е добавен">{label}</a>'

    def missing_links_note(self, keys=("shop_url",)):
        if all(CONFIG.get(k) for k in keys):
            return ""
        return f'<p class="note"><span class="ph">Тук бутонът ще води към личния линк на {esc(CONFIG["name"])} в dōTERRA, щом го добавим.</span></p>'

    def brand(self):
        return CONFIG["brand"] or CONFIG["name"] or ""

    def to_top(self):
        # Стрелка „най-горе“ (заменя плаващия бутон „Пиши ми“). Без JavaScript е обикновен линк към началото.
        return ('<a class="to-top" href="#" aria-label="Към началото на страницата">'
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" '
                'stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M5.5 11.5 12 5l6.5 6.5"/></svg></a>')

    def page(self, path, title, body, depth, desc="", active=""):
        r = "../" * depth
        brand = self.brand()
        brand_html = esc(brand) if brand else '<span class="ph">Име / марка</span>'
        nav = [(self.home, "Начало", "home"),
               ("masla.html", "Масла от А до Я", "masla"),
               ("nuzhdi.html", "По нужда", "nuzhdi"),
               ("zapochni.html", "Започни оттук", "zapochni"),
               ("nauchi.html", "Научи", "nauchi"),
               ("za-men.html", "За мен", "za-men"),
               ("kontakti.html", "Контакт", "kontakti")]
        cur = ' aria-current="page"'
        navh = (f'<a href="{r}{self.home}"{cur if active == "home" else ""}>Начало</a>'
                + self.mega(r, active == "katalog")
                + f'<a href="{r}kolektsii.html"{cur if active == "kolektsii" else ""}>Колекции</a>'
                + "".join(f'<a href="{r}{h}"{cur if k == active else ""}>{t}</a>' for h, t, k in nav[1:]))
        full_title = f"{title} | {brand}" if brand else title
        shop = CONFIG["shop_url"]
        doc = f"""<!doctype html>
<html lang="bg" data-theme="light">
<meta name="color-scheme" content="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{esc(full_title)}</title>
<meta name="description" content="{esc(desc or CONFIG['tagline'])}">
<link rel="icon" href="{r}assets/favicon.svg{ICON_V}" type="image/svg+xml">
<link rel="icon" href="{r}assets/favicon-32.png{ICON_V}" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="{r}assets/apple-touch-icon.png{ICON_V}">
<meta name="theme-color" content="#fbf3e8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="{SITE_FONTS}">
<link rel="stylesheet" href="{r}assets/style.css?v={_v('style.css')}">
</head>
<body{'' if CONFIG.get("scroll_reveal", True) else ' data-no-reveal'}{'' if CONFIG.get("tilt_cards", True) else ' data-no-tilt'}>
<a class="skip" href="#main">Към съдържанието</a>
<div class="util"><div class="wrap util-in">
  <p>{ICONS["drop"]}<span>С вас е <b>{esc(CONFIG["name"])}</b>, независим консултант на dōTERRA</span></p>
  <div class="util-links"><a href="{r}zapochni.html#test">Кое масло е за мен?</a><a href="{r}nauchi/bezopasnost.html">Безопасна употреба</a>{self.socials(r, "util-soc")}</div>
</div></div>
<header class="top"><div class="wrap top-in">
  <a class="logo{' logo--' + PROFILE['logo_style'] if PROFILE.get('logo_style') else ''}" href="{r}{self.home}">{LOGO_SVG}<span><b>{brand_html}</b><small>с {esc(CONFIG["name"])} · независим консултант на dōTERRA</small></span></a>
  <form class="top-search" action="{r}katalog.html" method="get" role="search"><label class="sr" for="top-q">Търсене на масло или продукт</label><input id="top-q" name="q" type="search" placeholder="Търсете масло: лавандула, мента, рол-он…" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="suggest">{ICONS["search"]}<ul class="suggest" id="suggest" role="listbox" aria-label="Предложения" hidden></ul></form>
  <a class="top-buy top-order" href="{esc(CONFIG["shop_url"])}" target="_blank" rel="noopener" title="Онлайн магазин на dōTERRA с {esc(CONFIG["name"])} като консултант">{ICONS["bag"]}<span>Поръчай</span></a>
  <button class="menu-btn" type="button" aria-expanded="false" aria-controls="nav" id="menu-btn">Меню</button>
</div>
<div class="nav-row"><div class="wrap"><nav id="nav" class="nav">{navh}</nav></div></div>
</header>
<main id="main">
{"" if path == self.home else '<div class="main-deco" aria-hidden="true">' + deco(r, "eucalyptus", "md-euc") + deco(r, "lavender", "md-lav") + deco(r, "lemon", "md-lemon") + '</div>'}
{body}
</main>
<section class="foot-cta photo photo-dark" {self.photo("pishi", r)}><div class="wrap foot-cta-in">
  <div class="fc-me">{self.portrait_html(r, "fc-photo")}<div><p class="script">винаги насреща</p><p class="fc-t">Имате въпрос? Пишете ми, отговарям лично.</p></div></div>
  <div class="actions">{self.viber_btn(r)}{self.socials(r, "big-soc", labels=True)}</div>
</div></section>
<footer class="foot"><div class="wrap foot-in">
  <div class="foot-col">
    <p class="foot-brand">{brand_html}</p>
    <p>{self.ph('name','Име Фамилия')}, независим консултант (Wellness Advocate) на dōTERRA{(', ' + esc(CONFIG['city'])) if CONFIG['city'] else ''}.</p>
    <p>Тел.: {self.ph('phone','телефон')}{(' · Имейл: ' + esc(CONFIG['email'])) if CONFIG['email'] else ''}</p>
    {self.socials(r, "foot-soc")}
  </div>
  <div class="foot-col"><p class="foot-h">Продукти</p>
    {''.join(f'<a href="{r}grupa/{g[0]}.html">{esc(g[1])}</a>' for g in GROUPS)}
    <a href="{r}kolektsii.html">Колекции</a>
    <a href="{r}katalog.html">Целият каталог</a>
  </div>
  <div class="foot-col"><p class="foot-h">Научи</p>
    <a href="{r}nauchi.html">Всички ръководства</a>
    {''.join(f'<a href="{r}nauchi/{g["slug"]}.html">{esc(g["title"])}</a>' for g in GUIDES[:5])}
    <a href="{r}masla.html">Масла от А до Я</a>
    <a href="{r}nuzhdi.html">Масла по нужда</a>
  </div>
  <div class="foot-col"><p class="foot-h">{esc(CONFIG["name"])}</p>
    <a href="{r}za-men.html">За мен</a>
    <a href="{r}kontakti.html">Контакт</a>
    <a href="{r}poveritelnost.html">Поверителност</a>
  </div>
  <div class="legal">
    <p>Това е личен сайт на независим консултант и не е официален сайт на dōTERRA. dōTERRA, CPTG Certified Pure Tested Grade и имената на продуктите са търговски марки на dōTERRA Holdings, LLC.</p>
    <p>Информацията тук е с образователна цел и не е медицински съвет. Продуктите не са предназначени да диагностицират, лекуват или предотвратяват заболявания. При бременност, кърмене, хронични състояния или прием на лекарства се консултирайте с лекар.</p>
  </div>
</div></footer>
{self.to_top()}
<script src="{r}assets/search-index.js?v={self.idx_v}"></script>
<script src="{r}assets/site.js?v={_v('site.js')}"></script>
</body>
</html>
"""
        full = os.path.join(self.out, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8") as f:
            f.write(doc)

    def card(self, p, r):
        """Карта на продукт: снимка, име, аромат или вид, линк към описанието."""
        meta = " · ".join(x for x in [p["dtype"], p["size"]] if x)
        latin = f'<span class="latin">{esc(p["latin_name"])}</span>' if p["latin_name"] else ""
        url = f'{r}produkti/{p["slug"]}.html'
        info = OILINFO.get(p["id"])
        fam = f'<span class="card-fam fam-{info["f"]}">{esc(FAM_NAME[info["f"]])}</span>' if info else ""
        kw = " ".join([p["category"], p["description"]] + p["benefits"] + p.get("uses", [])).lower()
        return (f'<article class="card" data-cat="{esc(self.cat_slug[p["category"]])}" data-k="{esc(kw)}">'
                f'<a class="card-img" href="{url}" tabindex="-1" aria-hidden="true"><img src="{r}images/{p["imgfile"]}" alt="" loading="lazy"></a>'
                f'<div class="card-body"><a class="card-name" href="{url}">{esc(p["dname"])}</a>{latin}'
                f'<span class="card-meta">{esc(meta)}</span>'
                f'<div class="card-foot">{fam}<a class="card-more" href="{url}">Прочетете</a></div></div></article>')

    # -- нови общи блокове (редизайн в стила на магазина) ---------------------
    def socials(self, r, cls, labels=False):
        items = []
        if CONFIG.get("instagram"):
            items.append((CONFIG["instagram"], "instagram", "Instagram", "@" + CONFIG["instagram"].rstrip("/").rsplit("/", 1)[-1]))
        if CONFIG.get("facebook"):
            items.append((CONFIG["facebook"], "facebook", "Facebook", CONFIG["name"] + " във Facebook"))
        vu = self.viber_url()
        if vu and not labels:
            items.append((vu, "viber", "Viber", ""))
        out = []
        for u, ic, name, sub in items:
            ext = "" if u.startswith("viber:") else ' target="_blank" rel="noopener"'
            if labels:
                out.append(f'<a class="soc soc-{ic}" href="{esc(u)}"{ext}>{ICONS[ic]}<span><b>{name}</b><small>{esc(sub)}</small></span></a>')
            else:
                out.append(f'<a class="soc soc-{ic}" href="{esc(u)}"{ext} aria-label="{name}">{ICONS[ic]}</a>')
        return f'<div class="{cls}">{"".join(out)}</div>' if out else ""

    def photo(self, key, r):
        """Фонова снимка за секция: отделно кадриране за компютър (-w) и телефон (-m)."""
        return f'data-photo="{key}"'

    def portrait_html(self, r, cls):
        photo = CONFIG.get("photo")
        inner = (f'<img src="{r}{esc(photo)}" alt="{esc(CONFIG["name"])}">' if photo
                 else f'<span class="ph">Снимка</span>')
        return f'<span class="{cls}">{inner}</span>'

    def mega(self, r, current):
        cols = []
        for gslug, gname, gdesc, cats in GROUPS:
            links = "".join(f'<a href="{r}kategoriya/{self.cat_slug[c]}.html">{esc(c)}</a>' for c in cats)
            cols.append(f'<div class="mega-col"><a class="mega-h" href="{r}grupa/{gslug}.html">{esc(gname)}</a>{links}</div>')
        me = (f'<div class="mega-me">{self.portrait_html(r, "mm-photo")}<b>Искате да научите повече?</b>'
              f'<span>Разгледайте маслата по аромат и по нужда, или прочетете ръководствата.</span>'
              f'<a href="{r}kolektsii.html">Колекции →</a><a href="{r}masla.html">Масла от А до Я →</a><a href="{r}nuzhdi.html">Масла по нужда →</a><a href="{r}nauchi.html">Научи →</a></div>')
        return (f'<div class="mega-wrap"><button type="button" class="mega-btn" aria-expanded="false"'
                f'{" data-current" if current else ""}>Продукти{ICONS["down"]}</button>'
                f'<div class="mega"><div class="mega-in">{"".join(cols)}{me}</div>'
                f'<a class="mega-all" href="{r}katalog.html">Целият каталог: {len(self.p)} продукта →</a></div></div>')

    def rail(self, items_html, cls="rail"):
        """Хоризонтална лента със стрелки (като слайдерите в магазина)."""
        return (f'<div class="rail-wrap"><button type="button" class="rail-btn prev" aria-label="Назад">{ICONS["chevl"]}</button>'
                f'<div class="{cls}">{items_html}</div>'
                f'<button type="button" class="rail-btn next" aria-label="Напред">{ICONS["chev"]}</button></div>')

    # -- pages ---------------------------------------------------------------
    # -- общи блокове --------------------------------------------------------------
    def viber_url(self):
        num = re.sub(r"[^\d+]", "", CONFIG.get("viber") or CONFIG.get("phone") or "")
        if not num:
            return ""
        if not num.startswith("+"):
            num = "+359" + num.lstrip("0")
        return "viber://chat?number=" + num.replace("+", "%2B")

    def viber_btn(self, r, cls="btn viber", label="Пиши ми във Viber"):
        u = self.viber_url()
        if u:
            return f'<a class="{cls}" href="{u}">{label}</a>'
        return f'<a class="{cls}" href="{r}kontakti.html" title="Номерът още не е добавен">{label}</a>'

    def bundle(self, b, r):
        byid = {p["id"]: p for p in self.p}
        items = [byid[i] for i in b["ids"] if i in byid]
        imgs = "".join(f'<img src="{r}images/{p["imgfile"]}" alt="" loading="lazy">' for p in items[:3])
        lis = "".join(f'<li><a href="{r}produkti/{p["slug"]}.html">{esc(p["dname"])}</a>'
                      f'{(" <small>" + esc(p["size"]) + "</small>") if p["size"] else ""}</li>' for p in items)
        return (f'<article class="bundle" id="{b["slug"]}"><div class="bundle-imgs">{imgs}</div>'
                f'<div class="bundle-txt"><p class="script kick">{ICONS[BUNDLE_ICON.get(b["slug"], "leaf")]}{esc(b["kicker"])}</p><h3 class="h3">{esc(b["title"])}</h3>'
                f'<p>{esc(b["text"])}</p><ul class="bundle-list">{lis}</ul>'
                f'<div class="actions"><a class="btn ghost" href="{r}kontakti.html#pitane">Питай ме</a></div></div></article>')

    def testimonials(self):
        t = CONFIG.get("testimonials") or []
        if t:
            cards = "".join(f'<figure class="quote"><blockquote>„{esc(x["text"])}“</blockquote><figcaption>{esc(x["name"])}</figcaption></figure>' for x in t)
        else:
            cards = "".join(f'<figure class="quote"><blockquote><span class="ph">Отзив от клиент {i}: 1–3 изречения с нейни думи.</span></blockquote><figcaption><span class="ph">Име, град</span></figcaption></figure>' for i in (1, 2, 3))
        return f'<div class="quotes">{cards}</div>'

    def lead_form(self, r, kind="narachnik"):
        if kind == "narachnik":
            return f"""
<form class="lead-form" name="narachnik" method="POST" data-netlify="true" data-done="{r}assets/narachnik.pdf">
  <input type="hidden" name="form-name" value="narachnik">
  <label><span>Име</span><input name="ime" autocomplete="given-name" required></label>
  <label><span>Имейл или Viber номер</span><input name="kontakt" required placeholder="you@mail.bg или 0888 123 456"></label>
  <label class="check"><input type="checkbox" name="saglasie" required> <span>Съгласен/на съм {esc(CONFIG["name"])} да ми пише с идеи и промоции. Мога да се откажа по всяко време.</span></label>
  <button class="btn" type="submit">Изпрати ми наръчника</button>
  <p class="form-msg" role="status" hidden></p>
</form>"""
        return f"""
<form class="lead-form" name="sreshta" method="POST" data-netlify="true">
  <input type="hidden" name="form-name" value="sreshta">
  <label><span>Име</span><input name="ime" autocomplete="name" required></label>
  <label><span>Телефон, Viber или имейл</span><input name="kontakt" required></label>
  <label><span>Кога ви е удобно?</span><select name="koga"><option>Сутрин</option><option>Следобед</option><option>Вечер</option><option>През уикенда</option></select></label>
  <label><span>Как предпочитате да се срещнем?</span><select name="nachin"><option>Онлайн разговор</option><option>Телефон / Viber</option><option>На живо</option></select></label>
  <label><span>Въпрос или бележка (по желание)</span><textarea name="belezhka" rows="3"></textarea></label>
  <label class="check"><input type="checkbox" name="saglasie" required> <span>Съгласен/на съм {esc(CONFIG["name"])} да се свърже с мен за срещата.</span></label>
  <button class="btn" type="submit">Запази среща</button>
  <p class="form-msg" role="status" hidden></p>
</form>"""

    def guide_block(self, r):
        return f"""
<section class="guide"><div class="wrap guide-in">
  <div class="guide-cover" aria-hidden="true">{deco(r, "lavender", "gc-lav")}{deco(r, "blossom", "gc-bl")}<span class="script">подарък</span><b>5 малки ритуала с етерични масла</b><small>наръчник за начинаещи</small></div>
  <div class="guide-txt">
    <p class="eyebrow">Безплатен наръчник</p>
    <h2>5 малки ритуала с етерични масла</h2>
    <p>Кратък PDF наръчник: как се използват маслата безопасно, 5 лесни ритуала за сутрин, вечер и дома, и с кои 3 масла е добре да започнете.</p>
    {self.lead_form(r)}
  </div>
</div></section>"""

    # -- начална страница -----------------------------------------------------------
    def build_home(self):
        r = ""
        byid = {p["id"]: p for p in self.p}
        tiles = []
        for gslug, gname, gdesc, cats in GROUPS:
            items = list({p["id"]: p for c in cats for p in self.by_cat[c]}.values())
            imgs = "".join(f'<img src="images/{p["imgfile"]}" alt="" loading="lazy">' for p in items[:3])
            tiles.append(f'<a class="tile" href="grupa/{gslug}.html"><span class="tile-imgs">{imgs}</span>'
                         f'<span class="tile-txt"><b>{esc(gname)}</b><span>{esc(gdesc)}</span>'
                         f'<span class="count">{len(items)} продукта</span></span></a>')
        news = self.news[:3]
        news_h = (f"""
<section class="wrap block">
  <div class="head-row"><h2>Новини и малки ритуали</h2><a href="novini.html">Всички публикации →</a></div>
  <div class="posts">{''.join(self.post_card(n, r) for n in news)}</div>
</section>""" if news else "")
        photo = CONFIG.get("photo")
        portrait = (f'<img src="{esc(photo)}" alt="{esc(CONFIG["name"])}">' if photo else '<span class="ph">Снимка</span>')

        # промо карти (като банерите в началото на магазина)
        promos = [("peach", "за начало", "Първите масла у дома", "Кои масла е добре да имате първо и за какво се използва всяко.",
                   "nauchi/parvite-masla.html", "Прочетете", byid[28]["imgfile"])]
        promos.append(("lav", "по нужда", "Спокойна вечер", "Масла и идеи за отпускане в края на деня.",
                       "nuzhda/vecher.html", "Вижте маслата", byid[81]["imgfile"]))
        promos.append(("sage", "научи", "Какво са етеричните масла", "Откъде идват, как се добиват и защо стигат няколко капки.",
                       "nauchi/kakvo-sa-eterichnite-masla.html", "Прочетете", byid[27]["imgfile"]))
        promo_h = "".join(
            f'<a class="promo promo-{c}" href="{h}"><span class="promo-txt"><span class="script">{esc(k)}</span>'
            f'<b>{esc(t)}</b><span>{esc(d)}</span><span class="promo-go">{esc(go)} →</span></span>'
            f'{f"""<img src="images/{img}" alt="" loading="lazy">""" if img else ""}</a>'
            for c, k, t, d, h, go, img in promos)

        fav_h = self.rail("".join(self.card(byid[i], r) for i in TOP10 if i in byid), "rail cards-rail")
        lines = []
        for c in COLLECTIONS:
            items = self.coll_items(c)
            imgs = "".join(f'<img src="images/{p["imgfile"]}" alt="">' for p in self.coll_cover(c, 2))
            lines.append(f'<a class="line line-{c[3]}" href="kolektsiya/{c[0]}.html"><span class="line-imgs">{imgs}</span>'
                         f'<span class="line-txt"><b>{esc(c[2])}</b><small>{len(items)} продукта</small></span></a>')
        lines_h = self.rail("".join(lines), "rail lines-rail")

        body = f"""
<section class="hero me-hero hero-photo" {self.photo("hero", r)}><div class="wrap hero-in">
  <div class="hero-txt">
    <p class="script">{esc(CONFIG["tagline"] if CONFIG.get("hero_tagline") else self.brand())}</p>
    <h1>Здравейте, аз съм {esc(CONFIG['name'])}.<br>Тук ще научите всичко за етеричните масла.</h1>
    <p class="lead">Как ухае всяко масло, как се използва безопасно, с какво се съчетава и кое е подходящо за вас. Без сложни думи и без да е нужно да разбирате от масла.</p>
    <div class="actions"><a class="btn" href="nauchi.html"{' data-magnet' if CONFIG.get("magnetic_hero", True) else ''}>Започнете да учите</a><a class="btn ghost" href="masla.html">Масла от А до Я</a></div>
    {f'<div class="hero-follow"><span>Последвайте ме:</span>{self.socials(r, "hero-soc", labels=True)}</div>' if (CONFIG.get("instagram") or CONFIG.get("facebook")) else ''}
  </div>
  <div class="me-photo">
    {deco(r, "lavender", "h-lav")}{deco(r, "lemon", "h-lemon")}{deco(r, "mint", "h-mint")}{deco(r, "drop", "h-drop")}
    <div class="portrait">{portrait}</div>
    <div class="me-badge"><b>{esc(CONFIG['name'])}</b><span>Независим консултант на dōTERRA</span></div>
  </div>
</div></section>

<section class="wrap promos">{promo_h}</section>

<section class="wrap block">
  <div class="helps">
    <div>{ICONS["drop"]}<b>Всяко масло подробно</b><span>Аромат, от кое растение е, как се използва, с какво се съчетава и на какво да внимавате.</span></div>
    <div>{ICONS["book"]}<b>Ръководства за начинаещи</b><span>Начини на употреба, разреждане по възраст, безопасност и любими комбинации за дифузер.</span></div>
    <div>{ICONS["chat"]}<b>Лично от {esc(CONFIG["name"])}</b><span>Имате въпрос? Пишете ми, отговарям лично.</span></div>
  </div>
</section>

<section class="wrap block">
  <div class="head-row"><div><p class="script">моят избор</p><h2>Любимите масла на {esc(CONFIG["name"])}</h2></div><a href="zapochni.html#top10">Защо ги избрах →</a></div>
  {fav_h}
</section>

<section class="wrap block">
  <div class="head-row"><div><p class="script">колекции</p><h2>Разгледайте по колекция</h2></div><a href="kolektsii.html">Всички колекции →</a></div>
  {lines_h}
</section>

<section class="photo" {self.photo("nuzhdi-home", r)}><div class="wrap block">
  <div class="head-row"><div><p class="script">по нужда</p><h2>Какво искате да почувствате?</h2></div><a href="nuzhdi.html">Всички нужди →</a></div>
  {self.need_tiles(r)}
</div></section>

<section class="band"><div class="wrap block">
  <div class="head-row"><div><p class="script">научи</p><h2>Ръководства за етеричните масла</h2></div><a href="nauchi.html">Всички ръководства →</a></div>
  {self.guide_cards(r, GUIDES[:6])}
</div></section>

<section class="band photo" {self.photo("test", r)}><div class="wrap block start">
  <div class="start-txt">
    <p class="script">започнете оттук</p>
    <h2>Не знаете кое масло да изберете?</h2>
    <p class="lead">Отговорете на 4 кратки въпроса и ще ви предложа 3 продукта, подходящи за вас. Отнема по-малко от минута.</p>
    <div class="actions"><a class="btn" href="zapochni.html#test">Направи теста</a><a class="btn ghost" href="zapochni.html#top10">Топ 10 масла</a></div>
  </div>
  <div class="start-imgs" aria-hidden="true">{deco(r, "orange", "s-orange")}{deco(r, "mint", "s-mint")}{''.join(f'<img src="images/{byid[i]["imgfile"]}" alt="">' for i in [28, 27, 37, 51])}</div>
</div></section>

<section class="wrap block">
  <div class="head-row"><h2>Готови комплекти</h2><a href="zapochni.html#komplekti">Всички комплекти →</a></div>
  <p class="lead">Масла, които работят добре заедно, по повод.</p>
  <div class="bundles">{''.join(self.bundle(b, r) for b in BUNDLES[:2])}</div>
</section>




{news_h}



<section class="wrap block">
  <div class="head-row"><h2>Всички продукти</h2><a href="katalog.html">Всички {len(self.p)} продукта →</a></div>
  <div class="tiles">{''.join(tiles)}</div>
</section>
"""
        self.page(self.home, "Етерични масла с " + CONFIG["name"], body, 0, active="home")

    # -- започни оттук ----------------------------------------------------------------
    def build_start(self):
        r = ""
        byid = {p["id"]: p for p in self.p}
        top = [byid[i] for i in TOP10]
        top_h = "".join(
            f'<li><a class="top-item" href="produkti/{p["slug"]}.html"><span class="top-img"><img src="images/{p["imgfile"]}" alt="" loading="lazy"></span>'
            f'<span><b>{esc(p["dname"])}</b><span>{esc(TOP10_WHY[p["id"]])}</span></span></a></li>' for p in top)
        qdata = {str(p["id"]): {"n": p["dname"], "s": p["slug"], "i": p["imgfile"], "m": " · ".join(x for x in [p["dtype"], p["size"]] if x)}
                 for p in self.p if p["id"] in QUIZ_IDS}
        quiz_json = json.dumps({"p": qdata, "viber": self.viber_url() or "kontakti.html"}, ensure_ascii=False)
        body = f"""
<section class="photo photo-head" {self.photo("zapochni", r)}><div class="wrap block">
  <p class="eyebrow">Започнете оттук</p>
  <h1>С какво да започна?</h1>
  <p class="lead">Три лесни начина да откриете своите масла. Изберете един:</p>
  <div class="tiles"><a href="#test"><b>1</b><span>Кратък тест</span><small>2 минути</small></a><a href="#top10"><b>2</b><span>Моят топ 10</span><small>любимите ми</small></a><a href="#komplekti"><b>3</b><span>Комплекти</span><small>по повод</small></a></div>
  <div class="actions">{self.viber_btn(r)}</div>
</div></section>

<section class="quiz-sec" id="test"><div class="wrap block quiz-layout">
  <div class="quiz-intro">
    <p class="script">кратък тест</p>
    <h2>Кое масло е за вас?</h2>
    <p>Отговорете на 4 лесни въпроса и ще ви предложа 3 масла, с които да започнете.</p>
    <ul class="quiz-perks"><li>4 въпроса</li><li>под 1 минута</li><li>3 масла за вас</li></ul>
    <p class="quiz-me">{f'<img src="{esc(CONFIG["photo"])}" alt="">' if CONFIG.get("photo") else ''}<span>Не сте сигурни? <a href="{esc(self.viber_url() or "kontakti.html")}">Пишете ми</a> и ще изберем заедно.</span></p>
    <img class="quiz-deco" src="assets/ill/lavender.svg" alt="" aria-hidden="true">
  </div>
  <div class="quiz" id="quiz" data-quiz='{esc(quiz_json)}'>
    <noscript><p>Тестът има нужда от JavaScript. Пишете ми и ще ви помогна лично.</p></noscript>
  </div>
</div></section>

<section class="wrap block" id="top10">
  <p class="script">моят избор</p>
  <h2>Топ 10 масла за начало</h2>
  <p class="lead">Маслата, които използвам най-често у дома и които препоръчвам на всеки, който тепърва започва.</p>
  <ol class="top10">{top_h}</ol>
  <div class="actions"><a class="btn" href="masla.html">Масла от А до Я</a><a class="btn ghost" href="nauchi.html">Научи повече</a></div>
</section>

<section class="wrap block" id="komplekti">
  <p class="script">готови комплекти</p>
  <h2>Комплекти по повод</h2>
  <div class="bundles">{''.join(self.bundle(b, r) for b in BUNDLES)}</div>
  <p class="note">Комплектите са мой подбор на масла, които работят добре заедно, а не официални пакети на dōTERRA.</p>
</section>"""
        self.page("zapochni.html", "Започнете оттук", body, 0,
                  desc="Тест „Кое масло е за вас“, топ 10 масла за начало и готови комплекти.", active="zapochni")

    # -- работи с мен -----------------------------------------------------------------
    def build_gift(self):
        r = ""
        body = f"""
<section class="wrap block">
  <p class="eyebrow">Подарък</p>
  <h1>Безплатен наръчник</h1>
</section>
{self.guide_block(r)}"""
        self.page("podarak.html", "Безплатен наръчник", body, 0, desc="Безплатен наръчник „5 малки ритуала с етерични масла“.")

    def build_catalog(self):
        r = ""
        chips = ['<button type="button" class="chip" aria-pressed="true" data-f="">Всички</button>']
        sections = []
        for gslug, gname, _, cats in GROUPS:
            for c in cats:
                cs = self.cat_slug[c]
                chips.append(f'<button type="button" class="chip" aria-pressed="false" data-f="{cs}">{esc(nice(c) if c.isupper() else c)}</button>')
                sections.append(f'<section class="cat-sec" data-sec="{cs}"><div class="head-row"><h2>{esc(c)}</h2>'
                                f'<a href="kategoriya/{cs}.html">{len(self.by_cat[c])} продукта →</a></div>'
                                f'<div class="grid">{"".join(self.card(p, r) for p in self.by_cat[c])}</div></section>')
        body = f"""
<section class="wrap block">
  <p class="eyebrow">Каталог</p>
  <h1>Всички продукти</h1>
  <div class="filters">
    <label class="search"><span class="sr">Търсене</span><input id="q" type="search" placeholder="Търсене: лавандула, рол-он, Deep Blue…" autocomplete="off"></label>
    <div class="chips" id="chips">{''.join(chips)}</div>
  </div>
  <div id="results" hidden><p class="res-head" id="res-head" aria-live="polite"></p><div class="grid" id="res-main"></div>
    <p class="res-sub" id="res-sub" hidden></p><div class="grid" id="res-more"></div></div>
  <p class="empty" id="empty" hidden>Няма намерени продукти. Опитайте с друга дума, на кирилица или латиница, например „лавандула“ или „lavender“.</p>
  {''.join(sections)}
</section>"""
        self.page("katalog.html", "Каталог на продуктите", body, 0,
                  desc="Пълен каталог на продуктите dōTERRA с описания на български.", active="katalog")

    def build_groups(self):
        for gslug, gname, gdesc, cats in GROUPS:
            r = "../"
            secs = "".join(
                f'<section class="cat-sec"><div class="head-row"><h2>{esc(c)}</h2>'
                f'<a href="{r}kategoriya/{self.cat_slug[c]}.html">{len(self.by_cat[c])} продукта →</a></div>'
                f'<div class="grid">{"".join(self.card(p, r) for p in self.by_cat[c])}</div></section>'
                for c in cats)
            body = f"""
<section class="wrap block">
  <nav class="crumbs" aria-label="Навигация"><a href="{r}{self.home}">Начало</a> / <a href="{r}katalog.html">Каталог</a></nav>
  <h1>{esc(gname)}</h1><p class="lead">{esc(gdesc)}</p>
  {secs}
</section>"""
            self.page(f"grupa/{gslug}.html", gname, body, 1, desc=gdesc, active="katalog")

    def build_categories(self):
        for gslug, gname, gdesc, cats in GROUPS:
            for c in cats:
                r = "../"
                body = f"""
<section class="wrap block">
  <nav class="crumbs" aria-label="Навигация"><a href="{r}{self.home}">Начало</a> / <a href="{r}grupa/{gslug}.html">{esc(gname)}</a></nav>
  <h1>{esc(c)}</h1>
  <div class="grid">{"".join(self.card(p, r) for p in self.by_cat[c])}</div>
</section>"""
                self.page(f"kategoriya/{self.cat_slug[c]}.html", c, body, 1, active="katalog")

    # -- колекции ------------------------------------------------------------------
    def coll_items(self, c):
        """Продуктите на колекцията, без повтарящи се (в каталога някои продукти са по два пъти)."""
        seen, out = set(), []
        for i in c[6]:
            p = self.byid[i]
            k = (p["dname"], p["dtype"], p["size"])
            if k not in seen:
                seen.add(k)
                out.append(p)
        return out

    def coll_cover(self, c, n=3):
        """До n снимки за корицата, без еднакви (някои продукти в каталога споделят една обща снимка)."""
        seen, out = set(), []
        for p in self.coll_items(c):
            h = hashlib.md5(open(p["imgsrc"], "rb").read()).hexdigest()
            if h not in seen:
                seen.add(h)
                out.append(p)
        return out[:n]

    def coll_card(self, c, r):
        slug, sec, name, tone, short = c[:5]
        items = self.coll_items(c)
        imgs = "".join(f'<img src="{r}images/{p["imgfile"]}" alt="" loading="lazy">' for p in self.coll_cover(c))
        return (f'<a class="coll coll-{tone}" href="{r}kolektsiya/{slug}.html"><span class="coll-imgs">{imgs}</span>'
                f'<span class="coll-txt"><b>{esc(name)}</b><span>{esc(short)}</span>'
                f'<span class="coll-go">{len(items)} продукта →</span></span></a>')

    def build_collections(self):
        secs = []
        for ss, sname, sdesc in COLL_SECTIONS:
            cards = "".join(self.coll_card(c, "") for c in COLLECTIONS if c[1] == ss)
            secs.append(f'<section class="block coll-sec" id="{ss}"><div class="head-row"><div><h2>{esc(sname)}</h2>'
                        f'<p class="lead">{esc(sdesc)}</p></div></div><div class="colls">{cards}</div></section>')
        jump = "".join(f'<a class="chip-link" href="#{ss}">{ICONS[COLL_ICON[ss]]}{esc(sname)}</a>' for ss, sname, _ in COLL_SECTIONS)
        body = f"""
<section class="photo photo-head" {self.photo("kolektsii", "")}><div class="wrap block">
  <p class="eyebrow">Колекции</p>
  <h1>Колекции на продуктите</h1>
  <p class="lead">Продуктите на dōTERRA, събрани около една смес или една цел. Така виждате на едно място всичко от любимата си серия, от маслото до лосиона и рол-она.</p>
</div></section>
<section class="wrap block">
  <div class="chip-links coll-jump">{jump}</div>
  {''.join(secs)}
  <p class="note">Търсите конкретен вид продукт? Вижте <a href="katalog.html">целия каталог</a> по категории или <a href="masla.html">маслата от А до Я</a>.</p>
</section>"""
        self.page("kolektsii.html", "Колекции на продуктите", body, 0,
                  desc="Колекции на dōTERRA: On Guard, Deep Blue, Serenity, Air, рол-он Touch, за деца, Veráge, HD Clear, СПА и още.",
                  active="kolektsii")
        for c in COLLECTIONS:
            r = "../"
            slug, sec, name, tone, short, intro = c[:6]
            items = self.coll_items(c)
            others = "".join(f'<a class="chip-link" href="{o[0]}.html">{esc(o[2])}</a>' for o in COLLECTIONS if o[0] != slug)
            sname = next(x[1] for x in COLL_SECTIONS if x[0] == sec)
            body = f"""
<section class="wrap block">
  <nav class="crumbs" aria-label="Навигация"><a href="{r}{self.home}">Начало</a> / <a href="{r}kolektsii.html">Колекции</a> / <a href="{r}kolektsii.html#{sec}">{esc(sname)}</a></nav>
  <div class="coll-head coll-{tone}">
    <div class="coll-head-txt"><p class="eyebrow">Колекция · {len(items)} продукта</p><h1>{esc(name)}</h1><p class="lead">{esc(intro)}</p></div>
    <div class="coll-head-imgs" aria-hidden="true">{''.join(f'<img src="{r}images/{p["imgfile"]}" alt="">' for p in self.coll_cover(c))}</div>
  </div>
  <div class="grid">{"".join(self.card(p, r) for p in items)}</div>
  <p class="note">Описанията са по официалния каталог на dōTERRA. Информацията е с образователна цел и не е медицински съвет.</p>
  <h2 class="h3">Други колекции</h2><div class="chip-links">{others}</div>
</section>"""
            self.page(f"kolektsiya/{slug}.html", f"Колекция {name}", body, 1, desc=short, active="kolektsii")

    # -- информация за маслата ---------------------------------------------------
    def oil_link(self, i, r):
        p = self.byid.get(i)
        if not p:
            return ""
        return f'<a class="pair" href="{r}produkti/{p["slug"]}.html"><img src="{r}images/{p["imgfile"]}" alt="" loading="lazy"><span>{esc(p["dname"])}</span></a>'

    def oil_info_html(self, p, r):
        info = OILINFO.get(p["id"])
        if not info:
            return ""
        fam = FAM_NAME[info["f"]]
        uses = "".join(
            f'<div class="use">{ICONS[USES[k][1]]}<b>{USES[k][0]}</b><span>{esc(USES[k][2])}</span></div>'
            for k in "ATK" if k in info["u"])
        pairs = "".join(self.oil_link(i, r) for i in info["pair"] if i != p["id"])
        needs = {k: (t, ic) for k, t, ic, _ in NEEDS}
        need_h = "".join(f'<a class="chip-link" href="{r}nuzhda/{n}.html">{ICONS[needs[n][1]]}{esc(needs[n][0])}</a>'
                         for n in info["n"] if n in needs)
        safety = [SAFETY[k] for k in info["s"]] + GENERAL_SAFETY
        emo = EMO.get(p["id"])
        return f"""
  <section class="oil-info">
    <div class="oil-grid">
      <div class="oil-card aroma"><p class="script">аромат</p>
        <p class="oil-aroma">{esc(info["a"])}</p>
        <p><a class="fam-tag fam-{info["f"]}" href="{r}masla.html#{info["f"]}">{esc(fam)}</a></p>
        <p class="small"><b>Произход:</b> {esc(info["part"])}</p>
      </div>
      <div class="oil-card tip"><p class="script">идея от {esc(CONFIG["name"])}</p><p>{esc(info["tip"])}</p>
        {f'<p class="emo"><b>В ароматерапията:</b> {esc(emo)}</p>' if emo else ''}
      </div>
    </div>
    <h2 class="h3">Как се използва</h2>
    <div class="uses">{uses}</div>
    <p class="small">Повече в ръководствата <a href="{r}nauchi/nachini-na-upotreba.html">Начини на употреба</a> и <a href="{r}nauchi/razrezhdane.html">Как да разреждам</a>.</p>
    {f'<h2 class="h3">Подходящо за</h2><div class="chip-links">{need_h}</div>' if need_h else ''}
    {f'<h2 class="h3">Съчетава се добре с</h2><div class="pairs">{pairs}</div>' if pairs else ''}
    <div class="safety"><h2 class="h3">{ICONS["star"]}Безопасност</h2><ul>{"".join(f"<li>{esc(x)}</li>" for x in safety)}</ul></div>
  </section>"""

    def extra_html(self, p):
        """Употреби, указания, предупреждения и състав от страницата на продукта в магазина на dōTERRA."""
        out = []
        if p.get("uses"):
            out.append('<h2 class="h3">Как се използва</h2><ul class="bens">' + "".join(f"<li>{esc(u)}</li>" for u in p["uses"]) + "</ul>")
        for key, title in (("directions", "Указания за употреба"), ("warnings", "Предупреждения"), ("ingredients", "Пълен състав")):
            if p.get(key):
                out.append(f'<details class="more"><summary>{title}</summary><p>{esc(p[key])}</p></details>')
        return "\n      ".join(out)

    def build_products(self):
        gof = {c: g for g in GROUPS for c in g[3]}
        for p in self.p:
            r = "../"
            g = gof[p["category"]]
            cs = self.cat_slug[p["category"]]
            info = OILINFO.get(p["id"])
            facts = []
            if p["dtype"]: facts.append(("Вид", esc(p["dtype"])))
            if p["latin_name"]: facts.append(("Растение", f'<i class="latin">{esc(p["latin_name"])}</i>'))
            if info: facts.append(("Ароматна група", f'<a href="{r}masla.html#{info["f"]}">{esc(FAM_NAME[info["f"]])}</a>'))
            if p["size"]: facts.append(("Разфасовка", esc(p["size"])))
            facts.append(("Категория", f'<a href="{r}kategoriya/{cs}.html">{esc(p["category"])}</a>'))
            colls = self.coll_of.get(p["id"], [])
            if colls:
                facts.append(("Колекция", ", ".join(f'<a href="{r}kolektsiya/{c[0]}.html">{esc(c[2])}</a>' for c in colls)))
            facts_h = "".join(f"<div><dt>{k}</dt><dd>{v}</dd></div>" for k, v in facts)
            bens = "".join(f"<li>{esc(b)}</li>" for b in p["benefits"])
            ben_title = "Включва" if p["category"] == "Комплекти и колекции" or p["description"].rstrip().endswith(":") else "Какво казва каталогът"
            desc = esc(p["description"]) if p["description"] else ""
            related = [x for x in self.by_cat[p["category"]] if x["id"] != p["id"]][:4]
            rel_h = (f'<section class="block"><h2>Още от „{esc(p["category"])}“</h2><div class="grid">'
                     f'{"".join(self.card(x, r) for x in related)}</div></section>') if related else ""
            title = p["dname"] + (f" – {p['dtype'].lower()}" if p["dtype"] else "")
            meta_desc = ((info["a"] + " " if info else "") + (p["description"] or p["dname"]))[:155]
            body = f"""
<article class="wrap block product">
  <nav class="crumbs" aria-label="Навигация"><a href="{r}{self.home}">Начало</a> / <a href="{r}grupa/{g[0]}.html">{esc(g[1])}</a> / <a href="{r}kategoriya/{cs}.html">{esc(p['category'])}</a></nav>
  <div class="prod">
    <div class="prod-img"><img src="{r}images/{p['imgfile']}" alt="{esc(p['dname'])}"></div>
    <div class="prod-txt">
      {f'<p class="eyebrow">{esc(p["dtype"])}</p>' if p["dtype"] else ''}
      <h1>{esc(p['dname'])}</h1>
      {f'<p class="latin big">{esc(p["latin_name"])}</p>' if p["latin_name"] else ''}
      {f'<p class="desc">{desc}</p>' if desc else ''}
      {f'<h2 class="h3">{ben_title}</h2><ul class="bens">{bens}</ul>' if bens else ''}
      {f'<p class="touch-link">Има и рол-он версия: <a href="{r}produkti/{p["touch"]["slug"]}.html">{esc(p["touch"]["dname"])} Touch</a></p>' if p["touch"] else ''}
      {self.extra_html(p)}
      <dl class="facts">{facts_h}</dl>
      <div class="ask-box">{self.portrait_html(r, "ask-photo")}<span><b>Имате въпрос за това масло?</b><small>Пишете на {esc(CONFIG["name"])}, отговаря лично.</small></span><a class="btn ghost" href="{r}kontakti.html#pitane">Попитайте</a></div>
    </div>
  </div>
  {self.oil_info_html(p, r)}
  <p class="note">Описанието от каталога е по официалния каталог на dōTERRA. Информацията е с образователна цел и не е медицински съвет.</p>
  {rel_h}
</article>"""
            self.page(f"produkti/{p['slug']}.html", title, body, 1, desc=meta_desc, active="katalog")

    # -- научи / А-Я / по нужда ---------------------------------------------------
    def need_tiles(self, r):
        out = []
        for slug, title, ic, intro in NEEDS:
            ids = [i for i, v in OILINFO.items() if slug in v["n"]]
            imgs = "".join(f'<img src="{r}images/{self.byid[i]["imgfile"]}" alt="" loading="lazy">' for i in ids[:3] if i in self.byid)
            out.append(f'<a class="need need-{slug}" href="{r}nuzhda/{slug}.html"><span class="need-ic">{ICONS[ic]}</span>'
                       f'<b>{esc(title)}</b><span class="need-imgs">{imgs}</span><small>{len(ids)} масла и смеси</small></a>')
        return f'<div class="needs">{"".join(out)}</div>'

    def guide_cards(self, r, guides):
        return '<div class="guides">' + "".join(
            f'<a class="guide-card" href="{r}nauchi/{g["slug"]}.html"><span class="gc-ic">{ICONS[g["icon"]]}</span>'
            f'<b>{esc(g["title"])}</b><span>{esc(g["lead"])}</span><span class="promo-go">Прочетете →</span></a>'
            for g in guides) + '</div>'

    def guide_body(self, blocks):
        out = []
        for kind, val in blocks:
            if kind == "p": out.append(f"<p>{val}</p>")
            elif kind == "h": out.append(f"<h2>{esc(val)}</h2>")
            elif kind == "ul": out.append("<ul>" + "".join(f"<li>{x}</li>" for x in val) + "</ul>")
            elif kind == "tip": out.append(f'<p class="guide-tip">{ICONS["leaf"]}<span>{esc(val)}</span></p>')
            elif kind == "table":
                head, *rows = val
                out.append('<div class="tbl"><table><thead><tr>' + "".join(f"<th>{esc(h)}</th>" for h in head) + "</tr></thead><tbody>"
                           + "".join("<tr>" + "".join(f"<td>{esc(c)}</td>" for c in row) + "</tr>" for row in rows) + "</tbody></table></div>")
        return "\n".join(out)

    def build_learn(self):
        body = f"""
<section class="photo photo-head" {self.photo("nauchi", "")}><div class="wrap block">
  <p class="eyebrow">Научи</p>
  <h1>Всичко за етеричните масла</h1>
  <p class="lead">Кратки ръководства: какво са маслата, как се използват, разреждат и ползват безопасно у дома.</p>
</div></section>
<section class="wrap block">
  {self.guide_cards("", GUIDES)}
</section>
<section class="band"><div class="wrap block">
  <div class="head-row"><div><p class="script">по нужда</p><h2>Масла по нужда</h2></div><a href="nuzhdi.html">Всички →</a></div>
  {self.need_tiles("")}
</div></section>
<section class="wrap block">
  <div class="head-row"><div><p class="script">по аромат</p><h2>Ароматни групи</h2></div><a href="masla.html">Масла от А до Я →</a></div>
  <div class="fams">{''.join(f'<a class="fam fam-{k}" href="masla.html#{k}"><b>{esc(n)}</b><span>{esc(d)}</span></a>' for k, n, d in FAMILIES)}</div>
</section>"""
        self.page("nauchi.html", "Научи за етеричните масла", body, 0,
                  desc="Ръководства за етеричните масла: употреба, разреждане, безопасност, дифузер, качество.", active="nauchi")
        for i, g in enumerate(GUIDES):
            r = "../"
            others = [x for x in GUIDES if x is not g][:3]
            oils = "".join(self.oil_row(self.byid[o], r) for o in g.get("oils", []) if o in self.byid)
            body = f"""
<article class="wrap block narrow guide-page">
  <nav class="crumbs" aria-label="Навигация"><a href="{r}{self.home}">Начало</a> / <a href="{r}nauchi.html">Научи</a></nav>
  <p class="eyebrow">{ICONS[g["icon"]]} Ръководство</p>
  <h1>{esc(g["title"])}</h1>
  <p class="lead">{esc(g["lead"])}</p>
  <div class="prose">{self.guide_body(g["body"])}</div>
  {f'<div class="oil-rows">{oils}</div>' if oils else ''}
  <p class="note">Информацията е с образователна цел и не е медицински съвет.</p>
</article>
<section class="wrap block"><h2>Прочетете още</h2>{self.guide_cards(r, others)}</section>"""
            self.page(f"nauchi/{g['slug']}.html", g["title"], body, 1, desc=g["lead"], active="nauchi")

    def oil_row(self, p, r):
        info = OILINFO.get(p["id"], {})
        emo = EMO.get(p["id"])
        aroma = f'<i>{esc(info["a"])}</i>' if info else ""
        sub = emo or info.get("tip", "")
        sub_h = f'<small>{esc(sub)}</small>' if sub else ""
        return (f'<a class="oil-row" href="{r}produkti/{p["slug"]}.html"><img src="{r}images/{p["imgfile"]}" alt="" loading="lazy">'
                f'<span><b>{esc(p["dname"])}{" <em>рол-он</em>" if p["category"] == "Смеси Touch (рол-он)" else ""}</b>{aroma}{sub_h}</span></a>')

    def build_az(self):
        r = ""
        oils = [p for p in self.p if p["category"] in ("Единични етерични масла", "Смеси от етерични масла", "Смеси Touch (рол-он)", "Колекция за деца")
                and p["id"] in OILINFO]
        oils.sort(key=lambda p: (p["dname"].replace("dōTERRA", "").strip(" ™").lower(), p["category"]))
        chips = ['<button type="button" class="chip" aria-pressed="true" data-fam="">Всички</button>'] + [
            f'<button type="button" class="chip fam-{k}" aria-pressed="false" data-fam="{k}">{esc(n)}</button>' for k, n, _ in FAMILIES]
        rows = []
        for p in oils:
            info = OILINFO[p["id"]]
            rows.append(f'<li data-fam="{info["f"]}" data-cat="{esc(p["category"])}">{self.oil_row(p, r)}'
                        f'<span class="az-meta"><span class="fam-tag fam-{info["f"]}">{esc(FAM_NAME[info["f"]])}</span>'
                        f'<small>{esc(p["dtype"] or p["category"])}</small></span></li>')
        body = f"""
<section class="photo photo-head" {self.photo("masla", "")}><div class="wrap block">
  <p class="eyebrow">Енциклопедия</p>
  <h1>Масла от А до Я</h1>
  <p class="lead">{len(oils)} масла и смеси по азбучен ред. Изберете ароматна група или отворете масло, за да научите повече за него.</p>
</div></section>
<section class="wrap block">
  <div class="chips" id="fam-chips">{''.join(chips)}</div>
  <p class="fam-desc" id="fam-desc" aria-live="polite"></p>
  <ul class="az" id="az">{''.join(rows)}</ul>
</section>
<script>
(function(){{
  var D={json.dumps({k: d for k, _, d in FAMILIES}, ensure_ascii=False)};
  var chips=document.querySelectorAll('#fam-chips .chip'), items=document.querySelectorAll('#az li'), desc=document.getElementById('fam-desc');
  function set(f){{
    chips.forEach(function(c){{c.setAttribute('aria-pressed', c.dataset.fam===f?'true':'false');}});
    items.forEach(function(li){{li.hidden = !!f && li.dataset.fam!==f;}});
    desc.textContent = f ? D[f] : '';
  }}
  chips.forEach(function(c){{c.addEventListener('click',function(){{set(c.dataset.fam); history.replaceState(null,'',c.dataset.fam?'#'+c.dataset.fam:location.pathname);}});}});
  var h=location.hash.slice(1); if(D[h]) set(h);
}})();
</script>"""
        self.page("masla.html", "Етерични масла от А до Я", body, 0,
                  desc="Всички етерични масла и смеси на dōTERRA от А до Я: аромат, употреба, съчетания и безопасност.", active="masla")

    def build_needs(self):
        body = f"""
<section class="photo photo-head" {self.photo("nuzhdi", "")}><div class="wrap block">
  <p class="eyebrow">По нужда</p>
  <h1>Масла по нужда</h1>
  <p class="lead">Започнете от това, което искате да почувствате. Във всяка група има масла с кратко описание на аромата.</p>
</div></section>
<section class="wrap block">
  {self.need_tiles("")}
</section>"""
        self.page("nuzhdi.html", "Масла по нужда", body, 0, desc="Етерични масла по нужда: спокойна вечер, енергия, свеж дом, кожа, масаж и още.", active="nuzhdi")
        for slug, title, ic, intro in NEEDS:
            r = "../"
            ids = [p["id"] for p in self.p if p["id"] in OILINFO and slug in OILINFO[p["id"]]["n"]]
            singles = [self.byid[i] for i in ids if self.byid[i]["category"] == "Единични етерични масла"]
            blends = [self.byid[i] for i in ids if self.byid[i]["category"] != "Единични етерични масла"]
            extra = [self.byid[i] for i in NEED_EXTRA.get(slug, []) if i in self.byid]
            sec = lambda h, ps: (f'<section class="block"><h2>{h}</h2><div class="oil-rows">{"".join(self.oil_row(p, r) for p in ps)}</div></section>' if ps else "")
            extra_h = (f'<section class="block"><h2>Може да ви е полезно</h2><div class="grid">{"".join(self.card(p, r) for p in extra)}</div></section>' if extra else "")
            others = "".join(f'<a class="chip-link" href="{n[0]}.html">{ICONS[n[2]]}{esc(n[1])}</a>' for n in NEEDS if n[0] != slug)
            body = f"""
<section class="wrap block">
  <nav class="crumbs" aria-label="Навигация"><a href="{r}{self.home}">Начало</a> / <a href="{r}nuzhdi.html">По нужда</a></nav>
  <p class="eyebrow">{ICONS[ic]} По нужда</p>
  <h1>{esc(title)}</h1>
  <p class="lead">{esc(intro)}</p>
  {sec("Единични масла", singles)}
  {sec("Смеси и рол-он", blends)}
  {extra_h}
  <p class="note">Преди да започнете, прочетете <a href="{r}nauchi/bezopasnost.html">правилата за безопасна употреба</a> и <a href="{r}nauchi/razrezhdane.html">как да разреждате</a>.</p>
  <h2 class="h3">Други нужди</h2><div class="chip-links">{others}</div>
</section>"""
            self.page(f"nuzhda/{slug}.html", title, body, 1, desc=intro, active="nuzhdi")

    def build_static(self):
        links = []
        if CONFIG["phone"]: links.append(f'<li><b>Телефон</b><a href="tel:{re.sub(r"[^0-9+]", "", CONFIG["phone"])}">{esc(CONFIG["phone"])}</a></li>')
        else: links.append('<li><b>Телефон</b><span class="ph">телефон</span></li>')
        if CONFIG["viber"] or CONFIG["phone"]: links.append(f'<li><b>Viber</b><span class="sel">{esc(CONFIG["viber"] or CONFIG["phone"])}</span></li>')
        if CONFIG["email"]: links.append(f'<li><b>Имейл</b><span class=sel>{esc(CONFIG["email"])}</span></li>')
        for k, lab in (("facebook", "Facebook"), ("instagram", "Instagram")):
            links.append(f'<li><b>{lab}</b>' + (f'<a href="{esc(CONFIG[k])}" target="_blank" rel="noopener">{esc(CONFIG[k])}</a>' if CONFIG[k] else f'<span class="ph">линк към {lab}</span>') + '</li>')
        body = f"""
<section class="wrap block narrow">
  <p class="eyebrow">Контакт</p>
  <h1>Свържете се с мен</h1>
  <h2 id="pitane" class="h3">Пишете ми</h2>
  <p>Пишете ми, ако имате въпрос за някое масло, как се използва или с какво да започнете. Отговарям лично.</p>
  <div class="actions">{self.viber_btn("")}</div>
  <ul class="contact">{''.join(links)}</ul>
  {f'<p class="note">Ако решите да се регистрирате в dōTERRA, можете да го направите <a href="{esc(CONFIG["enroll_url"])}" target="_blank" rel="noopener">с моя линк</a> (номер {esc(CONFIG["referral_id"])}).</p>' if CONFIG["enroll_url"] else ''}
</section>"""
        self.page("kontakti.html", "Контакт", body, 0, active="kontakti")

        body = f"""
<section class="about-hero"><div class="wrap about-hero-in">
  <div class="about-stage">
    <div class="portrait about-portrait">{f'<img src="{esc(CONFIG["photo"])}" alt="{esc(CONFIG["name"])}">' if CONFIG.get("photo") else '<span class="ph">Ваша снимка</span>'}</div>
    <p class="about-badge">{ICONS["drop"]}<span>Независим консултант<br>на dōTERRA</span></p>
  </div>
  <div class="about-txt">
    <p class="eyebrow">За мен</p>
    <h1 class="about-name"><span class="about-hi">Здравейте, аз съм</span>{self.ph('name','Име Фамилия')}</h1>
    <p class="about-role script">„{esc(CONFIG["tagline"])}“</p>
    <p class="lead">Помагам на хората да открият етеричните масла спокойно и безопасно, с лично отношение към всеки въпрос.</p>
    <div class="actions">{self.viber_btn("")}<a class="btn ghost" href="kontakti.html">Други начини за връзка</a></div>
  </div>
</div></section>
<section class="wrap block narrow about-body">
  <h2>Какво мога да направя за вас</h2>
  <ul class="bens">
    <li>Да ви помогна да изберете продукти според вашите нужди и бюджет.</li>
    <li>Да ви разкажа за аромата и употребата на всяко масло.</li>
    <li>Да ви дам идеи и рецепти за безопасна ежедневна употреба.</li>
  </ul>
  {('<h2>Последвайте ме</h2>\n  <p>Във Facebook и Instagram споделям идеи, рецепти и промоциите на месеца.</p>\n  ' + self.socials("", "big-soc", labels=True)) if (CONFIG.get("instagram") or CONFIG.get("facebook")) else ''}
</section>"""
        self.page("za-men.html", "За мен", body, 0, active="za-men")

        body = f"""
<section class="wrap block narrow">
  <h1>Политика за поверителност</h1>
  <p><span class="ph">Този текст е шаблон и трябва да се прегледа. Ако сайтът няма форма за контакт, бисквитки за анализ или бюлетин, политиката може да е кратка.</span></p>
  <h2 class="h3">Администратор на лични данни</h2>
  <p>{self.ph('name','Име Фамилия')}, {('имейл: ' + esc(CONFIG['email'])) if CONFIG['email'] else ('тел.: ' + self.ph('phone','телефон'))}.</p>
  <h2 class="h3">Какви данни обработваме</h2>
  <p>Само данните, които ни изпратите сами по телефон{', имейл' if CONFIG['email'] else ', Viber'} или социални мрежи (име, телефон{', имейл' if CONFIG['email'] else ''}), с цел да отговорим на запитването ви. Поръчките се обработват от dōTERRA в техния онлайн магазин по тяхната политика за поверителност.</p>
  <h2 class="h3">Бисквитки</h2>
  <p>Сайтът не използва бисквитки за проследяване. Шрифтовете се зареждат от Google Fonts.</p>
  <h2 class="h3">Вашите права</h2>
  <p>Имате право на достъп, корекция и изтриване на данните си, както и право на жалба до Комисията за защита на личните данни (www.cpdp.bg).</p>
</section>"""
        self.page("poveritelnost.html", "Политика за поверителност", body, 0)


    # -- пазаруване и членство ---------------------------------------------------
    def post_card(self, n, r):
        img = (f'<span class="post-img"><img src="{r}{n["img"]}" alt="" loading="lazy"></span>' if n["img"] else "")
        tag = '<span class="ph">пример</span> ' if n["example"] else ""
        return (f'<a class="post" href="{r}novini/{n["slug"]}.html">{img}<span class="post-body">'
                f'<time datetime="{n["date"]}">{esc(n["date_bg"])}</time>'
                f'<b>{tag}{esc(n["title"])}</b><span>{esc(n["summary"])}</span></span></a>')

    def build_news(self):
        r = ""
        cards = "".join(self.post_card(n, r) for n in self.news)
        body = f"""
<section class="wrap block">
  <p class="eyebrow">Новини</p>
  <h1>Новини, промоции и идеи</h1>
  <p class="lead">Промоции на месеца, нови продукти, събития и малки ритуали за всеки ден.</p>
  {f'<div class="posts">{cards}</div>' if cards else '<p class="empty">Все още няма публикации.</p>'}
</section>"""
        self.page("novini.html", "Новини", body, 0, desc="Новини, промоции и идеи с етерични масла.", active="novini")
        byid = {p["id"]: p for p in self.p}
        for n in self.news:
            r = "../"
            prods = [byid[i] for i in n["products"] if i in byid]
            prod_h = (f'<section class="block"><h2>Продукти от публикацията</h2><div class="grid">'
                      f'{"".join(self.card(x, r) for x in prods)}</div></section>') if prods else ""
            img = f'<img class="post-hero" src="{r}{n["img"]}" alt="">' if n["img"] else ""
            ex = (f'<p class="note"><span class="ph">Това е примерна публикация. {esc(CONFIG["name"])} ще я замени със своя.</span></p>'
                  if n["example"] else "")
            body = f"""
<article class="wrap block narrow post-page">
  <nav class="crumbs" aria-label="Навигация"><a href="{r}{self.home}">Начало</a> / <a href="{r}novini.html">Новини</a></nav>
  <time datetime="{n["date"]}" class="eyebrow">{esc(n["date_bg"])}</time>
  <h1>{esc(n["title"])}</h1>
  {ex}
  {img}
  <div class="prose">{n["html"]}</div>
  <div class="actions"><a class="btn ghost" href="{r}novini.html">Още новини</a><a class="btn ghost" href="{r}nauchi.html">Научи повече за маслата</a></div>
  {prod_h}
</article>"""
            self.page(f"novini/{n['slug']}.html", n["title"], body, 1, desc=n["summary"], active="novini")

    def make_guide(self, assets_src, img_out):
        """Прави assets/narachnik.pdf (нужни са Node.js и Playwright)."""
        import subprocess, tempfile
        here = os.path.join(os.path.dirname(assets_src), "narachnik")
        byid = {p["id"]: p for p in self.p}
        ph = '<span class="ph">{}</span>'
        data = {"text": {"brand": esc(self.brand()), "name": esc(CONFIG["name"]),
                         "instagram": esc(CONFIG["instagram"].replace("https://www.", "")) or ph.format("Instagram"),
                         "viber": esc(CONFIG.get("viber") or CONFIG.get("phone")) or ph.format("номер"),
                         "site": esc(CONFIG["site_url"].replace("https://", "")) or ph.format("адрес на сайта")},
                "img": {str(i): byid[i]["imgfile"] for i in (20, 27, 28, 37, 79)}}
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False)
        try:
            subprocess.run(["node", os.path.join(here, "make_pdf.js"), img_out,
                            os.path.join(self.out, "assets", "narachnik.pdf"), f.name], check=True, timeout=120)
        except Exception as e:
            print("ВНИМАНИЕ: наръчникът (PDF) не беше направен:", e)
        finally:
            os.unlink(f.name)

    def build_assets(self, assets_src, data_src):
        os.makedirs(os.path.join(self.out, "assets"), exist_ok=True)
        icons = ("favicon-32.png", "favicon-48.png", "apple-touch-icon.png", "icon-512.png")
        for f in ("style.css", "site.js", "favicon.svg") + icons:
            shutil.copy(os.path.join(assets_src, f), os.path.join(self.out, "assets", f))
        if PROFILE.get("colors"):
            for f in ("style.css", "favicon.svg"):
                p = os.path.join(self.out, "assets", f)
                with open(p, encoding="utf-8") as fh:
                    t = recolor(fh.read())
                with open(p, "w", encoding="utf-8") as fh:
                    fh.write(t)
            # PNG иконките: същото завъртане на оттенъка, пиксел по пиксел
            from PIL import Image
            for f in icons:
                p = os.path.join(self.out, "assets", f)
                im = Image.open(p).convert("RGBA")
                cache, px = {}, im.load()
                for y in range(im.size[1]):
                    for x in range(im.size[0]):
                        r_, g_, b_, a_ = px[x, y]
                        k = (r_, g_, b_)
                        if k not in cache:
                            h = recolor("#%02x%02x%02x" % k)
                            cache[k] = tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
                        px[x, y] = cache[k] + (a_,)
                im.save(p)
        if PROFILE.get("logo_dir"):  # иконките на собственото лого са вече в точните цветове
            for f in ("favicon.svg",) + icons:
                shutil.copy(os.path.join(PROFILE["_dir"], PROFILE["logo_dir"], f), os.path.join(self.out, "assets", f))
        # favicon.ico в корена — браузърите го търсят там по подразбиране
        from PIL import Image
        Image.open(os.path.join(self.out, "assets", "favicon-48.png")).save(os.path.join(self.out, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)])
        if PROFILE.get("photo"):
            shutil.copy(os.path.join(PROFILE["_dir"], PROFILE["photo"]), os.path.join(self.out, CONFIG["photo"]))
        elif CONFIG.get("photo", "").startswith("assets/"):
            src = os.path.join(assets_src, CONFIG["photo"][len("assets/"):])
            if os.path.exists(src):
                shutil.copy(src, os.path.join(self.out, CONFIG["photo"]))
        # Индекс за търсачката в горната лента (зарежда се като скрипт, за да работи и без сървър)
        idx = [{"u": p["slug"], "n": p["dname"], "a": SEARCH_ALIAS.get(p["id"], ""), "l": p["latin_name"],
                "m": " · ".join(x for x in [p["dtype"], p["size"]] if x), "c": p["category"], "i": p["imgfile"]}
               for p in self.p]
        js = "window.KAPKA_IDX=" + json.dumps(idx, ensure_ascii=False, separators=(",", ":")) + ";\n"
        with open(os.path.join(self.out, "assets", "search-index.js"), "w", encoding="utf-8") as f:
            f.write(js)
        self.idx_v = hashlib.md5(js.encode("utf-8")).hexdigest()[:8]
        bg = os.path.join(self.out, "assets", "bg")
        if os.path.isdir(bg):
            shutil.rmtree(bg)
        shutil.copytree(os.path.join(assets_src, "bg"), bg)
        ill = os.path.join(self.out, "assets", "ill")
        if os.path.isdir(ill):
            shutil.rmtree(ill)
        shutil.copytree(os.path.join(assets_src, "ill"), ill)
        if PROFILE.get("colors"):
            for f in ("drop.svg", "blossom.svg"):  # капката и цветчето следват основния цвят
                p = os.path.join(ill, f)
                with open(p, encoding="utf-8") as fh:
                    t = recolor(fh.read())
                with open(p, "w", encoding="utf-8") as fh:
                    fh.write(t)
        img_out = os.path.join(self.out, "images")
        os.makedirs(img_out, exist_ok=True)
        for p in self.p:
            shutil.copy(p["imgsrc"], os.path.join(img_out, p["imgfile"]))
        for n in self.news:
            if n.get("imgsrc"):
                os.makedirs(os.path.join(self.out, "novini", "snimki"), exist_ok=True)
                shutil.copy(n["imgsrc"], os.path.join(self.out, n["img"]))
        if CONFIG["site_url"]:
            base = CONFIG["site_url"].rstrip("/")
            urls = [f"{base}/"] + [f"{base}/{u}" for u in ["katalog.html", "masla.html", "nuzhdi.html", "nauchi.html", "za-men.html", "kontakti.html"]]
            urls += [f"{base}/novini/{n['slug']}.html" for n in self.news]
            urls += [f"{base}/grupa/{g[0]}.html" for g in GROUPS]
            urls += [f"{base}/kolektsii.html"] + [f"{base}/kolektsiya/{c[0]}.html" for c in COLLECTIONS]
            urls += [f"{base}/nauchi/{g['slug']}.html" for g in GUIDES]
            urls += [f"{base}/nuzhda/{n[0]}.html" for n in NEEDS]
            urls += [f"{base}/kategoriya/{s}.html" for s in self.cat_slug.values()]
            urls += [f"{base}/produkti/{p['slug']}.html" for p in self.p]
            with open(os.path.join(self.out, "sitemap.xml"), "w", encoding="utf-8") as f:
                f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
                f.write("".join(f"<url><loc>{esc(u)}</loc></url>\n" for u in urls))
                f.write("</urlset>\n")
            if not self.preview:
                # GitHub Pages: собствен домейн
                with open(os.path.join(self.out, "CNAME"), "w", encoding="utf-8") as f:
                    f.write(base.split("://", 1)[-1] + "\n")
                with open(os.path.join(self.out, "robots.txt"), "w", encoding="utf-8") as f:
                    f.write(f"User-agent: *\nAllow: /\nSitemap: {base}/sitemap.xml\n")


def main():
    src, out = sys.argv[1], sys.argv[2]
    preview = "--preview" in sys.argv
    if "--profile" in sys.argv:
        load_profile(sys.argv[sys.argv.index("--profile") + 1])
    here = os.path.dirname(os.path.abspath(__file__))
    prods = load(src)
    if CONFIG.get("site_3d"):
        from site3d import Site3D
        s = Site3D(prods, out, preview)
    else:
        s = Site(prods, out, preview)
    s.news = []  # секцията „Новини“ е махната (2026-11-29); load_news остава за бъдеща употреба
    s.build_assets(os.path.join(here, "assets"), src)
    s.build_home(); s.build_catalog(); s.build_groups(); s.build_categories(); s.build_collections()
    s.build_products(); s.build_static()
    s.build_start()
    s.build_learn(); s.build_az(); s.build_needs()
    for old in ("stani-chlen.html", "raboti-s-men.html", "novini.html", "podarak.html", "assets/narachnik.pdf"):  # махнати страници
        if os.path.exists(os.path.join(out, old)):
            os.remove(os.path.join(out, old))
    if os.path.isdir(os.path.join(out, "novini")):
        shutil.rmtree(os.path.join(out, "novini"))
    print("ok", len(prods), "products ->", out)

if __name__ == "__main__":
    main()
