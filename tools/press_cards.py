"""Draw the five stat cards on /press.html from the data behind them (B4da744). Run after a data page is refreshed:
    python -X utf8 tools/press_cards.py
Then update the same figures in press.html and pt/imprensa.html: tests/press-figures.test.js fails until all of them match.
Each PNG carries its figure and date as text, which is what the test reads. Needs Pillow and the Windows Georgia and Arial fonts."""
import csv
import re
from datetime import date
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, PngImagePlugin

ROOT = Path(__file__).resolve().parent.parent
rows = lambda name: list(csv.DictReader((ROOT / "data" / name).open(encoding="utf-8-sig")))
page = lambda name: (ROOT / name).read_text(encoding="utf-8")
long_date = lambda iso: f"{date.fromisoformat(iso):%d %B %Y}".lstrip("0")


def cards():
    cities, weekends, cowork = rows("city-places-2026-12.csv"), rows("long-weekends-2027.csv"), rows("osm-coworking-2026-12.csv")
    top, read = max(cowork, key=lambda r: float(r["per_100k"])), max(r["query_date"] for r in cowork)
    stats = page("data/travel-planning-statistics.html")
    n = re.search(r"<title>[^<]*?(\d+) Sourced Figures", stats)[1]
    stats_cite = f"NomadSwipe (2026). Travel planning statistics 2026: {n} sourced figures. https://nomadswipe.com/data/travel-planning-statistics.html. CC BY 4.0."
    quit_ = re.search(r"(\d+%) of (\d+) low-star Google Play reviews", stats)
    return {
        "places-per-city": (f"{sum(int(r['places']) for r in cities):,}", f"places across {len(cities)} cities", "As of 7 December 2026",
                            "Cite as: Chertkov, G. (2026). NomadSwipe city places dataset (December 2026). Zenodo. https://doi.org/10.5281/zenodo.25029334. CC-BY-4.0."),
        "travel-planning-statistics": (n, "sourced travel planning figures, each linked to its publisher",
                                       re.search(r"Updated \d+ \w+ \d{4}", stats)[0], "Cite as: " + stats_cite),
        "long-weekends-2027": (str(len({(r["country"], r["time_off_start"], r["time_off_end"]) for r in weekends})), f"long weekends and bridge days in 2027 across {len({r['country'] for r in weekends})} countries",
                               "Dated 26 December 2026", "Source: nomadswipe.com/data/long-weekends-2027"),
        "why-people-quit": (quit_[1], f"of {quit_[2]} low-star Google Play reviews of six rival planners name bugs and lag, the most-cited reason people quit a trip app",
                            "As of 10 December 2026", "Same cite line as the travel planning statistics 2026 page: " + stats_cite),
        "coworking-spaces": (str(sum(int(r["count"]) for r in cowork)),
                             f"coworking spaces mapped in OpenStreetMap across {len(cowork)} nomad cities, with {top['city']} highest at {float(top['per_100k']):.1f} per 100,000 residents",
                             f"Data read {long_date(read)}",
                             f'Cite as: NomadSwipe, "Coworking Spaces per 100,000 Residents in {len(cowork)} Nomad Cities", data read {read}. '
                             "https://nomadswipe.com/data/coworking-spaces-by-city.html. Data © OpenStreetMap contributors, ODbL."),
    }


def draw(name, big, text, dated, cite):
    im = Image.new("RGB", (1200, 675), (0, 68, 107))
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 14, 675), fill=(244, 183, 78))
    font = lambda f, size: ImageFont.truetype(f, size)

    def lines(s, f, y, fill, step):
        line = ""
        for word in s.split() + [None]:
            if word is None or d.textlength(f"{line} {word}".strip(), font=f) > 1040:
                d.text((70, y), line, font=f, fill=fill)
                y, line = y + step, ""
            line = f"{line} {word}".strip()
        return y

    d.text((70, 48), big, font=font("georgiab.ttf", 165), fill="white")
    y = lines(text, font("georgia.ttf", 42), 254, "white", 54)
    y = lines(dated, font("arialbd.ttf", 31), y + 14, (244, 183, 78), 45)
    lines(cite, font("arial.ttf", 25), y, (205, 224, 236), 34)
    d.text((70, 630), "NomadSwipe  |  nomadswipe.com/press.html  |  CC BY 4.0", font=font("arialbd.ttf", 24), fill="white")
    info = PngImagePlugin.PngInfo()
    info.add_text("Description", f"{big} {text}. {dated}.")
    im.save(ROOT / f"press/media/nomadswipe-stat-{name}-1200x675.png", pnginfo=info, optimize=True)


if __name__ == "__main__":
    for name, card in cards().items():
        draw(name, *card)
        print(name, "|", *card[:3])
