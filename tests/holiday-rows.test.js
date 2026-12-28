// Run: node --test tests/holiday-rows.test.js
// B5dd623: Nager.Date's "global" flag also covers bank-only days (Mexico, Belgium) and misses the days England and Wales keep but Scotland does not.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const pto = JSON.parse(read("data/pto-stretcher-2027.json")).countries;
const csv = read("data/long-weekends-2027.csv").split(/\r?\n/).map((l) => l.split(",")).reduce((o, c) => ((o[c[0]] = o[c[0]] || []).push(c[2]), o), {});
const planner = (cc) => pto[cc].holidays.map((h) => h[0]);

const GONE = { MX: ["2027-03-25", "2027-03-26", "2027-04-30"], BE: ["2027-03-26", "2027-05-07"] };
const ENGLAND_WALES = ["2027-01-01", "2027-03-26", "2027-03-29", "2027-05-03", "2027-05-31", "2027-08-30", "2027-12-27", "2027-12-28"]; // gov.uk/bank-holidays, read 2026-12-26

test("days when only banks close are not listed as public holidays", () => {
  for (const [cc, days] of Object.entries(GONE)) for (const d of days) {
    assert.ok(!csv[cc].includes(d), `${cc} ${d} in the CSV`);
    assert.ok(!planner(cc).includes(d), `${cc} ${d} in the leave planner`);
  }
  assert.ok(!/DTSTART;VALUE=DATE:2027(0325|0326|0430)/.test(read("data/calendars/mexico-city-2027.ics")));
});

test("the United Kingdom rows are the England and Wales bank holidays", () => {
  assert.deepEqual(csv.GB, ENGLAND_WALES);
  assert.deepEqual(planner("GB"), [...ENGLAND_WALES, "2028-01-03"]);
});

test("the trip tool corrects the same two Nager rows", async () => {
  const { inTrip } = require("../holidays.js");
  const row = (date, name) => ({ date, name, localName: name, global: true, types: ["Public"] });
  const nager = { MX: [row("2027-04-30", "Labour Day")], BR: [row("2027-05-27", "Corpus Christi")] };
  const f = (u) => Promise.resolve({ ok: true, json: () => Promise.resolve(nager[u.slice(-2)] || []) });
  const store = { getItem: () => null, setItem: () => {} };
  assert.deepEqual((await inTrip("MX", "2027-04-29", "2027-05-03", f, store)).map((h) => h.date), ["2027-05-01"]);
  assert.deepEqual((await inTrip("BR", "2027-05-20", "2027-05-30", f, store))[0].types, ["Optional"]);
});

test("a rebuild keeps the links added to these pages by hand", () => {
  for (const p of ["data/long-weekends-2027.html", "es/data/puentes-2027.html"]) assert.ok(read(p).includes('href="/pto-stretcher.html"'), p);
  const pt = read("pt/data/feriados-prolongados-2027.html");
  assert.ok(pt.includes('<a class="brand" href="/pt/">') && !pt.includes('href="/">NomadSwipe'));
});
