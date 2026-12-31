const test = require("node:test");
const assert = require("node:assert/strict");
const { parseStops, parseHours, matchPlace, citiesIn, checkStop, deckFiles, matchDeck } = require("../static/itinerary-map.js");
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

const MAIN = "/data/place-status-2026-12.json";
// Loads the way the page does: the text's files plus the first snapshot.
const loaded = (text) => [...new Set([...deckFiles(text), MAIN])].flatMap((u) => snap(u).map((p) => ({ ...p, _x: u !== MAIN })));
const found = (line, text) => { const s = parseStops(text, 40).find((x) => x.name === line) || {}; const p = matchDeck(line, loaded(text), text, s.city); return p && p.n + " [" + p.k + "]"; };

test("review cases: the line's city wins, areas and bare cities match nothing, the old ten still match", () => {
  assert.equal(found("Pantheon, Rome", "Rome and Paris"), "Pantheon [Rome]");
  assert.ok(!/Tokyo/.test(found("Imperial Palace, Kyoto", "Tokyo and Kyoto")));
  for (const area of ["Covent Garden", "Notting Hill", "Westminster", "London"]) assert.equal(found(area, "London"), null, area);
  assert.equal(found("Acropolis Museum", "Acropolis Museum\nCafe Paris"), "Acropolis Museum [Athens]");
});

test("day headings say the city; an unsaid name in two cities matches nothing", () => {
  assert.equal(found("Pantheon", "Day 1: Rome, Monday\n9:00 AM: Pantheon\nDay 2: Paris"), "Pantheon [Rome]");
  assert.equal(found("Imperial Palace", "Day 1: Tokyo\n- Tokyo Tower\nDay 2: Kyoto, Sunday\n10:00 AM: Imperial Palace"), null);
  assert.equal(found("Pantheon", "Rome\n- Pantheon\nParis"), "Pantheon [Rome]");
  assert.equal(found("Pantheon", "Rome and Paris\n- Pantheon"), null);
  for (const name of ["Picasso Museum", "Art Institute", "Sky Bar"]) {
    assert.equal(found(name, "Day 1: Paris, Tuesday\n9:30 AM: " + name), null, name);
    assert.ok(!/Barcelona|Chicago/.test(found(name, "A week in Paris\n- " + name)), name);
  }
});

test("a place that is not a known city gets only the old matches; dates and times are not places", () => {
  assert.equal(found("Picasso Museum, Malaga", "Barcelona, Monday\n- Picasso Museum, Malaga"), null);
  assert.equal(found("Picasso Museum", "Day 1: Barcelona\n- Park Guell\nDay 2: Malaga, Monday\n10:00 AM: Picasso Museum"), null);
  assert.equal(found("Natural History Museum, Vienna", "Day 1: London\n6:00 PM: Natural History Museum, Vienna"), null);
  assert.equal(found("Pantheon, morning", "Day 1: Rome, arrival\n- Pantheon, morning"), "Pantheon [Rome]");
  assert.equal(found("Eiffel Tower, Paris, France", "Day 1: Monday, March 3\n- Eiffel Tower, Paris, France"), "Eiffel Tower [Paris]");
});

test("an area day title keeps the only city; travel days, lone names and two-city texts do not", () => {
  const plan = (head, city = "Paris") => `5-Day ${city} Itinerary\n${head}\n10:00 AM: Musee d'Orsay`;
  for (const head of ["Day 2: Montmartre & Le Marais (Monday)", "Day 2: Latin Quarter"])
    assert.equal(found("Musee d'Orsay", plan(head)), "Mus\u00e9e d'Orsay [Paris]", head);
  for (const head of ["Day 3: day trip to Versailles", "Day 3: Versailles & Giverny day-trip", "Day 3: from Giverny and Vernon", "Day 3: Versailles", "Day 3: Arrive in Versailles and check in"])
    assert.equal(found("Musee d'Orsay", plan(head)), null, head);
  assert.equal(parseStops(plan("Day 4: Paris to Rome"), 40).pop().city.join(), "Paris,Rome");
  assert.equal(found("Musee d'Orsay", plan("Day 2: Montmartre & Le Marais", "Paris and Rome")), null);
});

// Each case is a heading that names a place outside the plan's one known city: no card, so no "closed".
const quiet = (cases) => { for (const [intro, head, name] of cases) assert.equal(found(name, `${intro}\n${head}\n10:00 AM: ${name}`), null, `${intro} / ${head}`); };

test("a second city with no deck: its district days do not get the known city's hours", () => {
  quiet([
    ["Barcelona and Malaga, one week", "Day 5: Alcazaba & Gibralfaro (Monday)", "Picasso Museum"],
    ["Munich and Berlin in a week", "Day 5: Kreuzberg & Friedrichshain (Monday)", "Jewish Museum"],
    ["London and Glasgow in a week", "Day 5: West End & Kelvingrove (Monday)", "Hunterian Museum"],
    ["Munich and Prague, 6 days", "Day 5: Jewish Quarter (Monday)", "Jewish Museum"],
    ["10 days in Italy: Rome, Florence and Venice", "Day 8: San Marco & Dorsoduro (Monday)", "San Marco"],
  ]);
});

