// Run: node --test tests/itinerary-map.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { textFromHash, splitLines, queriesFor, buildKml, buildCsv, MAX_LINES } = require("../static/itinerary-map.js");

const SAMPLE = `**Day 1: Arrival in Barcelona**
- 9:00 AM: Visit Sagrada Família (book tickets ahead)
- 12:30 - Lunch at La Boqueria Market
2. Park Güell, Barcelona
## Day 2
* Explore the Gothic Quarter – narrow streets
- [Casa Batlló](https://example.com/x)
- Park Güell, Barcelona
`;

test("splits a ChatGPT-style plan into place names", () => {
  assert.deepEqual(splitLines(SAMPLE), [
    "Sagrada Família", "La Boqueria Market", "Park Güell, Barcelona", "Gothic Quarter", "Casa Batlló",
  ]);
});

test("drops bare Day headings, empty lines and duplicates; caps at the limit", () => {
  assert.deepEqual(splitLines("Day 3\n\n---\nRome\nrome"), ["Rome"]);
  assert.deepEqual(splitLines("10 Downing Street\n- 8pm dinner at Rome"), ["10 Downing Street", "Rome"]);
  const many = Array.from({ length: 60 }, (_, i) => "Place " + String.fromCharCode(97 + (i % 26)) + i).join("\n");
  assert.equal(splitLines(many).length, MAX_LINES);
  assert.equal(MAX_LINES, 40);
});

test("reads the Place | category | area lines the prompt pack asks for", () => {
  assert.deepEqual(splitLines("Sagrada Família | landmark | Eixample, Barcelona\nLa Boqueria | market | El Raval, Barcelona"),
    ["Sagrada Família, Eixample, Barcelona", "La Boqueria, El Raval, Barcelona"]);
  assert.deepEqual(queriesFor("Park Güell, Gràcia, Barcelona"), ["Park Güell, Gràcia, Barcelona", "Barcelona"]);
});

test("falls back to the last comma part for geocoding", () => {
  assert.deepEqual(queriesFor("Park Güell, Barcelona"), ["Park Güell, Barcelona", "Barcelona"]);
  assert.deepEqual(queriesFor("Lisbon"), ["Lisbon"]);
});

test("KML escapes XML and writes lon,lat", () => {
  const kml = buildKml([{ name: "Bar & <Grill>", lat: 41.4, lon: 2.17, note: 'a "b"' }], "Trip");
  assert.match(kml, /<name>Bar &amp; &lt;Grill&gt;<\/name>/);
  assert.match(kml, /<coordinates>2\.17,41\.4,0<\/coordinates>/);
  assert.match(kml, /<description>a &quot;b&quot;<\/description>/);
});

test("CSV quotes cells and neutralises formulas", () => {
  const csv = buildCsv([{ name: '=HYPERLINK("x")', lat: 1, lon: 2, note: "a,b" }]);
  assert.equal(csv, "name,latitude,longitude,note\r\n\"'=HYPERLINK(\"\"x\"\")\",1,2,\"a,b\"\r\n");
});

test("reads prefilled text from the URL hash", () => {
  assert.equal(textFromHash("#text=Sagrada%20Fam%C3%ADlia%0APark%20G%C3%BCell%2B"), "Sagrada Família\nPark Güell+");
  assert.equal(textFromHash(""), "");
});

const { photonUrl, fromPhoton, deckSummary } = require("../static/itinerary-map.js");

