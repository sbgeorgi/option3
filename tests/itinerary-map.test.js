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
    "https://photon.komoot.io/api/?limit=1&lang=en&q=Sagrada%20Fam%C3%ADlia&lat=41.39&lon=2.16");
  assert.ok(!photonUrl("Lisbon").includes("&lat="));
  const hit = fromPhoton({ features: [{ geometry: { coordinates: [2.1744, 41.4036] }, properties: { name: "Sagrada Família", city: "Barcelona", state: "Catalonia", country: "Spain" } }] });
  assert.deepEqual(hit, { name: "Sagrada Família", latitude: 41.4036, longitude: 2.1744, admin1: "Barcelona", country: "Spain" });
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
  assert.ok(link.url.startsWith("https://nomadswipe.com/go/app/copy/itinerary-to-map?to=/itinerary-to-map.html#text="));
  assert.equal(link.qrUrl, link.url.replace("/go/app/copy/", "/go/app/qr/")); // phone opens are counted apart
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
