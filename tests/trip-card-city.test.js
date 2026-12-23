// Run: node --test tests/trip-card-city.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { slugify, findCity, cardHtml } = require("../embed/city.js");
const r = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const cities = JSON.parse(r("data/host-card-places.json")).cities;

test("known slugs resolve, case and accents ignored", () => {
  assert.equal(findCity(cities, "lisbon"), "Lisbon");
  assert.equal(findCity(cities, "LISBON"), "Lisbon");
  assert.equal(slugify("  São Paulo "), "sao-paulo");
});
test("unknown, empty or hostile slugs find nothing, so the default Abu Dhabi card stays", () => {
  for (const s of ["", null, undefined, "atlantis", "abu-dhabi", "<script>", "../x"]) assert.equal(findCity(cities, s), null, String(s));
});
test("card for a known city has 5 places and escapes names", () => {
  assert.equal((cardHtml("lisbon", "Lisbon", cities.Lisbon, "trip-card").match(/<li>/g) || []).length, 5);
  assert.ok(!cardHtml("x", "<b>", ["<i>"]).includes("<i>"));
});
test("page wiring: city.js loaded, noindex and frame-ancestors on /trip-card/*", () => {
  assert.ok(r("trip-card/index.html").includes('src="/embed/city.js"'));
  assert.ok(r("trip-card/index.html").includes('content="noindex,follow"'));
  assert.match(r("netlify.toml"), /for = "\/trip-card\/\*"\s+\[headers.values\]\s+Content-Security-Policy = "frame-ancestors \*"/);
  assert.ok(!r("sitemap.xml").includes("/trip-card/"));
});
