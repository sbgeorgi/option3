#!/usr/bin/env python3
"""Rebuild best-time-to-visit/<city>.html (10 deck cities with a guide page) from Open-Meteo's free archive API (no key).

  python data/best_time.py            # rebuild pages from data/best-time-2026-12.json (no network); fetches it if missing
  python data/best_time.py --refresh  # re-fetch 2016-2025 daily data first (stdlib only, one city at a time)
Best months use the same comfort score as the in-app badge (lib/bestTimeToGo.ts): -|mean temp - 22 C| - rain mm / 30, top 2
months, plus a 3rd within 2 points. Rain day = 1 mm or more. Numbers on the page come only from the JSON.
"""
import html, json, re, sys, time, urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "best-time-2026-12.json"
FROM, TO = 2016, 2025
API = ("https://archive-api.open-meteo.com/v1/archive?latitude={lat}&longitude={lng}&start_date=%d-01-01&end_date=%d-12-31"
       "&daily=temperature_2m_max,temperature_2m_mean,precipitation_sum&timezone=auto" % (FROM, TO))
PLAY = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad"
MON = "January February March April May June July August September October November December".split()
# slug, name, lat, lng, guide page in alternatives/
CITIES = [
    ("new-york-city", "New York City", 40.7128, -74.0060, "5-days-in-nyc-itinerary"),
    ("abu-dhabi", "Abu Dhabi", 24.4539, 54.3773, "abu-dhabi-2-day-itinerary"),
    ("athens", "Athens", 37.9838, 23.7275, "athens-two-day-itinerary"),
    ("barcelona", "Barcelona", 41.3874, 2.1686, "barcelona-2-day-itinerary"),
    ("budapest", "Budapest", 47.4979, 19.0402, "budapest-3-day-itinerary"),
    ("buenos-aires", "Buenos Aires", -34.6037, -58.3816, "buenos-aires-2-day-itinerary"),
    ("chicago", "Chicago", 41.8781, -87.6298, "chicago-2-day-itinerary"),
    ("las-vegas", "Las Vegas", 36.1699, -115.1398, "las-vegas-2-day-itinerary"),
    ("lisbon", "Lisbon", 38.7223, -9.1393, "lisbon-2-day-itinerary"),
    ("rome", "Rome", 41.9028, 12.4964, "rome-2-day-itinerary"),
]


def fetch(lat, lng):
    for i in range(6):
        try:
            with urllib.request.urlopen(API.format(lat=lat, lng=lng), timeout=60) as r:
                return json.load(r)["daily"]
        except Exception:
            time.sleep(5 * (i + 1))  # serial: free API rate limit
    raise SystemExit("Open-Meteo fetch failed")


def monthly(daily):
    """12 rows: avg daily max C, avg daily mean C, rain days per month, rain mm per month (averaged over the years)."""
    n = TO - FROM + 1
    hi, mean, days, mm, cnt = [0.0] * 12, [0.0] * 12, [0] * 12, [0.0] * 12, [0] * 12
    for d, h, t, p in zip(daily["time"], daily["temperature_2m_max"], daily["temperature_2m_mean"], daily["precipitation_sum"]):
        m = int(d[5:7]) - 1
        if h is None or t is None:
            continue
        hi[m] += h; mean[m] += t; cnt[m] += 1
        p = p or 0
        mm[m] += p; days[m] += p >= 1
    assert all(c >= 28 * n * 0.9 for c in cnt), "gaps in daily data"
    return [dict(hi=round(hi[m] / cnt[m], 1), mean=round(mean[m] / cnt[m], 1), rain_days=round(days[m] / n, 1), rain_mm=round(mm[m] / n)) for m in range(12)]


def score(r):
    return -abs(r["mean"] - 22) - r["rain_mm"] / 30


def best_months(rows):
    ranked = sorted(range(12), key=lambda m: -score(rows[m]))
    top = [m for i, m in enumerate(ranked) if i < 2 or (i == 2 and score(rows[m]) >= score(rows[ranked[0]]) - 2)]
    return sorted(top)


def join(names):
    return " and ".join(names) if len(names) < 3 else ", ".join(names[:-1]) + " and " + names[-1]


ME = {True: ' class="me"', False: ""}


def f(c):
    return round(c * 9 / 5 + 32)


