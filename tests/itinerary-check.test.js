const test = require("node:test");
const assert = require("node:assert/strict");
const { parseStops, parseHours, matchPlace, citiesIn, checkStop, deckFiles } = require("../static/itinerary-map.js");
const deck = require("../data/place-status-2026-12.json");

// Reality check against the real snapshot: Palacio da Bolsa stores 9 AM - 6:30 PM every day, Livraria Lello 9 AM - 7:30 PM.
const PLAN = `Day 1 - Monday in Porto
- 8:00 PM: Visit Palácio da Bolsa
- 10:00 AM: Livraria Lello
- 3:00 PM: Some Invented Place That Is Not In The Deck
`;

function run(text, start) {
  const cities = citiesIn(text, deck.places);
  return parseStops(text, 40, start).map((s) => {
    const p = matchPlace(s.name, deck.places, cities);
    return { name: s.name, match: p && p.n, check: p && checkStop(s, p) };
  });
}

test("flags a place whose stored hours do not cover the planned time, passes one that does", () => {
  const [bolsa, lello, ghost] = run(PLAN);
  assert.equal(bolsa.match, "Palácio da Bolsa");
  assert.equal(bolsa.check.flag, true);
  assert.match(bolsa.check.reason, /Stored hours for Monday: 9 AM - 6:30 PM\. You planned 8:00 PM\./);
  assert.equal(lello.match, "Livraria Lello");
  assert.deepEqual(lello.check, { flag: false });
  assert.equal(ghost.match, null); // not in the deck: nothing is claimed
});

test("Day N plus the start weekday gives the day; no day and no time means no check", () => {
  const stops = parseStops("Day 3\n- 9:00 AM: Livraria Lello\n- Palácio da Bolsa", 40, 6); // Day 1 = Saturday -> Day 3 = Monday
  assert.equal(stops[0].weekday, 1);
  assert.equal(stops[0].min, 540);
  assert.equal(stops[1].min, null);
  const bolsa = deck.places.find((p) => p.n === "Palácio da Bolsa");
  assert.equal(checkStop({ weekday: null, min: null }, bolsa), null);
  assert.equal(checkStop({ weekday: null, min: 22 * 60 }, bolsa).flag, true); // no day given: open on no day at 10 PM
});

test("hours parser: closed days, split shifts, 24 hours and overnight spill", () => {
  const H = parseHours("Mo Closed;Tu Noon - 2:30 PM 7 PM - 10:30 PM;We 24 hours;Th 9 PM - 2 AM;Fr 9 AM - midnight");
  assert.deepEqual(H[1].r, []);
  assert.deepEqual(H[2].r, [[720, 870], [1140, 1350]]);
  const place = { n: "x", k: "Porto", h: "Mo Closed;Tu 9 AM - 5 PM;We 24 hours;Th 9 PM - 2 AM;Fr 9 AM - 5 PM;Sa Closed;Su Closed" };
  assert.match(checkStop({ weekday: 1, min: null }, place).reason, /Closed on Mondays/);
  assert.equal(checkStop({ weekday: 5, min: 60 }, place).flag, false); // Thursday's 2 AM close covers Friday 1 AM
  assert.equal(checkStop({ weekday: 5, min: 180 }, place).flag, true);
});

test("a deck entry marked closed is flagged whatever the time", () => {
  assert.deepEqual(checkStop({ weekday: null, min: null }, { n: "x", k: "Porto", h: "", c: true }).kind, "closed");
});

const snap = (url) => require(".." + url).places;

test("a named city loads its own file; extra city and filler words are tolerated, generic words alone are not", () => {
  assert.deepEqual(deckFiles("Louvre Museum, Paris"), ["/data/place-status-2026-12-paris.json"]);
  assert.deepEqual(deckFiles("Lisbon then Rome"), ["/data/place-status-2026-12.json", "/data/place-status-2026-12-rome.json"]);
  assert.deepEqual(deckFiles("Livraria Lello"), ["/data/place-status-2026-12.json"]);
  const hit = (q, city) => { const p = matchPlace(q, deckFiles(city).flatMap(snap), [city]); return p && p.n; };
  assert.equal(hit("Picasso Museum", "Barcelona"), "Picasso Museum Barcelona");
  assert.equal(hit("Sagrada Familia", "Barcelona"), "Basilica of the Sagrada Familia");
  assert.equal(hit("Eiffel Tower", "Paris"), "Eiffel Tower");
  assert.equal(hit("Colosseum", "Rome"), "Colosseum");
  assert.equal(hit("Museum", "London"), null);
  assert.equal(hit("Museum of London", "London"), null);
  assert.equal(matchPlace("Central Park Cafe", [{ n: "Central Park", k: "New York City" }], null), null);
  assert.equal(matchPlace("War Memorial Cafe", [{ n: "War Memorial", k: "London" }], null), null);
  assert.equal(matchPlace("Museum", [{ n: "War Museum", k: "London" }], null), null);
});

test("every stored hours string in the snapshots parses to 7 days", () => {
  assert.ok(deck.places.length > 2000);
  const more = require("node:fs").readdirSync(__dirname + "/../data").filter((f) => /^place-status-2026-12-[a-z-]+\.json$/.test(f));
  assert.equal(more.length, 10);
  for (const p of deck.places.concat(more.flatMap((f) => snap("/data/" + f)))) {
    const H = parseHours(p.h);
    assert.equal(Object.keys(H).length, 7, p.n);
    assert.ok(Object.values(H).every((d) => d.ok), p.n);
  }
});
