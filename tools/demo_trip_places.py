"""The places demo_trip_link accepts (NomadSwipe database, table private.demo_trip_places), written from the site's own decks.
Run after a city deck gains places: python -X utf8 tools/demo_trip_places.py > places.sql, then run that SQL. A slug that is not
in the table makes "Open these on my phone" answer an error for every list that holds it (Bb864a2)."""
import json, sys
from pathlib import Path

HOME = Path(__file__).resolve().parent.parent / "static/ns/home"
# The id, country code and centre the app itself uses for each city (table destinations).
CITIES = {
    "Amsterdam": ("seed:nld:Amsterdam", "NLD", 52.3676, 4.9041),
    "Athens": ("city-Athens-GRC-1", "GRC", 37.984166, 23.728055),
    "Barcelona": ("seed:esp:Barcelona", "ESP", 41.387, 2.17),
    "Budapest": ("seed:hun:Budapest", "HUN", 47.4979, 19.0402),
    "Lisbon": ("global:de511df1-03ca-4e31-845e-4523b908aee5", "PRT", 38.71667, -9.13333),
    "Mexico City": ("global:8a9b7638-fe3d-40ce-9f64-83c128e21459", "MEX", 19.419444, -99.145556),
    "Porto": ("global:decb032e-cf4c-42c5-9de5-51e9234fc499", "PRT", 41.14961, -8.61099),
    "Rome": ("global:9c493e88-4a6f-476e-b1dc-1cbe91bbd7c7", "ITA", 41.89193, 12.51133),
}


def rows():
    for deck in sorted((HOME / "city").glob("*.json")):
        for p in json.loads(deck.read_text(encoding="utf-8")):
            if not p["slug"].startswith(deck.stem + "-"):
                continue  # one of the eight home demo places, in the table since the migration
            pid, cc, lat, lng = CITIES[p["city"]]
            # shortcut: 600 px photos, the only size the city decks have; add 1200 ones if they look soft in the app
            photo = HOME / p["photo600"]
            assert photo.exists(), p["slug"]
            c = p["credit"]
            yield p["slug"], {"gpid": f"poi-demo-{p['slug']}", "city": p["city"], "cc": cc, "pid": pid, "lat": lat, "lng": lng,
                              "title": p["title"], "cat": p["category"], "clat": p["lat"], "clng": p["lon"],
                              "photo": f"https://nomadswipe.com/static/ns/home/{p['photo600']}",
                              "credit": f"{p['category']}. Photo: {c['creator']}, {c['licence']}, Wikimedia Commons"}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", newline="\n")
    q = lambda v: "'" + v.replace("'", "''") + "'"
    print("insert into private.demo_trip_places (slug, place) values")
    print(",\n".join(f"  ({q(s)}, {q(json.dumps(p, ensure_ascii=False))})" for s, p in rows()))
    print("on conflict (slug) do update set place = excluded.place;")
