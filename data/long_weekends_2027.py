#!/usr/bin/env python3
"""Rebuild data/long-weekends-2027.{html,csv,ics} and one long-weekends-2027-<cc>.ics per country from the free Nager.Date API (nationwide holidays only).

Run from anywhere: python data/long_weekends_2027.py   (stdlib only; 10 countries fetched in parallel)
Self-check at the end asserts HTML rows == CSV rows == ICS VEVENTs and that the JSON-LD parses.
"""
import csv, html, io, json, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

YEAR = 2027
ALL = COUNTRIES = [("PT", "Portugal"), ("ES", "Spain"), ("GR", "Greece"), ("AR", "Argentina"), ("MX", "Mexico"),
             ("AT", "Austria"), ("BE", "Belgium"), ("TH", "Thailand"), ("US", "United States"), ("GB", "United Kingdom (England and Wales)"),
             ("BR", "Brazil"), ("CO", "Colombia"), ("CL", "Chile"), ("PE", "Peru")]
API = "https://date.nager.at/api/v3/PublicHolidays/%d/%s"
DATA = Path(__file__).resolve().parent
PAGE, CSV, ICS = (DATA / ("long-weekends-2027." + e) for e in ("html", "csv", "ics"))
URL = "https://nomadswipe.com/data/long-weekends-2027"
ALL = list(ALL)  # full brief list; COUNTRIES shrinks to the covered ones at run time
MISSING = []
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def fetch(code, year=YEAR):
    req = urllib.request.Request(API % (year, code), headers={"User-Agent": "NomadSwipe-data-build/1.0 (support@nomadswipe.com)"})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                body = r.read()
                return code, (json.loads(body) if body.strip() else None)  # 204/empty = country not covered by Nager.Date
        except Exception as e:  # retry with backoff; Nager is a free service
            if attempt == 5:
                raise RuntimeError(f"{code}: {e}")
            time.sleep(1.5 * (attempt + 1))


def fetch_country(code):
    code, days = fetch(code)
    if code == "US" and days:  # 1 January 2028 is a Saturday, so the federal day off is Friday 31 December 2027 (opm.gov, 2028 table)
        days += [dict(h, name="New Year's Day 2028 (observed)", localName="New Year's Day 2028 (observed)")
                 for h in fetch(code, YEAR + 1)[1] or [] if h["date"].startswith(str(YEAR))]
    return code, days


def public_days(code, holidays):
    """The days workers get by law, nationwide. For the UK: England and Wales (gov.uk/bank-holidays), as only 5 days are shared by all four nations.

    Nager also marks bank-only days as global: Belgium's Good Friday and the day after Ascension, Mexico's Maundy Thursday and Good Friday.
    """
    out = []
    for h in holidays:
        types = h.get("types") or []
        if not (h["global"] is True or (code == "GB" and "GB-ENG" in (h.get("counties") or []))):
            continue
        # Columbus Day is typed Bank, but it is a US federal holiday (5 U.S.C. 6103)
        if "Public" not in types and "Optional" not in types and not (code == "US" and h["name"] == "Columbus Day"):
            continue
        if code == "MX" and h["date"] == f"{YEAR}-04-30":  # Nager moves 1 May to Friday; article 74 of the labour law does not
            h = dict(h, date=f"{YEAR}-05-01")
        if code == "BR" and h["name"] == "Corpus Christi":  # like Carnival, ponto facultativo: a holiday only where a state or city makes it one
            h = dict(h, types=["Optional"])
        out.append(h)
    return out


