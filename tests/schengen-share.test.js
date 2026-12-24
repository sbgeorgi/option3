// Run: node --test tests/schengen-share.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { drawCard, check } = require("../schengen-calculator.js");

// Recording stand-in for a canvas: no canvas package in this repo.
function fakeCanvas() {
  const texts = [], rects = [];
  const ctx = { measureText: (t) => ({ width: t.length * 100 }), fillText: (t) => texts.push(t), fillRect: (...a) => rects.push(a) };
  return { canvas: { getContext: () => ctx }, texts, rects };
}

test("share card is 1200x630 and draws the number, window range and URL", () => {
  const f = fakeCanvas();
  const out = drawCard(f.canvas, 42, "2026-12-11");
  assert.equal(out.width, 1200);
  assert.equal(out.height, 630);
  assert.ok(f.texts.includes("42"));
  assert.ok(f.texts.includes("days left"));
  assert.ok(f.texts.some((t) => t.includes("2026-06-15 to 2026-12-11")), f.texts.join("|")); // 180 days inclusive
  assert.ok(f.texts.includes("nomadswipe.com/schengen-calculator"));
  assert.deepEqual(f.rects[0], [0, 0, 1200, 630]);
});

test("singular label and zero; no trip dates are drawn", () => {
  const f = fakeCanvas();
  drawCard(f.canvas, 1, "2026-12-11");
  assert.ok(f.texts.includes("day left"));
  const r = check([{ entry: "2026-09-01", exit: "2026-11-30" }], "2026-12-11");
  const g = fakeCanvas();
  drawCard(g.canvas, r.remaining, "2026-12-11");
  assert.ok(g.texts.includes(String(r.remaining)));
  assert.ok(!g.texts.join("|").includes("2026-09-01"));
});

// The es, pt and embed pages have no copy-formula button; the script must still draw the first trip row there.
for (const page of ["schengen-calculator.html", "es/calculadora-schengen.html", "pt/calculadora-schengen.html", "embed/schengen.html"]) {
  test("calculator starts on " + page, () => {
    const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), root = path.join(__dirname, "..");
    const html = fs.readFileSync(path.join(root, page), "utf8"), els = {};
    const el = () => ({ value: "", innerHTML: "", rows: [], addEventListener() {}, appendChild(d) { this.rows.push(d); }, querySelector: () => el(), querySelectorAll: () => [] });
    const document = { createElement: el, addEventListener: (_, fn) => fn(), dispatchEvent() {},
      getElementById: (id) => (new RegExp('id="' + id + '"').test(html) ? (els[id] = els[id] || el()) : null) };
    vm.runInNewContext(fs.readFileSync(path.join(root, "schengen-calculator.js"), "utf8"), { document, window: { addEventListener() {} }, location: { search: "" }, console });
    assert.equal(els.trips.rows.length, 1);
    assert.match(els.result.innerHTML, /class="meta"/);
  });
}
