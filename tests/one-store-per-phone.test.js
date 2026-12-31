// Run: node --test tests/one-store-per-phone.test.js
// Bfae795: a phone sees only its own store on the home pages and /get; a computer still sees both.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const panel = (t, id) => new RegExp(`<section[^>]*id="${id}"[\\s\\S]*?</section>`).exec(t)[0];

for (const f of ["index.html", "pt/index.html"]) {
  test(`${f} hides the other store on a phone`, () => {
    const t = read(f);
    assert.ok(t.includes("html.ns-ios #play{display:none}"));
    assert.ok(t.includes("html.ns-android #ios{display:none}"));
  });
}
for (const f of ["get.html", "es/get.html", "pt/get.html", "de/get.html", "fr/get.html", "it/get.html", "id/get.html"]) {
  test(`${f} offers one store per phone, both on a computer`, () => {
    const t = read(f);
    const stores = (id) => [/\/go\/ios\//.test(panel(t, id)), /\/go\/play\//.test(panel(t, id))];
    assert.deepEqual(stores("iphone"), [true, false]);
    assert.deepEqual(stores("android"), [false, true]);
    assert.deepEqual(stores("computer"), [true, true]);
  });
}
