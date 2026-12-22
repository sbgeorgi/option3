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

// search rules 2026-12-22 (SEARCH.md)
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const pages = require("node:child_process").execSync("git ls-files -- *.html", { cwd: root, encoding: "utf8" })
  .split("\n").filter((f) => f && !f.startsWith("_expo"));

test("no noindex page is in the sitemap", () => {
  for (const { loc } of entries) assert.doesNotMatch(fs.readFileSync(pageFile(loc), "utf8"), /<meta name="robots" content="[^"]*noindex/, loc);
});

test("held page types (best-time, week cost) are noindex", () => {
  const held = pages.filter((f) => /^(best-time-to-visit\/|alternatives\/how-much-is-a-week-in-(athens|chicago|lisbon)\.html)/.test(f));
  assert.ok(held.length >= 13);
  for (const f of held) assert.match(read(f), /<meta name="robots" content="noindex,follow"/, f);
});

test("every robots.txt group blocks /go/ and /api/", () => {
  const groups = read("robots.txt").split(/(?=^User-agent:)/m).filter((g) => g.startsWith("User-agent:"));
  assert.ok(groups.length >= 6);
  for (const g of groups) for (const d of ["Disallow: /go/", "Disallow: /api/"]) assert.ok(g.includes(d), g);
});

test("/pt serves pt/index.html, not a redirect to the get page", () => {
  assert.doesNotMatch(read("_redirects"), /^\/pt\/?\s/m);
  assert.ok(fs.existsSync(path.join(root, "pt/index.html")));
});

test("no page says NomadSwipe is Android only", () => {
  const bad = /\(Android\) (is our app|es nuestra app|é (o )?nosso app)|NomadSwipe \(Android(\)|; ours|, by me)|It is an Android app:|our Android app|iPhone (version )?is not (live|available)/;
  for (const f of [...pages, "llms.txt", "llms-full.txt"]) assert.doesNotMatch(read(f), bad, f);
});

test("tool pages have the header app link", () => {
  for (const f of ["passport-validity.html", "schengen-calculator.html", "pt/calculadora-schengen.html"]) {
    assert.match(read(f), /<header class="top">(?:(?!<\/header>)[\s\S])*<a class="get" href="\/go\/app\/top\/[a-z0-9-]+"/, f);
  }
});

test("hub listings leave out held pages", () => {
  assert.doesNotMatch(read("alternatives/index.html"), /href="how-much-is-a-week-in-(athens|chicago|lisbon)\.html"/);
});