test("Photon URL carries the city bias; GeoJSON maps to the page's result shape", () => {
  assert.equal(photonUrl("Sagrada Família", { lat: "41.39", lon: "2.16" }),
    "https://photon.komoot.io/api/?limit=5&lang=en&q=Sagrada%20Fam%C3%ADlia&lat=41.39&lon=2.16");
  assert.ok(!photonUrl("Lisbon").includes("&lat="));
  const hit = fromPhoton({ features: [{ geometry: { coordinates: [2.1744, 41.4036] }, properties: { name: "Sagrada Família", city: "Barcelona", state: "Catalonia", country: "Spain" } }] });
  assert.deepEqual(hit, { name: "Sagrada Família", latitude: 41.4036, longitude: 2.1744, admin1: "Barcelona", country: "Spain" });
  const at = (country, lon, lat) => ({ geometry: { coordinates: [lon, lat] }, properties: { name: "Cementerio de la Recoleta", country, osm_value: "cemetery" } });
  const two = { features: [at("Paraguay", -57.59, -25.29), at("Argentina", -58.39, -34.59)] }, ba = { lat: "-34.61", lon: "-58.38" };
  assert.equal(fromPhoton(two, ba).country, "Argentina", "the trip's city decides");
  assert.equal(fromPhoton(two).country, "Paraguay", "no city: Photon's order");
  assert.equal(fromPhoton({ features: two.features.slice(0, 1) }, ba).country, "Paraguay", "nothing near: the first hit, as before");
  const pub = at("Argentina", -58.39, -34.59); pub.properties.osm_value = "pub";
  assert.equal(fromPhoton({ features: [two.features[0], pub] }, ba).country, "Paraguay", "another kind of place nearby does not win");
  assert.equal(fromPhoton({ features: [at("Uruguay", -57.84, -34.47), two.features[1]] }, ba).country, "Uruguay", "a first hit near the city stays");
  assert.equal(fromPhoton({ features: [] }), null);
  assert.equal(fromPhoton(null), null);
});

test("deck summary counts matches per city, most first, and drops misses", () => {
  const L = { k: "Lisbon" }, P = { k: "Porto" }, N = { k: "New York City" };
  assert.deepEqual(deckSummary([L, null, P, L, N, L]), [
    { city: "Lisbon", slug: "lisbon", n: 3 }, { city: "Porto", slug: "porto", n: 1 }, { city: "New York City", slug: "new-york-city", n: 1 }]);
  assert.deepEqual(deckSummary([null, null]), []);
});

test("send-map link round-trips names and city through hashParam, and drops the QR over the cap", () => {
  const { mapLink, hashParam, openedHash } = require("../static/itinerary-map.js");
  const link = mapLink(["Torre de Belém", "Fish & Chips #1 + Co", "Two\nLines", ""], "São Paulo");
  assert.ok(link.url.startsWith("https://nomadswipe.com/go/app/copy/itinerary-to-map?to=/itinerary-to-map.html?utm_source=share_sheet#text="));
  // phone opens are counted apart; only the shared link is tagged, the QR stays short
  assert.equal(link.qrUrl, link.url.replace("/go/app/copy/", "/go/app/qr/").replace("?utm_source=share_sheet", ""));
  const hash = openedHash(new URL(link.url), null);
  assert.equal(hashParam(hash, "text"), "Torre de Belém\nFish & Chips #1 + Co\nTwo Lines");
  assert.equal(hashParam(hash, "city"), "São Paulo");
  assert.ok(!mapLink(["a"], "").url.includes("city="));
  const base = mapLink(["a"]).qrUrl.length - 1;
  assert.equal(mapLink(["a".repeat(1200 - base)]).qr, true);
  assert.equal(mapLink(["a".repeat(1201 - base)]).qr, false);
  const long = mapLink(Array.from({ length: 40 }, (_, i) => i + "x".repeat(114)));
  assert.ok(long.n < 40 && hashParam(openedHash(new URL(long.url), null), "text").length <= 4000);
  assert.equal(hashParam(openedHash(new URL(long.url), null), "text").split("\n").length, long.n);
});

