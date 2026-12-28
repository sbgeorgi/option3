"""Writes data/calendars/<city>-2027.ics: national public holidays for the 10 deck cities, 25 Dec 2026 to 31 Dec 2027 (Bdbc7e4).
Run `python tools/city-ics.py` from the repo root to (re)write the files, `python tools/city-ics.py --check` for the self-check.
Holiday rows: Nager.Date national (global) holidays read 2026-12-14, the same source as the bundled long-weekend table in the app (Be6a41c);
Thailand from OfficeHolidays "National Holiday" rows (Nager.Date has no Thailand data). Friday-closed counts: /alternatives/open-on-christmas-and-new-years-day.html (Bad037c, 9 Dec 2026).
shortcut: the table is pasted in, not fetched; refresh it by hand each December (the dates are 2027 only), and regional holidays are left out.
Mexico corrected 2026-12-26: Maundy Thursday and Good Friday close banks only, and Labour Day stays on 1 May (B5dd623).
United States 2027-12-31 added 2026-12-27: New Year's Day 2028 is a Saturday, so the federal day off is that Friday (B2057db)."""
import os, sys
from datetime import date, timedelta

NAGER = "Nager.Date (date.nager.at), national holidays, read 14 December 2026"
OFFICE = "OfficeHolidays Thailand 2027 (officeholidays.com), National Holiday rows, read 14 December 2026"
STAMP = "20261214T000000Z"  # fixed so a rerun leaves the files byte-identical
SITE = "https://nomadswipe.com"

HOL = {
  "PT": ["2026-12-25 Christmas Day", "2027-01-01 New Year's Day", "2027-02-09 Carnival", "2027-03-26 Good Friday", "2027-03-28 Easter Sunday", "2027-04-25 Freedom Day", "2027-05-01 Labour Day", "2027-05-27 Corpus Christi", "2027-06-10 National Day", "2027-08-15 Assumption Day", "2027-10-05 Republic Day", "2027-11-01 All Saints Day", "2027-12-01 Restoration of Independence", "2027-12-08 Immaculate Conception", "2027-12-25 Christmas Day"],
  "GR": ["2026-12-25 Christmas Day", "2027-01-01 New Year's Day", "2027-01-06 Epiphany", "2027-03-15 Clean Monday", "2027-03-25 Annunciation", "2027-03-25 Independence Day", "2027-04-30 Good Friday", "2027-05-01 Labour Day", "2027-05-02 Easter Sunday", "2027-05-03 Easter Monday", "2027-06-20 Pentecost", "2027-06-21 Whit Monday", "2027-08-15 Assumption Day", "2027-10-28 Ochi Day", "2027-12-25 Christmas Day", "2027-12-26 St. Stephen's Day"],
  "US": ["2026-12-25 Christmas Day", "2027-01-01 New Year's Day", "2027-01-18 Martin Luther King, Jr. Day", "2027-02-15 Presidents Day", "2027-05-31 Memorial Day", "2027-06-18 Juneteenth National Independence Day", "2027-07-05 Independence Day", "2027-09-06 Labour Day", "2027-10-11 Columbus Day", "2027-11-11 Veterans Day", "2027-11-25 Thanksgiving Day", "2027-12-24 Christmas Day", "2027-12-31 New Year's Day 2028 (observed)"],
  "AR": ["2026-12-25 Christmas Day", "2027-01-01 New Year's Day", "2027-02-08 Carnival", "2027-02-09 Carnival", "2027-03-24 Day of Remembrance for Truth and Justice", "2027-03-26 Good Friday", "2027-04-02 Day of the Veterans and Fallen of the Malvinas War", "2027-05-01 Labour Day", "2027-05-25 May Revolution", "2027-06-20 General Manuel Belgrano Memorial Day", "2027-06-21 Anniversary of the Passing of General Martín Miguel de Güemes", "2027-07-09 Independence Day", "2027-08-16 General José de San Martín Memorial Day", "2027-10-11 Day of Respect for Cultural Diversity", "2027-11-20 National Sovereignty Day", "2027-12-08 Immaculate Conception Day", "2027-12-25 Christmas Day"],
  "MX": ["2026-12-25 Christmas Day", "2027-01-01 New Year's Day", "2027-02-01 Constitution Day", "2027-03-15 Benito Juárez's birthday", "2027-05-01 Labour Day", "2027-09-16 Independence Day", "2027-11-15 Revolution Day", "2027-12-25 Christmas Day"],
  "ES": ["2026-12-25 Christmas Day", "2027-01-01 New Year's Day", "2027-01-06 Epiphany", "2027-03-26 Good Friday", "2027-05-01 Labour Day", "2027-08-15 Assumption", "2027-10-12 National Day of Spain", "2027-11-01 All Saints Day", "2027-12-06 Constitution Day", "2027-12-08 Immaculate Conception", "2027-12-25 Christmas Day"],
  # no 2026-12-25 row: not a Thai public holiday (Bad037c)
  "TH": ["2027-01-01 New Year's Day", "2027-02-21 Makha Bucha", "2027-02-22 Makha Bucha (in lieu)", "2027-04-06 Chakri Day", "2027-04-13 Songkran", "2027-04-14 Songkran", "2027-04-15 Songkran", "2027-05-01 Labour Day", "2027-05-03 Labour Day (in lieu)", "2027-05-04 Coronation Day", "2027-05-20 Visakha Bucha Day", "2027-06-03 H.M. Queen's Birthday", "2027-07-19 Asahna Bucha Day", "2027-07-28 H.M. King's Birthday", "2027-08-12 H.M. Queen Mother's Birthday", "2027-10-13 The Passing of King Bhumibol", "2027-10-25 Chulalongkorn Day", "2027-12-06 King Bhumibol's Birthday", "2027-12-10 Constitution Day", "2027-12-31 New Year's Eve"],
}