def page(slug, name, guide, rows, today, shell):
    skin, cta_style = shell
    best = best_months(rows)
    bn = join([MON[m] for m in best])
    url = f"https://nomadswipe.com/best-time-to-visit/{slug}.html"
    s = f"best-time-{slug}"
    lo = min(rows[m]["hi"] for m in best); hi = max(rows[m]["hi"] for m in best)
    wet = max(range(12), key=lambda m: rows[m]["rain_days"])
    title = f"Best Time to Visit {name}: Month by Month Weather"
    desc = (f"The best time to visit {name} by our comfort rule is {bn}: daytime highs of {lo:g} to {hi:g} C. "
            f"A 12-month table of average highs and rain days, 2016-2025 Open-Meteo data.")
    lead = (f"The best time to visit {name} is {bn}. Those months have average daytime highs of {lo:g} to {hi:g} C ({f(lo)} to {f(hi)} F) "
            f"and the best mix of mild temperature and little rain by the rule below. {MON[wet]} has the most rain days "
            f"({rows[wet]['rain_days']:g} a month on average).")
    tr = "\n".join(
        f'      <tr{ME[m in best]}><th scope="row">{MON[m]}{" (best)" if m in best else ""}</th>'
        f'<td>{r["hi"]:g} C / {f(r["hi"])} F</td><td>{r["rain_days"]:g}</td><td>{r["rain_mm"]} mm</td></tr>' for m, r in enumerate(rows))
    card = f"static/og/cities/{slug}.jpg"  # tools/gen_locale_city_og.py
    og = "https://nomadswipe.com/" + (card if (Path(__file__).resolve().parents[1] / card).exists() else "static/og-nomadswipe.jpg")
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "Article", "@id": url + "#article", "headline": title, "description": desc,
         "image": og, "datePublished": today, "dateModified": today, "inLanguage": "en",
         "mainEntityOfPage": url, "author": {"@type": "Organization", "name": "NomadSwipe", "url": "https://nomadswipe.com/"},
         "publisher": {"@type": "Organization", "name": "NomadSwipe", "url": "https://nomadswipe.com/",
                       "logo": {"@type": "ImageObject", "url": "https://nomadswipe.com/static/icon-512.png"}}},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "NomadSwipe", "item": "https://nomadswipe.com/"},
            {"@type": "ListItem", "position": 2, "name": f"Best time to visit {name}", "item": url}]}]}
    play = f"{PLAY}&utm_source=nomadswipe.com&utm_medium=table&utm_campaign={s}"
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{url}">
  <meta name="apple-itunes-app" content="app-id=6825559595, app-argument={url}">
