// Run: node --test tests/sitemap-lastmod.test.js
// Every sitemap.xml <url> needs a lastmod, and it must not be older than the page's newest JSON-LD dateModified.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const BASE = "https://nomadswipe.com";
const sitemap = fs.readFileSync(path.join(root, "sitemap.xml"), "utf8");
const entries = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)]
  .map((m) => ({ loc: m[1], lastmod: m[2] }));

function pageFile(loc) {
  const p = loc.slice(BASE.length).replace(/^\//, "");
  return path.join(root, p === "" || p.endsWith("/") ? p + "index.html" : p);
}

test("every sitemap <url> has exactly one loc and one lastmod", () => {
  const blocks = sitemap.match(/<url>[\s\S]*?<\/url>/g) || [];
  assert.equal(blocks.length, (sitemap.match(/<loc>/g) || []).length);
  for (const b of blocks) {
    assert.equal((b.match(/<loc>/g) || []).length, 1, b);
    assert.equal((b.match(/<lastmod>/g) || []).length, 1, b);
  }
  assert.equal(entries.length, blocks.length);
  assert.ok(entries.length > 100, `only ${entries.length} urls`);
});

test("no sitemap lastmod is older than the page's JSON-LD dateModified", () => {
  const stale = [];
  for (const { loc, lastmod } of entries) {
    assert.ok(loc.startsWith(BASE + "/"), `unexpected host: ${loc}`);
    const file = pageFile(loc);
    assert.ok(fs.existsSync(file), `no file for ${loc}`);
    const dates = [...fs.readFileSync(file, "utf8").matchAll(/"dateModified"\s*:\s*"(\d{4}-\d{2}-\d{2})"/g)]
      .map((m) => m[1]).sort();
    if (dates.length && dates[dates.length - 1] > lastmod) {
      stale.push(`${loc} lastmod ${lastmod} < dateModified ${dates[dates.length - 1]}`);
    }
  }
  assert.deepEqual(stale, [], `stale sitemap lastmod:\n${stale.join("\n")}`);
});
