// Run: node --test tests/holidays-extra.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { inTrip } = require("../holidays.js");

const FILE = path.join(__dirname, "..", "data", "holidays-extra.json");
const data = JSON.parse(fs.readFileSync(FILE, "utf8"));
const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; } }; };
const reply = (d) => Promise.resolve({ ok: true, json: () => Promise.resolve(d) });
// Stub fetch: extras from disk, Nager answers a fixed German list, anything else 404s.
const f = (u) => {
  if (u === "/data/holidays-extra.json") return reply(data);
  if (u.endsWith("PublicHolidays/2027/DE")) return reply([{ date: "2027-01-01", localName: "Neujahr", name: "New Year's Day", countryCode: "DE", global: true, types: ["Public"] }]);
  return Promise.resolve({ ok: false, status: 404 });
};

test("4 countries x >=10 valid 2027 dates, each with an official-source URL", () => {
  assert.deepEqual(data.map((c) => c.countryCode).sort(), ["IN", "MY", "PK", "TH"]);
  for (const c of data) {
    assert.ok(c.holidays.length >= 10, c.countryCode);
    assert.match(c.source, /^https:\/\//);
    for (const h of c.holidays) {
      assert.match(h.date, /^2027-\d{2}-\d{2}$/);
      assert.equal(new Date(h.date + "T00:00:00Z").toISOString().slice(0, 10), h.date);
      assert.ok(h.name && h.localName);
    }
  }
});

test("an extra country answers in Nager shape, with tentative kept", async () => {
  const r = await inTrip("IN", "2027-03-01", "2027-03-31", f, mem());
  assert.deepEqual(r.map((h) => h.date), ["2027-03-10", "2027-03-23", "2027-03-26"]);
  assert.equal(r[0].tentative, true);
  assert.equal(r[1].tentative, undefined);
  assert.deepEqual([r[0].countryCode, r[0].global, r[0].types], ["IN", true, ["Public"]]);
});

test("a year the extra file does not cover returns nothing, never a wrong list", async () => {
  assert.deepEqual(await inTrip("TH", "2026-12-20", "2026-12-31", f, mem()), []);
});

test("US trip ending 31 December also reads next year's list, where the observed New Year's Day sits", async () => {
  const g = (u) => (u.includes("/PublicHolidays/") && u.endsWith("/US")
    ? Promise.resolve({ ok: true, json: () => Promise.resolve(u.includes("2028") ? [{ date: "2027-12-31", name: "New Year's Day" }, { date: "2028-01-17", name: "MLK" }] : [{ date: "2027-12-24", name: "Christmas Day" }]) }) : f(u));
  assert.deepEqual((await inTrip("US", "2027-12-28", "2027-12-31", g, mem())).map((h) => h.date), ["2027-12-31"]);
});

test("Mexico keeps New Year's Day on its Saturday, 1 January 2028", async () => {
  const g = (u) => (u.includes("/PublicHolidays/") && u.endsWith("/MX")
    ? Promise.resolve({ ok: true, json: () => Promise.resolve(u.includes("2028") ? [{ date: "2027-12-31", name: "New Year's Day" }] : []) }) : f(u));
  assert.deepEqual((await inTrip("MX", "2027-12-28", "2028-01-02", g, mem())).map((h) => h.date), ["2028-01-01"]);
});

test("Nager countries are unchanged and survive a failed extras load", async () => {
  const bad = (u) => (u.startsWith("/data/") ? Promise.reject(new Error("offline")) : f(u));
  for (const fx of [f, bad]) {
    const r = await inTrip("DE", "2027-01-01", "2027-01-02", fx, mem());
    assert.deepEqual(r.map((h) => h.date), ["2027-01-01"]);
  }
});
