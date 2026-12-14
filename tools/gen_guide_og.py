"""Per-guide 1200x630 share cards (B39df07).

Writes static/og/guides/<slug>.jpg for every alternatives/*.html (except the hub index.html)
and points og:image, twitter:image and the Article JSON-LD image at it. Idempotent.
Card = badge, title (og:title), verdict line (og:description, clipped to 3 lines), city photo
from static/ns/photos when the slug names a city, else the phone art from static/og-nomadswipe.jpg.
Fonts: Georgia Bold + Segoe UI from the Windows font folder (Newsreader/Inter ship only as woff2).
Run from the repo root:  python -X utf8 tools/gen_guide_og.py [--check]
"""
import glob, html, os, re, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://nomadswipe.com"
OLD = SITE + "/static/og-nomadswipe.jpg"
OUT = os.path.join(ROOT, "static", "og", "guides")
FONTS = os.environ.get("NS_FONT_DIR", "C:/Windows/Fonts")
W, H, SPLIT = 1200, 630, 720
CITY_PHOTO = [("nyc", "high-line"), ("athens", "acropolis-museum"), ("buenos-aires", "malba"),
              ("lisbon", "oceanario")]  # first keyword found in the slug wins


def badge_for(slug):
    if "-vs-" in slug: return "COMPARISON"
    if "itinerary" in slug or "-day" in slug or "2-days" in slug: return "ITINERARY"
    if "alternative" in slug or slug.startswith(("apps-like", "websites-like", "free-sites-like")): return "ALTERNATIVES"
    if slug.startswith("is-") or "worth-it" in slug or "reliable" in slug: return "VERDICT"
    if slug.startswith("what-happened"): return "WHAT HAPPENED"
    if slug.startswith(("how-", "does-", "tutorial")): return "HOW-TO"
    return "TRAVEL GUIDE"


def font(name, size): return ImageFont.truetype(os.path.join(FONTS, name), size)


def wrap(draw, text, fnt, width):
    lines, cur = [], ""
    for w in text.split():
        t = (cur + " " + w).strip()
        if draw.textlength(t, font=fnt) <= width or not cur: cur = t
        else: lines.append(cur); cur = w
    return lines + ([cur] if cur else [])


def meta(s, prop):
    m = re.search(r'<meta (?:property|name)="%s" content="([^"]*)"' % re.escape(prop), s)
    return html.unescape(m.group(1)) if m else ""


def card(slug, title, desc):
    img = Image.new("RGB", (W, H))
    top, bot = (200, 49, 80), (150, 24, 54)
    d = ImageDraw.Draw(img)
    for y in range(H):  # vertical crimson gradient, same family as og-nomadswipe.jpg
        d.line([(0, y), (W, y)], fill=tuple(int(a + (b - a) * y / H) for a, b in zip(top, bot)))
    photo = next((p for k, p in CITY_PHOTO if k in slug), None)
    if photo:
        src = Image.open(os.path.join(ROOT, "static", "ns", "photos", photo + "-1200.webp")).convert("RGB")
        sc = max((W - SPLIT) / src.width, H / src.height)  # cover the panel
        src = src.resize((round(src.width * sc), round(src.height * sc)), Image.LANCZOS)
        x0, y0 = (src.width - (W - SPLIT)) // 2, (src.height - H) // 2
        img.paste(src.crop((x0, y0, x0 + W - SPLIT, y0 + H)), (SPLIT, 0))
    else:
        img.paste(Image.open(os.path.join(ROOT, "static", "og-nomadswipe.jpg")).convert("RGB").crop((SPLIT, 0, W, H)), (SPLIT, 0))
    d = ImageDraw.Draw(img)
    x, mw = 64, SPLIT - 64 - 48
    d.text((x, 56), "NOMADSWIPE", font=font("segoeuib.ttf", 24), fill=(255, 220, 228))
    bf = font("segoeuib.ttf", 22); b = badge_for(slug); bw = d.textlength(b, font=bf) + 32
    d.rounded_rectangle((x, 110, x + bw, 110 + 40), 20, fill=(255, 255, 255))
    d.text((x + 16, 118), b, font=bf, fill=(150, 24, 54))
    for size in range(60, 33, -2):  # largest title size that fits 4 lines
        tf = font("georgiab.ttf", size); lines = wrap(d, title, tf, mw)
        if len(lines) <= 4: break
    y = 176
    for ln in lines:
        d.text((x, y), ln, font=tf, fill=(255, 255, 255)); y += int(size * 1.18)
    vf = font("segoeui.ttf", 27)
    vl = wrap(d, desc.strip(), vf, mw)
    if len(vl) > 3: vl = vl[:3]; vl[-1] = vl[-1].rstrip(".,; ") + "..."
    y = max(y + 14, H - 56 - 38 * len(vl))
    for ln in vl:
        d.text((x, y), ln, font=vf, fill=(255, 232, 237)); y += 38
    return img


def main(check=False):
    os.makedirs(OUT, exist_ok=True)
    n = 0
    for f in sorted(glob.glob(os.path.join(ROOT, "alternatives", "*.html"))):
        slug = os.path.basename(f)[:-5]
        if slug == "index": continue
        s = open(f, encoding="utf-8", newline="").read()
        url = "%s/static/og/guides/%s.jpg" % (SITE, slug)
        if not check:
            card(slug, re.sub(r"\s*\|\s*NomadSwipe$", "", meta(s, "og:title")), meta(s, "og:description")) \
                .save(os.path.join(OUT, slug + ".jpg"), quality=80, optimize=True, progressive=True)
        t = s.replace(OLD, url)
        nl = "\r\n" if "\r\n" in t else "\n"
        # a few pages lack twitter:image / the whole twitter block / the Article image: add them
        if 'name="twitter:image"' not in t:
            tag = '<meta name="twitter:image" content="%s">' % url
            if 'name="twitter:card"' in t:
                t = t.replace('<meta name="twitter:card" content="summary_large_image">', '<meta name="twitter:card" content="summary_large_image">' + nl + tag, 1)
            else:
                t = re.sub(r'(<meta property="og:image" content="[^"]*">)', lambda m: m.group(1) + nl + '<meta name="twitter:card" content="summary_large_image">' + nl + tag, t, count=1)
        if '"image"' not in t:
            t = re.sub(r'(\n([ \t]*)"headline": "[^\r\n]*,\r?)(?=\n)', lambda m: m.group(1) + "\n" + m.group(2) + '"image": "%s",' % url + ("\r" if m.group(1).endswith("\r") else ""), t, count=1)
        if t != s and not check: open(f, "w", encoding="utf-8", newline="").write(t)
        n += 1
        if check:
            assert t.count(url) >= 2, (slug, t.count(url))  # og:image + twitter:image at least
    print("guides:", n)


if __name__ == "__main__":
    main("--check" in sys.argv)