# slug, city, country name, country code, stored places with hours (n) and stored as closed on Friday, from Bad037c
CITIES = [
  ("porto", "Porto", "Portugal", "PT", 525, 2), ("athens", "Athens", "Greece", "GR", 240, 1),
  ("chiang-mai", "Chiang Mai", "Thailand", "TH", 284, 3), ("new-york-city", "New York City", "United States", "US", 229, 1),
  ("chicago", "Chicago", "United States", "US", 186, 3), ("lisbon", "Lisbon", "Portugal", "PT", 202, 0),
  ("tucson", "Tucson", "United States", "US", 195, 2), ("buenos-aires", "Buenos Aires", "Argentina", "AR", 94, 0),
  ("mexico-city", "Mexico City", "Mexico", "MX", 164, 1), ("barcelona", "Barcelona", "Spain", "ES", 89, 2),
]
OBSERVED = ("2027-06-18", "2027-12-24", "2027-12-31")  # US Fridays before a Saturday holiday: Federal Reserve Banks stay open (federalreserve.gov/aboutthefed/k8.htm, read 2026-12-27)
FRIDAY_DAYS = ("2026-12-25", "2027-01-01")  # the two Fridays Bad037c measured


def esc(s):  # RFC 5545 TEXT escaping
    return s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def fold(line):  # content lines are at most 75 octets, continuation lines start with one space
    b, out = line.encode("utf-8"), []
    while len(b) > 75:
        cut = 75
        while (b[cut] & 0xC0) == 0x80: cut -= 1  # never split a UTF-8 character
        out.append(b[:cut].decode("utf-8"))
        b = b" " + b[cut:]
    out.append(b.decode("utf-8"))
    return "\r\n".join(out)


def calendar(slug, city, country, cc, n, closed):
    src = OFFICE if cc == "TH" else NAGER
    L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NomadSwipe//City holidays 2027//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
         f"X-WR-CALNAME:{esc(city)} holidays and closures 2027 (NomadSwipe)",
         "X-WR-CALDESC:" + esc(f"National public holidays in {country} for {city}, 25 December 2026 to 31 December 2027. Source: {src}."),
         "REFRESH-INTERVAL;VALUE=DURATION:P7D", "X-PUBLISHED-TTL:P7D"]
    for i, row in enumerate(HOL[cc]):
        d, name = row.split(" ", 1)
        end = (date.fromisoformat(d) + timedelta(days=1)).strftime("%Y%m%d")
        desc = f"National public holiday in {country}: banks, offices and many shops close, and opening hours can change. Source: {src}."
        if cc == "US" and d in OBSERVED:
            read = src.replace("14 December", "27 December") if d == "2027-12-31" else src
            desc = f"Federal day off in {country}, because the holiday itself is a Saturday: federal offices close, while many banks and shops stay open. Source: {read}."
        if d in FRIDAY_DAYS:
            desc += f" In NomadSwipe's stored hours for {city}, {closed} of {n} places are listed as closed on Fridays (9 December 2026)."
        desc += f" Plan {city} by swiping real places: {SITE}/go/app/ics/{slug}?d={slug}"
        L += ["BEGIN:VEVENT", f"UID:{slug}-{d}-{i}@nomadswipe.com", f"DTSTAMP:{STAMP}", f"DTSTART;VALUE=DATE:{d.replace('-', '')}", f"DTEND;VALUE=DATE:{end}",
              f"SUMMARY:{esc(city + ': ' + name)}", f"DESCRIPTION:{esc(desc)}", f"URL:{SITE}/go/app/ics/{slug}?d={slug}", "CATEGORIES:Public holiday", "TRANSP:TRANSPARENT", "END:VEVENT"]
    L.append("END:VCALENDAR")
    return "".join(fold(x) + "\r\n" for x in L)


