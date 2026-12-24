// Run: node --test tests/data-feed.test.js
// /data/feed.xml: Atom shape, every entry links to a real data page, and the feed is advertised on the data pages, sitemap and llms.txt.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const FEED = "https://nomadswipe.com/data/feed.xml";
const pages = ["data/index.html", "data/city-places.html", "data/travel-planning-statistics.html", "data/charts/index.html"];

test("feed is well-formed Atom with seeded entries that point at existing pages", () => {
  const x = read("data/feed.xml");
  assert.match(x, /<feed xmlns="http:\/\/www\.w3\.org\/2005\/Atom">/);
  assert.ok(x.includes(`<id>${FEED}</id>`));
  const entries = x.split("<entry>").slice(1);
  assert.ok(entries.length >= 4);
  const ids = new Set();
  for (const e of entries) {
    for (const tag of ["title", "link", "id", "updated", "summary"]) assert.ok(e.includes(`<${tag}`), tag);
    assert.match(e, /<updated>\d{4}-\d\d-\d\dT00:00:00Z<\/updated>/);
    const href = /href="https:\/\/nomadswipe\.com([^"]+)"/.exec(e)[1];
    const file = href.endsWith("/") ? href + "index.html" : href;
    assert.ok(fs.existsSync(path.join(root, file)), file);
    const id = /<id>([^<]+)<\/id>/.exec(e)[1];
    assert.ok(!ids.has(id), "duplicate id " + id);
    ids.add(id);
  }
  assert.equal((x.match(/&(?!amp;|lt;|gt;|quot;|apos;|#)/g) || []).length, 0, "unescaped ampersand");
});

test("data pages advertise the feed; sitemap and llms.txt list it", () => {
  for (const p of pages) assert.ok(read(p).includes(`rel="alternate" type="application/atom+xml" title="NomadSwipe data updates" href="${FEED}"`), p);
  assert.ok(read("sitemap.xml").includes(`<loc>${FEED}</loc>`));
  assert.ok(read("llms.txt").includes(FEED));
});

test("every dataset listed on /data/ has the fields Google requires, and no two entries are merged", () => {
  const s = read("data/index.html");
  const page = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(s)[1])["@graph"][0];
  for (const x of page.hasPart) if (x["@type"] === "Dataset") assert.ok(x.description?.length >= 50 && x.creator?.name, x.url);
  assert.equal((s.split('"hasPart"')[1].split("BreadcrumbList")[0].match(/"url": "https:\/\/nomadswipe\.com\/data\//g) || []).length, page.hasPart.length);
});
