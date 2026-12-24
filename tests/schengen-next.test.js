// Run: node --test tests/schengen-next.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { nextStops, NEXT, check } = require("../schengen-calculator.js");

test("panel shows at 14 or fewer free days and hides above", () => {
  assert.equal(nextStops(15), "");
  assert.match(nextStops(14), /Where to go next/);
  assert.match(nextStops(0), /go\/play\/next\/schengen-calculator/);
});

test("no Schengen member is listed as a next stop", () => {
  const schengen = ["Croatia", "Bulgaria", "Romania", "Greece", "Italy", "Spain", "Portugal", "France", "Germany", "Switzerland", "Norway", "Iceland"];
  for (const c of schengen) assert.ok(!NEXT.includes(c), c);
});

test("80 days used leaves 10 free, which triggers the panel", () => {
  const r = check([{ entry: "2026-01-01", exit: "2026-03-21" }], "2026-03-21");
  assert.equal(r.remaining, 10);
  assert.notEqual(nextStops(r.remaining), "");
});
