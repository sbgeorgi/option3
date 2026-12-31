// Run: node --test tests/carry-on-size.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { fit, toUnit, toWeight } = require("../carry-on-size.js");
const data = JSON.parse(fs.readFileSync(__dirname + "/../data/carry-on-limits.json", "utf8"));
const by = (id) => data.airlines.find((a) => a.id === id);
const cm = (d, w, wu) => ({ dims: d, unit: "cm", weight: w == null ? null : w, wunit: wu || "kg" });

test("exactly at the limit passes, one millimetre over fails (easyJet personal 45 x 36 x 20 cm, 15 kg)", () => {
  const l = by("easyjet").personal;
  assert.equal(fit(cm([45, 36, 20], 15), l).status, "pass");
  assert.equal(fit(cm([45.1, 36, 20], 15), l).status, "size");
  assert.equal(fit(cm([45, 36, 20.1], 15), l).status, "size");
  assert.equal(fit(cm([45, 36, 20], 15.01), l).status, "weight");
});

test("orientation does not matter: sides compare longest to longest", () => {
  assert.equal(fit(cm([20, 45, 36], 10), by("easyjet").personal).status, "pass");
  assert.equal(fit(cm([36, 20, 46], 10), by("easyjet").personal).status, "size");
});

test("Delta prints 22 x 14 x 9 in and 56 x 35 x 23 cm: either way of measuring passes, 56.1 cm and 22.1 in fail", () => {
  const l = by("delta").cabin;
  assert.equal(toUnit(22, "in", "cm"), 55.88);
  assert.equal(fit({ dims: [22, 14, 9], unit: "in", weight: null, wunit: "kg" }, l).status, "pass");
  assert.equal(fit(cm([56, 35, 23]), l).status, "pass");
  assert.equal(fit({ dims: [22.1, 14, 9], unit: "in", weight: null, wunit: "kg" }, l).status, "size");
  assert.equal(fit(cm([56.1, 35, 23]), l).status, "size");
});

test("cm in, limit in inches: JetBlue 22 x 14 x 9 in is exactly the limit; 56 cm is 22.05 in and fails", () => {
  const l = by("jetblue").cabin;
  assert.equal(fit({ dims: [22, 14, 9], unit: "in", weight: null, wunit: "kg" }, l).status, "pass");
  assert.equal(fit(cm([56, 35, 23]), l).status, "size"); // 56 cm = 22.047 in; JetBlue prints no cm-rounded size
  assert.equal(fit(cm([55.88, 35.56, 22.86]), l).status, "pass");
});

test("weight in lb against a kg limit; 15 kg is 33.0693 lb", () => {
  const l = by("easyjet").personal;
  assert.equal(toWeight(15, "kg", "lb").toFixed(4), "33.0693");
  assert.equal(fit(cm([40, 30, 20], 33.06, "lb"), l).status, "pass");
  assert.equal(fit(cm([40, 30, 20], 33.07, "lb"), l).status, "weight");
});

test("weight in kg against a lb limit (Frontier 35 lb = 15.8757 kg)", () => {
  const l = by("frontier").personal;
  assert.equal(fit(cm([45, 35, 20], 15.87), l).status, "pass");
  assert.equal(fit(cm([45, 35, 20], 15.89), l).status, "weight");
});

test("limit with a weight but none entered: size result only", () => {
  assert.equal(fit(cm([55, 40, 23]), by("lufthansa").cabin).status, "pass-size-only");
});

test("no weight limit on the page: any weight passes; no size published: none", () => {
  assert.equal(fit(cm([55, 35, 23], 30), by("delta").cabin).status, "pass");
  assert.equal(fit(cm([10, 10, 10]), by("delta").personal).status, "none");
});

test("sum-only limit (Singapore: 115 cm, 7 kg): 115 passes, 116 fails, one long side is fine", () => {
  const l = by("singapore").cabin;
  assert.equal(fit(cm([55, 40, 20], 7), l).status, "pass");
  assert.equal(fit(cm([56, 40, 20], 7), l).status, "size");
  assert.equal(fit(cm([100, 10, 5], 7), l).status, "pass");
  assert.equal(fit(cm([55, 40, 20], 7.1), l).status, "weight");
});

test("data: 20+ airlines, each with an https page, a verified date and a match snippet per stored limit", () => {
  assert.ok(data.airlines.length >= 20);
  const ids = new Set();
  for (const a of data.airlines) {
    assert.ok(!ids.has(a.id), a.id); ids.add(a.id);
    assert.match(a.url, /^https:\/\//, a.id);
    assert.match(a.verified, /^2026-12-(14|24)$/, a.id);
    assert.ok(a.cabin, a.id);
    for (const l of [a.cabin, a.personal].filter(Boolean)) {
      assert.ok(l.match.length >= 1, a.id);
      assert.ok(l.d ? l.d.length === 3 && l.d.every((v) => v > 0) : l.sum > 0, a.id);
      assert.ok(l.w == null || (l.w > 0 && /^(kg|lb)$/.test(l.wu)), a.id);
    }
  }
});

test("a US browser starts on inches and pounds, everyone else on cm, a refilled box stays", () => {
  const run = (language, l, type = "navigate") => {
    const els = {}, on = {}, val = { "co-l": l, "co-w": "40", "co-h": "20", "co-u": "cm", "co-kg": "", "co-wu": "kg" };
    const el = (i) => els[i] || (els[i] = { value: val[i], addEventListener() {} });
    const src = fs.readFileSync(require.resolve("../carry-on-size.js"), "utf8");
    new Function("document", "navigator", "fetch", "performance", "module", src)({ getElementById: el, addEventListener: (e, f) => { on[e] = f; } }, { language }, () => new Promise(() => {}), { getEntriesByType: () => [{ type }] }, undefined);
    on.DOMContentLoaded();
    return ["co-l", "co-w", "co-h", "co-u", "co-wu"].map((i) => String(el(i).value)).join(" ");
  };
  assert.equal(run("en-US", "55"), "22 14 9 in lb");
  assert.equal(run("de-DE", "55"), "55 40 20 cm kg");
  assert.equal(run("en-US", "50"), "50 40 20 cm kg");
  assert.equal(run("en-US", "55", "back_forward"), "55 40 20 cm kg");
});

test("a bag at the inch size the airline prints passes; a real overshoot still fails", () => {
  const inch = (...d) => ({ dims: d, unit: "in", weight: null, wunit: "lb" }), st = (id, k, ...d) => fit(inch(...d), by(id)[k]).status;
  assert.equal(st("finnair", "cabin", 21.7, 15.7, 9.1), "pass-size-only");
  assert.equal(st("finnair", "cabin", 21.8, 15.7, 9.1), "size");
  assert.equal(st("qatar", "cabin", 20, 15, 10), "pass-size-only");
  assert.equal(st("tap", "cabin", 22, 16, 10), "pass-size-only");
  assert.equal(st("tap", "cabin", 22.1, 16, 10), "size");
  assert.equal(fit(cm([55.1, 40, 23]), by("finnair").cabin).status, "size");
  assert.equal(st("american", "cabin", 22, 14.2, 9.1), "size"); // the airline prints 14 x 9 in itself
});
