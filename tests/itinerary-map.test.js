// Run: node --test tests/itinerary-map.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { splitLines, queriesFor, buildKml, buildCsv, MAX_LINES } = require("../static/itinerary-map.js");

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