def rows_for(code, name, holidays):
    nat = public_days(code, holidays)
    byday = {}
    for h in nat:
        d = date.fromisoformat(h["date"])
        cur = byday.setdefault(d, {"name": [], "local": []})
        opt = " (optional day off)" if "Optional" in (h.get("types") or []) else ""  # e.g. Brazil's Carnaval: ponto facultativo
        if h["name"] + opt not in cur["name"]:
            cur["name"].append(h["name"] + opt)
            cur["local"].append(h["localName"] + (" (ponto facultativo)" if opt and code == "BR" else opt))
    off = lambda d: d.weekday() >= 5 or d in byday
    out = []
    for d in sorted(byday):
        wd = d.weekday()
        if wd not in (0, 1, 3, 4):  # Mon/Fri = 3-day weekend, Tue/Thu = bridge day, Wed and weekends skipped
            continue
        win = {d}
        pto = 0
        bridge = d - timedelta(days=1) if wd == 1 else d + timedelta(days=1) if wd == 3 else None
        if bridge and not off(bridge):
            win.add(bridge)
            pto = 1
        s, e = min(win), max(win)
        while off(s - timedelta(days=1)):
            s -= timedelta(days=1)
        while off(e + timedelta(days=1)):
            e += timedelta(days=1)
        nm, lc = " / ".join(byday[d]["name"]), " / ".join(byday[d]["local"])
        out.append(dict(code=code, country=name, date=d, weekday=DAYS[wd], name=nm, local=lc,
                        type="Bridge day (1 PTO day)" if pto else "Long weekend (no PTO)",
                        days_off=(e - s).days + 1, pto=pto, start=s, end=e,
                        bridge=bridge if pto else None))
    return out, len(nat), len(holidays)


def fmt(d):
    return f"{d.strftime('%a')} {d.day} {d.strftime('%b')}"


def table_html(rows):
    h = ['<div class="tablewrap"><table>',
         '<thead><tr><th scope="col">Date</th><th scope="col">Holiday</th><th scope="col">Type</th><th scope="col">Days off</th>'
         '<th scope="col">PTO</th><th scope="col">Time off</th></tr></thead>', '<tbody>']
    for r in rows:
        loc = f' <span class="sub">({html.escape(r["local"])})</span>' if r["local"] != r["name"] else ""
        win = f'{fmt(r["start"])} to {fmt(r["end"])}'
        if r["bridge"]:
            win += f' (take {r["bridge"].strftime("%a")} {r["bridge"].day} {r["bridge"].strftime("%b")})'
        h.append(f'<tr><th scope="row"><time datetime="{r["date"]}">{fmt(r["date"])}</time></th>'
                 f'<td>{html.escape(r["name"])}{loc}</td><td>{r["type"]}</td><td>{r["days_off"]}</td><td>{r["pto"]}</td><td>{win}</td></tr>')
    h += ['</tbody>', '</table></div>']
    return "\n".join(h)


# Public Datawrapper charts drawn from this CSV: redraw and republish both when the rows change, then raise the version in the links.
CHARTS = ('<p class="chart-embeds">Two charts from this data, eight and nine countries, CC BY 4.0, source <a href="https://doi.org/10.5281/zenodo.25787832">DOI 10.5281/zenodo.25787832</a>: '
          '<a href="https://datawrapper.dwcdn.net/HdopC/5/" rel="noopener">Embed this chart: 2027 PTO ranking, days off per leave day</a>'
          ' · <a href="https://datawrapper.dwcdn.net/jziHW/5/" rel="noopener">Embed this chart: long weekends and bridge days by country</a></p>')


def subscribe_html(code, name):
    file = f"nomadswipe.com/data/long-weekends-2027-{code.lower()}.ics"
    return (f'<p>Subscribe to {name} only: <a href="webcal://{file}" rel="nofollow">calendar app</a> / '
            f'<a href="https://calendar.google.com/calendar/r?cid=webcal%3A%2F%2F{file.replace("/", "%2F")}" target="_blank" rel="noopener nofollow">Google Calendar</a></p>\n')


def breaks(rows, pto):
    """Separate breaks, not rows: two holidays inside one break (Carnaval, Christmas and Boxing Day) count once."""
    return len({(r["start"], r["end"]) for r in rows if bool(r["pto"]) == pto})


