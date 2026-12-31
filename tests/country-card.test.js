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

// gov.uk travel advice ("Emergency services in ..."), read 2026-12-31; Gambia: travel.gc.ca
test("emergency numbers name the right service in countries that were wrong before", () => {
  const want = { CU: "106 police, 104 ambulance, 105 fire", BN: "993 police, 991 ambulance, 995 fire", CV: "132 police, 130 ambulance, 131 fire", CI: "110 or 111 police, 185 ambulance, 180 fire", PG: "112 police, 111 ambulance, 110 fire", GM: "117 police, 116 ambulance, 118 fire", JO: "911", OM: "9999" };
  for (const [code, text] of Object.entries(want)) assert.equal(countries[code][4], text, code);
  assert.equal(countries.CV[5], "right");
});
