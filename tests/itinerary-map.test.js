// Run: node --test tests/itinerary-map.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { splitLines, parseWanderlog, parseTripIt, queriesFor, buildKml, buildCsv, MAX_LINES } = require("../static/itinerary-map.js");

// Wanderlog compact-view shape (day titles, numbered places, travel rows), as the help center describes it.
const WANDERLOG_PASTE = ["Barcelona trip", "Mon, Jan 5", "1. Sagrada Família", "   45 min walk", "2. Park Güell", "   12 min drive",
  "Tue, Jan 6", "- Casa Batlló", "- La Boqueria Market"].join("\n");

// TripIt .ics export shape (RFC 5545, CRLF, escaped commas, one folded LOCATION line).
const TRIPIT_ICS = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TripIt//TripIt//EN",
  "BEGIN:VEVENT", "UID:hotel-1@tripit.com", "DTSTART;VALUE=DATE:20270105", "SUMMARY:Hotel: Hotel Arts Barcelona",
  "LOCATION:Carrer de la Marina\\, 19-21\\, 08005 Barcelona\\, Spain", "END:VEVENT",
  "BEGIN:VEVENT", "UID:dinner-2@tripit.com", "DTSTART:20270105T200000Z", "SUMMARY:Dinner: Cal Pep", "END:VEVENT",
  "BEGIN:VEVENT", "UID:act-3@tripit.com", "DTSTART:20270106T100000Z", "SUMMARY:Activity: Sagrada Família",
  "LOCATION:Carrer de Mallorca\\, 401\\,", "  Barcelona", "END:VEVENT", "END:VCALENDAR"].join("\r\n");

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

test("Wanderlog paste keeps place names and drops day titles and travel rows", () => {
  assert.deepEqual(parseWanderlog(WANDERLOG_PASTE), [
    "Barcelona trip", "Sagrada Família", "Park Güell", "Casa Batlló", "La Boqueria Market",
  ]);
});

test("TripIt .ics gives LOCATION, else the SUMMARY without its prefix, with folded lines unfolded", () => {
  assert.deepEqual(parseTripIt(TRIPIT_ICS), [
    "Carrer de la Marina, 19-21, 08005 Barcelona, Spain", "Cal Pep", "Carrer de Mallorca, 401, Barcelona",
  ]);
  assert.deepEqual(parseTripIt("no calendar here"), []);
});
