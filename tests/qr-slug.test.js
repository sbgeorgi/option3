// Run: node --test tests/qr-slug.test.js
// Article pages: the QR img must point at static/ns/qr/<data-slug>.svg, and the email handoff must carry the same slug.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const htmlPages = [];
(function walk(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    if (f.name === ".git" || f.name === "node_modules") continue;
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p);
    else if (f.name.endsWith(".html")) htmlPages.push(p);
  }
})(root);

test("article QR img and email handoff carry the page slug", () => {
  let imgs = 0;
  for (const p of htmlPages) {
    const s = fs.readFileSync(p, "utf8");
    const slug = /data-slug="([^"]+)"/.exec(s);
    if (!slug || !s.includes("/static/ns/qr/")) continue;
    for (const m of s.matchAll(/src="\/static\/ns\/qr\/([a-z0-9-]+)\.svg"/g)) {
      assert.equal(m[1], slug[1], p);
      assert.ok(fs.existsSync(path.join(root, "static/ns/qr", m[1] + ".svg")), p);
      imgs++;
    }
    assert.ok(!s.includes("nomadswipe.com%2Fget%3Fs%3Demail"), p);
    assert.ok(s.includes("nomadswipe.com%2Fgo%2Fapp%2Fqr%2F" + slug[1]), p);
  }
  assert.ok(imgs > 300, "expected 300+ article QR images, got " + imgs);
});

test("every page that loads cta.js with a slug has its QR svg (cta.js renders /static/ns/qr/<slug>.svg)", () => {
  for (const p of htmlPages) {
    const m = /cta\.js" data-slug="([a-z0-9-]{1,80})"/.exec(fs.readFileSync(p, "utf8"));
    if (m) assert.ok(fs.existsSync(path.join(root, "static/ns/qr", m[1] + ".svg")), p + " -> " + m[1]);
  }
});
