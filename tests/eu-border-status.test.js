const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const data = JSON.parse(read("data/eu-border-status.json"));
const page = read("data/eu-border-status.html");
const OFFICIAL = /^https:\/\/(home-affairs\.ec\.europa\.eu|travel-europe\.europa\.eu)\//;

test("every change is dated, newest first, with an official EU source", () => {
  const dates = data.changes.map((c) => c.date);
  assert.deepEqual(dates, [...dates].sort().reverse());
  for (const c of data.changes) {
    assert.match(c.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(c.source, OFFICIAL);
  }
  assert.ok(data.changes.every((c) => c.date <= data.last_checked));
});

test("page shows every JSON entry's date and source, plus the current status", () => {
  for (const c of data.changes) {
    assert.ok(page.includes(`datetime="${c.date}"`), c.date);
    assert.ok(page.includes(`href="${c.source}"`), c.source);
  }
  assert.ok(page.includes(data.systems.EES.since));
  assert.equal(data.systems.ETIAS.since, null);
});

test("page is linked from the hub, the calculator, the sitemap and llms.txt", () => {
  for (const f of ["data/index.html", "schengen-calculator.html", "sitemap.xml", "llms.txt"]) {
    assert.ok(read(f).includes("data/eu-border-status.html"), f);
  }
});
