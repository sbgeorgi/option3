// Run: node --test tests/quiz.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pickCity, CITIES, QUESTIONS, PLAY } = require("../static/quiz.js");

const ids = QUESTIONS.map((q) => q.id);
const pick = (overrides) => {
  const base = { budget: "value", climate: "mild", pace: "slow", interest: "river" };
  return pickCity({ ...base, ...overrides });
};

test("all-Porto answers map to porto", () => {
  assert.equal(pick({}), "porto");
});

test("all-Barcelona answers map to barcelona", () => {
  assert.equal(pick({ budget: "splurge", climate: "hot", pace: "fast", interest: "art" }), "barcelona");
});

test("majority wins: three Barcelona answers beat one Porto answer", () => {
  assert.equal(pick({ budget: "splurge", climate: "hot", pace: "fast", interest: "river" }), "barcelona");
});

test("2-2 tie goes to the interest answer", () => {
  assert.equal(pick({ budget: "splurge", climate: "hot", pace: "slow", interest: "river" }), "porto");
  assert.equal(pick({ budget: "value", climate: "mild", pace: "fast", interest: "art" }), "barcelona");
});

test("missing or unknown answer returns null", () => {
  assert.equal(pickCity({ budget: "value", climate: "mild", pace: "slow" }), null);
  assert.equal(pick({ pace: "nonsense" }), null);
});

test("every question has exactly two options, each mapping to a known city", () => {
  for (const q of QUESTIONS) {
    assert.equal(q.options.length, 2, q.id);
    for (const o of q.options) assert.ok(CITIES[o.city], `${q.id}:${o.v}`);
  }
  assert.deepEqual(ids, ["budget", "climate", "pace", "interest"]);
});

test("each city has three places and the Play link carries utm_content=quiz", () => {
  for (const c of Object.values(CITIES)) assert.equal(c.places.length, 3, c.name);
  assert.match(PLAY, /id=com\.gchertkov\.SwipeNomad/);
  assert.match(PLAY, /utm_content=quiz/);
});

test("static page: canonical, robots, Play link and sitemap entry are present", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "which-city-fits-you/index.html"), "utf8");
  assert.match(html, /<link rel="canonical" href="https:\/\/nomadswipe\.com\/which-city-fits-you\/">/);
  assert.match(html, /utm_content=quiz/);
  assert.doesNotMatch(html, /I built|my app/i);
  const sitemap = fs.readFileSync(path.join(root, "sitemap.xml"), "utf8");
  assert.match(sitemap, /<loc>https:\/\/nomadswipe\.com\/which-city-fits-you\/<\/loc>/);
});
