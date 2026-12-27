// Run: node --test tests/press-figures.test.js
// The press pages, llms-full.txt and the stat pictures quote figures from our data pages. They are copies, and they went stale twice when a
// data page was refreshed (B565d11, Beecb15), so each figure is read here from its source. Redraw the pictures with tools/press_cards.py.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const csv = (p) => {
  const [head, ...lines] = read(`data/${p}`).replace(/^\uFEFF/, "").trim().split(/\r?\n/).map((l) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, "")));
  return lines.map((l) => Object.fromEntries(head.map((h, i) => [h, l[i]])));
};
const sum = (rows, k) => rows.reduce((a, r) => a + Number(r[k]), 0);
const PT = "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split(" ");
const EN = "January February March April May June July August September October November December".split(" ");

function figures() {
  const cities = csv("city-places-2026-12.csv"), weekends = csv("long-weekends-2027.csv"), cowork = csv("osm-coworking-2026-12.csv");
  const top = cowork.reduce((a, b) => (Number(b.per_100k) > Number(a.per_100k) ? b : a));
  const rate = Number(top.per_100k).toFixed(1), iso = cowork.map((r) => r.query_date).sort().pop();
  const [y, m, d] = iso.split("-").map(Number), places = sum(cities, "places").toLocaleString("en-US");
  const breaks = new Set(weekends.map((r) => r.country + r.time_off_start + r.time_off_end)).size; // two holidays inside one break count once
  const countries = new Set(weekends.map((r) => r.country)).size, spaces = sum(cowork, "count");
  const stats = read("data/travel-planning-statistics.html");
  const n = stats.match(/<title>[^<]*?(\d+) Sourced Figures/)[1], updated = stats.match(/Updated \d+ \w+ \d{4}/)[0];
  const [, share, reviews] = stats.match(/(\d+%) of (\d+) low-star Google Play reviews/);
  return {
    en: [`${places} places across ${cities.length} cities`, `${updated}, ${n} sourced travel planning figures`,
      `${breaks} long weekends and bridge days in 2027 across ${countries} countries`, `${share} of ${reviews} low-star Google Play reviews`,
      `Data read ${d} ${EN[m - 1]} ${y}, ${spaces} coworking spaces are mapped in OpenStreetMap across ${cowork.length} nomad cities, with ${top.city} highest at ${rate} per 100,000`,
      `data read ${iso}`],
    links: [`Places per city: ${places}`, `Travel planning statistics: ${n} figures`, `Long weekends 2027: ${breaks}`,
      `Why people quit trip apps: ${share}`, `Coworking spaces: ${spaces}`],
    pt: [`${places.replace(",", ".")} lugares em ${cities.length} cidades`, `${n} estatísticas de planejamento`,
      `${breaks} feriados prolongados e dias de ponte em 2027 em ${countries} países`, `${share} de ${reviews} avaliações`,
      `Com dados lidos em ${d} de ${PT[m - 1]} de ${y}, ${spaces} espaços de coworking estão mapeados no OpenStreetMap em ${cowork.length} cidades`,
      `${rate.replace(".", ",")} por 100.000`, `data read ${iso}`],
    cards: { "places-per-city": `${places} places across ${cities.length} cities`,
      "travel-planning-statistics": `${n} sourced travel planning figures, each linked to its publisher. ${updated}`,
      "long-weekends-2027": `${breaks} long weekends and bridge days in 2027 across ${countries} countries`,
      "why-people-quit": `${share} of ${reviews} low-star Google Play reviews`,
      "coworking-spaces": `${spaces} coworking spaces mapped in OpenStreetMap across ${cowork.length} nomad cities, with ${top.city} highest at ${rate} per 100,000 residents. Data read ${d} ${EN[m - 1]} ${y}` },
  };
}

const f = figures();
// llms-full.txt cuts long pages, so only the figures near the top of the press pages are checked there.
for (const [file, wanted] of [["press.html", [...f.en, ...f.links]], ["pt/imprensa.html", f.pt], ["llms-full.txt", [...f.en, ...f.pt]]]) {
  test(`${file} quotes the figures its data pages hold`, () => {
    const text = read(file);
    assert.deepEqual(wanted.filter((w) => !text.includes(w)), []);
  });
}

test("every stat picture on press.html was drawn from today's data", () => {
  const linked = [...new Set([...read("press.html").matchAll(/nomadswipe-stat-([\w-]+)-1200x675\.png/g)].map((m) => m[1]))].sort();
  assert.deepEqual(linked, Object.keys(f.cards).sort());
  for (const name of linked) {
    const png = fs.readFileSync(path.join(__dirname, "..", `press/media/nomadswipe-stat-${name}-1200x675.png`)).toString("latin1");
    assert.ok(png.includes(`Description\0${f.cards[name]}`), `${name}: run tools/press_cards.py`);
  }
});
