"""One .ics beside each dated holiday page, from the dates that page prints, and one add-to-calendar line on the page (B9a0b53).

Run from anywhere: python -X utf8 tools/holiday-page-ics.py   (rewrites the .ics files and the line; a rerun changes nothing)
The Indonesian dates are read from the page's two official tables. The other three pages print dates in prose, so they are listed
here, and calendar() fails when the page no longer holds the words. No event says "day off": the pages do not either (Bda3915).
"""
import importlib.util, re
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
_s = importlib.util.spec_from_file_location("city_ics", ROOT / "tools" / "city-ics.py")
city = importlib.util.module_from_spec(_s)
_s.loader.exec_module(city)
STAMP = "20261227T000000Z"  # fixed so a rerun leaves the files byte-identical

# page: calendar name, note on every event, words of the page line, the text that line follows,
# events (first day, last day, title, words the page must still print)
PAGES = {
  "pt/carnaval-2027": ("Carnaval 2027", "Confira a programação oficial da cidade perto da data. Datas e fontes: ",
    ("Adicione estas datas ao seu calendário", "app de calendário", "Google Agenda"), "<h2>Datas por cidade</h2>\n", [
      ("2027-02-04", "2027-02-04", "Carnaval de Salvador: abertura oficial", "Abertura oficial na quinta-feira, 4 de fevereiro"),
      ("2027-02-05", "2027-02-06", "Carnaval de São Paulo: Grupo Especial no Anhembi", "Grupo Especial sexta 5 e sábado 6 de fevereiro"),
      ("2027-02-06", "2027-02-09", "Carnaval 2027 (sábado a terça-feira)", "vai de sábado, 6, a terça-feira, 9 de fevereiro"),
      ("2027-02-07", "2027-02-09", "Carnaval do Rio: Grupo Especial no Sambódromo", "domingo 7, segunda 8 e terça 9 de fevereiro"),
      ("2027-02-10", "2027-02-10", "Quarta-feira de Cinzas", "Quarta-feira de Cinzas em 10 de fevereiro")]),
  "es/semana-santa-2027": ("Semana Santa 2027", "Si es feriado depende del país. Feriados por país y fuentes: ",
    ("Añade estas fechas a tu calendario", "app de calendario", "Google Calendar"),
    "<li>Domingo de Pascua (Resurrección): 28 de marzo</li>\n  </ul>\n", [
      ("2027-03-21", "2027-03-21", "Domingo de Ramos", "Domingo de Ramos: 21 de marzo"),
      ("2027-03-25", "2027-03-25", "Jueves Santo", "Jueves Santo: 25 de marzo"),
      ("2027-03-26", "2027-03-26", "Viernes Santo", "Viernes Santo: 26 de marzo"),
      ("2027-03-28", "2027-03-28", "Domingo de Pascua", "Domingo de Pascua (Resurrección): 28 de marzo")]),
  "es/data/dia-de-muertos-2027": ("Día de Muertos 2027", "Los programas oficiales de 2027 no estaban publicados en diciembre de 2026. Guía y fuentes: ",
    ("Añade estas fechas a tu calendario", "app de calendario", "Google Calendar"), "no los damos por hechos.</li>\n  </ul>\n", [
      ("2027-11-01", "2027-11-01", "Día de Muertos (1 de noviembre)", "1 de noviembre de 2027 (lunes)"),
      ("2027-11-02", "2027-11-02", "Día de Muertos (2 de noviembre)", "2 de noviembre de 2027 (martes)")]),
  "id/libur-panjang-2027": ("Libur nasional dan cuti bersama 2027", "Cek pembaruan resmi sebelum membeli tiket. Semua libur panjang 2027: ",
    ("Tambahkan 26 tanggal ini ke kalender Anda", "aplikasi kalender", "Google Kalender"),
    "<h2>Daftar resmi libur nasional 2027 (18 hari)</h2>\n", None),
}


def official_rows(html):
    """(day, day, title, words) of the Indonesian page: 18 national holidays and 8 cuti bersama, by date."""
    out = []
    for head, prefix in (("Daftar resmi libur nasional 2027", ""), ("Daftar resmi cuti bersama 2027", "Cuti bersama: ")):
        table = html.split("<h2>" + head, 1)[1].split("</table>", 1)[0]
        out += [(d, d, prefix + name, name) for d, name in re.findall(r'<time datetime="([\d-]+)">[^<]*</time></th><td>([^<]+)</td>', table)]
    return sorted(out)


def calendar(page, html):
    name, note, _, _, events = PAGES[page]
    url, slug = f"https://nomadswipe.com/{page}.html", page.rsplit("/", 1)[1]
    L = ["BEGIN:VCALENDAR", "VERSION:2.0", f"PRODID:-//NomadSwipe//{slug}//{page[:2].upper()}", "CALSCALE:GREGORIAN",
         "X-WR-CALNAME:" + city.esc(name), "REFRESH-INTERVAL;VALUE=DURATION:P7D", "X-PUBLISHED-TTL:P7D"]
    for n, (a, b, title, words) in enumerate(events or official_rows(html)):
        assert words in html, f"{page} no longer prints: {words}"
        end = date.fromisoformat(b) + timedelta(days=1)
        L += ["BEGIN:VEVENT", f"UID:{a}-{n}@{slug}.nomadswipe.com", f"DTSTAMP:{STAMP}", f"DTSTART;VALUE=DATE:{a.replace('-', '')}",
              f"DTEND;VALUE=DATE:{end:%Y%m%d}", "SUMMARY:" + city.esc(title), "DESCRIPTION:" + city.esc(note + url),
              f"URL:{url}", "TRANSP:TRANSPARENT", "END:VEVENT"]
    return "".join(city.fold(x) + "\r\n" for x in L + ["END:VCALENDAR"])


def line(page):
    lead, app, google = PAGES[page][2]
    file = f"nomadswipe.com/{page}.ics"
    return (f'  <p class="add-ics">{lead}: <a href="webcal://{file}" rel="nofollow">{app}</a> / '
            f'<a href="https://calendar.google.com/calendar/r?cid=webcal%3A%2F%2F{file.replace("/", "%2F")}" target="_blank" rel="noopener nofollow">{google}</a> / '
            f'<a href="/{page}.ics" rel="nofollow" download>.ics</a></p>\n')


def main():
    for page, (_, _, _, after, _) in PAGES.items():
        p = ROOT / (page + ".html")
        raw = p.read_bytes().decode("utf-8")
        html = re.sub(r'  <p class="add-ics">.*</p>\n', "", raw.replace("\r\n", "\n"))
        assert html.count(after) == 1, f"{page}: the place for the line is gone"
        text = calendar(page, html)
        new = html.replace(after, after + line(page))
        p.write_bytes((new.replace("\n", "\r\n") if "\r\n" in raw else new).encode("utf-8"))
        (ROOT / (page + ".ics")).write_bytes(text.encode("utf-8"))
        print(page, text.count("BEGIN:VEVENT"))


if __name__ == "__main__":
    main()
