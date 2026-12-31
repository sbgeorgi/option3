// Run: node --test tests/tourist-tax.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { calc, eur, CITIES, periodOn, dayOf } = require("../tourist-tax.js");

test("Amsterdam: 12.5% of price excl. VAT (200 x 3 nights = 75.00)", () => {
  const r = calc("amsterdam", { nights: 3, guests: 2, priceCents: 20000 });
  assert.equal(r.totalCents, 7500);
  assert.equal(r.perNightCents, 2500);
});

test("Amsterdam: 16% from 1 January 2027, and the page starts on the period in force", () => {
  assert.equal(calc("amsterdam", { nights: 3, priceCents: 20000, period: "p2" }).totalCents, 9600);
  assert.deepEqual(["2026-12-31", "2027-01-01"].map((d) => periodOn("amsterdam", d)), ["p1", "p2"]);
  assert.deepEqual(["2027-06-30", "2027-07-01"].map((d) => periodOn("vienna", d)), ["p1", "p2"]);
});

test("Paris: 4-star is 8.45 per adult per night (2 adults x 3 nights = 50.70)", () => {
  const r = calc("paris", { nights: 3, guests: 2, band: "s4" });
  assert.equal(r.totalCents, 5070);
  assert.equal(r.perNightCents, 1690);
});

test("Paris unclassified: 16.25% of the per-person price, capped at 15.93", () => {
  assert.equal(calc("paris", { nights: 1, guests: 1, band: "unclass", priceCents: 10000 }).totalCents, 1593);
  assert.equal(calc("paris", { nights: 1, guests: 1, band: "unclass", priceCents: 4000 }).totalCents, 650);
});

test("Porto: 3.00 per guest, 7-night cap (10 nights, 2 guests = 42.00)", () => {
  const r = calc("porto", { nights: 10, guests: 2 });
  assert.equal(r.totalCents, 4200);
  assert.equal(r.taxedNights, 7);
  assert.equal(r.perNightCents, 420);
});

test("Brussels: per room; stays over 90 nights pay nothing", () => {
  assert.equal(calc("brussels", { nights: 4, rooms: 2, band: "std" }).totalCents, 4000);
  assert.equal(calc("brussels", { nights: 91, rooms: 1, band: "std" }).totalCents, 0);
});

test("Vienna: 5% to June 2027, 8% after", () => {
  assert.equal(calc("vienna", { nights: 2, priceCents: 10000, period: "p1" }).totalCents, 1000);
  assert.equal(calc("vienna", { nights: 2, priceCents: 10000, period: "p2" }).totalCents, 1600);
});

test("Florence: 4-star 7.00, 7-night cap (9 nights, 2 guests = 98.00)", () => {
  const r = calc("florence", { nights: 9, guests: 2, band: "h4" });
  assert.equal(r.totalCents, 9800);
  assert.equal(r.taxedNights, 7);
});

test("Prague: 50 CZK per adult per night in koruna; over 60 nights pays nothing", () => {
  const r = calc("prague", { nights: 3, guests: 2 });
  assert.equal(r.totalCents, 30000);
  assert.equal(eur(r.totalCents, CITIES.prague.currency), "300.00 CZK");
  assert.ok(r.detail.endsWith("50.00 CZK"));
  assert.equal(calc("prague", { nights: 60, guests: 1 }).totalCents, 300000);
  assert.equal(calc("prague", { nights: 61, guests: 1 }).totalCents, 0);
});

test("Venice: 4-star with a child at the reduced rate, 5-night cap, January rates", () => {
  // 2 adults x 4.50 x 5 nights + 1 child x 2.20 x 5 = 56.00
  assert.equal(calc("venice", { nights: 7, guests: 2, half: 1, band: "h4", period: "high" }).totalCents, 5600);
  // January rental A/2: 2 x 2.80 x 3 = 16.80
  assert.equal(calc("venice", { nights: 3, guests: 2, band: "r2", period: "low" }).totalCents, 1680);
  assert.equal(calc("paris", { nights: 3, guests: 2, band: "s4", period: "low" }).totalCents, 5070);
  assert.deepEqual(["2026-12-31", "2027-01-15", "2027-02-01"].map((d) => periodOn("venice", d)), ["high", "low", "high"]);
});

