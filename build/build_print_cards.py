"""Print cards (Bac8af0): one A6 page per deck city at /print/<city>.html, and a "Print this card" link in the footer of
that city's itinerary page. Cities with a host guest card (data/host-card-places.json) also get a "Hosting guests?" link to it. The browser makes the PDF (@page size A6); the QR is an inline SVG made with segno.

QR target: https://nomadswipe.com/go/app/print/<city>?d=<city>. /go/app/<placement>/<slug> is the site's counted,
device-routed link (netlify/edge-functions/go.js); ?d= opens the app on that city, only for cities in static/ns/dest.js KNOWN. Deck cities and counts come from data/city-places-2026-12.json.

Usage (from the site root): python -X utf8 build/build_print_cards.py     (rerun is safe: cards are rewritten, footer link added once)
"""
import glob
import html
import json
import os
import re
import sys
import unicodedata

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DECK = os.path.join(ROOT, "data", "city-places-2026-12.json")
ALIAS = {"new-york-city": ["5-days-in-nyc-itinerary"]}  # itinerary pages whose file name does not start with the city slug
HOST_CITIES = os.path.join(ROOT, "data", "host-card-places.json")
LINK = '<a href="/print/{slug}.html">Print this card</a> '
HOST_LINK = '<a href="/for-hosts.html?city={slug}">Hosting guests?</a> '
ANCHOR = '<a href="/support.html">Support</a>'  # the footer link the print link goes in front of


def slug_of(city):
    s = unicodedata.normalize("NFKD", city).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def qr_url(slug):
    dest = open(os.path.join(ROOT, "static", "ns", "dest.js"), encoding="utf-8").read()
    known = " ".join(re.findall(r'"([^"]*)"', re.search(r"var KNOWN = \((.*?)\)\.split", dest, re.S).group(1))).split()
    return f"https://nomadswipe.com/go/app/print/{slug}" + (f"?d={slug}" if slug in known else "")


def qr_svg(url):
    """One path of row runs, 2-module quiet zone, error level M (same shape as static/ns/qr/*.svg)."""
    import segno
    rows = segno.make_qr(url, error="m").matrix
    n, d = len(rows), []
    for y, row in enumerate(rows):
        x = 0
        while x < n:
            if not row[x]:
                x += 1
                continue
            a = x
            while x < n and row[x]:
                x += 1
            d.append(f"M{a} {y}h{x - a}v1h-{x - a}z")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 {n + 4} {n + 4}" shape-rendering="crispEdges" role="img" '
            f'aria-label="QR code that opens the NomadSwipe app: {html.escape(url[8:])}"><path fill="#000" d="{"".join(d)}"/></svg>')


PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{city} card: scan to get NomadSwipe | NomadSwipe</title>
<meta name="robots" content="noindex,follow">
<meta name="description" content="A printable A6 card for {city}: scan the QR code to get the NomadSwipe app.">
<link rel="icon" type="image/png" sizes="192x192" href="../static/icon-192.png">
<style>
@page{{size:105mm 148mm;margin:0}}
*{{box-sizing:border-box}}
body{{margin:0;background:#F5F3EF;color:#20201E;font:16px/1.4 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}}
.bar{{max-width:420px;margin:16px auto;padding:0 16px;display:flex;gap:12px;align-items:center;justify-content:space-between}}
.bar button{{font:inherit;font-weight:600;color:#fff;background:#B82845;border:0;border-radius:8px;padding:10px 18px;cursor:pointer}}
.bar a{{color:#00456B}}
.card{{width:105mm;height:148mm;margin:0 auto 24px;background:#fff;padding:9mm 9mm 7mm;display:flex;flex-direction:column;text-align:center;box-shadow:0 2px 12px rgba(0,0,0,.18);break-inside:avoid}}
.brand{{font-weight:700;letter-spacing:.04em;color:#00456B;font-size:11pt;text-transform:uppercase}}
.card h1{{margin:7mm 0 2mm;font:600 26pt/1.1 Newsreader,Georgia,serif;color:#00456B;overflow-wrap:anywhere}}
.card .lead{{margin:0;font-size:11pt}}
.qr{{width:52mm;height:52mm;margin:auto}}
.qr svg{{display:block;width:100%;height:100%}}
.scan{{margin:0;font-weight:700;font-size:13pt}}
.sub{{margin:1mm 0 0;font-size:9pt;color:#625E56}}
@media print{{body{{background:#fff}}.bar{{display:none}}.card{{margin:0;box-shadow:none}}}}
</style>
</head>
<body>
<div class="bar"><button type="button" onclick="window.print()">Print this card</button>{host}<a href="/">nomadswipe.com</a></div>
<main class="card" data-qr-url="{url}">
<div class="brand">NomadSwipe</div>
<h1>{city}</h1>
<p class="lead">{places}{city} places to swipe through, then see on one map.</p>
<div class="qr">{svg}</div>
<p class="scan">Scan to get the free app</p>
<p class="sub">nomadswipe.com &middot; Android and iPhone</p>
</main>
</body>
</html>
"""


def main():
    deck = json.load(open(DECK, encoding="utf-8"))
    os.makedirs(os.path.join(ROOT, "print"), exist_ok=True)
    hosted = {slug_of(c) for c in json.load(open(HOST_CITIES, encoding="utf-8"))["cities"]}
    linked = []
    for c in deck["cities"]:
        slug = slug_of(c["city"])
        url = qr_url(slug)
        host = HOST_LINK.format(slug=slug) if slug in hosted else ""
        page = PAGE.format(host=host, city=html.escape(c["city"]), places=f"{c['places']} " if c["places"] >= 50 else "", url=html.escape(url), svg=qr_svg(url))
        with open(os.path.join(ROOT, "print", slug + ".html"), "w", encoding="utf-8", newline="\n") as f:
            f.write(page)
        stems = [os.path.basename(p)[:-5] for p in glob.glob(os.path.join(ROOT, "alternatives", f"{slug}-*itinerary.html"))] + ALIAS.get(slug, [])
        for stem in stems:
            path = os.path.join(ROOT, "alternatives", stem + ".html")
            s = open(path, encoding="utf-8", newline="").read()  # newline="": the pages are CRLF
            link = "".join(x for x in (LINK.format(slug=slug), host) if x not in s)
            if not link:
                continue
            assert s.count(ANCHOR) == 1, f"{path}: footer anchor found {s.count(ANCHOR)} times"
            open(path, "w", encoding="utf-8", newline="").write(s.replace(ANCHOR, link + ANCHOR))
            linked.append(stem)
    print(f"cards: {len(deck['cities'])}; footer links added: {len(linked)} {linked}")


if __name__ == "__main__":
    sys.exit(main())
