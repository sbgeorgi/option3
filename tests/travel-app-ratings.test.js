// Run: node --test tests/travel-app-ratings.test.js  (B3f003f: /data/travel-app-ratings page and CSV agree)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const unescape = (s) => s.replace(/&amp;/g, "&");

// CSV has no embedded commas or quotes by construction (asserted below)
const csv = read("data/travel-app-ratings-2026-12.csv").trim().split(/\r?\n/).map((l) => l.split(","));
const head = csv.shift();
const page = read("data/travel-app-ratings.html");
const body = page.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
const tableRows = [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) =>
  [...m[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => {
    const href = c[1].match(/href="([^"]*)"/);
    return href ? unescape(href[1]) : unescape(c[1].replace(/<[^>]+>/g, "")).replace(/&rsquo;/g, "’");
  })
);

test("CSV rows equal table rows, cell for cell", () => {
  assert.equal(csv.length, 15);
  assert.equal(tableRows.length, csv.length);
  csv.forEach((c, i) => {
    assert.equal(c.length, head.length, `row ${i} has ${c.length} cells`);
    assert.deepEqual(tableRows[i], c, `row ${i} (${c[0]})`);
  });
});

test("every row has a read date and a store URL; every value has its URL", () => {
  const col = (n) => head.indexOf(n);
  csv.forEach((c) => {
    assert.match(c[col("read_date")], /^\d{4}-\d{2}-\d{2}$/);
    assert.match(c[col("app_store_url")], /^https:\/\/apps\.apple\.com\/us\/app\/id\d+$/);
    const play = c[col("google_play_url")];
    assert.ok(play === "" || /^https:\/\/play\.google\.com\/store\/apps\/details\?id=[\w.]+&hl=en&gl=US$/.test(play));
    for (const [r, n, u] of [["google_play_rating", "google_play_count_shown", "google_play_url"], ["app_store_rating", "app_store_count_shown", "app_store_url"]]) {
      if (c[col(r)] || c[col(n)]) {
        assert.match(c[col(r)], /^[0-5]\.\d$/, c[0]);
        assert.match(c[col(n)], /^[\d.]+[KM]?$/, c[0]);
        assert.ok(c[col(u)], c[0]);
      }
    }
  });
});

test("blank rating cells are explained in the note, never filled", () => {
  const col = (n) => head.indexOf(n);
  const blanks = csv.filter((c) => !c[col("google_play_rating")] || !c[col("app_store_rating")]);
  assert.ok(blanks.length >= 1);
  blanks.forEach((c) => assert.ok(c[col("note")].length > 10, c[0]));
});

test("page is wired into /data/, sitemap, redirects and llms.txt", { skip: "page held until 2027-01-02" }, () => {
  assert.match(read("data/index.html"), /href="\/data\/travel-app-ratings\.html"/);
  assert.match(read("sitemap.xml"), /<loc>https:\/\/nomadswipe\.com\/data\/travel-app-ratings\.html<\/loc>/);
  assert.match(read("_redirects"), /^\/data\/travel-app-ratings\s+\/data\/travel-app-ratings\.html\s+301!\s*$/m);
  assert.match(read("llms.txt"), /nomadswipe\.com\/data\/travel-app-ratings\.html/);
  assert.match(page, /rel="canonical" href="https:\/\/nomadswipe\.com\/data\/travel-app-ratings\.html"/);
  assert.match(page, /creativecommons\.org\/licenses\/by\/4\.0/);
  assert.match(page, /href="\/data\/travel-app-ratings-2026-12\.csv"/);
});
