// Bf42a2b: parseIcs in static/itinerary-map.js. Run: node --test tests/ics-import.test.js
const test = require("node:test"), assert = require("assert"), { parseIcs } = require("../static/itinerary-map.js");
const ics = [
  "BEGIN:VCALENDAR", "BEGIN:VEVENT", "SUMMARY:Sagrada Fam\\, Barcelona", "DTSTART;VALUE=DATE:20270314", "LOCATION:Carrer de Mallorca 401",
  "GEO:41.4036;2.1744", "END:VEVENT",
  "BEGIN:VEVENT", "SUMMARY:Lunch at the", "  market", "DTSTART:20270312T120000Z", "LOCATION:Mercat de la Boqueria\\, Barcelona", "END:VEVENT",
  "BEGIN:VEVENT", "SUMMARY:Flight to Barcelona (BA 478)", "DTSTART:20270311T080000Z", "LOCATION:LHR to BCN", "END:VEVENT",
  "BEGIN:VEVENT", "SUMMARY:Transfer", "DTSTART:20270313T080000Z", "LOCATION:JFK -> LAX", "END:VEVENT", "END:VCALENDAR",
].join("\r\n").replace("Lunch at the\r\n  market", "Lunch at the\r\n  market");
test("parseIcs", () => {
  const r = parseIcs(ics);
  assert.strictEqual(r.stops.length, 2, "both flights skipped");
  assert.deepStrictEqual(r.stops.map((s) => s.day), [1, 3], "day 1 = earliest kept event");
  assert.strictEqual(r.startWd, new Date(Date.UTC(2027, 2, 12)).getUTCDay());
  assert.strictEqual(r.stops[0].lat, undefined);
  assert.strictEqual(r.stops[0].line, "Mercat de la Boqueria, Barcelona", "no GEO: LOCATION goes to the geocoder, escapes undone");
  assert.deepStrictEqual([r.stops[1].line, r.stops[1].lat, r.stops[1].lon], ["Sagrada Fam, Barcelona", 41.4036, 2.1744], "GEO wins");
});
test("folded lines unfold", () => {
  const r = parseIcs("BEGIN:VEVENT\r\nSUMMARY:Park Gue\r\n ll\r\nDTSTART:20270101\r\nEND:VEVENT");
  assert.strictEqual(r.stops[0].line, "Park Guell");
});
test("empty", () => assert.deepStrictEqual(parseIcs(""), { stops: [], startWd: null }));