<meta name="theme-color" content="#00456B">
<link rel="icon" type="image/png" sizes="192x192" href="../static/icon-192.png">
<meta property="og:type" content="article">
<meta property="og:site_name" content="NomadSwipe">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{html.escape(title)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:image" content="{og}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{html.escape(title)}">
<meta name="twitter:description" content="{html.escape(desc)}">
<meta name="twitter:image" content="{og}">
<script type="application/ld+json">
{json.dumps(ld, indent=2)}
</script>
<script src="/static/consent.js"></script>
{skin}
<!-- ns-cta:start -->
{cta_style}
<!-- ns-cta:end -->
</head>
<body class="ns-g4">
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap">
  <a class="brand" href="/">NomadSwipe</a>
  <a class="all" href="/alternatives/">All guides</a>
  <a class="get" href="/go/app/top/{s}" rel="nofollow">Get the app</a>
</div></header>
<main id="main" class="wrap">
  <div class="ns-mast"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">NomadSwipe</a> &rsaquo; Best time to visit {name}</nav>
  <h1>Best Time to Visit {name}: Month by Month</h1></div>
  <p class="lead">{lead}</p>
  <h2>{name} weather by month</h2>
  <div class="tablewrap">
  <table>
    <thead><tr><th scope="col">Month</th><th scope="col">Average high</th><th scope="col">Rain days</th><th scope="col">Rain</th></tr></thead>
    <tbody>
{tr}
    </tbody>
  </table>
  </div>
  <p><a href="/go/play/table/{s}" rel="nofollow">Get NomadSwipe on Google Play</a> to swipe real {name} places for the month you pick and see them on one map.</p>
  <h2>How we picked the best months</h2>
  <p>Each month gets a comfort score: minus the distance of its average daily temperature from 22 C, minus 1 point per 30 mm of rain. The top two months win, and a third is added when it scores within 2 points of the best. This is the same rule the NomadSwipe app uses for its best-time badge. It says nothing about crowds or prices, which we have not measured.</p>
  <h2>Source and method</h2>
  <p>Daily data for {FROM} to {TO} from the <a href="https://open-meteo.com/en/docs/historical-weather-api">Open-Meteo Historical Weather API</a> (free, CC BY 4.0), for the coordinates of central {name}, retrieved {today}. Average high is the mean of the daily maximum temperature in that month across the ten years. A rain day is a day with 1 mm or more of precipitation; rain is the monthly total averaged over the ten years. Weather varies from year to year, so treat the table as a guide, not a forecast.</p>
  <p>See also: <a href="/alternatives/{guide}.html">{name} itinerary guide</a> &middot; <a href="/alternatives/">All guides</a></p>
</main>

<!-- ns-cta:start -->
<section class="ns-close" data-ask="closing" aria-label="Get NomadSwipe">
  <p class="ns-close__h">Swipe the world.</p>
  <p class="ns-close__say">Real places in any city. Keep the ones you like and see your trip on one map.</p>
  <div class="ns-close__get"><a class="ns-ask__play" href="/go/play/closing/{s}" rel="nofollow"><img src="/static/ns/play-badge.png" width="188" height="56" alt="Get it on Google Play"></a><a class="ns-ask__as" href="/go/ios/closing/{s}" rel="nofollow"><img src="/static/ns/app-store-badge.svg" width="168" height="56" alt="Download on the App Store"></a></div>
  <p class="ns-ask__note">Opens Google Play or the App Store.</p>
  <p class="ns-desk"><img src="/static/ns/qr/{s}.svg" width="96" height="96" alt="QR code that opens nomadswipe.com/get on your phone"><span>Scan with your phone</span> <a data-handoff="email" href="mailto:?subject=NomadSwipe%20for%20my%20phone&amp;body=Open%20this%20on%20your%20phone%3A%20https%3A%2F%2Fnomadswipe.com%2Fgo%2Fapp%2Fqr%2F{s}">Email myself the link</a></p>
  <p class="ns-close__map"><a href="/?from={s}&amp;via=close" data-home="close">Try the live map first</a></p>
</section>
<!-- ns-cta:end -->
<footer><div class="wrap">
  <p class="ns-foot"><a href="/">NomadSwipe</a> <a href="/alternatives/">All guides</a> <a href="/support.html">Support</a> <a href="/privacypolicy.html">Privacy</a> <a href="/terms.html">Terms</a> <a href="#" onclick="window.nsConsent&&nsConsent.open();return false">Cookie settings</a></p>
</div></footer>

<!-- ns-cta:start -->
<script defer src="/static/ns/cta.js" data-slug="{s}"></script>
<!-- ns-cta:end -->
</body>
</html>
'''


def shell():
    """Site skin and CTA style, copied from an existing guide page (kept in sync by the site-wide tools)."""
    src = (ROOT / "alternatives" / "lisbon-2-day-itinerary.html").read_text(encoding="utf-8")
    skin = re.search(r"<!-- ns-skin:start -->.*?<!-- ns-skin:end -->", src, re.S).group(0)
    css = re.search(r"<!-- ns-cta:start -->\s*(<style>.*?</style>)\s*<!-- ns-cta:end -->", src, re.S).group(1)
    return skin, css


def selfcheck():
    r = lambda t, m: dict(mean=t, rain_mm=m)
    rows = [r(22, 0)] * 12  # all equal: ties keep the first two months, the third is within 2 points
    assert best_months(rows) == [0, 1, 2]
    rows = [r(5, 50)] * 10 + [r(21, 10), r(23, 10)]
    assert best_months(rows) == [10, 11]


def main():
    selfcheck()
    if "--refresh" in sys.argv or not DATA.exists():
        out = {"source": "https://archive-api.open-meteo.com/v1/archive", "years": [FROM, TO], "retrieved": date.today().isoformat(), "cities": {}}
        for slug, name, lat, lng, _ in CITIES:
            out["cities"][slug] = monthly(fetch(lat, lng)); time.sleep(2)
        DATA.write_text(json.dumps(out, indent=1), encoding="utf-8", newline="\n")
    d = json.loads(DATA.read_text(encoding="utf-8"))
    sh = shell()
    (ROOT / "best-time-to-visit").mkdir(exist_ok=True)
    for slug, name, _, _, guide in CITIES:
        assert (ROOT / "alternatives" / f"{guide}.html").exists()
        (ROOT / "best-time-to-visit" / f"{slug}.html").write_text(page(slug, name, guide, d["cities"][slug], d["retrieved"], sh), encoding="utf-8", newline="\n")
        print(slug, [MON[m][:3] for m in best_months(d["cities"][slug])])


if __name__ == "__main__":
    main()
