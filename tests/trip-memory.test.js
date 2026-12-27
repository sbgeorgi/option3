// Run: node --test tests/trip-memory.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const DECKS = ["amsterdam", "athens", "barcelona", "budapest", "lisbon", "mexico-city", "porto", "rome"];

const fake = () => { const m = {}; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } }; };
const flight = (city, date) => ({ city, name: city, date, month: String(+date.slice(5, 7)) });
function load(localStorage, now = "2027-03-01T00:00:00Z") {
  const window = localStorage ? { localStorage } : { get localStorage() { throw new Error("SecurityError"); } };
  const Clock = class extends Date { static now() { return Date.parse(now); } };
  vm.runInNewContext(read("static/ns/trip-memory.js"), { window, document: {}, Date: Clock });
  return window.NSTrip;
}
const plain = (o) => JSON.parse(JSON.stringify(o));

test("a trip is merged for one city and replaced by another", () => {
  const T = load(fake());
  T.save({ city: "tokyo", name: "Tokyo", from: "london", date: "2027-04-01" });
  T.save({ city: "tokyo", name: "Tokyo" });
  assert.equal(T.read().from, "london");
  T.save({ city: "porto", name: "Porto" });
  assert.deepEqual(Object.keys(plain(T.read())).sort(), ["at", "city", "name"]);
});

test("a trip ends 30 days after its date, 120 days after its last save without one", () => {
  const s = fake();
  load(s).save({ city: "tokyo", name: "Tokyo", date: "2027-04-01" });
  assert.ok(load(s, "2027-04-20T00:00:00Z").read());
  assert.equal(load(s, "2027-05-02T00:00:00Z").read(), null);
  const u = fake();
  load(u).save({ city: "tokyo", name: "Tokyo" });
  assert.ok(load(u, "2027-06-01T00:00:00Z").read());
  assert.equal(load(u, "2027-08-01T00:00:00Z").read(), null);
});

test("an ended trip takes its packing list with it; a currency pick never replaces a flight", () => {
  const s = fake(), T = load(s);
  T.save(flight("tokyo", "2027-04-01"));
  T.pick({ city: "seoul", name: "Seoul" });
  assert.equal(T.read().date, "2027-04-01");
  s.m.ns_pack_last = "{}";
  assert.equal(load(s, "2027-06-01T00:00:00Z").read(), null);
  assert.deepEqual(s.m, {});
  T.pick({ city: "seoul", name: "Seoul" });
  assert.equal(T.read().city, "seoul");
});

test("a list for another month drops the old flight; the flight's month and the next keep it", () => {
  const { tripPart } = require("../packing-list.js"), t = flight("new-york", "2027-12-30");
  assert.deepEqual(tripPart(t, "new-york", "4"), { city: "new-york", name: "New York", month: "4", date: "", arrive: "" });
  for (const m of ["12", "1"]) assert.ok(!("date" in tripPart(t, "new-york", m)), m);
  assert.equal(tripPart(null, "bali", "4").name, "Bali");
  const T = load(fake()); T.save(t); T.save(tripPart(T.read(), "new-york", "4"));
  assert.equal(T.read().date, "");
});

test("blocked or damaged storage reads as no trip", () => {
  assert.equal(load(null).read(), null);
  assert.doesNotThrow(() => load(null).save({ city: "tokyo", name: "Tokyo" }));
  for (const v of ["{not json", "null", "[]", '{"city":1}', '{"city":"tokyo","name":"Tokyo","date":20270401,"at":9e12}']) { const s = fake(); s.m.ns_trip = v; assert.equal(load(s).read(), null, v); }
});

test("the row leaves out exactly the tools that do not have the city", () => {
  const T = load(fake());
  const cities = {
    pack: Object.keys(require("../packing-list.js").CITIES),
    jet: [...read("jet-lag.js").matchAll(/(?:'([a-z-]+)'|\b([a-z]+)): \['[^']+', '[A-Z]/g)].map((m) => m[1] || m[2]),
    money: [...read("currency.js").matchAll(/\['([^']+)', '[A-Z]{3}'\]/g)].map((m) => T.slug(m[1])),
  };
  const all = [...new Set(Object.values(cities).flat())];
  assert.ok(cities.jet.length > 30 && cities.money.length > 20);
  for (const k of Object.keys(cities)) assert.deepEqual(T.TOOLS[k][2].split(" ").sort(), all.filter((c) => !cities[k].includes(c)).sort(), k);
});

test("packing: the last list comes back, a trip to another city goes first, unknown cities are ignored", () => {
  const s = fake();
  global.window = { localStorage: s };
  try {
    const src = (f) => { const m = { exports: {} }; vm.runInNewContext(read(f).replace("mergeTicks: mergeTicks", "lastList: lastList, mergeTicks: mergeTicks"), { module: m, window: global.window }); return m.exports.lastList; };
    const en = src("packing-list.js"), pt = src("packing-list-pt.js");
    assert.equal(en(null), null);
    s.m.ns_pack_last = JSON.stringify({ city: "paris", month: "5", nights: "4" });
    assert.deepEqual(plain(en(null)), { city: "paris", month: "5", nights: "4" });
    assert.equal(pt(), null, "the Portuguese page has its own list");
    s.m.ns_pack_last_pt = JSON.stringify({ city: "paris", month: "5", nights: "4", at: Date.now() });
    assert.deepEqual(plain(pt()), { city: "paris", month: "5", nights: "4" });
    s.m.ns_pack_last_pt = JSON.stringify({ city: "paris", month: "5", nights: "4", at: Date.now() - 121 * 864e5 });
    assert.equal(pt(), null);
    assert.deepEqual(plain(en(flight("paris", "2027-09-01"))), { city: "paris", month: "9", nights: "4" }, "a newer flight moves the month");
    assert.deepEqual(plain(en(flight("tokyo", "2027-04-01"))), { city: "tokyo", month: "4" });
    assert.equal(en({ city: "delhi" }).city, "paris");
    s.m.ns_pack_last = JSON.stringify({ city: "constructor" });
    assert.equal(en(null), null);
  } finally { delete global.window; }
});

test("deck links: only the cities the web deck has, on tools and guides", () => {
  const D = require("../static/ns/dest.js");
  const listed = [...read("for-hostels.html").matchAll(/href="\/discover\?city=([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(listed.sort(), DECKS);
  for (const c of DECKS) assert.equal(D.deck(c), c);
  assert.equal(D.deck("tokyo"), "");
  for (const f of ["packing-list.js", "jet-lag.js"]) assert.match(read(f), /\/discover\?city=' \+ window\.NSDest\.deck\(/);
  const guides = { "lisbon-2-day-itinerary": "lisbon", "barcelona-2-day-itinerary": "barcelona", "budapest-3-day-itinerary": "budapest", "athens-two-day-itinerary": "athens", "rome-2-day-itinerary": "rome", "how-to-plan-a-trip-to-mexico-city": "mexico-city" };
  for (const [f, c] of Object.entries(guides)) assert.equal(read(`alternatives/${f}.html`).split(`/discover?city=${c}&amp;utm_source=nomadswipe.com&amp;utm_medium=guide`).length, 2, f);
});
