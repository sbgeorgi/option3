// Run: node --test tests/schengen-trips-link.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const S = require("../schengen-calculator.js");

const trips = [{ entry: "2026-01-02", exit: "2026-01-10" }, { entry: "2026-03-01", exit: "2026-03-01" }];

test("a trip link opens as the same trips and date", () => {
  assert.equal(S.encodeTrips(trips, "2026-04-01"), "#trips=2026-01-02.2026-01-10_2026-03-01.2026-03-01&asof=2026-04-01");
  assert.deepEqual(S.decodeTrips(S.encodeTrips(trips, "2026-04-01")), { trips, asOf: "2026-04-01" });
  assert.deepEqual(S.decodeTrips(S.encodeTrips(trips, "")), { trips, asOf: "" });
});

test("damaged links are ignored, never put on the page", () => {
  for (const h of ["", undefined, "#tool-h", "#trips=", "#trips=2026-02-31.2026-03-01", "#trips=2026-01-02", "#trips=<img src=x>", "#trips=2026-01-02.2026-01-10&asof=x\"y"]) assert.equal(S.decodeTrips(h), null, String(h));
  assert.deepEqual(S.decodeTrips("#trips=2026-01-02.2026-01-10_2026-99-99.2026-01-10").trips, trips.slice(0, 1));
});

test("the CSV lists each stay with both border days counted", () => {
  assert.equal(S.tripsCsv(trips), "Entry,Exit,Days\r\n2026-01-02,2026-01-10,9\r\n2026-03-01,2026-03-01,1\r\n");
});

test("the page takes the dates out of the address before analytics loads", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "schengen-calculator.html"), "utf8");
  const strip = html.indexOf("window.NS_TRIPS=location.hash");
  assert.ok(strip > 0 && strip < html.indexOf("/static/consent.js"));
});
