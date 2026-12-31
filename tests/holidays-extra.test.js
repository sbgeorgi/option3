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

test("8 full countries x >=10 valid 2027 dates and 26 with Eid only, each with a source URL", () => {
  const full = data.filter((c) => c.over !== "add");
  assert.deepEqual(full.map((c) => c.countryCode).sort(), ["CN", "EG", "IN", "MA", "MY", "PK", "TH", "VN"]);
  assert.equal(data.length - full.length, 26);
  for (const c of data) {
    assert.ok(c.holidays.length >= (c.over === "add" ? 2 : 10), c.countryCode);
    if (c.over === "add") assert.ok(c.holidays.every((h) => h.tentative && /^2027-0[35]-/.test(h.date)), c.countryCode);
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

test("a holiday that falls on a weekend shows on its own date and on the weekday off", async () => {
  const day = (date, name, localName = name) => ({ date, name, localName, global: true, types: ["Public"] });
  const N = { US: [day("2027-06-18", "Juneteenth National Independence Day"), day("2027-07-05", "Independence Day"), day("2027-12-24", "Christmas Day")], GB: [Object.assign(day("2027-01-02", "2 January"), { global: false, counties: ["GB-SCT"] }), day("2027-12-27", "Christmas Day"), day("2027-12-28", "St. Stephen's Day")],
    AU: [Object.assign(day("2027-04-25", "Anzac Day"), { global: false, counties: ["AU-VIC"] }), Object.assign(day("2027-04-26", "Anzac Day"), { global: false, counties: ["AU-NSW"] })],
    KR: [day("2027-02-06", "Lunar New Year"), day("2027-02-09", "Lunar New Year"), day("2027-02-08", "Lunar New Year"), day("2027-08-16", "Liberation Day", "광복절")], TR: [day("2027-03-10", "Eid al-Fitr First Day"), day("2027-03-12", "Eid al-Fitr Third Day")], JP: [day("2027-03-21", "Vernal Equinox Day")] };
  const g = (u) => { const m = u.match(/PublicHolidays\/(\d+)\/(\w\w)$/); return m ? Promise.resolve({ ok: true, json: () => Promise.resolve(m[1] === "2027" ? N[m[2]] : m[2] === "US" ? [day("2027-12-31", "New Year's Day")] : []) }) : f(u); };
  const got = async (cc, a, b) => (await inTrip(cc, a, b, g, mem())).map((h) => h.date + " " + h.name);
  assert.deepEqual(await got("US", "2027-07-01", "2027-07-06"), ["2027-07-04 Independence Day", "2027-07-05 Independence Day, day off"]);
  assert.deepEqual(await got("US", "2027-12-24", "2028-01-02"), ["2027-12-24 Christmas Day, day off", "2027-12-25 Christmas Day", "2027-12-31 New Year's Day, day off", "2028-01-01 New Year's Day"]);
  assert.deepEqual(await got("GB", "2027-12-24", "2027-12-26"), ["2027-12-25 Christmas Day", "2027-12-26 St. Stephen's Day"]);
  assert.deepEqual((await inTrip("GB", "2027-01-02", "2027-01-05", g, mem())).map((h) => [h.date, h.name, h.counties]), [["2027-01-02", "2 January", ["GB-SCT"]], ["2027-01-04", "2 January, day off", ["GB-SCT"]]]);
  assert.deepEqual(await got("KR", "2027-08-15", "2027-08-15"), ["2027-08-15 Liberation Day"]);
  assert.deepEqual(await got("KR", "2027-02-05", "2027-02-10"), ["2027-02-06 Lunar New Year", "2027-02-07 Lunar New Year", "2027-02-08 Lunar New Year", "2027-02-09 Lunar New Year, day off"]);
  assert.deepEqual((await inTrip("AU", "2027-04-24", "2027-04-27", g, mem())).map((h) => [h.date, h.name, h.global]), [["2027-04-25", "Anzac Day", true], ["2027-04-26", "Anzac Day, day off", false]]);
  assert.deepEqual(await got("TR", "2027-03-08", "2027-03-12"), ["2027-03-09 Eid al-Fitr First Day", "2027-03-11 Eid al-Fitr Third Day"]);
  assert.deepEqual(await got("JP", "2027-03-22", "2027-03-22"), ["2027-03-22 Vernal Equinox Day, day off"]);
});

test("a replace entry beats Nager in its year and leaves other years to Nager; an add entry joins Nager's days", async () => {
  const nager = (rows) => (u) => (u.startsWith("/data/") ? f(u) : reply(rows.filter((h) => u.includes("/" + h.date.slice(0, 4) + "/"))));
  const vn = nager([{ date: "2027-02-20", name: "Wrong" }, { date: "2028-01-26", name: "Tet 2028" }]);
  assert.deepEqual((await inTrip("VN", "2027-02-06", "2027-02-20", vn, mem())).map((h) => h.date), ["2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09", "2027-02-10"]);
  assert.deepEqual((await inTrip("VN", "2028-01-20", "2028-01-30", vn, mem())).map((h) => h.name), ["Tet 2028"]);
  const tn = nager([{ date: "2027-03-20", name: "Independence Day" }]);
  assert.deepEqual((await inTrip("TN", "2027-03-01", "2027-03-31", tn, mem())).map((h) => [h.date, !!h.tentative]), [["2027-03-09", true], ["2027-03-10", true], ["2027-03-11", true], ["2027-03-20", false]]);
});