test("paired day-trip towns are not an area title", () => {
  quiet([
    ["5 days in Munich", "Day 4: Nuremberg & Bamberg (Monday)", "Toy Museum"],
    ["5 days in Munich", "Day 4: Nuremberg Old Town and Castle (Monday)", "Toy Museum"],
    ["5 days in London", "Day 4: Windsor & Bath (Monday)", "Guildhall"],
    ["5 days in London", "Day 5: Oxford & the Cotswolds (Monday)", "Natural History Museum"],
    ["5 days in Rome", "Day 4: Florence & Siena (Monday)", "San Marco"],
  ]);
});

test("a city named only as an origin or onward stop does not get another city's districts", () => {
  quiet([
    ["3 days in Vienna, flying from London", "Day 2: Ringstrasse & Museum Quarter (Tuesday)", "Natural History Museum"],
    ["4 days in Berlin, then the train to Munich", "Day 2: Mitte & Kreuzberg (Monday)", "Jewish Museum"],
    ["Malaga, 3 days, flight from Barcelona", "Day 2: Old Town & Soho district (Monday)", "Picasso Museum"],
  ]);
});

test("another town's quarter and unlisted travel words stay quiet", () => {
  quiet([
    ["5 days in Barcelona", "Day 4: Girona's Jewish Quarter (Monday)", "Picasso Museum"],
    ["5 days in Barcelona", "Day 4: Girona's Gothic Quarter (Monday)", "Picasso Museum"],
    ["5 days in Barcelona", "Day 4: Excursión: Girona & Figueres (Monday)", "Picasso Museum"],
    ["5 days in Munich", "Day 4: Augsburg's Jewish Quarter (Tuesday)", "Jewish Museum"],
    ["5 days in Munich", "Day 4: Excursions: Nuremberg & Bamberg (Monday)", "Toy Museum"],
    ["5 days in Munich", "Day 4: Full-day tour of Nuremberg and Bamberg", "Toy Museum"],
  ]);
  for (const [city, head, name] of [["London", "Day 1: Westminster and South Bank", "Borough Market"], ["Barcelona", "Day 2: Gothic Quarter", "Sagrada Familia"]])
    assert.ok(found(name, `${city}, 4 days\n${head}\n- ${name}`), head);
});

test("holiday-week hours are left out: matched, never flagged; closed titles are dropped", () => {
  for (const [name, city] of [["Louvre Museum", "Paris"], ["National Gallery", "London"]]) {
    const p = matchDeck(name, loaded(city), city);
    assert.ok(p, name);
    assert.equal(checkStop({ weekday: 5, min: 600 }, p), null, name);
    assert.equal(checkStop({ weekday: 5, min: null }, p), null, name);
    assert.equal(checkStop({ weekday: null, min: 600 }, p), null, name);
  }
  assert.ok(!loaded("London").some((p) => /closed/i.test(p.n)));
});

test("every stored hours string in the snapshots parses to 7 days", () => {
  assert.ok(deck.places.length > 2000);
  const more = require("node:fs").readdirSync(__dirname + "/../data").filter((f) => /^place-status-2026-12-[a-z-]+\.json$/.test(f));
  assert.equal(more.length, 10);
  for (const p of deck.places.concat(more.flatMap((f) => snap("/data/" + f)))) {
    if (!p.h) continue; // left out: holiday week
    const H = parseHours(p.h);
    assert.equal(Object.keys(H).length, 7, p.n);
    assert.ok(Object.values(H).every((d) => d.ok), p.n);
  }
});

test("New York City, New York and NYC are one city, so its places match as before", () => {
  const names = snap(MAIN).filter((p) => p.k === "New York City").map((p) => p.n);
  for (const city of ["New York City", "New York (NYC)"]) {
    const n = names.filter((x) => { const t = `Day 1: ${city}, Monday\n8:00 AM: ${x}`, s = parseStops(t, 40)[0]; return s && matchDeck(s.name, loaded(t), t, s.city); }).length;
    assert.ok(n > names.length * 0.9, `${city}: ${n} of ${names.length}`);
  }
});

test("only a real second city in the title silences the listed one", () => {
  const at = (title, name) => found(name, `${title}\nDay 1\n${name}`);
  for (const t of ["Flying to Rome", "Flying from Dublin to Rome", "Flying to Rome from Manchester", "Rome & Vatican", "Rome and Beyond", "Tom and Rome", "The Ultimate Guide to Rome"])
    assert.match(at(t, "Colosseum") || "", /\[Rome\]/, t);
  for (const t of ["Rome, Florence and Venice", "Naples to Rome", "Rome & N\u00e1poli, Milan"]) assert.equal(at(t, "Colosseum"), null, t);
  assert.match(found("Pantheon", "- Colosseum in Rome\n- Train from Rome to Florence\n- Pantheon") || "", /\[Rome\]/);
});