def build_section(results, retrieved):
    parts, glance, n = [], [], 0
    for code, name in COUNTRIES:
        rows, nat, total = results[code]
        long_n, bridge_n = breaks(rows, False), breaks(rows, True)
        n += long_n + bridge_n
        glance.append(f'<li><a href="#{code.lower()}">{name}</a>: {long_n} long weekend{"" if long_n == 1 else "s"} and '
                      f'{bridge_n} bridge day{"" if bridge_n == 1 else "s"} ({nat} public holidays)</li>')
        parts.append(f'<h2 id="{code.lower()}">{name} ({code}) long weekends 2027</h2>\n' + subscribe_html(code, name) + table_html(rows))
    return n, "\n".join([
        f'<p>Dated {retrieved}. {n} long weekends and bridge days across {len(COUNTRIES)} countries.</p>',
        '<h2>At a glance</h2>', '<ul>', *glance, '</ul>', CHARTS, *parts])


def csv_text(results):
    b = io.StringIO()
    w = csv.writer(b, lineterminator="\r\n")
    w.writerow(["country_code", "country", "holiday_date", "weekday", "holiday_name", "local_name", "type",
                "days_off", "pto_days", "time_off_start", "time_off_end"])
    for code, _ in COUNTRIES:
        for r in results[code][0]:
            w.writerow([r["code"], r["country"], r["date"], r["weekday"], r["name"], r["local"], r["type"],
                        r["days_off"], r["pto"], r["start"], r["end"]])
    return b.getvalue()


def esc_ics(s):
    return s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,")


def fold(line):  # as in tools/city-ics.py: at most 75 octets a line, continuation lines start with one space
    out, cur, size = [], "", 0
    for ch in line:
        w = len(ch.encode("utf-8"))
        if size + w > 75:
            out.append(cur)
            cur, size = " ", 1
        cur += ch
        size += w
    return "\r\n".join(out + [cur])


def ics_text(results, stamp, only=None):
    """All countries, or the one country code in `only`: a subscriber to one gets later date corrections too."""
    L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NomadSwipe//Long weekends 2027//EN", "CALSCALE:GREGORIAN",
         "X-WR-CALNAME:Long weekends and bridge days 2027" + (esc_ics(", " + dict(COUNTRIES)[only]) if only else ""),
         "X-WR-CALDESC:Nationwide public holidays on Mon/Tue/Thu/Fri. CC BY 4.0 NomadSwipe. Source: Nager.Date.",
         "REFRESH-INTERVAL;VALUE=DURATION:P7D", "X-PUBLISHED-TTL:P7D"]
    for code in [only] if only else [c for c, _ in COUNTRIES]:
        link = f"{URL}.html#{code.lower()}"
        for r in results[code][0]:
            kind = "bridge day, 1 PTO day" if r["pto"] else "long weekend"
            L += ["BEGIN:VEVENT", f"UID:{code}-{r['date']}@long-weekends-2027.nomadswipe.com", f"DTSTAMP:{stamp}",
                  f"DTSTART;VALUE=DATE:{r['start']:%Y%m%d}", f"DTEND;VALUE=DATE:{r['end'] + timedelta(days=1):%Y%m%d}",
                  f"SUMMARY:{esc_ics(code + ': ' + str(r['days_off']) + ' days off, ' + r['name'])}",
                  f"DESCRIPTION:{esc_ics(r['country'] + ' ' + kind + ' around ' + r['name'] + ' on ' + r['date'].isoformat() + '. All dates: ' + link + ' Plan the trip: https://nomadswipe.com/go/app/ics/long-weekends')}",
                  f"URL:{link}", "TRANSP:TRANSPARENT", "END:VEVENT"]
    L.append("END:VCALENDAR")
    return "\r\n".join(map(fold, L)) + "\r\n"  # RFC 5545 needs CRLF; .gitattributes marks *.ics -text


def blocks_from_existing():
    """Reuse the site skin and CTA style blocks (kept in sync by the site-wide tools) from this page, else city-places."""
    src = (PAGE if PAGE.exists() else DATA / "city-places.html").read_text(encoding="utf-8")
    g = lambda tag: re.search(rf"<!-- ns-{tag}:start -->.*?<!-- ns-{tag}:end -->", src, re.S).group(0)
    skin = g("skin")
    cta_style = re.search(r"<!-- ns-cta:start -->\s*(<style>.*?</style>)\s*<!-- ns-cta:end -->", src, re.S).group(1)
    return skin, cta_style


