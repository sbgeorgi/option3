// Run: node --test tests/how-many-days.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const h = require("../how-many-days.js");
const data = require("../data/how-many-days-2026-12.json");
const page = fs.readFileSync(__dirname + "/../how-many-days.html", "utf8");
const labels = Object.fromEntries(data.interests.map((i) => [i.id, i.label]));
const city = (name) => data.cities.find((c) => c.city === name);
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&#x27;/g, "'");

test("hand-computed answers: New York City fast with museums, nightlife and landmarks", () => {
  // museums 7, nightlife 100 -> capped at 10, landmarks omitted (under 5) -> 17 places / 7 a day = 2.43 -> 3 days
  const r = h.plan(city("New York City").counts, ["museums", "nightlife", "landmarks"], "fast");
  assert.deepEqual(r.take.map((t) => t.take), [7, 10, 0]);
  assert.equal(r.places, 17);
  assert.equal(r.days, 3);
});

test("hand-computed answers: Lisbon slow with all 7 interests", () => {
  // every Lisbon interest holds at least 12 places -> 7 x 10 = 70 places / 3 a day = 23.3 -> 24 days
  const r = h.plan(city("Lisbon").counts, data.interests.map((i) => i.id), "slow");
  assert.equal(r.places, 70);
  assert.equal(r.days, 24);
});

test("the day split holds every planned place, no day above the pace, and covers the days", () => {
  data.cities.forEach((c) => {
    ["slow", "normal", "fast"].forEach((p) => {
      const r = h.plan(c.counts, data.interests.map((i) => i.id), p), days = h.split(r);
      assert.equal(days.length, r.days);
      assert.equal(days.flat().reduce((s, x) => s + x.n, 0), r.places);
      days.forEach((d) => assert.ok(d.reduce((s, x) => s + x.n, 0) <= r.perDay));
    });
  });
});

test("the static lead sentence of each of the 10 cities matches the rule", () => {
  assert.equal(data.cities.length, 10);
  data.cities.forEach((c) => {
    const lead = h.lead(c.city, h.plan(c.counts, h.DEFAULT_INTERESTS, h.DEFAULT_PACE), h.DEFAULT_PACE, labels);
    assert.ok(lead.startsWith("Plan "), lead);
    assert.ok(decode(page).includes('<p class="hmd-answer">' + lead + "</p>"), "missing in page: " + lead);
  });
});

test("bad input throws a message the page can show", () => {
  assert.throws(() => h.plan({}, [], "normal"), /at least one interest/);
  assert.throws(() => h.plan({}, ["food"], "turbo"), /pace/);
});

test("one place still takes a whole day", () => {
  assert.equal(h.plan({ food: 5 }, ["food"], "fast").days, 1);
  assert.equal(h.plan({}, ["food"], "fast").days, 1);
});
