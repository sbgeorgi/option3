// Run: node --test tests/long-weekends-ics.test.js
// /data/long-weekends-2027: a calendar per country, linked under its heading, that together hold the events of the full file (B1a1c80, B95ddb4).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const data = path.join(__dirname, "..", "data");
const read = (f) => fs.readFileSync(path.join(data, f), "utf8");
const uids = (t) => t.match(/^UID:\S+/gm);
const page = read("long-weekends-2027.html");
const all = read("long-weekends-2027.ics");
const codes = [...page.matchAll(/<h2 id="([a-z]{2})">/g)].map((m) => m[1]);

test("every country has its own calendar file, linked for calendar apps and Google", () => {
  assert.equal(codes.length, 13);
  for (const c of codes) {
    const file = `long-weekends-2027-${c}.ics`;
    assert.ok(page.includes(`webcal://nomadswipe.com/data/${file}`), file);
    assert.ok(page.includes(`cid=webcal%3A%2F%2Fnomadswipe.com%2Fdata%2F${file}`), file);
    for (const u of uids(read(file))) assert.ok(u.startsWith(`UID:${c.toUpperCase()}-`), `${file} ${u}`);
  }
  assert.deepEqual(codes.flatMap((c) => uids(read(`long-weekends-2027-${c}.ics`))).sort(), uids(all).sort());
});

test("every event links back to its country on the page", () => {
  const links = all.replace(/\r\n /g, "").match(/^URL:\S+/gm);
  assert.equal(links.length, uids(all).length);
  for (const l of links) assert.ok(page.includes(`id="${l.split("#")[1]}"`), l);
});