def asides_from_existing():
    """The early and mid CTA asides are placed by site-wide tools, not here: carry them over on a rebuild."""
    src = PAGE.read_text(encoding="utf-8") if PAGE.exists() else ""
    return re.findall(r"<!-- ns-cta:start -->\s*<aside.*?<!-- ns-cta:end -->\n*", src, re.S)


def place_asides(html, asides, old):
    # the closing section and cta.js tag are also tuned site-wide (per-page slug, QR): keep the live ones
    for tag in ("section", "script"):
        pat = rf"<!-- ns-cta:start -->\s*<{tag}\b.*?<!-- ns-cta:end -->"
        keep = re.search(pat, old, re.S)
        if keep:
            html = re.sub(pat, lambda m: keep.group(0), html, count=1, flags=re.S)
    for block, anchor in zip(asides, ("<!-- lw:section:start -->", '<h2 id="at">')):
        assert html.count(anchor) == 1, anchor
        html = html.replace(anchor, block + anchor)
    return html


def names_list():
    n = [{"United States": "the US", "United Kingdom (England and Wales)": "the UK (England and Wales)"}.get(x, x) for _, x in COUNTRIES]
    return ", ".join(n[:-1]) + " and " + n[-1]


SPRING_BLOCK = """<!-- spring:start -->
<h2 id="spring-2027">Spring 2027: leave days needed</h2>
<p>Dated 2026-12-26. Western Easter Sunday is 28 Mar 2027 (Orthodox Easter, used for Greece, is 2 May). We counted the fewest leave days that give a break of at least 9 days in a row between 20 Mar and 9 May, using weekends and the public holidays of each country. Ranked by leave days, fewest first:</p>
<ol>
<li><strong>2 leave days, 9 days off:</strong> Colombia, Sat 20 to Sun 28 Mar (Saint Joseph's Day is Mon 22 Mar; take Tue 23 and Wed 24 Mar, then Maundy Thursday and Good Friday).</li>
<li><strong>3 leave days, 9 days off:</strong> Peru, Sat 20 to Sun 28 Mar (take Mon 22 to Wed 24 Mar, then Maundy Thursday and Good Friday); Argentina, the same dates (take Mon 22, Tue 23 and Thu 25 Mar; Wed 24 Mar and Good Friday are holidays).</li>
<li><strong>4 leave days, 10 days off:</strong> England and Wales, Sat 20 to Mon 29 Mar (take Mon 22 to Thu 25 Mar, then Good Friday and Easter Monday); Greece, Sat 24 Apr to Mon 3 May (take Mon 26 to Thu 29 Apr, then Orthodox Good Friday and Easter Monday).</li>
<li><strong>4 leave days, 9 days off:</strong> Portugal, Spain, Brazil and Chile, Sat 20 to Sun 28 Mar (take Mon 22 to Thu 25 Mar, then Good Friday); Austria and Belgium, Sat 27 Mar to Sun 4 Apr (Easter Monday, then take Tue 30 Mar to Fri 2 Apr).</li>
</ol>
<p>Mexico and the United States have no weekday public holiday between 20 Mar and 9 May, so the same 9 days need 5 leave days. In Mexico many banks and employers close on Maundy Thursday and Good Friday, but the labour law does not list them; if yours does, it is 3. Method: weekends plus public holidays count as days off, and the leave days are the weekdays left inside the block. Wednesday holidays count here but are not in the tables.</p>
<!-- spring:end -->"""


