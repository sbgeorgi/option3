// Run: node --test tests/late-night.test.js  (B5b1d12: /data/late-night page, CSV and chart agree)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = (p) => fs.readFileSync(require("node:path").join(__dirname, "..", p), "utf8");

const csv = read("data/late-night-by-city-2026-12.csv").trim().split("\n").slice(1).map((l) => l.split(","));
const page = read("data/late-night.html");
const tableRows = [...page.matchAll(/<tr><td>(\d+)<\/td><th scope="row">([^<]+)<\/th><td>([\d,]+)<\/td><td>([\d,]+)<\/td><td>([\d.]+)%<\/td><\/tr>/g)];

test("CSV row count and values match the table", () => {
  assert.equal(csv.length, tableRows.length);
  assert.ok(csv.length >= 10);
  csv.forEach((c, i) => {
    const t = tableRows[i];
    assert.equal(c[1], t[2]);
    assert.equal(Number(c[2]), Number(t[3].replace(/,/g, "")));
    assert.equal(Number(c[3]), Number(t[4].replace(/,/g, "")));
    assert.equal(c[4], t[5]);
    assert.ok(Number(c[2]) >= 20 && Number(c[3]) <= Number(c[2]));
    assert.equal(Number(c[4]), Math.round((1000 * Number(c[3])) / Number(c[2])) / 10);
  });
});

test("table is ranked by share, descending", () => {
  const s = csv.map((c) => Number(c[4]));
  assert.deepEqual(s, [...s].sort((a, b) => b - a));
});

test("page is wired into /data/, sitemap and redirects", { skip: "page held until 2027-01-06" }, () => {
  assert.match(read("data/index.html"), /href="\/data\/late-night\.html"/);
  assert.match(read("sitemap.xml"), /<loc>https:\/\/nomadswipe\.com\/data\/late-night\.html<\/loc>/);
  assert.match(read("_redirects"), /^\/data\/late-night\s+\/data\/late-night\.html\s+301!$/m);
  assert.match(page, /rel="canonical" href="https:\/\/nomadswipe\.com\/data\/late-night\.html"/);
  assert.match(page, /href="\/go\/app\/mid\/late-night"/);
  assert.ok(fs.existsSync(require("node:path").join(__dirname, "..", "data/charts/late-night-by-city.svg")));
});
