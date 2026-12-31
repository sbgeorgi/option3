// Run: node --test tests/city-finder.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { find, citySlug } = require("../city-finder.js");
const { cities } = require("../data/city-guides.json");
const root = __dirname + "/../";

test("exact, case, accent and alias matches", () => {
  assert.equal(find("lisbon", cities).city.name, "Lisbon");
  assert.equal(find("  ROME ", cities).city.name, "Rome");
  assert.equal(find("NYC", cities).city.name, "New York City");
  assert.equal(find("buenos  aires", cities).city.name, "Buenos Aires");
});
test("unique prefix opens, ambiguous prefix lists, unknown is empty", () => {
  assert.equal(find("budap", cities).city.name, "Budapest");
  assert.ok(find("a", cities).options.length > 1);
  assert.deepEqual(find("zzzz", cities), {});
  assert.deepEqual(find("", cities), {});
});
test("LA is not Las Vegas; native names and a trailing country find the guide", () => {
  assert.deepEqual(find("LA", cities), {});
  for (const q of ["Athens Georgia", "athens ga", "Rome Georgia", "Barcelona Venezuela"]) assert.deepEqual(find(q, cities), {}, q);
  for (const [q, name] of [["li", "Lisbon"], ["Lisboa Portugal", "Lisbon"], ["Roma Italia", "Rome"], ["nyc usa", "New York City"], ["Lisboa", "Lisbon"], ["Roma", "Rome"], ["lisbon portugal", "Lisbon"], ["Ciudad de México", "Mexico City"], ["España", "Spain"], ["ny", "New York City"]]) assert.equal(find(q, cities).city.name, name, q);
});
test("every city url is a real guide page; pages carry the finder and the no-JS fallback", () => {
  assert.ok(cities.length >= 10);
  for (const c of cities) assert.ok(fs.existsSync(root + c.url.slice(1)), c.url);
  for (const p of ["index.html"]) {
    const h = fs.readFileSync(root + p, "utf8");
    assert.match(h, /<label for="cf-q-/);
    assert.match(h, /action="\/alternatives\/"/);
    assert.equal(h.split("<option ").length - 1, cities.length);
  }
});
test("a city with no guide links to the web diary by slug", () => {
  assert.equal(citySlug("  Reykjavík "), "reykjavik");
  assert.equal(citySlug("Cape Town"), "cape-town");
  assert.equal(citySlug("Tokyo, Japan"), "tokyo");
  for (const lost of ["東京", "Tromsø", "  "]) assert.equal(citySlug(lost), "");
});
