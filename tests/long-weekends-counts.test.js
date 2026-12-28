// Run: node --test tests/long-weekends-counts.test.js
// Ba75d45: two holidays inside one break (Carnaval Monday and Tuesday, Christmas and Boxing Day) are two rows but one long weekend.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const rows = read("data/long-weekends-2027.csv").replace(/^\uFEFF/, "").trim().split(/\r?\n/).slice(1).map((l) => l.split(","));
const breaks = (code, bridge) => new Set(rows.filter((r) => r[0] === code && (r.at(-3) !== "0") === bridge).map((r) => r.at(-2) + r.at(-1))).size;
const total = (codes) => codes.reduce((n, c) => n + breaks(c, false) + breaks(c, true), 0);
const ALL = [...new Set(rows.map((r) => r[0]))];

for (const [file, codes, head] of [
  ["data/long-weekends-2027.html", ALL, (n) => `${n} long weekends and bridge days across 13 countries`],
  ["es/data/puentes-2027.html", ["MX", "CO", "CL", "PE", "AR"], (n) => `${n} fines de semana largos y puentes en 5 países`],
  ["pt/data/feriados-prolongados-2027.html", ["BR"], (n) => `${n} feriados prolongados e emendas`],
]) {
  test(`${file} counts separate breaks, not holiday rows`, () => {
    const html = read(file);
    assert.ok(html.includes(head(total(codes))), head(total(codes)));
    for (const c of codes) {
      const [, long, bridge] = html.match(new RegExp(`<li><a href="#${c.toLowerCase()}">[^<]*</a>: (\\d+) \\D+ (\\d+) `));
      assert.deepEqual([Number(long), Number(bridge)], [breaks(c, false), breaks(c, true)], c);
    }
  });
}

test("the breaks known from official calendars", () => {
  assert.deepEqual([total(ALL), breaks("GB", false), breaks("CO", false), breaks("AR", false)], [105, 6, 13, 8]);
});

test("US rows hold Friday 31 December, the day off for New Year's Day 2028 (B2057db)", () => {
  assert.equal(breaks("US", false), 10);
  assert.ok(rows.some((r) => r[0] === "US" && r[2] === "2027-12-31"));
});

test("Argentina's count is marked as open to change on the Spanish page and the press page", () => {
  for (const f of ["es/data/puentes-2027.html", "press.html"]) assert.match(read(f), /fines tur[íi&iacute;]+sticos/, f);
});
