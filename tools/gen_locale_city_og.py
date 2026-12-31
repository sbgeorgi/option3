"""Share pictures for pt/*, es/* and the best-time-to-visit city pages (B50689b).

static/og/og-pt.jpg, og-es.jpg: static/og-nomadswipe.jpg with its words in that language.
static/og/cities/<slug>.jpg: the licensed photo in static/ns/hero, cropped to 1200x630, author and licence printed on it.
Rewrites the picture address in those pages. Idempotent. Run from anywhere: python -X utf8 tools/gen_locale_city_og.py
"""
import glob, json, os, re
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
OLD = "static/og-nomadswipe.jpg"
FONTS = os.environ.get("NS_FONT_DIR", "C:/Windows/Fonts")
CITIES = "abu-dhabi athens budapest buenos-aires chicago lisbon new-york-city".split()
TEXT = {"pt": (["Planeje sua viagem", "para qualquer", "cidade, grátis"], "Deslize, salve lugares e veja tudo no mapa."),
        "es": (["Planea tu viaje", "a cualquier", "ciudad, gratis"], "Desliza, guarda lugares y míralos en el mapa.")}


def font(name, size): return ImageFont.truetype(os.path.join(FONTS, name), size)


def locale_card(lang):
    img = Image.open(OLD).convert("RGB")
    px, (x0, x1) = img.load(), (50, 632)  # clean columns left and right of the English words
    for y in range(145, 410):
        a, b = px[x0, y], px[x1, y]
        for x in range(x0, x1):
            px[x, y] = tuple(round(p + (q - p) * (x - x0) / (x1 - x0)) for p, q in zip(a, b))
    d = ImageDraw.Draw(img)
    x = 64
    for ch in "NOMADSWIPE":
        f = font("segoeuib.ttf", 24)
        d.text((x, 118), ch, font=f, fill=(255, 220, 228)); x += d.textlength(ch, font=f) + 3
    lines, sub = TEXT[lang]
    for i, ln in enumerate(lines):
        d.text((64, 166 + i * 68), ln, font=font("georgiab.ttf", 56), fill="white")
    d.text((64, 392), sub, font=font("segoeui.ttf", 26), fill=(255, 225, 232))
    img.save(f"static/og/og-{lang}.jpg", quality=88, optimize=True)


def city_card(slug, c):
    src = Image.open(f"static/ns/hero/{slug}-1600.jpg").convert("RGB")
    h = round(src.width * 630 / 1200); top = (src.height - h) // 2
    img = src.crop((0, top, src.width, top + h)).resize((1200, 630), Image.LANCZOS)
    f, t = font("segoeui.ttf", 18), f"Photo: {c['author']}, {c['licence']}, cropped"
    w = ImageDraw.Draw(img).textlength(t, font=f)
    shade = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(shade).rectangle((1200 - w - 24, 598, 1200, 630), fill=(0, 0, 0, 150))
    img = Image.alpha_composite(img.convert("RGBA"), shade).convert("RGB")
    ImageDraw.Draw(img).text((1200 - w - 12, 601), t, font=f, fill="white")
    img.save(f"static/og/cities/{slug}.jpg", quality=85, optimize=True)


def swap(path, new):
    s = open(path, encoding="utf-8", newline="").read()
    if OLD in s: open(path, "w", encoding="utf-8", newline="").write(s.replace(OLD, new))


if __name__ == "__main__":
    os.makedirs("static/og/cities", exist_ok=True)
    credits = json.load(open("static/ns/hero/credits.json", encoding="utf-8"))
    for slug in CITIES:
        city_card(slug, credits[slug]); swap(f"best-time-to-visit/{slug}.html", f"static/og/cities/{slug}.jpg")
    for lang in TEXT:
        locale_card(lang)
        for p in glob.glob(f"{lang}/**/*.html", recursive=True): swap(p, f"static/og/og-{lang}.jpg")
