// Run: node --test tests/country-card.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { toObject, lines } = require("../country-card.js");

const data = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "country-basics.json"), "utf8"));
const countries = data.countries;

test("every country has seven non-empty fields and a left or right driving side", () => {
  const codes = Object.keys(countries);
  assert.ok(codes.length >= 180, `only ${codes.length} countries`);
  for (const code of codes) {
    const row = countries[code];
    assert.equal(row.length, 7, code);
    row.forEach((v, i) => assert.ok(typeof v === "string" && v.length > 0, `${code} field ${i}`));
    assert.ok(row[5] === "left" || row[5] === "right", `${code} driving side`);
  }
});

test("toObject maps fields by position and lines lists the six facts", () => {
  const c = toObject(countries.US);
  assert.equal(c.name, "United States");
  assert.equal(lines(c).length, 6);
  assert.deepEqual(lines(c)[4], ["Driving side", "Drive on the right"]);
});
