// Run: node --test tests/quiz-embed.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const r = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("embed page loads the quiz script into #quiz, is noindex and canonical to the quiz page", () => {
  const e = r("embed/which-city-fits-you/index.html");
  assert.match(e, /<script src="\/static\/quiz\.js"/);
  assert.match(e, /<div id="quiz"/);
  assert.match(e, /<meta name="robots" content="noindex,follow">/);
  assert.match(e, /<link rel="canonical" href="https:\/\/nomadswipe\.com\/alternatives\/which-city-fits-you\.html">/);
  assert.ok(e.includes("https://nomadswipe.com/alternatives/which-city-fits-you.html?utm_source=quiz-embed"));
});

test("snippet on the quiz page points at the embed URL; embed is not in the sitemap; framing allowed on /embed/*", () => {
  const m = /<textarea id="embed-code"[^>]*>([^<]*)<\/textarea>/.exec(r("alternatives/which-city-fits-you.html"));
  assert.ok(m, "snippet box");
  assert.match(m[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">"), /src="https:\/\/nomadswipe\.com\/embed\/which-city-fits-you\/"/);
  assert.ok(!r("sitemap.xml").includes("/embed/"));
  assert.match(r("netlify.toml"), /for = "\/embed\/\*"[\s\S]*frame-ancestors \*/);
});

test("embed has no injected app ad and routes its one store link through /go in a new tab (Bf0657a)", () => {
  const e = r("embed/which-city-fits-you/index.html");
  assert.doesNotMatch(e, /ns-cta|data-ns-demo|\/go\/(play|ios)\/|play\.google\.com|apps\.apple\.com\/app/);
  assert.match(e, /<div id="quiz"[^>]* data-go="\/go\/app\/embed\/quiz"/);
});