def page(section, skin, cta_style, today, n, ncountries):
    k = len(COUNTRIES)
    TITLE = f"Long Weekends and Bridge Days 2027: Free Tables for {k} Countries (CSV, ICS)"
    DESC = (f"2027 long weekends and bridge days for {names_list()}: every nationwide holiday on a Monday to Friday, "
            "with the PTO day to take. Free CSV and ICS, CC BY 4.0.")
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "Dataset", "@id": URL + ".html#dataset", "name": f"Long weekends and bridge days 2027, {k} countries",
         "description": DESC, "url": URL + ".html", "dateModified": today, "inLanguage": "en",
         "temporalCoverage": f"{YEAR}-01-01/{YEAR}-12-31", "license": "https://creativecommons.org/licenses/by/4.0/",
         "isBasedOn": "https://date.nager.at/",
         "identifier": "https://doi.org/10.5281/zenodo.25218224",
         "creator": {"@type": "Organization", "name": "NomadSwipe", "url": "https://nomadswipe.com/"},
         "distribution": [{"@type": "DataDownload", "encodingFormat": "text/csv", "contentUrl": URL + ".csv"},
                          {"@type": "DataDownload", "encodingFormat": "text/calendar", "contentUrl": URL + ".ics"}]},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "NomadSwipe", "item": "https://nomadswipe.com/"},
            {"@type": "ListItem", "position": 2, "name": "Data", "item": "https://nomadswipe.com/data/"},
            {"@type": "ListItem", "position": 3, "name": "Long weekends 2027", "item": URL + ".html"}]}]}
    ldj = json.dumps(ld, indent=1, ensure_ascii=False).replace("</", "<\\/")
    e = html.escape
    missing_note = (f" Not included: {', '.join(MISSING)}, because Nager.Date returns no {YEAR} data for "
                    f"{'it' if len(MISSING) == 1 else 'them'}.") if MISSING else ""
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(TITLE)}</title>
<meta name="description" content="{e(DESC)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{URL}.html">
<link rel="alternate" hreflang="x-default" href="{URL}.html">
<link rel="alternate" hreflang="en" href="{URL}.html">
<link rel="alternate" hreflang="pt-BR" href="https://nomadswipe.com/pt/data/feriados-prolongados-2027.html">
<link rel="alternate" hreflang="es-419" href="https://nomadswipe.com/es/data/puentes-2027.html">
  <meta name="apple-itunes-app" content="app-id=6825559595, app-argument={URL}.html">
<meta name="theme-color" content="#00456B">
<link rel="icon" type="image/png" sizes="192x192" href="../static/icon-192.png">
<meta property="og:type" content="article">
<meta property="og:site_name" content="NomadSwipe">
<meta property="og:url" content="{URL}.html">
<meta property="og:title" content="{e(TITLE)}">
<meta property="og:description" content="{e(DESC)}">
<meta property="og:image" content="https://nomadswipe.com/static/og-nomadswipe.jpg">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">
{ldj}
</script>
<script src="/static/consent.js"></script>
{skin}

<!-- ns-cta:start -->
{cta_style}
<!-- ns-cta:end -->
</head>
<body class="ns-g6">
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap">
  <a class="brand" href="/">NomadSwipe</a>
  <a class="all" href="/alternatives/">All guides</a>
  <a class="get" href="/go/app/data/data-hub" rel="nofollow">Get the app</a>
</div></header>
<main id="main" class="wrap">
  <div class="ns-mast"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">NomadSwipe</a> &rsaquo; <a href="/data/">Data</a> &rsaquo; Long weekends 2027</nav>
  <h1>Long Weekends and Bridge Days 2027: {k} Countries</h1></div>
  <p>Every nationwide public holiday in 2027 (for the UK, every bank holiday in England and Wales) that falls on a Monday, Tuesday, Thursday or Friday, for {names_list()}. A Monday or Friday holiday gives a 3-day weekend with no leave. A Tuesday or Thursday holiday gives a 4-day weekend if you take the one day in between (the PTO day). Download the tables as <a href="/data/long-weekends-2027.csv">CSV</a> or add them to your calendar as <a href="/data/long-weekends-2027.ics">ICS</a>.</p>
  <p>Know how many leave days you have? The <a href="/pto-stretcher.html">PTO stretcher</a> finds the 2027 breaks that turn them into the most days off, for nine of these countries.</p>
  <p>In Spanish: <a href="/es/semana-santa-2027.html" hreflang="es-419" lang="es">Semana Santa 2027: fechas y feriados</a> (Holy Week dates).</p>
