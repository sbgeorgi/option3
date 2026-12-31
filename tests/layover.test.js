// Run: node --test tests/layover.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { plan, dur, clock } = require("../layover.js");
const root = __dirname + "/../";
const data = JSON.parse(fs.readFileSync(root + "data/layover.json", "utf8"));

test("8 h at Lisbon, 60 min to clear: leave by +1 h, in centre +1 h 18, leave centre +4 h 42, back +5 h, 3 h 24 in the city", () => {
  // hand-worked: L = 480, T = 18 (Metro de Lisboa, Aeroporto to Saldanha), buffer 180
  const r = plan(data, "Lisbon", 8, 60);
  assert.equal(r.leaveAirport, 60);
  assert.equal(r.inCentre, 78);
  assert.equal(r.backAtAirport, 300);
  assert.equal(r.leaveCentre, 282);
  assert.equal(r.window, 204);
  assert.equal(r.ok, true);
  assert.equal(clock("09:30", r.leaveAirport), "10:30");
  assert.equal(clock("09:30", r.backAtAirport), "14:30");
  assert.equal(dur(r.window), "3 h 24 min");
});

test("4 h at Lisbon is not enough: the 3 h buffer and two 18 min trips leave a negative window", () => {
  const r = plan(data, "Lisbon", 4, 60); // 240 - 180 - 60 - 36 = -36
  assert.equal(r.window, -36);
  assert.equal(r.ok, false);
  assert.deepEqual(r.places, []);
});

test("places fit only when two hops plus the visit fit the window, nearest first", () => {
  const d = { buffer_min: 180, min_window_min: 60, hop_min_per_km: 5, min_hop_min: 5, cities: { X: { minutes: 30, lat: 0, lon: 0,
    // 0.009 deg of longitude on the equator = 1.0 km -> hop 5 min -> 2*5+60 = 70; 0.09 deg of latitude = 10.0 km -> hop 51 -> 2*51+75 = 177
    places: [["far", 0.09, 0, "museum", 75], ["near", 0, 0.009, "park", 60]] } } };
  assert.deepEqual(plan(d, "X", 8, 60).places.map((p) => p.name), ["near", "far"]); // window 480-180-60-60 = 180
  assert.deepEqual(plan(d, "X", 8, 90).places.map((p) => p.name), ["near"]);        // window 150: far needs 177
});

test("with a landing time, indoor places need a visit between 08:00 and 23:00", () => {
  const names = (h, land) => plan(data, "Lisbon", h, 60, land).places;
  assert.ok(names(8, "23:30").every((p) => ["landmark", "park"].includes(p.kind)));
  assert.equal(names(8, "09:00").length, names(8).length);
  assert.ok(names(16, "23:30").some((p) => p.kind === "museum"), "a long stop reaches the next morning");
});

test("clock rolls past midnight", () => {
  assert.equal(clock("22:00", 180), "01:00 (+1 day)");
});

test("ten deck cities, twelve places each, real coordinates, honest basis", () => {
  const names = Object.keys(data.cities);
  assert.equal(names.length, 10);
  for (const [n, c] of Object.entries(data.cities)) {
    assert.equal(c.places.length, 12, n);
    assert.ok(c.minutes >= 10 && c.minutes <= 90, n);
    assert.ok(["official", "guide", "estimate"].includes(c.basis), n);
    assert.ok(/^https:\/\//.test(c.url) && c.source, n);
    for (const p of c.places) assert.ok(p[0] && Number.isFinite(p[1]) && Number.isFinite(p[2]) && p[4] > 0, n + " " + p[0]);
  }
});

test("every place is a stored deck place: in host-card-places.json (Vienna: read from the same public RPC for this tool)", () => {
  const hc = JSON.parse(fs.readFileSync(root + "data/host-card-places.json", "utf8")).cities;
  for (const [n, c] of Object.entries(data.cities)) {
    if (n === "Vienna") continue;
    assert.deepEqual(c.places.map((p) => p[0]).sort(), hc[n].slice().sort(), n);
  }
});

test("the static table on the page shows the same minutes and as_of as the data", () => {
  const html = fs.readFileSync(root + "layover.html", "utf8");
  for (const [n, c] of Object.entries(data.cities)) {
    assert.ok(html.includes("<td>" + n + "</td><td>" + c.airport + "</td><td>" + c.minutes + " min</td>"), n);
  }
  assert.ok(html.includes("as of 14 December 2026") && data.as_of === "2026-12-14");
});

test("Play links: counted /go/play links name the slug; the in-result button carries utm_content=layover in URL and referrer", () => {
  const html = fs.readFileSync(root + "layover.html", "utf8"), js = fs.readFileSync(root + "layover.js", "utf8");
  assert.match(html, /\/go\/play\/inline\/layover/);
  assert.match(js, /utm_content=layover&referrer=[^"]*utm_content%3Dlayover/);
});
