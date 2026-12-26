// Run: node --test tests/data-files.test.js
// Data files must open cleanly in Excel (BOM when not plain ASCII), and each page that offers one links it, says how to cite it and names a licence (B2b014b).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "..", "data");
const files = fs.readdirSync(dir);

test("every CSV with accents or currency signs starts with a BOM", () => {
  for (const f of files.filter((f) => f.endsWith(".csv"))) {
    const b = fs.readFileSync(path.join(dir, f));
    if (b.some((x) => x > 127)) assert.equal(b.subarray(0, 3).toString("hex"), "efbbbf", f);
  }
});

test("every page whose dataset has a CSV links it, cites it and names a licence", () => {
  let n = 0;
  for (const f of files.filter((f) => f.endsWith(".html"))) {
    const s = fs.readFileSync(path.join(dir, f), "utf8");
    const own = [...s.matchAll(/"contentUrl":\s*"https:\/\/nomadswipe\.com(\/data\/[^"]+\.csv)"/g)].map((m) => m[1]);
    if (!own.length) continue;
    n++;
    for (const c of own) assert.ok(s.includes(`href="${c}"`), `${f}: no link to ${c}`);
    assert.match(s, /Cite (as|this)/, `${f}: no cite line`);
    assert.match(s, /"license":/, `${f}: no licence in JSON-LD`);
    assert.match(s, /CC[ -]BY|ODbL/, `${f}: no licence in the text`);
  }
  assert.ok(n >= 6, `only ${n} dataset pages found`);
});
