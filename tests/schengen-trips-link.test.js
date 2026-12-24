// Run: node --test tests/schengen-trips-link.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const S = require("../schengen-calculator.js");

const trips = [{ entry: "2026-01-02", exit: "2026-01-10" }, { entry: "2026-03-01", exit: "2026-03-01" }];

test("a trip link opens as the same trips and date", () => {
  assert.equal(S.encodeTrips(trips, "2026-04-01"), "#trips=2_2026-04-01_2026-01-02.2026-01-10_2026-03-01.2026-03-01");
  assert.deepEqual(S.decodeTrips(S.encodeTrips(trips, "2026-04-01")), { trips, asOf: "2026-04-01" });
  assert.deepEqual(S.decodeTrips(S.encodeTrips(trips, "")), { trips, asOf: "" });
  const many = Array(150).fill(trips[0]);
  assert.equal(S.decodeTrips(S.encodeTrips(many, "")).trips.length, 150);
});

test("a link cut anywhere, or damaged, is refused whole", () => {
  for (const asOf of ["", "2026-04-01"]) {
    const link = S.encodeTrips(trips, asOf);
    for (let n = 0; n < link.length; n++) assert.equal(S.decodeTrips(link.slice(0, n)), null, link.slice(0, n));
  }
  for (const h of [undefined, "#tool-h", "#trips=<img src=x>", "#trips=1_today_2026-02-31.2026-03-01", "#trips=1_2026-99-01_2026-01-02.2026-01-10", "#trips=1_today_2026-01-02.2026-01-10.2026-01-11"]) assert.equal(S.decodeTrips(h), null, String(h));
});

test("the CSV lists each stay with both border days counted", () => {
  assert.equal(S.tripsCsv(trips), "Entry,Exit,Days\r\n2026-01-02,2026-01-10,9\r\n2026-03-01,2026-03-01,1\r\n");
});

test("the page takes the dates out of the address before analytics loads", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "schengen-calculator.html"), "utf8");
  const strip = html.indexOf("window.NS_TRIPS=location.hash");
  assert.ok(strip > 0 && strip < html.indexOf("/static/consent.js"));
});