def build(root="."):
    os.makedirs(os.path.join(root, "data", "calendars"), exist_ok=True)
    for c in CITIES:
        with open(os.path.join(root, "data", "calendars", f"{c[0]}-2027.ics"), "w", encoding="utf-8", newline="") as f:
            f.write(calendar(*c))


def check(root="."):
    page = open(os.path.join(root, "data", "city-calendars.html"), encoding="utf-8").read()
    for slug, city, country, cc, n, closed in CITIES:
        raw = open(os.path.join(root, "data", "calendars", f"{slug}-2027.ics"), "rb").read()
        assert raw == calendar(slug, city, country, cc, n, closed).encode("utf-8"), f"{slug}: file is stale, rerun the script"
        t = raw.decode("utf-8"); lines = t.split("\r\n")
        assert t.endswith("\r\n") and t.count("\n") == t.count("\r\n"), f"{slug}: every line ends CRLF"
        assert lines[0] == "BEGIN:VCALENDAR" and lines[-2] == "END:VCALENDAR" and "VERSION:2.0" in lines and any(x.startswith("PRODID:") for x in lines)
        assert all(len(x.encode("utf-8")) <= 75 for x in lines), f"{slug}: line over 75 octets"
        unfolded = t.replace("\r\n ", "").split("\r\n")
        ev = [i for i, x in enumerate(unfolded) if x == "BEGIN:VEVENT"]
        assert len(ev) == len(HOL[cc]) == unfolded.count("END:VEVENT") and len(ev) >= 8, slug
        assert f'<th scope="row">{city}</th><td>{country}</td><td>{len(ev)}</td>' in page, f"{slug}: event count on data/city-calendars.html is stale"
        uids = [x for x in unfolded if x.startswith("UID:")]
        assert len(set(uids)) == len(uids) == len(ev), f"{slug}: UIDs unique"
        assert unfolded.count(f"DTSTAMP:{STAMP}") == len(ev)
        starts = [x[len("DTSTART;VALUE=DATE:"):] for x in unfolded if x.startswith("DTSTART;VALUE=DATE:")]
        ends = [x[len("DTEND;VALUE=DATE:"):] for x in unfolded if x.startswith("DTEND;VALUE=DATE:")]
        assert len(starts) == len(ends) == len(ev) and starts == sorted(starts), slug
        for s, e in zip(starts, ends):
            d = date.fromisoformat(f"{s[:4]}-{s[4:6]}-{s[6:]}")
            assert len(s) == 8 and "20261225" <= s <= "20271231" and e == (d + timedelta(days=1)).strftime("%Y%m%d"), (s, e)
        assert sum(x.startswith("DESCRIPTION:") and "Source: " in x and f"/go/app/ics/{slug}?d={slug}" in x for x in unfolded) == len(ev), "source line and app link on every event"
        assert f'href="/data/calendars/{slug}-2027.ics"' in page and f'href="webcal://nomadswipe.com/data/calendars/{slug}-2027.ics"' in page, f"{slug}: not linked on data/city-calendars.html"
        assert f'href="https://calendar.google.com/calendar/r?cid=webcal%3A%2F%2Fnomadswipe.com%2Fdata%2Fcalendars%2F{slug}-2027.ics"' in page, f"{slug}: no Google Calendar link"
    print("ok:", len(CITIES), "calendars,", sum(len(HOL[c[3]]) for c in CITIES), "events")


if __name__ == "__main__":
    check() if "--check" in sys.argv else build()
