// Run: node --test tests/passport-validity.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../passport-validity.js");
const { valid, addMonths, check } = P;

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

test("renew-by date is the last arrival that still passes the 6-month rule, and the reminder is 3 months earlier", () => {
  for (const e of ["2031-07-19", "2031-08-31", "2031-02-28", "2028-02-29", "2031-05-30"]) {
    const d = P.lastSafe(e), after = new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);
    assert.equal(P.check(e, d)[2].ok, true, e);
    assert.equal(P.check(e, after)[2].ok, false, e);
  }
  assert.equal(P.lastSafe("9999-12-31"), "9999-06-30"); // the end of the date range must not loop or throw
  assert.deepEqual(P.renewal("2031-07-19", "2026-12-27"), { safe: "2031-01-19", remind: "2030-10-19", late: false });
  assert.equal(P.renewal("2027-08-01", "2026-12-27").remind, null); // under 3 months ahead: no reminder for a day that has passed
  assert.equal(P.renewal("2027-03-01", "2026-12-27").late, true);
  const ics = P.reminder(P.renewal("2031-07-19", "2026-12-27"), "20261227T000000Z", require("../schengen-ics.js").fold);
  assert.match(ics, /DTSTART;VALUE=DATE:20301019\r\nDTEND;VALUE=DATE:20301020\r\n/);
  assert.ok(!/20310719|2031-07-19/.test(ics), "the expiry date is not in the file");
});
