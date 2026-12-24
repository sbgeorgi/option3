"""Weekend-getaway hubs (item Bfa6134). Run from the site root: python -X utf8 tools/gen_weekend_hubs.py
Builds weekend-getaways-from-<origin>.html from distance-between-cities.html (template) and data/city-places-2026-12.json
(deck cities). An origin with fewer than MIN_CITIES deck cities within MAX_KM is skipped and printed.
Distances are straight-line (great-circle) from approximate city-centre coordinates; no travel times are claimed.
"""
import json, re, sys
from math import radians, sin, cos, asin, sqrt
from pathlib import Path

MAX_KM, MIN_CITIES = 1500, 4  # shortcut: 1500 km is a rough proxy for "about 2 hours by air"; tune if wrong
ROOT = Path(__file__).resolve().parent.parent
# approximate city centres, same values as distance-between-cities.js
XY = {"Porto": (41.1579, -8.6291), "Athens": (37.9838, 23.7275), "Chiang Mai": (18.7883, 98.9853),
      "New York City": (40.7128, -74.006), "Chicago": (41.8781, -87.6298), "Lisbon": (38.7223, -9.1393),
      "Tucson": (32.2226, -110.9747), "Buenos Aires": (-34.6037, -58.3816), "Mexico City": (19.4326, -99.1332),
      "Barcelona": (41.3874, 2.1686), "Vienna": (48.2082, 16.3738), "Brussels": (50.8503, 4.3517),
      "Mobile, Alabama": (30.6954, -88.0399), "Las Vegas": (36.1699, -115.1398),
      "London": (51.5074, -0.1278), "Berlin": (52.52, 13.405), "Toronto": (43.6532, -79.3832)}
ORIGINS = ["New York City", "London", "Berlin", "Toronto", "Mexico City"]
GUIDES = {"Barcelona": "alternatives/barcelona-2-day-itinerary.html", "Lisbon": "alternatives/lisbon-2-day-itinerary.html",
          "Athens": "alternatives/athens-two-day-itinerary.html", "Chicago": "alternatives/chicago-2-day-itinerary.html",
          "New York City": "alternatives/5-days-in-nyc-itinerary.html", "Buenos Aires": "alternatives/buenos-aires-2-day-itinerary.html",
          "Las Vegas": "alternatives/las-vegas-2-day-itinerary.html"}
MONTHS = "January February March April May June July August September October November December".split()


def km(a, b):
    (p1, l1), (p2, l2) = map(lambda c: tuple(map(radians, c)), (XY[a], XY[b]))
    h = sin((p2 - p1) / 2) ** 2 + cos(p1) * cos(p2) * sin((l2 - l1) / 2) ** 2
    return 2 * 6371.0088 * asin(sqrt(h))


def nice(d):  # "2026-12-07" -> "7 December 2026"
    y, m, dd = d.split("-")
    return f"{int(dd)} {MONTHS[int(m) - 1]} {y}"


def short(c):
    return "New York" if c == "New York City" else c.split(",")[0]