<!-- lw:section:start -->
{section}
<!-- lw:section:end -->
{SPRING_BLOCK}
  <h2>Method and source</h2>
  <p>Source: <a href="https://date.nager.at/">Nager.Date</a> public holiday API, <code>https://date.nager.at/api/v3/PublicHolidays/{YEAR}/XX</code>, retrieved {today}. We keep nationwide public holidays, so days that apply to some regions, states or counties only are left out. The UK rows are the bank holidays of England and Wales, checked against <a href="https://www.gov.uk/bank-holidays">gov.uk</a>; Scotland and Northern Ireland differ. The US rows are federal days off, which private employers do not have to give. Days on which only banks close are left out (Good Friday and the day after Ascension in Belgium, Maundy Thursday and Good Friday in Mexico). Mexico's 1 May stays on its Saturday, because the labour law does not move it. Holidays on a Wednesday, Saturday or Sunday are not listed. The time-off window counts adjoining weekends and other nationwide holidays, and uses {YEAR} holidays only (plus, for the United States, Friday 31 December, listed by the API under {YEAR+1}), so a window at either end of the year may run longer than shown. Dates are as the API lists them: a country that moves a holiday to another day (for example a substitute Monday) may differ, so check your employer's calendar before you book. Employers' own extra days are not counted.{missing_note}</p>
  <h2>Licence and reuse</h2>
  <p>Cite as: Chertkov, G. (2026). NomadSwipe long weekends and bridge days 2027. Zenodo. <a href="https://doi.org/10.5281/zenodo.25218224">https://doi.org/10.5281/zenodo.25218224</a>. License CC-BY-4.0.</p>
  <p>Free to reuse under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>: credit "NomadSwipe" with a link to this page. Underlying holiday data: Nager.Date. Datasets on one page: <a href="/data/">NomadSwipe data</a>.</p>
  <h2>Corrections</h2>
  <p>Spotted a wrong date? Email <a href="mailto:support@nomadswipe.com?subject=Long%20weekends%202027">support@nomadswipe.com</a> with the official source. We fix confirmed errors and update the date at the top of the page. Last built {today}.</p>
  <p>Writing about this? Images, figures and the press kit are on the <a href="/press.html">press page</a>.</p>
  <p>27 December 2026: added Friday 31 December 2027 for the United States, the federal day off for New Year's Day 2028 (<a href="https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/">opm.gov</a>): 105 breaks, not 104.</p>
  <p>26 December 2026: added New Year's Day, Easter Monday and the summer bank holiday for England and Wales; removed bank-only days in Belgium and Mexico, and a Friday 30 April in Mexico that is not a holiday. Files downloaded before that date hold the old rows. The totals now count two holidays inside one break once: 104 breaks, not 111. The rows did not change.</p>
</main>

<!-- ns-cta:start -->
<section class="ns-close" data-ask="closing" aria-label="Get NomadSwipe">
  <p class="ns-close__h">Swipe the world.</p>
  <p class="ns-close__say">Real places in any city. Keep the ones you like and see your trip on one map.</p>
  <div class="ns-close__get"><a class="ns-ask__play" href="/go/play/closing/data-hub" rel="nofollow"><img src="/static/ns/play-badge.png" width="188" height="56" alt="Get it on Google Play"></a><a class="ns-ask__as" href="/go/ios/closing/data-hub" rel="nofollow"><img src="/static/ns/app-store-badge.svg" width="168" height="56" alt="Download on the App Store"></a></div>
  <p class="ns-ask__note">Opens Google Play or the App Store.</p>
  <p class="ns-desk"><img src="/static/ns/qr/data-hub.svg" width="96" height="96" alt="QR code that opens nomadswipe.com/get on your phone"><span>Scan with your phone</span> <a data-handoff="email" href="mailto:?subject=NomadSwipe%20for%20my%20phone&amp;body=Open%20this%20on%20your%20phone%3A%20https%3A%2F%2Fnomadswipe.com%2Fgo%2Fapp%2Fqr%2Fdata-hub">Email myself the link</a></p>
  <p class="ns-close__map"><a href="/?from=data-hub&amp;via=close" data-home="close">Try the live map first</a></p>