test("Venice from 1 April 2027: the city's new table, one rental rate, no January discount", () => {
  assert.deepEqual(["2027-03-31", "2027-04-01", "2028-01-15"].map((d) => periodOn("venice", d)), ["high", "apr27", "apr27"]);
  // 1 adult + 1 child for 1 night, cents: [full, reduced] per lodging type
  const want = { h1: [400, 200], h2: [500, 250], h3: [700, 350], h4: [800, 400], h5: [950, 470], r1: [750, 370], r2: [750, 370], r3: [750, 370] };
  for (const [band, [full, half]] of Object.entries(want)) assert.equal(calc("venice", { nights: 1, guests: 1, half: 1, band, period: "apr27" }).totalCents, full + half, band);
  assert.equal(calc("venice", { nights: 3, guests: 2, band: "h4", period: "apr27" }).totalCents, 4800);
  assert.equal(calc("venice", { nights: 7, guests: 2, band: "h4", period: "apr27" }).taxedNights, 5);
});

test("invalid input throws a message the page can show", () => {
  assert.throws(() => calc("rome", { nights: 0, guests: 2, band: "h3" }), /Nights/);
  assert.throws(() => calc("rome", { nights: 2, guests: 2, band: "x" }), /type of lodging/);
  assert.throws(() => calc("nowhere", { nights: 2 }), /city/);
});

test("page lists every city with its official source in raw HTML", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "tourist-tax.html"), "utf8");
  assert.equal(Object.keys(CITIES).length, 11);
  for (const c of Object.values(CITIES)) assert.ok(html.includes('href="' + c.source + '"'), c.name);
  assert.ok(html.includes(">Add these nights as a trip</a>"));
  assert.ok(/href="\/go\/play\/inline\/tourist-tax"/.test(html));
});

test("the day is the visitor's own, also just after local midnight and late on New Year's Eve", () => {
  assert.equal(dayOf(new Date(2027, 0, 1, 0, 30)), "2027-01-01");
  assert.equal(dayOf(new Date(2026, 11, 31, 23, 30)), "2026-12-31");
});

test("2027 table and CSV match the calculator, and only the three cities in the text rise", () => {
  require("node:child_process").execFileSync(process.execPath, [path.join(__dirname, "..", "data", "tourist_tax_2027.js"), "--check"]);
  const lines = fs.readFileSync(path.join(__dirname, "..", "data", "tourist-tax-2027.csv"), "utf8").trim().split(/\r?\n/).slice(1);
  const csv = Object.fromEntries(lines.map((l) => [l.split(",")[0], l.split(",").slice(2, 5)]));
  assert.deepEqual(csv.Amsterdam, ["75.00", "96.00", "96.00"]);
  assert.deepEqual(csv.Venice, ["27.00", "27.00", "48.00"]);
  assert.deepEqual(csv.Vienna, ["30.00", "30.00", "48.00"]);
  assert.deepEqual(csv.Barcelona, ["50.40", "50.40", ""]);
  assert.deepEqual(csv.Rome, ["45.00", "45.00", "45.00"]);
  assert.deepEqual(Object.keys(csv).filter((c) => +csv[c][2] > +csv[c][0]).sort(), ["Amsterdam", "Venice", "Vienna"]);
  for (const f of ["tourist-tax.html", "press.html"]) {
    const text = fs.readFileSync(path.join(__dirname, "..", f), "utf8");
    for (const c of ["Amsterdam", "Venice", "Vienna"]) assert.match(text, new RegExp(`${c}[^.]*?from ${csv[c][0]} to ${csv[c][2]} EUR`), `${f}: ${c}`);
    assert.match(text, /Barcelona&#39;s city surcharge also rises, to 6\.00 EUR/);
  }
});