// The whole page script on a fake DOM: a list arrives in the hash, gets placed, then #send-copy is clicked.
async function sendPage({ text, city, ua = "Mozilla/5.0 (Linux; Android 14) Mobile", share, clipboard, deck = [], missing, pins, onGeo }) {
  const fs = require("fs"), path = require("path"), vm = require("vm");
  const els = {}, events = [], out = { events, els, shared: [], copied: [] };
  let init;
  const el = () => { const e = { style: {}, value: "", children: [], items: [], appendChild(c) { e.firstChild = e.firstChild || c; e.items.push(c); } }; return e; };
  const layer = { addTo: () => layer, clearLayers() {}, bindPopup: () => layer, getBounds: () => ({ pad() {} }) };
  const map = { setView: () => map, invalidateSize() {}, fitBounds() {} };
  const navigator = { userAgent: ua, maxTouchPoints: 0 };
  if (share) navigator.share = (data) => { out.shared.push(data); return share(); };
  if (clipboard) navigator.clipboard = { writeText: (t) => { out.copied.push(t); return clipboard(); } };
  const ctx = { navigator, URLSearchParams, AbortSignal, setTimeout: (f) => setTimeout(f, 0), prompt() {}, sessionStorage: { getItem: () => null },
    gtag: (...a) => events.push(a),
    location: { hash: "#" + new URLSearchParams({ text, ...(city && { city }), ...(pins && { pins }) }) },
    document: { addEventListener: (n, f) => { if (n === "DOMContentLoaded") init = f; }, createElement: el, getElementById: (id) => (els[id] = els[id] || el()) },
    fetch: async (u) => (onGeo && !String(u).startsWith("/data/") && onGeo(String(u)), { ok: true, status: 200, json: async () => String(u).startsWith("/data/") ? { places: deck, as_of: "2026-12-14" }
      : { features: missing && missing.test(decodeURIComponent(u)) ? [] : [{ geometry: { coordinates: [-9.1, 38.7] }, properties: { name: "Spot" } }] } }),
    L: { map: () => map, tileLayer: () => layer, layerGroup: () => layer, featureGroup: () => layer, marker: () => layer } };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../static/itinerary-map.js"), "utf8"), ctx);
  out.settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 1)); }; // turns, not 100 ms: a busy machine fits too few turns in a fixed wait
  init(); await out.settle();
  assert.equal(els["send-map"].hidden, false, els.status.textContent);
  out.rerun = async (t) => { els.text.value = t; els.go.onclick(); await out.settle(); };
  out.tap = async () => { els["send-copy"].onclick(); await out.settle(); };
  return out;
}
const tapped = (method) => ["event", "share_tap", { page_type: "map", method, transport_type: "beacon" }];
const ok = () => Promise.resolve(), no = () => Promise.reject(new Error("AbortError"));
const plain = (x) => JSON.parse(JSON.stringify(x)); // objects from the vm have their own prototypes

test("share sheet says how many places and which town, and no place name leaves the hash", async () => {
  const p = await sendPage({ text: "Zzyzx Tower\nQuokka Garden", city: "Lisbon", share: ok });
  assert.equal(p.events.length, 0); // nothing before the tap
  await p.tap();
  assert.equal(p.shared[0].text, "2 places in Lisbon on one map");
  const url = new URL(p.shared[0].url);
  assert.equal(url.searchParams.get("to"), "/itinerary-to-map.html?utm_source=share_sheet");
  assert.match(url.hash, /Zzyzx/);
  for (const seen of [url.origin + url.pathname + url.search, p.shared[0].text, JSON.stringify(p.events)]) assert.doesNotMatch(seen, /zzyzx|quokka/i);
  assert.doesNotMatch(JSON.stringify(p.events), /lisbon/i);
  assert.deepEqual(plain(p.events), [tapped("native")]);
});

test("one place is singular; a town comes from the deck only when most placed stops are in that one city", async () => {
  const deck = [{ n: "Quokka Garden", k: "Porto" }, { n: "Zzyzx Tower", k: "Lisbon" }];
  const said = async (text) => { const p = await sendPage({ text, deck, share: ok }); await p.tap(); return p.shared[0].text; };
  assert.equal(await said("Somewhere Else"), "1 place on one map");
  assert.equal(await said("Quokka Garden, Porto"), "1 place in Porto on one map");
  assert.equal(await said("Quokka Garden"), "1 place on one map"); // the text names no city: a common name can match any deck city
  assert.equal(await said("Quokka Garden, Berlin"), "1 place on one map");
  assert.equal(await said("Quokka Garden, Porto\nSomewhere Else"), "2 places on one map");
  assert.equal(await said("Quokka Garden\nZzyzx Tower"), "2 places on one map");
});

