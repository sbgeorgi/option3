// Run: node --test tests/for-hosts.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { slugify, hostSlug, BASE } = require("../for-hosts.js");
const SLUG = /^[a-z0-9-]{1,80}$/; // go.js

test("host slugs always pass go.js SLUG, so the scan is counted", () => {
  for (const [c, n] of [["Lisbon", ""], ["São Paulo", "Casa Azul!"], ["New York City", "Apt #4B"], ["x".repeat(70), "y".repeat(30)], ["Zürich", "--"]]) {
    const s = hostSlug(c, n);
    assert.match(s, SLUG, `${c}|${n} -> ${s}`);
  }
  assert.equal(hostSlug("São Paulo", "Casa Azul!"), "sao-paulo-casa-azul");
  assert.equal(hostSlug("!!!", ""), "");
  assert.ok("host".match(/^[a-z0-9]{2,12}$/) && BASE === "https://nomadswipe.com/go/app/host/"); // go.js PLACE
});

test("every city card has 12 distinct places", () => {
  const d = JSON.parse(fs.readFileSync(__dirname + "/../data/host-card-places.json", "utf8"));
  assert.ok(Object.keys(d.cities).length >= 5);
  for (const [c, p] of Object.entries(d.cities)) {
    assert.equal(p.length, 12, c);
    assert.equal(new Set(p).size, 12, c);
    assert.ok(p.every((n) => typeof n === "string" && n.length > 1 && n.length < 90), c);
  }
});
