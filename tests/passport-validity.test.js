// Run: node --test tests/passport-validity.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { valid, addMonths, check } = require("../passport-validity.js");

test("addMonths clamps to the last day of a shorter month", () => {
  assert.equal(addMonths("2026-08-31", 3), "2026-11-30");
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(addMonths("2028-01-31", 1), "2028-02-29");
  assert.equal(addMonths("2028-02-29", 12), "2029-02-28");
});

test("an expiry on the boundary day passes; one day earlier fails", () => {
  // Arrival and departure both 15 Dec 2026: on-arrival needs 15 Dec, Schengen needs 15 Mar 2027, six-months needs 15 Jun 2027.
  const exact = check("2027-03-15", "2026-12-15", "2026-12-15");
  assert.deepEqual(exact.map((r) => r.ok), [true, true, false]);
  const oneDayShort = check("2027-03-14", "2026-12-15", "2026-12-15");
  assert.deepEqual(oneDayShort.map((r) => r.ok), [true, false, false]);
});

test("the Schengen rule waits for a departure date", () => {
  const rules = check("2030-01-01", "2026-12-15", "");
  assert.equal(rules[1].ok, null);
  assert.equal(rules[0].ok, true);
});

test("invalid input throws with a message the page can show", () => {
  assert.equal(valid("2027-02-30"), false);
  assert.equal(valid(""), false);
  assert.throws(() => check("2027-13-01", "2026-12-15", ""), /expiry/);
  assert.throws(() => check("2030-01-01", "2026-12-15", "2026-12-10"), /before the arrival/);
});

test("Schengen needs an issue date less than 10 years before the day of entry", () => {
  const schengen = (issued, arrival = "2027-03-10", departure = "2027-03-20") => check("2032-01-01", arrival, departure, issued)[1];
  assert.equal(schengen("2017-03-10").ok, false); // exactly 10 years before entry
  assert.equal(schengen("2017-03-11").ok, true); // one day less than 10 years
  assert.equal(schengen("2017-03-09").ok, false); // one day more
  assert.equal(schengen("2017-03-09", "2027-03-10", "").ok, false); // fails even without a departure date
  assert.equal(schengen("2016-02-29", "2026-02-27", "2026-03-01").ok, true);
  assert.equal(schengen("2016-02-29", "2026-02-28", "2026-03-01").ok, false); // a 29 February issue turns 10 on 28 February
  assert.equal(schengen("2018-02-28", "2028-02-29", "2028-03-01").ok, false);
  const unchecked = schengen("");
  assert.deepEqual([unchecked.ok, unchecked.issueOk], [true, null]);
  assert.throws(() => schengen("2017-02-29"), /issue date/);
  assert.throws(() => schengen("2027-03-11"), /issue date must be before/); // after arrival
  assert.throws(() => check("2027-03-05", "2027-03-10", "", "2027-03-05"), /issue date must be before/); // on the expiry date
});
