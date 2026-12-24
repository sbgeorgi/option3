// Run: node --test tests/print-card.test.js   (cards are built by: python -X utf8 build/build_print_cards.py)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const slug = (c) => c.normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const cities = JSON.parse(read("data/city-places-2026-12.json")).cities.map((c) => c.city);

test("every deck city has an A6 card whose QR is the counted print link", () => {
  assert.ok(cities.length >= 10);
  for (const c of cities) {
    const s = slug(c), html = read(`print/${s}.html`);
    assert.match(html, /@page\{size:A6;margin:0\}/, s);
    assert.ok(html.includes(`data-qr-url="https://nomadswipe.com/go/app/print/${s}?placement=print"`), s);
    assert.match(html, /<svg [^>]*aria-label="QR code[^"]*go\/app\/print\/[^>]*><path /, s);
    assert.match(html, /<meta name="robots" content="noindex,follow">/, s);
  }
});

test("every Print this card link points at an existing card", () => {
  let n = 0;
  for (const f of fs.readdirSync(path.join(root, "alternatives")).filter((x) => x.endsWith(".html"))) {
    for (const m of read(`alternatives/${f}`).matchAll(/<a href="\/print\/([a-z0-9-]+)\.html">Print this card<\/a>/g)) {
      assert.ok(fs.existsSync(path.join(root, "print", m[1] + ".html")), `${f} -> ${m[1]}`);
      n++;
    }
  }
  assert.ok(n >= 5, `only ${n} itinerary pages link a card`);
});