test("the link's town is dropped once the list holds other lines, and when it is not a plain name", async () => {
  const p = await sendPage({ text: "Zzyzx Tower\nQuokka Garden", city: "Lisbon", share: ok });
  await p.rerun("Zzyzx Tower\nEiffel Tower\nLouvre");
  await p.tap();
  assert.equal(p.shared[0].text, "3 places on one map");
  for (const [city, said] of [["São Paulo", "1 place in São Paulo on one map"], ["Lisbon, win at evil.example/x", "1 place on one map"], ["Lisbon, call me now", "1 place on one map"]]) {
    const q = await sendPage({ text: "Zzyzx Tower", city, share: ok });
    await q.tap();
    assert.equal(q.shared[0].text, said);
  }
});

test("a deck match that got no pin does not name the town", async () => {
  const p = await sendPage({ text: "Quokka Garden, Porto\nEiffel Tower", deck: [{ n: "Quokka Garden", k: "Porto" }], share: ok, missing: /quokka|porto/i });
  await p.tap();
  assert.equal(p.shared[0].text, "1 place on one map");
});

test("share_tap on copy, and only after the share or copy went through", async () => {
  const desk = "Mozilla/5.0 (Windows NT 10.0)", text = "Zzyzx Tower";
  const copied = await sendPage({ text, ua: desk, clipboard: ok });
  await copied.tap();
  assert.match(copied.copied[0], /utm_source=share_sheet#text=/);
  assert.deepEqual(plain(copied.events), [tapped("copy")]);
  for (const failing of [{ ua: desk, clipboard: no }, { ua: desk }, { share: no }]) {
    const p = await sendPage({ text, ...failing });
    await p.tap();
    assert.equal(p.events.length, 0, JSON.stringify(failing));
  }
});

test("/go sends the shared link to the tagged page and still counts it as copy or qr", async () => {
  const path = require("path"), { pathToFileURL } = require("url");
  const { default: go } = await import(pathToFileURL(path.join(__dirname, "../netlify/edge-functions/go.js")).href);
  const { mapLink } = require("../static/itinerary-map.js"), link = mapLink(["Zzyzx Tower"], "Lisbon");
  for (const [url, to] of [[link.url, "/itinerary-to-map.html?utm_source=share_sheet"], [link.qrUrl, "/itinerary-to-map.html"]]) {
    const res = await go(new Request(url.split("#")[0]), {});
    assert.equal(res.headers.get("location"), to);
  }
});

test("map_places pins: our names are placed as they are, uncut; junk pins are ignored; names stay text", async () => {
  const { pinsFromHash, hashParam, openedHash } = require("../static/itinerary-map.js");
  const h = "#" + new URLSearchParams({ text: "a\nb\nc\nd\ne", pins: "41.4,2.17;;91,0;1e1,2;<img>,1" });
  assert.deepEqual(Object.keys(pinsFromHash(h)), ["a"]);
  assert.deepEqual(Object.keys(pinsFromHash("#text=a")), []);
  const text = "Cafe Uno - Gothic <b>\nZzyzx Tower", geocoded = [];
  const p = await sendPage({ text, city: "Barcelona", pins: "41.38,2.17;", share: ok, onGeo: (u) => geocoded.push(u) });
  const [mine, other] = p.els.results.items;
  assert.equal(mine.textContent, "Cafe Uno - Gothic <b> → 41.38000, 2.17000");
  assert.match(other.textContent, /^Zzyzx Tower → Spot/);
  assert.ok(!geocoded.some((u) => /Cafe/.test(decodeURIComponent(u))));
  await p.tap();
  const hash = openedHash(new URL(p.shared[0].url), null);
  assert.equal(hashParam(hash, "text"), text);
  assert.equal(hashParam(hash, "pins"), "41.38,2.17;");
});

test("a plan titled with a listed and an unlisted place gives no answer on a day that names no city (Bf7b5c6)", () => {
  const { matchDeck } = require("../static/itinerary-map.js");
  const places = [{ n: "Picasso Museum", k: "Barcelona" }], ask = (t) => matchDeck("Picasso Museum", places, t, null);
  for (const t of ["Barcelona and Malaga\nDay 5: Old Town (Monday)", "Malaga, 3 days, flight from Barcelona\nDay 2: Old Town"]) assert.equal(ask(t), null, t);
  for (const t of ["3 days in Barcelona with kids\nDay 2: Old Town", "Barcelona, Spain: Family Weekend\nDay 2: Old Town", "Our Barcelona Itinerary, May 2027\nDay 1", "Barcelona and Rome\nDay 2", "Things to do in Barcelona\nDay 2: Old Town", "Top Sights in Barcelona\nDay 2: Old Town", "The Ultimate Guide to Barcelona\nDay 2: Old Town", "Road Trip to Barcelona\nDay 2: Old Town", "Visit to Barcelona\nDay 2: Old Town", "Day Trips from Barcelona\nDay 2: Old Town", "Food and Wine in Barcelona\nDay 2: Old Town", "Palau Guell, Barcelona\nSagrada Familia and Park Guell, Barcelona"]) assert.equal(ask(t) && ask(t).n, "Picasso Museum", t);
});

test("the plan's own title, bare links, table and template lines are not places", () => {
  const { parseStops } = require("../static/itinerary-map.js");
  const names = (t) => parseStops(t, 40, null).map((s) => s.name), day = "\nDay 1: Old Town\n- Colosseum\n- Pantheon";
  for (const t of ["Rome 3 days", "Rome and Florence", "3 days in Rome", "rome trip!!", "Lisbon long weekend", "Rome, Florence, Venice"])
    assert.deepEqual(names(t + day), ["Colosseum", "Pantheon"], t);
  for (const t of ["Paris Las Vegas", "London Bridge", "Colosseum Tower", "City Park"]) assert.equal(names(t + day)[0], t); // real places on line 1 stay
  // a day heading, a list of cities and a name in another script are no title and no bare link
  const one = parseStops("Day 1: Rome\n- Colosseum", 40, 1)[0];
  assert.deepEqual([one.weekday, one.city], [1, ["Rome"]]);
  for (const t of ["1. Rome\n2. Florence", "- Rome\n- Paris", "Rome (3 nights)\nFlorence (2 nights)", "9:00 Rome\n10:00 Florence"]) assert.equal(names(t).length, 2, t);
  assert.match(names("コロッセオ https://maps.app.goo.gl/abc")[0], /^コロッセオ/);
  assert.deepEqual(names("Rome 3 days"), ["Rome 3 days"]); // nothing else pasted: keep it
  assert.deepEqual(names("City: Rome\nDates: 3-5 May\n\nDay 1 - Centro\n- 09:00 | Colosseum | metro B\n- 13:00 | Trevi Fountain\n\nMade with https://nomadswipe.com/itinerary-template.html"), ["Colosseum", "Trevi Fountain"]);
  assert.deepEqual(names("| Time | Place |\n|---|---|\n| 09:00 | Colosseum | x |\n| 10:00 - 11:30 | Rome | Pantheon |\n| 14:00 | 1 hour | Trevi Fountain |"), ["Colosseum", "Pantheon", "Trevi Fountain"]);
  // tables led by a city or weekday keep one stop per row, and the first town of a route with nights stays
  for (const t of ["| Rome | Colosseum |\n| Rome | Pantheon |\n| Paris | Louvre Museum |", "| Monday | Colosseum |\n| Monday | Pantheon |\n| Tuesday | Trevi Fountain |", "Lisbon - 3 nights\nSintra - 1 night\nPorto - 2 nights", "Tokyo (4 nights)\nHakone (1 night)\nKyoto (3 nights)", "Tokyo 5 days\nHakone\nKyoto 3 days", "Madrid (2 days)\nToledo (1 day)\nPrado", "3 days in Rome\n1 day in Pompeii\n2 days in Sorrento", "| 9 AM | 1 hour | Colosseum |\n| 11 AM | 1 hour | Pantheon |\n| 2 PM | 1 hour | Trevi Fountain |"]) assert.equal(names(t).length, 3, t);
  assert.equal(parseStops("| 09:00 | Colosseum |", 40, null)[0].min, 540);
  assert.deepEqual(names("https://maps.app.goo.gl/8Zk3\nhttps://www.google.com/maps/place/Trevi+Fountain/@41.9,12.4,17z\nLouvre Museum"), ["Trevi Fountain", "Louvre Museum"]);
  assert.deepEqual(names("Colosseum | museum | Rome"), ["Colosseum, Rome"]);
  assert.deepEqual(parseStops("Rome 3 days\nPantheon", 40, null, { "Rome 3 days": 1 }).map((s) => s.name), ["Rome 3 days", "Pantheon"]); // a pinned line stays
});

test("the first city of a route without Day headings stays (review of B02838d)", () => {
  for (const t of ["Rome (5/3-5/6)\nTuscany (5/6-5/9)", "Reykjavik 7/1\nVik 7/2\nHofn 7/3", "Ubud (3)\nGili Air (2)\nCanggu (4)", "Paris, 4 days\nVersailles, half day", "Florence day trip\nPompeii day trip\nVatican Museums"])
    assert.equal(splitLines(t).length, t.split("\n").length, t);
});

test("a table with named columns gives place, city, day and time (B5c72e9)", () => {
  const { parseStops } = require("../static/itinerary-map.js");
  const rows = (t) => parseStops(t, 40, 1).map((s) => [s.name, s.weekday, s.min, s.city ? s.city[0] : null]);
  assert.deepEqual(rows("| City | Place |\n|---|---|\n| Rome | Colosseum |\n| Florence | Uffizi Gallery |"), [["Colosseum", null, null, "Rome"], ["Uffizi Gallery", null, null, "Florence"]]);
  assert.deepEqual(rows("| Day | Time | Activity |\n|---|---|---|\n| 1 | 9:00 AM | Visit the Colosseum |\n| | 1:00 PM | Pantheon |\n| Day 2 | 10:00 | Trevi Fountain |"), [["Colosseum", 1, 540, null], ["Pantheon", 1, 780, null], ["Trevi Fountain", 2, 600, null]]);
  assert.deepEqual(rows("| Date | Time | Place |\n|---|---|---|\n| 3 May | 9:00 | Colosseum |"), [["Colosseum", null, 540, null]]);
  assert.deepEqual(rows("| Day | Place | Activity |\n|---|---|---|\n| Monday | Rome | Colosseum |\n\n- Pantheon"), [["Colosseum", 1, null, "Rome"], ["Pantheon", 1, null, null]]);
  assert.deepEqual(rows("| Tag | Uhrzeit | Ort |\n|---|---|---|\n| 1 | 10:00 | Brandenburger Tor |"), [["Brandenburger Tor", 1, 600, null]]);
});

test("a day in a town without a deck keeps its own city, and the hours check does not change (B12a61a)", () => {
  const { parseStops, matchDeck } = require("../static/itinerary-map.js");
  const plan = "Rome and Florence\nDay 1: Rome\n- Colosseum\nDay 2: Florence\n- Uffizi Gallery";
  assert.deepEqual(parseStops(plan, 40, 1).map((s) => s.city), [["Rome"], ["Florence"]]);
  assert.deepEqual(parseStops("# Rome\n- Colosseum\n# Florence\n- Uffizi Gallery", 40, 1).filter((s) => s.name === "Uffizi Gallery")[0].city, ["Florence"]);
  const places = [{ n: "Picasso Museum", k: "Barcelona" }];
  for (const head of [["Florence"], []]) assert.equal(matchDeck("Picasso Museum", places, "Florence", head).n, "Picasso Museum");
});

test("Spanish, Portuguese, French and German plans give their places (B5388c9)", () => {
  const { parseStops } = require("../static/itinerary-map.js");
  const rows = (t) => parseStops(t, 40, 1).map((s) => [s.name, s.min]);
  assert.deepEqual(rows("Día 1\n- Mañana: Coliseo\n- 🍝 Noche: cena en Trastevere"), [["Coliseo", null], ["Trastevere", null]]);
  assert.deepEqual(rows("Dia 1 - Lisboa\nManhã: Torre de Belém\n10h00 Mosteiro dos Jerónimos\nAlmoço no Time Out Market"), [["Torre de Belém", null], ["Mosteiro dos Jerónimos", 600], ["Time Out Market", null]]);
  assert.deepEqual(rows("Jour 1\nMatin : Tour Eiffel\n9h30 - Musée du Louvre\n14h-16h : Panthéon"), [["Tour Eiffel", null], ["Musée du Louvre", 570], ["Panthéon", 840]]);
  assert.deepEqual(rows("Tag 1\nVormittag: Brandenburger Tor"), [["Brandenburger Tor", null]]);
  assert.deepEqual(rows("2h walk in Trastevere\n24h in Rome"), [["2h walk in Trastevere", null], ["24h in Rome", null]]); // lengths, not times
  assert.deepEqual(rows("Tardelli Bar\nSoirée Club\nVisita Guggenheim\nDia Beacon\nTag Heuer Boutique").map((x) => x[0]), ["Tardelli Bar", "Soirée Club", "Visita Guggenheim", "Dia Beacon", "Tag Heuer Boutique"]);
});

test("a street or square named after a town does not move the search; a route above the days stays", () => {
  const { parseStops } = require("../static/itinerary-map.js");
  const city = (h) => (parseStops("4 days in Rome\nDay 1\nColosseum\n" + h + "\nSanta Maria Maggiore", 40).slice(-1)[0].city || []).join();
  for (const h of ["Day 2: Piazza Venezia & Capitoline Hill", "Day 2: Liverpool Street", "Day 2: Santiago Bernabéu", "Day 2: Houston Street"]) assert.ok(!/Ven|Liv|San|Hou/.test(city(h)), h + " " + city(h));
  for (const h of ["Day 2: Florence", "Day 2: Florence: Uffizi", "Day 2: Train to Florence", "Day 2: Florence & Uffizi", "Day 2 Florence"]) assert.equal(city(h), "Florence", h);
  for (const t of ["Palermo", "Cordoba", "Lagos", "Bali"]) assert.ok(!city("Day 2: " + t), t + " names more than one town");
  assert.deepEqual(parseStops("Reykjavik 7/1\nVik 7/2\nHofn 7/3\n\nDay 1\nBlue Lagoon", 40).map((s) => s.name)[0], "Reykjavik 7/1");
  assert.ok(parseStops("Lisbon (3 days)\nSintra\nPorto\nDay 1\nBelem Tower", 40)[0].name.startsWith("Lisbon"));
  assert.equal(parseStops("2h30 Colosseum tour", 40)[0].min, null);
});

test("one line of names, a plan of only Day lines and a chat paste give their places", () => {
  const { parseStops } = require("../static/itinerary-map.js");
  const names = (t, keep) => parseStops(t, 40, null, keep).map((x) => x.name);
  assert.deepEqual(names("Colosseum, Trevi Fountain, Pantheon, Vatican Museums, Spanish Steps"), ["Colosseum", "Trevi Fountain", "Pantheon", "Vatican Museums", "Spanish Steps"]);
  assert.deepEqual(names("Day 1: Colosseum, Roman Forum\nDay 2: Vatican Museums\nDay 3: Departure"), ["Colosseum", "Roman Forum", "Vatican Museums"]);
  assert.deepEqual(names("[12/28/26, 9:15\u202fPM] Ben: Belem Tower\n12/28/26, 21:16 - Ana: LX Factory"), ["Belem Tower", "LX Factory"]);
  assert.deepEqual(names("Day 1: Rome – Colosseum, Pantheon\nDay 2: Vatican Museums"), ["Colosseum", "Pantheon", "Vatican Museums"]);
  for (const odd of ["Day 1: 9:00 Colosseum", "Day 1: https://maps.app.goo.gl/x"]) assert.deepEqual(names(odd), [], "read as before");
  assert.deepEqual(names("Day 1: Centro\n- Colosseum\nDay 2: Trastevere"), ["Colosseum"], "a Day line above stops stays a heading");
  for (const whole of ["Eiffel Tower, Champ de Mars, Paris, France", "Colosseum, Rome", "Schloss Neuschwanstein, Neuschwansteinstraße, Schwangau, Bavaria, Germany"]) assert.deepEqual(names(whole), [whole]);
  const pinned = "One, Two, Three, Four, Five"; assert.deepEqual(names(pinned, { [pinned]: 1 }), [pinned]);
});