</section>
<!-- ns-cta:end -->
<footer><div class="wrap">
  <p class="ns-foot"><a href="/">NomadSwipe</a> <a href="/alternatives/">All guides</a> <a href="/support.html">Support</a> <a href="/privacypolicy.html">Privacy</a> <a href="/terms.html">Terms</a> <a href="/pt/data/feriados-prolongados-2027.html" hreflang="pt-BR" lang="pt-BR">Em português</a> <a href="/es/data/puentes-2027.html" hreflang="es-419" lang="es-419">En español</a> <a href="#" onclick="window.nsConsent&&nsConsent.open();return false">Cookie settings</a></p>
</div></footer>

<!-- ns-cta:start -->
<script defer src="/static/ns/cta.js" data-slug="data-hub"></script>
<!-- ns-cta:end -->
</body>
</html>
"""


def selfcheck():
    from html.parser import HTMLParser
    src = PAGE.read_text(encoding="utf-8")

    class P(HTMLParser):
        rows = 0
        ld = None
        _in = False
        _body = False

        def handle_starttag(self, tag, attrs):
            if tag == "tbody":
                self._body = True
            if tag == "tr" and self._body:
                self.rows += 1
            if tag == "script" and ("type", "application/ld+json") in attrs:
                self._in = True

        def handle_endtag(self, tag):
            if tag == "tbody":
                self._body = False
            if tag == "script":
                self._in = False

        def handle_data(self, data):
            if self._in:
                self.ld = json.loads(data)

    p = P()
    p.feed(src)
    csv_rows = len(list(csv.DictReader(io.StringIO(CSV.read_text(encoding="utf-8-sig")))))
    vevents = ICS.read_bytes().count(b"BEGIN:VEVENT")
    assert p.rows == csv_rows == vevents > 0, (p.rows, csv_rows, vevents)
    parts = [(DATA / f"long-weekends-2027-{c.lower()}.ics").read_bytes() for c, _ in COUNTRIES]
    assert sum(t.count(b"BEGIN:VEVENT") for t in parts) == vevents, "country files and the full file differ"
    assert all(len(line) <= 75 for t in parts + [ICS.read_bytes()] for line in t.split(b"\r\n"))
    assert p.ld and p.ld["@graph"][0]["@type"] == "Dataset"
    print(f"selfcheck ok: html rows={p.rows} csv rows={csv_rows} ics VEVENT={vevents} json-ld parsed")


def main():
    with ThreadPoolExecutor(len(COUNTRIES)) as ex:
        raw = dict(ex.map(fetch_country, [c for c, _ in COUNTRIES]))
    missing = [c for c, _ in COUNTRIES if not raw[c]]
    for c in missing:
        print(f"WARNING {c}: Nager.Date has no {YEAR} data (empty answer); left out of the page, CSV and ICS")
    COUNTRIES[:] = [(c, n) for c, n in COUNTRIES if c not in missing]
    MISSING[:] = [n for c, n in ALL if c in missing]
    results = {c: rows_for(c, n, raw[c]) for c, n in COUNTRIES}
    today = date.today().isoformat()
    n, section = build_section(results, today)
    skin, cta_style = blocks_from_existing()
    asides, old = asides_from_existing(), PAGE.read_text(encoding="utf-8") if PAGE.exists() else ""
    PAGE.write_text(place_asides(page(section, skin, cta_style, today, n, len(COUNTRIES)), asides, old), encoding="utf-8", newline="\n")
    CSV.write_text(csv_text(results), encoding="utf-8-sig", newline="")  # Excel needs the BOM
    stamp = today.replace("-", "") + "T000000Z"
    ICS.write_bytes(ics_text(results, stamp).encode("utf-8"))
    for c, _ in COUNTRIES:
        (DATA / f"long-weekends-2027-{c.lower()}.ics").write_bytes(ics_text(results, stamp, c).encode("utf-8"))
    for c, nme in COUNTRIES:
        r, nat, tot = results[c]
        print(f"{c}: {tot} listed, {nat} nationwide, {len(r)} rows")
    selfcheck()


if __name__ == "__main__":
    main()
