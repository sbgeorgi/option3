// Run: node --test tests/gcal-links.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("every webcal link has its Google Calendar twin and the Android-first script", () => {
  for (const [f, n] of [["holidays.html", 10], ["data/city-calendars.html", 10], ["packing-list.html", 1], ["data/city-places.html", 10]]) {
    const h = fs.readFileSync(path.join(__dirname, "..", f), "utf8");
    const cals = [...h.matchAll(/href="(webcal:\/\/[^"]+)"/g)].map((m) => m[1]);
    assert.equal(cals.length, n, f);
    for (const u of cals) assert.ok(h.includes('href="https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(u) + '"'), f + " " + u);
    assert.ok(h.includes('src="/static/ns/gcal-first.js"'), f);
  }
});
