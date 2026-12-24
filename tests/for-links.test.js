// Run: node --test tests/for-links.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const SKIP = /^(\.|node_modules$|tests$|tools$)/;
const pages = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => SKIP.test(e.name) ? []
  : e.isDirectory() ? pages(path.join(dir, e.name)) : e.name.endsWith(".html") ? [path.join(dir, e.name)] : []);

test("every partner page is linked from another published page (B012a17)", () => {
  const linked = new Set();
  for (const file of pages(root)) {
    const from = path.relative(root, file).replace(/\\/g, "/");
    for (const [, href] of fs.readFileSync(file, "utf8").matchAll(/<a\s[^>]*?href="([^"#?]*)/g)) {
      const to = new URL(href, "https://nomadswipe.com/" + from);
      const slug = /^\/(for-[a-z0-9-]+)(\.html)?$/.exec(to.pathname);
      if (to.host === "nomadswipe.com" && slug && slug[1] + ".html" !== from) linked.add(slug[1] + ".html");
    }
  }
  const partner = fs.readdirSync(root).filter((f) => /^for-.*\.html$/.test(f));
  assert.ok(partner.length >= 9);
  assert.deepEqual(partner.filter((f) => !linked.has(f)), []);
});
