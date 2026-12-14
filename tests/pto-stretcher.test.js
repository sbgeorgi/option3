// Run: node --test tests/pto-stretcher.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { plan, cities, offDays, iso } = require("../pto-stretcher.js");
const data = require("../data/pto-stretcher-2027.json");

// Independent exhaustive search: any off-to-off window, any split, memoised on (day, leave left).
function brute(holidays, L) {
  const { off } = offDays(holidays), N = off.length, memo = new Map();
  const go = (i, l) => {
    if (i >= N) return 0;
    const key = i * 100 + l;
    if (memo.has(key)) return memo.get(key);
    let best = go(i + 1, l);
    if (off[i]) for (let b = i, c = 0; b < N && c <= l; b++) {
      if (!off[b]) { c++; continue; }
      if (c >= 1 && c <= l) best = Math.max(best, b - i + 1 + go(b + 1, l - c));
    }
    memo.set(key, best);
    return best;
  };
  return go(0, L);
}

test("plan matches exhaustive search for every country and 1-12 leave days", () => {
  for (const [cc, c] of Object.entries(data.countries)) for (let L = 1; L <= 12; L++) {
    const p = plan(c.holidays, L);
    assert.equal(p.reduce((s, w) => s + w.days, 0), brute(c.holidays, L), `${cc} L=${L}`);
  }
});

test("breaks stay inside 2027, do not overlap, and never use more leave than given", () => {
  for (const c of Object.values(data.countries)) for (const L of [1, 5, 10, 25]) {
    const p = plan(c.holidays, L);
    assert.ok(p.reduce((s, w) => s + w.cost, 0) <= L);
    p.forEach((w, i) => {
      assert.ok(w.start >= "2027-01-01" && w.end <= "2027-12-31");
      assert.equal(w.leave.length, w.cost);
      if (i) assert.ok(w.start > p[i - 1].end);
    });
  }
});

test("one leave day around a Tuesday holiday gives a 4-day break (Portugal, Carnival Tue 9 Feb 2027)", () => {
  const p = plan([["2027-02-09", "Carnival"]], 1); // only that holiday: Mon 8 Feb is the bridge day
  assert.ok(p.some((w) => w.start === "2027-02-06" && w.end === "2027-02-09" && w.days === 4 && w.leave[0] === "2027-02-08"));
});

test("input outside 1-40 days is rejected", () => {
  assert.throws(() => plan([], 0), /between 1 and 40/);
  assert.throws(() => plan([], 41), /between 1 and 40/);
});

test("cities: in-season only, short breaks stay in the visitor's region, used cities go last", () => {
  const list = [{ city: "A", region: "eu", best: [7] }, { city: "B", region: "am", best: [7] }, { city: "C", region: "eu", best: [7] }, { city: "D", region: "eu", best: [1] }];
  const short = { start: "2027-07-10", end: "2027-07-13", days: 4 }, long = { start: "2027-07-10", end: "2027-07-20", days: 11 };
  assert.deepEqual(cities(short, list, "eu", {}, 5).map((c) => c.city), ["A", "C"]);
  assert.deepEqual(cities(long, list, "eu", { A: 1 }, 5).map((c) => c.city), ["B", "C", "A"]);
  assert.equal(iso(0), "2027-01-01");
});