def build(origin, near, asof, today):
    o = short(origin)
    slug = f"weekend-getaways-from-{o.lower().replace(' ', '-')}"
    url = f"https://nomadswipe.com/{slug}.html"
    title = f"Weekend Getaways From {o}"
    desc = f"{len(near)} NomadSwipe cities within {MAX_KM:,} km of {o} in a straight line, nearest first, with the distance and how many places each has."
    rows = ""
    for c, d, n in near:
        g = GUIDES.get(c)
        name = f'<a href="/{g}">{short(c)}</a>' if g else short(c)
        rows += f"      <tr><th scope=\"row\">{name}</th><td>{d:,.0f} km ({d * 0.621371:,.0f} mi)</td><td>{n:,}</td></tr>\n"
    items = ",".join(json.dumps({"@type": "ListItem", "position": i + 1, "name": short(c)}) for i, (c, _, _) in enumerate(near))
    ld = (f'<script type="application/ld+json">\n{{"@context":"https://schema.org","@graph":[{{"@type":"WebPage","@id":"{url}#webpage",'
          f'"url":"{url}","name":{json.dumps(title)},"dateModified":"{today}","inLanguage":"en",'
          f'"isPartOf":{{"@type":"WebSite","name":"NomadSwipe","url":"https://nomadswipe.com/"}}}},'
          f'{{"@type":"ItemList","name":"Deck cities near {o}","itemListElement":[{items}]}}]}}\n</script>')
    main = f'''<main id="main" class="wrap">
  <div class="ns-mast"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">NomadSwipe</a> &rsaquo; Weekend getaways from {o}</nav>
  <h1>Weekend Getaways From {o}</h1></div>
  <p class="meta">Distances checked {nice(today)}. Place counts from the NomadSwipe deck as of {nice(asof)}.</p>
  <p class="lead">For a weekend getaway, these {len(near)} cities in the NomadSwipe deck are within {MAX_KM:,} km of {o} in a straight line, nearest first. The distance is across the globe's surface, so it is not a flight time, a train time or a road distance.</p>
  <table class="wk">
    <caption>Deck cities within {MAX_KM:,} km of {o}</caption>
    <thead><tr><th scope="col">City</th><th scope="col">Straight-line distance</th><th scope="col">Places in the deck</th></tr></thead>
    <tbody>
{rows}    </tbody>
  </table>
  <h2>How to pick one</h2>
  <p>Open the deck for a city, swipe through its real places, and keep the ones you like. Your saved places land on one map, so a short trip is a few saved pins rather than a long list. Check the real flight or train options for your dates before you book anything.</p>
  <p>To measure any other pair of cities, use the <a href="/distance-between-cities.html">distance between two cities</a> tool.</p>
</main>'''
    return slug, title, desc, ld, main


def render(tpl, slug, title, desc, ld, main):
    t = tpl
    t = re.sub(r'<script type="application/ld\+json">.*?</script>', lambda m: ld, t, count=1, flags=re.S)
    t = re.sub(r"<style>\n\.tool\{.*?</style>", ".wk{width:100%;border-collapse:collapse;margin-block:16px}"
               ".wk caption{text-align:left;font-weight:600;padding-bottom:6px}"
               ".wk th,.wk td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line)}"
               .join(["<style>\n", "\n</style>"]), t, count=1, flags=re.S)
    t = re.sub(r"<main id=\"main\" class=\"wrap\">.*?</main>", lambda m: main, t, count=1, flags=re.S)
    for src in ("/static/form-url.js", "/static/share.js", "distance-between-cities.js"):
        t = t.replace(f'<script src="{src}" defer></script>\n', "")
    t = t.replace("Straight-line distance, not road distance. Coordinates are approximate city centres.",
                  "Straight-line distance, not travel time. Coordinates are approximate city centres.")
    t = t.replace("Distance Between Two Cities in km and Miles | NomadSwipe", title + " | NomadSwipe")
    t = re.sub(r'(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*', lambda m: m.group(1) + desc, t)
    return t.replace("distance-between-cities", slug)


def main():
    data = json.load(open(ROOT / "data/city-places-2026-12.json", encoding="utf8"))
    deck = {c["city"]: c["places"] for c in data["cities"]}
    today = sys.argv[1] if len(sys.argv) > 1 else "2026-12-21"
    tpl = (ROOT / "distance-between-cities.html").read_text(encoding="utf8")
    if "weekend-getaways-from" in tpl:
        sys.exit("template already rewritten")
    for origin in ORIGINS:
        near = sorted(((c, km(origin, c), n) for c, n in deck.items() if c != origin and km(origin, c) <= MAX_KM), key=lambda r: r[1])
        if len(near) < MIN_CITIES:
            print(f"SKIP {origin}: {len(near)} deck cities within {MAX_KM} km", [(short(c), round(d)) for c, d, _ in near])
            continue
        slug, *rest = build(origin, near, data["as_of"], today)
        (ROOT / f"{slug}.html").write_text(render(tpl, slug, *rest), encoding="utf8", newline="\n")
        print("WROTE", slug, [(short(c), round(d)) for c, d, _ in near])


if __name__ == "__main__":
    main()
